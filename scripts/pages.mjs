// The pages the build pre-renders from the public rows: one HTML page and one
// Markdown twin per term, and the sitemap that lists them. Pure: strings in,
// strings out, nothing written. Entry prose is plain text by rule (terms.mjs
// refuses markup and links), but every value is still escaped here, because a
// page is the one output a browser parses, and the rule could be loosened
// without anyone remembering this file depends on it.

export const SITE = 'https://definari.com';
const REPO = 'https://github.com/kVadrum/definari';

export const termPath = (slug) => `/term/${slug}`;
const termUrl = (slug) => `${SITE}${termPath(slug)}`;

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

// JSON inside <script> ends at the first "</script", whatever the JSON says,
// so every "<" is written as its escape; JSON readers decode it back.
export const jsonForScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Dates are stored as YYYY-MM-DD and printed without Date, so no time zone can
// move one a day.
export const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};

// A scoped entry is named with its scope, so two senses of a word stay apart.
const nameOf = (t) => (t.scope ? `${t.term} (${t.scope})` : t.term);

// The quotable answer: the definition's first sentence. A sentence ends at a
// full stop followed by a capital, since definitions start lowercase and an
// abbreviation inside one ("e.g. a") is followed by lowercase.
export const firstSentence = (text) => text.split(/(?<=\.)\s+(?=[A-Z])/)[0];

const STATUS = {
  established: 'in settled use',
  emerging: 'in use, and still settling',
  contested: 'its sources disagree on what it means',
  historical: null,
};

// Everything a page needs about the rest of the glossary, built once per build
// rather than once per page.
export function pageContext(rows, sections) {
  const bySlug = new Map(rows.map((t) => [t.slug, t]));
  const senses = new Map();
  for (const t of rows) {
    const key = t.term.toLowerCase();
    senses.set(key, [...(senses.get(key) ?? []), t]);
  }
  const sectionBySlug = new Map(sections.map((s) => [s.slug, s]));
  return { bySlug, senses, sectionBySlug };
}

function place(t, ctx) {
  const section = ctx.sectionBySlug.get(t.section);
  const sub = section?.subsections?.find((s) => s.slug === t.subsection);
  return { section, sub };
}

const otherSenses = (t, ctx) => (ctx.senses.get(t.term.toLowerCase()) ?? []).filter((o) => o.slug !== t.slug);

// ── the HTML page ────────────────────────────────────────────────────────────

const termLinks = (slugs, ctx) => slugs.map((s) => ctx.bySlug.get(s))
  .map((o) => `<a href="${esc(termPath(o.slug))}">${esc(nameOf(o))}</a>`).join(', ');

// The store already refuses a source URL that is not https, but an href is
// where any other scheme would run, so the page checks again rather than trust it.
const isHttps = (u) => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);

function sourceItem(s) {
  const by = [s.publisher, s.year].filter((v) => v !== null && v !== undefined && v !== '').join(', ');
  const title = isHttps(s.url) ? `<a class="source__title" href="${esc(s.url)}">${esc(s.title)}</a>` : `<span class="source__title">${esc(s.title)}</span>`;
  return `<li class="source">
                  ${title}
                  <span class="source__by">${esc(by)}. <span class="source__kind">${esc(s.kind)}</span></span>
                </li>`;
}

function issueUrl(t) {
  const title = `Correction: ${nameOf(t)}`;
  const body = `Entry: ${termUrl(t.slug)}\nFile: data/terms/${t.slug}.json\n\nWhat is wrong, and which source shows it:\n`;
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

export const citation = (t) => `“${nameOf(t)}.” Definari, KeMeK Network, ${(t.verified ?? t.added).slice(0, 4)}. ${termUrl(t.slug)}`;

export function renderTermPage(t, ctx) {
  const url = termUrl(t.slug);
  const name = nameOf(t);
  const { section, sub } = place(t, ctx);
  const description = `${name}: ${firstSentence(t.definition)}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTerm',
    '@id': url,
    url,
    name: t.term,
    ...(t.aliases.length ? { alternateName: t.aliases } : {}),
    description: t.definition,
    inDefinedTermSet: { '@type': 'DefinedTermSet', '@id': `${SITE}/#glossary`, name: 'Definari', url: `${SITE}/` },
  };

  const rows = [];
  const row = (label, body) => rows.push(`<dt>${label}</dt>
            <dd>${body}</dd>`);
  if (t.note) row('Note', esc(t.note));
  if (t.origin) row('Origin', esc(t.origin));
  row('Sources', t.sources.length
    ? `<ul class="sources">
                ${t.sources.map(sourceItem).join('\n                ')}
              </ul>`
    : 'None yet. This entry was written before every entry needed two published sources, one of them primary, and it is waiting to be checked against them.');
  const others = otherSenses(t, ctx);
  if (others.length) row('Other senses', termLinks(others.map((o) => o.slug), ctx));
  if (t.related.length) row('See also', termLinks(t.related, ctx));
  if (t.distinct_from.length) row('Not to be confused with', termLinks(t.distinct_from, ctx));
  if (t.status) row('Status', `${esc(t.status[0].toUpperCase() + t.status.slice(1))}${STATUS[t.status] ? `: ${esc(STATUS[t.status])}` : ''}.`);
  row('Entry', `Added <time datetime="${esc(t.added)}">${esc(longDate(t.added))}</time>. ${t.verified
    ? `Checked against its sources <time datetime="${esc(t.verified)}">${esc(longDate(t.verified))}</time>.`
    : 'Not yet checked against sources.'}`);
  row('Cite it as', `<span class="cite">${esc(citation(t))}</span>`);

  const where = section ? `${esc(section.name)}${sub ? ` / ${esc(sub.name)}` : ''}` : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(name)} — Definari</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(url)}" />
    <link rel="alternate" type="text/markdown" href="${esc(termPath(t.slug))}.md" title="This entry as Markdown" />
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#f2eee6" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#0d0c17" media="(prefers-color-scheme: dark)" />

    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Definari" />
    <meta property="og:url" content="${esc(url)}" />
    <meta property="og:title" content="${esc(name)} — Definari" />
    <meta property="og:description" content="${esc(t.definition)}" />
    <meta property="og:image" content="${SITE}/og.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />

    <link rel="preload" href="/fonts/fraunces-roman-latin-v38.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="preload" href="/fonts/fraunces-italic-latin-v38.woff2" as="font" type="font/woff2" crossorigin />

    <script type="application/ld+json">${jsonForScript(ld)}</script>

    <link rel="stylesheet" href="/styles.css" />
    <link rel="stylesheet" href="/term.css" />
  </head>
  <body class="term-page">
    <a class="skip" href="#entry">Skip to the entry</a>

    <div class="sheet">
      <header class="term-head">
        <a class="term-head__home" href="/">Definari</a>
        <a class="term-head__study" href="/cards?deck=${esc(t.section)}">Study this section as flash cards</a>
      </header>

      <main id="entry" tabindex="-1">
        <article class="lemma">
          ${where ? `<p class="lemma__where">${where}</p>\n          ` : ''}<h1 class="lemma__term">${esc(t.term)}</h1>
          ${t.scope ? `<p class="lemma__scope"><span class="scope">${esc(t.scope)}</span></p>\n          ` : ''}${t.aliases.length
    ? `<p class="lemma__aka"><i>also</i> ${t.aliases.map((a) => `<b>${esc(a)}</b>`).join(', ')}</p>\n          ` : ''}<p class="lemma__def">${esc(t.definition)}</p>

          <dl class="apparatus">
            ${rows.join('\n            ')}
          </dl>

          <p class="lemma__tools">
            <a href="${esc(issueUrl(t))}">Suggest a correction</a>
            <a href="${esc(`${REPO}/commits/main/data/terms/${t.slug}.json`)}">See this entry’s history</a>
            <a href="${esc(termPath(t.slug))}.md">Read it as Markdown</a>
          </p>
        </article>
      </main>

      <footer class="colophon">
        <p class="colophon__legal">
          Text licensed
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY&nbsp;4.0</a>
          · <a href="/">the full glossary</a> ·
          <a href="https://kemek.com">KeMeK Network</a> © 2026
        </p>
      </footer>
    </div>
  </body>
</html>
`;
}

// ── the Markdown twin ────────────────────────────────────────────────────────

// Link text may hold brackets (a source title quoted as its page gives it), and
// a URL may hold parentheses, so both are written in the forms Markdown keeps literal.
const mdText = (s) => String(s).replace(/[\\[\]]/g, '\\$&');
const mdLink = (text, url) => `[${mdText(text)}](<${url}>)`;

export function renderTermMarkdown(t, ctx) {
  const { section, sub } = place(t, ctx);
  const lines = [`# ${nameOf(t)}`, '', t.definition, ''];
  const facts = [];
  if (t.aliases.length) facts.push(`- Also called: ${t.aliases.join(', ')}`);
  if (section) facts.push(`- Section: ${section.name}${sub ? ` / ${sub.name}` : ''}`);
  if (t.status) facts.push(`- Status: ${t.status}`);
  if (t.origin) facts.push(`- Origin: ${t.origin}`);
  if (facts.length) lines.push(...facts, '');
  if (t.note) lines.push(t.note, '');
  lines.push('## Sources', '');
  if (t.sources.length) {
    for (const s of t.sources) lines.push(`- ${isHttps(s.url) ? mdLink(s.title, s.url) : mdText(s.title)}. ${[s.publisher, s.year].filter((v) => v !== null && v !== '').join(', ')}. (${s.kind})`);
  } else {
    lines.push('None yet: this entry predates the two-source rule and is waiting to be checked.');
  }
  lines.push('');
  const linkList = (title, slugs) => {
    if (!slugs.length) return;
    lines.push(`## ${title}`, '', ...slugs.map((s) => ctx.bySlug.get(s)).map((o) => `- ${mdLink(nameOf(o), termUrl(o.slug))}`), '');
  };
  linkList('Other senses', otherSenses(t, ctx).map((o) => o.slug));
  linkList('See also', t.related);
  linkList('Not to be confused with', t.distinct_from);
  lines.push(
    `Added ${t.added}.${t.verified ? ` Checked against its sources ${t.verified}.` : ' Not yet checked against sources.'}`,
    '',
    `Cite as: ${citation(t)}`,
    '',
    `From Definari (${termUrl(t.slug)}), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).`,
    '',
  );
  return lines.join('\n');
}

// ── the sitemap ──────────────────────────────────────────────────────────────

// Each term's lastmod is the day it was last checked against its sources, or
// added when it has not been. Slugs are [a-z0-9-], so no URL here needs escaping.
export function renderSitemap(rows) {
  const url = (loc, extra) => `  <url>\n    <loc>${loc}</loc>\n${extra}  </url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    url(`${SITE}/`, '    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n'),
    url(`${SITE}/cards`, '    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n'),
    ...rows.map((t) => url(termUrl(t.slug), `    <lastmod>${t.verified ?? t.added}</lastmod>\n`)),
    '</urlset>',
    '',
  ].join('\n');
}
