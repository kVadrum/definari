// The term pages' renderers (scripts/pages.mjs). The store refuses markup and
// non-https links before anything is rendered, so the hostile rows below could
// never come from data/; they pin the page's own escaping, which is what holds
// if that rule is ever loosened.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { citation, esc, firstSentence, jsonForScript, longDate, pageContext, renderSectionMarkdown, renderSectionPage, renderSitemap, renderTermMarkdown, renderTermPage } from './pages.mjs';
import { renderLlms } from './terms.mjs';

const SECTIONS = [{ slug: 'letters', name: 'Letters', subsections: [{ slug: 'greek', name: 'greek & roman' }] }];
const row = (slug, extra = {}) => ({
  term: slug, definition: `the letter ${slug}.`, category: 'Letters', scope: null, slug, aliases: [], section: 'letters',
  subsection: null, status: null, note: null, origin: null, sources: [], related: [], distinct_from: [],
  added: '2026-06-22', verified: null, ...extra,
});
const page = (t, rows = [t]) => renderTermPage(t, pageContext(rows, SECTIONS));
const md = (t, rows = [t]) => renderTermMarkdown(t, pageContext(rows, SECTIONS));

test('esc escapes the five characters HTML treats as markup', () => {
  assert.equal(esc(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
});

test('JSON in a script block cannot close the block', () => {
  const out = jsonForScript({ d: '</script><script>alert(1)</script>' });
  assert.ok(!out.includes('</script'), out);
  assert.deepEqual(JSON.parse(out), { d: '</script><script>alert(1)</script>' });
});

test('a hostile row renders as text everywhere on its page', () => {
  // Every field the page prints carries a tag of its own (<x-…> is never page
  // markup), and so does the entry it links to, so a field printed without esc()
  // shows up here by name.
  const t = row('evil', {
    term: '<img src=x onerror=alert(1)>',
    definition: 'a "quote" </script><script>alert(1)</script> & more.',
    aliases: ['<b>x</b>'],
    scope: '<x-scope>',
    note: '<x-note>',
    origin: '<i>o</i>',
    related: ['evil-two'],
    sources: [{ url: 'javascript:alert(1)', title: '<script>t</script>', publisher: '<x-publisher>', year: 2020, kind: '<x-kind>' }],
  });
  const linked = row('evil-two', { term: '<x-linked-name>' });
  const html = page(t, [t, linked]);
  assert.ok(!/<img|<script>alert|<b>x<\/b>|<i>o<\/i>|<script>t/.test(html), 'markup from a field reached the page unescaped');
  assert.deepEqual(html.match(/<x-[a-z-]+>/g) ?? [], [], 'a field reached the page unescaped');
  assert.ok(html.includes('&lt;x-linked-name&gt;'), 'the linked entry was not printed at all');
  assert.ok(!html.includes('href="javascript:'), 'a non-https source became a link');
  assert.deepEqual(html.match(/<script\b[^>]*>/g), ['<script src="/theme.js">', '<script type="application/ld+json">'],
    'a page carries the theme script and the JSON-LD block, and no other script');
  assert.equal((html.match(/<\/script>/g) ?? []).length, 2, 'only the theme script and the JSON-LD block may close a script');
  assert.ok(!md(t, [t, linked]).includes('](<javascript:'), 'a non-https source became a Markdown link');
});

test('a value that Markdown would act on is printed as text everywhere in the Markdown twins', () => {
  // Every field carries emphasis of its own, so one printed raw shows up by name.
  const t = row('evil', {
    term: '_term_', aliases: ['_alias_'], scope: '_scope_', definition: '_definition_ `c` ~~s~~ &amp; <b>.', note: '# _note_', origin: '_origin_',
    status: '_status_', subsection: 'sub', related: ['evil-two'],
    sources: [{ url: 'https://e.org/a', title: '_title_', publisher: '_publisher_', year: 2020, kind: '_kind_' }],
  });
  const rows = [t, row('evil-two', { term: '_linked_', definition: '1. _second_' })];
  const sections = [{ slug: 'letters', name: 'a _section_', subsections: [{ slug: 'sub', name: 'a _sub_' }] }];
  const ctx = pageContext(rows, sections);
  const twins = { term: renderTermMarkdown(t, ctx), 'linked term': renderTermMarkdown(rows[1], ctx), section: renderSectionMarkdown(ctx.used[0]), 'llms.txt': renderLlms(rows, sections) };
  for (const [name, text] of Object.entries(twins)) {
    assert.deepEqual(text.match(/(?<![\\\w])_\w+/g) ?? [], [], `${name}: a field was printed raw`);
    assert.ok(!/(?<!\\)(?:`|~|&amp;|<b)/.test(text), `${name}: code, strikethrough, a reference or a tag was printed raw`);
  }
  assert.match(twins.section, /^# a \\_section\\_$/m);
  assert.match(twins.section, /^## A \\_sub\\_$/m);
  assert.match(twins['llms.txt'], /^## a \\_section\\_$/m);
  assert.match(twins.term, /^\\# \\_note\\_$/m, 'a note opened a heading');
  assert.match(twins['linked term'], /^1\\\. \\_second\\_$/m, 'a definition opened a list');
});

test('a source URL cannot close its Markdown link early', () => {
  const url = 'https://a.example/x>)[c](javascript:alert(1)';
  const out = md(row('alpha', { sources: [{ url, title: 'T', publisher: 'P', year: 2020, kind: 'primary' }] }));
  // A <...> destination ends at its first ">", so the whole URL must sit before
  // it, its own ">" encoded: what looks like a second link is inert text in the URL.
  const dest = out.match(/^- \[T\]\(<([^>]*)>\)\. P, 2020\. \(primary\)$/m);
  assert.ok(dest, out);
  assert.equal(dest[1], 'https://a.example/x%3E)[c](javascript:alert(1)');
});

test('a source with no publisher or year, or a title that ends a sentence, gets no stray stop', () => {
  const t = row('alpha', { sources: [
    { url: 'https://e.org/a', title: 'A spec', publisher: null, year: null, kind: 'primary' },
    { url: 'https://e.org/b', title: 'What is a spec?', publisher: 'Pub', year: 2001, kind: 'secondary' },
  ] });
  const html = page(t);
  assert.match(html, /<span class="source__by"><span class="source__kind">primary<\/span><\/span>/);
  assert.match(html, /<span class="source__by">Pub, 2001\. <span class="source__kind">secondary<\/span><\/span>/);
  const out = md(t);
  assert.match(out, /^- \[A spec\]\(<https:\/\/e\.org\/a>\)\. \(primary\)$/m);
  assert.match(out, /^- \[What is a spec\?\]\(<https:\/\/e\.org\/b>\) Pub, 2001\. \(secondary\)$/m);
});

test('the meta description is the first sentence, and an abbreviation does not end it', () => {
  assert.equal(firstSentence('a thing, e.g. a widget. Its use is wide.'), 'a thing, e.g. a widget.');
  assert.equal(firstSentence('one sentence only.'), 'one sentence only.');
  assert.match(page(row('alpha', { definition: 'first part. Second part.' })),
    /<meta name="description" content="alpha: first part\." \/>/);
});

test('dates print in words without any time zone shifting them', () => {
  assert.equal(longDate('2026-01-01'), 'January 1, 2026');
  assert.equal(longDate('2026-12-31'), 'December 31, 2026');
});

test('a page carries its canonical URL, structured data and Markdown twin', () => {
  const html = page(row('alpha', { aliases: ['A'] }));
  assert.match(html, /<link rel="canonical" href="https:\/\/definari\.com\/term\/alpha" \/>/);
  assert.match(html, /<link rel="alternate" type="text\/markdown" href="\/term\/alpha\.md"/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld['@type'], 'DefinedTerm');
  assert.equal(ld.url, 'https://definari.com/term/alpha');
  assert.deepEqual(ld.alternateName, ['A']);
  assert.equal(ld.inDefinedTermSet['@id'], 'https://definari.com/#glossary');
});

test('an unchecked legacy entry says so instead of listing no sources', () => {
  const html = page(row('alpha'));
  assert.match(html, /None yet\./);
  assert.match(html, /Not yet checked against sources\./);
  assert.match(md(row('alpha')), /None yet: this entry predates the two-source rule/);
});

test('a checked entry lists its sources and the day it was checked', () => {
  const t = row('alpha', {
    verified: '2026-12-07', status: 'established',
    sources: [{ url: 'https://example.org/a', title: 'A [B]', publisher: 'Pub (Ann)', year: 2001, kind: 'primary' }],
  });
  const html = page(t);
  assert.match(html, /<a class="source__title" href="https:\/\/example\.org\/a">A \[B\]<\/a>/);
  assert.match(html, /Checked against its sources <time datetime="2026-12-07">December 7, 2026<\/time>\./);
  assert.match(html, /Established: in settled use\./);
  assert.match(md(t), /^- \[A \\\[B\\\]\]\(<https:\/\/example\.org\/a>\)\. Pub \(Ann\), 2001\. \(primary\)$/m);
  assert.equal(citation(t), '“alpha.” Definari, KeMeK Network, 2026. https://definari.com/term/alpha');
});

test('two senses of one word link to each other, and links use the other entry\'s name', () => {
  const a = row('policy', { term: 'policy' });
  const b = row('policy-rl', { term: 'policy', scope: 'reinforcement learning', related: ['alpha'] });
  const c = row('alpha');
  const rows = [a, b, c];
  assert.match(page(a, rows), /<dt>Other senses<\/dt>\s*<dd><a href="\/term\/policy-rl">policy \(reinforcement learning\)<\/a><\/dd>/);
  assert.match(page(b, rows), /<dt>See also<\/dt>\s*<dd><a href="\/term\/alpha">alpha<\/a><\/dd>/);
  assert.ok(!/Other senses/.test(page(c, rows)), 'a word with one sense lists other senses');
  assert.match(md(b, rows), /## See also\n\n- \[alpha\]\(<https:\/\/definari\.com\/term\/alpha>\)/);
});

test('two spellings of one word are listed as its senses, as the store treats them', () => {
  const a = row('fine-tuning', { term: 'fine-tuning' });
  const b = row('fine-tuning-x', { term: 'Fine tuning', scope: 'x' });
  assert.match(page(a, [a, b]), /<dt>Other senses<\/dt>\s*<dd><a href="\/term\/fine-tuning-x">Fine tuning \(x\)<\/a><\/dd>/);
  assert.match(page(b, [a, b]), /<dt>Other senses<\/dt>\s*<dd><a href="\/term\/fine-tuning">fine-tuning<\/a><\/dd>/);
});

test('the section line names the section and the subsection', () => {
  assert.match(page(row('alpha', { subsection: 'greek' })), /<p class="lemma__where"><a href="\/section\/letters">Letters<\/a> \/ <a href="\/section\/letters#topic-greek">greek &amp; roman<\/a><\/p>/);
  assert.match(md(row('alpha', { subsection: 'greek' })), /^- Section: \[Letters\]\(<https:\/\/definari\.com\/section\/letters>\) \/ \[greek & roman\]\(<https:\/\/definari\.com\/section\/letters#topic-greek>\)$/m);
});

test('the sitemap lists every term with the day it was last checked, or added', () => {
  const xml = renderSitemap([row('alpha', { verified: '2026-12-07' }), row('beta')], SECTIONS);
  assert.match(xml, /<loc>https:\/\/definari\.com\/section\/letters<\/loc>\n {2}<\/url>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/term\/alpha<\/loc>\n {4}<lastmod>2026-12-07<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/term\/beta<\/loc>\n {4}<lastmod>2026-06-22<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/cards<\/loc>/);
});

// ── section pages ────────────────────────────────────────────────────────────

const sectionPage = (rows, sections = SECTIONS, at = 0) => {
  const ctx = pageContext(rows, sections);
  return renderSectionPage(ctx.used[at], ctx);
};

test('a section page lists its entries by subsection, the unplaced ones last', () => {
  const rows = [row('alpha', { subsection: 'greek', aliases: ['A'] }), row('beta', { scope: 'x' })];
  const html = sectionPage(rows);
  assert.match(html, /<link rel="canonical" href="https:\/\/definari\.com\/section\/letters" \/>/);
  assert.match(html, /<link rel="alternate" type="text\/markdown" href="\/section\/letters\.md"/);
  assert.deepEqual([...html.matchAll(/<h2 [^>]*>(.*?)<\/h2>/g)].map((m) => m[1]), ['Greek &amp; roman', 'More in this section']);
  assert.ok(html.indexOf('/term/alpha"') < html.indexOf('/term/beta"'));
  assert.match(html, /href="\/term\/alpha">alpha \(A\)<\/a>/);
  assert.match(html, /<span class="scope">x<\/span>/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(ld.hasDefinedTerm.map((t) => t['@id']), rows.map((t) => `https://definari.com/term/${t.slug}`));
  const text = renderSectionMarkdown(pageContext(rows, SECTIONS).used[0]);
  assert.match(text, /^## Greek & roman\n\n- \[alpha \(A\)\]\(<https:\/\/definari\.com\/term\/alpha>\): the letter alpha\.$/m);
});

test('a section whose entries are all unplaced has no topic headings and no contents list', () => {
  const html = sectionPage([row('alpha')]);
  assert.ok(!/<h2|class="contents"/.test(html), html);
  assert.match(html, /href="\/term\/alpha"/);
});

test('a hostile row or section renders as text on the section page', () => {
  const sections = [{ slug: 'letters', name: '<x-section>', subsections: [{ slug: 'greek', name: '<x-sub>' }] }];
  const html = sectionPage([row('evil', { term: '<x-term>', aliases: ['<x-alias>'], scope: '<x-scope>', definition: '</script><x-def>', subsection: 'greek' }), row('beta')], sections);
  assert.deepEqual(html.match(/<x-[a-z-]+>/g) ?? [], []);
  assert.deepEqual(html.match(/<script\b[^>]*>/g), ['<script src="/theme.js">', '<script type="application/ld+json">']);
  assert.equal((html.match(/<\/script>/g) ?? []).length, 2);
});

test('section pages lead to their neighbours in reading order, skipping empty sections', () => {
  const sections = ['one', 'empty', 'two', 'three'].map((slug) => ({ slug, name: slug, subsections: [] }));
  const rows = ['one', 'two', 'three'].map((section) => row(`t-${section}`, { section }));
  const turns = (at) => [...sectionPage(rows, sections, at).matchAll(/rel="(prev|next)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(turns(0), [['next', '/section/two']]);
  assert.deepEqual(turns(1), [['prev', '/section/one'], ['next', '/section/three']]);
  assert.deepEqual(turns(2), [['prev', '/section/two']]);
});

test('a subsection slug that spells one of the page\'s own ids makes no second one', () => {
  const subs = ['entry', 'more', 'greek', 'greek-name'].map((slug) => ({ slug, name: slug }));
  const rows = [...subs.map((s) => row(`t-${s.slug}`, { subsection: s.slug })), row('loose')];
  const html = sectionPage(rows, [{ slug: 'letters', name: 'Letters', subsections: subs }]);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, ids.join(' '));
  assert.match(html, /href="#topic-entry"/);
});
