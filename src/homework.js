{
  // The homework form shows only when the server says it's set up
  const $ = id => document.getElementById(id), form = $('hwform'), say = $('hwsay');
  const picked = name => [...form.querySelectorAll(name)].filter(x => x.checked);
  const tell = (text, kind = '') => { say.textContent = text; say.className = kind; };
  let rules, again;
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };
  const load = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };

  // How long a video is, or 0 when this phone can't tell
  const seconds = file => new Promise(done => {
    const v = document.createElement('video'), url = URL.createObjectURL(file);
    const end = n => { clearTimeout(slow); URL.revokeObjectURL(url); done(Number.isFinite(n) ? n : 0); };
    const slow = setTimeout(end, 5000, 0);
    v.preload = 'metadata';
    v.onloadedmetadata = () => end(v.duration);
    v.onerror = () => end(0);
    v.src = url;
  });
  const tooLong = n => `Almost! That video is ${Math.round(n)} seconds. Trim it to ${rules.seconds} or less and pick it again.`;

  async function ask(path, body) {
    const res = await fetch(path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(data.error || 'That didn\'t go through. Try again in a minute.');
    return data;
  }
  // The video goes from the phone straight to the private bucket
  const send = ({ url, fields }, file) => new Promise((done, fail) => {
    const x = new XMLHttpRequest(), data = new FormData(), bar = $('hwbar');
    for (const [k, v] of Object.entries(fields)) data.append(k, v);
    data.append('file', file);
    bar.hidden = false; bar.value = 0;
    x.upload.onprogress = e => { if (e.lengthComputable) bar.value = e.loaded / e.total * 100; };
    x.onloadend = () => { bar.hidden = true; x.status >= 200 && x.status < 300 ? done() : fail(Error('upload')); };
    x.open('POST', url);
    x.send(data);
  });
  async function film(upload, file) {
    $('hwretry').hidden = true;
    tell('Your homework is in. Sending your video, keep this page open.');
    try { await send(upload, file); again = null; tell('Homework and video are in. Nice work!', 'good'); clear(); }
    catch { again = () => film(upload, file); $('hwretry').hidden = false; tell('Your homework is in, but the video didn\'t make it.', 'bad'); }
  }
  function clear() {
    for (const x of form.querySelectorAll('input[type=checkbox]')) x.checked = false;
    $('hwfile').value = '';
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const code = $('hwcode').value.trim(), week = Number(picked('[name=hwweek]')[0]?.value), did = picked('.wide input').map(x => x.value), file = $('hwfile').files[0];
    if (!code) return tell('Type your player code.', 'bad');
    if (!week) return tell('Pick a week.', 'bad');
    if (!did.length) return tell('Tick what you did.', 'bad');
    if (!$('hwsure').checked) return tell('Tick the box that says you did it.', 'bad');
    $('hwsend').disabled = true;
    const long = file ? await seconds(file) : 0;
    const no = long > rules.seconds + 1 ? tooLong(long) : file?.size > rules.maxBytes ? `That video is too big. Trim it to ${rules.seconds} seconds and try again.` : '';
    if (no) { $('hwsend').disabled = false; return tell(no, 'bad'); }
    $('hwretry').hidden = true;
    tell('Sending...');
    try {
      const r = await ask('/api/homework', { code, week, did, sure: true, video: file && { type: file.type, size: file.size } });
      save('bag-code', code); save('bag-week', week);
      if (r.upload) await film(r.upload, file);
      else { tell(`Your homework is in. Nice work! ${r.note || ''}`.trim(), 'good'); clear(); }
    } catch (x) { tell(x.message, 'bad'); }
    $('hwsend').disabled = false;
  });
  // Say so as soon as they pick it, not after they fill in the rest
  $('hwfile').addEventListener('change', async () => {
    const f = $('hwfile').files[0], n = f ? await seconds(f) : 0;
    if (f === $('hwfile').files[0]) tell(n > rules.seconds + 1 ? tooLong(n) : '', 'bad');
  });
  $('hwretry').addEventListener('click', () => again?.());

  ask('/api/homework').then(r => {
    if (!r.on) return;
    rules = r;
    $('hwcode').value = load('bag-code');
    const w = $(`hww-${load('bag-week')}`);
    if (w) w.checked = true;
    $('hwvideo').hidden = !r.video;
    $('hwprivacy').textContent = $('hwprivacy').dataset.text.replace('{days}', r.videoDays);
    $('homework').hidden = $('hwlink').hidden = false;
    if (location.hash === '#homework') $('homework').scrollIntoView();
  }).catch(() => { /* not set up, or offline: the rest of the page works without it */ });
}
