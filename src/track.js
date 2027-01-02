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
  const same = (a, b) => a.skill === b.skill && a.kind === b.kind && a.day === b.day && a.clip === b.clip;
  let busy = false;
  const tracker = globalThis.tracker = {
    on: false,
    get code() { return load('player-code', ''); },
    async sign(code) { await post({ code }); save('player-code', code); save('to-send', []); },
    leave() { save('player-code', ''); save('to-send', []); },
    add(skill, kind, more) {
      if (!tracker.on || !tracker.code || !skill) return;
      const all = load('to-send', []), item = { skill, kind, day: today(), ...more };
      if (!all.some(x => same(x, item))) save('to-send', [...all, item].slice(-200));
      tracker.flush();
    },
    waiting: () => load('to-send', []),
    watched: () => post({ code: tracker.code }, 'watched'),
    assigned: () => post({ code: tracker.code, day: today() }, 'assigned'),
    async flush() {
      if (busy || !tracker.on || !tracker.code) return;
      busy = true;
      try {
        for (let some; (some = load('to-send', []).slice(0, 40)).length;) {
          await post({ code: tracker.code, items: some });
          save('to-send', load('to-send', []).filter(x => !some.some(y => same(x, y))));
        }
      } catch { /* still on the phone, for next time */ }
      busy = false;
    },
  };
  tracker.ready = fetch('/api/practice').then(r => r.json()).then(r => { tracker.on = r.on === true; tracker.flush(); })
    .catch(() => { tracker.on = !!tracker.code; }); // no signal: a saved code means Coach is keeping track, so drills wait here
  addEventListener('online', () => tracker.flush());
}
