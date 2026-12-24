// Rewrites every term file into canonical form (field order, two-space JSON,
// one trailing newline), sorts data/unverified.txt, and adds each new page's
// address to data/addresses-served.txt. The tests require all three, so a hand
// edit is one `npm run fmt` away from passing.
//   npm run fmt
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical, liveAddresses, loadStore } from './terms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = join(root, 'data');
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
// Only ever added to: an address that goes missing from the store stays listed,
// and the build then asks for its redirect. So only a store with no problems adds
// to it: a mistyped name would stay in the list after it is corrected, and a lost
// list would come back without its retired addresses.
const { entries, served, problems } = loadStore(root);
const addresses = [...new Set([...served, ...liveAddresses(entries)])].sort();
if (addresses.join('\n') !== served.join('\n')) {
  if (problems.length) {
    console.error(`data/addresses-served.txt: left as it is until the store has no problems (${problems.length} now); fix them, then run this again`);
    for (const p of problems.slice(0, 5)) console.error(`  ${p}`);
    process.exitCode = 1;
  } else {
    writeFileSync(join(data, 'addresses-served.txt'), addresses.map((a) => `${a}\n`).join(''));
    changed++;
  }
}
console.log(`fmt: ${changed} file(s) rewritten`);
