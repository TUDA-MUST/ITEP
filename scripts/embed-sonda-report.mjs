#!/usr/bin/env node
/**
 * Makes a Sonda HTML report work as a GitHub pull request artifact.
 *
 * Sonda stores the report data as gzip + base64 and decodes it with
 * fetch('data:...'). GitHub's artifact sandbox blocks fetch() on data: URLs,
 * so this replaces that call with an in-page base64 decode.
 *
 * Usage: node scripts/embed-sonda-report.mjs <input.html> <output.html>
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: node scripts/embed-sonda-report.mjs <input.html> <output.html>');
  process.exit(1);
}

const html = readFileSync(input, 'utf8');
const pattern =
  /await\s*\(\s*await fetch\(`data:application\/octet-stream;base64,`\s*\+\s*(\w+)\)\s*\)\.arrayBuffer\(\)/g;
const matches = html.match(pattern) ?? [];
if (matches.length !== 1) {
  // Sonda changed how it loads the data: fail loudly instead of publishing a blank report.
  console.error(`Expected one data: URL fetch in ${input}, found ${matches.length}.`);
  process.exit(1);
}
const patched = html.replace(
  pattern,
  (_, v) => `Uint8Array.from(atob(${v}),c=>c.charCodeAt(0)).buffer`,
);
writeFileSync(output, patched);
console.log(`Wrote ${output}`);
