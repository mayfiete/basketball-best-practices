// What each player has practiced and watched, for the coach's table. The file name is the record, so there's no database:
// practice/CODE/skill/kind-YYYYMMDD. One of each kind a day, however many times it's sent.
// Kinds: d is a drill the player did, v is a video they watched, c is a drill the coach marked.
import { readFileSync } from 'node:fs';

const SKILLS = new Set(Object.keys(JSON.parse(readFileSync(new URL('content/videos.json', import.meta.url), 'utf8'))));
const KEY = /^practice\/([A-Z0-9]{6,12})\/([a-z0-9-]+)\/([dvc])-(\d{8})$/, DAY = 864e5, MOST = 40, KEEP = 150;
const dayAt = d => Date.parse(d.replace(/^(....)(..)(..)$/, '$1-$2-$3T12:00:00Z'));

export function practice({ start, forget, players, clean, guard, miss, now, say, stop, body, coach, store }) {
  // Phones send their own date, because 8 at night here is already tomorrow for the server
  const dayOk = d => /^\d{8}$/.test(d) && Math.abs(now() - dayAt(d)) < KEEP * DAY && dayAt(d) - now() < 1.6 * DAY;
  const who = (req, code) => {
    guard(req);
    const c = clean(code);
    if (!players.has(c)) { miss(req); throw stop(400, 'That code isn\'t on the list. Check it with Coach.'); }
    return c;
  };
  const read = k => { const m = KEY.exec(k); return m && { code: m[1], skill: m[2], kind: m[3], day: m[4] }; };
  return {
    dayOk, who,
    async list(code = '') { return (await store().list(`practice/${code && `${code}/`}`)).map(read).filter(Boolean); },
    async sweep() { for (const k of await store().list('practice/')) { const r = read(k); if (r && now() - dayAt(r.day) > KEEP * DAY) await store().remove(k); } },
    routes: {
      async 'POST /api/practice'(req, res) { // no items is how a phone checks a code
        const b = await body(req), code = who(req, b.code), items = Array.isArray(b.items) ? b.items : [];
        if (items.length > MOST) throw stop(413, 'Too much at once');
        const keys = new Set(items.filter(x => x && SKILLS.has(x.skill) && ['d', 'v'].includes(x.kind) && dayOk(String(x.day))).map(x => `practice/${code}/${x.skill}/${x.kind}-${x.day}`));
        await Promise.all([...keys].map(k => store().put(k)));
        // s is a clip they pressed play on. It isn't practice, but it locks the clip.
        const begun = new Map(items.filter(x => x?.kind === 's' && SKILLS.has(x.skill) && typeof x.clip === 'string' && dayOk(String(x.day))).map(x => [`${x.skill}/${x.clip}`, x]));
        for (const x of begun.values()) await start(code, x.skill, x.clip, x.day);
        say(res, 200, { ok: true, saved: keys.size });
      },
      async 'POST /api/watched'(req, res) { // the videos one player has watched, for the checks on the Videos page
        const code = who(req, (await body(req)).code), all = (await store().list(`practice/${code}/`)).map(read);
        say(res, 200, { watched: [...new Set(all.filter(r => r?.kind === 'v').map(r => r.skill))] });
      },
      async 'POST /api/coach/practice'(req, res) { // mark a drill for some players, or take your own mark back
        coach(req);
        const b = await body(req), codes = Array.isArray(b.codes) ? [...new Set(b.codes.map(clean))] : [];
        if (!codes.length || codes.some(c => !players.has(c)) || !SKILLS.has(b.skill) || !dayOk(String(b.day))) throw stop(400, 'Pick a player and a drill.');
        await Promise.all(codes.map(c => store()[b.undo === true ? 'remove' : 'put'](`practice/${c}/${b.skill}/c-${b.day}`)));
        say(res, 200, { ok: true });
      },
      async 'POST /api/coach/practice/clear'(req, res) {
        coach(req);
        const code = clean((await body(req)).code);
        if (!players.has(code)) throw stop(400, 'No such player');
        await forget(code);
        for (const k of await store().list(`practice/${code}/`)) await store().remove(k);
        say(res, 200, { ok: true });
      },
    },
  };
}
