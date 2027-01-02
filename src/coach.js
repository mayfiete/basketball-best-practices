{
  const $ = id => document.getElementById(id), make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let data, week;
  async function ask(path, body) {
    // No answer isn't a no: the change may have gone through, and every change here is safe to send twice
    const res = await fetch(path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw Error('No answer came back, so it may not have saved. Check your signal, then try again. Trying twice is safe.'); });
    const r = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== '/api/coach/sign-in') door(true);
    if (!res.ok) throw Error(r.error || 'That didn\'t work. Try again.');
    return r;
  }
  const tell = (text, wrong = false) => { $('say').textContent = text; $('password').setAttribute('aria-invalid', wrong); if (wrong) $('password').focus(); };
  const door = shut => { $('signin').hidden = !shut; $('examples').hidden = $('out').hidden = shut; $('board').hidden = $('practice').hidden = shut || !data.on; if (shut) for (const d of ['room', 'takedown']) if ($(d).open) $(d).close(); };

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
    const calm = () => { clearTimeout(armed); armed = 0; b.textContent = text; };
    b.onclick = () => {
      if (armed) { clearTimeout(armed); armed = 0; b.disabled = true; return go(); }
      b.textContent = `Tap again to ${text === 'Remove' ? 'remove' : 'delete'} for good`;
      armed = setTimeout(calm, 4000);
    };
    b.onkeydown = e => { if (e.key === 'Escape' && armed) calm(); };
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
    data = await ask(`/api/coach?day=${local(new Date()).replaceAll('-', '')}`);
    week ||= data.entries?.[0]?.week || 1;
    tell(''); door(false); spots();
    if (data.on) { draw(); leaders(); drills(); }
  }

  /* ---------- who practiced what ---------- */
  let who = ''; // a player's code, or nothing for the whole team
  const pad = n => String(n).padStart(2, '0'), local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const pretty = d => d ? new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Not yet';
  const last = list => list.reduce((a, r) => r.day > a ? r.day : a, '');
  const count = (list, by) => new Set(list.map(by)).size;
  // Opens one player's drills, from either table
  const see = (code, ...before) => make('th', {}, ...before, make('button', { textContent: code, onclick: () => { who = code; $('psay').textContent = ''; drills(); $('pname').scrollIntoView(); } }));
  let back = 4; // weeks on the leaderboard, or 0 for all season
  function leaders() {
    const { of, rows } = commitment(data.players.map(p => p.code), data.practiced, local(new Date()).replaceAll('-', ''), back), td = text => make('td', { textContent: text });
    $('lrecent').setAttribute('aria-pressed', back > 0); $('lseason').setAttribute('aria-pressed', !back);
    $('lrows').replaceChildren(...rows.map(r => make('tr', { className: r.days ? '' : 'none' }, see(r.code, make('span', { className: 'place', textContent: r.days ? r.place : '-' })), td(r.days), td(`${r.weeks} of ${of}`), td(r.marked), td(pretty(r.last)))));
  }
  $('lrecent').addEventListener('click', () => { back = 4; leaders(); });
  $('lseason').addEventListener('click', () => { back = 0; leaders(); });
  function drills() {
    const all = [...document.querySelectorAll('#examples [data-skill]')].map(li => ({ ...li.dataset, group: li.parentElement.previousElementSibling.textContent }));
    const td = (...kids) => make('td', {}, ...kids), did = r => r.kind !== 'v', saw = r => r.kind === 'v';
    $('prows').replaceChildren(...data.players.map(({ code }) => {
      const mine = data.practiced.filter(r => r.code === code);
      return make('tr', {}, see(code),
        td(`${count(mine.filter(did), r => r.skill)} of ${all.length}`), td(`${count(mine.filter(saw), r => r.skill)} of ${all.length}`), td(pretty(last(mine))));
    }));
    $('aneed').textContent = data.assigned[0]?.need;
    $('arows').replaceChildren(...data.assigned.map(a => {
      const level = async n => {
        try { await ask('/api/coach/level', { code: a.code, level: n, day: local(new Date()).replaceAll('-', '') }); $('asay').textContent = `${a.code} is now level ${n}, ${data.levels[n - 1]}. Their drills have changed to match.`; await open(); } catch (x) { $('asay').textContent = x.message; drills(); }
      };
      const s = make('select', { onchange: () => level(+s.value) }, ...data.levels.map((name, i) => new Option(`${i + 1}. ${name}`, i + 1)));
      s.value = a.level; s.setAttribute('aria-label', `Level for ${a.code}`);
      return make('tr', {}, see(a.code), td(s), td(`${a.drills.filter(d => d.done).length} of ${a.drills.length}`),
        td(a.ready ? make('button', { className: 'up', textContent: `Ready! Move to ${a.level + 1}`, onclick: () => level(a.level + 1) }) : `${a.full} of ${a.need}`));
    }));
    const one = data.assigned.find(a => a.code === who);
    $('pweek').replaceChildren(...(one ? one.drills.map(d => make('li', {}, make('b', { textContent: d.skill }), ` ${d.name}: ${d.done ? 'practiced' : d.watched ? 'watched, not practiced yet' : 'not yet'}`)) : []));
    $('pwho').replaceChildren(new Option('Whole team', ''), ...data.players.map(p => new Option(p.code, p.code)));
    $('pwho').value = who;
    $('pname').textContent = who ? `Player ${who}` : 'Whole team';
    $('pday').max = local(new Date()); $('pday').value ||= local(new Date());
    const day = $('pday').value.replaceAll('-', ''), codes = who ? [who] : data.players.map(p => p.code), team = data.players.length;
    let group;
    $('pdrills').replaceChildren(...all.flatMap(d => {
      const list = data.practiced.filter(r => r.skill === d.skill && codes.includes(r.code)), done = list.filter(did), seen = list.filter(saw);
      const marked = codes.every(c => done.some(r => r.kind === 'c' && r.code === c && r.day === day));
      const days = count(done, r => r.day), b = make('button', { textContent: marked ? 'Undo' : who ? 'Mark' : 'Mark all', onclick: async () => {
        b.disabled = true;
        try { await ask('/api/coach/practice', { codes, skill: d.skill, day, undo: marked }); $('psay').textContent = `${d.name}: ${marked ? 'mark removed' : 'marked'} for ${who || 'the whole team'}, ${pretty(day)}.`; await open(); } catch (x) { $('psay').textContent = x.message; b.disabled = false; }
      } });
      b.setAttribute('aria-label', `${b.textContent} ${d.name}`);
      const row = make('tr', { className: done.length ? '' : 'none' }, make('th', { textContent: d.name }),
        td(who ? (days ? `${days} ${days === 1 ? 'day' : 'days'}` : 'Not yet') : `${count(done, r => r.code)} of ${team}`), td(who ? (seen.length ? 'Watched' : 'Not yet') : `${count(seen, r => r.code)} of ${team}`), td(pretty(last(done))), td(b));
      if (d.group === group) return [row];
      group = d.group;
      return [make('tr', { className: 'group' }, make('th', { textContent: group, colSpan: 5 })), row];
    }));
    $('pclearnote').hidden = !who;
    $('pclear').replaceChildren(...(who ? [sure(`Delete everything for ${who}`, async () => { try { await ask('/api/coach/practice/clear', { code: who }); $('psay').textContent = `Everything for ${who} is deleted.`; await open(); } catch (x) { $('psay').textContent = x.message; drills(); } })] : []));
  }
  $('pwho').addEventListener('change', () => { who = $('pwho').value; $('psay').textContent = ''; drills(); });
  $('pday').addEventListener('change', () => data && drills());

  /* ---------- example videos ---------- */
  let spot, clip, going, news = {}; // the skill being filmed, its checked clip, the upload under way, and the last word on a skill
  const day = id => new Date(id.replace(/^(....)(..)(..)T(..)(..)(..)Z.*$/, '$1-$2-$3T$4:$5:$6Z')).toLocaleDateString([], { month: 'short', day: 'numeric' });
  function spots() {
    const all = [...document.querySelectorAll('#examples [data-skill]')], has = li => data.clips[li.dataset.skill] || 'link' in li.dataset;
    $('count').textContent = `${all.filter(has).length} of ${all.length} skills have a video.`;
    for (const li of all) {
      const { skill, name } = li.dataset, id = data.clips[skill], locked = id && skill in data.locked, n = data.locked[skill];
      const choose = make('button', { textContent: id ? 'Replace' : 'Add a clip', onclick: () => { spot = li.dataset; $('pick').value = ''; $('pick').click(); } });
      choose.setAttribute('aria-label', `${id ? 'Replace the clip for' : 'Add a clip for'} ${name}`);
      const acts = make('div', { className: 'acts' }, ...(locked ? [] : [choose]));
      if (id) acts.prepend(make('button', { className: 'watch', textContent: 'Watch', onclick: () => play(name, `/api/examples/${skill}/${id}`) }));
      if (locked) { const b = make('button', { textContent: 'Take down for privacy', onclick: () => takedown(li.dataset) }); b.setAttribute('aria-label', `Take down ${name} for privacy`); acts.append(b); }
      else if (id) acts.append(sure('Remove', () => change(skill, 'remove', {}, 'Removed.')));
      li.replaceChildren(make('div', {}, make('b', { textContent: name }), make('small', { textContent: news[skill] || (id ? `Your clip from ${day(id)}${locked ? `. Locked: ${n > 1 ? `${n} players have` : 'a player has'} started watching.` : ''}` : 'link' in li.dataset ? 'Showing a pasted link' : 'No video yet') })), acts);
    }
  }
  async function change(skill, what, more, done) {
    try { await ask(`/api/coach/example/${what}`, { skill, ...more }); news = { [skill]: done }; await open(); }
    catch (x) { news = { [skill]: x.message }; if (what === 'done') throw x; await open().catch(() => {}); spots(); }
  }
  // A locked clip can still go when someone's privacy needs it. Typing the name keeps it from being a slip.
  let taking;
  function takedown(d) {
    taking = { skill: d.skill, name: d.name.replace(/^\d+\. /, '') }; // the six moves start with their number
    $('takename').textContent = `Take down: ${taking.name}`; $('taketype').value = ''; $('takesay').textContent = '';
    $('takedown').showModal(); $('taketype').focus();
  }
  const plain = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  $('takeclose').addEventListener('click', () => $('takedown').close());
  $('takeform').addEventListener('submit', async e => {
    e.preventDefault();
    if (plain($('taketype').value.replace(/^\s*\d+\. /, '')) !== plain(taking.name)) { $('takesay').textContent = `That doesn't match. Type: ${taking.name}`; $('taketype').focus(); return; }
    $('takego').disabled = true; $('takesay').textContent = 'Taking it down...';
    try { await ask('/api/coach/example/remove', { skill: taking.skill, privacy: true }); news = { [taking.skill]: 'Taken down.' }; $('takedown').close(); await open(); }
    catch (x) { if ($('takedown').open) $('takesay').textContent = x.message; else tell(x.message); }
    finally { $('takego').disabled = false; }
  });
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

  const peek = on => { $('password').type = on ? 'text' : 'password'; $('peek').textContent = on ? 'Hide password' : 'Show password'; };
  $('peek').addEventListener('click', () => peek($('password').type === 'password'));
  $('signin').addEventListener('submit', async e => {
    e.preventDefault();
    try { await ask('/api/coach/sign-in', { password: $('password').value }); $('password').value = ''; peek(false); await open(); } catch (x) { tell(x.message, true); }
  });
  $('out').addEventListener('click', async () => {
    // Still signed in? Then say so, or the next person on this phone gets in
    try { await ask('/api/coach/sign-out', {}); } catch (x) { tell(`You're still signed in. ${x.message}`); scrollTo(0, 0); return; }
    tell(''); data = null; $('rows').replaceChildren(); $('prows').replaceChildren(); $('lrows').replaceChildren(); $('arows').replaceChildren(); $('pweek').replaceChildren(); $('pdrills').replaceChildren(); $('list').replaceChildren(); door(true);
  });
  $('close').addEventListener('click', () => $('screen').close());
  $('screen').addEventListener('close', () => { $('player').removeAttribute('src'); $('player').load(); });
  open().catch(x => { if ($('signin').hidden) tell(x.message); });
}
