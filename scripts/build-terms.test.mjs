// Pins the glossary parser. terms.json and llms.txt are both generated from it,
// and llms.txt is the public agent-facing surface — a parse regression ships
// straight to definari.com with no human in the loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { parseGlossary, serializeTerms, renderLlms } from './build-terms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const glossary = () => readFileSync(join(root, 'data', 'glossary.md'), 'utf8');

test('committed terms.json matches a fresh parse of data/glossary.md', () => {
  // The project rule is "never hand-edit terms.json" — this is what enforces it.
  // Failure means either terms.json was edited directly, or the glossary changed
  // without running `npm run build`.
  const { terms } = parseGlossary(glossary());
  assert.equal(serializeTerms(terms), readFileSync(join(root, 'terms.json'), 'utf8'));
});

test('committed llms.txt matches a fresh render', () => {
  // llms.txt is served complete to agents, so a stale one is a wrong answer
  // published under our name — not merely an out-of-date file.
  const { terms, sections } = parseGlossary(glossary());
  assert.equal(renderLlms(terms, sections), readFileSync(join(root, 'llms.txt'), 'utf8'));
});

test('every entry-shaped line in the glossary actually parses', () => {
  // Neither artifact test above can catch a DROPPED entry: a line the parser
  // skips is absent from both sides of every comparison, so they stay green
  // while the term silently never reaches the site or llms.txt.
  //
  // In another glossary built on the same parser, exactly this hid two
  // losses — one for eight months. Both shapes are checked, because both lose
  // terms silently: a bullet that yields nothing, and a compact project line
  // whose parts are matched individually, so one malformed part vanishes while
  // its siblings still parse.
  const problems = [];

  glossary().split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('>')) return; // parser skips these
    const at = `L${i + 1}: ${line.slice(0, 80)}`;
    const got = parseGlossary(line).terms.length;

    // Bullet marker set tracks the parser's own `[-*]`.
    if (/^[-*]\s+\*\*/.test(line)) {
      if (got === 0) problems.push(`${at}  (bullet parsed to nothing)`);
      return;
    }

    const entry = line.match(/^\*\*(.+?)\*\*\s+[—–-]\s+(.+)$/);
    if (!entry) return; // prose and headers — not entry-shaped
    const want = entry[2].includes('**')
      ? entry[2].split(' · ').filter((p) => p.trim().startsWith('**')).length
      : 1;
    if (got !== want) problems.push(`${at}  (expected ${want} term(s), parsed ${got})`);
  });

  assert.deepEqual(problems, [], 'glossary entries lost by the parser — reword so each term is followed directly by — or –');
});

test('the drop shapes that defeated the parser are detected, not swallowed', () => {
  // Guards the guard: if a future parser change made these parse, the test above
  // would go quiet for the right reason — but if the DETECTOR ever stopped
  // recognising them as entry-shaped, it would go quiet for the wrong one.
  const aside = '- **term** (a.k.a. alias) — definition.';
  const trailing = '**proj** — **subterm** (definition) trailing prose · **other** (second)';

  assert.equal(parseGlossary(aside).terms.length, 0, 'aside-before-dash should still drop');
  assert.match(aside.trim(), /^[-*]\s+\*\*/, 'detector must see it as an entry-shaped bullet');

  assert.equal(parseGlossary(trailing).terms.length, 1, 'one part parses, one is lost');
  const parts = trailing.match(/^\*\*(.+?)\*\*\s+[—–-]\s+(.+)$/)[2].split(' · ');
  assert.equal(parts.filter((p) => p.trim().startsWith('**')).length, 2, 'detector must expect 2');
});
