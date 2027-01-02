// What the coach does: signing in, the leaderboard, marking drills, levels, clips, homework and deleting a player
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { film, track } from '../fake-bucket.mjs';
import { AT_ONCE, app, PASSWORD, phone, today } from './browser.mjs';

async function signedIn(t, site) {
  const p = await phone(t, site);
  await p.go('/coach');
  await p.type('#password', PASSWORD); await p.tap('#signin .go');
  await p.see('#examples');
  return p;
}
const two = async (p, sel, words) => { await p.tap(sel, words); await p.tap(sel, 'Tap again'); }; // deleting takes two taps

describe('coach', AT_ONCE, () => {
test('only the password opens the coach page, and signing out shuts it', async t => {
  const site = await app(t), p = await phone(t, site);
  site.files.set(`practice/TEST22/mikan/d-${today()}`, 0);
  await p.go('/coach');
  await p.see('#signin');
  await p.type('#password', 'not-the-password'); await p.tap('#signin .go');
  await p.says('#say', 'isn\'t right');
  assert.equal(await p.shows('#practice,#examples,#board'), false);
  assert.ok(!(await p.run(() => document.documentElement.outerHTML)).includes('TEST22'), 'no codes before signing in');
  await p.tap('#peek'); assert.equal(await p.run(() => document.getElementById('password').type), 'text');
  await p.type('#password', PASSWORD); await p.tap('#signin .go');
  await p.see('#practice'); await p.says('#lrows', 'TEST22');
  await p.go('/coach'); await p.says('#lrows', 'TEST22'); // still signed in
  await p.tap('#out'); await p.see('#signin');
  await p.until('every code to leave the page', () => !document.documentElement.outerHTML.includes('TEST22'));
  await p.go('/coach'); await p.see('#signin');
  assert.equal(await p.shows('#practice'), false);
});

test('the leaderboard goes by days, not drills, and can show the whole season', async t => {
  const site = await app(t);
  for (const k of [...['mikan', 'box-out', 'superman'].map(s => `TEST22/${s}/d-${today()}`), `TEST33/mikan/d-${today()}`, `TEST33/mikan/d-${today(1)}`, ...[60, 61, 62].map(n => `TEST22/mikan/d-${today(n)}`)]) site.files.set(`practice/${k}`, 0);
  const p = await signedIn(t, site);
  const order = async () => p.run(() => [...document.querySelectorAll('#lrows tr')].map(r => [r.querySelector('button').innerText, r.children[1].innerText]));
  assert.deepEqual(await order(), [['TEST33', '2'], ['TEST22', '1']]);
  await p.tap('#lseason');
  assert.deepEqual(await order(), [['TEST22', '4'], ['TEST33', '2']]);
});

test('the coach marks a drill, takes it back, and sets a level', async t => {
  const site = await app(t), p = await signedIn(t, site);
  const mark = '#pdrills tr:not(.group) button', marks = () => site.kept('practice/');
  await p.choose('#pwho', 'TEST22');
  await p.tap(mark); await p.says('#psay', 'marked for TEST22');
  assert.match(marks().join(), new RegExp(`^practice/TEST22/[a-z0-9-]+/c-${today()}$`));
  await p.tap(mark, 'Undo'); await p.says('#psay', 'mark removed');
  assert.deepEqual(marks(), []);
  await p.choose('#arows select', '2'); await p.says('#asay', 'TEST22 is now level 2');
  assert.deepEqual(site.kept('level/'), [`level/TEST22/2-${today()}`]);
  const player = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await player.go('/workout'); await player.says('#mlevel', 'Level 2');
});

test('a clip goes up, a player starts it, it locks, and only a privacy takedown removes it', async t => {
  const site = await app(t), p = await signedIn(t, site), dir = mkdtempSync(join(tmpdir(), 'regression-file-')), spot = '#examples [data-skill=move-1]';
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, codec] of [['hevc', 'hvc1'], ['good', 'avc1']]) writeFileSync(join(dir, `${name}.mov`), Buffer.from(await film(track('vide', codec), track('soun', 'mp4a')).arrayBuffer()));
  const pick = async name => { await p.attach('#pick', join(dir, `${name}.mov`)); };
  await p.run(() => { HTMLInputElement.prototype.click = () => {}; }); // the phone's own file picker can't open here
  await p.tap(`${spot} button`, 'Add a clip');
  await pick('hevc'); await p.says('#roomsay', 'HEVC');
  assert.equal(await p.shows('#put'), false);
  await pick('good'); await p.says('#roomsay', '45 seconds');
  await p.tap('#put'); await p.says(spot, 'On the site now');
  assert.match(site.kept('examples/').join(), /^examples\/move-1\/[^/]+\.mp4$/);
  assert.equal(await p.shows(`${spot} button`), true);

  const player = await phone(t, site, { kept: { 'player-code': 'TEST22' } });
  await player.go('/videos');
  await player.until('the coach\'s clip to take the spot', () => document.querySelector('#moves button.watch')?.dataset.file);
  await player.tap('#moves button.watch'); await player.see('#screenbox video');
  await player.run(() => { document.querySelector('#screenbox video').dispatchEvent(new Event('play')); }); // the made-up clip has no picture to play
  await player.until('the start to be sent', () => JSON.parse(localStorage.getItem('to-send'))?.length === 0);

  await p.go('/coach'); await p.says(spot, 'Locked');
  const names = await p.run(s => [...document.querySelectorAll(`${s} button`)].map(b => b.textContent), spot);
  assert.deepEqual(names, ['Watch', 'Take down for privacy'], 'no Replace or Remove');
  await p.tap(`${spot} button`, 'Take down');
  await p.type('#taketype', 'something else'); await p.tap('#takego'); await p.says('#takesay', 'doesn\'t match');
  assert.equal(site.kept('examples/').length, 1);
  await p.type('#taketype', await p.run(s => document.querySelector(s).dataset.name, spot)); await p.tap('#takego');
  await p.says(spot, 'Taken down');
  assert.deepEqual([...site.kept('examples/'), ...site.kept('locked/'), ...site.kept('started/')], []);
});

test('homework shows up, and deleting takes two taps', async t => {
  const site = await app(t), at = `w3/TEST22/${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}-00000000`;
  site.files.set(`homework/${at}-pound`, 0); site.files.set(`videos/${at}.mp4`, 5);
  const p = await signedIn(t, site);
  await p.says('#list', 'TEST22'); await p.says('#list', 'Pound series');
  await p.tap('#list button', 'Delete video');
  assert.equal(site.kept('videos/').length, 1, 'one tap deletes nothing');
  await p.skip(5); await p.says('#list', 'Delete video'); // wait too long and it takes two taps again
  await p.tap('#list button', 'Delete video'); await p.tap('#list button', 'Tap again'); await p.until('only the entry to be left', () => document.querySelectorAll('#list button').length === 1);
  assert.deepEqual([site.kept('videos/').length, site.kept('homework/').length], [0, 1]);
  await two(p, '#list button', 'Delete entry'); await p.says('#list', 'Nothing sent');
  assert.deepEqual(site.kept(''), []);
});

test('deleting everything for a player leaves nothing of theirs, and everyone else\'s', async t => {
  const site = await app(t), at = '20270101T000000Z-00000000', all = c => [`homework/w1/${c}/${at}-pound`, `level/${c}/2-${today()}`, `practice/${c}/mikan/d-${today()}`, `videos/w1/${c}/${at}.mp4`];
  for (const k of [...all('TEST22'), ...all('TEST33')]) site.files.set(k, 0);
  const p = await signedIn(t, site);
  assert.equal(await p.shows('#pclear button'), false, 'not offered for the whole team');
  await p.choose('#pwho', 'TEST22'); await p.says('#pclearnote', 'homework and videos for good');
  await two(p, '#pclear button', 'Delete everything for TEST22');
  await p.says('#psay', 'Everything for TEST22 is deleted');
  assert.deepEqual(site.kept(''), all('TEST33').sort());
});
});
