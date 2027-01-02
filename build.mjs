// Turns the files in content/ into the pages in dist/: home, and one for each skill. Run: npm run build
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, statSync, readdirSync } from 'node:fs';

const at = p => new URL(p, import.meta.url);
const json = f => JSON.parse(readFileSync(at(`content/${f}.json`), 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const HAND = { R: 'Right', L: 'Left' };

const drills = json('drills'), rec = json('recording'), rules = json('rules'), practice = json('practice'), advanced = json('advanced'), homework = json('homework'), videos = json('videos'), workout = json('workout'), inspiration = json('inspiration');
const PAGES = ['dribbling', 'shooting', 'passing', 'defense', 'cardio'].map(id => ({ id, ...json(id) }));
const skills = []; // every skill that gets its own example video

/* ---------- example videos ---------- */
// A pasted YouTube link of any kind, or an https link straight to an mp4 or webm
export function readVideo(link) {
  let u;
  try { u = new URL(link); } catch { throw Error(`"${link}" isn't a full link. Start it with https://`); }
  const host = u.hostname.replace(/^(www|m)\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1)
    : ['youtube.com', 'youtube-nocookie.com'].includes(host) ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] : null;
  if (id && /^[\w-]{11}$/.test(id)) return { youtube: id };
  if (u.protocol === 'https:' && /\.(mp4|webm)$/i.test(u.pathname)) return { file: u.href };
  throw Error(`"${link}" isn't a YouTube link or an https link to an .mp4 or .webm`);
}
function video(id, name, group = 'Dribbling drills') {
  skills.push({ id, name, group });
  if (!(id in videos)) throw Error(`content/videos.json needs a line for "${id}"`);
  return spotFor(id, name);
}
// The library shows each skill's name on its button. Everywhere else the name is already beside it.
function spotFor(id, name, says) {
  const spot = `data-skill="${id}" data-name="${esc(name)}"${says ? ` data-says="${esc(says)}"` : ''}`; // a clip uploaded on the coach page takes this spot
  if (!videos[id]) return `<p class="soon" ${spot}>${says ? `${esc(says)}: video` : 'Video'} coming soon</p>`;
  const v = readVideo(videos[id]);
  return `<button class="watch" ${spot} ${v.youtube ? `data-youtube="${v.youtube}"` : `data-file="${esc(v.file)}"`}>${esc(says || 'Watch the example')}</button>`;
}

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
const chips = seq => seq.map(n => `<i class="m${n}">${n}</i>`).join('');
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
const parts = []; // the levels and breaks, for the strip under the board
const levels = drills.blocks.map(b => {
  const t = rec.timings?.[b.id] || [], sets = b.sets || [];
  const [, tag, name] = b.title.match(/^(.+?): (.+)$/) || [, b.title, 'Get some water'];
  if (!sets.length && t.length) track.push({ t: t[0], tag, hand: '', rows: [], note: name, id: b.id });
  const rows = sets.map((s, i) => {
    const d = describe(b, s), id = `${b.id}-${i + 1}`;
    if (t[i] != null) track.push({ t: t[i], tag, hand: `${HAND[s.start]} hand`, ...d, id });
    return `<li id="${id}"><span>${HAND[s.start]} hand</span><div class="nums">${d.rows.map(r => `<p>${chips(r)}</p>`).join('')}</div><small>${esc(d.note)}</small></li>`;
  }).join('');
  const jump = t.length ? `<button class="jump" data-t="${t[0]}" aria-label="Play ${esc(tag)} from ${clock(t[0])}"><span class="tri"></span>${clock(t[0])}</button>` : '';
  if (t.length) parts.push({ t: t[0], name: tag, wet: !sets.length });
  return sets.length
    ? `<article class="level"><details><summary><h3>${esc(tag)}</h3><span>${esc(name)}</span></summary><ol>${rows}</ol></details>${jump}</article>`
    : `<article class="rest" id="${b.id}"><h3>${esc(tag)}</h3><p>${esc(name)}</p>${jump}</article>`;
}).join('');
track.sort((a, b) => a.t - b.t);
const strip = [{ t: 0, name: '' }, ...parts].map((p, i, all) => `<span style="flex-grow:${Math.round((all[i + 1]?.t ?? rec.end ?? rec.length) - p.t)}"${p.wet ? ' class="wet"' : ''}>${p.wet ? '' : p.name.replace(/\D/g, '')}</span>`).join('');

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
const moves = Object.entries(drills.moves).map(([n, m]) => {
  const p = PICTURES[n];
  const feet = p.feet.map(([x, y]) => `<ellipse fill="currentColor" opacity=".3" cx="${x}" cy="${y}" rx="9" ry="17"/>`).join('');
  const tips = p.tips.map(([x, y, d]) => `<path fill="currentColor" d="M9 0-7-9V9Z" transform="translate(${x} ${y}) rotate(${d})"/>`).join('');
  const ball = p.start ? `<circle cx="${p.start[0]}" cy="${p.start[1]}" r="9" fill="#ff7a2b" stroke="#fff" stroke-width="2"/>` : '';
  return `<li class="m${n}"><strong>${n}</strong><svg viewBox="0 0 120 104" aria-hidden="true">${feet}<path fill="none" stroke="currentColor" stroke-width="5" d="${p.path}"/>${tips}${ball}<text x="6" y="100">L</text><text x="114" y="100" text-anchor="end">R</text></svg><h3>${esc(m.name)}</h3>${video(`move-${n}`, `${n}. ${m.name}`, 'The six moves')}</li>`;
}).join('');

/* ---------- the rest ---------- */
const steps = d => `<ol>${d.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>`;
const drill = (d, group) => `<article class="drill"><h4>${esc(d.name)}</h4><p class="dose">${esc(d.dose)}</p>${steps(d)}${video(d.id, d.name, group)}</article>`;
const howTo = PAGES[0].moves.map(m => `<li><div><div class="nums"><p>${chips(m.nums)}</p></div><h3>${esc(m.name)}</h3></div><div class="drill">${steps(m)}<p class="fix">${esc(m.fix)}</p></div></li>`).join('');
const bullets = items => items.map(i => `<li>${rich(i)}</li>`).join('');
const ruleRows = list => list.map(r => `<li${r.pending ? ' class="pending"' : ''}><h3>${esc(r.title)}</h3>${r.pending ? `<p>${esc(r.pending)}</p>` : `<ul class="lines">${bullets(r.items)}</ul>`}</li>`).join('');
const groups = practice.groups.map(g => `<section><h3>${esc(g.title)}</h3><div>${g.drills.map(d => drill(d)).join('')}</div></section>`).join('');
const total = practice.home.steps.reduce((a, s) => a + s.min, 0);
const home = practice.home.steps.map(s => `<li style="flex-grow:${s.min}"><b>${s.min} min</b>${esc(s.what)}</li>`).join('');
const tests = practice.check.tests.map(t => `<li><b>${esc(t.name)}</b> ${esc(t.how)}</li>`).join('');

/* ---------- the advanced section ---------- */
const check = c => `<li><label><input type="checkbox" id="${c.id}"${c.auto ? ` data-auto="${c.auto}"` : ''}><span>${esc(c.text)}</span></label></li>`;
const list = (title, items) => `<div><h5>${title}</h5><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`;
const combos = d => d.combos ? `<ul class="combos">${d.combos.map(c => { endHand(c.start, c.seq); return `<li><span>${HAND[c.start]} hand</span><div class="nums"><p>${chips(c.seq)}</p></div></li>`; }).join('')}</ul>` : '';
const credit = d => {
  if (!d.source) return `<p class="credit">${esc(d.credit)}</p>`;
  const s = advanced.sources[d.source];
  if (!s) throw Error(`No source called "${d.source}"`);
  return `<p class="credit">${esc(d.credit)} <a href="${esc(s.url)}" rel="noopener">${esc(s.label)}</a></p>`;
};
const advLevels = advanced.levels.map((l, i) => `<article class="adv" id="${l.id}" data-level="${i + 1}"><header><h3>Level ${i + 1}: ${esc(l.title)}</h3><p class="state"></p></header><div class="open">
<p>${esc(l.why)}</p>${l.drills.map(d => `<section><h4>${esc(d.name)}</h4><p class="dose">${esc(d.dose)}</p>${video(d.id, d.name, 'Advanced')}<ol>${d.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>${combos(d)}<div class="pair">${list('Think about', d.cues)}${list('Watch out for', d.mistakes)}</div>${credit(d)}</section>`).join('')}
<fieldset class="ready"><legend>${i + 1 < advanced.levels.length ? `Ready for level ${i + 2} when you can do` : 'Finished when you can do'}</legend><ul>${l.ready.map(check).join('')}</ul></fieldset></div></article>`).join('');

/* ---------- the other skill pages ---------- */
const WHERE = { home: 'On your own', practice: 'At practice' };
const skillDrills = p => {
  for (const d of p.drills) if (!WHERE[d.where]) throw Error(`"where" for "${d.id}" has to be one of: ${Object.keys(WHERE).join(', ')}`);
  return Object.entries(WHERE).map(([where, title]) => `<section><h3>${title}</h3><div>${p.drills.filter(d => d.where === where).map(d => drill(d, p.title)).join('')}</div></section>`).join('');
};
const drillsFor = Object.fromEntries(PAGES.slice(1).map(p => [p.id, skillDrills(p)])); // lists their video spots, so it comes before the check below

/* ---------- the 30-minute workout ---------- */
// One player, one ball. Each mix goes around every skill twice, and the clock has to come to 30 minutes.
for (const v of workout.videos) video(v.id, v.name, v.group);
const wDrill = id => workout.drills.find(d => d.id === id) || (() => { throw Error(`content/workout.json has no drill called "${id}"`); })();
workout.mixes.forEach((m, i) => {
  if (new Set(m).size !== m.length) throw Error(`Workout ${i + 1} has the same drill twice`);
  if (m.length !== workout.order.length * 2) throw Error(`Workout ${i + 1} needs ${workout.order.length * 2} drills`);
  m.forEach((id, n) => { const want = workout.order[n % workout.order.length]; if (wDrill(id).skill !== want) throw Error(`Workout ${i + 1}, drill ${n + 1} should be ${want}, and "${id}" isn't`); });
});
for (const d of workout.drills) if (!d.extra && !workout.mixes.flat().includes(d.id)) throw Error(`No workout uses "${d.id}". Put it in one, or give it "extra": true`);
workout.levels.forEach((name, i) => workout.order.forEach(s => { if (workout.drills.filter(d => d.skill === s && d.levels.includes(i + 1)).length < 2) throw Error(`${name} needs at least two ${s} drills`); }));
const wSecs = workout.seconds, wTotal = wSecs.warm + wSecs.water + wSecs.cool + workout.mixes[0].length * (wSecs.ready + wSecs.work);
if (wTotal !== 1800) throw Error(`The workout comes to ${clock(wTotal)}, not 30:00. Change "seconds" in content/workout.json`);
const wHalf = workout.order.length;
const training = {
  code: readFileSync(at('src/code.html'), 'utf8'),
  title: esc(workout.title), line: esc(workout.line), need: bullets(workout.need), safe: bullets(workout.safe),
  dots: workout.mixes[0].map(() => '<i></i>').join(''),
  picks: workout.mixes.map((_, i) => `<button aria-pressed="false">Workout ${i + 1}</button>`).join(''),
  mixes: workout.mixes.map((m, i) => `<div class="mix"><h3>Workout ${i + 1}</h3><div class="laps">${[0, 1].map(lap => `<div><h4>${lap ? 'Second' : 'First'} time around</h4><ol>${m.slice(lap * wHalf, (lap + 1) * wHalf).map(id => `<li><span>${esc(wDrill(id).skill)}</span><b>${esc(wDrill(id).name)}</b></li>`).join('')}</ol></div>`).join('')}</div></div>`).join(''),
  drills: workout.order.map(s => `<section id="${s.toLowerCase()}"><h3>${esc(s)}</h3><div>${workout.drills.filter(d => d.skill === s).map(d => `<article class="drill" id="w-${d.id}" data-kind="${esc(s)}"><h4>${esc(d.name)}</h4><p class="dose">${esc(d.goal)}</p>${steps(d)}${spotFor(d.video, d.name)}</article>`).join('')}</div></section>`).join(''),
};

/* ---------- a picture for each skill ---------- */
// Drawn the way coaches draw plays: a wavy line is a dribble, dashes are a pass or shot, a solid line is a run
const INK = '#131a3a';
const ball = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#ff7a2b" stroke="${INK}" stroke-width="2"/>`;
const player = (x, y) => `<circle cx="${x}" cy="${y}" r="11" fill="#fff" stroke="${INK}" stroke-width="4"/>`;
const tip = (x, y, d) => `<path d="M9 0-7-9V9Z" fill="${INK}" transform="translate(${x} ${y}) rotate(${d})"/>`;
const line = (d, dash = '') => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"${dash && ` stroke-dasharray="${dash}"`}/>`;
const HALF = '<path d="M200 10H150A50 50 0 0 0 150 110H200" fill="none" stroke="#fff" stroke-width="3"/><path d="M200 38H148V82H200" fill="#2338b8" stroke="#fff" stroke-width="3"/><circle cx="184" cy="60" r="7" fill="none" stroke="#ff7a2b" stroke-width="4"/>';
const ART = {
  dribbling: HALF + line('M30 60Q40 34 50 60T70 60T90 60T110 60T130 60H140') + tip(146, 60, 0) + ball(22, 60),
  shooting: HALF + player(62, 88) + line('M72 74Q118 4 172 48', '2 10') + tip(175, 52, 48) + ball(70, 76),
  passing: HALF + line('M44 88 84 36', '2 10') + tip(88, 31, -52) + line('M108 30 124 78', '2 10') + tip(126, 84, 72) + player(36, 98) + player(98, 22) + player(130, 98) + ball(47, 84),
  defense: HALF + player(48, 60) + ball(62, 52) + line('M84 50 104 70M104 50 84 70') + line('M94 40V24M94 80V96') + tip(94, 18, -90) + tip(94, 102, 90),
  cardio: '<path d="M14 6V114M58 6V114M100 6V114M142 6V114M186 6V114" stroke="#fff" stroke-width="3"/>' + line('M14 26H50M14 50H92M14 74H134M14 98H178') + tip(50, 26, 0) + tip(92, 50, 0) + tip(134, 74, 0) + tip(178, 98, 0),
};
const picture = id => `<svg class="art" viewBox="0 0 200 120" aria-hidden="true"><rect width="200" height="120" fill="#f0bf7e"/>${ART[id]}</svg>`;

/* ---------- extra parts a skill page can have ---------- */
// Yes and no pictures, side by side
const label = (x, y, s, at = 'middle') => `<text x="${x}" y="${y}" text-anchor="${at}">${s}</text>`;
const flight = (d, x, y, r) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round"/><path d="M9 0-7-9V9Z" fill="#fff" transform="translate(${x} ${y}) rotate(${r})"/>`;
const figure = (label, words, art) => `<figure><svg viewBox="0 0 240 264" role="img" aria-label="${label}">${art}</svg><figcaption>${words}</figcaption></figure>`;
// The guide hand from above, hoop at the top: clean on the left, a pushing thumb on the right
const HANDS = (() => {
  const hoop = '<path d="M84 12H156" stroke="#fff" stroke-width="5"/><circle cx="120" cy="32" r="15" fill="none" stroke="#ff7a2b" stroke-width="5"/>';
  const ball = '<circle cx="120" cy="170" r="36" fill="#ff7a2b"/><path d="M84 170H156M120 134V206" stroke="#131a3a" stroke-width="3"/>';
  const shooting = '<path d="M102 204V186M114 206V180M126 206V180M138 204V186" stroke="#f0bf7e" stroke-width="10" stroke-linecap="round"/><rect x="95" y="200" width="50" height="34" rx="14" fill="#f0bf7e"/>';
  const names = label(120, 254, 'Shooting hand') + label(60, 114, 'Guide', 'end') + label(60, 132, 'hand', 'end');
  const base = hoop + ball + shooting + names;
  return `<div class="hands">${figure('Seen from above: the guide hand is flat on the side of the ball, and the shot goes straight to the hoop', '<b>Yes.</b> Flat on the side. The ball goes straight.',
    base + '<rect x="68" y="138" width="17" height="62" rx="8.500" fill="#fff"/>' + flight('M120 124V66', 120, 60, -90))}${figure('Seen from above: the guide hand thumb reaches behind the ball and pushes, and the shot misses to the side', '<b>No.</b> The thumb pushes. The ball goes sideways.',
    base + '<rect x="66" y="146" width="17" height="62" rx="8.500" fill="#fff" transform="rotate(-14 74 177)"/><path d="M80 204 98 190" stroke="#fff" stroke-width="13" stroke-linecap="round"/>' + flight('M126 124Q140 86 172 56', 177, 51, -45))}</div><p class="foot">Looking down at a right-handed shot. Left-handed? Flip it.</p>`;
})();
// Passing from above: away from the defender on the left, right at the defender on the right
const LANES = (() => {
  const who = (x, y) => `<circle cx="${x}" cy="${y}" r="15" fill="#fff"/>`;
  const base = who(120, 206) + '<circle cx="134" cy="192" r="10" fill="#ff7a2b"/>' + who(120, 58) + '<path d="M78 84 98 104M98 84 78 104" stroke="#f0bf7e" stroke-width="7" stroke-linecap="round"/>'
    + label(120, 244, 'You') + label(120, 32, 'Teammate') + label(68, 99, 'Defender', 'end');
  return `<div class="hands">${figure('Seen from above: the defender is on the left, so the pass goes to the right side of your teammate', '<b>Yes.</b> Pass to the open side.',
    base + flight('M140 176Q156 126 149 86', 147, 78, -100))}${figure('Seen from above: the pass goes on the left side, right to the defender', '<b>No.</b> Right to the defender.',
    base + flight('M126 178 105 124', 102, 116, -110))}</div><p class="foot">Defender on the other side? Flip it.</p>`;
})();
// Guarding from above: in front of the hoop on the left, beaten on the right
const GUARD = (() => {
  const base = '<path d="M84 12H156" stroke="#fff" stroke-width="5"/><circle cx="120" cy="32" r="15" fill="none" stroke="#ff7a2b" stroke-width="5"/><circle cx="120" cy="206" r="15" fill="#fff"/><circle cx="134" cy="192" r="10" fill="#ff7a2b"/>' + label(120, 244, 'Their player');
  const you = (x, y) => `<path d="M${x - 11} ${y - 11}L${x + 11} ${y + 11}M${x + 11} ${y - 11}L${x - 11} ${y + 11}" stroke="#f0bf7e" stroke-width="8" stroke-linecap="round"/>`;
  return `<div class="hands">${figure('Seen from above: you stand between their player and the hoop, so there is no way through', '<b>Yes.</b> In front of them. No way through.',
    base + you(120, 128) + label(96, 133, 'You', 'end') + flight('M122 176V162', 122, 156, -90))}${figure('Seen from above: you reach from the side, and their player has a clear path to the hoop', '<b>No.</b> Reaching from the side. Open lane.',
    base + you(66, 184) + label(66, 164, 'You') + '<path d="M82 190H98" stroke="#f0bf7e" stroke-width="6" stroke-linecap="round"/>' + flight('M132 176Q134 116 123 66', 122, 60, -98))}</div>`;
})();
// Speed of each sprint as a bar: with rests on the left, without on the right
const SPRINTS = (() => {
  const bars = (heights, gap, wide) => heights.map((h, i) => `<rect x="${28 + i * (wide + gap)}" y="${210 - h}" width="${wide}" height="${h}" rx="5" fill="#f0bf7e"/>`).join('');
  const base = label(28, 30, 'Fast', 'start') + label(28, 240, 'Start', 'start') + label(212, 240, 'End', 'end') + '<path d="M20 212H220" stroke="#fff" stroke-width="4" stroke-linecap="round"/>';
  return `<div class="hands">${figure('Four sprints with a rest after each one, and all four are fast', '<b>Yes.</b> Rest between sprints. Every one is fast.',
    base + bars([158, 156, 154, 152], 24, 28))}${figure('Sprints with no rest, and each one is slower than the last', '<b>No.</b> No rest. Each one gets slower.',
    base + bars([158, 128, 100, 76, 56, 42], 3, 28))}</div>`;
})();
const CUE_ART = { shooting: HANDS, passing: LANES, defense: GUARD, cardio: SPRINTS };
const more = p => [
  p.steps && `<section id="steps" class="band"><h2>${esc(p.stepsTitle)}</h2><ol class="rows" id="how">${p.steps.map((s, i) => `<li><div><h3>${p.stepsInOrder ? `${i + 1}. ` : ''}${esc(s.name)}</h3>${s.when ? `<p>${esc(s.when)}</p>` : ''}</div><div class="drill">${steps(s)}<p class="fix">${esc(s.fix)}</p></div></li>`).join('')}</ol>${p.sources ? `<p class="foot">Checked against ${p.sources.map(s => `<a href="${esc(s.url)}" rel="noopener">${esc(s.label)}</a>`).join(', ')}. The drill counts are ours.</p>` : ''}</section>\n`,
  p.misses && `<section id="misses" class="band floor"><h2>${esc(p.missesTitle)}</h2><ul class="rows">${p.misses.map(m => `<li><h3>${esc(m.name)}</h3><p>${esc(m.how)}</p></li>`).join('')}</ul></section>\n`,
].filter(Boolean).join('');
const jumps = p => p.steps ? `<div class="band jumps"><p>On this page</p><a class="btn" href="#cues">${esc(p.cuesTab)}</a><a class="btn" href="#steps">${esc(p.stepsTab)}</a><a class="btn" href="#misses">${esc(p.missesTab)}</a><a class="btn" href="#rules">Rules to know</a><a class="btn" href="#drills">Drills</a></div>\n` : '';

const unknown = Object.keys(videos).filter(k => !skills.some(s => s.id === k));
if (unknown.length) throw Error(`content/videos.json has lines for skills that aren't on the page: ${unknown}`);

const spots = ['The six moves', 'Dribbling drills', 'Advanced', ...PAGES.slice(1).map(p => p.title), 'Rebounding'].map(g => `<h3>${g}</h3><ul>${skills.filter(s => s.group === g).map(s => `<li data-skill="${s.id}" data-name="${esc(s.name)}"${videos[s.id] ? ' data-link' : ''}></li>`).join('')}</ul>`).join('');

const css = ['tokens', 'style'].map(f => readFileSync(at(`src/${f}.css`), 'utf8')).join('');
const script = (...names) => names.map(f => readFileSync(at(`src/${f}.js`), 'utf8')).join('\n');
const SITE = 'Basketball Best Practices';
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23ff7a2b'/%3E%3Cpath d='M1 16h30M16 1v30M5 5q9 11 0 22M27 5q-9 11 0 22' fill='none' stroke='%23131a3a' stroke-width='2'/%3E%3C/svg%3E";
// What lets a phone put the site on its home screen, and open it with no signal
// The script in the head runs before anything is drawn, so the page starts out the right shape instead of jumping into it:
// js shows the controls that need scripts, and coded means this phone has a player's code saved.
const app = '<script>document.documentElement.classList.add(\'js\');try{if(JSON.parse(localStorage.getItem(\'player-code\')))document.documentElement.classList.add(\'coded\')}catch{}</script>\n<link rel="manifest" href="/site.webmanifest">\n<link rel="apple-touch-icon" href="/icons/icon-180.png">\n<script>if (\'serviceWorker\' in navigator) addEventListener(\'load\', () => navigator.serviceWorker.register(\'/sw.js\').catch(() => {}));</script>';
const manifest = {
  name: SITE, short_name: 'Basketball', id: '/', start_url: '/', scope: '/', display: 'standalone', background_color: '#131a3a', theme_color: '#131a3a',
  icons: [192, 512].flatMap(n => ['any', 'maskable'].map(purpose => ({ src: `/icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose }))),
};
// The same five links on every page. On a skill page, a second row goes to the other skills.
const MENU = [['Home', '/', 'index'], ['Workout', '/workout', 'workout'], ['Skills', '/#skills', 'skills'], ['Videos', '/videos', 'videos'], ['Rules', '/#team', 'rules']];
const nav = (here, within) => { // within: a page inside that part of the menu, not the page itself
  const skill = PAGES.some(p => p.id === here), on = skill ? 'skills' : here;
  return `<nav class="menu" aria-label="Site">${MENU.map(([name, to, id]) => `<a href="${to}"${id === on ? ` aria-current="${skill || within ? 'true' : 'page'}"` : ''}>${name}</a>`).join('')}</nav>${skill ? `<nav class="menu skillrow" aria-label="Skills">${PAGES.map(p => `<a href="/${p.id}"${p.id === here ? ' aria-current="page"' : ''}>${esc(p.title)}</a>`).join('')}</nav>` : ''}`;
};
const fill = {
  css, icon, app, nav: nav('dribbling'), cues: bullets(PAGES[0].cues), js: script('player', 'track', 'favorites', 'video', 'unlock', 'homework'),
  levels, strip, moves, howTo, rules: bullets(PAGES[0].rules), groups, credit: esc(practice.credit), home, homeTitle: esc(practice.home.title), total,
  tests, checkTitle: esc(practice.check.title), checkNote: esc(practice.check.note),
  advTitle: esc(advanced.title), advIntro: esc(advanced.intro), advFine: esc(advanced.fine), advRoutine: esc(advanced.routine), advDone: esc(advanced.done),
  hwTitle: esc(homework.title), hwIntro: esc(homework.intro), hwSure: esc(homework.sure), hwVideoHelp: esc(homework.videoHelp), hwPrivacy: esc(homework.privacy),
  hwWeeks: Array.from({ length: homework.weeks }, (_, i) => `<label><input type="radio" name="hwweek" value="${i + 1}" id="hww-${i + 1}"><span>${i + 1}</span></label>`).join(''),
  hwDid: homework.did.map(d => `<label><input type="checkbox" value="${esc(d.id)}" id="hwd-${esc(d.id)}"><span>${esc(d.text)}</span></label>`).join(''),
  gateTitle: esc(advanced.gate.title), gateHow: esc(advanced.gate.how), gate: advanced.gate.checks.map(check).join(''), advLevels,
  recTitle: esc(rec.title), recAbout: esc(rec.about), audio: esc(rec.audio), sheet: esc(rec.sheet), length: clock(rec.length), seconds: rec.length, minutes: Math.round(rec.length / 60), size: Math.round(statSync(at(`media/${rec.audio}`)).size / 1e6),
  track: JSON.stringify([...track, ...(rec.end ? [{ t: rec.end, tag: 'Finish', hand: '', rows: [], note: 'Great work today', id: '' }] : [])]).replace(/</g, '\\u003c'),
};
const into = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in values)) throw Error(`Nothing to put in {{${k}}}`);
  return values[k];
});
const src = f => readFileSync(at(`src/${f}.html`), 'utf8');
const html = into(src('dribbling'), fill);

/* ---------- home, and the other skills ---------- */
const framed = values => into(src('frame'), { css, icon, app, nav: nav(), about: 'Dribbling, shooting, passing, defense and cardio for our team, and the game rules in short.', motto: 'Work hard. Share the ball.', extra: '', ...values });
const SCREEN = '<dialog id="screen" aria-labelledby="screenname"><header><b id="screenname"></b><button id="screenclose">Close</button></header><div id="screenbox"></div><a id="screenlink" rel="noopener">Open it on YouTube</a></dialog>';
// Links from when everything was on one page still land in the right place
const MOVED = "<script>if (['#board', '#numbers', '#workout', '#drills', '#homework', '#advanced'].includes(location.hash)) location.replace('/dribbling' + location.hash);</script>";
// The video library: every video spot on the site, by skill, with a way back to the steps
const LIBRARY = [
  { group: 'The six moves', id: 'moves', to: '/dribbling#numbers' },
  { group: 'Dribbling drills', id: 'dribbling', to: '/dribbling#drills' },
  { group: 'Advanced', title: 'Advanced dribbling', id: 'advanced', to: '/dribbling#advanced' },
  ...PAGES.slice(1).map(p => ({ group: p.title, id: p.id, to: `/${p.id}#drills` })),
  { group: 'Rebounding', id: 'rebounding', to: '/workout#rebounding' },
];
const lost = skills.filter(s => !LIBRARY.some(l => l.group === s.group));
if (lost.length) throw Error(`The video library has no section for: ${lost.map(s => s.id)}`);
const library = {
  code: src('code'),
  count: skills.length,
  tabs: LIBRARY.map(l => `<a class="btn" href="#${l.id}">${esc(l.title || l.group)}</a>`).join(''),
  groups: LIBRARY.map((l, i) => `<section id="${l.id}" class="band${['', ' floor', ' night'][i % 3]}"><h2>${esc(l.title || l.group)}</h2><ul class="library">${skills.filter(s => s.group === l.group).map(s => `<li>${spotFor(s.id, s.name, s.name)}</li>`).join('')}</ul><p class="foot"><a href="${l.to}">Read the steps</a>${l.id !== 'rebounding' && workout.videos.some(v => v.group === l.group) ? ` <a href="/workout#${l.id}">Steps for the solo drills</a>` : ''}</p></section>`).join('\n'),
};
// Videos to get fired up, not to learn a skill from: no star, and nothing to count
function inspire(v) {
  const { youtube } = readVideo(v.link);
  if (!youtube) throw Error(`The inspiration video "${v.name}" needs a YouTube link`);
  if (v.start && !Number.isInteger(v.start)) throw Error(`The start of "${v.name}" should be in seconds`);
  return `<li><button class="watch" data-youtube="${youtube}" data-name="${esc(v.name)}"${v.start ? ` data-start="${v.start}"` : ''}>${esc(v.name)}</button><p class="why">${esc(v.why)} <span>${esc(v.length)}</span></p></li>`;
}
const site = {
  index: framed({ title: SITE, nav: nav('index'), extra: `${MOVED}<script>${script('install')}</script>`, body: into(src('home'), {
    tiles: PAGES.map(p => `<li><a href="/${p.id}">${picture(p.id)}<h2>${esc(p.title)}</h2><p>${esc(p.tile)}</p></a></li>`).join(''),
    facts: rules.numbers.map(x => `<li><b>${esc(x.n)}</b>${esc(x.what)}</li>`).join(''),
    inspireTitle: esc(inspiration.title), inspireLine: esc(inspiration.line), promise: bullets(rules.promise), game: ruleRows(rules.game), team: ruleRows(rules.team), source: esc(rules.source),
  }) }),
  videos: framed({ title: `Video library | ${SITE}`, about: 'Example videos for every move and drill our team works on.', nav: nav('videos'), motto: 'Watch it. Then go try it.', extra: `${SCREEN}<script>${script('track', 'favorites', 'video', 'code', 'library')}</script>`, body: into(src('videos'), library) }),
  inspiration: framed({ title: `${esc(inspiration.title)} | ${SITE}`, about: 'Short videos of great players working hard.', nav: nav('videos', true), motto: esc(inspiration.motto), extra: `${SCREEN}<script>${script('video')}</script>`, body: into(src('inspiration'), {
    title: esc(inspiration.title), line: esc(inspiration.line), fine: esc(inspiration.fine),
    groups: inspiration.groups.map((g, i) => `<section class="band${['', ' floor', ' night'][i % 3]}"><h2>${esc(g.title)}</h2><ul class="library">${g.videos.map(inspire).join('')}</ul></section>`).join('\n'),
  }) }),
  workout: framed({ title: `${esc(workout.title)} | ${SITE}`, about: esc(workout.line), nav: nav('workout'), motto: esc(workout.motto), body: into(src('workout'), { ...training, waiting: workout.order.map(() => '<li aria-hidden="true"><span>&nbsp;</span><b>&nbsp;</b><p class="mstate">&nbsp;</p><div class="watch"></div></li>').join('') }),
    extra: `${SCREEN}<script type="application/json" id="wdata">${JSON.stringify({ seconds: wSecs, mixes: workout.mixes, warm: workout.warm, water: workout.water, cool: workout.cool }).replace(/</g, '\\u003c')}</script><script>${script('track', 'favorites', 'video', 'code', 'sound', 'workout')}</script>` }),
  dribbling: html,
  ...Object.fromEntries(PAGES.slice(1).map(p => [p.id, framed({
    title: `${esc(p.title)} | ${SITE}`, about: esc(`${p.title} for our team. ${p.line}`), nav: nav(p.id), motto: esc(p.motto), extra: `${SCREEN}<script>${script('track', 'favorites', 'video')}</script>`,
    body: into(src('skill'), { title: esc(p.title), line: esc(p.line), picture: picture(p.id), jumps: jumps(p), more: more(p), cuesTitle: esc(p.cuesTitle || 'Remember'), cuesNote: p.cuesNote ? `<p>${esc(p.cuesNote)}</p>` : '', cuesArt: CUE_ART[p.id] || '', cues: bullets(p.cues), rules: bullets(p.rules), drills: drillsFor[p.id] }),
  })])),
};

/* ---------- more pages ---------- */
// Every file in src/pages/ becomes a page in the same frame and look. Its first line is its title.
const pages = readdirSync(at('src/pages')).filter(f => f.endsWith('.html')).map(f => {
  const [, title, body] = readFileSync(at(`src/pages/${f}`), 'utf8').match(/^<!-- (.+?) -->\r?\n([^]*)$/) || [];
  if (!title) throw Error(`src/pages/${f} needs its title on the first line, like <!-- Parents -->`);
  if (site[f.slice(0, -5)]) throw Error(`src/pages/${f} has the same address as a page that's already here`);
  return { f, page: framed({ title: esc(title), body }) };
});

export function build() {
  for (const f of [rec.audio, rec.sheet]) if (!existsSync(at(`media/${f}`))) throw Error(`media/${f} is missing`);
  rmSync(at('dist'), { recursive: true, force: true });
  mkdirSync(at('dist'), { recursive: true });
  cpSync(at('media'), at('dist/media'), { recursive: true });
  for (const f of ['fonts', 'icons']) cpSync(at(`src/${f}`), at(`dist/${f}`), { recursive: true });
  writeFileSync(at('dist/site.webmanifest'), JSON.stringify(manifest));
  for (const [name, page] of Object.entries(site)) writeFileSync(at(`dist/${name}.html`), page);
  for (const p of pages) writeFileSync(at(`dist/${p.f}`), p.page);
  writeFileSync(at('dist/coach.html'), readFileSync(at('src/coach.html'), 'utf8').replace('{{spots}}', () => spots).replace('{{css}}', () => fill.css + readFileSync(at('src/coach.css'), 'utf8')));
  writeFileSync(at('dist/coach.js'), ['clip', 'board', 'coach'].map(f => readFileSync(at(`src/${f}.js`), 'utf8').replace(/^export /gm, '')).join('\n'));
  // The pages and what they need, for the phone to keep. Any change to them gives the copy a new name.
  const names = [...Object.keys(site), ...pages.map(p => p.f.slice(0, -5))], parts = ['fonts', 'icons'].flatMap(d => readdirSync(at(`src/${d}`)).filter(f => /\.(woff2|png)$/.test(f)).map(f => `${d}/${f}`));
  const files = [...names.map(n => `${n}.html`), ...parts, 'site.webmanifest'], hash = createHash('sha256');
  for (const f of files) hash.update(readFileSync(at(`dist/${f}`)));
  const keep = [...names.map(n => n === 'index' ? '/' : `/${n}`), ...parts.map(f => `/${f}`), '/site.webmanifest'];
  writeFileSync(at('dist/sw.js'), readFileSync(at('src/sw.js'), 'utf8').replace("'{{keep}}'", () => JSON.stringify(keep)).replace('{{name}}', `site-${hash.digest('hex').slice(0, 12)}`));
  console.log(`Built ${Object.keys(site).length + pages.length} pages: ${drills.blocks.length} blocks, ${track.length} moments in the recording, ${skills.filter(x => videos[x.id]).length} of ${skills.length} videos in`);
}

// Tests import this file for its checks, and only running it writes dist/
if (/build\.mjs$/.test(process.argv[1] || '')) build();
