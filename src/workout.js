{
  // Walks one player through a workout: read it, do it, next. Everything stays on this phone.
  const $ = id => document.getElementById(id), KEY = 'workout';
  const { seconds, mixes, warm, water, cool } = JSON.parse($('wdata').textContent);
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  document.documentElement.classList.add('js');
  let save = { done: 0 };
  try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* private browsing: it works, it just forgets */ }
  if (!Number.isInteger(save.done) || save.done < 0) save.done = 0;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* as above */ } };

  // Every step of a workout, in order. n is the drill's place, from 0.
  const plan = m => {
    const all = mixes[m].flatMap((id, n) => [{ kind: 'ready', id, n, s: seconds.ready }, { kind: 'work', id, n, s: seconds.work }]);
    all.splice(all.length / 2, 0, { kind: 'water', ...water, s: seconds.water });
    return [{ kind: 'warm', ...warm, s: seconds.warm }, ...all, { kind: 'cool', ...cool, s: seconds.cool }];
  };
  const at = save.at, held = at && mixes[at.mix] && plan(at.mix)[at.i] ? at : null;
  if (!held) delete save.at;
  let mix = held ? held.mix : save.done % mixes.length, steps = plan(mix), i = 0, left = 0, ends = 0, running = false, sound = true, audio, lock, timer, said;

  /* ---------- sound ---------- */
  function beep(pitch, long = .12) {
    if (!sound || !audio) return;
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = pitch; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + long);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long);
  }
  function speak(words) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    if (sound && words) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(words), { lang: 'en-US' }));
  }
  const wake = async on => {
    try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* the screen may dim, and that's all */ }
  };

  /* ---------- what's on screen ---------- */
  const card = id => $(`w-${id}`), skill = id => card(id).dataset.kind, name = id => card(id).querySelector('h4').textContent;
  const title = s => s.id ? name(s.id) : s.name;
  function draw() {
    const s = steps[i], box = $('wdrill');
    $('wphase').textContent = s.id ? `${s.kind === 'ready' ? 'Get ready' : 'Go'}: ${skill(s.id)}, drill ${s.n + 1} of ${mixes[mix].length}` : s.kind === 'water' ? 'Rest' : s.kind === 'warm' ? 'First' : 'Last';
    if (s.id) {
      const c = card(s.id).cloneNode(true);
      c.removeAttribute('id');
      box.replaceChildren(c);
    } else {
      const h = document.createElement('h4'), ol = document.createElement('ol'), a = document.createElement('article');
      h.textContent = s.name; a.className = 'drill';
      ol.append(...s.how.map(x => Object.assign(document.createElement('li'), { textContent: x })));
      a.append(h, ol); box.replaceChildren(a);
    }
    const next = steps.slice(i + 1).find(x => x.id !== s.id || !x.id);
    $('wnext').textContent = next ? `Next: ${next.id ? `${skill(next.id)}, ${name(next.id)}` : title(next)}` : 'Last one. Then you\'re done.';
    $('stage').dataset.kind = s.kind;
    const reached = s.id ? s.n : s.kind === 'warm' ? -1 : s.kind === 'water' ? mixes[mix].length / 2 : mixes[mix].length;
    [...document.querySelectorAll('.dots i')].forEach((d, n) => { d.className = n < reached ? 'past' : n === reached && s.id ? 'here' : ''; });
    time();
  }
  function time() {
    $('wleft').textContent = clock(Math.max(0, Math.ceil(left)));
    $('wplay').textContent = running ? 'Pause' : 'Resume';
  }

  /* ---------- moving along ---------- */
  function go(to, quiet) {
    if (to >= steps.length) return finish();
    i = Math.max(0, to);
    left = steps[i].s; ends = Date.now() + left * 1000; said = null;
    save.at = { mix, i }; keep();
    draw();
    if (quiet) return;
    const s = steps[i];
    if (s.kind === 'work') { beep(880, .5); speak('Go!'); } else speak(s.id ? `Next, ${skill(s.id)}. ${name(s.id)}.` : `${s.name}.`);
  }
  function tick() {
    if (!running) return;
    left = (ends - Date.now()) / 1000;
    if (left <= 0) { if (steps[i].kind === 'work') { beep(440, .6); tracker.add(card(steps[i].id).querySelector('.watch,.soon').dataset.skill, 'd'); } return go(i + 1); }
    const n = Math.ceil(left);
    if (n <= 3 && n !== said) { said = n; beep(660); }
    time();
  }
  function run(on) {
    if (on === running) return;
    running = on;
    clearInterval(timer);
    if (on) { ends = Date.now() + left * 1000; timer = setInterval(tick, 200); } else speak('');
    wake(on); time();
  }
  function show(which) {
    $('stage').hidden = which !== 'stage'; $('finish').hidden = which !== 'finish';
    for (const id of ['top', 'plan', 'safe', 'drills']) $(id).hidden = which !== 'start';
    scrollTo({ top: 0, behavior: 'instant' });
  }
  function begin(from) {
    try { audio ||= new AudioContext(); audio.resume(); } catch { /* no beeps on this one */ }
    steps = plan(mix);
    show('stage'); running = false; left = 0;
    go(from); run(true);
  }
  function finish() {
    run(false); delete save.at; save.done++; keep();
    beep(880, .8); speak('You did it. Great work today.');
    $('wcount').textContent = `That's ${save.done} ${save.done === 1 ? 'workout' : 'workouts'} finished on this phone. Drink some water, and rest at least one full day every week.`;
    show('finish'); $('wdone').focus();
  }
  function choose(m) {
    mix = m;
    document.querySelectorAll('.mix').forEach((x, n) => { x.hidden = n !== m; });
    document.querySelectorAll('#wpick button').forEach((b, n) => b.setAttribute('aria-pressed', n === m));
    const back = save.at?.mix === m && save.at.i > 0;
    $('wgoname').textContent = back ? `Keep going: workout ${m + 1}` : `Start workout ${m + 1}`;
    $('wfresh').hidden = !back;
  }

  $('begin').hidden = $('wpick').hidden = false;
  choose(mix);
  document.querySelectorAll('#wpick button').forEach((b, n) => b.addEventListener('click', () => choose(n)));
  $('wgo').addEventListener('click', () => begin(save.at?.mix === mix ? save.at.i : 0));
  $('wfresh').addEventListener('click', () => begin(0));
  $('wplay').addEventListener('click', () => run(!running));
  $('wskip').addEventListener('click', () => { const s = steps[i]; go(s.kind === 'ready' ? i + 2 : i + 1); });
  $('wback').addEventListener('click', () => { const s = steps[i]; go(s.kind === 'work' ? i - 1 : steps[i - 1]?.kind === 'work' ? i - 2 : i - 1); });
  $('wstop').addEventListener('click', () => { run(false); choose(mix); show('start'); });
  $('wagain').addEventListener('click', () => { choose(save.done % mixes.length); show('start'); });
  $('wsound').addEventListener('click', e => { sound = !sound; if (!sound) speak(''); e.target.setAttribute('aria-pressed', sound); e.target.textContent = `Voice and beeps: ${sound ? 'on' : 'off'}`; });
  /* ---------- the player's code, when Coach is keeping track ---------- */
  const known = () => { $('wcodeform').hidden = !!tracker.code; $('wknown').hidden = !tracker.code; $('wknowncode').textContent = tracker.code; };
  tracker.ready.then(() => { $('wtrack').hidden = !tracker.on; known(); });
  $('wcodeform').addEventListener('submit', async e => {
    e.preventDefault();
    const code = $('wcode').value.trim().toUpperCase();
    if (!code) return;
    $('wcodesay').textContent = 'Checking...';
    try { await tracker.sign(code); $('wcodesay').textContent = ''; $('wcode').value = ''; known(); } catch (x) { $('wcodesay').textContent = x.message; }
  });
  $('wleave').addEventListener('click', () => { tracker.leave(); known(); });

  // A video, a call or a locked phone pauses the clock, so no drill slips by
  document.addEventListener('click', e => e.target.closest('button.watch') && run(false));
  document.addEventListener('visibilitychange', () => document.hidden && run(false));
}
