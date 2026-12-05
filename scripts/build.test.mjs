// Pins the deploy build against the real site: dist/ must be site/ byte for byte,
// plus the two generated files and the version, and nothing else. Cloudflare
// serves dist/ as-is, so anything this misses ships.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSite, GENERATED, VERSION_LINE } from './build.mjs';
import { parseGlossary, renderLlms, serializeTerms } from './build-terms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort();

test('dist/ is site/ verbatim, plus the generated files and the version', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'definari-dist-')), 'dist');
  try {
    const { errors } = buildSite(root, out);
    assert.deepEqual(errors, []);
    const site = files(join(root, 'site'));
    assert.deepEqual(files(out), [...site, ...GENERATED].sort(), 'dist/ holds a file site/ does not, or lacks one');
    for (const f of site) {
      if (f === 'app.js') continue;
      assert.ok(readFileSync(join(out, f)).equals(readFileSync(join(root, 'site', f))), `${f} changed on the way to dist/`);
    }
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const app = readFileSync(join(root, 'site', 'app.js'), 'utf8');
    assert.equal(readFileSync(join(out, 'app.js'), 'utf8'), app.replace(VERSION_LINE, `const VERSION = '${version}';`));
    const { terms, sections } = parseGlossary(readFileSync(join(root, 'data', 'glossary.md'), 'utf8'));
    assert.equal(readFileSync(join(out, 'terms.json'), 'utf8'), serializeTerms(terms));
    assert.equal(readFileSync(join(out, 'llms.txt'), 'utf8'), renderLlms(terms, sections));
  } finally {
    rmSync(dirname(out), { recursive: true, force: true });
  }
});

test('wrangler.jsonc serves the directory the build writes', () => {
  // Two files, one contract: pointing assets anywhere else serves a stale or empty site.
  const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  assert.equal(config.assets?.directory, './dist');
});
