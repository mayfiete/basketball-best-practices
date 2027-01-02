{
  // Tells Coach which drills were done and which videos were watched, once a player has put their code in.
  // No signal? It waits on this phone and goes the next time.
  const load = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing */ } };
  const today = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
  const post = async (body, to = 'practice') => {
    // No answer isn't a no. Sending the same thing twice is safe here, because each record is saved once a day.
    const r = await fetch(`/api/${to}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw Error('No answer came back. Check your signal, then try again.'); });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(Error(d.error || 'That didn\'t go through. Try again in a minute.'), { status: r.status });
    return d;
  };
  // Each thing waiting carries its player's code, so a shared phone never mixes players up or loses one's practice
  const queue = () => load('to-send', []), same = (a, b) => ['code', 'skill', 'kind', 'day', 'clip'].every(k => a[k] === b[k]);
  if (queue().some(x => !x.code)) save('to-send', queue().map(x => ({ code: load('player-code', ''), ...x })).filter(x => x.code)); // from before they did

  // A phone can say it's online a few seconds before it is. So whatever got no answer is tried again after 5 seconds,
  // then 15, then 30, then every minute, and right away when the signal or the player comes back.
  const WAITS = [5, 15, 30, 60], jobs = new Set(), refused = new Set();
  let turn = 0, timer = 0, going;
  const again = () => { clearTimeout(timer); timer = 0; const now = [...jobs]; jobs.clear(); for (const job of now) job(); };
  const back = () => { turn = 0; again(); };
  async function send() {
    try {
      for (let one; (one = queue().find(x => !refused.has(x.code)));) {
        const { code } = one, some = queue().filter(x => x.code === code).slice(0, 40);
        try { await post({ code, items: some.map(({ code: _, ...x }) => x) }); } catch (x) {
          if (x.status !== 400) throw x;
          refused.add(code); // off Coach's list, so leave it and send the others
          continue;
        }
        save('to-send', queue().filter(x => !some.some(y => same(x, y))));
      }
      turn = 0;
    } catch (x) { if (tracker.lost(x)) tracker.soon(tracker.flush); /* still on the phone */ }
  }
  const tracker = globalThis.tracker = {
    on: false,
    get code() { return load('player-code', ''); },
    async sign(code) { await post({ code }); save('player-code', code); },
    leave() { save('player-code', ''); }, // what's waiting stays, and still goes to the right player
    add(skill, kind, more) {
      if (!tracker.on || !tracker.code || !skill) return;
      const all = queue(), item = { code: tracker.code, skill, kind, day: today(), ...more };
      if (!all.some(x => same(x, item))) save('to-send', [...all, item].slice(-200));
      tracker.flush();
    },
    waiting: (code = tracker.code) => queue().filter(x => x.code === code),
    lost: x => !x.status || x.status === 429 || x.status >= 500, // no answer or not now, which isn't a no
    soon(job) { jobs.add(job); timer ||= setTimeout(again, WAITS[Math.min(turn++, WAITS.length - 1)] * 1000); },
    watched: () => post({ code: tracker.code }, 'watched'),
    assigned: () => post({ code: tracker.code, day: today() }, 'assigned'),
    flush: () => tracker.on && queue().length ? going ||= send().finally(() => { going = null; }) : Promise.resolve(),
  };
  tracker.ready = fetch('/api/practice').then(r => { if (!r.ok) throw Error('not now'); return r.json(); }).then(r => { tracker.on = r.on === true; })
    .catch(() => { tracker.on = !!tracker.code || queue().length > 0; }) // no signal, or the site is restarting: a saved code means Coach is keeping track, so drills wait here
    .then(() => { tracker.flush(); });
  addEventListener('online', back);
  addEventListener('visibilitychange', () => document.hidden || back());
}
