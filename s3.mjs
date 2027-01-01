// Talks to one private S3 bucket (Railway's or Amazon's) with nothing to install.
import { createHash, createHmac } from 'node:crypto';

const sha = x => createHash('sha256').update(x).digest('hex');
const mac = (key, x) => createHmac('sha256', key).update(x).digest();
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const unxml = s => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n]);

export function bucket({ endpoint, region = 'auto', name, id, secret, pathStyle = false, now = () => new Date() }) {
  const base = new URL(endpoint);
  if (!pathStyle) base.hostname = `${name}.${base.hostname}`;
  const root = pathStyle ? `/${name}` : '';
  const stamp = () => now().toISOString().replace(/[-:]|\.\d+/g, '');
  const scope = t => `${t.slice(0, 8)}/${region}/s3/aws4_request`;
  const seal = (t, text) => createHmac('sha256', mac(mac(mac(mac(`AWS4${secret}`, t.slice(0, 8)), region), 's3'), 'aws4_request')).update(text).digest('hex');
  const query = q => Object.entries(q).map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&');
  const path = key => `${root}/${key.split('/').map(enc).join('/')}`;
  const signature = (t, method, key, q, headers, hash) => {
    const names = Object.keys(headers).sort();
    const request = [method, path(key), query(q), ...names.map(n => `${n}:${headers[n]}`), '', names.join(';'), hash].join('\n');
    return seal(t, ['AWS4-HMAC-SHA256', t, scope(t), sha(request)].join('\n'));
  };

  async function call(method, key, q = {}) {
    const t = stamp(), hash = sha('');
    const headers = { host: base.host, 'x-amz-content-sha256': hash, 'x-amz-date': t };
    const sig = signature(t, method, key, q, headers, hash);
    const res = await fetch(`${base.origin}${path(key)}${Object.keys(q).length ? `?${query(q)}` : ''}`, {
      method, signal: AbortSignal.timeout(15000), body: method === 'PUT' ? '' : undefined,
      headers: { 'x-amz-content-sha256': hash, 'x-amz-date': t, authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope(t)},SignedHeaders=host;x-amz-content-sha256;x-amz-date,Signature=${sig}` },
    });
    if (!res.ok) throw Error(`storage answered ${res.status} to ${method}`); // never the key: it holds a player's code
    return res.text();
  }

  return {
    origin: base.origin,
    put: key => call('PUT', key),
    remove: key => call('DELETE', key),
    async list(prefix) {
      const keys = [];
      for (let token; ;) {
        const xml = await call('GET', '', { 'list-type': '2', prefix, ...(token && { 'continuation-token': token }) });
        keys.push(...[...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map(m => unxml(m[1])));
        token = /<IsTruncated>true/.test(xml) && unxml(xml.match(/<NextContinuationToken>([^<]*)</)?.[1] || '');
        if (!token) return keys;
      }
    },
    // A link that lets one person read one file for a short time
    link(key, seconds) {
      const t = stamp();
      const q = { 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${id}/${scope(t)}`, 'X-Amz-Date': t, 'X-Amz-Expires': String(seconds), 'X-Amz-SignedHeaders': 'host' };
      const sig = signature(t, 'GET', key, q, { host: base.host }, 'UNSIGNED-PAYLOAD');
      return `${base.origin}${path(key)}?${query(q)}&X-Amz-Signature=${sig}`;
    },
    // A form that lets one person upload one file, of one type, up to one size. The bucket itself enforces it.
    upload(key, type, maxBytes, seconds) {
      const t = stamp();
      const fields = { key, 'Content-Type': type, 'x-amz-algorithm': 'AWS4-HMAC-SHA256', 'x-amz-credential': `${id}/${scope(t)}`, 'x-amz-date': t };
      const conditions = [{ bucket: name }, ...Object.entries(fields).map(([k, v]) => ['eq', `$${k}`, v]), ['content-length-range', 1, maxBytes]];
      const policy = Buffer.from(JSON.stringify({ expiration: new Date(now().getTime() + seconds * 1000).toISOString(), conditions })).toString('base64');
      return { url: `${base.origin}${root}/`, fields: { ...fields, policy, 'x-amz-signature': seal(t, policy) } };
    },
  };
}
