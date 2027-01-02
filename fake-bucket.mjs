// A made-up bucket that lives in memory, for the tests and for trying the coach page on your own computer.
// It follows the upload rules the way S3 does, and forgets everything when it stops.
import { createServer } from 'node:http';
import { createHomework } from './homework.mjs';
import { makeServer } from './server.mjs';

export const ENV = { PLAYER_CODES: 'TEST22, TEST33', VIDEO_CODES: 'TEST22', COACH_PASSWORD: 'made-up-password-1' };
export const listen = async (s, port = 0) => { await new Promise((ok, no) => s.once('error', no).listen(port, '127.0.0.1', ok)); return `http://localhost:${s.address().port}`; };

export async function fakeBucket(t) {
  const files = new Map(), data = new Map();
  const s = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), key = decodeURIComponent(u.pathname.replace(/^\/box\/?/, '')), body = [];
    for await (const c of req) body.push(c);
    const end = (code, text = '') => res.writeHead(code, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }).end(text);
    if (req.method === 'OPTIONS') return end(204);
    if (req.method === 'POST') {
      const form = await new Response(Buffer.concat(body), { headers: { 'content-type': req.headers['content-type'] } }).formData();
      const policy = JSON.parse(Buffer.from(form.get('policy'), 'base64')), file = form.get('file');
      if (new Date(policy.expiration) < new Date()) return end(403);
      for (const c of policy.conditions.filter(Array.isArray)) {
        if (c[0] === 'eq' && form.get(c[1].slice(1)) !== c[2]) return end(403);
        if (c[0] === 'content-length-range' && (file.size < c[1] || file.size > c[2])) return end(400);
      }
      files.set(form.get('key'), file.size);
      data.set(form.get('key'), { type: form.get('Content-Type'), bytes: Buffer.from(await file.arrayBuffer()) });
      return end(204);
    }
    // A signed link to one file, in pieces if the player asks for pieces
    if (req.method === 'GET' && key && u.searchParams.has('X-Amz-Signature')) {
      const d = files.has(key) && data.get(key);
      if (!d) return end(404);
      const size = d.bytes.length, [, a, b] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '') || [], from = +(a || 0), to = Math.min(b ? +b : size - 1, size - 1);
      return res.writeHead(a ? 206 : 200, { 'content-type': d.type, 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(a && { 'content-range': `bytes ${from}-${to}/${size}` }) }).end(d.bytes.subarray(from, to + 1));
    }
    if (!/^AWS4-HMAC-SHA256 Credential=key\//.test(req.headers.authorization)) return end(403);
    if (req.method === 'PUT') { files.set(key, 0); return end(200); }
    if (req.method === 'DELETE') { files.delete(key); data.delete(key); return end(204); }
    const all = [...files.keys()].filter(k => k.startsWith(u.searchParams.get('prefix'))).sort(), from = Number(u.searchParams.get('continuation-token') || 0);
    const more = from + 2 < all.length; // pages of two, so paging gets used
    end(200, `<R><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ''}${all.slice(from, from + 2).map(k => `<Key>${k}</Key>`).join('')}</R>`);
  });
  const url = await listen(s);
  t?.after(() => s.close());
  return { files, env: { S3_ENDPOINT: url, S3_BUCKET: 'box', S3_ACCESS_KEY_ID: 'key', S3_SECRET_ACCESS_KEY: 'secret', S3_PATH_STYLE: 'yes' } };
}
export async function site(t, env, options) {
  const homework = createHomework(env, options), s = makeServer(homework), base = await listen(s);
  t.after(() => s.close());
  const call = async (path, body, head = {}) => {
    const r = await fetch(base + path, body && { method: 'POST', headers: { 'content-type': 'application/json', ...head }, body: JSON.stringify(body) });
    return { status: r.status, head: r.headers, ...(await r.json().catch(() => ({}))) };
  };
  return { homework, base, call };
}

// A made-up clip, with the same parts as one from a phone and nothing to see in it
const text = s => [...s].map(c => c.charCodeAt(0)), n32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], zeros = n => Array(n).fill(0);
const box = (type, ...kids) => { const body = kids.flat(Infinity); return [...n32(body.length + 8), ...text(type), ...body]; };
export const track = (kind, codec) => box('trak', box('tkhd', zeros(84)), box('meta', text('a phone')), box('mdia', box('hdlr', zeros(8), text(kind), zeros(13)), box('minf', box('stbl', box('stsd', zeros(4), n32(1), box(codec, zeros(20)))))));
export const film = (...tracks) => new Blob([new Uint8Array([
  ...box('ftyp', text('qt  '), zeros(4)), ...box('wide'), ...box('mdat', text('picture and sound')),
  ...box('moov', box('mvhd', zeros(12), n32(600), n32(27000), zeros(80)), tracks, box('meta', text('+37.1-077.1/'))), ...box('uuid', zeros(20)),
])]);
