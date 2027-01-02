// What a player does: the workout, the week's drills, videos, the recording, the levels and homework
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AT_ONCE, app, phone, today } from './browser.mjs';

const code = async (p, c) => { await p.type('#wcode', c); await p.tap('#wcodeform button'); };
// Lets the clock run out on the step that's showing, and waits for the next
async function runOut(p) {
  const was = await p.text('#wphase');
  await p.skip(200);
  await p.until(`the step after "${was}"`, w => document.getElementById('stage').hidden || document.getElementById('wphase').innerText !== w, was);
}

describe('player', AT_ONCE, () => {
test('a whole workout runs by itself, then the next one is up', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/workout');
  await p.says('#wgo', 'Start workout 1');
  await p.tap('#wgo');
  await p.says('#wdrill', 'Warm up');
  const seen = [];
  while (await p.shows('#stage')) { seen.push(await p.text('#wphase')); assert.ok(seen.length < 40, 'it ends'); await runOut(p); }
  assert.equal(seen.filter(x => x.startsWith('Go:')).length, 12);
  assert.equal(seen.filter(x => x === 'Rest').length, 1);
  await p.says('#wcount', '1 workout finished');
  await p.tap('#wagain');
  await p.says('#wgo', 'Start workout 2');
  assert.deepEqual(site.kept(''), [], 'without a code, nothing is sent');
});

test('a player can pause, skip, go back, stop, and pick up where they left off', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/workout');
  await p.tap('#wgo');
  await p.tap('#wplay'); await p.says('#wplay', 'Resume');
  const left = await p.text('#wleft');
  await p.skip(60);
  await p.run(() => new Promise(r => { setTimeout(r, 500); })); // long enough for a clock that's still running to show it
  assert.equal(await p.text('#wleft'), left, 'a paused clock stays put');
  await p.tap('#wplay'); await p.says('#wplay', 'Pause');
  await p.tap('#wskip'); await p.says('#wphase', 'drill 1 of 12');
  await p.tap('#wskip'); await p.says('#wphase', 'drill 2 of 12');
  await p.tap('#wback'); await p.says('#wphase', 'drill 1 of 12');
  await p.tap('#wdrill button.watch'); await p.see('#screen');
  await p.tap('#screenclose'); await p.says('#wplay', 'Resume');
  await p.tap('#wstop');
  await p.go('/workout');
  await p.says('#wgo', 'Keep going: workout 1');
  await p.tap('#wgo'); await p.says('#wphase', 'drill 1 of 12');
  await p.tap('#wstop'); await p.tap('#wfresh'); await p.says('#wdrill', 'Warm up');
});

test('a player puts in a code, does a drill, and Coach gets it', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/workout');
  await code(p, 'nope99'); await p.says('#wcodesay', 'isn\'t on the list');
  assert.equal(await p.shows('#mine'), false);
  await code(p, 'test22'); await p.says('#mfoot', '0 of 6 done this week');
  assert.equal(await p.count('#mlist li'), 6);
  await p.says('#wknown', 'TEST22');
  await p.tap('#mgo');
  await runOut(p); // warm up
  await p.says('#wphase', 'Get ready'); await runOut(p);
  await p.says('#wphase', 'Go:');
  assert.deepEqual(site.kept('practice/'), [], 'nothing counts until the clock runs out');
  await runOut(p);
  await p.says('#wphase', 'drill 2 of 6');
  await p.tap('#wskip'); await p.says('#wphase', 'drill 3 of 6');
  await p.tap('#wstop');
  await p.says('#mfoot', '1 of 6 done this week'); // and a skipped drill doesn't count
  const sent = site.kept('practice/');
  assert.equal(sent.length, 1);
  assert.match(sent[0], new RegExp(`^practice/TEST22/[a-z0-9-]+/d-${today()}$`));
  await p.says('#mlist', '\u2713 Practiced');
  await p.says('#mgo', 'Start the 5 you have left');
});

test('two players can share a phone', async t => {
  const site = await app(t), p = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await p.go('/workout');
  await p.says('#mfoot', 'done this week');
  const first = await p.text('#mlist');
  await p.tap('#wleave');
  await p.gone('#mine'); await p.see('#wcodeform');
  await code(p, 'TEST33');
  await p.says('#wknown', 'TEST33'); await p.see('#mine');
  assert.notEqual(await p.text('#mlist'), first, 'each player has their own drills');
});

test('a drill finished with no signal waits on the phone, then reaches Coach', async t => {
  const site = await app(t), p = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await p.go('/workout');
  await p.says('#mfoot', 'done this week');
  await p.tap('#mgo'); await runOut(p); await runOut(p); await p.says('#wphase', 'Go:');
  await site.down();
  await runOut(p);
  await p.until('the drill to wait on the phone', () => JSON.parse(localStorage.getItem('to-send') || '[]').length === 1);
  await p.tap('#wstop');
  await p.says('#wlistsay', 'when the signal is back');
  await site.up();
  await p.run(() => dispatchEvent(new Event('online')));
  await p.says('#mfoot', '1 of 6 done this week');
  assert.equal(site.kept('practice/TEST22/').length, 1);
  assert.deepEqual(await p.saved('to-send'), []);
});

test('when the week\'s drills don\'t load, the page says so and the workout still works', async t => {
  const site = await app(t), p = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await p.answer('/api/assigned', 502, { error: 'Broken.' });
  await p.go('/workout');
  await p.says('#wlistsay', 'didn\'t load');
  assert.equal(await p.shows('#mine'), false, 'no empty list is left behind');
  await p.tap('#wgo'); await p.says('#wdrill', 'Warm up');
});

test('with no player codes set up, the pages don\'t ask for one', async t => {
  const site = await app(t, { PLAYER_CODES: '' });
  for (const kept of [undefined, { 'player-code': 'TEST22' }]) {
    const p = await phone(t, site, { kept });
    for (const path of ['/workout', '/videos']) { await p.go(path); await p.gone('#wtrack,#mine,#wmine'); await p.see('h1'); }
    await p.go('/dribbling'); await p.see('#start');
    assert.equal(await p.shows('#homework'), false);
  }
});

test('a video counts after 15 seconds, not before, and gets its check', async t => {
  const site = await app(t), p = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await p.go('/videos');
  await p.see('#wknown');
  await p.tap('#moves button.watch');
  await p.until('the video to load only now', () => /youtube-nocookie\.com\/embed/.test(document.querySelector('#screenbox iframe')?.src));
  await p.skip(10); await p.tap('#screenclose');
  await p.gone('#screen');
  await p.skip(10);
  await p.run(() => tracker.flush());
  assert.deepEqual([await p.saved('to-send') || [], site.kept('practice/')], [[], []], 'nothing waiting, and nothing sent');
  await p.tap('#moves button.watch'); await p.skip(16); await p.tap('#screenclose');
  await p.says('#moves', '\u2713 Watched');
  await p.until('Coach to hear about it', () => JSON.parse(localStorage.getItem('to-send')).length === 0);
  assert.deepEqual(site.kept('practice/'), [`practice/TEST22/move-1/v-${today()}`]);
  const other = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await other.go('/videos'); await other.says('#moves', '\u2713 Watched'); // on any phone with that code
});

test('favorites stay on the phone, and go when the star is pressed again', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/videos');
  assert.equal(await p.shows('#favorites'), false);
  await p.tap('#moves .fav'); await p.see('#favorites');
  await p.go('/videos'); await p.see('#favorites');
  assert.equal(await p.count('#favlist li'), 1);
  await p.tap('#favlist .fav'); await p.gone('#favorites');
  assert.deepEqual(await p.saved('favorites'), []);
});

test('the recording plays, jumps and pauses, and the board keeps up', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/dribbling');
  await p.says('#tag', 'Get ready');
  await p.tap('#start');
  await p.until('the recording to play', () => !audio.paused && audio.currentTime > 0);
  const first = await p.text('#tag');
  for (let i = 0; i < 8; i++) await p.tap('#fwd');
  await p.until('the board to change', was => audio.currentTime > 100 && document.getElementById('tag').innerText !== was, first);
  await p.tap('#play');
  await p.until('it to pause', () => audio.paused && document.getElementById('play').getAttribute('aria-label') === 'Play');
});

test('ticking the basics opens level 1, and starting over takes two taps', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/dribbling');
  await p.says('.adv .state', 'Locked');
  const n = await p.count('#gate input');
  for (let i = 1; i <= n; i++) await p.tap(`#gate li:nth-child(${i}) label`);
  await p.says('.adv .state', 'Open'); await p.says('#cheer', 'Level 1 is open');
  await p.go('/dribbling'); await p.says('.adv .state', 'Open');
  await p.tap('#reset'); await p.says('#reset', 'Tap again'); await p.says('.adv .state', 'Open');
  await p.tap('#reset'); await p.says('.adv .state', 'Locked');
});

test('a player turns in homework, and is told what\'s missing', async t => {
  const site = await app(t), p = await phone(t, site), dir = mkdtempSync(join(tmpdir(), 'regression-file-')), file = join(dir, 'me.mp4');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(file, Buffer.alloc(2000));
  await p.go('/dribbling');
  await p.see('#homework');
  const send = async words => { await p.tap('#hwsend'); await p.says('#hwsay', words); };
  await send('Type your player code');
  await p.type('#hwcode', 'TEST22'); await send('Pick a week');
  await p.tap('label:has(#hww-2)'); await send('Tick what you did');
  await p.tap('label:has(#hwd-pound)'); await send('says you did it');
  assert.deepEqual(site.kept(''), []);
  await p.tap('label:has(#hwsure)');
  await p.attach('#hwfile', file); await send('Homework and video are in');
  assert.match(site.kept('homework/').join(), /^homework\/w2\/TEST22\/[^/]+-pound$/);
  assert.match(site.kept('videos/').join(), /^videos\/w2\/TEST22\/[^/]+\.mp4$/);
  await p.type('#hwcode', 'TEST33'); // no permission from a parent, so the homework goes and the video doesn't
  await p.tap('label:has(#hwd-pound)'); await p.tap('label:has(#hwsure)');
  await p.attach('#hwfile', file); await send('permission');
  assert.equal(site.kept('homework/w2/TEST33/').length, 1);
  assert.equal(site.kept('videos/w2/TEST33/').length, 0);
});
});
