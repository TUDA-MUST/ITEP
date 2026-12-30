#!/usr/bin/env node
/**
 * Bundle size report for the Angular esbuild builder.
 *
 * Reads the esbuild metafile that `ng build --stats-json` writes
 * (dist/<project>/browser-stats.json) plus the emitted files, and prints a
 * Markdown report. Pass a second build directory to compare against a baseline.
 *
 * Usage:
 *   node scripts/bundle-size-report.mjs <head-dist> [base-dist] > report.md
 *
 * <head-dist> / <base-dist> are build output folders such as dist/phased
 * (the folder that contains browser/ and browser-stats.json).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ENTRY_POINTS = [/(^|\/)src\/main\.ts$/, /polyfills/, /^angular:styles\/global:/];
const PACKAGE_ROWS = 15;

function loadBuild(dir) {
  const statsFile = join(dir, 'browser-stats.json');
  if (!existsSync(statsFile)) return null;
  const meta = JSON.parse(readFileSync(statsFile, 'utf8'));
  const browserDir = join(dir, 'browser');

  const outputs = Object.entries(meta.outputs)
    .filter(([name]) => /\.(m?js|css)$/.test(name))
    .map(([name, info]) => ({
      name,
      info,
      file: join(browserDir, name.replace(/^.*\bbrowser\//, '')),
    }))
    // Component styles appear in the metafile but are inlined into the JS, so skip files not on disk.
    .filter((o) => existsSync(o.file))
    .map((o) => ({
      ...o,
      raw: o.info.bytes,
      gzip: gzipSync(readFileSync(o.file), { level: 9 }).length,
    }));
  const byName = new Map(outputs.map((o) => [o.name, o]));

  // Initial files: the app's entry points and everything they import statically.
  const initial = new Set();
  const queue = outputs
    .filter((o) => o.info.entryPoint && ENTRY_POINTS.some((re) => re.test(o.info.entryPoint)))
    .map((o) => o.name);
  while (queue.length) {
    const name = queue.pop();
    if (initial.has(name) || !byName.has(name)) continue;
    initial.add(name);
    for (const imp of byName.get(name).info.imports ?? []) {
      if (imp.kind !== 'dynamic-import') queue.push(imp.path);
    }
  }

  const sum = (list, key) => list.reduce((total, o) => total + o[key], 0);
  const initialFiles = outputs.filter((o) => initial.has(o.name));
  const lazyFiles = outputs.filter((o) => !initial.has(o.name));

  // Bytes each npm package (or the app's own code) contributes to the output.
  const packages = new Map();
  for (const o of outputs) {
    for (const [input, { bytesInOutput }] of Object.entries(o.info.inputs ?? {})) {
      const match = input.match(
        /node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/,
      );
      const key = match ? match[1] : input.startsWith('src/') ? '(app source)' : '(other)';
      const entry = packages.get(key) ?? { initial: 0, lazy: 0 };
      entry[initial.has(o.name) ? 'initial' : 'lazy'] += bytesInOutput;
      packages.set(key, entry);
    }
  }

  return {
    initial: {
      raw: sum(initialFiles, 'raw'),
      gzip: sum(initialFiles, 'gzip'),
      files: initialFiles.length,
    },
    lazy: { raw: sum(lazyFiles, 'raw'), gzip: sum(lazyFiles, 'gzip'), files: lazyFiles.length },
    total: { raw: sum(outputs, 'raw'), gzip: sum(outputs, 'gzip'), files: outputs.length },
    packages,
  };
}

// 1 kB = 1000 bytes, as in the size table that ng build prints.
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} kB`;
function delta(head, base) {
  if (base === undefined) return '';
  const diff = head - base;
  if (diff === 0) return '±0';
  const pct = base ? ` (${diff > 0 ? '+' : ''}${((diff / base) * 100).toFixed(1)}%)` : '';
  return `${diff > 0 ? '+' : '−'}${kb(Math.abs(diff))}${pct}`;
}

const [headDir, baseDir] = process.argv.slice(2);
if (!headDir) {
  console.error('Usage: node scripts/bundle-size-report.mjs <head-dist> [base-dist]');
  process.exit(1);
}
const head = loadBuild(headDir);
if (!head) {
  console.error(`No browser-stats.json in ${headDir}. Build with: ng build --stats-json`);
  process.exit(1);
}
const base = baseDir ? loadBuild(baseDir) : null;

const lines = ['## Bundle size', ''];
if (baseDir && !base) {
  lines.push(
    '> No baseline: the base branch did not produce a build, so only this branch is shown.',
    '',
  );
}
if (base) {
  lines.push(
    '| | Raw | Δ raw | Gzip | Δ gzip |',
    '|---|---:|---:|---:|---:|',
    ...['initial', 'lazy', 'total'].map(
      (k) =>
        `| **${k[0].toUpperCase() + k.slice(1)}** | ${kb(head[k].raw)} | ${delta(head[k].raw, base[k].raw)} | ${kb(head[k].gzip)} | ${delta(head[k].gzip, base[k].gzip)} |`,
    ),
  );
} else {
  lines.push(
    '| | Files | Raw | Gzip |',
    '|---|---:|---:|---:|',
    ...['initial', 'lazy', 'total'].map(
      (k) =>
        `| **${k[0].toUpperCase() + k.slice(1)}** | ${head[k].files} | ${kb(head[k].raw)} | ${kb(head[k].gzip)} |`,
    ),
  );
}
lines.push(
  '',
  'Initial = loaded on startup (budgeted in angular.json). Lazy = loaded on demand.',
  '',
);

const names = new Set([...head.packages.keys(), ...(base ? base.packages.keys() : [])]);
const zero = { initial: 0, lazy: 0 };
let rows = [...names].map((name) => ({
  name,
  head: head.packages.get(name) ?? zero,
  base: base?.packages.get(name) ?? zero,
}));

if (base) {
  const changed = rows
    .map((r) => ({ ...r, diff: r.head.initial + r.head.lazy - (r.base.initial + r.base.lazy) }))
    .filter((r) => Math.abs(r.diff) >= 100)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  lines.push('### Changed packages', '');
  if (changed.length === 0) {
    lines.push('No package changed by 100 bytes or more.', '');
  } else {
    lines.push(
      '| Package | Initial | Δ initial | Lazy | Δ lazy |',
      '|---|---:|---:|---:|---:|',
      ...changed
        .slice(0, PACKAGE_ROWS)
        .map(
          (r) =>
            `| \`${r.name}\` | ${kb(r.head.initial)} | ${delta(r.head.initial, r.base.initial)} | ${kb(r.head.lazy)} | ${delta(r.head.lazy, r.base.lazy)} |`,
        ),
      '',
    );
  }
}

rows = rows.sort((a, b) => b.head.initial - a.head.initial || b.head.lazy - a.head.lazy);
lines.push(
  '<details><summary>Largest contributors (minified, before compression)</summary>',
  '',
  '| Package | Initial | Lazy |',
  '|---|---:|---:|',
  ...rows
    .slice(0, PACKAGE_ROWS)
    .map((r) => `| \`${r.name}\` | ${kb(r.head.initial)} | ${kb(r.head.lazy)} |`),
  '',
  'To explore the bundle, run `pnpm run size` and open `dist/phased/browser-stats.json` in the',
  '[esbuild bundle analyzer](https://esbuild.github.io/analyze/), or run `pnpm run display`.',
  '',
  '</details>',
);

console.log(lines.join('\n'));
