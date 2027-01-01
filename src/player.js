{
  const $ = id => document.getElementById(id);
  const audio = $('audio'), bar = $('bar'), nums = $('nums'), seek = $('seek'), play = $('play');
  const track = JSON.parse($('track').textContent);
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const ICON = { play: 'M7 3v18l15-9z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z' };
  let now, lock, dragging = false;
  document.documentElement.classList.add('js');

  function show() {
    const t = audio.currentTime;
    if (!dragging) seek.value = t;
    $('time').textContent = clock(dragging ? seek.value : t);
    const spot = track.findLast(x => x.t <= t) || { tag: 'Get ready', hand: '', rows: [], note: 'Ball, water, 4 cones and a hoop', id: '' };
    if (spot === now || (now && spot.tag === now.tag && spot.id === now.id)) return;
    now = spot;
    $('tag').textContent = [spot.tag, spot.hand].filter(Boolean).join(', ');
    $('note').textContent = spot.note;
    nums.className = spot.rows.some(r => r.length > 6) ? 'nums long' : 'nums';
    nums.replaceChildren(...spot.rows.map(r => {
      const p = document.createElement('p');
      for (const n of r) p.append(Object.assign(document.createElement('i'), { textContent: n }));
      return p;
    }));
    document.querySelector('.now[id]')?.classList.remove('now');
    if (spot.id) $(spot.id)?.classList.add('now');
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: [spot.tag, spot.rows.flat().join(' ')].filter(Boolean).join(': '), artist: 'Build Your Bag' });
  }
  function open() { bar.hidden = false; document.body.classList.add('on'); }
  function start(t) {
    open();
    if (t != null) audio.currentTime = t;
    audio.play().catch(() => state());
  }
  function state() {
    const off = audio.paused;
    play.querySelector('path').setAttribute('d', off ? ICON.play : ICON.pause);
    play.setAttribute('aria-label', off ? 'Play' : 'Pause');
  }
  // Keeps the phone's screen on while the workout plays, where the phone allows it
  async function awake() {
    try {
      if (audio.paused) { await lock?.release(); lock = null; }
      else if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen');
    } catch { lock = null; }
  }

  document.querySelectorAll('.jump').forEach(b => b.addEventListener('click', () => start(+b.dataset.t)));
  $('start').addEventListener('click', () => audio.paused && start(audio.ended ? 0 : undefined));
  play.addEventListener('click', () => audio.paused ? start() : audio.pause());
  $('back').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
  $('fwd').addEventListener('click', () => { audio.currentTime += 15; });
  seek.addEventListener('input', () => { dragging = true; $('time').textContent = clock(seek.value); });
  seek.addEventListener('change', () => { dragging = false; audio.currentTime = +seek.value; });
  audio.addEventListener('loadedmetadata', () => { seek.max = Math.floor(audio.duration); });
  for (const e of ['timeupdate', 'seeked']) audio.addEventListener(e, show);
  for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, () => { state(); awake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
  show();
}
