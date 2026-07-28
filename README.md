# Definari

A plain-language, vendor-neutral glossary of **the language of frontier
technology** — starting with AI and agentic engineering, growing toward the
bleeding edge of computing and science. Built for humans learning the field and
for the agents reading along.

**Public resource.** Nothing here is specific to any one shop's internal tools —
just the terms of the art.

## Run

```sh
npm run build      # data/glossary.md  ->  terms.json + llms.txt
npm run dev        # serves on http://localhost:5196
```

Or open `index.html` after a build. Set `DEFINARI_HOST` to bind the dev server
somewhere other than localhost.

## Shape

- `data/glossary.md` — the prose source of truth (hand-written).
- `scripts/build-terms.mjs` — tolerant parser; markdown → structured `terms.json`.
- `terms.json` — `{ term, definition, category, scope }[]`; what the page loads.
- `llms.txt` — the whole glossary as flat text, for agents and LLMs.
- `index.html` / `styles.css` / `app.js` — the page (live search + category filter).

To **add terms**: edit `data/glossary.md`, re-run `npm run build`. Never edit
`terms.json` or `llms.txt` by hand — both are generated.

## Status

- **v0.1.0** — 74 terms across 7 categories, covering the AI and
  agentic-engineering core. The "Frontier" section is deliberately thin, stubbed
  for the planned expansion into broader bleeding-edge tech and science.
- Next: a designed interface, a richer schema (examples, cross-links, sources),
  and a wider term set.

## License

This repository is dual-licensed:

- **Code** (HTML, CSS, JavaScript, build scripts, configuration) — [MIT](./LICENSE).
- **Content** (the definitions in `data/glossary.md`, and `terms.json` /
  `llms.txt` generated from it) —
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Trademarks** — the "Definari" name and the "define the frontier" wordmark
  are not licensed. See [`LICENSE`](./LICENSE) for the trademark note.

KeMeK Network © 2026.
