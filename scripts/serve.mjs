// The dev server: serves dist/ at the URLs Cloudflare serves it at, so a link
// to /cards or /term/<slug> works locally too. /x serves x.html, and /x.html
// or /x/ redirects to /x, as Cloudflare's default HTML handling does. It sends
// the headers in dist/_headers too, so a change the Content-Security-Policy
// would refuse in production is refused here first.
//   npm run dev          (builds, then serves on 127.0.0.1:5196)
//   DEFINARI_HOST=<ip> DEFINARI_PORT=<port> npm run dev
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, join, resolve as resolvePath, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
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

const isFile = async (p) => {
  try { return (await stat(p)).isFile(); } catch { return false; }
};

// What a request path maps to: { file }, { redirect }, or { status } for a
// refusal. A path that resolves outside root is refused before any file is
// looked at, whatever encoding it arrived in.
export async function route(root, rawPath) {
  let path;
  try { path = decodeURIComponent(rawPath); } catch { return { status: 400 }; }
  if (path.includes('\0') || !path.startsWith('/')) return { status: 400 };
  const full = resolvePath(root, `.${path}`);
  if (full !== root && !full.startsWith(root + sep)) return { status: 403 };

  if (path.endsWith('/index.html')) return { redirect: path.slice(0, -'index.html'.length) };
  if (path.endsWith('.html')) return { redirect: path.slice(0, -'.html'.length) };
  if (path.length > 1 && path.endsWith('/')) return { redirect: path.slice(0, -1) };

  if (path === '/') return { file: join(root, 'index.html') };
  if (await isFile(full)) return { file: full };
  if (await isFile(`${full}.html`)) return { file: `${full}.html` };
  return { status: 404 };
}

function serve(root, host, port) {
  const headersFile = join(root, '_headers');
  const rules = existsSync(headersFile) ? parseHeaders(readFileSync(headersFile, 'utf8')) : [];
  createServer(async (req, res) => {
    const { pathname, search } = new URL(req.url, 'http://localhost');
    const r = await route(root, pathname);
    if (r.redirect) {
      res.writeHead(307, { Location: `${encodeURI(r.redirect)}${search}` }).end();
    } else if (r.file) {
      for (const [name, value] of headersFor(rules, pathname)) res.setHeader(name, value);
      res.writeHead(200, { 'Content-Type': TYPES[extname(r.file)] ?? 'application/octet-stream' });
      res.end(await readFile(r.file));
    } else {
      res.writeHead(r.status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`${r.status}\n`);
    }
    console.log(`${res.statusCode} ${req.method} ${req.url}`);
  }).listen(port, host, () => console.log(`serving ${root} at http://${host}:${port}/`));
}

const entry = process.argv[1] && existsSync(process.argv[1]) ? realpathSync(process.argv[1]) : null;
if (entry && import.meta.url === pathToFileURL(entry).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  serve(realpathSync(root), process.env.DEFINARI_HOST || '127.0.0.1', Number(process.env.DEFINARI_PORT) || 5196);
}
