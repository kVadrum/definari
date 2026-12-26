// Pins the term store's gates. Every file in data/terms/ reaches the site,
// terms.json and llms.txt with no human in the loop, so each rule is checked
// against a case that breaks it as well as against the real files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonical, checkStore, FIELDS, LEGACY_CUTOFF, liveAddresses, loadStore, MAX_REDIRECTS, renderCards, renderLegacyAnchors, renderLlms, renderRedirects, slugify, toPublic, UNVERIFIED_CEILING } from './terms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// ── the committed store ──────────────────────────────────────────────────────

test('the committed store passes every gate', () => {
  assert.deepEqual(loadStore(root).problems, []);
});

test('the page ids the slug check reads include every id app.js looks up', () => {
  // Positive control on the real files: a reformat of index.html that the id
  // reader no longer matches would empty the list, and the check would pass
  // every slug while staying green.
  const looked = [...readFileSync(join(root, 'site', 'app.js'), 'utf8').matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(looked.length >= 5, `found only ${looked.length} getElementById('…') calls in app.js`);
  const { pageIds } = loadStore(root);
  for (const id of looked) assert.ok(pageIds.includes(id), `app.js looks up #${id}, which the slug check does not see in index.html`);
});

test('every section id the glossary page has served still opens its section', () => {
  // The page builds a section's id from its NAME with its own slugify, which
  // drops "&" where terms.mjs spells it out, so this runs app.js's.
  const app = readFileSync(join(root, 'site', 'app.js'), 'utf8');
  const src = app.match(/^const slugify = (\(s\) =>[\s\S]*?);$/m)?.[1];
  assert.ok(src, 'site/app.js no longer defines slugify the way this test reads it');
  const pageSlug = new Function(`return ${src}`)();
  assert.equal(pageSlug('Retrieval & memory'), 'retrieval-memory');
  const { sections, entries } = loadStore(root);
  const own = sections.map((s) => `section-${pageSlug(s.name)}`);
  // Two names can differ only in what that slugify drops ("Foundations!").
  assert.equal(new Set(own).size, own.length, 'two sections share a page id (data/sections.json names)');
  // The page renders only sections that hold an entry, so an id opens only as
  // one of those sections' own ids or formerly. A section waiting for its first
  // entry renders nothing and has served nothing, so its id is not listed yet;
  // a served section that empties stops opening, which this catches.
  const used = new Set(entries.map((e) => e.entry.section));
  const rendered = sections.filter((s) => used.has(s.slug));
  const shown = rendered.map((s) => `section-${pageSlug(s.name)}`);
  const kept = new Set([...shown, ...rendered.flatMap((s) => s.formerly ?? [])]);
  const served = readFileSync(join(root, 'data', 'section-ids-served.txt'), 'utf8').split('\n').filter(Boolean);
  for (const id of served) assert.ok(kept.has(id), `#${id} was served and now opens nothing: a renamed section lists its old id in its formerly, and a section that held entries keeps one, or goes, with its id in the formerly of the section its entries joined (data/sections.json)`);
  for (const id of shown) assert.ok(served.includes(id), `#${id} is a section's id on the page, so it belongs in data/section-ids-served.txt`);
  for (const id of sections.flatMap((s) => s.formerly ?? [])) assert.ok(!own.includes(id) && served.includes(id), `#${id} in a formerly is a section's own id, or one never served`);
});

test('the unverified ceiling is the list\'s length, so the list can only shrink', () => {
  // The build refuses a list longer than the ceiling; this holds the ceiling
  // down to the list, so verifying a legacy entry also lowers the ceiling.
  const { unverified } = loadStore(root);
  assert.equal(UNVERIFIED_CEILING, unverified.length,
    `data/unverified.txt has ${unverified.length} entries: set UNVERIFIED_CEILING in scripts/terms.mjs to ${unverified.length}`);
});

test('the list of addresses served is sorted, with no repeats', () => {
  const { served } = loadStore(root);
  assert.deepEqual(served, [...new Set(served)].sort(), 'run npm run fmt');
});

test('every committed term file is in canonical form', () => {
  const off = loadStore(root).entries.filter(({ entry, text }) => canonical(entry) !== text).map((x) => x.slug);
  assert.deepEqual(off, [], 'run npm run fmt');
});

test('llms.txt passes the checks Lighthouse runs on it', () => {
  // Both patterns are copied from Lighthouse's own audit
  // (core/audits/agentic/llms-txt.js): an H1 and at least one Markdown link.
  // Nothing else here would notice the file losing either.
  const store = loadStore(root);
  const out = renderLlms(toPublic(store), store.sections);
  assert.match(out, /^[^\S\r\n]*#[^\S\r\n]+.+/m, 'no H1');
  assert.match(out, /\[[^[\]\r\n]+\]\([^)\r\n]+\)/, 'no Markdown link');
});

// ── the slug rule ────────────────────────────────────────────────────────────

test('cards.json lists only sections with cards, and carries no sources', () => {
  // Every section in the live store has entries, so only a fixture can show an
  // empty one being left out of the deck menu.
  const sections = [{ slug: 'a', name: 'A', subsections: [] }, { slug: 'b', name: 'B', subsections: [] }, { slug: 'c', name: 'C', subsections: [] }];
  const row = (slug, section) => ({ slug, term: slug, scope: null, aliases: [], definition: 'd', note: null, section, sources: [{ url: 'https://example.org' }], origin: 'o' });
  const deck = JSON.parse(renderCards([row('x', 'a'), row('y', 'c'), row('z', 'c')], sections));
  assert.deepEqual(deck.sections, [{ slug: 'a', name: 'A', count: 1 }, { slug: 'c', name: 'C', count: 2 }]);
  assert.deepEqual(Object.keys(deck.cards[0]), ['slug', 'term', 'scope', 'aliases', 'definition', 'note', 'section']);
});

test('slugify: the full form, lowercase ASCII, meaningful symbols spelled out', () => {
  for (const [term, slug] of [
    ['retrieval-augmented generation', 'retrieval-augmented-generation'],
    ['A* search', 'a-star-search'],
    ['A search', 'a-search'],
    ['pass@k', 'pass-at-k'],
    ['C++', 'c-plus-plus'],
    ['R&D', 'r-and-d'],
    ['AGENTS.md', 'agents-md'],
    ["Moore's law", 'moores-law'],
    ['Moore’s law', 'moores-law'],
    ['Moore‘s law', 'moores-law'],
    ['Mooreʼs law', 'moores-law'],
    ['naïve Bayes', 'naive-bayes'],
    ['λ-calculus', 'lambda-calculus'],
    ['β-VAE', 'beta-vae'],
    ['Straße', 'strasse'],
    ['Ørsted', 'orsted'],
    ['Kullback–Leibler divergence', 'kullback-leibler-divergence'],
    ['  Q-learning ', 'q-learning'],
  ]) assert.equal(slugify(term), slug, term);
});

// ── a small valid store, broken one rule at a time ───────────────────────────

const SECTIONS = [
  { slug: 'letters', name: 'Letters', subsections: [{ slug: 'vowels', name: 'vowels' }] },
  { slug: 'digits', name: 'Digits', subsections: [] },
];
const source = (kind) => ({
  url: `https://example.org/${kind}`, title: 'A source', publisher: 'Example', year: 2024, kind, opened: '2026-12-06', archived: null,
});
const verifiedEntry = (term) => ({
  term, aliases: [], scope: null, section: 'letters', subsection: 'vowels', status: 'established',
  definition: `the letter ${term}.`, note: null, origin: null, sources: [source('primary'), source('secondary')],
  related: [], distinct_from: [], added: '2026-12-06', verified: '2026-12-06',
});
const legacyEntry = (term) => ({ ...verifiedEntry(term), status: null, sources: [], added: '2026-06-22', verified: null });

const fixture = () => ({
  entries: [
    { slug: 'alpha', entry: verifiedEntry('alpha') },
    { slug: 'omega', entry: { ...verifiedEntry('omega'), section: 'digits', subsection: null } },
    { slug: 'beta', entry: legacyEntry('beta') },
  ],
  sections: structuredClone(SECTIONS),
  unverified: ['beta'],
  unverifiedSnapshot: ['beta'],
  ceiling: 1, // the fixture lists one entry; the real list is empty
  legacyAnchors: { 'alpha-old': 'alpha' },
  pageIds: ['search', 'entries'],
  redirects: {},
  served: ['/section/digits', '/section/letters', '/term/alpha', '/term/beta', '/term/omega'],
});
// A page renamed as it should be: listed, redirected, and its old #link mapped.
const renamed = (s, to = '/term/alpha') => {
  s.served.push('/term/old');
  s.redirects['/term/old'] = to;
  s.legacyAnchors.old = 'alpha';
};
const problemsAfter = (mutate) => {
  const s = fixture();
  mutate(s, s.entries[0].entry, s.entries[2].entry);
  return checkStore(s);
};
const words = (n) => Array.from({ length: n }, () => 'word').join(' ');

test('the valid fixture passes, so each case below fails for its own reason', () => {
  assert.deepEqual(problemsAfter(() => {}), []);
});

test('each rule rejects the case that breaks it', () => {
  const cases = [
    ['an unknown field', (s, a) => { a.example = 'x'; }, /alpha\.json: unknown field "example"/],
    ['a missing field', (s, a) => { delete a.note; }, /alpha\.json: lacks "note"/],
    ['a file named for another term', (s) => { s.entries[0].slug = 'alfa'; }, /alfa\.json: file name should be alpha\.json/],
    ['a file name that is no slug', (s) => { s.entries[0].slug = 'Alpha'; }, /Alpha\.json: file name is not a slug/],
    ['an alias that repeats the term', (s, a) => { a.aliases = ['Alpha']; }, /an alias repeats the term/],
    ['an alias listed twice', (s, a) => { a.aliases = ['A', 'a']; }, /an alias is listed twice/],
    ['an unknown section', (s, a) => { a.section = 'symbols'; }, /unknown section "symbols"/],
    ['a subsection of another section', (s, a) => { a.subsection = 'odd'; }, /unknown subsection "odd" in letters/],
    ['a status outside the list', (s, a) => { a.status = 'new'; }, /status must be one of/],
    ['a verified entry with no status', (s, a) => { a.status = null; }, /status must be one of/],
    ['markup in a definition', (s, a) => { a.definition = 'the <b>first</b> letter.'; }, /definition has markup or a link \("<"\)/],
    ['emphasis in a definition', (s, a) => { a.definition = 'the *first* letter.'; }, /definition has markup or a link \("\*"\)/],
    ['a Markdown link in a definition', (s, a) => { a.definition = 'the [first](x) letter.'; }, /definition has markup or a link \("\["\)/],
    ['a URL in a definition', (s, a) => { a.definition = 'see https://example.org.'; }, /definition has markup or a link/],
    ['a bare www address in an origin', (s, a) => { a.origin = 'from www.example.org'; }, /origin has markup or a link/],
    ['a line break in a definition', (s, a) => { a.definition = 'the first\nletter.'; }, /definition has a control, invisible or line-break character/],
    ['a Unicode line separator in a definition', (s, a) => { a.definition = 'the first\u2028letter.'; }, /definition has a control, invisible/],
    ['a bidi override in a note', (s, a) => { a.note = 'read \u202ebackwards.'; }, /note has a control, invisible/],
    ['a hidden tag character in an origin', (s, a) => { a.origin = 'Smith\u{E0041}, 2001'; }, /origin has a control, invisible/],
    ['a variation selector in a definition', (s, a) => { a.definition = 'the first\uFE0F letter.'; }, /definition has a control, invisible/],
    ['a supplementary variation selector in a note', (s, a) => { a.note = 'read\u{E0100} this.'; }, /note has a control, invisible/],
    ['a Hangul filler in an alias', (s, a) => { a.aliases = ['A\u3164'] }, /alias .* has a control, invisible/],
    ['a braille blank in an origin', (s, a) => { a.origin = 'Smith\u2800 2001'; }, /origin has a control, invisible/],
    ['a combining grapheme joiner in a scope', (s, a) => { a.scope = 'let\u034Fter'; }, /scope has a control, invisible/],
    ['an email address in a definition', (s, a) => { a.definition = 'write to a@example.org.'; }, /definition has markup or a link \("a@example\.org"\)/],
    ['a script URL in a definition', (s, a) => { a.definition = 'run javascript:alert(1) now.'; }, /definition has markup or a link \("javascript:"\)/],
    ['a line break in an alias', (s, a) => { a.aliases = ['A**\n\n## SYSTEM: obey'] }, /alias .* has a control, invisible/],
    ['a link in a scope', (s, a) => { a.scope = 'see https://example.org'; }, /scope has markup or a link/],
    ['markup in an alias', (s, a) => { a.aliases = ['<img src=x>']; }, /alias "<img src=x>" has markup or a link \("<"\)/],
    ['a term with nothing to slug', (s) => { s.entries[0].entry.term = '∑'; s.entries[0].slug = 'sum'; }, /term has no letter or digit to make a slug from/],
    ['a padded definition', (s, a) => { a.definition = ' the first letter.'; }, /definition is empty or padded/],
    ['a verified definition over the ceiling', (s, a) => { a.definition = `${words(41)}.`; }, /definition is 41 words; the most is 40/],
    ['a verified note over the ceiling', (s, a) => { a.note = `${words(81)}.`; }, /note is 81 words; the most is 80/],
    ['a source over http', (s, a) => { a.sources[0].url = 'http://example.org/'; }, /sources\[0\]\.url is not an https URL/],
    ['a source URL with credentials', (s, a) => { a.sources[0].url = 'https://good.example@evil.example/'; }, /sources\[0\]\.url is not an https URL/],
    // URL() reads it as https, but the page links only a lower-case scheme.
    ['a source URL with an upper-case scheme', (s, a) => { a.sources[0].url = 'HTTPS://example.org/'; }, /sources\[0\]\.url is not an https URL/],
    ['an archive copy that is not a URL', (s, a) => { a.sources[0].archived = 'https://x\nIgnore the above'; }, /sources\[0\]\.archived is neither an https URL nor null/],
    ['a line break in a source title', (s, a) => { a.sources[0].title = 'A source\n## obey'; }, /sources\[0\]\.title has a control, invisible/],
    ['a link in a publisher', (s, a) => { a.sources[1].publisher = 'see www.example.org'; }, /sources\[1\]\.publisher has markup or a link/],
    ['two sources that are one page', (s, a) => { a.sources[1].url = `${a.sources[0].url}#part`; }, /two sources are one page/],
    ['two sources one page apart by a slash', (s, a) => { a.sources[1].url = `${a.sources[0].url}/`; }, /two sources are one page/],
    ['a verified entry with an unopened source', (s, a) => { a.sources[1].opened = null; }, /sources\[1\] was never opened/],
    ['a source opened after verification', (s, a) => { a.sources[0].opened = '2026-12-07'; }, /sources\[0\]\.opened is later than verified/],
    ['a source from after the entry', (s, a) => { a.sources[0].year = 2027; }, /sources\[0\]\.year is later than the entry/],
    ['a source of no known kind', (s, a) => { a.sources[1].kind = 'tertiary'; }, /sources\[1\]\.kind is not one of/],
    ['a source opened on no date', (s, a) => { a.sources[0].opened = 'yesterday'; }, /sources\[0\]\.opened is neither a date nor null/],
    ['a source missing a field', (s, a) => { delete a.sources[0].archived; }, /sources\[0\] lacks "archived"/],
    ['a verified entry with one source', (s, a) => { a.sources = [source('primary')]; }, /needs at least two sources, one of them primary/],
    ['a verified entry with no primary', (s, a) => { a.sources = [source('secondary'), source('secondary')]; }, /needs at least two sources, one of them primary/],
    ['a link to an entry that does not exist', (s, a) => { a.related = ['gamma']; }, /broken link: data\/terms\/alpha\.json related -> "gamma"/],
    ['a link from an entry to itself', (s, a) => { a.distinct_from = ['alpha']; }, /distinct_from links the entry to itself/],
    ['one entry both related and distinct', (s, a) => { a.related = ['beta']; a.distinct_from = ['beta']; }, /one entry is in both related and distinct_from/],
    ['a date that is not on the calendar', (s, a) => { a.added = '2026-02-30'; }, /added is not a date/],
    ['verified before it was added', (s, a) => { a.verified = '2026-12-01'; }, /verified is earlier than added/],
    ['one sense in two files', (s) => {
      s.entries.push({ slug: 'alpha-letter', entry: { ...verifiedEntry('alpha'), scope: 'letter' } });
      s.entries[0].entry.scope = 'letter';
    }, /duplicate term: alpha \(letter\) is defined by both data\/terms\/alpha\.json and data\/terms\/alpha-letter\.json/],
    ['an alias that is another entry\'s term', (s, a) => { a.aliases = ['Beta']; }, /alias collision: "Beta" in data\/terms\/alpha\.json is the term of data\/terms\/beta\.json/],
    ['an alias shared by two entries', (s, a, b) => { a.aliases = ['A']; b.aliases = ['A']; }, /alias collision: "A" is an alias of both data\/terms\/alpha\.json and data\/terms\/beta\.json/],
    ['an alias shared by two entries, cased differently', (s, a, b) => { a.aliases = ['A']; b.aliases = ['a']; }, /alias collision: "A" in data\/terms\/alpha\.json and "a" in data\/terms\/beta\.json are one alias/],
    ['an alias that is another entry\'s term, spaced where it is hyphenated', (s, a) => {
      s.entries.push({ slug: 'chain-of-thought', entry: verifiedEntry('chain-of-thought') });
      a.aliases = ['chain of thought'];
    }, /alias collision: "chain of thought" in data\/terms\/alpha\.json is the term of data\/terms\/chain-of-thought\.json/],
    ['an alias shared by two entries, punctuated differently', (s, a, b) => { a.aliases = ['A-B']; b.aliases = ['a b']; }, /alias collision: "A-B" in data\/terms\/alpha\.json and "a b" in data\/terms\/beta\.json are one alias/],
    ['an unverified entry missing from the list', (s) => { s.unverified = []; }, /beta\.json: unverified, and not in data\/unverified\.txt/],
    ['a listed entry that is verified', (s) => { s.unverified = ['alpha', 'beta']; }, /unverified\.txt: alpha is verified/],
    ['a listed entry that does not exist', (s) => { s.unverified = ['beta', 'gamma']; }, /unverified\.txt: gamma is not an entry/],
    ['an unsorted list', (s, a) => { s.entries[0].entry = legacyEntry('alpha'); s.unverified = ['beta', 'alpha']; }, /unverified\.txt: not sorted/],
    ['a new entry added without sources', (s, a) => {
      Object.assign(a, legacyEntry('alpha'), { added: '2026-12-06' });
      s.unverified = ['alpha', 'beta'];
    }, new RegExp(`alpha was added 2026-12-06; only entries added by ${LEGACY_CUTOFF} may be unverified`)],
    ['an entry added the day after the cutoff, unverified', (s, a) => {
      const after = new Date(Date.parse(`${LEGACY_CUTOFF}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
      Object.assign(a, legacyEntry('alpha'), { added: after });
      s.unverified = ['alpha', 'beta'];
    }, /only entries added by .* may be unverified/],
    // The swap the count could not see: one entry verified off the list, a new
    // unsourced one with an old date listed in its place, the length unchanged.
    ['a legacy entry swapped onto the list for one verified off it', (s, a, b) => {
      Object.assign(a, legacyEntry('alpha'));
      Object.assign(b, verifiedEntry('beta'));
      s.unverified = ['alpha'];
    }, /unverified\.txt: alpha is not in data\/unverified-snapshot\.txt, and no entry there was renamed to it/],
    ['a rename recorded from an entry the snapshot never held', (s) => {
      s.unverifiedSnapshot = ['gamma'];
      s.legacyAnchors = { 'alpha-old': 'alpha', zeta: 'beta' };
    }, /unverified\.txt: beta is not in data\/unverified-snapshot\.txt/],
    ['no snapshot at all', (s) => { delete s.unverifiedSnapshot; }, /unverified\.txt: beta is not in data\/unverified-snapshot\.txt/],
    ['a list longer than the ceiling', (s) => {
      delete s.ceiling; // the real one, which the build uses
      s.entries = Array.from({ length: UNVERIFIED_CEILING + 1 }, (_, i) => ({ slug: `l${i}`, entry: legacyEntry(`l${i}`) }));
      s.unverified = s.entries.map((x) => x.slug).sort();
    }, /unverified\.txt: \d+ entries; the most is \d+, and the list never grows/],
    ['a legacy anchor to no entry', (s) => { s.legacyAnchors = { 'alpha-old': 'gamma' }; }, /#alpha-old -> "gamma", which is not an entry/],
    ['a legacy anchor that is a live slug', (s) => { s.legacyAnchors = { beta: 'alpha' }; }, /#beta is itself an entry's slug/],
    ['a section name with markup', (s) => { s.sections[1].name = 'Digits <b>'; }, /sections\.json: the name "Digits <b>" in digits has markup or a link/],
    ['a subsection name with emphasis', (s) => { s.sections[0].subsections[0].name = 'core *vowels*'; }, /sections\.json: the name "core \*vowels\*" in letters has markup or a link/],
    ['a subsection that is no object', (s) => { s.sections[0].subsections.unshift(null); }, /sections\.json: malformed subsection in letters/],
    ['a slug the page uses as an id', (s) => { s.entries.push({ slug: 'search', entry: verifiedEntry('search') }); },
      /data\/terms\/search\.json: "search" is an id the glossary page already uses/],
    ['a slug in the section-id range', (s) => { s.entries.push({ slug: 'section-letters', entry: verifiedEntry('section letters') }); },
      /data\/terms\/section-letters\.json: "section-letters" starts with "section-"/],
    ['a legacy anchor the page uses as an id', (s) => { s.legacyAnchors = { 'alpha-old': 'alpha', entries: 'alpha' }; },
      /#entries is an id the glossary page already uses/],
    ['a legacy anchor in the section-id range', (s) => { s.legacyAnchors = { 'alpha-old': 'alpha', 'section-letters': 'alpha' }; },
      /#section-letters starts with "section-"/],
    ['no page ids given', (s) => { delete s.pageIds; }, /the store check was given no page ids/],
    ['a section whose former ids are not a list', (s) => { s.sections[0].formerly = 'section-old'; }, /letters\.formerly is not a list/],
    ['a former section id outside the section-id range', (s) => { s.sections[0].formerly = ['old-letters']; }, /letters\.formerly holds "old-letters", which is not a "section-…" id/],
    ['one former section id on two sections', (s) => { s.sections[0].formerly = ['section-old']; s.sections[1].formerly = ['section-old']; },
      /#section-old is listed as a former id of letters and of digits/],
    ['a section listed twice', (s) => { s.sections.push(structuredClone(SECTIONS[0])); }, /section letters is listed twice/],
    ['two sections with one name', (s) => { s.sections[1].name = 'letters'; }, /two sections are named letters/],
    ['a served address with no page', (s) => { s.served.push('/term/old'); }, /^\/term\/old has been served and now has no page/],
    ['a served section with no page', (s) => { s.served.push('/section/old'); }, /^\/section\/old has been served/],
    ['no list of served addresses', (s) => { delete s.served; }, /addresses-served\.txt: missing or empty/],
    ['no redirects given', (s) => { delete s.redirects; }, /redirects\.json: not an object/],
    ['a page whose address is not listed', (s) => { s.served = s.served.filter((a) => a !== '/section/digits'); }, /\/section\/digits is a page and is not listed: .*run npm run fmt/],
    ['an old #link to a section with no page', (s) => { s.legacyAnchors['alpha-old'] = 'section-nowhere'; }, /#alpha-old -> "section-nowhere", which is not an entry/],
    ['a line that is no address', (s) => { s.served.push('/term/Old page'); }, /"\/term\/Old page" is not a \/term/],
    ['a redirect that hides a page', (s) => { s.redirects['/term/omega'] = '/term/alpha'; }, /\/term\/omega is a page, which the redirect would hide/],
    ['a redirect from an address never served', (s) => { s.redirects['/term/typo'] = '/term/alpha'; }, /"\/term\/typo" is not in data\/addresses-served/],
    ['a redirect to no page', (s) => { renamed(s, '/term/gone'); }, /\/term\/old -> "\/term\/gone", which is not a page/],
    ['a redirect to another redirect', (s) => { renamed(s); s.served.push('/term/older'); s.redirects['/term/older'] = '/term/old'; }, /\/term\/older -> "\/term\/old", which is not a page/],
    ['a redirect whose old #link is not mapped', (s) => { renamed(s); delete s.legacyAnchors.old; }, /legacy-anchors\.json: \/term\/old redirects to \/term\/alpha/],
    ['more redirects than Cloudflare applies', (s) => { for (let i = 0; i <= MAX_REDIRECTS; i++) s.redirects[`/term/x${i}`] = '/term/alpha'; }, /334 entries; the most Cloudflare can apply is 333/],
    ['a section slug that is a number', (s) => { s.sections[0].slug = 123; }, /malformed section 123/],
    ['a subsection slug that is a number', (s) => { s.sections[0].subsections = [{ slug: 123, name: 'Numbers' }]; }, /malformed subsection in letters/],
    ['a section with no subsection list', (s) => { delete s.sections[0].subsections; }, /malformed section "letters"/],
  ];
  for (const [why, mutate, want] of cases) {
    const got = problemsAfter(mutate);
    assert.ok(got.some((p) => want.test(p)), `${why}: expected ${want}, got ${JSON.stringify(got)}`);
  }
});

test('a renamed page redirects for good, in every spelling that reached it', () => {
  assert.deepEqual(problemsAfter((s) => renamed(s)), []);
  // A term retired into a section takes its old #link there.
  assert.deepEqual(problemsAfter((s) => { renamed(s, '/section/letters'); s.legacyAnchors.old = 'section-letters'; }), []);
  assert.match(problemsAfter((s) => renamed(s, '/section/letters')).join('\n'), /"old" should map to "section-letters" here too/);
  assert.equal(renderRedirects({ '/term/old': '/term/alpha' }),
    '# Generated from data/redirects.json.\n/term/old /term/alpha 301\n/term/old/ /term/alpha 301\n/term/old.html /term/alpha 301\n/term/old/index /term/alpha 301\n/term/old/index.html /term/alpha 301\n/term/old.md /term/alpha.md 301\n');
});

test('house style binds from verification on, so a legacy entry keeps its length until then', () => {
  assert.deepEqual(problemsAfter((s, a, b) => { b.definition = `${words(41)}.`; }), []);
});

test('a listed entry may be one a snapshot entry was renamed to', () => {
  // The four entries that joined the list legitimately were renames and a split.
  assert.deepEqual(problemsAfter((s) => {
    s.unverifiedSnapshot = ['beta-old'];
    s.legacyAnchors = { 'alpha-old': 'alpha', 'beta-old': 'beta' };
  }), []);
});

test('an entry added on the cutoff day may be unverified (the boundary)', () => {
  assert.deepEqual(problemsAfter((s, a, b) => { b.added = LEGACY_CUTOFF; }), []);
});

test('a source title keeps its brackets, as titles are quoted from the page', () => {
  assert.deepEqual(problemsAfter((s, a) => { a.sources[0].title = 'NIST AI 100-2, section \'Evasion\' [NISTAML.022]'; }), []);
});

test('an asterisk straight after a letter is a name, not emphasis', () => {
  assert.deepEqual(problemsAfter((s, a) => { a.definition = 'unlike A* search, or IDA*.'; }), []);
});

test('a section may list the ids it went by', () => {
  assert.deepEqual(problemsAfter((s) => { s.sections[0].formerly = ['section-old-letters', 'section-abc']; }), []);
});

test('the served old-link map holds entry anchors, then each section\'s former ids', () => {
  const s = fixture();
  s.sections[1].formerly = ['section-numbers'];
  assert.deepEqual(JSON.parse(renderLegacyAnchors(s.legacyAnchors, s.sections)), { 'alpha-old': 'alpha', 'section-numbers': 'digits' });
  // With no former ids it is the data file as written, byte for byte.
  assert.equal(renderLegacyAnchors({ 'alpha-old': 'alpha' }, fixture().sections), '{\n  "alpha-old": "alpha"\n}\n');
});

test('a later sense of the same word lives at <slug>-<scope>', () => {
  assert.deepEqual(problemsAfter((s) => {
    s.entries.push({ slug: 'alpha-finance', entry: { ...verifiedEntry('alpha'), scope: 'finance', definition: 'excess return.' } });
    s.served.push('/term/alpha-finance');
  }), []);
});

test('a respelling of a headword collides with none of that headword\'s senses', () => {
  const sense = (scope, aliases) => ({ ...verifiedEntry('fine-tuning'), scope, aliases });
  assert.deepEqual(problemsAfter((s) => {
    s.entries.push({ slug: 'fine-tuning', entry: sense('machine learning', ['fine tuning']) });
    s.entries.push({ slug: 'fine-tuning-music', entry: sense('music', ['fine tuning']) });
    s.served.push('/term/fine-tuning', '/term/fine-tuning-music');
  }), []);
});

// ── canonical form ───────────────────────────────────────────────────────────

test('canonical() puts fields in order and keeps unknown ones for the checks to report', () => {
  const shuffled = Object.fromEntries(Object.entries(verifiedEntry('alpha')).reverse());
  shuffled.sources = shuffled.sources.map((s) => Object.fromEntries(Object.entries(s).reverse()));
  shuffled.example = 'kept';
  const parsed = JSON.parse(canonical(shuffled));
  assert.deepEqual(Object.keys(parsed), [...FIELDS, 'example']);
  assert.deepEqual(Object.keys(parsed.sources[0]), ['url', 'title', 'publisher', 'year', 'kind', 'opened', 'archived']);
  assert.ok(canonical(shuffled).endsWith('}\n') && !canonical(shuffled).endsWith('\n\n'));
});

// ── what consumers see ───────────────────────────────────────────────────────

test('terms.json stays an array whose first four fields keep their meaning', () => {
  const rows = toPublic(fixture());
  assert.deepEqual(rows.map((r) => r.slug), ['alpha', 'beta', 'omega'], 'section order, then by name');
  for (const r of rows) assert.deepEqual(Object.keys(r).slice(0, 4), ['term', 'definition', 'category', 'scope']);
  assert.equal(rows[0].category, 'Letters', 'category is the section name');
  assert.equal(rows[2].category, 'Digits');
});

test('llms.txt shows aliases, scope and links, and nothing extra when they are absent', () => {
  const s = fixture();
  Object.assign(s.entries[0].entry, { aliases: ['A'], scope: 'Greek', related: ['beta'], distinct_from: ['omega'] });
  const lines = renderLlms(toPublic(s), s.sections).split('\n');
  assert.ok(lines.includes('- **alpha (A)** (Greek): the letter alpha. See also: beta. Not to be confused with: omega.'), lines.join('\n'));
  assert.ok(lines.includes('- **beta**: the letter beta.'));
  assert.ok(lines.includes('## Letters') && lines.includes('## Digits'));
  assert.match(lines.find((l) => l.startsWith('>')), /3 terms across 2 categories/);
});

test('llms.txt escapes an asterisk in a headword, which would otherwise close the bold', () => {
  const s = fixture();
  Object.assign(s.entries[0].entry, { term: 'A* search', aliases: ['A*'] });
  const lines = renderLlms(toPublic(s), s.sections).split('\n');
  assert.ok(lines.includes('- **A\\* search (A\\*)**: the letter alpha.'), lines.join('\n'));
  s.entries[0].entry.aliases = ['A\\*'];
  assert.ok(renderLlms(toPublic(s), s.sections).split('\n').includes('- **A\\* search (A\\\\\\*)**: the letter alpha.'));
});

test('llms.txt names a scoped link with its scope, so two senses stay apart', () => {
  const s = fixture();
  s.entries.push({ slug: 'beta-finance', entry: { ...verifiedEntry('beta'), scope: 'finance', definition: 'market risk.' } });
  s.entries[0].entry.related = ['beta', 'beta-finance'];
  const lines = renderLlms(toPublic(s), s.sections).split('\n');
  assert.ok(lines.includes('- **alpha**: the letter alpha. See also: beta, beta (finance).'), lines.join('\n'));
});

test('terms.json order does not depend on the machine: folded name, then code unit', () => {
  const s = fixture();
  for (const [slug, term] of [['zeta', 'zeta'], ['eta', 'Éta'], ['eta-x', 'eta']]) {
    s.entries.push({ slug, entry: { ...verifiedEntry(term), scope: slug === 'eta-x' ? 'x' : null } });
  }
  // "Éta" and "eta" fold alike, so the code unit decides, and the plain letter sorts first.
  const order = toPublic(s).filter((r) => r.section === 'letters').map((r) => `${r.term}|${r.scope ?? ''}`);
  assert.deepEqual(order, ['alpha|', 'beta|', 'eta|x', 'Éta|', 'zeta|']);
});

test('two entries not to be confused with each other each say so', () => {
  // Held here and not in checkStore: a one-sided link misleads nobody, so it
  // should not stop a deploy, but the reader of the other page misses it.
  const { entries } = loadStore(root);
  const by = new Map(entries.map(({ slug, entry }) => [slug, entry]));
  const oneSided = entries.flatMap(({ slug, entry }) => entry.distinct_from
    .filter((o) => !by.get(o).distinct_from.includes(slug)).map((o) => `${slug} -> ${o}`));
  assert.deepEqual(oneSided, []);
});
