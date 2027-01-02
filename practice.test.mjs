import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomework } from './homework.mjs';
import { ENV, fakeBucket, site } from './fake-bucket.mjs';

const day = (back = 0) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
const sign = async base => (await fetch(`${base}/api/coach/sign-in`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: ENV.COACH_PASSWORD }) })).headers.get('set-cookie').split(';')[0];

test('tracking stays off without its settings', async t => {
  const { call } = await site(t, {});
  assert.equal((await call('/api/practice')).on, false);
  assert.equal((await call('/api/practice', { code: 'TEST22' })).status, 404);
});

test('a player\'s drills and videos are saved once a day, and anything else is refused', async t => {
  const box = await fakeBucket(t), { call } = await site(t, { ...ENV, ...box.env }), d = { skill: 'mikan', kind: 'd', day: day() };
  assert.equal((await call('/api/practice')).on, true);
  assert.equal((await call('/api/practice', { code: 'test 22' })).status, 200, 'checking a code');
  assert.equal(box.files.size, 0);
  for (let i = 0; i < 2; i++) assert.equal((await call('/api/practice', { code: 'TEST22', items: [d, { ...d, kind: 'v' }] })).status, 200);
  assert.deepEqual([...box.files.keys()].sort(), [`practice/TEST22/mikan/d-${day()}`, `practice/TEST22/mikan/v-${day()}`]);
  for (const bad of [{ skill: '../x' }, { skill: 'nope' }, { kind: 'c' }, { day: '20990101' }, { day: day(200) }, { day: 'x' }]) await call('/api/practice', { code: 'TEST22', items: [{ ...d, ...bad }] });
  assert.equal(box.files.size, 2, 'bad items are dropped, and a player can\'t make the coach\'s marks');
  assert.equal((await call('/api/practice', { code: 'NOPE99', items: [d] })).status, 400);
  assert.equal((await call('/api/practice', { code: 'TEST22', items: Array(41).fill(d) })).status, 413);
});

test('a player gets back their own watched videos, and nobody else\'s', async t => {
  const box = await fakeBucket(t), { call } = await site(t, { ...ENV, ...box.env }), send = (code, skill, kind, d = day()) => call('/api/practice', { code, items: [{ skill, kind, day: d }] });
  await send('TEST22', 'mikan', 'v'); await send('TEST22', 'mikan', 'v', day(1)); await send('TEST22', 'box-out', 'd'); await send('TEST33', 'superman', 'v');
  assert.deepEqual((await call('/api/watched', { code: 'test 22' })).watched, ['mikan'], 'once each, and a drill isn\'t a video');
  assert.deepEqual((await call('/api/watched', { code: 'TEST33' })).watched, ['superman']);
  for (const code of ['NOPE99', '', undefined]) assert.equal((await call('/api/watched', { code })).status, 400);
});

test('only the coach sees the table, marks drills, undoes a mark and clears a player', async t => {
  const box = await fakeBucket(t), { base, call } = await site(t, { ...ENV, ...box.env }), mark = { codes: ['TEST22', 'TEST33'], skill: 'box-out', day: day() };
  assert.equal((await call('/api/coach/practice', mark)).status, 401);
  assert.equal((await call('/api/coach/practice/clear', { code: 'TEST22' })).status, 401);
  const cookie = await sign(base), seen = async () => (await (await fetch(`${base}/api/coach`, { headers: { cookie } })).json()).practiced;
  await call('/api/practice', { code: 'TEST22', items: [{ skill: 'box-out', kind: 'd', day: day() }] });
  assert.equal((await call('/api/coach/practice', mark, { cookie })).status, 200);
  assert.equal((await seen()).length, 3);
  for (const bad of [{ codes: [] }, { codes: ['NOPE99'] }, { skill: 'nope' }, { day: '1' }]) assert.equal((await call('/api/coach/practice', { ...mark, ...bad }, { cookie })).status, 400);
  await call('/api/coach/practice', { ...mark, undo: true }, { cookie });
  assert.deepEqual(await seen(), [{ code: 'TEST22', skill: 'box-out', kind: 'd', day: day() }], 'undo leaves what the player did');
  await call('/api/coach/practice/clear', { code: 'TEST22' }, { cookie });
  assert.deepEqual(await seen(), []);
});

test('practice records are deleted after 150 days, and newer ones stay', async t => {
  const box = await fakeBucket(t), homework = createHomework({ ...ENV, ...box.env });
  for (const d of [day(151), day(149)]) box.files.set(`practice/TEST22/mikan/d-${d}`, 0);
  await homework.sweep();
  assert.deepEqual([...box.files.keys()], [`practice/TEST22/mikan/d-${day(149)}`]);
});

test('deleting everything for a player takes their homework and videos too, and nobody else\'s', async t => {
  const box = await fakeBucket(t), { base, call } = await site(t, { ...ENV, ...box.env }), at = '20270101T000000Z-00000000';
  const all = c => [`practice/${c}/mikan/d-${day()}`, `level/${c}/2-${day()}`, `homework/w1/${c}/${at}-pound`, `homework/w12/${c}/${at}-pound`, `videos/w1/${c}/${at}.mp4`, `videos/w3/${c}/${at}.mov`];
  for (const k of [...all('TEST22'), ...all('TEST33')]) box.files.set(k, 0);
  assert.equal((await call('/api/coach/practice/clear', { code: 'TEST22' })).status, 401);
  assert.equal(box.files.size, 12);
  assert.equal((await call('/api/coach/practice/clear', { code: 'TEST22' }, { cookie: await sign(base) })).status, 200);
  assert.deepEqual([...box.files.keys()].sort(), all('TEST33').sort());
});
