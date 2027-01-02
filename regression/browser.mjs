// Opens the real site in a real Chrome and uses it the way a person does. No packages: Node talks to Chrome over its own
// debugging connection. Every test gets its own copy of the site, its own made-up bucket and its own clean phone.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after } from 'node:test';
import { createHomework } from '../homework.mjs';
import { makeServer } from '../server.mjs';
import { ENV, fakeBucket, listen } from '../fake-bucket.mjs';

export const PASSWORD = ENV.COACH_PASSWORD;
export const AT_ONCE = { concurrency: availableParallelism() >= 8 ? 3 : 1 }; // three groups already run side by side
const WAIT = 20000, SHOTS = fileURLToPath(new URL('failed/', import.meta.url));
const sleep = ms => new Promise(r => { setTimeout(r, ms); });

/* ---------- the site ---------- */
// TEST22 may send videos, TEST33 may not. down() is a lost signal or a restart, and up() brings back the same site.
export async function app(t, env = {}) {
  const bucket = await fakeBucket(t), homework = createHomework({ ...ENV, ...bucket.env, ...env });
  let server = makeServer(homework);
  const base = await listen(server), port = +new URL(base).port;
  const down = () => new Promise(r => { server.close(r); server.closeAllConnections(); });
  t.after(down);
  return { base, files: bucket.files, kept: start => [...bucket.files.keys()].filter(k => k.startsWith(start)).sort(), down, async up() { server = makeServer(homework); await listen(server, port); } };
}

/* ---------- Chrome ---------- */
const PLACES = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
let chrome;
async function launch() {
  const path = PLACES.find(p => p && existsSync(p));
  if (!path) throw Error('These tests need Chrome. Install it, or put its full path in CHROME.');
  const home = mkdtempSync(join(tmpdir(), 'regression-'));
  const child = spawn(path, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-extensions', '--mute-audio', '--disable-dev-shm-usage',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost', // nothing leaves this computer
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ended = new Promise(r => { child.once('exit', r); });
  const address = await new Promise((ok, no) => {
    let said = '';
    child.once('error', no);
    child.once('exit', () => no(Error(`Chrome closed right away. It said:\n${said}`)));
    child.stderr.on('data', d => { said += d; const m = /DevTools listening on (ws:\S+)/.exec(said); if (m) ok(m[1]); });
  });
  const ws = new WebSocket(address), waiting = new Map(), hear = new Map();
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(Error('Chrome didn\'t answer')); });
  let last = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return hear.get(m.sessionId)?.(m.method, m.params);
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w.no(Error(`${w.method}: ${m.error.message}`)); else w.ok(m.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++last, { ok, no, method }); ws.send(JSON.stringify({ id: last, method, params, sessionId })); });
  return { send, hear, async close() { await send('Browser.close').catch(() => {}); await ended; rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } };
}
after(async () => (await chrome)?.close());

// Runs in the page before the site's own scripts. skip(95) moves the clock ahead, so a 95-second drill takes no time.
// Waits of 4 seconds or more end only when a test skips ahead, so a slow computer can't run one out by accident.
function clock() {
  const now = Date.now.bind(Date), set = setTimeout.bind(window), clear = clearTimeout.bind(window), long = new Map();
  let ahead = 0, none = 0; // below zero, so they never match a real timer's number
  Date.now = () => now() + ahead;
  window.setTimeout = (f, ms = 0, ...a) => {
    if (ms < 4000) return set(f, ms, ...a);
    const id = --none;
    long.set(id, { at: Date.now() + ms, run: () => { long.delete(id); f(...a); } });
    return id;
  };
  window.clearTimeout = id => { if (!long.delete(id)) clear(id); };
  window.skip = s => { ahead += s * 1000; for (const x of [...long.values()]) if (x.at <= Date.now()) x.run(); };
  window.jumps = { score: 0, moved: [] };
  new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) { jumps.score += e.value; jumps.moved.push(...e.sources.map(s => s.node?.id || s.node?.className || s.node?.nodeName)); } }).observe({ type: 'layout-shift', buffered: true });
}

/* ---------- one person's phone ---------- */
// kept is what this phone saved on an earlier visit. slow is a weak signal. ownFont leaves out the site's fonts. A script error anywhere fails the test.
export async function phone(t, site, { width = 390, height = 844, kept, scripts = true, agent, slow, ownFont } = {}) {
  const { send, hear } = await (chrome ??= launch());
  const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), call = (method, params) => send(method, params, sessionId);
  const errors = [], stubs = new Map();
  let loaded = () => {};
  hear.set(sessionId, (method, p) => {
    if (method === 'Page.loadEventFired') loaded();
    if (method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
    if (method === 'Log.entryAdded' && p.entry.source === 'security') errors.push(p.entry.text);
    if (method === 'Fetch.requestPaused') {
      const { status, body } = stubs.get(new URL(p.request.url).pathname);
      call('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: status, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from(JSON.stringify(body)).toString('base64') }).catch(() => { /* the page moved on */ });
    }
  });
  const size = (w, h) => call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 1000 });
  await Promise.all([...['Page', 'Runtime', 'Log', 'Network', 'DOM'].map(d => call(`${d}.enable`)), size(width, height), call('Page.addScriptToEvaluateOnNewDocument', { source: `(${clock})()` })]);
  if (kept) await call('Page.addScriptToEvaluateOnNewDocument', { source: `if (!sessionStorage.getItem('was-here')) { sessionStorage.setItem('was-here', 1); for (const [k, v] of Object.entries(${JSON.stringify(kept)})) localStorage.setItem(k, JSON.stringify(v)); }` });
  if (agent) await call('Emulation.setUserAgentOverride', { userAgent: agent });
  if (!scripts) await call('Emulation.setScriptExecutionDisabled', { value: true });
  if (ownFont) await call('Network.setBlockedURLs', { urls: ['*.woff2'] });
  if (slow) await call('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });

  const p = {
    size,
    async go(path) {
      const load = new Promise(r => { loaded = r; }), { errorText } = await call('Page.navigate', { url: path.startsWith('http') ? path : site.base + path });
      if (errorText) return errorText;
      let late;
      await Promise.race([load, new Promise((_, no) => { late = setTimeout(() => no(Error(`${path} didn't finish loading`)), 30000); })]).finally(() => clearTimeout(late));
    },
    async run(f, ...a) { // runs a function inside the page
      const r = await call('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    // Keeps asking until the answer is yes, so nothing here depends on how fast the computer is
    async until(what, f, ...a) {
      const end = Date.now() + WAIT;
      let last;
      for (;;) {
        try { last = await p.run(f, ...a); if (last) return last; } catch (e) { last = e.message; }
        if (Date.now() > end) break;
        await sleep(40);
      }
      mkdirSync(SHOTS, { recursive: true });
      const shot = join(SHOTS, `${what.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.png`), pic = await call('Page.captureScreenshot').catch(() => null);
      if (pic) writeFileSync(shot, Buffer.from(pic.data, 'base64'));
      throw Error(`Waited ${WAIT / 1000} seconds for: ${what}. Last answer: ${JSON.stringify(last)}.${pic ? ` Screenshot: ${shot}` : ''}`);
    },
    shows: sel => p.run(s => [...document.querySelectorAll(s)].some(e => e.checkVisibility({ visibilityProperty: true })), sel),
    see: sel => p.until(`${sel} to show`, s => [...document.querySelectorAll(s)].some(e => e.checkVisibility({ visibilityProperty: true })), sel),
    gone: sel => p.until(`${sel} to go away`, s => ![...document.querySelectorAll(s)].some(e => e.checkVisibility({ visibilityProperty: true })), sel),
    says: (sel, words) => p.until(`${sel} to say "${words}"`, (s, w) => { const t = document.querySelector(s)?.innerText.replace(/\s+/g, ' ') || ''; return t.includes(w) || (console.debug(t), false); }, sel, words),
    text: sel => p.run(s => document.querySelector(s).innerText.replace(/\s+/g, ' ').trim(), sel),
    count: sel => p.run(s => document.querySelectorAll(s).length, sel),
    // A real press in the middle of the first one showing, once it holds still. If something covers it, a person couldn't press it either.
    async tap(sel, words = '') {
      const spot = await p.until(`${sel} ${words} to be ready to press`, async (s, w) => {
        const e = [...document.querySelectorAll(s)].find(x => x.checkVisibility({ visibilityProperty: true }) && x.textContent.includes(w) && !x.disabled);
        if (!e) return null;
        e.scrollIntoView({ block: 'center', behavior: 'instant' });
        const place = () => { const { left, top, width, height } = e.getBoundingClientRect(); return [left, top, width, height].join(); }, was = place();
        await new Promise(f => { requestAnimationFrame(() => requestAnimationFrame(f)); });
        if (place() !== was) return null;
        const r = e.getBoundingClientRect(), at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, top = document.elementFromPoint(at.x, at.y);
        return top && (e.contains(top) || top.contains(e) && top.matches('label')) ? at : null;
      }, sel, words);
      for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, ...spot, button: 'left', clickCount: 1 });
    },
    async type(sel, text) { await p.tap(sel); await p.run(s => document.querySelector(s).select(), sel); await call('Input.insertText', { text }); },
    async key(key, code) { for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); },
    choose: (sel, value) => p.run((s, v) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, sel, value),
    async attach(sel, file) { const { root } = await call('DOM.getDocument'), { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await call('DOM.setFileInputFiles', { nodeId, files: [file] }); },
    skip: s => p.run(n => window.skip(n), s),
    saved: key => p.run(k => JSON.parse(localStorage.getItem(k)), key),
    signal: on => call('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
    // Gives one address a made-up answer, or the real one again
    async answer(path, status, body) {
      if (status) stubs.set(path, { status, body }); else stubs.delete(path);
      await call(stubs.size ? 'Fetch.enable' : 'Fetch.disable', stubs.size ? { patterns: [...stubs.keys()].map(k => ({ urlPattern: `*${k}` })) } : {});
    },
  };
  t.after(async () => {
    hear.delete(sessionId);
    await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
    if (errors.length) throw Error(`The page had a script error: ${errors.join('\n')}`);
  });
  return p;
}
export const today = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
