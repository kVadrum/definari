// Ingest pipeline: parse data/glossary.md (prose) -> terms.json (structured).
// Tolerant by design — the glossary is hand-written markdown. Re-run after
// editing the glossary or adding terms:  npm run build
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

const push = (term, def, scopeHint) => {
  const { def: d, scope } = splitScope(def);
  const t = clean(term);
  const definition = clean(d);
  if (!t || !definition) return;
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

terms.sort((a, b) => a.term.toLowerCase().localeCompare(b.term.toLowerCase()));
writeFileSync(join(root, 'terms.json'), JSON.stringify(terms, null, 2) + '\n');

const cats = [...new Set(terms.map((t) => t.category))];
console.log(`parsed ${terms.length} terms across ${cats.length} categories:`);
for (const c of cats) console.log(`  ${terms.filter((t) => t.category === c).length}  ${c}`);
