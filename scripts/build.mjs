// The site build: dist/ = site/ copied verbatim, plus terms.json, llms.txt,
// cards.json and sitemap.xml rendered from the term files in data/, plus a page
// and a Markdown twin per term under term/, plus data/legacy-anchors.json, plus
// package.json's version in app.js. Cloudflare runs it at deploy (Workers
// Builds → build command `npm run build`), so dist/ is never committed: a
// content commit is term files and nothing else.
//   npm run build
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

import { pageContext, renderSitemap, renderTermMarkdown, renderTermPage, TERM_DIR } from './pages.mjs';
import { loadStore, renderCards, renderLlms, serializePublic, toPublic } from './terms.mjs';

// Files the build writes. A copy of one in site/ would be silently overwritten,
// and a hand-edited terms.json is exactly what this pipeline exists to prevent.
export const GENERATED = ['terms.json', 'llms.txt', 'cards.json', 'sitemap.xml', 'legacy-anchors.json'];
// The term pages' folder is defined beside the URLs that point into it.
export { TERM_DIR };
export const VERSION_LINE = /^const VERSION = '__VERSION__';$/m;

// Returns { errors } without writing anything, or builds `out` and returns what
// it rendered. Every refusal happens before the first write, so a failed build
// leaves the previous dist/ untouched rather than half-replaced.
export function buildSite(root, out) {
  // The one exception, and it runs first so a refusal gets it too: a crash
  // between the swap's two renames below leaves the last good build in
  // dist.old with no dist/, and it goes back.
  const old = `${out}.old`;
  if (!existsSync(out) && existsSync(old)) renameSync(old, out);

  const site = join(root, 'site');
  const store = loadStore(root);
  const errors = [...store.problems];

  for (const f of [...GENERATED, TERM_DIR]) if (existsSync(join(site, f))) errors.push(`site/${f} exists, but the build generates it; delete it`);
  // The glossary page gives each entry's row its slug as an id, beside the
  // page's own ids and the section ids (`section-…`). A slug equal to one of
  // them makes two elements share an id, and the entry's #link then lands on
  // the page's element, with nothing anywhere reporting it.
  const index = join(site, 'index.html');
  const pageIds = new Set(existsSync(index) ? [...readFileSync(index, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]) : []);
  for (const { slug } of store.entries) {
    if (pageIds.has(slug) || slug.startsWith('section-')) errors.push(`data/terms/${slug}.json: "${slug}" is also an id on the glossary page (site/index.html, or a section's), so its #link would not reach the entry`);
  }
  const app = readFileSync(join(site, 'app.js'), 'utf8');
  // Without the placeholder line the colophon would show whatever version is
  // hard-coded there, which is the stale-mirror failure this build retired.
  if (!VERSION_LINE.test(app)) errors.push("site/app.js has no `const VERSION = '__VERSION__';` line");
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) errors.push(`package.json version is not X.Y.Z: ${version}`);
  if (errors.length) return { errors };

  const rows = toPublic(store);

  // Build beside the target and swap it in, so dist/ is either the old build or
  // the complete new one.
  const tmp = `${out}.tmp`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(dirname(tmp), { recursive: true });
  cpSync(site, tmp, { recursive: true });
  writeFileSync(join(tmp, 'app.js'), app.replace(VERSION_LINE, `const VERSION = '${version}';`));
  writeFileSync(join(tmp, 'terms.json'), serializePublic(rows));
  writeFileSync(join(tmp, 'llms.txt'), renderLlms(rows, store.sections));
  writeFileSync(join(tmp, 'cards.json'), renderCards(rows, store.sections));
  writeFileSync(join(tmp, 'sitemap.xml'), renderSitemap(rows));
  const ctx = pageContext(rows, store.sections);
  mkdirSync(join(tmp, TERM_DIR));
  for (const t of rows) {
    writeFileSync(join(tmp, TERM_DIR, `${t.slug}.html`), renderTermPage(t, ctx));
    writeFileSync(join(tmp, TERM_DIR, `${t.slug}.md`), renderTermMarkdown(t, ctx));
  }
  writeFileSync(join(tmp, 'legacy-anchors.json'), readFileSync(join(root, 'data', 'legacy-anchors.json')));
  // The old build is set aside, not deleted, until the new one is in place, so
  // a failed rename puts it back instead of leaving no dist/ at all.
  rmSync(old, { recursive: true, force: true });
  if (existsSync(out)) renameSync(out, old);
  try {
    renameSync(tmp, out);
  } catch (err) {
    if (existsSync(old)) renameSync(old, out);
    throw err;
  }
  rmSync(old, { recursive: true, force: true });
  return { errors, rows, sections: store.sections, version };
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, rows, sections, version } = buildSite(root, join(root, 'dist'));
  // exitCode rather than process.exit so the stderr lines flush: a piped stderr
  // (CI, Cloudflare's build log) is asynchronous on POSIX and exit() can truncate it.
  if (errors.length) {
    for (const e of errors) console.error(e);
    process.exitCode = 1;
    return;
  }
  const used = sections.filter((s) => rows.some((t) => t.section === s.slug));
  console.log(`built ${rows.length} terms across ${used.length} sections:`);
  for (const s of used) console.log(`  ${String(rows.filter((t) => t.section === s.slug).length).padStart(4)}  ${s.name}`);
  console.log(`wrote dist/ (${['site/', ...GENERATED].join(' + ')} + ${rows.length} term pages), version ${version}`);
}

// Only build when run as a script; importing this module (the tests do) must
// stay side-effect free. argv[1] is compared after realpath because
// import.meta.url is already symlink-resolved: otherwise a run through a symlink
// matches nothing, writes nothing and exits 0, which reads like a good build.
const entry = process.argv[1] && existsSync(process.argv[1]) ? realpathSync(process.argv[1]) : null;
if (entry && import.meta.url === pathToFileURL(entry).href) main();
