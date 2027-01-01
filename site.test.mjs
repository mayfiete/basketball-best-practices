import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { endHand } from './build.mjs';
import { server } from './server.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const drills = JSON.parse(read('content/drills.json')), rec = JSON.parse(read('content/recording.json')), html = read('dist/index.html');

test('every sequence on the page matches drills.json', () => {
  for (const b of drills.blocks) for (const [i, s] of (b.sets || []).entries()) {
    const li = html.match(new RegExp(`<li id="${b.id}-${i + 1}">(.*?)</li>`))?.[1];
    assert.ok(li, `${b.id}-${i + 1} is on the page`);
    const shown = [...li.matchAll(/<i>(\d)<\/i>/g)].map(m => +m[1]);
    const same = s.cones?.every(c => `${c}` === `${s.cones[0]}`);
    assert.deepEqual(shown, s.loop || s.seq || (same ? s.cones[0] : s.cones.flat()));
    assert.ok(li.includes(s.start === 'R' ? 'Right hand' : 'Left hand'));
    const side = s.say.match(/Finish on the (right|left)/)?.[1] || s.go?.match(/(Right|Left) side/)?.[1].toLowerCase();
    if (side) assert.ok(li.toLowerCase().includes(`${side} side layup`), `${b.id}-${i + 1} layup side`);
  }
});

test('impossible sequences are refused', () => {
  assert.throws(() => endHand('L', [1]));
  assert.equal(endHand('R', [5, 3, 2, 4]), 'L');
});

test('timings, when present, cover every set in order', () => {
  if (!rec.timings) return;
  const all = drills.blocks.flatMap(b => {
    assert.equal(rec.timings[b.id]?.length, b.sets?.length || 1, b.id);
    return rec.timings[b.id];
  });
  assert.deepEqual(all, [...all].sort((a, b) => a - b));
  assert.ok(all.at(-1) < rec.end && rec.end < rec.length);
});

test('no em-dashes anywhere on the page', () => assert.ok(!html.includes('\u2014')));

test('the server sends recordings in pieces, and only from dist', async t => {
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`, mp3 = `${base}/media/${rec.audio}`;
  const size = statSync(new URL(`media/${rec.audio}`, import.meta.url)).size;
  assert.equal((await fetch(base)).headers.get('content-type'), 'text/html; charset=utf-8');
  const part = await fetch(mp3, { headers: { range: 'bytes=1000-1999' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 1000-1999/${size}`);
  assert.equal((await part.arrayBuffer()).byteLength, 1000);
  assert.equal((await fetch(mp3, { headers: { range: `bytes=${size}-` } })).status, 416);
  assert.equal((await (await fetch(mp3, { headers: { range: 'bytes=-5' } })).arrayBuffer()).byteLength, 5);
  assert.equal((await fetch(`${base}/..%2fpackage.json`)).status, 404);
  assert.equal((await fetch(`${base}/nope`)).status, 404);
  assert.equal((await fetch(base, { method: 'POST' })).status, 405);
});
