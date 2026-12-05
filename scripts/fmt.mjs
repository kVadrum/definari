// Rewrites every term file into canonical form (field order, two-space JSON,
// one trailing newline) and sorts data/unverified.txt. The tests require both,
// so a hand edit is one `npm run fmt` away from passing.
//   npm run fmt
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical } from './terms.mjs';

const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
let changed = 0;
for (const name of readdirSync(join(data, 'terms')).filter((n) => n.endsWith('.json'))) {
  const path = join(data, 'terms', name);
  const text = readFileSync(path, 'utf8');
  let entry;
  try {
    entry = JSON.parse(text);
  } catch (e) {
    // Never guess at a file that does not parse: fixing it is a human's call.
    console.error(`data/terms/${name}: ${e.message}`);
    process.exitCode = 1;
    continue;
  }
  // Same for a file that parses but is no entry: canonical() would turn an array
  // into an object and crash on null, and either way the file is a human's call.
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    console.error(`data/terms/${name}: not a JSON object, left as it is`);
    process.exitCode = 1;
    continue;
  }
  const want = canonical(entry);
  if (want !== text) { writeFileSync(path, want); changed++; }
}
const listPath = join(data, 'unverified.txt');
const list = readFileSync(listPath, 'utf8');
const sorted = [...new Set(list.split('\n').filter((l) => l.trim()).map((l) => l.trim()))].sort().map((l) => `${l}\n`).join('');
if (sorted !== list) { writeFileSync(listPath, sorted); changed++; }
console.log(`fmt: ${changed} file(s) rewritten`);
