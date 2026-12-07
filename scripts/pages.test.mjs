// The term pages' renderers (scripts/pages.mjs). The store refuses markup and
// non-https links before anything is rendered, so the hostile rows below could
// never come from data/; they pin the page's own escaping, which is what holds
// if that rule is ever loosened.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { citation, esc, firstSentence, jsonForScript, longDate, pageContext, renderSitemap, renderTermMarkdown, renderTermPage } from './pages.mjs';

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
  const t = row('evil', {
    term: '<img src=x onerror=alert(1)>',
    definition: 'a "quote" </script><script>alert(1)</script> & more.',
    aliases: ['<b>x</b>'],
    origin: '<i>o</i>',
    sources: [{ url: 'javascript:alert(1)', title: '<script>t</script>', publisher: 'P', year: 2020, kind: 'primary' }],
  });
  const html = page(t);
  assert.ok(!/<img|<script>alert|<b>x<\/b>|<i>o<\/i>|<script>t/.test(html), 'markup from a field reached the page unescaped');
  assert.ok(!html.includes('href="javascript:'), 'a non-https source became a link');
  assert.equal((html.match(/<\/script>/g) ?? []).length, 1, 'only the JSON-LD block may close a script');
  assert.ok(!md(t).includes('](<javascript:'), 'a non-https source became a Markdown link');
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

test('the section line names the section and the subsection', () => {
  assert.match(page(row('alpha', { subsection: 'greek' })), /<p class="lemma__where">Letters \/ greek &amp; roman<\/p>/);
});

test('the sitemap lists every term with the day it was last checked, or added', () => {
  const xml = renderSitemap([row('alpha', { verified: '2026-12-07' }), row('beta')]);
  assert.match(xml, /<loc>https:\/\/definari\.com\/term\/alpha<\/loc>\n {4}<lastmod>2026-12-07<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/term\/beta<\/loc>\n {4}<lastmod>2026-06-22<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/definari\.com\/cards<\/loc>/);
});
