// Every page, on every size of screen, with a weak signal, no signal and no scripts
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { AT_ONCE, app, phone } from './browser.mjs';

// Whatever the build makes, so a new page is covered the day it's added
const PAGES = readdirSync(new URL('../dist/', import.meta.url)).filter(f => f.endsWith('.html') && f !== 'coach.html').map(f => f === 'index.html' ? '/' : `/${f.slice(0, -5)}`);

describe('pages', AT_ONCE, () => {
test('every page opens, fits every screen and has buttons big enough to press', async t => {
  const site = await app(t), p = await phone(t, site);
  assert.ok(PAGES.length >= 9 && PAGES.includes('/workout'), PAGES.join());
  for (const path of PAGES) {
    await p.go(path);
    await p.see('h1');
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
      await p.size(w, h);
      const over = await p.run(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `${path} scrolls sideways by ${over}px at ${w}x${h}`);
    }
    await p.size(390, 844);
    const small = await p.run(() => [...document.querySelectorAll('button,.btn,nav a')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => [e.textContent.trim() || e.getAttribute('aria-label'), e.getBoundingClientRect()]).filter(([, r]) => r.height < 44 || r.width < 44).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`));
    assert.deepEqual(small, [], `${path} has buttons under 44px`);
  }
});

test('pages hold still while they load on a weak signal', async t => {
  const site = await app(t), coded = { 'player-code': 'TEST22', favorites: ['move-1', 'mikan'] };
  await Promise.all([['/'], ['/dribbling'], ['/shooting'], ['/workout'], ['/videos'], ['/workout', coded], ['/videos', coded]].map(async ([path, kept]) => {
    // How much words shift when the site's fonts arrive depends on the fonts each device has, so this leaves that out
    const p = await phone(t, site, { kept, slow: true, ownFont: true });
    await p.go(path);
    if (path === '/workout' || path === '/videos') await p.until(`${path} to hear back`, () => tracker.ready.then(() => true));
    if (path === '/workout' && kept) await p.says('#mfoot', 'done this week');
    await p.run(() => document.fonts.ready.then(() => new Promise(r => { setTimeout(r, 300); })));
    const { score, moved } = await p.run(() => jumps);
    assert.ok(score <= 0.1, `${path}${kept ? ' with a code' : ''} jumped ${score.toFixed(3)}. The most is 0.1. What moved: ${[...new Set(moved)].join(', ')}`);
  }));
});

test('after one visit, every page opens with no signal, and the coach page doesn\'t', async t => {
  const site = await app(t), p = await phone(t, site);
  await p.go('/');
  await p.until('the phone to keep its copy', () => navigator.serviceWorker.ready.then(r => r.active?.state === 'activated'));
  const title = {};
  for (const path of PAGES) { await p.go(path); title[path] = await p.text('h1'); }
  await site.down();
  for (const path of PAGES) { assert.equal(await p.go(path), undefined, `${path} opens with no signal`); assert.equal(await p.text('h1'), title[path], path); }
  assert.ok(await p.go('/coach'), 'the coach page is never kept on a phone');
  await p.go('/workout');
  await p.signal(false);
  await p.tap('#drills button.watch');
  await p.says('#screenbox', 'Videos need a signal');
});

test('with scripts turned off, no button is left that does nothing', async t => {
  const site = await app(t), p = await phone(t, site, { scripts: false });
  await p.go('/workout');
  for (const id of ['#begin', '#wpick', '#wtrack', '#mine', '#wmine']) assert.equal(await p.shows(id), false, id);
  assert.ok(await p.shows('#drills'), 'the steps still show');
  await p.go('/dribbling');
  assert.equal(await p.shows('#start'), false);
  assert.ok(await p.shows('#audio'), 'the phone\'s own player takes over');
});

test('the home page helps put the site on a phone', async t => {
  const site = await app(t), iphone = await phone(t, site, { agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1' });
  await iphone.go('/');
  await iphone.says('#installsteps', 'Add to Home Screen');
  const android = await phone(t, site);
  await android.go('/');
  await android.run(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; }; e.userChoice = Promise.resolve({}); dispatchEvent(e); });
  await android.tap('#installgo');
  await android.gone('#install');
  assert.equal(await android.run(() => window.asked), true);
});

test('the first press of Tab offers a way past the menu', async t => {
  const site = await app(t), p = await phone(t, site, { width: 1280, height: 800 });
  for (const path of PAGES.filter(x => x !== '/style')) {
    await p.go(path);
    await p.key('Tab', 9);
    assert.ok(await p.run(() => document.activeElement.matches('.skip') && document.activeElement.getBoundingClientRect().top >= 0), path);
  }
});
});
