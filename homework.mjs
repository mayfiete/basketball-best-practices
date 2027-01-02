// The coach page and the homework form. The coach page, with its example videos, needs storage and a password.
// The homework form also needs player codes, and stays off without them.
// Players are only ever a code. No names, no free text, and nothing about a player goes in the logs.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { bucket } from './s3.mjs';
import { examples } from './examples.mjs';
import { practice } from './practice.mjs';
import { assignments, LEVELS } from './assign.mjs';

const plan = JSON.parse(readFileSync(new URL('content/homework.json', import.meta.url), 'utf8'));
const DID = plan.did.map(d => d.id);
const TYPES = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp' };
const MB = 1024 * 1024, DAY = 864e5;
// 200 MB holds 30 seconds of 4K from a current phone. The page checks the length, and the bucket enforces the size.
const LIMITS = { entries: 10, videos: 4, bytes: 200 * MB, entryDays: 150, tries: 10, allTries: 100, tryWindow: 15 * 60e3, session: 12 * 36e5 };

const clean = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const codes = s => new Set(String(s || '').split(/[\s,;]+/).map(clean).filter(Boolean));
const ID = /^w(\d{1,2})\/([A-Z0-9]{6,12})\/(\d{8}T\d{6}Z)-[0-9a-f]{8}$/;
const when = t => Date.parse(t.replace(/^(....)(..)(..)T(..)(..)(..)Z$/, '$1-$2-$3T$4:$5:$6Z'));

export function createHomework(env, { now = () => Date.now(), store } = {}) {
  const first = (...names) => names.map(n => env[n]).find(Boolean);
  const s3 = {
    endpoint: first('S3_ENDPOINT', 'AWS_ENDPOINT_URL_S3', 'AWS_ENDPOINT_URL'), name: first('S3_BUCKET', 'AWS_S3_BUCKET_NAME'),
    id: first('S3_ACCESS_KEY_ID', 'AWS_ACCESS_KEY_ID'), secret: first('S3_SECRET_ACCESS_KEY', 'AWS_SECRET_ACCESS_KEY'),
    region: first('S3_REGION', 'AWS_DEFAULT_REGION', 'AWS_REGION') || 'auto', pathStyle: env.S3_PATH_STYLE === 'yes',
  };
  const players = codes(env.PLAYER_CODES), filming = new Set([...codes(env.VIDEO_CODES)].filter(c => players.has(c)));
  const password = (env.COACH_PASSWORD || '').trim(), videoDays = Math.min(90, Math.max(1, Number(env.VIDEO_DAYS) || 30));
  const storageMissing = store ? [] : [!s3.endpoint && 'S3_ENDPOINT', !s3.name && 'S3_BUCKET', !s3.id && 'S3_ACCESS_KEY_ID', !s3.secret && 'S3_SECRET_ACCESS_KEY'].filter(Boolean);
  const coachMissing = [password.length < 14 && 'COACH_PASSWORD with 14 characters or more', ...storageMissing].filter(Boolean);
  const missing = [...coachMissing, !players.size && 'PLAYER_CODES', [...players].some(c => c.length < 6 || c.length > 12) && 'PLAYER_CODES with 6 to 12 characters in every code'].filter(Boolean);
  const coachOn = !coachMissing.length, on = !missing.length;
  const canSweep = !storageMissing.length; // old records still go after the codes or the password are taken away
  if (canSweep && !store) store = bucket(s3);

  /* ---------- small helpers ---------- */
  const say = (res, status, body, head = {}) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...head }).end(JSON.stringify(body));
  const stop = (status, message) => Object.assign(Error(message), { status });
  async function body(req) {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw stop(415, 'Send JSON');
    const from = req.headers.origin; // some pages send the word null, which is no site of ours
    if (from && (!URL.canParse(from) || new URL(from).host !== req.headers.host)) throw stop(403, 'Wrong site');
    let text = '';
    for await (const part of req) if ((text += part).length > 4000) throw stop(413, 'Too much');
    try { const b = JSON.parse(text); if (b && typeof b === 'object') return b; } catch { /* below */ }
    throw stop(400, 'That didn\'t come through. Try again.');
  }
  // Wrong codes and passwords, counted per visitor in memory and never written down. A visitor might fake the address
  // they're counted by, so all visitors together have a limit too. Codes and the password have one each, so someone
  // guessing codes can't lock Coach out.
  const wrong = new Map(), total = { code: { n: 0, until: 0 }, password: { n: 0, until: 0 } };
  const visitor = req => createHash('sha256').update(String(req.headers['x-real-ip'] || req.socket.remoteAddress)).digest('base64');
  function guard(req, kind = 'code') {
    const w = wrong.get(visitor(req)), all = total[kind];
    if ((w && w.until > now() && w.n >= LIMITS.tries) || (all.until > now() && all.n >= LIMITS.allTries)) throw stop(429, 'Too many tries. Wait 15 minutes, then try again.');
  }
  function miss(req, kind = 'code') {
    if (total[kind].until <= now()) total[kind] = { n: 0, until: now() + LIMITS.tryWindow };
    total[kind].n++;
    for (const [k, w] of wrong) if (w.until <= now()) wrong.delete(k);
    const k = visitor(req), w = wrong.get(k) || { n: 0, until: now() + LIMITS.tryWindow };
    w.n++; wrong.set(k, w);
  }

  /* ---------- the coach's sign-in ---------- */
  const key = createHash('sha256').update(`coach-session:${password}`).digest(); // a new password signs everyone out
  const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
  const seal = until => createHmac('sha256', key).update(String(until)).digest('hex');
  const cookie = (value, age) => ({ 'set-cookie': `coach=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` });
  function coach(req) {
    const [until, sig] = (/(?:^|;\s*)coach=([^;]*)/.exec(req.headers.cookie || '')?.[1] || '').split('.');
    if (!(Number(until) > now()) || !same(sig || '', seal(until))) throw stop(401, 'Sign in first');
  }

  /* ---------- records: the file name is the record, so there is no database ---------- */
  const read = k => {
    const m = /^homework\/(.+-[0-9a-f]{8})-([a-z.]+)$/.exec(k), id = m && ID.exec(m[1]);
    return id && { id: m[1], week: +id[1], code: id[2], at: when(id[3]), did: m[2].split('.') };
  };
  const readVideo = k => {
    const m = /^videos\/(.+)\.(mp4|mov|webm|3gp)$/.exec(k), id = m && ID.exec(m[1]);
    return id && { id: m[1], at: when(id[3]), key: k };
  };
  async function sweep() {
    const old = (at, days) => now() - at > days * DAY;
    for (const k of await store.list('videos/')) { const v = readVideo(k); if (v && old(v.at, videoDays)) await store.remove(k); }
    for (const k of await store.list('homework/')) { const e = read(k); if (e && old(e.at, LIMITS.entryDays)) await store.remove(k); }
    await show.sweep(); // before the practice records it reads are gone
    await done.sweep();
    await given.sweep(LIMITS.entryDays);
  }

  const show = examples({ store, now, say, stop, body, coach, watched: async () => (await done.list()).filter(r => r.kind === 'v') });
  // Everything about one player, except practice, which the caller deletes last. Videos go before entries, so a try that
  // fails partway leaves the entry on the coach page.
  async function forget(code) {
    await show.forget(code);
    await given.forget(code);
    for (const kind of ['videos/', 'homework/']) for (const k of await store.list(kind)) if (k.split('/')[2] === code) await store.remove(k);
  }
  const done = practice({ start: (...a) => show.start(...a), forget, players, clean, guard, miss, now, say, stop, body, coach, store: () => store });
  const given = assignments({ players, done, dayOk: done.dayOk, who: done.who, now, say, stop, body, coach, clean, store: () => store });
  const OPEN = ['POST /api/coach/sign-in', 'POST /api/coach/sign-out', 'GET /api/coach', ...Object.keys(show.routes)]; // work without the homework form
  const routes = {
    ...show.routes, ...done.routes, ...given.routes,
    'GET /api/practice': (req, res) => say(res, 200, { on }),
    'GET /api/homework': (req, res) => say(res, 200, { on, video: on && filming.size > 0, maxBytes: LIMITS.bytes, seconds: plan.videoSeconds, videoDays }),

    async 'POST /api/homework'(req, res) {
      const b = await body(req);
      guard(req);
      const code = clean(b.code);
      if (!players.has(code)) { miss(req); throw stop(400, 'That code isn\'t on the list. Check it with Coach.'); }
      const week = Number(b.week), did = DID.filter(d => Array.isArray(b.did) && b.did.includes(d));
      if (!Number.isInteger(week) || week < 1 || week > plan.weeks) throw stop(400, 'Pick a week.');
      if (!did.length) throw stop(400, 'Tick what you did.');
      if (b.sure !== true) throw stop(400, 'Tick the box that says you did it.');
      const mine = `w${week}/${code}/`;
      if ((await store.list(`homework/${mine}`)).length >= LIMITS.entries) throw stop(409, 'You\'ve already sent plenty for this week. Nice work!');
      let upload, note;
      const id = `${mine}${new Date(now()).toISOString().replace(/[-:]|\.\d+/g, '')}-${randomBytes(4).toString('hex')}`;
      if (b.video) {
        const type = String(b.video.type || '').split(';')[0].toLowerCase(), size = Number(b.video.size);
        if (!filming.has(code)) note = 'Your video wasn\'t sent, because Coach needs a parent\'s permission first.';
        else if (!Object.hasOwn(TYPES, type)) throw stop(400, 'That file isn\'t a video I can take. Use one from your camera.');
        else if (!(size > 0 && size <= LIMITS.bytes)) throw stop(400, `That video is too big. Trim it to ${plan.videoSeconds} seconds and try again.`);
        else if ((await store.list(`videos/${mine}`)).length >= LIMITS.videos) note = 'Your video wasn\'t sent, because you already have 4 in this week.';
        else upload = store.upload(`videos/${id}.${TYPES[type]}`, type, size, 20 * 60);
      }
      await store.put(`homework/${id}-${did.join('.')}`);
      say(res, 201, { ok: true, upload, note });
    },

    async 'POST /api/coach/sign-in'(req, res) {
      const b = await body(req);
      guard(req, 'password');
      if (typeof b.password !== 'string' || !same(b.password.trim(), password)) { miss(req, 'password'); throw stop(401, 'That password isn\'t right.'); }
      const until = now() + LIMITS.session;
      say(res, 200, { ok: true }, cookie(`${until}.${seal(until)}`, LIMITS.session / 1000));
    },
    'POST /api/coach/sign-out': (req, res) => say(res, 200, { ok: true }, cookie('', 0)),

    async 'GET /api/coach'(req, res) {
      coach(req);
      const shown = { on, clips: await show.clips(), locked: await show.locks(), maxClip: show.max };
      if (!on) return say(res, 200, shown);
      const day = new URL(req.url, 'http://x').searchParams.get('day');
      const [entries, videos, practiced, assigned] = await Promise.all([store.list('homework/'), store.list('videos/'), done.list(), given.table(day)]);
      const has = new Set(videos.map(readVideo).filter(v => v && now() - v.at < videoDays * DAY).map(v => v.id));
      say(res, 200, {
        ...shown, players: [...players].map(code => ({ code, video: filming.has(code) })), weeks: plan.weeks, did: plan.did, goal: plan.goal, videoDays, practiced, assigned, levels: LEVELS,
        entries: entries.map(read).filter(Boolean).map(e => ({ ...e, video: has.has(e.id) })).sort((a, b) => b.at - a.at),
      });
    },
    async 'POST /api/coach/video'(req, res) {
      coach(req);
      const { id } = await body(req);
      if (!ID.test(id)) throw stop(400, 'No such entry');
      const k = (await store.list(`videos/${id}.`))[0];
      if (!k) throw stop(404, 'That video is gone.');
      say(res, 200, { url: store.link(k, 10 * 60) });
    },
    async 'POST /api/coach/delete'(req, res) {
      coach(req);
      const { id, what } = await body(req);
      if (!ID.test(id) || !['video', 'entry'].includes(what)) throw stop(400, 'No such entry');
      for (const k of await store.list(`videos/${id}.`)) await store.remove(k);
      if (what === 'entry') for (const k of await store.list(`homework/${id}-`)) await store.remove(k);
      say(res, 200, { ok: true });
    },
  };

  return {
    on, missing, coachOn, coachMissing, canSweep, sweep, storage: coachOn ? store.origin || '' : '',
    async handle(req, res, path) {
      const name = `${req.method} ${path}`, route = routes[name], clip = req.method === 'GET' && /^\/api\/examples\/([a-z0-9-]+)\/([0-9A-Za-z-]+)$/.exec(path);
      try {
        if (name === 'GET /api/examples' && !coachOn) return say(res, 200, { clips: {} });
        if (clip && coachOn) return await show.watch(res, clip[1], clip[2]);
        if (!route || !(on || ['GET /api/homework', 'GET /api/practice'].includes(name) || (coachOn && OPEN.includes(name)))) throw stop(404, 'Not here');
        await route(req, res);
      } catch (e) {
        if (!e.status) console.error('site:', e.message);
        if (!res.headersSent) say(res, e.status || 502, { error: e.status ? e.message : 'That didn\'t save. Try again in a minute.' });
      }
    },
  };
}
