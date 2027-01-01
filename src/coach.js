{
  const $ = id => document.getElementById(id), make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let data, week;
  async function ask(path, body) {
    const res = await fetch(path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const r = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== '/api/coach/sign-in') door(true);
    if (!res.ok) throw Error(r.error || 'That didn\'t work. Try again.');
    return r;
  }
  const tell = text => { $('say').textContent = text; };
  const door = shut => { $('signin').hidden = !shut; $('board').hidden = $('out').hidden = shut; };

  function draw() {
    const of = (code, w) => data.entries.filter(e => e.code === code && e.week === w);
    const weeks = Array.from({ length: data.weeks }, (_, i) => i + 1);
    const pick = w => () => { week = w; draw(); };
    $('sum').textContent = `Workouts sent by each player. The goal is ${data.goal} a week.`;
    $('head').replaceChildren(make('tr', {}, make('th', { textContent: 'Code' }), ...weeks.map(w => { const b = make('button', { textContent: w, onclick: pick(w) }); b.setAttribute('aria-pressed', w === week); b.setAttribute('aria-label', `Show week ${w}`); return make('th', {}, b); })));
    $('rows').replaceChildren(...data.players.map(p => make('tr', {}, make('th', { textContent: p.code }), ...weeks.map(w => {
      const n = of(p.code, w).length;
      const b = make('button', { textContent: n, className: n >= data.goal ? 'full' : n ? '' : 'none', onclick: pick(w) });
      b.setAttribute('aria-label', `${p.code}, week ${w}: ${n} workouts`);
      return make('td', {}, b);
    }))));
    $('weekname').textContent = `Week ${week}`;
    const rows = data.entries.filter(e => e.week === week);
    $('list').replaceChildren(...(rows.length ? rows.map(row) : [make('li', { textContent: 'Nothing sent for this week yet.' })]));
    const film = data.players.filter(p => p.video).length;
    $('keep').textContent = `Videos are deleted after ${data.videoDays} days. ${film} of ${data.players.length} players have permission to send one.`;
  }
  function row(e) {
    const label = id => data.did.find(d => d.id === id)?.text || id;
    const acts = make('div', { className: 'acts' });
    if (e.video) acts.append(make('button', { className: 'watch', textContent: 'Watch', onclick: () => watch(e) }), sure('Delete video', () => gone(e, 'video')));
    acts.append(sure('Delete entry', () => gone(e, 'entry')));
    return make('li', {}, make('div', {}, make('b', { textContent: e.code }), ` ${new Date(e.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`, make('small', { textContent: e.did.map(label).join(', ') })), acts);
  }
  // Deleting takes two taps, because it can't be undone
  function sure(text, go) {
    const b = make('button', { textContent: text });
    let armed;
    b.onclick = () => {
      if (armed) { clearTimeout(armed); armed = 0; b.disabled = true; return go(); }
      b.textContent = 'Tap again to delete';
      armed = setTimeout(() => { armed = 0; b.textContent = text; }, 4000);
    };
    return b;
  }
  async function gone(e, what) { try { await ask('/api/coach/delete', { id: e.id, what }); await open(); } catch (x) { tell(x.message); draw(); } }
  async function watch(e) {
    try {
      const { url } = await ask('/api/coach/video', { id: e.id });
      $('name').textContent = `${e.code}, week ${e.week}`;
      $('player').src = $('save').href = url;
      $('screen').showModal();
    } catch (x) { tell(x.message); }
  }
  async function open() {
    data = await ask('/api/coach');
    week ||= data.entries[0]?.week || 1;
    tell(''); door(false); draw();
  }

  $('signin').addEventListener('submit', async e => {
    e.preventDefault();
    try { await ask('/api/coach/sign-in', { password: $('password').value }); $('password').value = ''; await open(); } catch (x) { tell(x.message); }
  });
  $('out').addEventListener('click', async () => { await ask('/api/coach/sign-out', {}).catch(() => {}); data = null; $('rows').replaceChildren(); $('list').replaceChildren(); door(true); });
  $('close').addEventListener('click', () => $('screen').close());
  $('screen').addEventListener('close', () => { $('player').removeAttribute('src'); $('player').load(); });
  open().catch(x => { if ($('signin').hidden) tell(x.message); });
}
