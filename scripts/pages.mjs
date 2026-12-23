// The pages the build pre-renders from the public rows: one HTML page and one
// Markdown twin per term and per section, and the sitemap that lists them. Pure: strings in,
// strings out, nothing written. Entry prose is plain text by rule (terms.mjs
// refuses markup and links), but every value is still escaped here, because a
// page is the one output a browser parses, and the rule could be loosened
// without anyone remembering this file depends on it.

import { headword, mdText, nameKey, sectionsInUse, senseName } from './terms.mjs';

export const SITE = 'https://definari.com';
const REPO = 'https://github.com/kVadrum/definari';
// The whole glossary as schema.org names it; site/index.html uses the same @id.
const GLOSSARY = { '@type': 'DefinedTermSet', '@id': `${SITE}/#glossary`, name: 'Definari', url: `${SITE}/` };

// The folders build.mjs writes the pages into, and the URL each is served at,
// defined together so the two cannot drift apart. A section's address is its
// slug, which its name can change without moving; the slug itself never does.
export const TERM_DIR = 'term';
export const termPath = (slug) => `/${TERM_DIR}/${slug}`;
const termUrl = (slug) => `${SITE}${termPath(slug)}`;
export const SECTION_DIR = 'section';
const sectionPath = (slug) => `/${SECTION_DIR}/${slug}`;
const sectionUrl = (slug) => `${SITE}${sectionPath(slug)}`;
// A topic's id on its section's page, prefixed so that no subsection's slug can
// equal an id the page already uses.
const topicId = (slug) => `topic-${slug}`;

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
    const key = nameKey(t.term);
    senses.set(key, [...(senses.get(key) ?? []), t]);
  }
  const sectionBySlug = new Map(sections.map((s) => [s.slug, s]));
  return { bySlug, senses, sectionBySlug, used: sectionsInUse(rows, sections) };
}

// Where an entry sits, as [name, path] steps: its section, then its subsection.
// Nothing for a section the sections file lacks.
function place(t, ctx) {
  const section = ctx.sectionBySlug.get(t.section);
  if (!section) return [];
  const sub = section.subsections?.find((s) => s.slug === t.subsection);
  const steps = [[section.name, sectionPath(section.slug)]];
  if (sub) steps.push([sub.name, `${sectionPath(section.slug)}#${topicId(sub.slug)}`]);
  return steps;
}

// The links to other entries, in the order both renderers print them, each
// list left out when it is empty.
function crossRefs(t, ctx) {
  const others = (ctx.senses.get(nameKey(t.term)) ?? []).filter((o) => o.slug !== t.slug);
  const entries = (slugs) => slugs.map((s) => ctx.bySlug.get(s));
  return [['Other senses', others], ['See also', entries(t.related)], ['Not to be confused with', entries(t.distinct_from)]]
    .filter(([, list]) => list.length);
}

const byline = (s) => [s.publisher, s.year].filter((v) => v !== null && v !== undefined && v !== '').join(', ');

// ── the HTML page ────────────────────────────────────────────────────────────

// The store already refuses a source URL that is not https, but an href is
// where any other scheme would run, so the page checks again rather than trust it.
const isHttps = (u) => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);

function sourceItem(s) {
  const title = isHttps(s.url) ? `<a class="source__title" href="${esc(s.url)}">${esc(s.title)}</a>` : `<span class="source__title">${esc(s.title)}</span>`;
  const by = byline(s);
  return `<li class="source">
                  ${title}
                  <span class="source__by">${by ? `${esc(by)}. ` : ''}<span class="source__kind">${esc(s.kind)}</span></span>
                </li>`;
}

function issueUrl(t) {
  const title = `Correction: ${senseName(t)}`;
  const body = `Entry: ${termUrl(t.slug)}\nFile: data/terms/${t.slug}.json\n\nWhat is wrong, and which source shows it:\n`;
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

export const citation = (t) => `“${senseName(t)}.” Definari, KeMeK Network, ${(t.verified ?? t.added).slice(0, 4)}. ${termUrl(t.slug)}`;

export function renderTermPage(t, ctx) {
  const url = termUrl(t.slug);
  const name = senseName(t);
  const description = `${name}: ${firstSentence(t.definition)}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTerm',
    '@id': url,
    url,
    name: t.term,
    ...(t.aliases.length ? { alternateName: t.aliases } : {}),
    description: t.definition,
    inDefinedTermSet: GLOSSARY,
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
  for (const [label, list] of crossRefs(t, ctx)) {
    row(label, list.map((o) => `<a href="${esc(termPath(o.slug))}">${esc(senseName(o))}</a>`).join(', '));
  }
  if (t.status) {
    const gloss = STATUS[t.status];
    row('Status', `${esc(sentenceCase(t.status))}${gloss ? `: ${esc(gloss)}` : ''}.`);
  }
  const time = (iso) => `<time datetime="${esc(iso)}">${esc(longDate(iso))}</time>`;
  row('Entry', `Added ${time(t.added)}. ${t.verified ? `Checked against its sources ${time(t.verified)}.` : 'Not yet checked against sources.'}`);
  row('Cite it as', `<span class="cite">${esc(citation(t))}</span>`);

  const where = place(t, ctx).map(([label, to]) => `<a href="${esc(to)}">${esc(label)}</a>`).join(' / ');
  const head = [
    where && `<p class="lemma__where">${where}</p>`,
    `<h1 class="lemma__term">${esc(t.term)}</h1>`,
    t.scope && `<p class="lemma__scope"><span class="scope">${esc(t.scope)}</span></p>`,
    t.aliases.length > 0 && `<p class="lemma__aka"><i>also</i> ${t.aliases.map((a) => `<b>${esc(a)}</b>`).join(', ')}</p>`,
    `<p class="lemma__def">${esc(t.definition)}</p>`,
  ].filter(Boolean);
  return shell({
    path: termPath(t.slug), kind: 'entry', title: name, description, social: t.definition, ld, section: t.section, skip: 'Skip to the entry',
    body: `<article class="lemma">
          ${head.join('\n          ')}

          <dl class="apparatus">
            ${rows.join('\n            ')}
          </dl>

          <p class="lemma__tools">
            <a href="${esc(issueUrl(t))}">Suggest a correction</a>
            <a href="${esc(`${REPO}/commits/main/data/terms/${t.slug}.json`)}">See this entry’s history</a>
            <a href="${esc(termPath(t.slug))}.md">Read it as Markdown</a>
          </p>
        </article>`,
  });
}

// ── the section page ─────────────────────────────────────────────────────────

// A section's rows under its subsections, in the sections file's order, with
// the rows that have none last. A heading is printed only over entries, and the
// unplaced ones get one only when there are others to tell them from.
function sectionGroups(s) {
  const groups = (s.subsections ?? []).map((sub) => ({ id: topicId(sub.slug), name: sub.name, rows: s.rows.filter((t) => t.subsection === sub.slug) }));
  const placed = new Set(groups.flatMap((g) => g.rows));
  const rest = s.rows.filter((t) => !placed.has(t));
  const shown = groups.filter((g) => g.rows.length);
  if (rest.length) shown.push(shown.length ? { id: 'more', name: 'more in this section', rows: rest } : { id: null, name: null, rows: rest });
  return shown;
}

const sentenceCase = (name) => name[0].toUpperCase() + name.slice(1);
const count = (n) => `${n} ${n === 1 ? 'term' : 'terms'}`;
const sectionSummary = (s) => `${count(s.rows.length)} in ${s.name}, each defined in plain language, from Definari, a vendor-neutral glossary of AI and frontier technology.`;

// `s` is one of ctx.used: a section that holds entries, with its rows.
export function renderSectionPage(s, ctx) {
  const url = sectionUrl(s.slug);
  const groups = sectionGroups(s);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    '@id': url,
    url,
    name: `${s.name} — Definari`,
    isPartOf: GLOSSARY,
    hasDefinedTerm: s.rows.map((t) => ({ '@type': 'DefinedTerm', '@id': termUrl(t.slug), url: termUrl(t.slug), name: senseName(t) })),
  };
  // Rows carry no id: an entry's slug could equal one the page uses ("entry",
  // "more", "topic-model").
  const entry = (t) => `<div class="entry">
              <dt><a class="headword" href="${esc(termPath(t.slug))}">${esc(headword(t))}</a>${t.scope ? `<span class="scope">${esc(t.scope)}</span>` : ''}</dt>
              <dd>${esc(t.definition)}</dd>
            </div>`;
  const group = (g) => `<section class="topic"${g.id ? ` id="${esc(g.id)}" aria-labelledby="heading-${esc(g.id)}"` : ''}>
          ${g.name ? `<h2 class="topic__name" id="heading-${esc(g.id)}">${esc(sentenceCase(g.name))}</h2>
          ` : ''}<dl>
            ${g.rows.map(entry).join('\n            ')}
          </dl>
        </section>`;
  const contents = groups.length > 1 ? `
          <nav class="contents" aria-label="In this section">
            <ul>
              ${groups.map((g) => `<li><a href="#${esc(g.id)}">${esc(sentenceCase(g.name))}</a> <span class="contents__n">${g.rows.length}</span></li>`).join('\n              ')}
            </ul>
          </nav>` : '';
  // The sections are in reading order, so each page leads to its neighbours.
  const at = ctx.used.indexOf(s);
  const turn = [['Previous section', ctx.used[at - 1], 'prev'], ['Next section', ctx.used[at + 1], 'next']]
    .filter(([, o]) => o)
    .map(([label, o, rel]) => `<a class="turn__${rel}" rel="${rel}" href="${esc(sectionPath(o.slug))}"><span class="turn__label">${label}</span> ${esc(o.name)}</a>`);
  return shell({
    path: sectionPath(s.slug), kind: 'section', title: s.name, description: sectionSummary(s), ld, section: s.slug, skip: 'Skip to the terms',
    body: `<header class="topics-head">
          <h1 class="lemma__term">${esc(s.name)}</h1>
          <p class="topics-head__count">${count(s.rows.length)}</p>${contents}
        </header>

        ${groups.map(group).join('\n\n        ')}
${turn.length ? `
        <nav class="turn" aria-label="Neighbouring sections">
          ${turn.join('\n          ')}
        </nav>
` : ''}
        <p class="lemma__tools">
          <a href="${esc(sectionPath(s.slug))}.md">Read it as Markdown</a>
        </p>`,
  });
}

// ── what every pre-rendered page shares ──────────────────────────────────────

// `path` is where the page is served, its Markdown twin at the same path plus
// ".md"; `kind` is one of our own words, 'entry' or 'section'; `body` is HTML
// already escaped; every other value is escaped here.
function shell({ path, kind, title, description, social = description, ld, section, skip, body }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)} — Definari</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(SITE + path)}" />
    <link rel="alternate" type="text/markdown" href="${esc(path)}.md" title="This ${kind} as Markdown" />
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#0d0c17" />
    <script src="/theme.js"></script>

    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Definari" />
    <meta property="og:url" content="${esc(SITE + path)}" />
    <meta property="og:title" content="${esc(title)} — Definari" />
    <meta property="og:description" content="${esc(social)}" />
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
    <a class="skip" href="#entry">${esc(skip)}</a>

    <div class="sheet">
      <header class="term-head">
        <a class="term-head__home" href="/">Definari</a>
        <p class="term-head__line"><a class="term-head__study" href="/cards?deck=${esc(section)}">Study this section as flash cards</a></p>
        <div class="theme" role="group" aria-label="Theme" hidden>
          <button class="theme__choice" type="button" data-theme-choice="dark" aria-pressed="true">Dark</button>
          <button class="theme__choice" type="button" data-theme-choice="light" aria-pressed="false">Light</button>
        </div>
      </header>

      <main id="entry" tabindex="-1">
        ${body}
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

// Every value from the store is printed through mdText (terms.mjs), as every
// value on the HTML page goes through esc. A definition or a note also opens a
// line of its own, where a leading "#", "-", "+" or "1." would start a heading or
// a list. A URL may hold parentheses, so it is written inside <...>, where it
// ends at its first ">" (or a "\" escaping one). The store's URL check lets both
// through, so they are percent-encoded: a source URL cannot close its link early
// and append a link of its own.
const mdPara = (s) => mdText(s).replace(/^(\d+(?=[.)])|(?=[#+-]))/, '$1\\');
const mdLink = (text, url) => `[${mdText(text)}](<${url.replace(/[<>\\]/g, (c) => encodeURIComponent(c))}>)`;

export function renderTermMarkdown(t, ctx) {
  const where = place(t, ctx).map(([label, to]) => mdLink(label, `${SITE}${to}`)).join(' / ');
  const lines = [`# ${mdText(senseName(t))}`, '', mdPara(t.definition), ''];
  const facts = [];
  if (t.aliases.length) facts.push(`- Also called: ${t.aliases.map(mdText).join(', ')}`);
  if (where) facts.push(`- Section: ${where}`);
  if (t.status) facts.push(`- Status: ${mdText(t.status)}`);
  if (t.origin) facts.push(`- Origin: ${mdText(t.origin)}`);
  if (facts.length) lines.push(...facts, '');
  if (t.note) lines.push(mdPara(t.note), '');
  lines.push('## Sources', '');
  if (t.sources.length) {
    for (const s of t.sources) {
      // A title that ends a sentence itself ("What is data science?") takes no
      // second stop, and a source with neither publisher nor year gets no
      // empty byline between two stops.
      const stop = /[.?!]$/.test(s.title) ? '' : '.';
      const by = byline(s);
      lines.push(`- ${isHttps(s.url) ? mdLink(s.title, s.url) : mdText(s.title)}${stop}${by ? ` ${mdText(by)}.` : ''} (${mdText(s.kind)})`);
    }
  } else {
    lines.push('None yet: this entry predates the two-source rule and is waiting to be checked.');
  }
  lines.push('');
  for (const [label, list] of crossRefs(t, ctx)) {
    lines.push(`## ${label}`, '', ...list.map((o) => `- ${mdLink(senseName(o), termUrl(o.slug))}`), '');
  }
  lines.push(
    `Added ${t.added}.${t.verified ? ` Checked against its sources ${t.verified}.` : ' Not yet checked against sources.'}`,
    '',
    `Cite as: ${mdText(citation(t))}`,
    '',
    `From Definari (${termUrl(t.slug)}), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).`,
    '',
  );
  return lines.join('\n');
}

export function renderSectionMarkdown(s) {
  const lines = [`# ${mdText(s.name)}`, '', mdText(sectionSummary(s)), ''];
  for (const g of sectionGroups(s)) {
    if (g.name) lines.push(`## ${mdText(sentenceCase(g.name))}`, '');
    lines.push(...g.rows.map((t) => `- ${mdLink(headword(t), termUrl(t.slug))}${t.scope ? ` (${mdText(t.scope)})` : ''}: ${mdText(t.definition)}`), '');
  }
  lines.push(`From Definari (${sectionUrl(s.slug)}), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).`, '');
  return lines.join('\n');
}

// ── the sitemap ──────────────────────────────────────────────────────────────

// Each term's lastmod is the day it was last checked against its sources, or
// added when it has not been. A section carries none: its page also changes when
// a topic is renamed or a term moves, which no date in the store records. Slugs
// are [a-z0-9-], so no URL here needs escaping.
export function renderSitemap(rows, sections) {
  const url = (loc, extra) => `  <url>\n    <loc>${loc}</loc>\n${extra}  </url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    url(`${SITE}/`, '    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n'),
    url(`${SITE}/cards`, '    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n'),
    ...sectionsInUse(rows, sections).map((s) => url(sectionUrl(s.slug), '')),
    ...rows.map((t) => url(termUrl(t.slug), `    <lastmod>${t.verified ?? t.added}</lastmod>\n`)),
    '</urlset>',
    '',
  ].join('\n');
}
