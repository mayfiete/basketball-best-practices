// The box where a player puts their code in, on the Workout and Videos pages. `changed` runs at the start and whenever the code changes.
function codeBox(changed) {
  const $ = id => document.getElementById(id);
  const known = () => { document.documentElement.classList.toggle('coded', !!tracker.code); $('wknowncode').textContent = tracker.code; };
  const say = (text, wrong = false) => { $('wcodesay').textContent = text; $('wcode').setAttribute('aria-invalid', wrong); if (wrong) $('wcode').focus(); };
  known();
  // The box keeps its place while the site says if tracking is on, so nothing below it moves
  tracker.ready.then(() => { $('wtrack').hidden = !tracker.on; $('wtrack').classList.remove('wait'); known(); changed(); });
  $('wcodeform').addEventListener('submit', async e => {
    e.preventDefault();
    const code = $('wcode').value.trim().toUpperCase();
    if (!code) return say('Type the code Coach gave you.', true);
    say('Checking...');
    try { await tracker.sign(code); say(''); $('wcode').value = ''; known(); changed(); } catch (x) { say(x.message, true); }
  });
  $('wleave').addEventListener('click', async () => {
    const was = tracker.code, left = () => { if (!tracker.code) say(tracker.waiting(was).length ? `Practice for ${was} is still on this phone. It goes to Coach when there's a signal.` : ''); };
    tracker.leave(); known(); changed(); left();
    await tracker.flush();
    left();
  });
}
