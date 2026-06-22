# Definari

A plain-language, vendor-neutral glossary of **the language of frontier
technology** — starting with AI and agentic engineering, growing toward the
bleeding edge of computing and science. Built for humans learning the field and
for the agents reading along.

**Public resource.** Nothing here is specific to any one shop's internal tools —
just the terms of the art.

## Run

```sh
npm run build      # data/glossary.md  ->  terms.json  (the ingest pipeline)
npm run dev        # serves on localhost:5196
```

Or open `index.html` after a build.

## Shape

- `data/glossary.md` — the prose source of truth (hand-written).
- `scripts/build-terms.mjs` — tolerant parser; markdown → structured `terms.json`.
- `terms.json` — `{ term, definition, category, scope }[]`; what the page loads.
- `index.html` / `styles.css` / `app.js` — the page (live search + category filter).

To **add terms**: edit `data/glossary.md`, re-run `npm run build`.

## Status

- **v0.1.0** — AI & agentic-engineering core, ~70 terms. The "Frontier" section
  is stubbed for the planned expansion into broader bleeding-edge tech/science.
- Next: a designed interface, a richer schema (examples,
  cross-links), and a wider term set.
- **License + publishing:** to be decided when this goes public (likely code
  MIT + content CC BY 4.0). No remote yet.
