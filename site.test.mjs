import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync, statSync } from 'node:fs';
import { endHand, readVideo } from './build.mjs';
import { createHomework } from './homework.mjs';
import { win32 } from 'node:path';
import { fileFor, makeServer } from './server.mjs';

const server = makeServer(createHomework({}));

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const drills = JSON.parse(read('content/drills.json')), rec = JSON.parse(read('content/recording.json')), html = read('dist/dribbling.html');
const NAMES = ['dribbling', 'shooting', 'passing', 'defense', 'cardio'], pages = Object.fromEntries(['index', 'videos', 'workout', 'inspiration', ...NAMES].map(n => [n, read(`dist/${n}.html`)]));

test('every sequence on the page matches drills.json', () => {
  for (const b of drills.blocks) for (const [i, s] of (b.sets || []).entries()) {
    const li = html.match(new RegExp(`<li id="${b.id}-${i + 1}">(.*?)</li>`))?.[1];
    assert.ok(li, `${b.id}-${i + 1} is on the page`);
    const shown = [...li.matchAll(/<i class="m\d">(\d)<\/i>/g)].map(m => +m[1]);
    const same = s.cones?.every(c => `${c}` === `${s.cones[0]}`);
    assert.deepEqual(shown, s.loop || s.seq || (same ? s.cones[0] : s.cones.flat()));
    assert.ok(li.includes(s.start === 'R' ? 'Right hand' : 'Left hand'));
    const side = s.say.match(/Finish on the (right|left)/)?.[1] || s.go?.match(/(Right|Left) side/)?.[1].toLowerCase();
    if (side) assert.ok(li.toLowerCase().includes(`${side} side layup`), `${b.id}-${i + 1} layup side`);
  }
});

test('every move has steps, and every dribbling drill has reps and steps', () => {
  const { moves } = JSON.parse(read('content/dribbling.json')), { groups } = JSON.parse(read('content/practice.json'));
  assert.deepEqual(moves.flatMap(m => m.nums).sort(), Object.keys(drills.moves).map(Number));
  for (const m of moves) assert.ok(m.how.length && m.fix, m.name);
  for (const d of groups.flatMap(g => g.drills)) assert.ok(d.dose && Array.isArray(d.how) && d.how.length, d.id);
});

test('the built-out skill pages have their steps, misses, pictures and sources', () => {
  for (const n of NAMES.slice(1)) {
    const s = JSON.parse(read(`content/${n}.json`)), p = pages[n].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c));
    assert.ok(p.includes(`${s.cuesTitle}</h2>`) && p.includes('class="hands"'), n);
    for (const x of s.steps) assert.ok(x.how.length && x.fix && p.includes(`${x.name}</h3>`), x.name);
    for (const x of s.misses) assert.ok(x.how && p.includes(`<h3>${x.name}</h3>`), x.name);
    for (const x of s.sources) assert.ok(p.includes(`href="${x.url}"`), x.label);
  }
  assert.ok(pages.shooting.indexOf('Keep your guide hand in</h2>') < pages.shooting.indexOf('id="steps"'));
  for (const s of ['call 911', 'Tell an adult right away']) assert.ok(pages.cardio.includes(s), s);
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

test('advanced drills are complete, and credit a source or say they are ours', () => {
  const adv = JSON.parse(read('content/advanced.json')), ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'ids on the page are unique');
  for (const l of adv.levels) {
    assert.ok(l.ready.length);
    for (const d of l.drills) {
      for (const k of ['how', 'cues', 'mistakes']) assert.ok(d[k].length, `${d.id} ${k}`);
      assert.ok(d.source ? adv.sources[d.source].url.startsWith('https://') : /\bour/i.test(d.credit), `${d.id} credit`);
      assert.ok(html.includes(`<h4>${d.name}</h4>`));
    }
  }
});

test('every skill has a video spot, and links are read correctly', () => {
  const videos = JSON.parse(read('content/videos.json'));
  const { videos: library, workout, ...rest } = pages, on = (...ps) => ps.flatMap(p => [...p.matchAll(/class="(?:soon|watch)" data-skill="([^"]+)"/g)].map(m => m[1])).sort();
  const once = on(...Object.values(rest));
  assert.equal(new Set(once).size, once.length);
  assert.deepEqual([...new Set([...once, ...on(workout)])].sort(), Object.keys(videos).sort());
  assert.deepEqual(on(library), Object.keys(videos).sort(), 'the library has every video once');
  for (const [id, link] of Object.entries(videos)) if (readVideo(link || 'https://a.example/a.mp4').youtube) assert.match(library, new RegExp(`data-skill="${id}"[^>]* data-youtube="${readVideo(link).youtube}"`), id);
  for (const l of ['https://youtu.be/abcdefghijk?si=x', 'https://www.youtube.com/watch?v=abcdefghijk&t=3', 'https://youtube.com/shorts/abcdefghijk', 'https://m.youtube.com/watch?v=abcdefghijk']) assert.deepEqual(readVideo(l), { youtube: 'abcdefghijk' });
  assert.deepEqual(readVideo('https://clips.example.com/a%20b.mp4'), { file: 'https://clips.example.com/a%20b.mp4' });
  for (const l of ['crossover.mp4', 'https://youtube.com/@someone', 'http://example.com/a.mp4', 'javascript:alert(1)//.mp4', 'https://evil.example/youtu.be/abcdefghijk']) assert.throws(() => readVideo(l));
});

test('the inspiration videos play here, lead with Kobe and Steph, and never count as drills', () => {
  const { groups } = JSON.parse(read('content/inspiration.json')), page = pages.inspiration, all = groups.flatMap(g => g.videos);
  assert.deepEqual(groups.slice(0, 2).map(g => g.title), ['Kobe Bryant', 'Steph Curry']);
  for (const who of ['LeBron James', 'Michael Jordan', 'Luka Doncic']) assert.ok(all.some(v => v.name.startsWith(who)), who);
  const ids = all.map(v => readVideo(v.link).youtube);
  assert.equal(new Set(ids).size, ids.length);
  ids.forEach((id, i) => assert.ok(page.includes(`data-youtube="${id}"`) && all[i].why && all[i].length, all[i].name));
  assert.ok(!/class="[^"]*" data-skill=/.test(page) && page.includes(' data-start="136"'));
  assert.ok(pages.index.includes('<a class="btn" href="/inspiration">'));
  assert.ok(pages.videos.includes('<a class="btn" href="/inspiration">'));
});

test('each workout is 30 minutes, goes around every skill twice, and needs only one player', () => {
  const w = JSON.parse(read('content/workout.json')), by = Object.fromEntries(w.drills.map(d => [d.id, d])), s = w.seconds;
  assert.equal(s.warm + s.water + s.cool + 12 * (s.ready + s.work), 30 * 60);
  for (const m of w.mixes) {
    assert.deepEqual(m.map(id => by[id].skill), [...w.order, ...w.order]);
    assert.equal(new Set(m).size, 12);
  }
  assert.deepEqual([...new Set(w.mixes.flat())].sort(), w.drills.filter(d => !d.extra).map(d => d.id).sort(), 'every drill gets used');
  for (const d of w.drills) {
    assert.ok(d.how.length && d.goal && pages.workout.includes(`id="w-${d.id}"`), d.id);
    assert.doesNotMatch([d.goal, ...d.how].join(' '), /partner|in pairs|teammate|coach|two balls|cones?\b/i, d.id);
  }
});

test('no em-dashes on any page', () => { for (const [n, p] of Object.entries(pages)) assert.ok(!p.includes('\u2014'), n); });

test('home links to every skill page, and every link between pages goes somewhere', () => {
  for (const n of NAMES) assert.ok(pages.index.includes(`<li><a href="/${n}">`), n);
  for (const [name, p] of Object.entries(pages)) {
    const ids = [...p.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, `ids on ${name} are unique`);
    for (const [, to] of p.matchAll(/<a [^>]*?href="([^"]+)"/g)) {
      if (/^(https:|media\/)/.test(to)) continue;
      const [, page, hash] = to.match(/^\/(\w*)#(.+)$/) || [];
      if (hash) { assert.ok(pages[page || 'index']?.includes(` id="${hash}"`), `${name} links to ${to}`); continue; }
      assert.ok(['/', '/videos', '/workout', '/inspiration'].includes(to) || NAMES.includes(to.slice(1)) || (to[0] === '#' && ids.includes(to.slice(1))), `${name} links to ${to}`);
    }
  }
});

test('the menu has the same five links on every page, and shows where you are', () => {
  for (const [name, p] of Object.entries(pages)) {
    const menu = p.match(/<nav class="menu" aria-label="Site">(.*?)<\/nav>/)[1], links = [...menu.matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)</g)];
    assert.deepEqual(links.map(l => l[3]), ['Home', 'Workout', 'Skills', 'Videos', 'Rules'], name);
    assert.deepEqual(links.filter(l => l[2]).map(l => l[3]), [{ index: 'Home', workout: 'Workout', videos: 'Videos', inspiration: 'Videos' }[name] || 'Skills'], name);
    assert.equal(p.includes('aria-label="Skills"'), NAMES.includes(name), `${name}: the skill row is only on skill pages`);
  }
});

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

test('addresses lead to the right file on Windows too, and never outside dist', () => {
  const win = url => fileFor(url, 'C:\\Repositories\\site\\dist\\', win32);
  assert.equal(win('/'), 'C:\\Repositories\\site\\dist\\index.html');
  assert.equal(win('/style'), 'C:\\Repositories\\site\\dist\\style.html');
  assert.equal(win('/media/a.mp3'), 'C:\\Repositories\\site\\dist\\media\\a.mp3');
  for (const u of ['/..%5c..%5cpackage.json', '/a/..%5c..%5c..%5cx.html']) assert.equal(win(u), null, u);
  assert.equal(win('/%2e%2e/package.json'), 'C:\\Repositories\\site\\dist\\package.json'); // the .. goes nowhere
  assert.equal(win('/%zz'), null);
});

test('pages are small, and only what was built is served', async t => {
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`, page = await fetch(`${base}/dribbling`, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(page.headers.get('content-encoding'), 'gzip');
  assert.ok(Number(page.headers.get('content-length')) < 30000);
  assert.equal(await page.text(), html);
  assert.equal(await (await fetch(base)).text(), pages.index);
  for (const n of ['videos', 'workout', 'inspiration', ...NAMES]) assert.equal(await (await fetch(`${base}/${n}`)).text(), pages[n], n);
  assert.match(await (await fetch(`${base}/style`)).text(), /How this site looks/);
  for (const p of ['/coach', '/README', '/program/', '/content/rules.json', '/build.mjs']) assert.equal((await fetch(base + p)).status, 404, p);
});

test('The team rules are on the home page, in order', () => {
  const home = read('dist/index.html'), at = JSON.parse(read('content/rules.json')).promise.map(r => home.indexOf(r.replaceAll("'", '&#39;')));
  assert.equal(at.length, 5);
  assert.ok(at.every((x, i) => x > (i ? at[i - 1] : 0)));
  assert.ok(!home.includes('Coach is writing these'));
});

test('every page can be used by keyboard, and every field has a label', () => {
  for (const [name, p] of Object.entries({ ...pages, coach: read('dist/coach.html') })) {
    if (name !== 'coach') {
      const to = p.match(/<a class="skip" href="#([^"]+)"/)?.[1];
      assert.ok(to && p.includes(` id="${to}"`), `${name} has a way past the menu`);
    }
    for (const [tag, id] of p.matchAll(/<(?:input|select)[^>]*? id="([^"]+)"[^>]*>/g)) {
      if (/ hidden/.test(tag)) continue;
      assert.ok(p.includes(`for="${id}"`) || / aria-label=/.test(tag) || new RegExp(`<label[^>]*><input[^>]* id="${id}"`).test(p), `${id} on ${name} has a label`);
    }
  }
  for (const p of ['workout', 'videos']) assert.match(pages[p], /id="wcode"[^>]*aria-describedby="wcodesay"/, p);
  assert.match(read('dist/coach.html'), /id="password"[^>]*aria-describedby="say"/);
  assert.match(read('dist/coach.html'), /<button id="peek" type="button" aria-controls="password">Show password</, 'showing the password never sends the form');
});

test('nothing comes from another site until someone asks for it', () => {
  for (const [name, p] of Object.entries(pages)) assert.ok(!/<(script|img|iframe|link|audio|video)\b[^>]*(src|href)="(https?:)?\/\//.test(p), name);
});

// Runs the real service worker with a made-up network and cache
function worker() {
  const on = {}, kept = new Map(), old = new Set(['site-old', 'other']);
  const w = { net: async () => { throw TypeError('Failed to fetch'); }, kept, old };
  const g = {
    URL, Promise, Request: class { constructor(url, o) { this.url = url; Object.assign(this, o); } }, setTimeout: f => { setTimeout(f, 5); }, location: { origin: 'https://x' }, fetch: r => w.net(r),
    skipWaiting() {}, clients: { claim() {} }, addEventListener: (n, f) => { on[n] = f; },
    caches: { keys: async () => [...old], delete: async k => old.delete(k), open: async name => { old.add(name); return { addAll: async all => all.forEach(r => kept.set(r.url, `kept ${r.url}`)), match: async p => kept.get(p) }; } },
  };
  g.self = g;
  runInNewContext(read('dist/sw.js'), g);
  w.fire = async n => { let p; on[n]({ waitUntil: x => { p = x; } }); await p; };
  w.ask = (path, more) => { let p; on.fetch({ request: { url: new URL(path, 'https://x').href, method: 'GET', mode: 'navigate', ...more }, respondWith: x => { p = x; } }); return p; };
  return w;
}

test('pages open with no signal, and the newest page wins when there is one', async () => {
  const w = worker();
  await w.fire('install');
  for (const n of ['', 'videos', 'workout', ...NAMES]) assert.equal(await w.ask(`/${n}?x=1`), `kept /${n}`);
  assert.match(await w.ask('/fonts/barlow-latin-400-normal.woff2', { mode: 'cors' }), /^kept/);
  w.net = async () => ({ status: 200, fresh: true });
  assert.ok((await w.ask('/workout')).fresh);
  w.net = async () => ({ status: 502 });
  assert.equal(await w.ask('/workout'), 'kept /workout', 'a server that is restarting');
  w.net = () => new Promise(() => {});
  assert.equal(await w.ask('/workout'), 'kept /workout', 'a signal too weak to answer');
  await w.fire('activate');
  assert.ok(!w.old.has('site-old') && w.old.has('other'), 'only this site\'s old copies go');
});

test('the coach page, player records and recordings are never kept on the phone', async () => {
  const w = worker();
  await w.fire('install');
  for (const p of ['/coach', '/coach.js', '/api/coach', '/api/practice', `/media/${rec.audio}`, 'https://elsewhere.example/workout']) assert.equal(w.ask(p), undefined, p);
  assert.equal(w.ask('/workout', { method: 'POST' }), undefined);
  assert.ok(![...w.kept.keys()].some(k => /coach|api|media/.test(k)));
});

test('the site can go on a home screen', async t => {
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`, get = p => fetch(base + p), r = await get('/site.webmanifest'), m = await r.json();
  assert.equal(r.headers.get('content-type'), 'application/manifest+json');
  for (const i of [...m.icons, { src: '/icons/icon-180.png', sizes: '180x180' }]) {
    const png = Buffer.from(await (await get(i.src)).arrayBuffer());
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
  assert.equal((await get('/sw.js')).headers.get('cache-control'), 'no-cache');
  for (const [n, p] of Object.entries(pages)) assert.ok(p.includes('rel="manifest"') && p.includes('rel="apple-touch-icon"') && p.includes("register('/sw.js')"), n);
  assert.ok(!/manifest|sw\.js/.test(read('dist/coach.html')));
});

test('the leaderboard is only on the coach page, and its clips and favorites have what they need', () => {
  for (const [n, p] of Object.entries(pages)) assert.ok(!/commitment|Who's committing/.test(p), n);
  assert.match(read('dist/coach.html'), /Who's committing/);
  assert.match(read('dist/coach.js'), /function commitment/);
  for (const n of ['videos', 'workout', ...NAMES]) assert.ok(pages[n].indexOf('globalThis.favorites') < pages[n].indexOf('favorites.star('), n);
});

test('the menu and the player bar stay clear of a notch', () => {
  const css = read('src/style.css');
  for (const rule of [/\nnav\{[^}]*/, /\n#bar\{[^}]*/]) for (const side of ['left', 'right']) assert.ok(css.match(rule)[0].includes(`safe-area-inset-${side}`), `${rule} ${side}`);
});

// Runs the real tracker on a made-up phone. Time passes only when a test says so.
function phone(kept = {}) {
  const p = { kept: new Map(Object.entries(kept).map(([k, v]) => [k, JSON.stringify(v)])), on: {}, timers: [], sent: [], net: () => ({ on: true, ok: true }) };
  const g = {
    localStorage: { getItem: k => p.kept.get(k) ?? null, setItem: (k, v) => p.kept.set(k, v) }, addEventListener: (n, f) => { p.on[n] = f; }, document: { hidden: false },
    setTimeout: (f, ms) => p.timers.push({ f, ms }), clearTimeout() {}, Date, Error, Object, JSON, String,
    fetch: async (url, o) => {
      const body = o?.body && JSON.parse(o.body), r = await p.net(url, body);
      if (body && !r.status) p.sent.push(body);
      return { ok: !r.status, status: r.status || 200, json: async () => r };
    },
  };
  g.globalThis = g;
  runInNewContext(read('src/track.js'), g);
  return Object.assign(p, {
    tracker: g.tracker, waiting: () => JSON.parse(p.kept.get('to-send') || '[]'), settle: () => new Promise(r => { setImmediate(r); }),
    async tick() { const t = p.timers.shift(); t.f(); await p.settle(); return t.ms / 1000; },
  });
}
const dead = () => { throw TypeError('Failed to fetch'); };

test('a drill finished after opening the site with no signal still waits for Coach', async () => {
  for (const [code, want] of [['TEST22', 1], ['', 0]]) {
    const p = phone({ 'player-code': code });
    p.net = dead;
    await p.tracker.ready;
    p.tracker.add('mikan', 'd');
    assert.equal(p.waiting().length, want);
  }
});

test('a drill finished while the site is restarting waits too', async () => {
  const p = phone({ 'player-code': 'TEST22' });
  p.net = () => ({ status: 502, message: 'Application failed to respond' });
  await p.tracker.ready;
  p.tracker.add('mikan', 'd');
  assert.equal(p.waiting().length, 1);
});

test('a lost answer and a refusal read differently, and a lost one stays on the phone', async () => {
  const p = phone({ 'player-code': 'TEST22' });
  await p.tracker.ready;
  p.net = dead;
  await assert.rejects(p.tracker.assigned(), /No answer came back/);
  p.tracker.add('mikan', 'd');
  await p.tracker.flush();
  assert.equal(p.waiting().length, 1);
  p.net = () => ({ status: 400, error: 'That code isn\'t on the list.' });
  await assert.rejects(p.tracker.assigned(), /isn't on the list/);
});

test('a saved drill keeps trying until it gets through, even when the signal comes back late', async () => {
  const p = phone({ 'player-code': 'TEST22' });
  await p.tracker.ready;
  p.net = dead;
  p.tracker.add('mikan', 'd');
  await p.settle();
  p.on.online(); // the phone says it's online, and it isn't yet
  await p.settle();
  p.timers.splice(0, p.timers.length - 1);
  assert.deepEqual([await p.tick(), await p.tick(), await p.tick(), await p.tick(), await p.tick()], [5, 15, 30, 60, 60]);
  assert.equal(p.waiting().length, 1);
  p.net = () => ({ ok: true });
  await p.tick();
  assert.equal(p.waiting().length, 0);
  assert.equal(p.sent.length, 1);
  assert.equal(p.timers.length, 0, 'and then it stops');
});

test('a shared phone keeps each player\'s practice, and sends it to the right one', async () => {
  const p = phone({ 'player-code': 'TEST22', 'to-send': [{ skill: 'box-out', kind: 'v', day: '20270101' }] }); // saved by the site before codes were kept
  p.net = dead;
  await p.tracker.ready;
  p.tracker.add('mikan', 'd');
  p.tracker.leave();
  await p.settle();
  assert.equal(p.tracker.waiting('TEST22').length, 2, 'leaving loses nothing');
  p.net = () => ({ ok: true });
  await p.tracker.sign('TEST33');
  assert.equal(p.tracker.waiting().length, 0, 'the next player doesn\'t see it');
  p.tracker.add('superman', 'd');
  await p.tracker.flush();
  const items = code => p.sent.filter(b => b.code === code).flatMap(b => b.items || []).map(x => x.skill).sort();
  assert.deepEqual([items('TEST22'), items('TEST33')], [['box-out', 'mikan'], ['superman']]);
  assert.ok(p.sent.every(b => (b.items || []).every(x => !('code' in x))));
});

test('a code that Coach took off the list doesn\'t hold up anyone else', async () => {
  const p = phone({ 'player-code': 'TEST33', 'to-send': [{ code: 'GONE99', skill: 'mikan', kind: 'd', day: '20270101' }] });
  p.net = (url, b) => b?.code === 'GONE99' ? { status: 400, error: 'That code isn\'t on the list.' } : { on: true };
  await p.tracker.ready;
  p.tracker.add('superman', 'd');
  await p.tracker.flush();
  assert.deepEqual([p.tracker.waiting('GONE99').length, p.tracker.waiting().length, p.timers.length], [1, 0, 0]);
});

test('the beeps ask to play on a silenced iPhone, and wake up again after a call', () => {
  const session = { type: 'auto' }, made = [];
  class AudioContext { constructor() { this.state = 'suspended'; made.push(this); } async resume() { this.state = 'running'; } }
  const sound = runInNewContext(`${read('src/sound.js')}; makeSound()`, { navigator: { audioSession: session }, AudioContext });
  sound.wake();
  assert.deepEqual([session.type, made[0].state], ['playback', 'running']);
  made[0].state = 'interrupted'; // a call, or a locked screen
  sound.wake();
  assert.deepEqual([made.length, made[0].state], [1, 'running']);
  sound.toggle();
  assert.deepEqual([sound.on, session.type], [false, 'auto'], 'turned off, the phone\'s own music can play');
  sound.wake();
  assert.equal(session.type, 'auto');
  sound.toggle();
  sound.rest();
  assert.deepEqual([sound.on, session.type], [true, 'auto']);
  runInNewContext(`${read('src/sound.js')}; makeSound()`, { navigator: {} }).wake(); // an older phone just has no beeps
  assert.match(read('src/workout.js'), /if \(on\) \{ sound\.wake\(\);/, 'every start and resume wakes the sound');
  assert.match(pages.workout, /function makeSound/);
});

test('pages start out the right shape, so nothing jumps while they load', () => {
  for (const [n, page] of Object.entries(pages)) {
    const head = page.slice(0, page.indexOf('</head>')), script = head.match(/<script>(document\.documentElement[^<]*)<\/script>/)?.[1];
    assert.ok(script, `${n} sets its shape in the head`);
    for (const [saved, want] of [['"TEST22"', ['js', 'coded']], ['""', ['js']], [null, ['js']], ['not json', ['js']]]) {
      const got = [];
      runInNewContext(script, { document: { documentElement: { classList: { add: c => got.push(c) } } }, localStorage: { getItem: () => saved } });
      assert.deepEqual(got, want, `${n} with ${saved}`);
    }
  }
  for (const n of ['workout', 'videos']) assert.match(pages[n], /<div id="wtrack" class="wait">/, `${n} holds a place for the code box`);
  assert.equal(pages.workout.match(/<li aria-hidden="true">/g).length, 6, 'and for the week\'s six drills');
});
