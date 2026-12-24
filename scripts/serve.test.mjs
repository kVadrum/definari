// The dev server's routing (scripts/serve.mjs): Cloudflare's URL shapes, and
// no path that reaches outside dist/. DEFINARI_HOST can bind it to a network
// address, so a traversal would expose the whole working tree, untracked files
// included, to that network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

import { TYPES, handler, headersFor, parseHeaders, parseRedirects, route } from './serve.mjs';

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

test('no file outside dist/ is served through a symlink, or found out about', async () => {
  const { top, root } = fixture();
  try {
    symlinkSync('../../secret.txt', join(root, 'term', 'leak.html'));
    symlinkSync('..', join(root, 'up'));
    symlinkSync('cards.html', join(root, 'deck.html'));
    // dist/'s own .html sibling: a path that resolves to dist/ itself
    // (/term%2F..) once fell back to it.
    writeFileSync(join(top, 'dist.html'), 'outside dist/');
    // Positive controls: a link that stays inside dist/ is served, and the
    // sibling exists and is a file that can be served.
    assert.deepEqual(await route(root, '/deck'), { file: join(root, 'deck.html') });
    assert.deepEqual(await route(top, '/dist'), { file: join(top, 'dist.html') });
    // An existing outside file answers exactly as a missing one does.
    for (const p of ['/term/leak', '/up/secret.txt', '/up/no-such-file', '/term%2F..', '/%2e']) {
      assert.deepEqual(await route(root, p), { status: 404 }, p);
    }
    // A link to an outside directory does not hide the page of the same name.
    symlinkSync('..', join(root, 'cards'));
    assert.deepEqual(await route(root, '/cards'), { file: join(root, 'cards.html') });
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});

test('no redirect sends the browser to another site', async () => {
  const { top, root } = fixture();
  try {
    // Positive control: the same shapes on a plain path do redirect, so the
    // refusals below are the guard, not a route that never redirects.
    assert.deepEqual(await route(root, '/evil.example/'), { redirect: '/evil.example' });
    for (const p of ['/%2Fevil.example/', '/%2Fevil.example.html', '/%2Fevil.example/index.html', '/%2F%2Fevil.example/']) {
      const r = await route(root, p);
      assert.ok(!r.redirect?.startsWith('//'), `${p} redirects to ${r.redirect}`);
      assert.deepEqual(r, { status: 400 }, p);
    }
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});

// A stand-in for http.ServerResponse: what the handler wrote, and nothing sent.
function response() {
  return {
    statusCode: 200, headersSent: false, destroyed: false,
    setHeader() {},
    writeHead(status, headers) { this.statusCode = status; this.headers = headers; this.headersSent = true; return this; },
    end() { return this; },
    destroy() { this.destroyed = true; },
  };
}

test('no request stops the server: a URL that does not parse is a 400, a failed read a 500', async (t) => {
  const { top, root } = fixture();
  const quiet = [console.log, console.error];
  console.log = console.error = () => {};
  try {
    const serve = handler(root, []);
    // Positive control: the handler answers a plain request.
    const ok = response();
    await serve({ method: 'GET', url: '/term/alpha' }, ok);
    assert.equal(ok.statusCode, 200);
    for (const url of ['//', '//a:b']) {
      const res = response();
      await serve({ method: 'GET', url }, res); // a throw here fails the test, as it would end the process
      assert.equal(res.statusCode, 400, url);
    }
    if (process.getuid?.() === 0) {
      t.diagnostic('running as root, which can read a file with no read permission; the 500 case is not exercised');
    } else {
      chmodSync(join(root, 'term', 'alpha.html'), 0o000);
      const res = response();
      await serve({ method: 'GET', url: '/term/alpha' }, res);
      assert.equal(res.statusCode, 500);
    }
  } finally {
    [console.log, console.error] = quiet;
    rmSync(top, { recursive: true, force: true });
  }
});

test('the dev server follows _redirects before it looks for a file', async () => {
  const { top, root } = fixture();
  const log = console.log;
  console.log = () => {};
  try {
    const serve = handler(root, [], parseRedirects('# a comment\n/term/old /term/alpha 301\n/cards /term/alpha\n'));
    const get = async (url) => { const res = response(); await serve({ method: 'GET', url }, res); return [res.statusCode, res.headers.Location]; };
    assert.deepEqual(await get('/term/old?a=1'), [301, '/term/alpha?a=1']);
    assert.deepEqual(await get('/cards'), [302, '/term/alpha'], 'a page that exists is still redirected, 302 when no status is given');
    assert.deepEqual(await get('/term/alpha'), [200, undefined]);
  } finally {
    console.log = log;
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

test('the dev server knows the type of every kind of file in site/', () => {
  const kinds = new Set(readdirSync(new URL('../site', import.meta.url), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile()).map((f) => extname(f.name)).filter(Boolean));
  assert.ok(kinds.has('.webp') && kinds.has('.woff2'), 'the walk missed the pictures or the fonts');
  assert.deepEqual([...kinds].filter((k) => !TYPES[k]), []);
});
