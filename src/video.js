{
  // Example videos open over the page, and load only when someone asks for one
  const $ = id => document.getElementById(id), screen = $('screen'), box = $('screenbox');
  document.querySelectorAll('.watch').forEach(b => b.addEventListener('click', () => {
    const { youtube, file, name } = b.dataset;
    $('audio').pause();
    $('screenname').textContent = name;
    $('screenlink').hidden = !youtube;
    if (youtube) {
      $('screenlink').href = `https://www.youtube.com/watch?v=${youtube}`;
      box.replaceChildren(Object.assign(document.createElement('iframe'), { src: `https://www.youtube-nocookie.com/embed/${youtube}?playsinline=1&rel=0`, title: name, allowFullscreen: true }));
    } else box.replaceChildren(Object.assign(document.createElement('video'), { src: file, controls: true, playsInline: true }));
    screen.showModal();
  }));
  $('screenclose').addEventListener('click', () => screen.close());
  screen.addEventListener('click', e => e.target === screen && screen.close());
  screen.addEventListener('close', () => box.replaceChildren());
}
