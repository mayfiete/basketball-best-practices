{
  const $ = id => document.getElementById(id);
  const audio = $('audio'), bar = $('bar'), seek = $('seek');
  const track = JSON.parse($('track').textContent);
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const ICON = { play: 'M7 3v18l15-9z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z' };
  const READY = { tag: 'Get ready', hand: '', rows: [[1, 2, 3, 4, 5, 6]], note: 'Ball, water, a hoop and 4 cones', id: '' };
  let now, lock, dragging = false, started = false, seen = true;
  document.documentElement.classList.add('js');

  const title = x => [x.tag, x.hand].filter(Boolean).join(', ');
  const row = r => { const p = document.createElement('p'); for (const n of r) p.append(Object.assign(document.createElement('i'), { textContent: n, className: `m${n}` })); return p; };
  const size = rows => { const n = Math.max(0, ...rows.map(r => r.length)); return n > 6 ? 'nums long' : n > 4 ? 'nums mid' : rows.length > 1 ? 'nums mid' : 'nums'; };
  // Two short lines read better than one long one
  const fold = rows => rows.flatMap(r => r.length > 7 ? [r.slice(0, Math.ceil(r.length / 2)), r.slice(Math.ceil(r.length / 2))] : [r]);

  function show() {
    const t = audio.currentTime;
    if (!dragging) seek.value = t;
    const shown = clock(dragging ? seek.value : t);
    $('time').textContent = shown;
    const at = track.findLastIndex(x => x.t <= t), spot = track[at] || READY;
    if (spot === now) return;
    now = spot;
    const rows = fold(spot.rows), next = track[at + 1];
    $('tag').textContent = $('mtag').textContent = title(spot);
    $('note').textContent = spot.note;
    $('next').textContent = next ? `Next at ${clock(next.t)}: ${next.rows.length ? next.rows.flat().slice(0, 8).join(' ') + (next.rows.flat().length > 8 ? '...' : '') : next.note}` : '';
    $('nums').className = size(rows); $('nums').replaceChildren(...rows.map(row));
    const flat = spot.id ? [spot.rows.flat()] : [];
    $('mnums').className = size(flat); $('mnums').replaceChildren(...flat.map(row));
    seek.setAttribute('aria-valuetext', `${shown}, ${title(spot)}`);
    document.querySelector('.now[id]')?.classList.remove('now');
    const li = spot.id && $(spot.id);
    if (li) {
      li.classList.add('now');
      const box = li.closest('details');
      if (box && started) box.open = true;
    }
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: [spot.tag, spot.rows.flat().join(' ')].filter(Boolean).join(': '), artist: 'Build Your Bag' });
  }
  // The small player shows only when the board is out of sight
  function dock() { bar.hidden = !started || seen; document.body.classList.toggle('on', !bar.hidden); }
  function start(t) {
    started = true;
    dock();
    if (t != null) audio.currentTime = t;
    audio.play().catch(() => state());
  }
  function state() {
    for (const b of [$('play'), $('mplay')]) {
      b.querySelector('path').setAttribute('d', audio.paused ? ICON.play : ICON.pause);
      b.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
    }
  }
  // Keeps the phone's screen on while the workout plays, where the phone allows it
  async function awake() {
    try {
      if (audio.paused) { await lock?.release(); lock = null; }
      else if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen');
    } catch { lock = null; }
  }

  document.querySelectorAll('.jump').forEach(b => b.addEventListener('click', () => start(+b.dataset.t)));
  $('start').addEventListener('click', () => { if (audio.paused) start(audio.ended ? 0 : undefined); $('board').scrollIntoView?.({ block: 'nearest' }); });
  for (const b of [$('play'), $('mplay')]) b.addEventListener('click', () => audio.paused ? start() : audio.pause());
  $('back').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
  $('fwd').addEventListener('click', () => { audio.currentTime += 15; });
  seek.addEventListener('input', () => { dragging = true; $('time').textContent = clock(seek.value); });
  seek.addEventListener('change', () => { dragging = false; audio.currentTime = +seek.value; });
  audio.addEventListener('loadedmetadata', () => { seek.max = Math.floor(audio.duration); });
  for (const e of ['timeupdate', 'seeked']) audio.addEventListener(e, show);
  for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, () => { state(); awake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
  if (window.IntersectionObserver) new IntersectionObserver(([x]) => { seen = x.isIntersecting; dock(); }, { threshold: .15 }).observe($('board'));
  show();
}
