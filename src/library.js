{
  // Puts a check under each video this player has watched, on any phone
  const say = text => { const p = document.getElementById('wlistsay'); if (p.textContent !== text) p.textContent = text; };
  const show = seen => document.querySelectorAll('.library li').forEach(li => {
    li.querySelector('.seen')?.remove();
    if (seen.has(li.querySelector('[data-skill]').dataset.skill)) li.append(Object.assign(document.createElement('p'), { className: 'seen', textContent: '\u2713 Watched' }));
  });
  let whose = '', seen = new Set();
  async function marks() {
    const code = tracker.on ? tracker.code : '';
    if (code !== whose) { whose = code; seen = new Set(); }
    // What's still waiting on this phone counts too, so a check shows up with no signal
    for (const x of code ? tracker.waiting() : []) if (x.kind === 'v') seen.add(x.skill);
    show(seen);
    if (!code) return say('');
    try {
      await tracker.flush();
      const { watched } = await tracker.watched();
      if (code === whose) { show(seen = new Set([...seen, ...watched])); say(''); }
    } catch (x) {
      if (code === whose) say(`Some check marks didn't load. ${tracker.lost(x) ? 'They\'ll show up when the signal is back.' : x.message}`);
      if (tracker.lost(x)) tracker.soon(marks);
    }
  }
  // A star beside every video, and the saved ones together at the top
  const list = document.getElementById('favlist'), spots = [...document.querySelectorAll('.library li')];
  const spot = li => li.querySelector('[data-skill]');
  for (const li of spots) li.append(favorites.star(spot(li).dataset.skill, spot(li).dataset.name));
  function saved() {
    const all = favorites.all().map(id => spots.find(li => spot(li).dataset.skill === id)).filter(Boolean);
    list.replaceChildren(...all.map(li => { const s = spot(li), row = document.createElement('li'); row.append(s.cloneNode(true), favorites.star(s.dataset.skill, s.dataset.name)); return row; }));
    document.getElementById('favorites').hidden = !all.length;
    show(seen);
  }
  saved();
  addEventListener('favorites', ({ detail: b }) => {
    const at = b.getBoundingClientRect().top, inside = list.contains(b);
    saved();
    if (inside) return (list.querySelector('.fav') ? document.getElementById('favtitle') : spots.find(li => spot(li).dataset.skill === b.dataset.fav).querySelector('.fav')).focus();
    // The list above just grew or shrank. Keep what they tapped under their finger.
    if (b.closest('.library')) requestAnimationFrame(() => scrollBy({ top: b.getBoundingClientRect().top - at, behavior: 'instant' }));
  });
  codeBox(marks);
  document.getElementById('screen').addEventListener('close', () => setTimeout(marks, 300));
}
