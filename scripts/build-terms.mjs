// Ingest pipeline: parse data/glossary.md (prose) -> terms.json (structured)
// + llms.txt (flat text for agents). Tolerant by design — the glossary is
// hand-written markdown. Re-run after editing it:  npm run build
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const md = readFileSync(join(root, 'data', 'glossary.md'), 'utf8');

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
writeFileSync(join(root, 'terms.json'), JSON.stringify(terms, null, 2) + '\n');

// llms.txt — the whole glossary as flat text. Small enough (~10KB) to serve
// complete rather than as an index, so an agent needs exactly one fetch.
const inSection = (c) => terms.filter((t) => t.category === c);
const llms = [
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
    ...inSection(c).map((t) => `- **${t.term}**${t.scope ? ` (${t.scope})` : ''}: ${t.definition}`),
    '',
  ]),
].join('\n');
writeFileSync(join(root, 'llms.txt'), llms);

console.log(`parsed ${terms.length} terms across ${sections.length} categories:`);
for (const c of sections) console.log(`  ${String(inSection(c).length).padStart(3)}  ${c}`);
console.log('wrote terms.json, llms.txt');
