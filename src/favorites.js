{
  // Favorite videos, saved on this phone only. Any button from star() stays in step with the others for the same video.
  const KEY = 'favorites';
  let mine = [];
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s)) mine = s.filter(x => typeof x === 'string'); } catch { /* private browsing: it works, it just forgets */ }
  const paint = b => { const on = mine.includes(b.dataset.fav); b.setAttribute('aria-pressed', on); b.textContent = on ? '\u2605' : '\u2606'; };
  globalThis.favorites = {
    all: () => [...mine],
    star(id, name) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'fav' });
      b.dataset.fav = id; b.setAttribute('aria-label', `Favorite: ${name}`);
      b.addEventListener('click', () => {
        mine = mine.includes(id) ? mine.filter(x => x !== id) : [...mine, id];
        try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* as above */ }
        document.querySelectorAll('.fav').forEach(paint);
        dispatchEvent(new CustomEvent('favorites', { detail: b }));
      });
      paint(b);
      return b;
    },
  };
}
