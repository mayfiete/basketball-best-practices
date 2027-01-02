{
  // Example videos open over the page, and load only when someone asks for one
  const $ = id => document.getElementById(id), screen = $('screen'), box = $('screenbox');
  let watched;
  document.addEventListener('click', e => {
    const b = e.target.closest('button.watch');
    if (!b) return;
    const { youtube, file, name, skill, start } = b.dataset; // the inspiration videos have no skill: nothing to star or count
    clearTimeout(watched);
    $('audio')?.pause();
    $('screenname').textContent = name;
    screen.querySelector('.fav')?.remove();
    if (skill) $('screenclose').before(favorites.star(skill, name));
    $('screenlink').hidden = !youtube;
    if (navigator.onLine === false) {
      $('screenlink').hidden = true;
      box.replaceChildren(Object.assign(document.createElement('p'), { className: 'nosignal', textContent: 'Videos need a signal. Try again when you have one.' }));
      return screen.showModal();
    }
    if (skill) watched = setTimeout(() => tracker.add(skill, 'v'), 15000); // open this long counts as watched
    if (youtube) {
      $('screenlink').href = `https://www.youtube.com/watch?v=${youtube}`;
      box.replaceChildren(Object.assign(document.createElement('iframe'), { src: `https://www.youtube-nocookie.com/embed/${youtube}?playsinline=1&rel=0${start ? `&start=${start}` : ''}`, title: name, allowFullscreen: true }));
    } else {
      const v = Object.assign(document.createElement('video'), { src: file, controls: true, playsInline: true });
      const [, clip] = /^\/api\/examples\/[^/]+\/([^/]+)$/.exec(file) || [];
      if (clip) v.addEventListener('play', () => tracker.add(skill, 's', { clip }), { once: true }); // Coach can't pull a clip someone has started
      box.replaceChildren(v);
    }
    screen.showModal();
  });
  $('screenclose').addEventListener('click', () => screen.close());
  screen.addEventListener('click', e => e.target === screen && screen.close());
  screen.addEventListener('close', () => { clearTimeout(watched); box.replaceChildren(); });

  // Clips the coach uploaded take their skill's spot, ahead of a pasted link
  if (document.querySelector('[data-skill]')) fetch('/api/examples').then(r => r.json()).then(({ clips = {} }) => {
    for (const spot of document.querySelectorAll('[data-skill]')) {
      const { skill, name, says } = spot.dataset;
      if (!clips[skill]) continue;
      const b = Object.assign(document.createElement('button'), { className: 'watch', textContent: says || 'Watch the example' });
      Object.assign(b.dataset, { skill, name, file: `/api/examples/${skill}/${clips[skill]}` });
      spot.replaceWith(b);
    }
  }).catch(() => { /* no storage, or offline: pasted links still work */ });
}
