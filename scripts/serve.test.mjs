// The dev server's routing (scripts/serve.mjs): Cloudflare's URL shapes, and
// no path that reaches outside dist/. It binds the tailnet when DEFINARI_HOST
// is set, so a traversal would expose the repo (STATE.md included) there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { headersFor, parseHeaders, route } from './serve.mjs';

function fixture() {
  const top = realpathSync(mkdtempSync(join(tmpdir(), 'definari-serve-')));
  const root = join(top, 'dist');
  mkdirSync(join(root, 'term'), { recursive: true });
  for (const f of ['index.html', 'cards.html', 'term/alpha.html', 'term/alpha.md']) writeFileSync(join(root, f), f);
  writeFileSync(join(top, 'secret.txt'), 'outside dist/');
  return { top, root };
}

test('pages are served at Cloudflare\'s URLs, and the other spellings redirect there', async () => {
  const { top, root } = fixture();
  try {
    assert.deepEqual(await route(root, '/'), { file: join(root, 'index.html') });
    assert.deepEqual(await route(root, '/cards'), { file: join(root, 'cards.html') });
    assert.deepEqual(await route(root, '/term/alpha'), { file: join(root, 'term', 'alpha.html') });
    assert.deepEqual(await route(root, '/term/alpha.md'), { file: join(root, 'term', 'alpha.md') });
    assert.deepEqual(await route(root, '/cards.html'), { redirect: '/cards' });
    assert.deepEqual(await route(root, '/term/alpha/'), { redirect: '/term/alpha' });
    assert.deepEqual(await route(root, '/index.html'), { redirect: '/' });
    assert.deepEqual(await route(root, '/term/beta'), { status: 404 });
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});

test('no path reaches outside dist/, however it is encoded', async () => {
  const { top, root } = fixture();
  try {
    // Positive control: the file exists, so a refusal below is the guard, not a miss.
    assert.deepEqual(await route(top, '/secret.txt'), { file: join(top, 'secret.txt') });
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/term/..%2F..%2Fsecret.txt', '/%2E%2E%2Fsecret.txt']) {
      assert.deepEqual(await route(root, p), { status: 403 }, p);
    }
    assert.deepEqual(await route(root, '/%E0%A4%A'), { status: 400 });
    assert.deepEqual(await route(root, '/a%00b'), { status: 400 });
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});

test('the dev server reads site/_headers as Cloudflare does for this site\'s two patterns', () => {
  const rules = parseHeaders(readFileSync(new URL('../site/_headers', import.meta.url), 'utf8'));
  const names = (path) => headersFor(rules, path).map(([n]) => n);
  assert.ok(names('/term/alpha').includes('Content-Security-Policy'), 'a page got no CSP');
  assert.match(Object.fromEntries(headersFor(rules, '/'))['Content-Security-Policy'] ?? '', /default-src 'self'/);
  assert.ok(names('/fonts/a.woff2').includes('Cache-Control'));
  assert.ok(!names('/term/alpha').includes('Cache-Control'), 'the fonts rule matched a page');
});
