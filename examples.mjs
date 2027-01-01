// The coach's example videos. One clip for each skill, in its own folder of the private bucket, kept until the coach
// replaces or removes it. The site hands each viewer a link that lasts an hour, so the bucket itself stays private.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const SKILLS = new Set(Object.keys(JSON.parse(readFileSync(new URL('content/videos.json', import.meta.url), 'utf8'))));
const MAX = 400 * 1024 * 1024; // about 3 minutes of 1080p from an iPhone
const KEY = /^examples\/([a-z0-9-]+)\/(\d{8}T\d{6}Z-[0-9a-f]{8})\.mp4$/;

export function examples({ store, now, say, stop, body, coach }) {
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
    for (const k of await store.list(`examples/${skill}/`)) if (k !== keep && !(keep && k > keep)) await store.remove(k);
    cache = null;
  };

  return {
    clips, max: MAX,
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
        const id = `${new Date(now()).toISOString().replace(/[-:]|\.\d+/g, '')}-${randomBytes(4).toString('hex')}`;
        say(res, 200, { id, upload: store.upload(`examples/${skill}/${id}.mp4`, 'video/mp4', size, 3600) });
      },
      // The old clip goes only once the new one has arrived
      async 'POST /api/coach/example/done'(req, res) {
        const { skill, id } = await asked(req), key = `examples/${skill}/${id}.mp4`;
        if (!KEY.test(key) || !(await store.list(key)).includes(key)) throw stop(409, 'The clip didn\'t arrive. Try again.');
        await clear(skill, key);
        say(res, 200, { ok: true });
      },
      async 'POST /api/coach/example/remove'(req, res) {
        const { skill } = await asked(req);
        await clear(skill);
        say(res, 200, { ok: true });
      },
    },
  };
}
