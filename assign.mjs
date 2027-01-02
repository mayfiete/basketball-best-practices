// Each player's drills for the week: one from every category, picked at random from their level, the same all week.
// Nothing is stored for the picks. They come from the code, the level and the week, so they can't be rerolled.
// The coach's levels are file names too: level/CODE/2-YYYYMMDD is level 2, set that day.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const workout = JSON.parse(readFileSync(new URL('content/workout.json', import.meta.url), 'utf8'));
export const LEVELS = workout.levels, NEED = workout.weeksToMoveUp;
const DAY = 864e5, KEY = /^level\/([A-Z0-9]{6,12})\/(\d)-(\d{8})$/;
const dayAt = d => Date.parse(d.replace(/^(....)(..)(..)$/, '$1-$2-$3T00:00:00Z'));
const dayOf = t => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
export const weekOf = day => Math.floor((dayAt(day) / DAY + 3) / 7); // weeks start on Monday
const monday = week => dayOf((week * 7 - 3) * DAY);

// A shuffled turn through the whole pool, then a new shuffle, never the same drill twice in a row
const shuffle = (pool, seed) => pool.map(d => [createHash('sha256').update(`${seed}:${d.id}`).digest('hex'), d]).sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => x[1]);
function turn(pool, seed, round) {
  const now = shuffle(pool, `${seed}:${round}`);
  if (pool.length > 2 && now[0] === shuffle(pool, `${seed}:${round - 1}`).at(-1)) [now[0], now[1]] = [now[1], now[0]];
  return pool.length > 2 ? now : pool; // two drills just take turns
}
export function pick(code, level, week) {
  return workout.order.map(skill => {
    const pool = workout.drills.filter(d => d.skill === skill && d.levels.includes(level));
    return turn(pool, `${code}:${level}:${skill}`, Math.floor(week / pool.length))[week % pool.length];
  });
}

// What a player has now: the picks, what's done, and how many full weeks they've finished at this level
export function standing(code, { level, since }, records, day) {
  const week = weekOf(day), mine = records.filter(r => r.code === code);
  const look = w => pick(code, level, w).map(d => {
    const list = mine.filter(r => r.skill === d.video && weekOf(r.day) === w);
    return { id: d.id, video: d.video, skill: d.skill, name: d.name, done: list.some(r => r.kind !== 'v'), watched: list.some(r => r.kind === 'v') };
  });
  const from = Math.min(...mine.map(r => weekOf(r.day)), week);
  let full = 0;
  for (let w = Math.max(from, since ? weekOf(since) : 0); w <= week; w++) if (look(w).every(x => x.done)) full++;
  return { code, level, monday: monday(week), drills: look(week), full, need: NEED, ready: level < LEVELS.length && full >= NEED };
}

export function assignments({ players, done, dayOk, who, now, say, stop, body, coach, clean, store }) {
  const today = d => dayOk(String(d)) ? String(d) : dayOf(now());
  async function levels(code = '') {
    const all = {};
    for (const k of (await store().list(`level/${code && `${code}/`}`))) {
      const m = KEY.exec(k);
      if (m && LEVELS[m[2] - 1] && !(all[m[1]]?.since > m[3])) all[m[1]] = { level: +m[2], since: m[3] };
    }
    return all;
  }
  return {
    async table(day) {
      const [set, records] = await Promise.all([levels(), done.list()]);
      return [...players].map(c => standing(c, set[c] || { level: 1 }, records, today(day)));
    },
    // A level lasts as long as its player. Once the code is off the list, the level is old and no recent practice is left, it goes.
    // Waiting for all three means a list emptied by mistake doesn't wipe the levels of players who are still at it.
    async sweep(days) {
      const active = new Set((await done.list()).map(r => r.code));
      for (const k of await store().list('level/')) {
        const m = KEY.exec(k);
        if (m && !players.has(m[1]) && !active.has(m[1]) && now() - dayAt(m[3]) > days * DAY) await store().remove(k);
      }
    },
    async forget(code) { for (const k of await store().list(`level/${code}/`)) await store().remove(k); },
    routes: {
      async 'POST /api/assigned'(req, res) {
        const b = await body(req), code = who(req, b.code);
        const [set, records] = await Promise.all([levels(code), done.list(code)]);
        say(res, 200, { ...standing(code, set[code] || { level: 1 }, records, today(b.day)), name: LEVELS[(set[code]?.level || 1) - 1] });
      },
      async 'POST /api/coach/level'(req, res) {
        coach(req);
        const b = await body(req), code = clean(b.code), level = Number(b.level);
        if (!players.has(code) || !LEVELS[level - 1]) throw stop(400, 'Pick a player and a level.');
        const key = `level/${code}/${level}-${today(b.day)}`, old = (await store().list(`level/${code}/`)).filter(k => k !== key);
        await store().put(key); // the new one first, so a player never ends up with none
        for (const k of old) await store().remove(k);
        say(res, 200, { ok: true });
      },
    },
  };
}
