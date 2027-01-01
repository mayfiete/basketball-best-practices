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
  const door = shut => { $('signin').hidden = !shut; $('examples').hidden = $('out').hidden = shut; $('board').hidden = shut || !data.on; if (shut && $('room').open) $('room').close(); };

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
      play(`${e.code}, week ${e.week}`, url);
    } catch (x) { tell(x.message); }
  }
  function play(name, url) {
    $('name').textContent = name;
    $('player').src = $('save').href = url;
    $('screen').showModal();
  }
  async function open() {
    data = await ask('/api/coach');
    week ||= data.entries?.[0]?.week || 1;
    tell(''); door(false); spots();
    if (data.on) draw();
  }

  /* ---------- example videos ---------- */
  let spot, clip, going, news = {}; // the skill being filmed, its checked clip, the upload under way, and the last word on a skill
  const day = id => new Date(id.replace(/^(....)(..)(..)T(..)(..)(..)Z.*$/, '$1-$2-$3T$4:$5:$6Z')).toLocaleDateString([], { month: 'short', day: 'numeric' });
  function spots() {
    const all = [...document.querySelectorAll('#examples [data-skill]')], has = li => data.clips[li.dataset.skill] || 'link' in li.dataset;
    $('count').textContent = `${all.filter(has).length} of ${all.length} skills have a video.`;
    for (const li of all) {
      const { skill, name } = li.dataset, id = data.clips[skill];
      const choose = make('button', { textContent: id ? 'Replace' : 'Add a clip', onclick: () => { spot = li.dataset; $('pick').value = ''; $('pick').click(); } });
      choose.setAttribute('aria-label', `${id ? 'Replace the clip for' : 'Add a clip for'} ${name}`);
      const acts = make('div', { className: 'acts' }, choose);
      if (id) acts.prepend(make('button', { className: 'watch', textContent: 'Watch', onclick: () => play(name, `/api/examples/${skill}/${id}`) }));
      if (id) acts.append(sure('Remove', () => change(skill, 'remove', {}, 'Removed.')));
      li.replaceChildren(make('div', {}, make('b', { textContent: name }), make('small', { textContent: news[skill] || (id ? `Your clip from ${day(id)}` : 'link' in li.dataset ? 'Showing a pasted link' : 'No video yet') })), acts);
    }
  }
  async function change(skill, what, more, done) {
    try { await ask(`/api/coach/example/${what}`, { skill, ...more }); news = { [skill]: done }; await open(); }
    catch (x) { news = { [skill]: x.message }; if (what === 'done') throw x; spots(); }
  }
  const room = (text, ready, fix = false) => { $('roomsay').textContent = text; $('put').hidden = $('try').hidden = !ready; $('roomfix').hidden = !fix; $('other').hidden = false; };
  const size = n => n < 1048576 ? 'under 1 MB' : `${Math.round(n / 1048576)} MB`;
  $('pick').addEventListener('change', async () => {
    const file = $('pick').files[0];
    if (!file) return;
    clip = null;
    $('roomname').textContent = spot.name;
    room('Checking your clip...', false);
    if (!$('room').open) $('room').showModal();
    try {
      const r = await readClip(file);
      if (file !== $('pick').files[0] || !$('room').open) return;
      if (r.clip.size > data.maxClip) throw Error(`That clip is ${size(r.clip.size)}, and the most is ${size(data.maxClip)}. Trim it, then pick it again.`);
      clip = r.clip;
      URL.revokeObjectURL($('try').src);
      $('try').src = URL.createObjectURL(clip);
      const n = Math.round(r.seconds);
      room(`${n} seconds, ${size(clip.size)}.${n > 30 ? ' That\'s fine, though clips of 30 seconds or less are easier to follow.' : ''}${r.sound ? '' : ' It has no sound.'} Any location saved in it is removed.`, true);
    } catch (x) { room(x.message, false, x.format); }
  });
  // The clip goes from the phone straight to the private bucket
  const send = ({ url, fields }, file) => new Promise((done, fail) => {
    const x = going = new XMLHttpRequest(), form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    form.append('file', file);
    $('sent').hidden = false; $('sent').value = 0;
    x.upload.onprogress = e => { if (e.lengthComputable) $('sent').value = e.loaded / e.total * 100; };
    x.onloadend = () => { $('sent').hidden = true; going = null; x.status >= 200 && x.status < 300 ? done() : fail(Error('The clip didn\'t upload. Check your signal and try again.')); };
    x.open('POST', url);
    x.send(form);
  });
  $('put').addEventListener('click', async () => {
    const { skill } = spot, file = clip;
    $('put').disabled = true; $('other').hidden = true;
    $('roomsay').textContent = 'Uploading. Keep this page open.';
    try {
      const { id, upload } = await ask('/api/coach/example', { skill, size: file.size });
      if ($('room').open) await send(upload, file);
      if (!$('room').open) return;
      await change(skill, 'done', { id }, 'On the site now.');
      $('room').close();
    } catch (x) { room(x.message, true); }
    finally { $('put').disabled = false; }
  });
  $('other').addEventListener('click', () => { $('pick').value = ''; $('pick').click(); });
  $('roomclose').addEventListener('click', () => $('room').close());
  $('room').addEventListener('close', () => { going?.abort(); URL.revokeObjectURL($('try').src); $('try').removeAttribute('src'); $('try').load(); });

  $('signin').addEventListener('submit', async e => {
    e.preventDefault();
    try { await ask('/api/coach/sign-in', { password: $('password').value }); $('password').value = ''; await open(); } catch (x) { tell(x.message); }
  });
  $('out').addEventListener('click', async () => { await ask('/api/coach/sign-out', {}).catch(() => {}); data = null; $('rows').replaceChildren(); $('list').replaceChildren(); door(true); });
  $('close').addEventListener('click', () => $('screen').close());
  $('screen').addEventListener('close', () => { $('player').removeAttribute('src'); $('player').load(); });
  open().catch(x => { if ($('signin').hidden) tell(x.message); });
}
