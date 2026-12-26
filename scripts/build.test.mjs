// Pins the deploy build. The real-site tests hold dist/ to site/ byte for byte,
// plus the generated files and the version, and nothing else: Cloudflare serves
// dist/ as-is, so anything this misses ships. The spawned tests check each
// refusal as Cloudflare sees it: exit 1, with nothing written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSite, GENERATED, SECTION_DIR, TERM_DIR, VERSION_LINE } from './build.mjs';
import { pageContext, renderSectionMarkdown, renderSectionPage, renderSitemap, renderTermMarkdown, renderTermPage } from './pages.mjs';
import { canonical, liveAddresses, loadStore, renderCards, renderLegacyAnchors, renderLlms, renderRedirects, serializePublic, toPublic } from './terms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort();

// ── the real site ────────────────────────────────────────────────────────────

test('dist/ is site/ verbatim, plus the generated files, the term pages and the version', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'definari-dist-')), 'dist');
  try {
    const { errors } = buildSite(root, out);
    assert.deepEqual(errors, []);
    const site = files(join(root, 'site'));
    const pages = toPublic(loadStore(root)).flatMap((t) => [`${TERM_DIR}/${t.slug}.html`, `${TERM_DIR}/${t.slug}.md`]);
    // A section has a page when a term file names it, read here without the loader.
    const inUse = [...new Set(readdirSync(join(root, 'data', 'terms')).map((f) => JSON.parse(readFileSync(join(root, 'data', 'terms', f), 'utf8')).section))];
    const sectionPages = inUse.flatMap((s) => [`${SECTION_DIR}/${s}.html`, `${SECTION_DIR}/${s}.md`]);
    assert.deepEqual(files(out), [...site, ...GENERATED, ...pages, ...sectionPages].sort(), 'dist/ holds a file site/ does not, or lacks one'); 
    for (const f of site) {
      if (f === 'app.js') continue;
      assert.ok(readFileSync(join(out, f)).equals(readFileSync(join(root, 'site', f))), `${f} changed on the way to dist/`);
    }
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const app = readFileSync(join(root, 'site', 'app.js'), 'utf8');
    assert.equal(readFileSync(join(out, 'app.js'), 'utf8'), app.replace(VERSION_LINE, `const VERSION = '${version}';`));
    const store = loadStore(root);
    const rows = toPublic(store);
    assert.equal(readFileSync(join(out, 'terms.json'), 'utf8'), serializePublic(rows));
    assert.equal(readFileSync(join(out, 'llms.txt'), 'utf8'), renderLlms(rows, store.sections));
    // The flash cards' own file: every entry is a card, and the deck menu's
    // section counts add up to the whole deck.
    assert.equal(readFileSync(join(out, 'cards.json'), 'utf8'), renderCards(rows, store.sections));
    const deck = JSON.parse(readFileSync(join(out, 'cards.json'), 'utf8'));
    assert.equal(deck.cards.length, rows.length, 'cards.json lost or gained an entry');
    assert.equal(deck.sections.reduce((n, s) => n + s.count, 0), deck.cards.length);
    const listed = new Set(deck.sections.map((s) => s.slug));
    assert.deepEqual(deck.cards.filter((c) => !listed.has(c.section)), [], 'a card is in a section the menu does not list');
    assert.ok(deck.sections.every((s) => s.count > 0), 'the menu lists an empty section');
    assert.equal(readFileSync(join(out, '_redirects'), 'utf8'), renderRedirects(store.redirects));
    // The addresses the redirect check calls live are the pages the build wrote.
    assert.deepEqual(liveAddresses(store.entries), files(out).filter((f) => /^(term|section)\/.*\.html$/.test(f)).map((f) => `/${f.slice(0, -5)}`).sort());
    const anchors = JSON.parse(readFileSync(join(out, 'legacy-anchors.json'), 'utf8'));
    assert.equal(readFileSync(join(out, 'legacy-anchors.json'), 'utf8'), renderLegacyAnchors(store.legacyAnchors, store.sections));
    // Every old link the data keeps: each entry anchor, and each section's former ids.
    assert.deepEqual(Object.entries(anchors).filter(([id]) => !id.startsWith('section-')), Object.entries(store.legacyAnchors));
    for (const s of store.sections) for (const id of s.formerly ?? []) assert.equal(anchors[id], s.slug, `#${id} does not lead to ${s.slug}`);
    assert.equal(anchors['section-large-language-models'], 'language-models', 'the Release B renames are not in the old-link map');
    // Files in = entries out. A term file's existence is the intent marker, read
    // without the loader, so an entry the loader drops cannot hide here.
    const termFiles = readdirSync(join(root, 'data', 'terms'));
    assert.equal(JSON.parse(readFileSync(join(out, 'terms.json'), 'utf8')).length, termFiles.length,
      'terms.json lost or gained an entry on the way from data/terms/');
    // The same count for the pages, and each page is its row's rendering.
    assert.equal(readdirSync(join(out, TERM_DIR)).filter((f) => f.endsWith('.html')).length, termFiles.length,
      'a term file has no page, or a page has no term file');
    const ctx = pageContext(rows, store.sections);
    for (const t of rows) {
      assert.equal(readFileSync(join(out, TERM_DIR, `${t.slug}.html`), 'utf8'), renderTermPage(t, ctx), `term/${t.slug}.html`);
      assert.equal(readFileSync(join(out, TERM_DIR, `${t.slug}.md`), 'utf8'), renderTermMarkdown(t, ctx), `term/${t.slug}.md`);
    }
    assert.equal(readFileSync(join(out, 'sitemap.xml'), 'utf8'), renderSitemap(rows, store.sections));
    // Every entry is on its section's page once, and no id repeats there: a
    // subsection's id shares the page with the page's own.
    const linked = [];
    for (const s of ctx.used) {
      const html = readFileSync(join(out, SECTION_DIR, `${s.slug}.html`), 'utf8');
      assert.equal(html, renderSectionPage(s, ctx), `section/${s.slug}.html`);
      assert.equal(readFileSync(join(out, SECTION_DIR, `${s.slug}.md`), 'utf8'), renderSectionMarkdown(s), `section/${s.slug}.md`);
      linked.push(...[...html.matchAll(/class="headword" href="\/term\/([^"]+)"/g)].map((m) => `${m[1]}.json`));
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `section/${s.slug}.html repeats an id`);
      for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), `section/${s.slug}.html links to #${id}, which is not on it`);
    }
    assert.deepEqual(linked.sort(), [...termFiles].sort(), 'the section pages lost or repeated an entry');
  } finally {
    rmSync(dirname(out), { recursive: true, force: true });
  }
});

test('wrangler.jsonc serves the directory the build writes', () => {
  // Two files, one contract: pointing assets anywhere else serves a stale or empty site.
  const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  assert.equal(config.assets?.directory, './dist');
});

// ── refusals, spawned ────────────────────────────────────────────────────────

// The build is SPAWNED, not imported, because what Cloudflare relies on is the
// process outcome — exit 1, nothing written — and that lives in build.mjs's
// main(), which nothing imports. The script derives its root from its own
// location, so the fixture sits beside COPIES: a symlink resolves back to the
// real scripts/ (the entry guard is written against realpath) and would rebuild
// the real dist/ from the fixture.
const SECTIONS = [{ slug: 'letters', name: 'Letters', subsections: [] }];
const entry = (term, extra = {}) => ({
  term, aliases: [], scope: null, section: 'letters', subsection: null, status: null, definition: `the letter ${term}.`,
  note: null, origin: null, sources: [], related: [], distinct_from: [], added: '2026-06-22', verified: null, ...extra,
});
const CLEAN = { alpha: entry('alpha'), beta: entry('beta') };

// `prior` leaves a dist/ from an earlier build in place, holding one file the
// new build would not write.
function runBuild({ terms = CLEAN, raw = {}, appJs = "const VERSION = '__VERSION__';\n", index = '<main id="entries"></main>\n', extra = {}, prior = false, leftover = false, failSwap = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'definari-build-'));
  try {
    for (const d of ['data/terms', 'scripts', 'site']) mkdirSync(join(dir, d), { recursive: true });
    for (const f of ['build.mjs', 'terms.mjs', 'pages.mjs']) copyFileSync(join(root, 'scripts', f), join(dir, 'scripts', f));
    writeFileSync(join(dir, 'package.json'), '{"version": "9.8.7"}\n');
    writeFileSync(join(dir, 'site', 'app.js'), appJs);
    if (index !== null) writeFileSync(join(dir, 'site', 'index.html'), index);
    writeFileSync(join(dir, 'data', 'sections.json'), JSON.stringify(SECTIONS));
    writeFileSync(join(dir, 'data', 'legacy-anchors.json'), '{}\n');
    const slugs = Object.keys(terms);
    for (const [slug, e] of Object.entries(terms)) writeFileSync(join(dir, 'data', 'terms', `${slug}.json`), canonical(e));
    for (const [name, text] of Object.entries(raw)) writeFileSync(join(dir, 'data', 'terms', name), text);
    const unverified = slugs.filter((s) => terms[s].verified === null).sort();
    // The ceiling is this fixture's own count, so it refuses nothing here itself.
    const copied = join(dir, 'scripts', 'terms.mjs');
    writeFileSync(copied, readFileSync(copied, 'utf8').replace(/UNVERIFIED_CEILING = \d+;/, `UNVERIFIED_CEILING = ${unverified.length};`));
    writeFileSync(join(dir, 'data', 'unverified.txt'), unverified.map((s) => `${s}\n`).join(''));
    writeFileSync(join(dir, 'data', 'unverified-snapshot.txt'), unverified.map((s) => `${s}\n`).join(''));
    writeFileSync(join(dir, 'data', 'redirects.json'), '{}\n');
    writeFileSync(join(dir, 'data', 'addresses-served.txt'), liveAddresses(slugs.map((slug) => ({ slug, entry: terms[slug] }))).map((a) => `${a}\n`).join(''));
    for (const [f, text] of Object.entries(extra)) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), text);
    }
    // prior: the last good build in dist/. leftover: the same build stranded in
    // dist.old by a crash mid-swap, with no dist/.
    if (prior || leftover) {
      mkdirSync(join(dir, prior ? 'dist' : 'dist.old'));
      writeFileSync(join(dir, prior ? 'dist' : 'dist.old', 'prior.txt'), 'the last good build\n');
    }
    if (failSwap) {
      // The swap's last rename fails, as a cross-device or permission error
      // would: the copied build gets a node:fs whose renameSync throws for
      // dist.tmp and is the real one otherwise.
      writeFileSync(join(dir, 'scripts', 'fs-shim.mjs'), [
        "import * as fs from 'node:fs';",
        "export * from 'node:fs';",
        'export function renameSync(from, to) {',
        "  if (from.endsWith('dist.tmp')) throw Object.assign(new Error('simulated EXDEV'), { code: 'EXDEV' });",
        '  return fs.renameSync(from, to);',
        '}',
      ].join('\n'));
      const build = join(dir, 'scripts', 'build.mjs');
      const src = readFileSync(build, 'utf8');
      const shimmed = src.replace(" from 'node:fs';", " from './fs-shim.mjs';");
      assert.notEqual(shimmed, src, "build.mjs no longer imports from 'node:fs', so the failure cannot be injected");
      writeFileSync(build, shimmed);
    }
    // Timeout because `node --test` imposes none: a script that hangs would hang
    // CI rather than fail it, and a gate that can hang is worse than one that is
    // merely wrong — nobody reads a run that never ends.
    const run = spawnSync(process.execPath, [join(dir, 'scripts', 'build.mjs')], { encoding: 'utf8', timeout: 30_000 });
    // Read now: the finally below deletes the fixture tree.
    const read = (f) => (existsSync(join(dir, 'dist', f)) ? readFileSync(join(dir, 'dist', f), 'utf8') : null);
    const dist = Object.fromEntries(['app.js', ...GENERATED].map((f) => [f, read(f)]));
    const left = ['dist.tmp', 'dist.old'].filter((d) => existsSync(join(dir, d)));
    const distFiles = existsSync(join(dir, 'dist')) ? files(join(dir, 'dist')) : null;
    const untouched = prior ? JSON.stringify(distFiles) === '["prior.txt"]' && read('prior.txt') === 'the last good build\n' : distFiles === null;
    return { ...run, wrote: !untouched || left.length > 0, left, distFiles, dist };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const refused = (run, message) => {
  assert.equal(run.status, 1, `expected a clean refusal, got status=${run.status} stderr=${run.stderr}`);
  assert.match(run.stderr, message);
  assert.ok(!run.wrote, 'wrote dist/ anyway');
};

test('the build writes its artifacts from a clean store', () => {
  // Positive control for every refusal below: a fixture tree broken for ANY
  // unrelated reason — a copy that did not land, a path that does not resolve —
  // exits non-zero and writes nothing, which is exactly what they assert.
  const run = runBuild();
  assert.equal(run.status, 0, `clean build failed: ${run.stderr}`);
  assert.equal(JSON.parse(run.dist['terms.json']).length, 2);
  assert.match(run.dist['llms.txt'], /^- \*\*alpha\*\*: the letter alpha\.$/m);
  assert.equal(run.dist['legacy-anchors.json'], '{}\n');
  for (const slug of ['alpha', 'beta']) {
    assert.ok(run.distFiles.includes(`term/${slug}.html`) && run.distFiles.includes(`term/${slug}.md`), `no page for ${slug}`);
    assert.match(run.dist['sitemap.xml'], new RegExp(`<loc>https://definari\\.com/term/${slug}</loc>`));
  }
});

test('the build writes package.json\'s version into app.js', () => {
  const run = runBuild({ appJs: "const A = 1;\nconst VERSION = '__VERSION__';\nconst B = 2;\n" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.dist['app.js'], "const A = 1;\nconst VERSION = '9.8.7';\nconst B = 2;\n");
});

test('the build refuses one sense in two files', () => {
  // Invisible to any output comparison: a duplicate appears identically on both sides.
  refused(runBuild({ terms: { ...CLEAN, policy: entry('policy', { scope: 'RL' }), 'policy-rl': entry('policy', { scope: 'RL' }) } }),
    /duplicate term: policy \(RL\) is defined by both data\/terms\/policy-rl\.json and data\/terms\/policy\.json/);
});

test('the build refuses a listed entry the frozen list never held', () => {
  refused(runBuild({ extra: { 'data/unverified-snapshot.txt': 'alpha\n' } }),
    /unverified\.txt: beta is not in data\/unverified-snapshot\.txt/);
});

test('the build refuses a link to an entry that does not exist', () => {
  refused(runBuild({ terms: { ...CLEAN, gamma: entry('gamma', { related: ['delta'] }) } }),
    /broken link: data\/terms\/gamma\.json related -> "delta"/);
});

test('the build refuses a term file that does not parse, rather than skipping it', () => {
  // The silent-drop class the old Markdown parser had: a malformed entry must
  // stop the build, never vanish from the site while everything stays green.
  refused(runBuild({ raw: { 'gamma.json': '{"term": "gamma",' } }), /data\/terms\/gamma\.json: .*JSON/);
});

test('the build refuses a file in data/terms/ that is not an entry', () => {
  refused(runBuild({ raw: { 'gamma.md': '# gamma\n' } }), /data\/terms\/gamma\.md: not a \.json file/);
});

test('the build refuses an app.js without the version placeholder', () => {
  // A hard-coded version would build fine and show a stale release in the colophon.
  refused(runBuild({ appJs: "const VERSION = '1.2.3';\n" }), /site\/app\.js has no `const VERSION = '__VERSION__';` line/);
});

test('the build refuses a generated file left in site/', () => {
  refused(runBuild({ extra: { 'site/terms.json': '[]\n' } }), /site\/terms\.json exists, but the build generates it/);
});

test('the build refuses a term page left in site/', () => {
  // A hand-made term/ would be copied in and then written over page by page,
  // leaving any page for a slug the store no longer has.
  refused(runBuild({ extra: { 'site/term/alpha.html': '<p>stale</p>\n' } }), /site\/term exists, but the build generates it/);
  refused(runBuild({ extra: { 'site/section/letters.html': '<p>stale</p>\n' } }), /site\/section exists, but the build generates it/);
});

test('the build refuses a version that is not X.Y.Z', () => {
  // The colophon would show it as the release.
  refused(runBuild({ extra: { 'package.json': '{"version": "1.3"}\n' } }), /package\.json version is not X\.Y\.Z: 1\.3/);
});

test('the build refuses an alias that is another entry\'s term', () => {
  refused(runBuild({ terms: { ...CLEAN, gamma: entry('gamma', { aliases: ['alpha'] }) } }),
    /alias collision: "alpha" in data\/terms\/gamma\.json is the term of data\/terms\/alpha\.json/);
});

test('the build refuses a distinct_from link to an entry that does not exist', () => {
  refused(runBuild({ terms: { ...CLEAN, gamma: entry('gamma', { distinct_from: ['delta'] }) } }),
    /broken link: data\/terms\/gamma\.json distinct_from -> "delta"/);
});

test('the build refuses a term file named for another term', () => {
  refused(runBuild({ terms: { ...CLEAN, gamma: entry('delta') } }), /data\/terms\/gamma\.json: file name should be delta\.json/);
});

test('the build refuses a slug that is an id on the glossary page', () => {
  // Two elements would share the id, and #search would find the search box.
  refused(runBuild({ terms: { ...CLEAN, search: entry('search') }, extra: { 'site/index.html': '<input\n  id="search">\n' } }),
    /data\/terms\/search\.json: "search" is an id the glossary page already uses/);
  refused(runBuild({ terms: { ...CLEAN, 'section-letters': entry('section letters') } }),
    /data\/terms\/section-letters\.json: "section-letters" starts with "section-"/);
});

test('the build refuses a served address that has no page and no redirect', () => {
  const served = '/section/letters\n/term/alpha\n/term/beta\n/term/old\n';
  refused(runBuild({ extra: { 'data/addresses-served.txt': served } }), /\/term\/old has been served and now has no page/);
  // Positive control: the same store builds once the address redirects.
  const run = runBuild({ extra: { 'data/addresses-served.txt': served, 'data/redirects.json': '{"/term/old": "/term/alpha"}\n', 'data/legacy-anchors.json': '{"old": "alpha"}\n' } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.dist._redirects, /^\/term\/old \/term\/alpha 301\n/m);
});

test('the build refuses a store with no list of served addresses', () => {
  refused(runBuild({ extra: { 'data/addresses-served.txt': '' } }), /addresses-served\.txt: missing or empty/);
});

test('the build refuses a site with no glossary page', () => {
  // Without it the slug check would read no ids, and the deploy would have no page at /.
  refused(runBuild({ index: null }), /site\/index\.html is missing/);
});

test('a refused build leaves the earlier dist/ exactly as it was', () => {
  refused(runBuild({ prior: true, appJs: "const VERSION = '1.2.3';\n" }), /site\/app\.js has no `const VERSION/);
});

test('a swap that fails puts the earlier dist/ back', () => {
  const run = runBuild({ prior: true, failSwap: true });
  assert.notEqual(run.status, 0, 'a failed swap exited 0');
  assert.match(run.stderr, /simulated EXDEV/);
  assert.deepEqual(run.distFiles, ['prior.txt'], 'the earlier build is gone');
  assert.ok(!run.left.includes('dist.old'), 'the earlier build was left aside instead of put back');
});

test('a build stranded in dist.old by a crash survives the next failed swap', () => {
  const run = runBuild({ leftover: true, failSwap: true });
  assert.notEqual(run.status, 0, 'a failed swap exited 0');
  assert.deepEqual(run.distFiles, ['prior.txt'], 'the last good build was deleted');
});

test('a refused build still puts back a build stranded in dist.old', () => {
  const run = runBuild({ leftover: true, appJs: "const VERSION = '1.2.3';\n" });
  assert.equal(run.status, 1, run.stderr);
  assert.deepEqual(run.distFiles, ['prior.txt'], 'the last good build stayed stranded');
  assert.deepEqual(run.left, []);
});

test('a clean build replaces the earlier dist/ whole, and leaves nothing beside it', () => {
  // Positive control for the test above: with a prior dist/, its check reads
  // "unchanged", and this shows a build that runs does change it.
  const run = runBuild({ prior: true });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(!run.distFiles.includes('prior.txt'), 'the earlier build survived inside the new one');
  assert.deepEqual(run.left, [], 'a working directory was left beside dist/');
  assert.equal(JSON.parse(run.dist['terms.json']).length, 2);
});
