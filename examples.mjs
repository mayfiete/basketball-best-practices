// The coach's example videos. One clip for each skill, in its own folder of the private bucket, kept until the coach
// replaces or removes it. Once a player starts watching a clip it's locked: it can only go as a privacy takedown.
// locked/SKILL/CLIP is the lock, and started/SKILL/CLIP/CODE-YYYYMMDD says who. The site hands each viewer a link that lasts an hour, so the bucket itself stays private.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const SKILLS = new Set(Object.keys(JSON.parse(readFileSync(new URL('content/videos.json', import.meta.url), 'utf8'))));
const MAX = 400 * 1024 * 1024; // about 3 minutes of 1080p from an iPhone
const DAY = 864e5, KEEP = 150;
const KEY = /^examples\/([a-z0-9-]+)\/(\d{8}T\d{6}Z-[0-9a-f]{8})\.mp4$/;

export function examples({ store, now, say, stop, body, coach, watched }) {
  let cache;
  async function load() {
    const clips = {};
    for (const k of (await store.list('examples/')).sort()) { const m = KEY.exec(k); if (m && SKILLS.has(m[1])) clips[m[1]] = m[2]; } // the newest wins
    return clips;
  }
  function clips() {
    if (!cache || now() - cache.at > 60e3) {
      const c = cache = { at: now(), clips: load() };
      c.clips.catch(() => { if (cache === c) cache = null; });
    }
    return cache.clips;
  }
  async function asked(req) {
    coach(req);
    const b = await body(req);
    if (!SKILLS.has(b.skill)) throw stop(400, 'There is no skill by that name.');
    return b;
  }
  const clear = async (skill, keep) => {
    for (const k of await store.list(`examples/${skill}/`)) if (k !== keep && !(keep && k > keep)) {
      await store.remove(k);
      const id = KEY.exec(k)?.[2];
      if (id) for (const x of [...await store.list(`started/${skill}/${id}/`), ...await store.list(`locked/${skill}/${id}`)]) await store.remove(x);
    }
    cache = null;
  };
  // Every locked clip, and how many players started it. A video watched on a later day than the upload was this clip too,
  // which covers clips from before starts were saved. Those get a lock of their own, so it outlives the player's record.
  async function locks() {
    const [all, marks, starts, seen] = await Promise.all([load(), store.list('locked/'), store.list('started/'), watched()]), out = {};
    for (const [skill, id] of Object.entries(all)) {
      const mark = `locked/${skill}/${id}`, folder = `started/${skill}/${id}/`;
      const who = new Set([...starts.filter(k => k.startsWith(folder)).map(k => k.slice(folder.length).split('-')[0]), ...seen.filter(r => r.skill === skill && r.day > id.slice(0, 8)).map(r => r.code)]);
      if (who.size && !marks.includes(mark)) await store.put(mark);
      if (who.size || marks.includes(mark)) out[skill] = who.size;
    }
    return out;
  }
  const LOCKED = 'A player has started watching this clip, so it\'s locked. You can still take it down for privacy.';

  return {
    clips, locks, max: MAX,
    // A player pressed play. The clip has to be there still, even if a new one is on its way.
    async start(code, skill, id, day) {
      const key = `examples/${skill}/${id}.mp4`;
      if (!SKILLS.has(skill) || !KEY.test(key) || !(await store.list(key)).includes(key)) return;
      await store.put(`locked/${skill}/${id}`); // the lock first, and with no code in it
      await store.put(`started/${skill}/${id}/${code}-${day}`);
    },
    // Forgetting a player, or an old record, leaves the lock
    async forget(code) {
      await locks();
      for (const k of await store.list('started/')) if (k.split('/')[3]?.split('-')[0] === code) await store.remove(k);
    },
    async sweep() {
      await locks();
      for (const k of await store.list('started/')) {
        const d = /-(\d{4})(\d\d)(\d\d)$/.exec(k);
        if (d && now() - Date.parse(`${d[1]}-${d[2]}-${d[3]}T12:00:00Z`) > KEEP * DAY) await store.remove(k);
      }
    },
    // Every play comes through here, so a removed clip stops working even for someone who kept its address
    async watch(res, skill, id) {
      if ((await clips())[skill] !== id) throw stop(404, 'That video is gone.');
      res.writeHead(302, { location: store.link(`examples/${skill}/${id}.mp4`, 3600), 'cache-control': 'no-store' }).end();
    },
    routes: {
      'GET /api/examples': async (req, res) => say(res, 200, { clips: await clips() }),
      async 'POST /api/coach/example'(req, res) {
        const { skill, size } = await asked(req);
        if (!(Number.isInteger(size) && size > 0)) throw stop(400, 'Pick a video first.');
        if (size > MAX) throw stop(400, `That clip is over ${MAX / 1048576} MB. Trim it, then pick it again.`);
        if (skill in await locks()) throw stop(409, LOCKED);
        const id = `${new Date(now()).toISOString().replace(/[-:]|\.\d+/g, '')}-${randomBytes(4).toString('hex')}`;
        say(res, 200, { id, upload: store.upload(`examples/${skill}/${id}.mp4`, 'video/mp4', size, 3600) });
      },
      // The old clip goes only once the new one has arrived
      async 'POST /api/coach/example/done'(req, res) {
        const { skill, id } = await asked(req), key = `examples/${skill}/${id}.mp4`;
        if (!KEY.test(key) || !(await store.list(key)).includes(key)) throw stop(409, 'The clip didn\'t arrive. Try again.');
        const old = (await store.list(`examples/${skill}/`)).filter(k => k < key).sort().at(-1);
        if (old && (await store.list(`locked/${skill}/${KEY.exec(old)?.[2]}`)).length) { // started while the new one was on its way
          await store.remove(key);
          cache = null;
          throw stop(409, 'A player started watching the old clip while yours was uploading, so the old one stays.');
        }
        await clear(skill, key);
        say(res, 200, { ok: true });
      },
      async 'POST /api/coach/example/remove'(req, res) {
        const { skill, privacy } = await asked(req);
        if (privacy !== true && skill in await locks()) throw stop(409, LOCKED);
        await clear(skill);
        say(res, 200, { ok: true });
      },
    },
  };
}
