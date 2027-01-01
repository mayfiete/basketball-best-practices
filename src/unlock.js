{
  // The advanced section opens as players tick off skills. This is a motivator, not security.
  const $ = id => document.getElementById(id), KEY = 'bag-progress-1';
  const section = $('advanced'), gate = [...$('gate').querySelectorAll('input')], levels = [...document.querySelectorAll('.adv')];
  const boxes = [...section.querySelectorAll('input')];
  let save = { ticks: {}, all: false }, was = null, sure;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.ticks) save = { ticks: s.ticks, all: !!s.all }; } catch { /* private browsing: it still works, it just forgets */ }
  for (const b of boxes) b.checked = !!save.ticks[b.id];
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* as above */ } };
  const full = list => list.every(b => b.checked);

  function cheer(text, spot) {
    const box = $('cheer');
    spot?.before(box); // show it where the player is looking, right above what just opened
    box.textContent = text;
    if (text) for (let i = 0; i < 26; i++) {
      const bit = document.createElement('i');
      bit.style.cssText = `--x:${Math.random() * 98}%;--d:${Math.random() * .4}s;--c:${['#ff7a2b', '#f6dcb6', '#6f83ff', '#fff'][i % 4]}`;
      box.append(bit);
    }
  }
  function draw() {
    const n = gate.filter(b => b.checked).length;
    $('gatebar').max = gate.length;
    $('gatebar').value = n;
    let open = full(gate), count = 0;
    levels.forEach((l, i) => {
      const own = [...l.querySelectorAll('input')], shown = save.all || open;
      l.classList.toggle('locked', !shown);
      l.querySelector('.state').textContent = !shown ? (i ? `Locked. Finish level ${i}` : `Locked. ${n} of ${gate.length} basics done`) : full(own) ? 'Done' : 'Open';
      if (open) count = i + 1;
      open = open && full(own);
    });
    section.classList.toggle('unlocked', save.all || count > 0);
    $('alldone').hidden = !open;
    $('openall').textContent = save.all ? 'Coach: lock the levels again' : 'Coach: open every level';
    const score = count + (open ? 1 : 0);
    if (was !== null && score > was && !save.all) cheer(open ? 'You finished the whole bag!' : `Level ${count} is open. Nice work!`, open ? $('alldone') : levels[count - 1]);
    else if (was !== null && score < was) cheer('');
    was = score;
  }
  function tick(b) { save.ticks[b.id] = b.checked; if (!b.checked) delete save.ticks[b.id]; keep(); draw(); }

  for (const b of boxes) b.addEventListener('change', () => tick(b));
  // Getting to the end of the recording ticks the workout by itself
  $('audio').addEventListener('ended', () => { const b = section.querySelector('[data-auto=workout]'); if (!b.checked) { b.checked = true; tick(b); } });
  $('openall').addEventListener('click', () => { save.all = !save.all; keep(); draw(); });
  $('reset').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!sure) { b.textContent = 'Tap again to clear every tick'; sure = setTimeout(() => { sure = 0; b.textContent = 'Start over'; }, 4000); return; }
    clearTimeout(sure); sure = 0; b.textContent = 'Start over';
    save = { ticks: {}, all: false };
    for (const x of boxes) x.checked = false;
    keep(); draw();
  });
  draw();
}
