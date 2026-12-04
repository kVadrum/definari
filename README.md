# Definari

A plain-language, vendor-neutral glossary of **the language of frontier
technology** — starting with AI and agentic engineering, growing toward the
bleeding edge of computing and science. Built for humans learning the field and
for the agents reading along.

**Public resource.** Nothing here is specific to any one shop's internal tools —
just the terms of the art.

## Run

```sh
npm run build      # data/glossary.md  ->  public/terms.json + public/llms.txt
npm run dev        # serves public/ on http://localhost:5196
```

Set `DEFINARI_HOST` to bind the dev server somewhere other than localhost.

## Shape

- `data/glossary.md` — the prose source of truth (hand-written).
- `scripts/build-terms.mjs` — tolerant parser; markdown → structured `terms.json`.
- `public/` — everything the site serves, and nothing else:
  - `terms.json` — `{ term, definition, category, scope }[]`; what the page loads.
  - `llms.txt` — the whole glossary as flat text, for agents and LLMs.
  - `index.html` / `styles.css` / `app.js` — the page (live search + category filter).
- `scripts/og-card.html` — source for `public/og.png`, the social preview card.
- `wrangler.jsonc` — deploys `public/` as a Cloudflare Workers static-assets site.

To **add terms**: edit `data/glossary.md`, re-run `npm run build`. Never edit
`terms.json` or `llms.txt` by hand — both are generated.

The page is set in Fraunces and IBM Plex Mono, loaded from Google Fonts — the
only external request it makes. Everything else is served from this repo, and
the type falls back to a local serif stack if the request never lands.

Press `/` to jump to the search box, `Esc` to clear it. Every entry has its own
anchor, so a definition can be linked directly.

## Status

- 74 terms across 7 categories, covering the AI and agentic-engineering core.
  The "Frontier" section is deliberately thin, stubbed for the planned expansion
  into broader bleeding-edge tech and science. (`package.json` carries the
  version — this section deliberately doesn't restate it.)
- Next: a richer schema (examples, cross-links, sources) and a wider term set.

## License

This repository is dual-licensed:

- **Code** (HTML, CSS, JavaScript, build scripts, configuration) — [MIT](./LICENSE).
- **Content** (the definitions in `data/glossary.md`, and `terms.json` /
  `llms.txt` generated from it) —
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Trademarks** — the "Definari" name and the "define the frontier" wordmark
  are not licensed. See [`LICENSE`](./LICENSE) for the trademark note.

KeMeK Network © 2026.
