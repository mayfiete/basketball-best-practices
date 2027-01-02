{
  // Puts a check under each video this player has watched, on any phone
  const say = text => { document.getElementById('wlistsay').textContent = text; };
  const show = seen => document.querySelectorAll('.library li').forEach(li => {
    li.querySelector('.seen')?.remove();
    if (seen.has(li.querySelector('[data-skill]').dataset.skill)) li.append(Object.assign(document.createElement('p'), { className: 'seen', textContent: '\u2713 Watched' }));
  });
  let whose = '', seen = new Set();
  async function marks() {
    const code = tracker.on ? tracker.code : '';
    if (code !== whose) { whose = code; seen = new Set(); }
    say('');
    // What's still waiting on this phone counts too, so a check shows up with no signal
    for (const x of code ? tracker.waiting() : []) if (x.kind === 'v') seen.add(x.skill);
    show(seen);
    if (!code) return;
    try {
      await tracker.flush();
      const { watched } = await tracker.watched();
      if (code === whose) show(seen = new Set([...seen, ...watched]));
    } catch (x) {
      if (code === whose) say(`Some check marks didn't load. ${x.message}`);
    }
  }
  codeBox(marks);
  document.getElementById('screen').addEventListener('close', () => setTimeout(marks, 300));
}
