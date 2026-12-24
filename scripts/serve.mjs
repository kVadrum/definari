// The dev server: serves dist/ at the URLs Cloudflare serves it at, so a link
// to /cards or /term/<slug> works locally too. /x serves x.html, and /x.html
// or /x/ redirects to /x, as Cloudflare's default HTML handling does. It sends
// the headers in dist/_headers too, so a change the Content-Security-Policy
// would refuse in production is refused here first, and follows
// dist/_redirects, so an old address can be tried here.
//   npm run dev          (builds, then serves on 127.0.0.1:5196)
//   DEFINARI_HOST=<ip> DEFINARI_PORT=<port> npm run dev
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, join, resolve as resolvePath, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// Cloudflare's _headers format, as far as this site uses it: a URL pattern at
// the start of a line, exact or ending in *, then its headers indented below.
export function parseHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: [] });
    else if (rules.length) {
      const at = line.indexOf(':');
      if (at > 0) rules.at(-1).headers.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
    }
  }
  return rules;
}
export const headersFor = (rules, path) => rules
  .filter(({ pattern }) => (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern))
  .flatMap((r) => r.headers);

// _redirects, as far as the build writes it: exact paths, each with its status.
export const parseRedirects = (text) => new Map(text.split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.trim().split(/\s+/))
  .map(([from, to, status]) => [from, { to, status: Number(status) || 302 }]));

// The lexical check in route() cannot see a symlink, and stat and readFile
// follow one, so a link under root to a file outside it would be served. A
// candidate is served only if it is a file whose real path is inside root too.
// Anything else answers as a missing file does: a 403 here would tell a client
// which files exist outside root.
async function servable(root, p) {
  try {
    const real = await realpath(p);
    if (real !== root && !real.startsWith(root + sep)) return false;
    return (await stat(real)).isFile();
  } catch { return false; }
}

// What a request path maps to: { file }, { redirect }, or { status } for a
// refusal. A path that resolves outside root is refused before any file is
// looked at, whatever encoding it arrived in. Each candidate file is then
// checked by its real path (servable), which also covers the one candidate the
// lexical check never sees: for a path that resolves to root itself
// ("/term%2F.."), root's own .html sibling. root must itself be a real path
// (serve() resolves it).
export async function route(root, rawPath) {
  let path;
  try { path = decodeURIComponent(rawPath); } catch { return { status: 400 }; }
  if (path.includes('\0') || !path.startsWith('/')) return { status: 400 };
  // A decoded path starting "//" (sent as /%2F...) would make the redirects
  // below protocol-relative: Location: //evil.example is another site. A raw
  // "//" never gets here: the handler's URL parser reads it as a host, or
  // refuses it.
  if (path.startsWith('//')) return { status: 400 };
  const full = resolvePath(root, `.${path}`);
  if (full !== root && !full.startsWith(root + sep)) return { status: 403 };

  if (path.endsWith('/index.html')) return { redirect: path.slice(0, -'index.html'.length) };
  if (path.endsWith('.html')) return { redirect: path.slice(0, -'.html'.length) };
  if (path.length > 1 && path.endsWith('/')) return { redirect: path.slice(0, -1) };

  for (const file of path === '/' ? [join(root, 'index.html')] : [full, `${full}.html`]) {
    if (await servable(root, file)) return { file };
  }
  return { status: 404 };
}

// The request handler. An exception in an async listener is an unhandled
// rejection, which ends the Node process: one request ("GET //", which no URL
// parser accepts, or a file a rebuild swaps away mid-read) would stop the server
// for everyone. So nothing escapes it: a URL that does not parse is a 400, and
// anything else that fails is a 500. The file is read before any header is
// written, so a failed read can still answer.
export function handler(root, rules, redirects = new Map()) {
  return async (req, res) => {
    try {
      let url = null;
      try { url = new URL(req.url, 'http://localhost'); } catch { /* answered as 400 below */ }
      // Before any file, and on the path as sent, as Cloudflare does it: an
      // escaped spelling (/term/%6Fld) of a retired address is a 404 there too.
      const moved = url && redirects.get(url.pathname);
      const r = moved ? null : url ? await route(root, url.pathname) : { status: 400 };
      if (moved) {
        res.writeHead(moved.status, { Location: `${moved.to}${url.search}` }).end();
      } else if (r.redirect) {
        res.writeHead(307, { Location: `${encodeURI(r.redirect)}${url.search}` }).end();
      } else if (r.file) {
        const body = await readFile(r.file);
        for (const [name, value] of headersFor(rules, url.pathname)) res.setHeader(name, value);
        res.writeHead(200, { 'Content-Type': TYPES[extname(r.file)] ?? 'application/octet-stream' });
        res.end(body);
      } else {
        res.writeHead(r.status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`${r.status}\n`);
      }
    } catch (err) {
      console.error(err);
      if (res.headersSent) res.destroy();
      else res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('500\n');
    }
    console.log(`${res.statusCode} ${req.method} ${req.url}`);
  };
}

function serve(root, host, port) {
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : '');
  createServer(handler(root, parseHeaders(read('_headers')), parseRedirects(read('_redirects')))).listen(port, host, () => console.log(`serving ${root} at http://${host}:${port}/`));
}

const entry = process.argv[1] && existsSync(process.argv[1]) ? realpathSync(process.argv[1]) : null;
if (entry && import.meta.url === pathToFileURL(entry).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  serve(realpathSync(root), process.env.DEFINARI_HOST || '127.0.0.1', Number(process.env.DEFINARI_PORT) || 5196);
}
