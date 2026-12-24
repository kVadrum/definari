# Definari

**[definari.com](https://definari.com)** is a plain-language, vendor-neutral glossary of the language of frontier technology, starting with AI and agentic engineering.
It is written for people learning the field and for the agents reading along.

Definitions are short, correct and jargon-light, and they describe the field rather than any one company's product.
The glossary grows as the field moves.

## Use the glossary

- **Read it** at [definari.com](https://definari.com).
  Search filters as you type, the chips filter by category, and every entry has its own anchor so a definition can be linked directly.
  Press `/` to jump to the search box and `Esc` to clear it.
- **Feed it to an agent:** [`/llms.txt`](https://definari.com/llms.txt) is the whole glossary as one plain-text file, so a single fetch is enough.
- **Use the data:** [`/terms.json`](https://definari.com/terms.json) is an array with one object per entry.
  `term`, `definition`, `category` (the section's name) and `scope` (a short qualifier, or `null`) come first.
  The rest is each entry's full record, as described under [Add or change a term](#add-or-change-a-term), plus its `slug`.

The definitions are licensed CC BY 4.0, so you may reuse them with attribution (see [License](#license)).

## Run it locally

Needs Node (CI runs 24).
There are no dependencies to install.

```sh
npm run build      # site/ + data/  ->  dist/ (the served site)
npm run dev        # builds, then serves dist/ on http://localhost:5196
npm run fmt        # rewrites the term files into canonical form
npm test           # the store and build checks, via node:test
```

Set `DEFINARI_HOST` to bind the dev server to an address other than localhost.
The dev server (`scripts/serve.mjs`) serves pages at the URLs Cloudflare does, so `/cards`, `/term/<slug>` and `/section/<slug>` work locally, and `/cards.html` redirects to `/cards`.
It follows `_redirects`, and it sends the headers in `_headers`, so a change the Content-Security-Policy refuses fails locally first.

## Add or change a term

Each entry is one JSON file, `data/terms/<slug>.json`, and the file name is the slug.
The slug is the term's full name in lowercase ASCII, with hyphens: `retrieval-augmented generation` lives in `retrieval-augmented-generation.json`.
`scripts/terms.mjs` holds the one rule (`slugify`), which spells out the symbols that carry meaning: `A* search` becomes `a-star-search`.
A later sense of a word already defined adds its scope to the slug: `<slug>-<scope>.json`.

```json
{
  "term": "retrieval-augmented generation",
  "aliases": ["RAG"],
  "scope": null,
  "section": "retrieval-memory",
  "subsection": "retrieval-augmented-generation",
  "status": "established",
  "definition": "plain text, at most 40 words, whose first sentence stands alone.",
  "note": null,
  "origin": null,
  "sources": [
    { "url": "https://…", "title": "…", "publisher": "…", "year": 2020,
      "kind": "primary", "opened": "2026-12-10", "archived": null }
  ],
  "related": [],
  "distinct_from": [],
  "added": "2026-12-10",
  "verified": "2026-12-10"
}
```

- `section` and `subsection` come from `data/sections.json`.
  A section's page is served at its slug, `/section/<slug>`, so a slug never changes; the names can.
  A subsection is a heading on that page: one past 60 entries is split into parts of at least five, and five or more entries that share a subject and fit nowhere get one of their own.
  An entry that fits none keeps `null` and is listed last.
- `status` is `established`, `emerging`, `contested` or `historical`.
- A verified entry has at least two sources, one of them primary: the paper that introduced the term, a standard or specification, a university course or textbook that defines it, official documentation that defines it neutrally, or the coiner's own account of the term, when an independent source credits them with it.
  The other is independent of it.
- A paywalled journal article is cited by its DOI (`https://doi.org/…`), with the journal and the authors' surnames in `publisher` and its year in `year`.
- `related` and `distinct_from` hold the slugs of other entries.
  `distinct_from` is for two entries a reader could take for each other when neither is a kind, a special case or a part of the other, and each names the other.
  `related` is for an entry that makes this one clearer: its broader term, a part it is made of, the method that computes it, or its usual alternative.
  Sharing a section is not enough, and a pair is in one of the two lists, never both: one that fits both descriptions goes in `distinct_from`.
- Prose is plain text: no markup, no links, no line breaks.
  Agents read these entries, so a definition must not be able to carry an instruction or a link.
- Entries written before sources were stored are unverified: their `verified` is `null`, and `data/unverified.txt` lists them.
  Its membership is frozen: `data/unverified-snapshot.txt` is the list as it stood on 2026-12-06, and an entry may be listed only if that snapshot holds it or a snapshot entry was renamed to it.
- Links from before entries had slugs keep working: `data/legacy-anchors.json` maps each old `#anchor` to its entry, or to `section-` and a section's slug when the term was retired into that section.
  Old section links do too: a section's `formerly`, in `data/sections.json`, lists the `#section-…` ids it went by.
  The page builds a section's id from its name, so renaming a section changes it: `data/section-ids-served.txt` lists every section id the page has served, and the tests fail until the old one is in `formerly`.
  That list only grows: deleting a line would let a rename pass with no `formerly`, so a removed line is a review stop.
  The page shows only sections that hold entries, so the tests refuse an empty section's id in the list and a section with entries whose id is missing from it: a new section's id joins the list in the commit that gives it its first entry, and a section that empties is removed, its id going into the `formerly` of the section its entries joined.
- An address that has been published keeps working.
  `data/addresses-served.txt` lists every term and section address there has been, and `npm run fmt` adds new ones once the store has no problems.
  To rename or remove a page, map its old address to the page that replaces it in `data/redirects.json` (`"/term/old-name": "/term/new-name"`), and map a term's old slug in `data/legacy-anchors.json` too.
  The build refuses a page that is not listed, a listed address that has neither a page nor a redirect, and a redirect that leads to anything but a page, so after a second rename every old address points at the current one.
  The list only grows: a removed line is a review stop, unless the address never reached `main`.

Run `npm run fmt`, then `npm test`.
The build refuses a store with any problem: a duplicate term or alias, a broken link, a listed address that leads nowhere, a malformed or misnamed file, a slug the glossary page already uses as an id, or an entry that breaks the rules above.
`terms.json` and `llms.txt` are generated at deploy and never committed, so the term files are the whole change, and CI runs the checks on every push.

## How it is built

- `data/` is the source of truth: the term files, the sections, the unverified list, the legacy anchors and the redirects.
  Cloudflare reads `_redirects` and answers each old address with a 301, a permanent redirect; it applies at most 2,000, and each entry in `data/redirects.json` takes six.
- `scripts/terms.mjs` reads and checks them.
  Every file in `data/terms/` is either an entry or a reported problem, so the count of files equals the count of entries served.
- `scripts/build.mjs` writes `dist/`, the entire served site: `site/` copied as is, plus `terms.json`, `llms.txt`, `cards.json`, `sitemap.xml`, `legacy-anchors.json` and `_redirects` rendered from `data/`, plus the version from `package.json`.
  It also writes a page per term, `term/<slug>.html`, which Cloudflare serves at `/term/<slug>`, and its Markdown twin, `term/<slug>.md`; and the same pair per section that holds entries, `section/<slug>.html` and `.md`.
  `scripts/pages.mjs` renders all four, and the sitemap.
  It writes nothing when the store has a problem.
- `site/` holds the hand-written files:
  - `index.html`, `styles.css` and `app.js` make up the page, which renders `terms.json` in the browser.
    Each headword links to its term's page, and each section heading to its section's.
  - `term.css` styles the term and section pages, whose only script is `theme.js`.
  - `theme.js`, loaded in the head of every page, sets the theme before the page is drawn: dark unless the reader has chosen light with the switch at the top of the page.
  - `cards.html`, `cards.css`, `cards.js` and `deck.js` make up the flash cards at `/cards`, which read `cards.json`: the fields a card shows, without the sources `terms.json` carries.
    `deck.js` holds a round's bookkeeping with no page code in it, so `scripts/deck.test.mjs` tests it under Node.
  - `fonts/` holds the Fraunces and IBM Plex Mono subsets, self-hosted.
  - `_headers` sets the response headers, including a strict Content-Security-Policy.
  - `favicon.svg` is the site icon, and two raster copies are rendered from it, so a change to the SVG means rendering both again.
    `favicon.ico` (16, 32 and 48 px) is for software that asks for that file by name.
    `apple-touch-icon.png` (180 px, square, because iOS rounds the corners itself) is the icon iOS shows on a home screen.
  - `robots.txt` and `og.png` (the social card) complete the set.
- `scripts/og-card.html` is the source for `site/og.png`, the social card for both the site and the repository.
- `wrangler.jsonc` deploys `dist/` as a Cloudflare Workers static-assets site.

The page's own files make no request to any other origin, and there is no web-font service.
The one script from elsewhere is Cloudflare Web Analytics, which Cloudflare adds to the page when it serves it.
It sets no cookies, stores nothing in the browser, and reports page views to the site's own origin.
The policy in `_headers` admits that script and nothing else.

## Deploy

A push to `main` deploys through Cloudflare's Git integration, which runs `npm run build` and serves the `dist/` it writes.
To roll back, revert the change on `main`, or roll back to an earlier version from the Worker's Deployments page in the Cloudflare dashboard.

## Performance

Lighthouse 13.6 on definari.com, measured 2026-12-04 at v1.2.13:

| | Performance | Accessibility | Best Practices | SEO | Agentic Browsing |
|---|---|---|---|---|---|
| Mobile | 98 | 100 | 100 | 100 | 3/3 |
| Desktop | 100 | 100 | 100 | 100 | 3/3 |

Largest Contentful Paint is 1.5 s on mobile and 0.4 s on desktop, Total Blocking Time is 0 on both, and Cumulative Layout Shift is 0 and 0.01.
To measure it again, open [PageSpeed Insights](https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fdefinari.com%2F).

## Status

- Sections run from foundations to the frontier: machine learning, language models, agents and agentic engineering, evaluation, safety and security, infrastructure and governance, then quantum computing, robotics and neurotechnology.
- New terms are added most days, each from two sources found and opened when it was written.
- Every section has its own page at `definari.com/section/<slug>`, and every term at `definari.com/term/<slug>`, each with a Markdown copy at the same address plus `.md`.

`package.json` carries the version and the site's footer carries the live term count, so this section repeats neither.

## License

This repository is dual-licensed:

- **Code** (HTML, CSS, JavaScript, build scripts, configuration): [MIT](./LICENSE).
- **Content** (the entries in `data/terms/`, the `terms.json` and `llms.txt` generated from them, and the site's prose): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Fonts** (Fraunces and IBM Plex Mono in `site/fonts/`): the [SIL Open Font License 1.1](https://openfontlicense.org), with each licence beside the files.
- **Names and logos:** the "Definari" name and wordmark, the "define the frontier" tagline, and the favicon and social-card artwork are not licensed; all rights reserved.
  See [`LICENSE`](./LICENSE).

KeMeK Network © 2026.
