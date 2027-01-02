{
  // Helps people put the site on their home screen. Chrome can ask for them. An iPhone can't, so it gets the steps.
  const $ = id => document.getElementById(id), app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let prompt;
  const show = on => { $('install').hidden = !on; };
  if (!app && apple) { $('installsteps').hidden = false; show(true); }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('installgo').hidden = false; show(true); });
  addEventListener('appinstalled', () => show(false));
  $('installgo').addEventListener('click', async () => {
    if (!prompt) return;
    const p = prompt;
    prompt = null; // it can only be used once
    p.prompt();
    await p.userChoice;
    show(false);
  });
}
