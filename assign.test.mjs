import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pick, standing, weekOf } from './assign.mjs';
import { ENV, fakeBucket, site } from './fake-bucket.mjs';

const w = JSON.parse(readFileSync(new URL('content/workout.json', import.meta.url), 'utf8')), day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');

test('each week has one drill from every category, at the player\'s level, and no repeats until they\'ve had them all', () => {
  for (const code of ['TEST22', 'TEST33', 'ABC234']) for (const level of [1, 2, 3]) {
    const weeks = Array.from({ length: 60 }, (_, i) => pick(code, level, 2970 + i));
    for (const p of weeks) { assert.deepEqual(p.map(d => d.skill), w.order); assert.ok(p.every(d => d.levels.includes(level))); }
    w.order.forEach((skill, s) => {
      const size = w.drills.filter(d => d.skill === skill && d.levels.includes(level)).length, ids = weeks.map(p => p[s].id);
      for (let i = 1; i < ids.length; i++) assert.notEqual(ids[i], ids[i - 1], `${skill} repeats`);
      for (let i = 0; i < ids.length; i++) if ((2970 + i) % size === 0 && i + size <= ids.length) assert.equal(new Set(ids.slice(i, i + size)).size, size);
    });
  }
  assert.deepEqual(pick('TEST22', 1, 2970), pick('TEST22', 1, 2970));
  assert.ok(new Set(Array.from({ length: 16 }, (_, i) => pick(`TEST${i + 10}`, 2, 2970).map(d => d.id).join())).size > 8, 'players get different lists');
});

test('weeks run Monday to Sunday', () => {
  assert.equal(weekOf('20270104'), weekOf('20270110'));
  assert.equal(weekOf('20270103') + 1, weekOf('20270104'));
});

test('three full weeks means ready, and videos alone or an older level don\'t count', () => {
  const days = ['20270105', '20270112', '20270119'], all = (kind, level = 1) => days.flatMap(d => pick('TEST22', level, weekOf(d)).map(x => ({ code: 'TEST22', skill: x.video, kind, day: d })));
  const at = (records, more = {}) => standing('TEST22', { level: 1, ...more }, records, '20270120');
  assert.equal(at(all('d')).full, 3);
  assert.equal(at(all('d')).ready, true);
  assert.equal(at(all('c')).ready, true, 'the coach\'s marks count');
  assert.equal(at(all('v')).full, 0);
  assert.equal(at(all('d').slice(1)).full, 2);
  assert.equal(at(all('d'), { since: '20270118' }).full, 1);
  assert.equal(standing('TEST22', { level: 3 }, all('d', 3), '20270120').ready, false, 'there\'s nothing above the top');
});

test('a player sees their drills, and only the coach sets a level', async t => {
  const box = await fakeBucket(t), { base, call } = await site(t, { ...ENV, ...box.env }), me = { code: 'TEST22', day: day() };
  assert.equal((await call('/api/assigned', { ...me, code: 'NOPE99' })).status, 400);
  const first = await call('/api/assigned', me);
  assert.equal(first.level, 1); assert.equal(first.name, w.levels[0]); assert.equal(first.drills.length, 6);
  assert.equal((await call('/api/coach/level', { code: 'TEST22', level: 2 })).status, 401);
  const r = await fetch(`${base}/api/coach/sign-in`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: ENV.COACH_PASSWORD }) }), cookie = r.headers.get('set-cookie').split(';')[0];
  for (const level of [0, 4, 'x']) assert.equal((await call('/api/coach/level', { code: 'TEST22', level }, { cookie })).status, 400);
  for (const level of [3, 2]) assert.equal((await call('/api/coach/level', { code: 'TEST22', level, day: day() }, { cookie })).status, 200);
  assert.deepEqual([...box.files.keys()], [`level/TEST22/2-${day()}`]);
  const now = await call('/api/assigned', me);
  assert.equal(now.level, 2);
  await call('/api/practice', { code: 'TEST22', items: [{ skill: now.drills[0].video, kind: 'd', day: day() }] });
  const { assigned } = await (await fetch(`${base}/api/coach?day=${day()}`, { headers: { cookie } })).json(), mine = assigned.find(a => a.code === 'TEST22');
  assert.equal(mine.drills.filter(d => d.done).length, 1);
  assert.equal(assigned.find(a => a.code === 'TEST33').level, 1);
  await call('/api/coach/practice/clear', { code: 'TEST22' }, { cookie });
  assert.equal(box.files.size, 0, 'deleting a player clears their level too');
});
