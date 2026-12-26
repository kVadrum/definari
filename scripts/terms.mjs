// The term store and its gates. One JSON file per sense, data/terms/<slug>.json,
// beside data/sections.json (the taxonomy), data/unverified.txt (the entries
// that predate stored sources), data/unverified-snapshot.txt (that list, frozen)
// and data/legacy-anchors.json (old /#… links), data/redirects.json (old
// addresses) and data/addresses-served.txt (every address there has been), plus
// the ids in site/index.html, which no slug may reuse.
// This module reads, checks and renders them and writes nothing:
// scripts/build.mjs writes dist/ from it, and scripts/fmt.mjs rewrites files
// into canonical form.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const STATUSES = ['established', 'emerging', 'contested', 'historical'];
export const KINDS = ['primary', 'secondary'];

// Field order is part of the format. A file must equal its canonical
// serialization, so an edit diffs as the lines it changed and nothing else.
export const FIELDS = ['term', 'aliases', 'scope', 'section', 'subsection', 'status', 'definition', 'note',
  'origin', 'sources', 'related', 'distinct_from', 'added', 'verified'];
export const SOURCE_FIELDS = ['url', 'title', 'publisher', 'year', 'kind', 'opened', 'archived'];

export const MAX_DEFINITION_WORDS = 40;
export const MAX_NOTE_WORDS = 80;

// The ratchet on data/unverified.txt, which lists the entries written before
// sources were stored. Only an entry added by the cutoff, the last day a legacy
// entry was written, may be on it, and never more of them than the ceiling.
// The ceiling equals the list's length (a test holds them together), so
// verifying a legacy entry lowers it.
// The count alone let one entry be swapped for another: verify one, list a new
// unsourced file with an old `added` date, and every number still agreed. So
// membership is frozen too. data/unverified-snapshot.txt is the list as it stood
// on 2026-12-06 and never changes; an entry may be listed only if the snapshot
// holds it, or if a snapshot entry that is gone was renamed to it, which
// data/legacy-anchors.json records for every rename. A rename is taken on
// trust: deleting a snapshot entry and mapping it onto a new unsourced file is
// still a swap, so a new mapping onto a listed entry is a review stop, as any
// change to the snapshot is.
export const LEGACY_CUTOFF = '2026-12-04';
export const UNVERIFIED_CEILING = 0;

// The one slug rule. A slug is the headword's full form, lowercase ASCII with
// hyphens. The symbols that carry meaning are spelled out, so "A* search" and
// "A search" cannot collide; accents fold to their letters, and an apostrophe
// joins rather than splits ("Moore's law" -> moores-law), whichever of the
// four apostrophe-like characters it is written with.
// Letters with no decomposition are spelled the way their names are written in
// English ("β-VAE" -> beta-vae), so a slug never silently drops a letter.
const SPELLED = { '*': ' star ', '+': ' plus ', '&': ' and ', '@': ' at ' };
const LATIN = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', ł: 'l', þ: 'th', ı: 'i' };
const GREEK = Object.fromEntries('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega'
  .split(' ').map((name, i) => [String.fromCodePoint(0x3b1 + i + (i >= 17 ? 1 : 0)), ` ${name} `]));
GREEK['ς'] = ' sigma ';
export const slugify = (text) => text
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/['‘’ʼ]/g, '')
  .replace(/[*+&@]/g, (c) => SPELLED[c])
  .replace(/[ßæœøđðłþı]/g, (c) => LATIN[c])
  .replace(/[\u03b1-\u03c9]/g, (c) => GREEK[c] ?? '-')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// A pattern reads 123 as "123", so a number in the JSON would pass it alone.
const isSlug = (s) => typeof s === 'string' && SLUG.test(s);

// The addresses the store gives pages to: one per entry, and one per section
// that holds an entry. Each has a Markdown twin at the same address plus .md.
const ADDRESS = /^\/(term|section)\/[a-z0-9]+(-[a-z0-9]+)*$/;
export const liveAddresses = (entries) => [...new Set(entries.flatMap(({ slug, entry }) => [
  `/term/${slug}`, ...(typeof entry?.section === 'string' ? [`/section/${entry.section}`] : []),
]))].sort();
// What data/legacy-anchors.json calls the page at an address.
const anchorTo = (address) => address.replace(/^\/term\//, '').replace(/^\/section\//, 'section-');
// Cloudflare applies at most 2,000 static redirects from one _redirects file.
// Each entry in data/redirects.json takes six (renderRedirects).
export const MAX_REDIRECTS = 333;

// Comparison folds case, width and spacing, so "RAG" and " rag " are one name.
// Messages quote names as written, because they exist to be searched for in the
// files, and a folded name does not match what is there.
const fold = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

// Two names are one when their slugs are, so "chain of thought" and
// "chain-of-thought" collide as they would in a URL, and the term pages list
// them as senses of one word. A name with nothing to slug falls back to its
// folded form rather than colliding with every other.
export const nameKey = (s) => slugify(s) || fold(s);

// A real calendar date: Date rolls 2026-02-30 over into March, so the round trip catches it.
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const isText = (s) => typeof s === 'string' && s.trim() !== '' && s === s.trim();
// Control and format characters, the Unicode line and paragraph separators, and
// every default-ignorable code point: line breaks to many readers, or text a
// reader cannot see (bidi overrides, zero-width characters, the tag characters
// and variation selectors that smuggle instructions to models, Hangul fillers).
// The braille blank is neither, and renders as nothing, so it is named.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
const LINK = /[a-z][a-z0-9+.-]*:\/\/|www\.|\b(?:javascript|mailto|vbscript|data|file):(?=\S)|[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
const words = (s) => s.split(/\s+/).filter(Boolean).length;

// Entries reach agents through llms.txt and terms.json, and may be drafted from
// fetched web pages, so the text that is printed (term, aliases, scope and the
// prose fields) may carry no markup, no link, no line break and nothing
// invisible. An asterisk straight after a letter or digit ("A* search") is a
// name, not emphasis, and is the one exception.
function proseProblem(s) {
  if (INVISIBLE.test(s)) return 'a control, invisible or line-break character';
  const m = s.replace(/(?<=[A-Za-z0-9])\*(?=[\s.,;:)]|$)/g, '').match(/[<>`[\]*]/) ?? s.match(LINK);
  return m ? `markup or a link (${JSON.stringify(m[0])})` : null;
}
// A source's title and publisher are quoted as their pages give them, brackets
// included ("… [NISTAML.022]"), but still never carry a tag, a link or a break.
function labelProblem(s) {
  if (INVISIBLE.test(s)) return 'a control, invisible or line-break character';
  const m = s.match(/[<>`]/) ?? s.match(LINK);
  return m ? `markup or a link (${JSON.stringify(m[0])})` : null;
}
// An https URL with a host and no credentials ("https://good.example@evil.example"
// is a URL for evil.example). The scheme must be written in lower case: the
// pages link a source only when its URL starts "https://" (pages.mjs), and
// URL() would pass "HTTPS://", leaving a verified entry with no link to it.
function isHttpsUrl(s) {
  if (typeof s !== 'string' || !s.startsWith('https://') || /\s/.test(s) || INVISIBLE.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.username === '' && u.password === '' && u.hostname.includes('.');
  } catch { return false; }
}

// Canonical form: known fields in FIELDS order, then any unknown ones, so a
// formatter never deletes what the checks below exist to report.
export function canonical(entry) {
  const order = (obj, fields) => Object.fromEntries([
    ...fields.filter((k) => k in obj).map((k) => [k, obj[k]]),
    ...Object.keys(obj).filter((k) => !fields.includes(k)).map((k) => [k, obj[k]]),
  ]);
  const out = order(entry, FIELDS);
  if (Array.isArray(out.sources)) {
    out.sources = out.sources.map((s) => (s && typeof s === 'object' && !Array.isArray(s) ? order(s, SOURCE_FIELDS) : s));
  }
  return `${JSON.stringify(out, null, 2)}\n`;
}

function checkSource(s, i) {
  const at = `sources[${i}]`;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return [`${at} is not an object`];
  const p = [];
  const keys = Object.keys(s);
  for (const k of keys) if (!SOURCE_FIELDS.includes(k)) p.push(`${at} has an unknown field "${k}"`);
  for (const k of SOURCE_FIELDS) if (!keys.includes(k)) p.push(`${at} lacks "${k}"`);
  if (!isHttpsUrl(s.url)) p.push(`${at}.url is not an https URL`);
  if (!isText(s.title)) p.push(`${at}.title is empty`);
  else if (labelProblem(s.title)) p.push(`${at}.title has ${labelProblem(s.title)}`);
  if (s.publisher !== null && !isText(s.publisher)) p.push(`${at}.publisher is neither text nor null`);
  else if (s.publisher !== null && labelProblem(s.publisher)) p.push(`${at}.publisher has ${labelProblem(s.publisher)}`);
  if (s.year !== null && !(Number.isInteger(s.year) && s.year >= 1000)) p.push(`${at}.year is neither a year nor null`);
  if (!KINDS.includes(s.kind)) p.push(`${at}.kind is not one of ${KINDS.join(', ')}`);
  if (s.opened !== null && !isDate(s.opened)) p.push(`${at}.opened is neither a date nor null`);
  if (s.archived !== null && !isHttpsUrl(s.archived)) p.push(`${at}.archived is neither an https URL nor null`);
  return p;
}

// Everything a single file can get wrong on its own.
export function checkEntry(slug, e, sectionsBySlug) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return ['is not a JSON object'];
  const p = [];
  const keys = Object.keys(e);
  for (const k of keys) if (!FIELDS.includes(k)) p.push(`unknown field "${k}"`);
  for (const k of FIELDS) if (!keys.includes(k)) p.push(`lacks "${k}"`);
  if (p.length) return p;

  if (!SLUG.test(slug)) p.push('file name is not a slug (lowercase letters, digits and single hyphens)');
  if (!isText(e.term)) p.push('term is empty or padded');
  else {
    const want = slugify(e.term);
    const senses = e.scope && isText(e.scope) ? [want, `${want}-${slugify(e.scope)}`] : [want];
    if (!want) p.push('term has no letter or digit to make a slug from');
    else if (!senses.includes(slug)) p.push(`file name should be ${senses.map((s) => `${s}.json`).join(' or ')}, from the term`);
    const bad = proseProblem(e.term);
    if (bad) p.push(`term has ${bad}`);
  }
  if (!Array.isArray(e.aliases) || !e.aliases.every(isText)) p.push('aliases is not a list of names');
  else {
    if (new Set(e.aliases.map(fold)).size !== e.aliases.length) p.push('an alias is listed twice');
    if (isText(e.term) && e.aliases.some((a) => fold(a) === fold(e.term))) p.push('an alias repeats the term');
    for (const a of e.aliases) {
      const bad = proseProblem(a);
      if (bad) p.push(`alias ${JSON.stringify(a)} has ${bad}`);
    }
  }
  if (e.scope !== null && !isText(e.scope)) p.push('scope is neither text nor null');
  else if (e.scope !== null && proseProblem(e.scope)) p.push(`scope has ${proseProblem(e.scope)}`);

  const section = sectionsBySlug.get(e.section);
  if (!section || !Array.isArray(section.subsections)) p.push(`unknown section ${JSON.stringify(e.section)}`);
  else if (e.subsection !== null && !section.subsections.some((s) => s?.slug === e.subsection)) {
    p.push(`unknown subsection ${JSON.stringify(e.subsection)} in ${e.section}`);
  }

  const verified = e.verified !== null;
  if (e.status === null ? verified : !STATUSES.includes(e.status)) {
    p.push(`status must be one of ${STATUSES.join(', ')}${verified ? '' : ', or null while unverified'}`);
  }
  for (const [field, max] of [['definition', MAX_DEFINITION_WORDS], ['note', MAX_NOTE_WORDS], ['origin', null]]) {
    const v = e[field];
    if (v === null && field !== 'definition') continue;
    if (!isText(v)) { p.push(`${field} is empty or padded`); continue; }
    const bad = proseProblem(v);
    if (bad) p.push(`${field} has ${bad}`);
    // House style binds from verification on. The legacy entries predate it and
    // are rewritten when they are verified.
    if (max && verified && words(v) > max) p.push(`${field} is ${words(v)} words; the most is ${max}`);
  }

  if (!Array.isArray(e.sources)) p.push('sources is not a list');
  else {
    e.sources.forEach((s, i) => p.push(...checkSource(s, i)));
    if (verified && (e.sources.length < 2 || !e.sources.some((s) => s?.kind === 'primary'))) {
      p.push('a verified entry needs at least two sources, one of them primary');
    }
    // One page however its URL ends: a fragment or a trailing slash.
    const page = (u) => { const x = new URL(u); x.hash = ''; x.pathname = x.pathname.replace(/\/+$/, ''); return x.href; };
    const urls = e.sources.map((s) => s?.url).filter(isHttpsUrl).map(page);
    if (new Set(urls).size !== urls.length) p.push('two sources are one page');
    // A verified entry's sources were opened when it was verified: none later,
    // none left unopened, and none published after the entry was written.
    const by = verified ? e.verified : e.added;
    e.sources.forEach((s, i) => {
      if (!s || typeof s !== 'object') return;
      if (verified && s.opened === null) p.push(`sources[${i}] was never opened, so it cannot verify the entry`);
      if (verified && isDate(s.opened) && isDate(e.verified) && s.opened > e.verified) p.push(`sources[${i}].opened is later than verified`);
      if (Number.isInteger(s.year) && isDate(by) && s.year > Number(by.slice(0, 4))) p.push(`sources[${i}].year is later than the entry`);
    });
  }
  for (const field of ['related', 'distinct_from']) {
    const v = e[field];
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) p.push(`${field} is not a list of slugs`);
    else if (new Set(v).size !== v.length) p.push(`${field} lists a slug twice`);
    else if (v.includes(slug)) p.push(`${field} links the entry to itself`);
  }
  if (Array.isArray(e.related) && Array.isArray(e.distinct_from) && e.related.some((x) => e.distinct_from.includes(x))) {
    p.push('one entry is in both related and distinct_from');
  }
  if (!isDate(e.added)) p.push('added is not a date (YYYY-MM-DD)');
  if (e.verified !== null && !isDate(e.verified)) p.push('verified is neither a date nor null');
  else if (verified && isDate(e.added) && e.verified < e.added) p.push('verified is earlier than added');
  return p;
}

function checkSections(sections) {
  if (!Array.isArray(sections) || !sections.length) return ['data/sections.json: not a list of sections'];
  const p = [];
  const seen = new Set();
  const formerly = new Map();
  for (const s of sections) {
    if (!s || !isSlug(s.slug) || !isText(s.name) || !Array.isArray(s.subsections)) {
      p.push(`data/sections.json: malformed section ${JSON.stringify(s?.slug ?? s)}`);
      continue;
    }
    // Names are printed in HTML, in Markdown and in llms.txt, so they are plain
    // text by the same rule as an entry's prose.
    for (const name of [s, ...s.subsections].map((x) => x?.name)) if (isText(name) && proseProblem(name)) p.push(`data/sections.json: the name ${JSON.stringify(name)} in ${s.slug} has ${proseProblem(name)}`);
    if (seen.has(s.slug)) p.push(`data/sections.json: section ${s.slug} is listed twice`);
    if (seen.has(fold(s.name))) p.push(`data/sections.json: two sections are named ${s.name}`);
    seen.add(s.slug);
    seen.add(fold(s.name));
    const subs = new Set();
    for (const sub of s.subsections) {
      if (!sub || !isSlug(sub.slug) || !isText(sub.name)) p.push(`data/sections.json: malformed subsection in ${s.slug}`);
      else if (subs.has(sub.slug)) p.push(`data/sections.json: subsection ${s.slug}/${sub.slug} is listed twice`);
      else subs.add(sub.slug);
    }
    // `formerly`: the page ids the section went by ("#section-large-language-models"
    // before Release B), so a link to one still opens it (renderLegacyAnchors).
    if (s.formerly === undefined) continue;
    if (!Array.isArray(s.formerly)) { p.push(`data/sections.json: ${s.slug}.formerly is not a list`); continue; }
    for (const id of s.formerly) {
      if (!isSlug(id) || !id.startsWith('section-')) p.push(`data/sections.json: ${s.slug}.formerly holds ${JSON.stringify(id)}, which is not a "section-…" id`);
      else if (formerly.has(id)) p.push(`data/sections.json: #${id} is listed as a former id of ${formerly.get(id)} and of ${s.slug}`);
      else formerly.set(id, s.slug);
    }
  }
  return p;
}

// Everything only the whole store can get wrong: two entries claiming one
// name, links to entries that do not exist, and the unverified list.
export function checkStore({ entries, sections, unverified, unverifiedSnapshot = [], legacyAnchors, pageIds, redirects, served, ceiling = UNVERIFIED_CEILING }) {
  const problems = checkSections(sections);
  const sectionsBySlug = new Map((Array.isArray(sections) ? sections : []).map((s) => [s?.slug, s]));
  const at = (slug) => `data/terms/${slug}.json`;
  const sound = [];
  for (const { slug, entry } of entries) {
    const p = checkEntry(slug, entry, sectionsBySlug);
    problems.push(...p.map((m) => `${at(slug)}: ${m}`));
    // Cross-entry checks need a readable entry; the per-file problems above
    // already stop the build for the rest.
    if (entry && typeof entry === 'object' && isText(entry.term)) sound.push({ slug, entry });
  }

  const slugs = new Set(entries.map((x) => x.slug));
  // The glossary page (site/app.js) gives each entry's row its slug as an id,
  // beside its own ids in site/index.html and a `section-…` id per section. A
  // slug equal to one makes two elements share an id, and #slug lands on the
  // page's element with nothing reporting it. pageIds has no default, so a
  // caller that forgets it is told rather than passing every slug.
  if (!Array.isArray(pageIds)) problems.push("site/index.html: the store check was given no page ids, so it cannot tell which slugs the glossary page already uses");
  const pageId = new Set(Array.isArray(pageIds) ? pageIds : []);
  for (const slug of slugs) {
    if (pageId.has(slug)) problems.push(`${at(slug)}: "${slug}" is an id the glossary page already uses (site/index.html), so its #link would not reach the entry`);
    else if (slug.startsWith('section-')) problems.push(`${at(slug)}: "${slug}" starts with "section-", which the glossary page keeps for its section ids, so its #link could miss the entry`);
  }
  const senses = new Map(); // term + scope, keyed -> first slug
  const names = new Map(); // keyed term -> slugs carrying it as a term
  for (const { slug, entry } of sound) {
    const key = `${nameKey(entry.term)}\u0000${typeof entry.scope === 'string' ? nameKey(entry.scope) : ''}`;
    if (senses.has(key)) {
      const scope = typeof entry.scope === 'string' ? ` (${entry.scope})` : '';
      problems.push(`duplicate term: ${entry.term}${scope} is defined by both ${at(senses.get(key))} and ${at(slug)}`);
    } else senses.set(key, slug);
    names.set(nameKey(entry.term), [...(names.get(nameKey(entry.term)) ?? []), slug]);
  }
  const aliasOwner = new Map(); // keyed alias -> { slug, alias } of the first entry holding it
  for (const { slug, entry } of sound) {
    if (!Array.isArray(entry.aliases)) continue;
    for (const alias of entry.aliases) {
      if (!isText(alias)) continue;
      const key = nameKey(alias);
      // A respelling of the entry's own headword ("fine tuning" for
      // "fine-tuning") keys the same as every other sense of that headword, so
      // it can only ever collide with its own siblings, which is no collision.
      if (key === nameKey(entry.term)) continue;
      const other = (names.get(key) ?? []).find((s) => s !== slug);
      if (other) problems.push(`alias collision: "${alias}" in ${at(slug)} is the term of ${at(other)}`);
      const first = aliasOwner.get(key);
      if (!first) aliasOwner.set(key, { slug, alias });
      else if (first.slug !== slug) {
        problems.push(first.alias === alias
          ? `alias collision: "${alias}" is an alias of both ${at(first.slug)} and ${at(slug)}`
          : `alias collision: "${first.alias}" in ${at(first.slug)} and "${alias}" in ${at(slug)} are one alias`);
      }
    }
    for (const field of ['related', 'distinct_from']) {
      if (!Array.isArray(entry[field])) continue;
      for (const target of entry[field]) {
        if (typeof target === 'string' && target !== slug && !slugs.has(target)) {
          problems.push(`broken link: ${at(slug)} ${field} -> "${target}", which is not an entry`);
        }
      }
    }
  }

  // The ratchet. An unverified entry must be listed, a listed one must exist and
  // be unverified, and only a legacy entry may be listed at all.
  const listed = new Set();
  if (unverified.length > ceiling) {
    problems.push(`data/unverified.txt: ${unverified.length} entries; the most is ${ceiling}, and the list never grows`);
  }
  // An absent snapshot is an empty one, so every listed entry is refused: the
  // check fails closed rather than going quiet. An unreadable one throws, which
  // stops the build as well.
  const frozen = new Set(unverifiedSnapshot);
  const renamedTo = new Set();
  if (legacyAnchors && typeof legacyAnchors === 'object') {
    for (const old of frozen) if (!slugs.has(old) && typeof legacyAnchors[old] === 'string') renamedTo.add(legacyAnchors[old]);
  }
  unverified.forEach((slug, i) => {
    if (i && unverified[i - 1] >= slug) problems.push(`data/unverified.txt: not sorted, or ${slug} repeats`);
    listed.add(slug);
    if (!frozen.has(slug) && !renamedTo.has(slug)) {
      problems.push(`data/unverified.txt: ${slug} is not in data/unverified-snapshot.txt, and no entry there was renamed to it`);
    }
    const hit = entries.find((x) => x.slug === slug)?.entry;
    if (!hit) problems.push(`data/unverified.txt: ${slug} is not an entry`);
    else if (hit.verified !== null) problems.push(`data/unverified.txt: ${slug} is verified; remove it from the list`);
    else if (isDate(hit.added) && hit.added > LEGACY_CUTOFF) {
      problems.push(`data/unverified.txt: ${slug} was added ${hit.added}; only entries added by ${LEGACY_CUTOFF} may be unverified`);
    }
  });
  for (const { slug, entry } of sound) {
    if (entry.verified === null && !listed.has(slug)) problems.push(`${at(slug)}: unverified, and not in data/unverified.txt`);
  }

  if (!legacyAnchors || typeof legacyAnchors !== 'object' || Array.isArray(legacyAnchors)) {
    problems.push('data/legacy-anchors.json: not an object');
  } else {
    // An old link opens an entry, or, as "section-<slug>", the section that
    // replaced one. No slug starts "section-", so the two cannot be confused.
    const opens = new Set(liveAddresses(entries).map(anchorTo));
    for (const [anchor, slug] of Object.entries(legacyAnchors)) {
      if (!opens.has(slug)) problems.push(`data/legacy-anchors.json: #${anchor} -> "${slug}", which is not an entry, nor "section-" and the slug of a section that holds one`);
      // The page tries the id first, so a mapping from a live slug or from one
      // of the page's own ids never runs; and it reads any old id starting
      // "section-" as a section's (renderLegacyAnchors), so an entry mapping
      // there would never reach its entry.
      if (slugs.has(anchor)) problems.push(`data/legacy-anchors.json: #${anchor} is itself an entry's slug`);
      if (pageId.has(anchor)) problems.push(`data/legacy-anchors.json: #${anchor} is an id the glossary page already uses (site/index.html)`);
      else if (anchor.startsWith('section-')) problems.push(`data/legacy-anchors.json: #${anchor} starts with "section-", which the glossary page keeps for its section ids`);
    }
  }
  problems.push(...checkAddresses({ entries, legacyAnchors, redirects, served }));
  return problems;
}

// An address that has been served keeps working: it is a page, or it redirects
// to one. Neither list has a default, so a caller that forgets one is told
// rather than passing with nothing checked.
function checkAddresses({ entries, legacyAnchors, redirects, served }) {
  if (!Array.isArray(served) || !served.length) return ['data/addresses-served.txt: missing or empty, so a page that disappears would go unnoticed: restore it from git'];
  if (!redirects || typeof redirects !== 'object' || Array.isArray(redirects)) return ['data/redirects.json: not an object'];
  const p = [];
  const live = new Set(liveAddresses(entries));
  const known = new Set(served);
  // Refused while the page is new: unlisted, its later removal would go unnoticed.
  for (const a of live) if (!known.has(a)) p.push(`data/addresses-served.txt: ${a} is a page and is not listed: fix any other problem first, then run npm run fmt`);
  for (const a of served) {
    if (!ADDRESS.test(a)) p.push(`data/addresses-served.txt: ${JSON.stringify(a)} is not a /term/… or /section/… address`);
    else if (!live.has(a) && !Object.hasOwn(redirects, a)) p.push(`${a} has been served and now has no page: map it to the page that replaces it in data/redirects.json, or delete its line in data/addresses-served.txt if it was never published`);
  }
  const all = Object.entries(redirects);
  if (all.length > MAX_REDIRECTS) p.push(`data/redirects.json: ${all.length} entries; the most Cloudflare can apply is ${MAX_REDIRECTS}`);
  for (const [from, to] of all) {
    // Cloudflare redirects before it looks for a page, so a redirect from a live
    // address would hide that page.
    if (live.has(from)) p.push(`data/redirects.json: ${from} is a page, which the redirect would hide`);
    else if (!known.has(from)) p.push(`data/redirects.json: ${JSON.stringify(from)} is not in data/addresses-served.txt`);
    // A page, so never a second redirect: after another rename, every old
    // address points straight at the current one.
    if (!live.has(to)) p.push(`data/redirects.json: ${from} -> ${JSON.stringify(to)}, which is not a page`);
    // The glossary page's own link to the entry, /#old, moves with it.
    else if (from.startsWith('/term/')) {
      const [was, now] = [from, to].map(anchorTo);
      if (legacyAnchors?.[was] !== now) p.push(`data/legacy-anchors.json: ${from} redirects to ${to}, so "${was}" should map to "${now}" here too`);
    }
  }
  return p;
}

const readJson = (path, problems, label) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (e) { problems.push(`${label}: ${e.message}`); return undefined; }
};

// Reads the whole store. Every file in data/terms/ is an entry or a reported
// problem, never skipped: that is what makes "files in = entries out" hold.
// `listNew` checks the store as `npm run fmt` will leave it, with each new page's
// address listed. A missing list stays missing: rebuilt from today's pages, it
// would have lost every retired address.
export function loadStore(root, { listNew = false } = {}) {
  const data = join(root, 'data');
  const problems = [];
  const entries = [];
  for (const name of readdirSync(join(data, 'terms')).sort()) {
    const m = name.match(/^(.+)\.json$/);
    if (!m) { problems.push(`data/terms/${name}: not a .json file; every file here is an entry`); continue; }
    const text = readFileSync(join(data, 'terms', name), 'utf8');
    let entry;
    try { entry = JSON.parse(text); } catch (e) { problems.push(`data/terms/${name}: ${e.message}`); continue; }
    entries.push({ slug: m[1], entry, text });
  }
  const sections = readJson(join(data, 'sections.json'), problems, 'data/sections.json') ?? [];
  const lines = (path) => (existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter((l) => l !== '') : []);
  const unverified = lines(join(data, 'unverified.txt'));
  const unverifiedSnapshot = lines(join(data, 'unverified-snapshot.txt'));
  const legacyAnchors = readJson(join(data, 'legacy-anchors.json'), problems, 'data/legacy-anchors.json') ?? {};
  const redirects = readJson(join(data, 'redirects.json'), problems, 'data/redirects.json') ?? {};
  let served = lines(join(data, 'addresses-served.txt'));
  if (listNew && served.length) served = [...new Set([...served, ...liveAddresses(entries)])].sort();
  // A missing page is a problem, never an empty id list: the slug check would
  // pass on nothing, and the deploy would have no page at `/`.
  const index = join(root, 'site', 'index.html');
  let pageIds = [];
  if (existsSync(index)) pageIds = [...readFileSync(index, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  else problems.push('site/index.html is missing: the glossary page, whose ids no slug may reuse');
  problems.push(...checkStore({ entries, sections, unverified, unverifiedSnapshot, legacyAnchors, pageIds, redirects, served }));
  return { entries, sections, unverified, unverifiedSnapshot, legacyAnchors, pageIds, redirects, served, problems };
}

// terms.json: an array, as it always was, in section order and then by name.
// The first four fields keep their old names, so a consumer written against the
// old file keeps working. Two meanings moved: `term` is the headword without its
// abbreviation, which is now in `aliases`, and `category` is the section's name.
export function toPublic({ entries, sections }) {
  const index = new Map(sections.map((s, i) => [s.slug, i]));
  const name = new Map(sections.map((s) => [s.slug, s.name]));
  return entries
    .map(({ slug, entry: e }) => ({
      term: e.term, definition: e.definition, category: name.get(e.section), scope: e.scope,
      slug, aliases: e.aliases, section: e.section, subsection: e.subsection, status: e.status, note: e.note,
      origin: e.origin, sources: e.sources, related: e.related, distinct_from: e.distinct_from,
      added: e.added, verified: e.verified,
    }))
    .sort((a, b) => index.get(a.section) - index.get(b.section) || byName(a.term, b.term) || byName(a.scope ?? '', b.scope ?? ''));
}

// Folded, then by code unit: never localeCompare, whose order follows the ICU
// version of whichever Node runs the build, and the output must not.
const sortKey = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byName = (a, b) => cmp(sortKey(a), sortKey(b)) || cmp(a, b);

export const serializePublic = (rows) => `${JSON.stringify(rows, null, 2)}\n`;

// The headword as the page and llms.txt show it: the term, then its aliases.
export const headword = (t) => (t.aliases.length ? `${t.term} (${t.aliases.join(', ')})` : t.term);

// One sense by name, as llms.txt and the term pages link to it: a scoped entry
// is named with its scope, so two senses of a word stay apart.
export const senseName = (t) => (t.scope ? `${t.term} (${t.scope})` : t.term);

// The sections that hold at least one entry, in reading order, each with its
// rows. Every output lists only these, so an empty section never shows.
export const sectionsInUse = (rows, sections) => sections
  .map((s) => ({ ...s, rows: rows.filter((t) => t.section === s.slug) }))
  .filter((s) => s.rows.length);

// cards.json: what the flash cards need and nothing else. terms.json carries
// every source, which the cards never show, and would grow past several
// megabytes as the glossary does; this keeps the fields a card prints.
export function renderCards(rows, sections) {
  return `${JSON.stringify({
    sections: sectionsInUse(rows, sections).map((s) => ({ slug: s.slug, name: s.name, count: s.rows.length })),
    cards: rows.map(({ slug, term, scope, aliases, definition, note, section }) => ({ slug, term, scope, aliases, definition, note, section })),
  })}\n`;
}

// legacy-anchors.json, as served: data/legacy-anchors.json's old entry anchors,
// each to its entry's slug or, for a term retired into a section, "section-" and
// the section's slug; then each section's former ids to the section's slug.
// site/app.js reads it when a hash matches no id, and tells the two kinds of id
// apart by the "section-" prefix, which checkStore keeps off entry anchors.
export function renderLegacyAnchors(legacyAnchors, sections) {
  const former = sections.flatMap((s) => (s.formerly ?? []).map((id) => [id, s.slug]));
  return `${JSON.stringify({ ...legacyAnchors, ...Object.fromEntries(former) }, null, 2)}\n`;
}

// _redirects, which Cloudflare reads and does not serve: each old address to the
// current one, in each plain spelling that reached the page. Cloudflare sends /x/,
// /x.html, /x/index and /x/index.html to /x only while x.html exists, so once it
// is gone they need lines of their own (measured in wrangler dev, 2026-12-24). The
// last is the Markdown twin. 301 is written out because the default is 302, which
// tells a search engine to keep the old address.
export function renderRedirects(redirects) {
  return ['# Generated from data/redirects.json.',
    ...Object.entries(redirects).flatMap(([from, to]) => [...['', '/', '.html', '/index', '/index.html'].map((end) => `${from}${end} ${to} 301`), `${from}.md ${to}.md 301`]),
  ].map((l) => `${l}\n`).join('');
}

// A value as Markdown text: every character Markdown would act on is written as
// its escape, so a name or a definition reads the same here as on its page. The
// store refuses most of them, but not all ("A* search", "a _b_"), so every value
// goes through this, whatever the store allows today. An "&" is escaped only
// where it starts a character reference.
export const mdText = (s) => String(s).replace(/[\\`*_~[\]<>]|&(?=#?\w+;)/g, '\\$&');

// llms.txt: the whole glossary as flat text, so an agent needs one fetch.
export function renderLlms(rows, sections) {
  const bySlug = new Map(rows.map((t) => [t.slug, t]));
  const used = sectionsInUse(rows, sections);
  const links = (label, slugs) => (slugs.length ? ` ${label}: ${slugs.map((s) => mdText(senseName(bySlug.get(s)))).join(', ')}.` : '');
  return [
    '# Definari',
    '',
    `> A plain-language, vendor-neutral glossary of AI, agentic engineering, and frontier technology — ${rows.length} terms across ${used.length} categories. "Define the frontier."`,
    '',
    'Definitions aim to be short, correct, and jargon-light, and to describe the',
    'field rather than any one vendor. This file is generated from the glossary',
    'source and contains every term in full — no further fetches needed.',
    'Each term also has its own page, https://definari.com/term/<slug>, and a',
    'Markdown copy at the same address plus .md, which lists its sources.',
    '',
    // A Markdown link, not a bare URL: the llms.txt spec is a list of links, and
    // Lighthouse fails a file with no `[text](url)` in it at all.
    'Content licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).',
    'Attribution: "Definari by KeMeK Network — https://definari.com".',
    '',
    ...used.flatMap((s) => [
      `## ${mdText(s.name)}`,
      '',
      ...s.rows.map((t) => `- **${mdText(headword(t))}**${t.scope ? ` (${mdText(t.scope)})` : ''}: ${mdText(t.definition)}`
        + `${t.note ? ` ${mdText(t.note)}` : ''}${links('See also', t.related)}${links('Not to be confused with', t.distinct_from)}`),
      '',
    ]),
  ].join('\n');
}
