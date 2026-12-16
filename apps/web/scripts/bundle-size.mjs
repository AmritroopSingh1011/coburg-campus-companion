// NFR-4: the initial JavaScript must stay under 200 KB gzipped. Run after a
// build; it reads what the build actually produced rather than an estimate.
//
// "Initial" means the scripts index.html loads itself. A lazily imported chunk
// is not counted, because the first paint does not wait for it.
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT_BYTES = 200 * 1024;
const distDirectory = join(import.meta.dirname, '..', 'dist');

const html = readFileSync(join(distDirectory, 'index.html'), 'utf8');
const entryNames = [...html.matchAll(/<script[^>]+src="\/([^"]+\.js)"/g)].map((match) => match[1]);

if (entryNames.length === 0) {
  throw new Error('No entry script found in dist/index.html; did the build run?');
}

let total = 0;
for (const name of entryNames) {
  const gzipped = gzipSync(readFileSync(join(distDirectory, name))).byteLength;
  total += gzipped;
  console.log(`${name}  ${(gzipped / 1024).toFixed(1)} KB gzipped`);
}

const assets = readdirSync(join(distDirectory, 'assets'));
const lazy = assets.filter((name) => name.endsWith('.js') && !entryNames.includes(`assets/${name}`));
if (lazy.length > 0) {
  console.log(`not counted, loaded on demand: ${lazy.join(', ')}`);
}

const kib = (total / 1024).toFixed(1);
if (total > LIMIT_BYTES) {
  throw new Error(`Initial JS is ${kib} KB gzipped, over the ${LIMIT_BYTES / 1024} KB budget (NFR-4)`);
}
console.log(`initial JS ${kib} KB gzipped, budget ${LIMIT_BYTES / 1024} KB (NFR-4)`);
