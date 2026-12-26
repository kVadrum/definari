// npm run fmt's one lasting write: data/addresses-served.txt, which only grows.
// The script is SPAWNED beside a copy of terms.mjs, because it derives its root
// from its own location and does its work on import.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical } from './terms.mjs';

const scripts = dirname(fileURLToPath(import.meta.url));
const entry = (term, section = 'letters') => ({
  term, aliases: [], scope: null, section, subsection: null, status: null, definition: `the letter ${term}.`,
  note: null, origin: null, sources: [], related: [], distinct_from: [], added: '2026-06-22', verified: null,
});

// `terms` maps a file's name to its entry. alpha has been published, and so has
// /term/old, which now redirects to it.
function runFmt(terms, served = '/section/letters\n/term/alpha\n/term/old\n') {
  const dir = mkdtempSync(join(tmpdir(), 'definari-fmt-'));
  try {
    for (const d of ['data/terms', 'scripts', 'site']) mkdirSync(join(dir, d), { recursive: true });
    for (const f of ['fmt.mjs', 'terms.mjs']) copyFileSync(join(scripts, f), join(dir, 'scripts', f));
    const slugs = Object.keys(terms).sort().map((s) => `${s}\n`).join('');
    // The ceiling is this fixture's own count, so it refuses nothing here itself.
    const copied = join(dir, 'scripts', 'terms.mjs');
    writeFileSync(copied, readFileSync(copied, 'utf8').replace(/UNVERIFIED_CEILING = \d+;/, `UNVERIFIED_CEILING = ${Object.keys(terms).length};`));
    for (const [slug, e] of Object.entries(terms)) writeFileSync(join(dir, 'data', 'terms', `${slug}.json`), canonical(e));
    for (const [f, text] of Object.entries({
      'site/index.html': '<main id="entries"></main>\n',
      'data/sections.json': JSON.stringify([{ slug: 'letters', name: 'Letters', subsections: [] }]),
      'data/unverified.txt': slugs,
      'data/unverified-snapshot.txt': slugs,
      'data/redirects.json': '{"/term/old": "/term/alpha"}\n',
      'data/legacy-anchors.json': '{"old": "alpha"}\n',
      'data/addresses-served.txt': served,
    })) writeFileSync(join(dir, f), text);
    const run = spawnSync(process.execPath, [join(dir, 'scripts', 'fmt.mjs')], { encoding: 'utf8', timeout: 30_000 });
    return { ...run, before: served, after: readFileSync(join(dir, 'data', 'addresses-served.txt'), 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const leftAlone = (run, message) => {
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, message);
  assert.equal(run.after, run.before);
};

test('fmt adds a new page\'s address and keeps a retired one', () => {
  const run = runFmt({ alpha: entry('alpha'), beta: entry('beta') });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.after, '/section/letters\n/term/alpha\n/term/beta\n/term/old\n');
});

test('fmt lists no address from a store with a problem', () => {
  // Listed, a mistyped address would outlive its correction and then ask for a redirect.
  leftAlone(runFmt({ alpha: entry('alpha'), 'beta-typo': entry('beta') }), /left as it is[^]*beta-typo\.json/);
  leftAlone(runFmt({ alpha: entry('alpha'), beta: entry('beta', 'lettres') }), /left as it is[^]*lettres/);
});

test('fmt does not rebuild a lost list, which would drop every retired address', () => {
  leftAlone(runFmt({ alpha: entry('alpha') }, ''), /left as it is[^]*restore it from git/);
});
