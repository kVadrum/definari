// Ingest pipeline: parse data/glossary.md (prose) -> terms.json (structured)
// + llms.txt (flat text for agents). Tolerant by design — the glossary is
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
    const { def: d, scope } = splitScope(def);
    const t = clean(term);
    const definition = clean(d);
    if (!t || !definition) return;
    if (!sections.includes(section)) sections.push(section);
    terms.push({ term: t, definition, category: section, scope: scope || scopeHint || group || null });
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
    'Content licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).',
    'Attribution: "Definari by KeMeK Network — https://definari.com".',
    '',
    ...sections.flatMap((c) => [
      `## ${c}`,
      '',
      ...inSection(terms, c).map((t) => `- **${t.term}**${t.scope ? ` (${t.scope})` : ''}: ${t.definition}`),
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

  writeFileSync(join(root, 'terms.json'), serializeTerms(terms));
  writeFileSync(join(root, 'llms.txt'), renderLlms(terms, sections));

  console.log(`parsed ${terms.length} terms across ${sections.length} categories:`);
  for (const c of sections) console.log(`  ${String(inSection(terms, c).length).padStart(3)}  ${c}`);
  console.log('wrote terms.json, llms.txt');
}

// Only write files when run as a script; importing this module (the tests do)
// must stay side-effect free. argv[1] keeps the path as typed while
// import.meta.url is already symlink-resolved, so the two are compared after
// realpath — otherwise invoking the build through a symlink matches nothing,
// writes nothing, and still exits 0, which reads exactly like a successful build.
const entry = process.argv[1] && existsSync(process.argv[1]) ? realpathSync(process.argv[1]) : null;
if (entry && import.meta.url === pathToFileURL(entry).href) build();
