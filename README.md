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
- **Use the data:** [`/terms.json`](https://definari.com/terms.json) is an array of `{ term, definition, category, scope }`, where `scope` is a short qualifier or `null`.

The definitions are licensed CC BY 4.0, so you may reuse them with attribution (see [License](#license)).

## Run it locally

Needs Node (CI runs 24) and Python 3.
There are no dependencies to install.

```sh
npm run build      # site/ + data/glossary.md  ->  dist/ (the served site)
npm run dev        # builds, then serves dist/ on http://localhost:5196
npm test           # the parser and build checks, via node:test
```

Set `DEFINARI_HOST` to bind the dev server to an address other than localhost.

## Add or change a term

Edit `data/glossary.md`, and run `npm run build` to check it.
`terms.json` and `llms.txt` are generated at deploy and never committed, so a glossary edit is the whole change.
The build refuses a glossary that defines a term twice or carries a broken cross-reference, and CI runs it on every push.

## How it is built

- `data/glossary.md` is the source of truth, written by hand.
- `scripts/build-terms.mjs` parses it, and the tests catch entry-shaped lines it would otherwise skip without a word.
- `scripts/build.mjs` writes `dist/`, the entire served site: `site/` copied as is, plus `terms.json` and `llms.txt` rendered from the glossary, plus the version from `package.json`.
  It refuses to build when a term is defined twice.
- `site/` holds the hand-written files:
  - `index.html`, `styles.css` and `app.js` make up the page, which renders `terms.json` in the browser.
  - `fonts/` holds the Fraunces and IBM Plex Mono subsets, self-hosted.
  - `_headers` sets the response headers, including a strict Content-Security-Policy.
  - `favicon.svg` is the site icon, and two raster copies are rendered from it, so a change to the SVG means rendering both again.
    `favicon.ico` (16, 32 and 48 px) is for software that asks for that file by name.
    `apple-touch-icon.png` (180 px, square, because iOS rounds the corners itself) is the icon iOS shows on a home screen.
  - `robots.txt`, `sitemap.xml` and `og.png` (the social card) complete the set.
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

- Seven categories, covering the AI and agentic-engineering core.
  The "Frontier" section reaches past AI, into quantum computing, robotics and neurotechnology.
- New terms are added most weeks.
- Next: a richer schema (examples, cross-links and sources).

`package.json` carries the version and the site's footer carries the live term count, so this section repeats neither.

## License

This repository is dual-licensed:

- **Code** (HTML, CSS, JavaScript, build scripts, configuration): [MIT](./LICENSE).
- **Content** (the definitions in `data/glossary.md`, the `terms.json` and `llms.txt` generated from them, and the site's prose): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Fonts** (Fraunces and IBM Plex Mono in `site/fonts/`): the [SIL Open Font License 1.1](https://openfontlicense.org), with each licence beside the files.
- **Names and logos:** the "Definari" name and wordmark, the "define the frontier" tagline, and the favicon and social-card artwork are not licensed; all rights reserved.
  See [`LICENSE`](./LICENSE).

KeMeK Network © 2026.
