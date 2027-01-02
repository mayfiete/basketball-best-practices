import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomework } from './homework.mjs';
import { ENV, fakeBucket, site } from './fake-bucket.mjs';
import { bucket } from './s3.mjs';
import { keepTidy } from './server.mjs';

const good = { code: 'test 22', week: 2, did: ['pound', 'week'], sure: true };

test('without its settings the form is off and the coach page isn\'t there', async t => {
  const { homework, base, call } = await site(t, {});
  assert.equal((await call('/api/homework')).on, false);
  assert.equal((await call('/api/homework', good)).status, 404);
  for (const p of ['/coach', '/coach.html', '/api/coach']) assert.equal((await fetch(base + p)).status, 404, p);
  assert.equal((await fetch(base)).status, 200);
  assert.ok(homework.missing.length >= 5);
  assert.equal(createHomework({ ...ENV, COACH_PASSWORD: 'short' }, { store: {} }).on, false);
  assert.equal(createHomework({ ...ENV, PLAYER_CODES: '12,23' }, { store: {} }).on, false);
});

test('a player turns in homework, and bad entries are refused', async t => {
  const box = await fakeBucket(t), { call } = await site(t, { ...ENV, ...box.env });
  assert.equal((await call('/api/homework', good)).status, 201);
  assert.match([...box.files.keys()][0], /^homework\/w2\/TEST22\/\d{8}T\d{6}Z-[0-9a-f]{8}-pound\.week$/);
  for (const bad of [{ code: 'NOPE99' }, { week: 0 }, { week: 8 }, { week: '2/../x' }, { did: [] }, { did: ['hack'] }, { sure: false }]) {
    const r = await call('/api/homework', { ...good, ...bad });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.ok(r.error);
  }
  assert.equal((await call('/api/homework', good, { origin: 'https://elsewhere.example' })).status, 403);
  assert.equal(box.files.size, 1);
  for (let i = 0; i < 9; i++) assert.equal((await call('/api/homework', good)).status, 201);
  assert.equal((await call('/api/homework', good)).status, 409);
});

test('videos: only with permission, only video, only up to the size, and only what was agreed', async t => {
  const box = await fakeBucket(t), { call } = await site(t, { ...ENV, ...box.env });
  const ask = (video, more) => call('/api/homework', { ...good, ...more, video });
  const noPermission = await ask({ type: 'video/mp4', size: 10 }, { code: 'TEST33' });
  assert.equal(noPermission.status, 201); // the homework still counts
  assert.equal(noPermission.upload, undefined);
  assert.match(noPermission.note, /permission/);
  for (const v of [{ type: 'text/html', size: 10 }, { type: 'constructor', size: 10 }, { type: 'video/mp4', size: 201 * 1048576 }, { type: 'video/mp4', size: 0 }, { type: 'video/mp4', size: 'x' }]) assert.equal((await ask(v)).status, 400, JSON.stringify(v));

  const { upload } = await ask({ type: 'video/quicktime', size: 1000 });
  const send = async (size, change = {}) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ ...upload.fields, ...change })) f.append(k, v);
    f.append('file', new Blob([new Uint8Array(size)]));
    return (await fetch(upload.url, { method: 'POST', body: f })).status;
  };
  assert.equal(await send(1001), 400);
  assert.equal(await send(1000, { key: 'videos/other.mov' }), 403);
  assert.equal(await send(1000, { 'Content-Type': 'text/html' }), 403);
  assert.equal(await send(1000), 204);
  assert.equal([...box.files.keys()].filter(k => k.startsWith('videos/')).length, 1);
});

test('the coach page needs a sign-in, then shows, plays and deletes', async t => {
  const box = await fakeBucket(t), { base, call } = await site(t, { ...ENV, ...box.env });
  await call('/api/homework', good);
  const [key] = box.files.keys(), id = key.match(/^homework\/(.+)-pound/)[1];
  box.files.set(`videos/${id}.mp4`, 5);
  await call('/api/homework', { ...good, week: 1 });
  await call('/api/homework', { ...good, code: 'TEST33', week: 1 });

  const page = await fetch(`${base}/coach`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.ok(!(await page.text()).includes('TEST22'));
  const out = async head => [(await fetch(`${base}/api/coach`, { headers: head })).status, (await call('/api/coach/video', { id }, head)).status, (await call('/api/coach/delete', { id, what: 'entry' }, head)).status];
  assert.deepEqual(await out({}), [401, 401, 401]);
  const later = Date.now() + 1e9;
  assert.deepEqual(await out({ cookie: `coach=${later}.${'0'.repeat(64)}` }), [401, 401, 401]);
  assert.equal((await call('/api/coach/sign-in', { password: 'wrong' })).status, 401);

  // A space picked up by copy and paste is fine. One in the middle, or other letters, isn't.
  assert.equal((await call('/api/coach/sign-in', { password: ` ${ENV.COACH_PASSWORD} \n` })).status, 200);
  for (const password of ['   ', ENV.COACH_PASSWORD.replace('-', ' -'), ENV.COACH_PASSWORD.toUpperCase()]) assert.equal((await call('/api/coach/sign-in', { password })).status, 401);

  const set = (await call('/api/coach/sign-in', { password: ENV.COACH_PASSWORD })).head.get('set-cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(set.includes(flag));
  const head = { cookie: set.split(';')[0] };
  const board = await (await fetch(`${base}/api/coach`, { headers: head })).json();
  assert.equal(board.entries.length, 3);
  assert.deepEqual(board.entries.find(e => e.id === id).did, ['pound', 'week']);
  assert.deepEqual(board.entries.filter(e => e.video).map(e => e.id), [id]);
  assert.match((await call('/api/coach/video', { id }, head)).url, /X-Amz-Expires=600.*X-Amz-Signature=[0-9a-f]{64}$/);
  assert.equal((await call('/api/coach/video', { id: '../x' }, head)).status, 400);
  assert.equal((await call('/api/coach/delete', { id, what: 'video' }, head)).status, 200);
  assert.ok(!box.files.has(`videos/${id}.mp4`) && box.files.has(key));
  assert.equal((await call('/api/coach/video', { id }, head)).status, 404);
  assert.equal((await call('/api/coach/delete', { id, what: 'entry' }, head)).status, 200);
  assert.equal(box.files.size, 2);

  for (let i = 0; i < 9; i++) await call('/api/coach/sign-in', { password: 'wrong' });
  assert.equal((await call('/api/coach/sign-in', { password: ENV.COACH_PASSWORD })).status, 429);
});

test('old videos and entries are deleted, and storage trouble is told without a player\'s code', async t => {
  const box = await fakeBucket(t), now = Date.parse('2027-03-01T00:00:00Z'), { homework } = await site(t, { ...ENV, ...box.env }, { now: () => now });
  const at = d => `w1/TEST22/2027${d}T000000Z-00000000`;
  for (const k of [`videos/${at('0125')}.mp4`, `videos/${at('0210')}.mp4`, `homework/${at('0125')}-pound`, 'homework/w1/TEST22/20260901T000000Z-00000000-pound', 'videos/readme.txt']) box.files.set(k, 0);
  await homework.sweep();
  assert.deepEqual([...box.files.keys()].sort(), [`homework/${at('0125')}-pound`, `videos/${at('0210')}.mp4`, 'videos/readme.txt'].sort());

  const logged = [], was = console.error;
  console.error = (...a) => logged.push(a.join(' '));
  t.after(() => { console.error = was; });
  const broken = await site(t, { ...ENV, ...box.env, S3_ACCESS_KEY_ID: 'bad' });
  assert.equal((await broken.call('/api/homework', good)).status, 502);
  assert.ok(logged.length && !logged.join().includes('TEST22'));
});

test('signatures match Amazon\'s own published examples', () => {
  const s3 = bucket({ endpoint: 'https://s3.amazonaws.com', region: 'us-east-1', name: 'examplebucket', id: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', now: () => new Date('2013-05-24T00:00:00Z') });
  assert.ok(s3.link('test.txt', 86400).endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'));
});

test('clean-up needs only storage, so old records still go once the codes or the password are taken away', async t => {
  const box = await fakeBucket(t), now = Date.parse('2027-06-30T00:00:00Z'), old = '20270101', fresh = '20270620';
  for (const gone of [{ PLAYER_CODES: '' }, { PLAYER_CODES: '', COACH_PASSWORD: '' }]) {
    for (const d of [old, fresh]) for (const k of [`practice/TEST22/mikan/d-${d}`, `homework/w1/TEST22/${d}T000000Z-00000000-pound`, `videos/w1/TEST22/${d}T000000Z-00000000.mp4`]) box.files.set(k, 0);
    const homework = createHomework({ ...ENV, ...box.env, ...gone }, { now: () => now });
    assert.equal(homework.on, false);
    const timer = keepTidy(homework);
    assert.ok(timer, 'the server starts the clean-up');
    clearInterval(timer);
    await homework.sweep();
    assert.ok(box.files.size === 3 && [...box.files.keys()].every(k => k.includes(fresh)), [...box.files.keys()].join());
  }
  assert.equal(keepTidy(createHomework({})), undefined, 'no storage, nothing to clean');
});

test('a level goes only when its code is off the list, it\'s old, and nothing recent is left', async t => {
  const box = await fakeBucket(t), now = Date.parse('2027-06-30T00:00:00Z');
  const stay = ['level/TEST22/2-20260101', 'level/GONE33/2-20270620', 'level/GONE44/3-20260101', 'practice/GONE44/mikan/d-20270620'];
  for (const k of [...stay, 'level/GONE22/2-20260101']) box.files.set(k, 0);
  await createHomework({ ...ENV, ...box.env }, { now: () => now }).sweep();
  assert.deepEqual([...box.files.keys()].sort(), stay.sort());
});

test('a made-up address doesn\'t get around the limit on wrong tries', async t => {
  const box = await fakeBucket(t);
  let now = Date.now();
  const { call } = await site(t, { ...ENV, ...box.env }, { now: () => now });
  const guess = i => call('/api/practice', { code: 'NOPE99' }, { 'x-real-ip': `10.0.0.${i}` }), coach = (password, ip) => call('/api/coach/sign-in', { password }, { 'x-real-ip': ip });
  for (let i = 0; i < 100; i++) assert.equal((await guess(i)).status, 400);
  assert.equal((await guess(200)).status, 429);
  assert.equal((await call('/api/practice', { code: 'TEST22' }, { 'x-real-ip': '10.0.1.1' })).status, 429, 'a right code waits too, or guessing would still work');
  assert.equal((await coach(ENV.COACH_PASSWORD, '10.0.1.2')).status, 200, 'guessing codes doesn\'t lock Coach out');
  for (let i = 0; i < 100; i++) assert.equal((await coach('wrong', `10.0.2.${i}`)).status, 401);
  assert.equal((await coach(ENV.COACH_PASSWORD, '10.0.3.1')).status, 429);
  now += 15 * 60e3 + 1;
  assert.equal((await call('/api/practice', { code: 'TEST22' })).status, 200, 'it opens again after 15 minutes');
  assert.equal((await coach(ENV.COACH_PASSWORD, '10.0.3.1')).status, 200);
});

test('a request from a page with no address of its own is refused, not called a failed save', async t => {
  const box = await fakeBucket(t), { call } = await site(t, { ...ENV, ...box.env });
  for (const origin of ['null', 'nonsense']) {
    const r = await call('/api/homework', good, { origin });
    assert.equal(r.status, 403, origin);
    assert.equal(r.error, 'Wrong site');
  }
  assert.equal(box.files.size, 0);
});
