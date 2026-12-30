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
 * (the folder that contains browser/ and browser-stats.json). The initial
 * budget is read from ./angular.json when it exists.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// The PR comment is found and updated by this marker.
const MARKER = '<!-- bundle-size-report -->';
const ENTRY_POINTS = [/(^|\/)src\/main\.ts$/, /polyfills/, /^angular:styles\/global:/];
const PACKAGE_ROWS = 15;
const KINDS = [
  ['initial', 'Initial'],
  ['lazy', 'On demand'],
  ['total', 'Total'],
];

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
  // esbuild's bytesInOutput is measured before Angular's final optimization pass,
  // so scale each chunk's inputs to the chunk's real size.
  const packages = new Map();
  for (const o of outputs) {
    const inputs = Object.entries(o.info.inputs ?? {});
    const measured = inputs.reduce((total, [, input]) => total + input.bytesInOutput, 0);
    const scale = measured ? o.raw / measured : 0;
    for (const [input, { bytesInOutput }] of inputs) {
      const match = input.match(
        /node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/,
      );
      const key = match ? match[1] : input.startsWith('src/') ? '(app source)' : '(other)';
      const entry = packages.get(key) ?? { initial: 0, lazy: 0 };
      entry[initial.has(o.name) ? 'initial' : 'lazy'] += bytesInOutput * scale;
      packages.set(key, entry);
    }
  }

  return {
    initial: { raw: sum(initialFiles, 'raw'), gzip: sum(initialFiles, 'gzip') },
    lazy: { raw: sum(lazyFiles, 'raw'), gzip: sum(lazyFiles, 'gzip') },
    total: { raw: sum(outputs, 'raw'), gzip: sum(outputs, 'gzip') },
    packages,
  };
}

/** The initial budget of the production configuration, in bytes. */
function loadInitialBudget(angularJson = 'angular.json') {
  if (!existsSync(angularJson)) return null;
  const units = { b: 1, kb: 1000, mb: 1000 * 1000, gb: 1000 * 1000 * 1000 };
  const parse = (value) => {
    const match = /^([\d.]+)\s*(b|kb|mb|gb)?$/i.exec(value ?? '');
    return match ? parseFloat(match[1]) * units[(match[2] ?? 'b').toLowerCase()] : null;
  };
  for (const project of Object.values(
    JSON.parse(readFileSync(angularJson, 'utf8')).projects ?? {},
  )) {
    const budgets = project.architect?.build?.configurations?.production?.budgets ?? [];
    const initial = budgets.find((b) => b.type === 'initial');
    if (initial)
      return { warning: parse(initial.maximumWarning), error: parse(initial.maximumError) };
  }
  return null;
}

// 1 kB = 1000 bytes, as in the size table that ng build prints.
const size = (bytes) =>
  bytes >= 1e6 ? `${(bytes / 1e6).toFixed(2)} MB` : `${(bytes / 1e3).toFixed(1)} kB`;

function delta(head, base) {
  const diff = Math.round(head - base);
  if (Math.abs(diff) < 1) return '±0';
  const sign = diff > 0 ? '+' : '−';
  const pct = base ? ` (${sign}${Math.abs((diff / base) * 100).toFixed(1)}%)` : '';
  const mark = Math.abs(diff) < 100 ? '' : diff > 0 ? '🔴 ' : '🟢 ';
  return `${mark}${sign}${size(Math.abs(diff))}${pct}`;
}

function bar(fraction, width = 20) {
  const filled = Math.max(0, Math.min(width, Math.round(fraction * width)));
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function report(head, base, { baseMissing = false, budget = null } = {}) {
  const lines = [MARKER, '## 📦 Bundle size', ''];
  if (baseMissing) {
    lines.push(
      '> No baseline: the base commit did not produce a build, so only this PR is shown.',
      '',
    );
  }

  lines.push(
    `| | ${KINDS.map(([, label]) => label).join(' | ')} |`,
    `|---|${KINDS.map(() => '---:').join('|')}|`,
  );
  lines.push(`| **Raw** | ${KINDS.map(([k]) => size(head[k].raw)).join(' | ')} |`);
  if (base)
    lines.push(`| Change | ${KINDS.map(([k]) => delta(head[k].raw, base[k].raw)).join(' | ')} |`);
  lines.push(`| **Gzip** | ${KINDS.map(([k]) => size(head[k].gzip)).join(' | ')} |`);
  if (base)
    lines.push(`| Change | ${KINDS.map(([k]) => delta(head[k].gzip, base[k].gzip)).join(' | ')} |`);
  lines.push('');

  if (budget?.error) {
    const used = head.initial.raw / budget.error;
    const warning =
      budget.warning && head.initial.raw > budget.warning ? ' ⚠️ over the warning budget' : '';
    lines.push(
      `Initial vs. error budget of ${size(budget.error)}: \`${bar(used)}\` ${(used * 100).toFixed(0)}%${warning}`,
      '',
    );
  }

  const names = new Set([...head.packages.keys(), ...(base ? base.packages.keys() : [])]);
  const zero = { initial: 0, lazy: 0 };
  const rows = [...names].map((name) => ({
    name,
    head: head.packages.get(name) ?? zero,
    base: base?.packages.get(name) ?? zero,
  }));

  if (base) {
    const changed = rows
      .map((r) => ({ ...r, diff: r.head.initial + r.head.lazy - (r.base.initial + r.base.lazy) }))
      .filter((r) => Math.abs(r.diff) >= 100)
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    lines.push(`<details><summary>Changed packages (${changed.length})</summary>`, '');
    if (changed.length === 0) {
      lines.push('No package changed by 100 bytes or more.', '');
    } else {
      lines.push(
        '| Package | Initial | Change | On demand | Change |',
        '|---|---:|---:|---:|---:|',
        ...changed
          .slice(0, PACKAGE_ROWS)
          .map(
            (r) =>
              `| \`${r.name}\` | ${size(r.head.initial)} | ${delta(r.head.initial, r.base.initial)} | ${size(r.head.lazy)} | ${delta(r.head.lazy, r.base.lazy)} |`,
          ),
        '',
      );
    }
    lines.push('</details>', '');
  }

  const largest = [...rows].sort(
    (a, b) => b.head.initial - a.head.initial || b.head.lazy - a.head.lazy,
  );
  lines.push(
    '<details><summary>Largest packages</summary>',
    '',
    '| Package | Initial | On demand |',
    '|---|---:|---:|',
    ...largest
      .slice(0, PACKAGE_ROWS)
      .map((r) => `| \`${r.name}\` | ${size(r.head.initial)} | ${size(r.head.lazy)} |`),
    '',
    'Minified sizes before compression. To explore the bundle locally, run `pnpm run size` and open',
    '`dist/phased/browser-stats.json` in the [esbuild bundle analyzer](https://esbuild.github.io/analyze/).',
    '',
    '</details>',
  );
  return lines.join('\n');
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
console.log(
  report(head, base, { baseMissing: Boolean(baseDir) && !base, budget: loadInitialBudget() }),
);
