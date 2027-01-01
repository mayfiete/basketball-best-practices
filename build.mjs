// Turns the files in content/ into one page in dist/. Run: npm run build
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';

const at = p => new URL(p, import.meta.url);
const json = f => JSON.parse(readFileSync(at(`content/${f}.json`), 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const HAND = { R: 'Right', L: 'Left' };

const drills = json('drills'), rec = json('recording'), rules = json('rules'), practice = json('practice'), videos = json('videos');

/* ---------- drills ---------- */
// Follows the ball from hand to hand, and stops the build if a sequence can't be done.
export function endHand(start, seq) {
  let h = start;
  for (const n of seq) {
    const m = drills.moves[n];
    if (!m) throw Error(`There is no move ${n}`);
    if (m.from !== 'either' && m.from !== h) throw Error(`Move ${n} can't start in the ${HAND[h]} hand: ${seq}`);
    h = m.to === 'other' ? (h === 'R' ? 'L' : 'R') : m.to;
  }
  return h;
}
const chips = seq => seq.map(n => `<i>${n}</i>`).join('');
const layup = s => `${HAND[endHand(s.start, s.seq || s.cones.flat())]} side layup`;

// One row of a level: the numbers to show, and the words beside them
function describe(block, s) {
  if (block.type === 'called') {
    endHand(s.start, s.loop);
    const times = s.calls / s.loop.length;
    return { rows: s.loop.length === 8 ? [s.loop.slice(0, 4), s.loop.slice(4)] : [s.loop], note: `${times} times${s.own ? ', then your own pace' : ''}` };
  }
  if (block.type === 'trips') {
    const same = s.cones.every(c => `${c}` === `${s.cones[0]}`);
    return same ? { rows: [s.cones[0]], note: `at every cone. ${layup(s)}` } : { rows: [s.cones.flat()], note: `one per cone. ${layup(s)}` };
  }
  if (block.type === 'go') return { rows: [s.seq], note: `then go! ${layup(s)}` };
  endHand(s.start, s.seq);
  return { rows: [s.seq], note: `a call every ${s.every} seconds` };
}

const track = []; // what the player shows, and when
const levels = drills.blocks.map(b => {
  const t = rec.timings?.[b.id] || [], sets = b.sets || [];
  const [, tag, name] = b.title.match(/^(.+?): (.+)$/) || [, b.title, 'Get some water'];
  if (!sets.length && t.length) track.push({ t: t[0], tag, hand: '', rows: [], note: name, id: b.id });
  const rows = sets.map((s, i) => {
    const d = describe(b, s), id = `${b.id}-${i + 1}`;
    if (t[i] != null) track.push({ t: t[i], tag, hand: `${HAND[s.start]} hand`, ...d, id });
    return `<li id="${id}"><span>${HAND[s.start]} hand</span><div class="nums">${d.rows.map(r => `<p>${chips(r)}</p>`).join('')}</div><small>${esc(d.note)}</small></li>`;
  }).join('');
  const jump = t.length ? `<button class="jump" data-t="${t[0]}" aria-label="Play ${esc(tag)} from ${clock(t[0])}">${clock(t[0])}</button>` : '';
  return sets.length
    ? `<article class="level"><header><div><h3>${esc(tag)}</h3><p>${esc(name)}</p></div>${jump}</header><ol>${rows}</ol></article>`
    : `<article class="rest" id="${b.id}"><div><h3>${esc(tag)}</h3><p>${esc(name)}</p></div>${jump}</article>`;
}).join('');
track.sort((a, b) => a.t - b.t);

/* ---------- the six moves, seen from above ---------- */
// Each picture: the feet, the ball's path, and where the arrowheads sit as [x, y, direction in degrees]
const SIDE_BY_SIDE = [[44, 54], [76, 54]];
const PICTURES = {
  1: { feet: [[46, 26], [74, 78]], path: 'M100 52 Q60 50 24 46', start: [100, 52], tips: [[22, 46, 187]] },
  2: { feet: [[46, 78], [74, 26]], path: 'M20 52 Q60 50 96 46', start: [20, 52], tips: [[98, 46, -7]] },
  3: { feet: SIDE_BY_SIDE, path: 'M98 40 Q60 0 22 40', tips: [[20, 43, 133], [100, 43, 47]] },
  4: { feet: SIDE_BY_SIDE, path: 'M98 66 Q60 106 22 66', tips: [[20, 63, 227], [100, 63, -47]] },
  5: { feet: SIDE_BY_SIDE, path: 'M100 76 C98 52 58 46 58 28 C58 10 86 14 97 25', start: [100, 76], tips: [[101, 29, 46]] },
  6: { feet: SIDE_BY_SIDE, path: 'M20 76 C22 52 62 46 62 28 C62 10 34 14 23 25', start: [20, 76], tips: [[19, 29, 134]] },
};
const INK = '#131a3a';
const moves = Object.entries(drills.moves).map(([n, m]) => {
  const p = PICTURES[n];
  const feet = p.feet.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="16" fill="#c9d0f2"/>`).join('');
  const tips = p.tips.map(([x, y, d]) => `<path d="M7 0-7-8V8Z" fill="${INK}" transform="translate(${x} ${y}) rotate(${d})"/>`).join('');
  const ball = p.start ? `<circle cx="${p.start[0]}" cy="${p.start[1]}" r="8" fill="#ff7a2b"/>` : '';
  return `<li><strong>${n}</strong><svg viewBox="0 0 120 104" aria-hidden="true">${feet}<path d="${p.path}" fill="none" stroke="${INK}" stroke-width="4"/>${tips}${ball}<text x="6" y="100">L</text><text x="114" y="100" text-anchor="end">R</text></svg><p>${esc(m.name)}</p></li>`;
}).join('');

/* ---------- the rest ---------- */
const ruleCards = rules.map(r => `<article${r.pending ? ' class="pending"' : ''}><h3>${esc(r.title)}</h3>${r.pending ? `<p>${esc(r.pending)}</p>` : `<ul>${r.items.map(i => `<li>${rich(i)}</li>`).join('')}</ul>${r.note ? `<small>${esc(r.note)}</small>` : ''}`}</article>`).join('');
const groups = practice.groups.map(g => `<article><h3>${esc(g.title)}</h3><dl>${g.drills.map(d => `<dt>${esc(d.name)}</dt><dd>${esc(d.how)}</dd>`).join('')}</dl></article>`).join('');
const total = practice.home.steps.reduce((a, s) => a + s.min, 0);
const home = practice.home.steps.map(s => `<li style="flex-grow:${s.min}"><b>${s.min} min</b>${esc(s.what)}</li>`).join('');
const tests = practice.check.tests.map(t => `<li><b>${esc(t.name)}</b> ${esc(t.how)}</li>`).join('');
const videoCards = videos.length
  ? videos.map(v => {
    if (!v.file && !/^[\w-]{11}$/.test(v.youtube || '')) throw Error(`Video "${v.title}" needs a file or a YouTube id`);
    const player = v.file ? `<video controls playsinline preload="metadata" src="media/${esc(v.file)}"></video>` : `<iframe src="https://www.youtube-nocookie.com/embed/${v.youtube}" title="${esc(v.title)}" loading="lazy" allowfullscreen></iframe>`;
    return `<figure>${player}<figcaption><b>${esc(v.title)}</b> ${esc(v.about || '')}</figcaption></figure>`;
  }).join('')
  : '<p class="empty">Coach will post videos here. Until then, the recording has you covered.</p>';

const fill = {
  css: readFileSync(at('src/style.css'), 'utf8'), js: readFileSync(at('src/player.js'), 'utf8'),
  levels, moves, rules: ruleCards, groups, credit: esc(practice.credit), home, homeTitle: esc(practice.home.title), total,
  tests, checkTitle: esc(practice.check.title), checkNote: esc(practice.check.note), videos: videoCards,
  recTitle: esc(rec.title), recAbout: esc(rec.about), audio: esc(rec.audio), sheet: esc(rec.sheet), length: clock(rec.length),
  track: JSON.stringify([...track, ...(rec.end ? [{ t: rec.end, tag: 'Finish', hand: '', rows: [], note: 'Great work today', id: '' }] : [])]).replace(/</g, '\\u003c'),
};
const html = readFileSync(at('src/page.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in fill)) throw Error(`Nothing to put in {{${k}}}`);
  return fill[k];
});

for (const f of [rec.audio, rec.sheet, ...videos.map(v => v.file).filter(Boolean)]) if (!existsSync(at(`media/${f}`))) throw Error(`media/${f} is missing`);
rmSync(at('dist'), { recursive: true, force: true });
mkdirSync(at('dist'), { recursive: true });
cpSync(at('media'), at('dist/media'), { recursive: true });
cpSync(at('src/fonts'), at('dist/fonts'), { recursive: true });
writeFileSync(at('dist/index.html'), html);
console.log(`Built dist/index.html: ${drills.blocks.length} blocks, ${track.length} moments in the recording, ${videos.length} videos`);
