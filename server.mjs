// Serves dist/. Phones ask for recordings in pieces, so byte ranges matter here.
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import paths, { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createHomework } from './homework.mjs';

const ROOT = fileURLToPath(new URL('dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const coachHead = storage => ({ 'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self'; connect-src 'self' ${storage}; media-src 'self' blob: https: ${storage}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' });

// The file behind an address: / is index.html and /style is style.html. Nothing outside dist/, on any system.
export function fileFor(url, root = ROOT, { extname, join } = paths) {
  let p;
  try { p = posix.normalize(decodeURIComponent(url)); } catch { return null; }
  p = join(root, p.endsWith('/') ? `${p}index.html` : extname(p) ? p : `${p}.html`);
  return p.startsWith(root) ? p : null;
}
const { extname } = paths, COACH = paths.join(ROOT, 'coach.html');
const packed = new Map(); // gzipped pages, by path
export const makeServer = homework => createServer((req, res) => {
  const end = (code, head = {}) => res.writeHead(code, head).end();
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) return homework.handle(req, res, url);
  if (!['GET', 'HEAD'].includes(req.method)) return end(405, { allow: 'GET, HEAD' });
  const path = fileFor(url);
  let info;
  if (!path || (!homework.coachOn && path === COACH)) return end(404);
  try {
    info = statSync(path);
    if (!info.isFile()) return end(404);
  } catch { return end(404); }

  const tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  const head = {
    'content-type': TYPES[extname(path)] || 'application/octet-stream', 'accept-ranges': 'bytes', etag: tag,
    'cache-control': /\.(html|webmanifest)$|[\\/]sw\.js$/.test(path) ? 'no-cache' : 'public, max-age=3600',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
    // No other site can put these pages in a frame, or point their links somewhere else
    'content-security-policy': "base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
    ...(path === COACH && coachHead(homework.storage)),
  };
  if (req.headers['if-none-match'] === tag) return end(304, head);

  // Words travel small. Recordings are already packed, and phones ask for those in pieces.
  if (/\.(html|js|svg)$/.test(path) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    const was = packed.get(path), zip = was?.tag === tag ? was.zip : gzipSync(readFileSync(path));
    packed.set(path, { tag, zip });
    res.writeHead(200, { ...head, 'content-encoding': 'gzip', vary: 'accept-encoding', 'content-length': zip.length });
    return res.end(req.method === 'HEAD' ? undefined : zip);
  }

  let from = 0, to = info.size - 1, code = 200;
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && (r[1] || r[2])) {
    from = r[1] ? +r[1] : Math.max(0, info.size - +r[2]);
    if (r[1] && r[2]) to = Math.min(to, +r[2]);
    if (from > to) return end(416, { 'content-range': `bytes */${info.size}` });
    code = 206;
    head['content-range'] = `bytes ${from}-${to}/${info.size}`;
  }
  res.writeHead(code, { ...head, 'content-length': to - from + 1 });
  if (req.method === 'HEAD') return res.end();
  createReadStream(path, { start: from, end: to }).on('error', () => res.destroy()).pipe(res);
});

// Deletes old records now and every 6 hours, whenever there's storage, even with the form or the coach page off
export function keepTidy(homework) {
  if (!homework.canSweep) return;
  const sweep = () => homework.sweep().catch(e => console.error('homework clean-up:', e.message));
  sweep();
  return setInterval(sweep, 6 * 36e5);
}

if (/server\.mjs$/.test(process.argv[1] || '')) {
  const port = process.env.PORT || 3000, homework = createHomework(process.env);
  makeServer(homework).listen(port, () => console.log(`Listening on ${port}`));
  console.log(homework.coachOn ? 'Coach page and example videos: on, at /coach' : `Coach page and example videos: off. Still needed: ${homework.coachMissing.join(', ')}`);
  console.log(homework.on ? 'Homework form: on' : 'Homework form: off');
  keepTidy(homework);
}
