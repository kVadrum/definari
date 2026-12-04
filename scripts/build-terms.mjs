// Ingest pipeline: parse data/glossary.md (prose) -> public/terms.json
// (structured) + public/llms.txt (flat text for agents). Tolerant by design — the glossary is
// hand-written markdown. Re-run after editing it:  npm run build
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const clean = (s) =>
  s
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [text](url) -> text
    .replace(/\*\*/g, '') // drop bold markers
    .replace(/`/g, '') // drop code ticks
    .replace(/\s+/g, ' ')
    .trim();

// A see-also list is a trailing bracket group on a definition:
//   - **RAG** — retrieval-augmented generation. [see: Embedding, Vector database]
// It must be stripped BEFORE splitScope runs. splitScope accepts any trailing
// bracket group, so a list left in place is consumed whole — targets and all —
// and reported as the scope. The list may sit on either side of the scope tag,
// so both orders match: the second branch stops the match at the see group's
// closing bracket (lookahead) and lets the tag survive for splitScope to find.
const splitSeeAlso = (def) => {
  let m = def.match(/\s*\[see:\s*([^\]]*)\]\s*$/i);
  if (!m) m = def.match(/\s*\[see:\s*([^\]]*)\](?=\s*\[(?:scope:\s*)?[^\]]+\]\s*$)/i);
  if (!m) return { def: def.trim(), seeAlso: null };
  return {
    def: (def.slice(0, m.index) + def.slice(m.index + m[0].length)).trim(),
    // Targets as authored, trimmed only — the gate reports names verbatim,
    // and a cleaned name would not match what is written in the glossary.
    seeAlso: m[1].split(',').map((s) => s.trim()),
  };
};

const splitScope = (def) => {
  const m = def.match(/\s*\[(?:scope:\s*)?([^\]]+)\]\s*$/);
  if (!m) return { def: def.trim(), scope: null };
  return { def: def.slice(0, m.index).trim(), scope: m[1].trim() };
};

const DASH = '[—–-]';

const inSection = (terms, c) => terms.filter((t) => t.category === c);

// Exported for the test suite — terms.json and the public llms.txt are both
// generated from this, so its behavior is pinned by scripts/build-terms.test.mjs
// rather than only by whatever happens to be committed.
export function parseGlossary(md) {
  let section = 'General';
  let group = null;
  const terms = [];
  // Section order as authored in the glossary, and the order llms.txt iterates.
  // Registered when a term lands (see push), never when a heading is seen: a term
  // defined before the first '## ' keeps the default category, and registering on
  // the heading left that category out of this list — dropping those terms from
  // llms.txt while they still appeared in terms.json.
  const sections = [];

  const push = (term, def, scopeHint) => {
    // See-also first, scope second — extraction order is the mechanism, since
    // the two groups may appear in either order on the line.
    const { def: stripped, seeAlso } = splitSeeAlso(def);
    const { def: d, scope } = splitScope(stripped);
    const t = clean(term);
    const definition = clean(d);
    if (!t || !definition) return;
    if (!sections.includes(section)) sections.push(section);
    const entry = { term: t, definition, category: section, scope: scope || scopeHint || group || null };
    // Attached only when a list was authored — an absent key, not an empty
    // array, is what keeps terms.json and llms.txt byte-identical while no
    // term uses the syntax.
    if (seeAlso) entry.seeAlso = seeAlso;
    terms.push(entry);
  };

  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (!line) continue;

    let m;
    if ((m = line.match(/^##\s+(.+)$/))) {
      section = m[1].replace(/^\d+\s*·\s*/, '').trim();
      group = null;
      continue;
    }
    if (line.startsWith('#')) continue;
    if (line.startsWith('>')) continue; // blockquote notes

    if ((m = line.match(new RegExp(`^[-*]\\s+\\*\\*(.+?)\\*\\*\\s+${DASH}\\s+(.+)$`)))) {
      push(m[1], m[2]);
      continue;
    }
    if ((m = line.match(new RegExp(`^\\*\\*(.+?)\\*\\*\\s+${DASH}\\s+(.+)$`)))) {
      if (m[2].includes('**')) {
        group = clean(m[1]);
        for (const part of m[2].split(' · ')) {
          let pm;
          if ((pm = part.match(/^\*\*(.+?)\*\*\s*\((.+)\)\.?$/))) push(pm[1], pm[2], group);
          else if ((pm = part.match(new RegExp(`^\\*\\*(.+?)\\*\\*\\s+${DASH}\\s+(.+)$`)))) push(pm[1], pm[2], group);
        }
        continue;
      }
      push(m[1], m[2]);
      continue;
    }
    if ((m = line.match(/^\*\*(.+?)\*\*\s*\(.+\)\s*$/))) {
      group = clean(m[1]);
      continue;
    }
    if ((m = line.match(/^\*\*(.+?)\*\*\s*$/))) {
      group = clean(m[1]);
      continue;
    }
  }

  const byName = (a, b) => a.term.toLowerCase().localeCompare(b.term.toLowerCase());
  terms.sort((a, b) => sections.indexOf(a.category) - sections.indexOf(b.category) || byName(a, b));
  return { terms, sections };
}

// The drop detector in the test suite catches entries the parser loses; this
// catches the mirror failure — the same term defined twice. The parser happily
// emits both, downstream consumers let the later one win, and nothing reports it.
// Comparison keys on the trimmed, case-folded term so "Agent" and " agent " are
// the same entry — but the term REPORTED is the first spelling encountered, not
// the fold. The only thing anyone does with this message is go find the term in
// data/glossary.md, and a lower-cased headword does not match what is written
// there, so folding the output costs the reader the one search that resolves it.
export function findDuplicateTerms(terms) {
  const seen = new Map();
  for (const { term } of terms) {
    const key = term.trim().toLowerCase();
    const hit = seen.get(key);
    if (hit) hit.count++;
    else seen.set(key, { term: term.trim(), count: 1 });
  }
  return [...seen.values()]
    .filter(({ count }) => count > 1)
    .sort((a, b) => a.term.localeCompare(b.term));
}

// Third authoring gate: a cross-reference pointing at a term that does not
// exist is a broken link on the public glossary, and the parser carries
// targets through faithfully, so nothing else would report it. A target
// resolves through the SAME normalisation a headword got on the way in —
// `clean`, then case-folded — so "[see: embedding]" and "[see: **Embedding**]"
// both reach a term written "Embedding". The names REPORTED are as authored: the messages exist
// to be searched for in data/glossary.md, and a folded name does not match
// what is written there.
export function findBrokenCrossRefs(terms) {
  const names = new Set(terms.map((t) => t.term.trim().toLowerCase()));
  const problems = [];
  for (const { term, seeAlso } of terms) {
    if (!seeAlso) continue;
    const seen = new Set();
    for (const authored of seeAlso) {
      const target = authored.trim();
      // Matched through `clean` because that is what a TERM is stored as — the
      // parser cleans every headword on the way in, so comparing a raw target
      // against a cleaned name compares unlike things and reports "unresolved"
      // for a term that plainly exists. `[see: **RAG**]` is the shape that bites:
      // definitions bold their terms everywhere else in this glossary, so it is
      // the natural thing to write.
      const key = clean(target).toLowerCase();
      // A blank target folds to "" and matches no term, so an empty list or a
      // bare comma reports as unresolved rather than being silently skipped.
      if (!names.has(key)) {
        problems.push({ term: term.trim(), target, kind: 'unresolved' });
        continue;
      }
      if (key === term.trim().toLowerCase()) {
        problems.push({ term: term.trim(), target, kind: 'self' });
        continue;
      }
      // Only healthy targets enter `seen`, so the duplicate fault fires on
      // repeats of a resolvable target; a broken one repeated just reports
      // its own fault again.
      if (seen.has(key)) {
        problems.push({ term: term.trim(), target, kind: 'duplicate' });
        continue;
      }
      seen.add(key);
    }
  }
  return problems;
}

export const serializeTerms = (terms) => JSON.stringify(terms, null, 2) + '\n';

// llms.txt — the whole glossary as flat text. Small enough (~10KB) to serve
// complete rather than as an index, so an agent needs exactly one fetch.
export const renderLlms = (terms, sections) =>
  [
    '# Definari',
    '',
    `> A plain-language, vendor-neutral glossary of AI, agentic engineering, and frontier technology — ${terms.length} terms across ${sections.length} categories. "Define the frontier."`,
    '',
    'Definitions aim to be short, correct, and jargon-light, and to describe the',
    'field rather than any one vendor. This file is generated from the glossary',
    'source and contains every term in full — no further fetches needed.',
    '',
    // A Markdown link, not a bare URL: the llms.txt spec is a list of links, and
    // Lighthouse fails a file with no `[text](url)` in it at all.
    'Content licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).',
    'Attribution: "Definari by KeMeK Network — https://definari.com".',
    '',
    ...sections.flatMap((c) => [
      `## ${c}`,
      '',
      ...inSection(terms, c).map((t) => `- **${t.term}**${t.scope ? ` (${t.scope})` : ''}: ${t.definition}${t.seeAlso ? ` See also: ${t.seeAlso.join(', ')}.` : ''}`),
      '',
    ]),
  ].join('\n');

function build() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { terms, sections } = parseGlossary(readFileSync(join(root, 'data', 'glossary.md'), 'utf8'));

  // Fail before writing anything: regenerating the artifacts from a glossary
  // that defines one term twice would bake the ambiguity into both outputs.
  // exitCode rather than process.exit so the stderr lines flush — a piped
  // stderr (CI) is asynchronous on POSIX and exit() can truncate it.
  const duplicates = findDuplicateTerms(terms);
  if (duplicates.length) {
    for (const { term, count } of duplicates) {
      console.error(`duplicate term: ${term} (${count} entries)`);
    }
    process.exitCode = 1;
    return;
  }

  // Same refusal shape, same reasoning: a build that wrote anyway would
  // publish broken links, so fail before writing anything.
  const broken = findBrokenCrossRefs(terms);
  if (broken.length) {
    for (const { kind, term, target } of broken) {
      console.error(`${kind} cross-reference: ${term}${kind === 'self' ? '' : ` -> "${target}"`}`);
    }
    process.exitCode = 1;
    return;
  }

  writeFileSync(join(root, 'public', 'terms.json'), serializeTerms(terms));
  writeFileSync(join(root, 'public', 'llms.txt'), renderLlms(terms, sections));

  console.log(`parsed ${terms.length} terms across ${sections.length} categories:`);
  for (const c of sections) console.log(`  ${String(inSection(terms, c).length).padStart(3)}  ${c}`);
  console.log('wrote public/terms.json, public/llms.txt');
}

// Only write files when run as a script; importing this module (the tests do)
// must stay side-effect free. argv[1] keeps the path as typed while
// import.meta.url is already symlink-resolved, so the two are compared after
// realpath — otherwise invoking the build through a symlink matches nothing,
// writes nothing, and still exits 0, which reads exactly like a successful build.
const entry = process.argv[1] && existsSync(process.argv[1]) ? realpathSync(process.argv[1]) : null;
if (entry && import.meta.url === pathToFileURL(entry).href) build();
