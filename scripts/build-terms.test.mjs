// Pins the glossary parser. terms.json and llms.txt are both generated from it
// at deploy, and llms.txt is the public agent-facing surface — a parse regression
// ships straight to definari.com with no human in the loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { findBrokenCrossRefs, findDuplicateTerms, parseGlossary, serializeTerms, renderLlms } from './build-terms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const glossary = () => readFileSync(join(root, 'data', 'glossary.md'), 'utf8');

// A separator outside every `(...)` group divides a term from its definition; the
// same character inside one is prose in an aside that owes no term. Depth is what
// tells them apart: without it every line whose parenthetical happens to contain
// an em dash would read as a lost entry. A colon counts because `**term**: def` is
// a natural thing to write and the parser drops it whole.
function hasSeparator(s) {
  let depth = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === '—' || c === '–' || c === ':' || (c === '-' && s[k - 1] === ' ' && s[k + 1] === ' '))) return true;
  }
  return false;
}

// The bold span that opens a sub-entry: `**term** (` or `**term** —`. Counting
// these is how separator drift is caught, so the trailing class must hold every
// divider the parser's own part regexes accept — the ASCII hyphen included, or the
// legitimate `**a** - x · **b** - y` form reads as zero terms written.
const SUB_ENTRY = /\*\*[^*]+\*\*\s*[(—–-]/g;

// Spliced into the drift cases rather than pasted: a literal non-breaking space is
// invisible in the source, so the case testing drift would read identically to the
// case testing the real separator — and a later editor could not tell them apart.
const NBSP = String.fromCharCode(160);

// `**a** (x) · **b** (y)` — build-terms.mjs expands this shape into one term per
// part, but only on its non-bullet branch. The tell is a ` · ` list with any
// bold-led item: requiring EVERY item bold-led misses the half-converted line,
// while dropping the multi-item requirement would flag a lone entry that merely
// contrasts two bold things in its definition.
function compactParts(def) {
  const parts = def.split(' · ');
  const boldLed = parts.filter((p) => p.trim().startsWith('**')).length;
  return parts.length > 1 && boldLed >= 1 ? parts.length : 0;
}

// The parser's part-term capture, mirrored so the interior-bold mangle described
// at the entry-level check below can be caught inside a compact part too.
const PART_TERM = /^\*\*(.+?)\*\*\s*[(—–-]/;

// Finds entries the parser loses. The two artifact tests above cannot see a
// DROPPED entry: a line the parser skips is absent from both sides of each
// comparison, so they stay green while the term silently never reaches the site
// or llms.txt. In another glossary built on the same parser, exactly this hid
// two losses — one for eight months.
//
// The load-bearing constraint: this must decide "was that meant to be an entry?"
// WITHOUT reusing the parser's own entry regexes. Asking those only ever returns
// the answer the parser already gave, so every line they reject — precisely the
// lost ones — would read as prose and the gate would be a tautology. Two
// independent intent markers are used instead: a bullet marker, and a separator
// dash outside every paren group.
function lostEntries(md) {
  const problems = [];

  md.split('\n').forEach((raw, i) => {
    const shown = raw.trim();
    // `>`, `+` and `1.` are markers build-terms.mjs knows nothing about, so a term
    // written behind one is dropped whole. Strip them before classifying, so a line
    // is judged on what it says rather than on a marker the parser cannot see.
    const line = shown.replace(/^(?:[>+]\s*|\d+\.\s+)+/, '');
    const at = `L${i + 1}: ${shown.slice(0, 80)}`;
    // Intent is read off the stripped line, but the yield must be measured on the
    // real one — stripping a marker the parser chokes on would otherwise hand back
    // the terms it never actually produced.
    const got = parseGlossary(shown).terms.length;
    // Marker set tracks the parser's own `[-*]` — a `*` bullet is a real entry
    // there, so a detector that only knew `-` would skip what it must catch.
    const bulleted = /^[-*]\s+/.test(line);
    const bullet = /^[-*]\s+\*\*/.test(line);

    // Every bullet in this glossary is an entry, so a bullet that opens
    // no bold term is a forgotten `**` rather than prose. That is the likeliest
    // authoring slip here, and the parser drops the line whole.
    if (bulleted && !bullet) {
      problems.push(`${at}  (bullet with no bold term — wrap the term in **)`);
      return;
    }

    // A bullet marker declares entry intent on its own. An unbulleted line needs a
    // positive signal, because most `**`-leading lines in the file owe no term —
    // prose lead-ins and bold subheaders.
    if (!bullet) {
      const lead = line.match(/^\*\*(.+?)\*\*/);
      // A term is not a sentence, so a bold span closing on sentence punctuation is
      // a prose lead-in (`**Living doc.** Append, don't rewrite — …`) even when the
      // sentence after it happens to contain a dash.
      if (!lead || /[.!?]$/.test(lead[1])) return;
      if (!hasSeparator(line.slice(lead[0].length))) return;
    }

    const entry = line.match(/^(?:[-*]\s+)?\*\*(.+?)\*\*\s+[—–-]\s+(.+)$/);
    if (!entry) {
      problems.push(`${at}  (entry-shaped but matched no parser branch — put the term directly before the — or –)`);
      return;
    }
    const [, term, def] = entry;

    // The term capture is non-greedy but still backtracks across interior bold, so
    // `**a**, **b** — def` yields ONE term literally named "a, b" and the rest are
    // never terms at all. The branch above steers you into this, since "put the
    // term directly before the dash" is exactly how a flagged aside gets reworded.
    if (term.includes('**')) {
      problems.push(`${at}  (several bold terms share one definition — give each its own line)`);
      return;
    }

    if (bullet) {
      // The parser expands `**a** (x) · **b** (y)` only on its unbulleted branch;
      // behind a marker the same text collapses into one term named after the first.
      //
      // Counted off the sub-entries WRITTEN as well as off the ` · ` split, because
      // the split alone cannot see a drifted separator: an NBSP or a comma leaves
      // one part, `compactParts` returns 0, and `got` is 1 because the bullet did
      // parse — so both signals read clean and the branch stays silent on the
      // compound fault, which is the one that loses the MOST terms. Neither count
      // subsumes the other (a trailing plain part lifts the split above the written
      // count), so the larger wins. The cost is the same aggressiveness the
      // unbulleted branch already accepts: a definition that merely quotes two bold
      // words before dashes reads as a collapsed list. A reword is cheaper than a
      // silently dropped entry.
      const n = Math.max(compactParts(def), (def.match(SUB_ENTRY) || []).length);
      if (n > 1) problems.push(`${at}  (compact line behind a bullet marker — all ${n} parts collapse into one term)`);
      else if (got === 0) problems.push(`${at}  (bullet parsed to nothing)`);
      return;
    }

    if (!def.includes('**')) {
      if (got !== 1) problems.push(`${at}  (expected 1 term, parsed ${got})`);
      return;
    }

    // Compact line. Every ` · ` part is matched on its own, so a part the parser
    // cannot match is discarded outright rather than folded into a sibling's
    // definition — every part owes a term, bold-led or not.
    const parts = def.split(' · ');
    if (got !== parts.length) {
      problems.push(`${at}  (expected ${parts.length} term(s), parsed ${got})`);
      return;
    }
    if (parts.some((p) => PART_TERM.exec(p)?.[1].includes('**'))) {
      problems.push(`${at}  (several bold terms share one definition — give each its own line)`);
      return;
    }
    // Counts alone cannot see separator DRIFT: put a non-breaking space, a bullet
    // or a comma where ` · ` belongs and the greedy `(...)` capture swallows every
    // sibling into the first part's definition while the count still matches. An
    // NBSP is the dangerous one — it is visually identical to the real separator.
    const written = (def.match(SUB_ENTRY) || []).length;
    if (written !== parts.length) {
      problems.push(`${at}  (${written} terms written, ${parts.length} reachable — parts must be separated by " · ")`);
    }
  });

  return problems;
}

test('every entry-shaped line in the glossary actually parses', () => {
  assert.deepEqual(lostEntries(glossary()), [], 'glossary entries the parser loses — each line above says how');
});

// The two tests below pin the DETECTOR itself. Without them the gate is only ever
// exercised against a glossary it already passes — green forever, and silent about
// every shape it cannot see.
test('the drop detector catches each shape that loses a term', () => {
  // Each case pins the REASON, not just that something was flagged. A bare count
  // lets a narrowed detector keep passing by reporting the right number of problems
  // for the wrong cause — which is how the `*` bullet marker and the en-dash
  // separator were both silently droppable while this test stayed green.
  for (const [why, line, expected] of [
    ['bullet with an aside before the dash', '- **t** (a.k.a. x) — def.', 'no parser branch'],
    ['bullet with a balanced aside', '- **t** (a.k.a. **x**) — def.', 'no parser branch'],
    ['bullet using a colon instead of a dash', '- **t**: def.', 'no parser branch'],
    ['bullet with no space after the dash', '- **t** —def.', 'no parser branch'],
    ['star bullet with an aside before the dash', '* **t** (a.k.a. x) — def.', 'no parser branch'],
    ['bullet with the bold forgotten', '- t — def.', 'bullet with no bold term'],
    ['bullet whose definition is only a bracket tag', '- **t** — [something]', 'bullet parsed to nothing'],
    ['unbulleted entry with an aside before the dash', '**t** (a.k.a. x) — def.', 'no parser branch'],
    ['unbulleted entry with an en-dash separator', '**t** (a.k.a. x) – def.', 'no parser branch'],
    ['unbulleted entry with a hyphen separator', '**t** (a.k.a. x) - def.', 'no parser branch'],
    ['unbulleted entry with no space after the dash', '**t** —def.', 'no parser branch'],
    ['several bold terms sharing one definition', '- **a**, **b** — def.', 'several bold terms'],
    ['a term written behind a blockquote marker', '> - **t** — def.', 'bullet parsed to nothing'],
    ['a term written behind a plus marker', '+ **t** — def.', 'expected 1 term, parsed 0'],
    ['a term written behind an ordered-list marker', '1. **t** — def.', 'expected 1 term, parsed 0'],
    // `includes("**")` sends this down the compact branch, where the lone part is
    // not bold-led, so nothing is pushed and the whole entry disappears.
    ['unbulleted entry whose definition merely contains bold', '**t** — see **elsewhere** for this.', 'expected 1 term(s), parsed 0'],
    // Separator drift: the count still matches, so only the written-vs-reachable
    // check sees it. The NBSP case is indistinguishable by eye.
    ['compact parts joined by a comma', '**proj** — **a** (x), **b** (y)', 'terms written'],
    ['compact parts joined by a non-breaking space', '**proj** — **a** (x)' + NBSP + '·' + NBSP + '**b** (y)', 'terms written'],
    ['aside on a compact line', '**proj** (the thing) — **a** (x) · **b** (y)', 'no parser branch'],
    ['compact line behind a bullet marker', '- **proj** — **a** (x) · **b** (y)', 'behind a bullet marker'],
    ['compact line behind a bullet, one part not bold-led', '- **proj** — **a** (x) · and also **b** (y)', 'behind a bullet marker'],
    // Both faults at once — behind a marker AND with a drifted separator. Each is
    // caught alone, and until the branch counted written sub-entries they cancelled:
    // the split saw one part so the compact check stood down, and the bullet did
    // parse so the parsed-to-nothing check stood down too.
    ['compact behind a bullet, separator drifted to a comma', '- **proj** — **a** (x), **b** (y)', 'behind a bullet marker'],
    ['compact behind a bullet, separator drifted to a non-breaking space', '- **proj** — **a** (x)' + NBSP + '· **b** (y)', 'behind a bullet marker'],
    // A plain trailing part keeps the ` · ` split above the written-sub-entry count,
    // so the split must stay in the comparison rather than be replaced by it.
    ['compact behind a bullet, trailing part with no bold at all', '- **proj** — **a** (x) · and some prose', 'behind a bullet marker'],
    ['compact part that is not bold-led', '**proj** — **a** (x) · and also **b** (y)', 'expected 2 term(s), parsed 1'],
    ['unbulleted entry using a colon instead of a dash', '**t**: def.', 'no parser branch'],
    ['two bold terms inside one compact part', '**proj** — **a**, **b** (x) · **c** (y)', 'several bold terms'],
  ]) {
    const found = lostEntries(line);
    assert.equal(found.length, 1, `detector missed: ${why} — ${line}`);
    assert.ok(found[0].includes(expected), `wrong reason for ${why}: got "${found[0]}", wanted "${expected}"`);
  }
});

test('the drop detector stays quiet on lines that owe no term', () => {
  // Widening the detector is only safe while this holds: the real glossary carries
  // prose, blockquote notes, headings and a rule line, and none of them owe a term.
  for (const line of [
    '# DEFINARI',
    '## 7 · Frontier (growing)',
    '---',
    'A plain-language, vendor-neutral glossary of the language of frontier',
    'technology — **starting with AI and agentic engineering**, growing outward to',
    'Definitions aim to be short, correct, and jargon-light. A living resource —',
    '> Starts with AI; this section will broaden into bleeding-edge computing,',
    '*Definari · clear definitions for the frontier of technology · a public work.*',
    '- **t** — a normal entry.',
    '- **top-p / top-k sampling** — nucleus cutoff / fixed-count cutoff.',
    '- **t** — a normal entry that ends with a tag. [something]',
    '**proj** — **a** (x) · **b** (y)',
    // Dash-separated compact parts are a shape the parser genuinely supports, so
    // the written-vs-parts count must accept the ASCII hyphen as a divider too.
    '**proj** — **a** - x · **b** - y',
    // Prose lead-ins may carry a dash in the sentence that follows the bold span.
    '**Bold lead.** A sentence — with a dash in it.',
    '> **Bold lead.** A sentence — with a dash in it.',
    '**Runtimes / frameworks**',
    // See-also groups postdate this detector, and the real glossary uses none —
    // so without these the first authored cross-reference is the first time the
    // two features meet, in a commit about content rather than about parsing.
    // The colon inside `[see: …]` is the hazard: `hasSeparator` counts depth on
    // parentheses only, so a bracket group cannot hide one from it.
    '- **t** — a normal entry. [see: Other]',
    '- **t** — a normal entry. [see: Other, Another]',
    '- **t** — a normal entry. [see: Other] [scope: x]',
    '- **t** — a normal entry. [scope: x] [see: Other]',
    '**t** — an unbulleted entry. [see: Other]',
  ]) {
    assert.deepEqual(lostEntries(line), [], `false positive on: ${line}`);
  }
});

// ── duplicate terms — the drop detector's mirror ─────────────────────────────
// The detector above catches entries the parser LOSES. These catch the opposite:
// the same term defined twice. Both artifact tests stay green through it, because
// a duplicate appears identically on both sides of each comparison — terms.json
// simply carries two objects and the later definition wins wherever a consumer
// keys by term.

const asTerms = (names) => names.map((term) => ({ term }));

test('findDuplicateTerms flags every shape of repeat', () => {
  // Cases pin the reported term and count, not merely that something was flagged:
  // a detector narrowed to exact string equality would still return the right
  // NUMBER of problems on the first case while missing every one below it.
  //
  // The reported spelling is pinned for the same reason. Comparison folds case,
  // so it would be natural to report the fold — and then the message names a term
  // that does not appear in data/glossary.md, defeating the only search the
  // reader is going to run. Each case below spells the expectation as authored.
  for (const [why, names, expected] of [
    ['an exact repeat', ['Agent', 'Agent'], [{ term: 'Agent', count: 2 }]],
    ['a repeat differing only in case', ['Agent', 'agent'], [{ term: 'Agent', count: 2 }]],
    ['a repeat differing only in surrounding space', ['Agent', ' Agent '], [{ term: 'Agent', count: 2 }]],
    ['three definitions of one term', ['RAG', 'rag', 'Rag'], [{ term: 'RAG', count: 3 }]],
    ['an all-caps term reported as written rather than folded', ['LLM', 'llm'], [{ term: 'LLM', count: 2 }]],
    [
      'two duplicated terms, reported alphabetically rather than in encounter order',
      ['Zeta', 'zeta', 'Alpha', 'alpha'],
      [{ term: 'Alpha', count: 2 }, { term: 'Zeta', count: 2 }],
    ],
  ]) {
    assert.deepEqual(findDuplicateTerms(asTerms(names)), expected, why);
  }
});

test('findDuplicateTerms stays quiet when no term repeats', () => {
  // The counter-pressure on the case-folding above: fold too hard — on punctuation,
  // or on a prefix — and legitimately distinct headwords start reporting as one.
  for (const [why, names] of [
    ['an empty glossary', []],
    ['a lone term', ['Agent']],
    ['distinct terms sharing a stem', ['Agent', 'Agentic', 'Agency']],
    ['a term that is a prefix of another', ['top-p', 'top-p / top-k sampling']],
    ['terms differing only by punctuation', ['fine-tuning', 'fine tuning']],
  ]) {
    assert.deepEqual(findDuplicateTerms(asTerms(names)), [], `false positive on ${why}`);
  }
});

test('the committed glossary defines no term twice', () => {
  const { terms } = parseGlossary(glossary());
  assert.deepEqual(findDuplicateTerms(terms), [], 'terms defined more than once — the later definition wins downstream');
});

// Running the real script against fixture content is the only way to reach the
// refusal as Cloudflare sees it: a non-zero exit with nothing written. That lives
// in build.mjs's main(), which nothing imports, and the script derives its root
// from its own location, so the fixture must sit beside COPIES. A symlink resolves
// back to the real scripts/ — the entry guard is written against realpath — and
// would rebuild the real dist/ from a two-term glossary.
function runBuild(glossaryText, { appJs = "const VERSION = '__VERSION__';\n", extra = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'definari-build-'));
  try {
    for (const d of ['data', 'scripts', 'site']) mkdirSync(join(dir, d));
    for (const f of ['build.mjs', 'build-terms.mjs']) copyFileSync(join(root, 'scripts', f), join(dir, 'scripts', f));
    writeFileSync(join(dir, 'package.json'), '{"version": "9.8.7"}\n');
    writeFileSync(join(dir, 'site', 'app.js'), appJs);
    for (const [f, text] of Object.entries(extra)) writeFileSync(join(dir, f), text);
    writeFileSync(join(dir, 'data', 'glossary.md'), glossaryText);
    // Timeout because `node --test` imposes none: a script that hangs would hang
    // CI rather than fail it, and a gate that can hang is worse than one that is
    // merely wrong — nobody reads a run that never ends.
    const run = spawnSync(process.execPath, [join(dir, 'scripts', 'build.mjs')], { encoding: 'utf8', timeout: 30_000 });
    // Read now: the finally below deletes the fixture tree.
    const read = (f) => (existsSync(join(dir, 'dist', f)) ? readFileSync(join(dir, 'dist', f), 'utf8') : null);
    const dist = Object.fromEntries(['app.js', 'terms.json', 'llms.txt'].map((f) => [f, read(f)]));
    return { ...run, wrote: existsSync(join(dir, 'dist')) || existsSync(join(dir, 'dist.tmp')), dist };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const FIXTURE = ['## Letters', '', '- **Alpha** — the first letter.', '- **Beta** — the second letter.', ''].join('\n');

test('the build writes its artifacts when no term repeats', () => {
  // Positive control for the test below, and the reason it is worth its runtime:
  // a fixture tree broken for ANY unrelated reason — a copy that did not land, a
  // path that does not resolve — exits non-zero and writes nothing, which is
  // exactly what the duplicate test asserts. Without this, that test passes while
  // proving nothing about duplicates.
  const run = runBuild(FIXTURE);
  assert.equal(run.status, 0, `clean build failed: ${run.stderr}`);
  assert.ok(run.wrote, 'clean build wrote no artifacts');
});

test('the build refuses to write when a term is defined twice', () => {
  // The exit status is what stops a Cloudflare deploy, so the refusal is pinned
  // as a process outcome, not only as a list of errors from buildSite().
  const run = runBuild(`${FIXTURE}- **alpha** — a second, conflicting definition.\n`);
  // `status === 1`, not `!== 0`: a process killed by a signal reports status null,
  // which is `!== 0` and would read as a correct refusal. The interesting failures
  // here — a hang hitting the timeout, an OOM — all arrive as null.
  assert.equal(run.status, 1, `expected a clean refusal, got status=${run.status} stderr=${run.stderr}`);
  assert.match(run.stderr, /duplicate term: Alpha \(2 entries\)/);
  assert.ok(!run.wrote, 'wrote dist/ anyway — the ambiguity is baked into terms.json and llms.txt');
});

// ── see-also cross-references ────────────────────────────────────────────────
// A dangling cross-reference is a broken link on a public glossary, and the
// parser carries targets through faithfully, so no earlier gate sees it.

// Two terms to point at, so a reference can be resolvable or not by choice
// rather than by accident of the fixture having nothing in it.
const refs = (body) => parseGlossary(`## S\n${body}\n- **Embedding** — a vector.`).terms;
const ragIn = (body) => refs(body).find((t) => t.term === 'RAG');

test('a see-also group is extracted whichever side of the scope tag it sits on', () => {
  // The load-bearing case. `splitScope` matches ANY trailing bracket group, so a
  // see-also list left in place is swallowed whole and reported as the scope —
  // silently, since a scope of "see: Embedding" is a perfectly valid string. That
  // makes extraction ORDER the mechanism, and these cases are what pin it. The
  // legacy bare tag is here too: it predates this syntax and must keep working.
  for (const [why, line, expected] of [
    ['see alone', '- **RAG** — g. [see: Embedding]', { scope: null, seeAlso: ['Embedding'] }],
    ['see then scope', '- **RAG** — g. [see: Embedding] [scope: ir]', { scope: 'ir', seeAlso: ['Embedding'] }],
    ['scope then see', '- **RAG** — g. [scope: ir] [see: Embedding]', { scope: 'ir', seeAlso: ['Embedding'] }],
    ['scope alone', '- **RAG** — g. [scope: ir]', { scope: 'ir', seeAlso: undefined }],
    ['legacy bare tag', '- **RAG** — g. [something]', { scope: 'something', seeAlso: undefined }],
  ]) {
    const t = ragIn(line);
    assert.equal(t.definition, 'g.', `${why}: bracket groups must leave the definition`);
    assert.equal(t.scope, expected.scope, why);
    assert.deepEqual(t.seeAlso, expected.seeAlso, why);
  }
});

test('a term with no cross-references carries no seeAlso key at all', () => {
  // Not cosmetic: an absent key rather than an empty array is the whole reason
  // terms.json and llms.txt stay byte-identical while the glossary uses none of
  // this. Emitting `seeAlso: []` would rewrite every entry on the next build.
  assert.ok(!('seeAlso' in ragIn('- **RAG** — g.')), 'empty seeAlso must be omitted, not emitted');
});

test('findBrokenCrossRefs flags every broken shape', () => {
  for (const [why, body, expected] of [
    ['a target no term defines', '- **RAG** — g. [see: Vectore database]', [{ term: 'RAG', target: 'Vectore database', kind: 'unresolved' }]],
    ['a term pointing at itself', '- **RAG** — g. [see: RAG]', [{ term: 'RAG', target: 'RAG', kind: 'self' }]],
    ['the same target twice', '- **RAG** — g. [see: Embedding, Embedding]', [{ term: 'RAG', target: 'Embedding', kind: 'duplicate' }]],
    // A bare comma and an empty group both fold to "", which matches no term.
    // Reported rather than skipped: silently dropping it hides the typo.
    ['a blank target between commas', '- **RAG** — g. [see: Embedding, , Embedding]', [{ term: 'RAG', target: '', kind: 'unresolved' }, { term: 'RAG', target: 'Embedding', kind: 'duplicate' }]],
    ['an entirely empty group', '- **RAG** — g. [see: ]', [{ term: 'RAG', target: '', kind: 'unresolved' }]],
    // Duplicate wins over unresolved here because the mixed spellings resolve to
    // one term — which only holds while targets are matched through `clean`.
    ['one target written two ways', '- **RAG** — g. [see: Embedding, **embedding**]', [{ term: 'RAG', target: '**embedding**', kind: 'duplicate' }]],
  ]) {
    assert.deepEqual(findBrokenCrossRefs(refs(body)), expected, why);
  }
});

test('findBrokenCrossRefs stays quiet on references that resolve', () => {
  // The counter-pressure. A target is matched through the same `clean` + fold a
  // HEADWORD got on the way in, because comparing a raw target against a cleaned
  // name compares unlike things — and definitions bold their terms everywhere
  // else here, so `[see: **Embedding**]` is the natural thing to write.
  for (const [why, body] of [
    ['an exact match', '- **RAG** — g. [see: Embedding]'],
    ['a lower-cased target', '- **RAG** — g. [see: embedding]'],
    ['a bold-wrapped target', '- **RAG** — g. [see: **Embedding**]'],
    ['a code-ticked target', '- **RAG** — g. [see: `Embedding`]'],
    ['a padded target', '- **RAG** — g. [see:   Embedding  ]'],
    ['no cross-references at all', '- **RAG** — g.'],
    ['a legacy bare tag, which is a scope and not a reference', '- **RAG** — g. [something]'],
  ]) {
    assert.deepEqual(findBrokenCrossRefs(refs(body)), [], `false positive on ${why}`);
  }
});

test('llms.txt passes the checks Lighthouse runs on it', () => {
  // Both patterns are copied from Lighthouse's own audit
  // (core/audits/agentic/llms-txt.js): an H1 and at least one Markdown link.
  // Nothing else here would notice the file losing either.
  const { terms, sections } = parseGlossary(glossary());
  const out = renderLlms(terms, sections);
  assert.match(out, /^[^\S\r\n]*#[^\S\r\n]+.+/m, 'no H1');
  assert.match(out, /\[[^[\]\r\n]+\]\([^)\r\n]+\)/, 'no Markdown link');
});

test('llms.txt renders cross-references, and renders nothing when there are none', () => {
  const { terms, sections } = parseGlossary('## S\n- **RAG** — g. [see: Embedding, Vector]\n- **Embedding** — v.\n- **Vector** — v.');
  const lines = renderLlms(terms, sections).split('\n').filter((l) => l.startsWith('- **'));
  assert.ok(lines.includes('- **RAG**: g. See also: Embedding, Vector.'), lines.join('\n'));
  assert.ok(lines.includes('- **Embedding**: v.'), 'a term without references must gain no trailing marker');
});

test('the build refuses to write when a cross-reference is broken', () => {
  // Spawned for the same reason as the duplicate gate.
  const run = runBuild(`${FIXTURE}- **Gamma** — the third letter. [see: Delta]\n`);
  assert.equal(run.status, 1, `expected a clean refusal, got status=${run.status} stderr=${run.stderr}`);
  assert.match(run.stderr, /unresolved cross-reference: Gamma -> "Delta"/);
  assert.ok(!run.wrote, 'wrote dist/ anyway — a broken link is now baked into llms.txt');
});

// ── the version and the site tree ────────────────────────────────────────────

test('the build writes package.json\'s version into app.js, and the parse beside it', () => {
  const run = runBuild(FIXTURE, { appJs: "const A = 1;\nconst VERSION = '__VERSION__';\nconst B = 2;\n" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.dist['app.js'], "const A = 1;\nconst VERSION = '9.8.7';\nconst B = 2;\n");
  assert.equal(run.dist['terms.json'], serializeTerms(parseGlossary(FIXTURE).terms));
  const { terms, sections } = parseGlossary(FIXTURE);
  assert.equal(run.dist['llms.txt'], renderLlms(terms, sections));
});

test('the build refuses an app.js without the version placeholder', () => {
  // A hard-coded version would build fine and show a stale release in the colophon.
  const run = runBuild(FIXTURE, { appJs: "const VERSION = '1.2.3';\n" });
  assert.equal(run.status, 1, `expected a clean refusal, got status=${run.status} stderr=${run.stderr}`);
  assert.match(run.stderr, /site\/app\.js has no `const VERSION = '__VERSION__';` line/);
  assert.ok(!run.wrote, 'wrote dist/ anyway');
});

test('the build refuses a generated file left in site/', () => {
  const run = runBuild(FIXTURE, { extra: { 'site/terms.json': '[]\n' } });
  assert.equal(run.status, 1, `expected a clean refusal, got status=${run.status} stderr=${run.stderr}`);
  assert.match(run.stderr, /site\/terms\.json exists, but the build generates it/);
  assert.ok(!run.wrote, 'wrote dist/ anyway');
});
