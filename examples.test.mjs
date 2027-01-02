import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomework } from './homework.mjs';
import { ENV, fakeBucket, site } from './fake-bucket.mjs';
import { readClip } from './src/clip.js';

/* ---------- the coach's uploads ---------- */
async function signedIn(t, more) {
  const box = await fakeBucket(t), s = await site(t, { ...box.env, COACH_PASSWORD: ENV.COACH_PASSWORD, ...more });
  const head = { cookie: (await s.call('/api/coach/sign-in', { password: ENV.COACH_PASSWORD })).head.get('set-cookie').split(';')[0] };
  const coach = (what, body) => s.call(`/api/coach/example${what}`, body, head);
  const send = async ({ url, fields }, size) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.append(k, v);
    f.append('file', new Blob([new Uint8Array(size)]));
    return (await fetch(url, { method: 'POST', body: f })).status;
  };
  const put = async skill => { const { id, upload } = await coach('', { skill, size: 50 }); assert.equal(await send(upload, 50), 204); assert.equal((await coach('/done', { skill, id })).status, 200); return id; };
  return { box, ...s, head, coach, send, put };
}

test('example videos work with storage and a password, while the homework form stays off', async t => {
  const { box, base, call, head, homework } = await signedIn(t);
  assert.deepEqual([homework.coachOn, homework.on], [true, false]);
  assert.equal((await call('/api/homework')).on, false);
  assert.equal((await call('/api/homework', { code: 'TEST22' })).status, 404);
  for (const p of ['video', 'delete']) assert.equal((await call(`/api/coach/${p}`, { id: 'x' }, head)).status, 404);
  const page = await fetch(`${base}/coach`);
  assert.equal(page.status, 200);
  assert.ok(page.headers.get('content-security-policy').includes(`connect-src 'self' ${box.env.S3_ENDPOINT};`), 'the page may upload to the bucket');
  const board = await (await fetch(`${base}/api/coach`, { headers: head })).json();
  assert.deepEqual([board.on, board.clips, board.players], [false, {}, undefined]);
  assert.deepEqual(createHomework({}).coachMissing.length, 5);
});

test('the coach adds, replaces and removes a clip', async t => {
  const { box, base, call, coach, send, put } = await signedIn(t), names = () => [...box.files.keys()];
  const shown = async () => (await call('/api/examples')).clips;
  for (const body of [{ skill: 'nope', size: 5 }, { skill: '__proto__', size: 5 }, { skill: 'move-3', size: 0 }, { skill: 'move-3', size: 'x' }, { skill: 'move-3', size: 5e9 }]) assert.equal((await coach('', body)).status, 400, JSON.stringify(body));

  const first = await put('move-3');
  assert.deepEqual(await shown(), { 'move-3': first });
  const play = await fetch(`${base}/api/examples/move-3/${first}`, { redirect: 'manual' });
  assert.equal(play.status, 302);
  assert.match(play.headers.get('location'), /examples\/move-3\/.*\.mp4\?.*X-Amz-Expires=3600/);

  // A replacement that never arrives leaves the old clip alone
  const lost = await coach('', { skill: 'move-3', size: 50 });
  assert.equal(await send(lost.upload, 51), 400);
  assert.equal((await coach('/done', { skill: 'move-3', id: lost.id })).status, 409);
  assert.deepEqual(names(), [`examples/move-3/${first}.mp4`]);
  for (const id of ['', '../x', undefined]) assert.equal((await coach('/done', { skill: 'move-3', id })).status, 409);

  await put('two-ball-pounds');
  await new Promise(r => setTimeout(r, 1100)); // names go by the second
  const second = await put('move-3');
  assert.equal((await shown())['move-3'], second);
  assert.equal(names().length, 2);
  assert.equal((await fetch(`${base}/api/examples/move-3/${first}`, { redirect: 'manual' })).status, 404);

  assert.equal((await coach('/remove', { skill: 'move-3' })).status, 200);
  assert.deepEqual(Object.keys(await shown()), ['two-ball-pounds']);
  assert.equal((await fetch(`${base}/api/examples/move-3/${second}`, { redirect: 'manual' })).status, 404);
});

test('only the coach can change clips, and the clean-up never touches them', async t => {
  const { box, call, homework } = await signedIn(t), key = 'examples/move-1/20200101T000000Z-00000000.mp4';
  box.files.set(key, 9);
  for (const what of ['', '/done', '/remove']) assert.equal((await call(`/api/coach/example${what}`, { skill: 'move-1', size: 5 })).status, 401);
  await homework.sweep();
  assert.ok(box.files.has(key));
});

/* ---------- clips players have started ---------- */
const today = (back = 0) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
async function team(t) {
  const s = await signedIn(t, { PLAYER_CODES: ENV.PLAYER_CODES });
  const start = (code, skill, clip) => s.call('/api/practice', { code, items: [{ skill, kind: 's', day: today(), clip }] });
  const view = async () => (await fetch(`${s.base}/api/coach`, { headers: s.head })).json();
  return { ...s, start, view, has: p => [...s.box.files.keys()].filter(k => k.startsWith(p)) };
}

test('a clip a player has started can\'t be replaced or removed, except for privacy', async t => {
  const { call, coach, put, start, view, has } = await team(t), id = await put('move-3');
  assert.deepEqual((await view()).locked, {});
  assert.equal((await start('NOPE99', 'move-3', id)).status, 400);
  for (const clip of ['20200101T000000Z-00000000', '../x', 7]) await start('TEST22', 'move-3', clip);
  assert.deepEqual(has('locked/'), [], 'only a clip that is there can be started');
  for (const c of ['TEST22', 'TEST22', 'TEST33']) assert.equal((await start(c, 'move-3', id)).status, 200);
  const v = await view();
  assert.deepEqual([v.locked, v.practiced], [{ 'move-3': 2 }, []], 'two players, and pressing play is not practice');
  assert.equal((await coach('', { skill: 'move-3', size: 50 })).status, 409);
  for (const privacy of [undefined, false, 'true']) assert.equal((await coach('/remove', { skill: 'move-3', privacy })).status, 409);
  assert.equal((await call('/api/coach/example/remove', { skill: 'move-3', privacy: true })).status, 401, 'players can\'t');
  assert.equal(has('examples/').length, 1);
  assert.equal((await coach('/remove', { skill: 'move-3', privacy: true })).status, 200);
  assert.deepEqual([...has('examples/'), ...has('locked/'), ...has('started/')], [], 'nothing is left behind');
  await put('move-3');
  assert.deepEqual((await view()).locked, {}, 'a new clip starts unlocked');
});

test('a clip started while its replacement uploads stays', async t => {
  const { coach, send, put, start, has } = await team(t), first = await put('move-3');
  await new Promise(r => setTimeout(r, 1100));
  const { id, upload } = await coach('', { skill: 'move-3', size: 50 });
  await send(upload, 50);
  await start('TEST22', 'move-3', first);
  const r = await coach('/done', { skill: 'move-3', id });
  assert.deepEqual([r.status, has('examples/')], [409, [`examples/move-3/${first}.mp4`]]);
});

test('a lock outlives the players\' records, and covers clips watched before locks existed', async t => {
  const { box, call, head, homework, view, has } = await team(t);
  for (const k of ['examples/move-1/20200101T000000Z-00000000.mp4', `practice/TEST22/move-1/v-${today(3)}`, `examples/move-2/${today()}T000000Z-00000000.mp4`, `practice/TEST22/move-2/v-${today(1)}`]) box.files.set(k, 0);
  box.files.set(`started/move-1/20200101T000000Z-00000000/TEST33-${today(151)}`, 0);
  assert.deepEqual((await view()).locked, { 'move-1': 2 }, 'a video watched before the upload was something else');
  await homework.sweep();
  assert.deepEqual(has('started/'), []);
  assert.equal((await call('/api/coach/practice/clear', { code: 'TEST22' }, head)).status, 200);
  assert.deepEqual((await view()).locked, { 'move-1': 0 });
  assert.ok(!has('').some(k => k.includes('TEST22')), 'nothing about a cleared player stays');
});

/* ---------- looking inside a clip ---------- */
const text = s => [...s].map(c => c.charCodeAt(0)), n32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], zeros = n => Array(n).fill(0);
const box = (type, ...kids) => { const body = kids.flat(Infinity); return [...n32(body.length + 8), ...text(type), ...body]; };
const track = (kind, codec) => box('trak', box('tkhd', zeros(84)), box('meta', text('a phone')), box('mdia', box('hdlr', zeros(8), text(kind), zeros(13)), box('minf', box('stbl', box('stsd', zeros(4), n32(1), box(codec, zeros(20)))))));
const film = (...tracks) => new Blob([new Uint8Array([
  ...box('ftyp', text('qt  '), zeros(4)), ...box('wide'), ...box('mdat', text('picture and sound')),
  ...box('moov', box('mvhd', zeros(12), n32(600), n32(27000), zeros(80)), tracks, box('meta', text('+37.1-077.1/'))), ...box('uuid', zeros(20)),
])]);

test('a clip that plays everywhere passes, with its labels blanked and nothing moved', async () => {
  const from = film(track('vide', 'avc1'), track('soun', 'apac'), track('soun', 'mp4a'), track('meta', 'mebx'));
  const { clip, seconds, sound } = await readClip(from), was = Buffer.from(await from.arrayBuffer()).toString('latin1'), is = Buffer.from(await clip.arrayBuffer()).toString('latin1');
  assert.deepEqual([clip.type, clip.size, seconds, sound], ['video/mp4', from.size, 45, true]);
  assert.ok(!/\+37|a phone|uuid/.test(is) && /\+37/.test(was));
  assert.equal(is.match(/trak/g).length, 2); // the picture, and the one sound everything can play
  assert.equal(is.indexOf('picture and sound'), was.indexOf('picture and sound'));
});
test('HEVC and files that aren\'t videos are turned away with a reason', async () => {
  for (const c of ['hvc1', 'hev1', 'dvh1']) await assert.rejects(readClip(film(track('vide', c), track('soun', 'mp4a'))), e => /HEVC/.test(e.message) && e.format === true);
  await assert.rejects(readClip(film(track('vide', 'apcn'))), /unusual format/);
  for (const bad of ['', 'not a video at all', '\x00\x00\x00\x00moov', '\x00\x00\x00\x01moov\xff\xff\xff\xff\xff\xff\xff\xff']) await assert.rejects(readClip(new Blob([Buffer.from(bad, 'latin1')])), /isn't a video/);
  await assert.rejects(readClip(film(track('soun', 'mp4a'))), /isn't a video/);
});
