// Shared by the tests: a made-up bucket, and the site running against it
import { createServer } from 'node:http';
import { createHomework } from './homework.mjs';
import { makeServer } from './server.mjs';

export const ENV = { PLAYER_CODES: 'TEST22, TEST33', VIDEO_CODES: 'TEST22', COACH_PASSWORD: 'made-up-password-1' };
export const listen = async s => { await new Promise(r => s.listen(0, r)); return `http://localhost:${s.address().port}`; };

// A stand-in bucket that keeps files in memory and enforces upload rules the way S3 does
export async function fakeBucket(t) {
  const files = new Map();
  const s = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), key = decodeURIComponent(u.pathname.replace(/^\/box\/?/, '')), body = [];
    for await (const c of req) body.push(c);
    const end = (code, text = '') => res.writeHead(code).end(text);
    if (req.method === 'POST') {
      const form = await new Response(Buffer.concat(body), { headers: { 'content-type': req.headers['content-type'] } }).formData();
      const policy = JSON.parse(Buffer.from(form.get('policy'), 'base64')), file = form.get('file');
      if (new Date(policy.expiration) < new Date()) return end(403);
      for (const c of policy.conditions.filter(Array.isArray)) {
        if (c[0] === 'eq' && form.get(c[1].slice(1)) !== c[2]) return end(403);
        if (c[0] === 'content-length-range' && (file.size < c[1] || file.size > c[2])) return end(400);
      }
      files.set(form.get('key'), file.size);
      return end(204);
    }
    if (!/^AWS4-HMAC-SHA256 Credential=key\//.test(req.headers.authorization)) return end(403);
    if (req.method === 'PUT') { files.set(key, 0); return end(200); }
    if (req.method === 'DELETE') { files.delete(key); return end(204); }
    const all = [...files.keys()].filter(k => k.startsWith(u.searchParams.get('prefix'))).sort(), from = Number(u.searchParams.get('continuation-token') || 0);
    const more = from + 2 < all.length; // pages of two, so paging gets used
    end(200, `<R><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ''}${all.slice(from, from + 2).map(k => `<Key>${k}</Key>`).join('')}</R>`);
  });
  const url = await listen(s);
  t.after(() => s.close());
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
