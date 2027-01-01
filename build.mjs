// Turns the files in content/ into one page in dist/. Run: npm run build
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = p => new URL(p, import.meta.url);
const json = f => JSON.parse(readFileSync(at(`content/${f}.json`), 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const HAND = { R: 'Right', L: 'Left' };

const drills = json('drills'), rec = json('recording'), rules = json('rules'), practice = json('practice'), advanced = json('advanced'), homework = json('homework'), videos = json('videos');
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
function video(id, name, group = 'Practice drills') {
  skills.push({ id, name, group });
  if (!(id in videos)) throw Error(`content/videos.json needs a line for "${id}"`);
  const spot = `data-skill="${id}" data-name="${esc(name)}"`; // a clip uploaded on the coach page takes this spot
  if (!videos[id]) return `<p class="soon" ${spot}>Video coming soon</p>`;
  const v = readVideo(videos[id]);
  return `<button class="watch" ${spot} ${v.youtube ? `data-youtube="${v.youtube}"` : `data-file="${esc(v.file)}"`}>Watch the example</button>`;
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
  return `<li><strong>${n}</strong><svg viewBox="0 0 120 104" aria-hidden="true">${feet}<path d="${p.path}" fill="none" stroke="${INK}" stroke-width="4"/>${tips}${ball}<text x="6" y="100">L</text><text x="114" y="100" text-anchor="end">R</text></svg><p>${esc(m.name)}</p>${video(`move-${n}`, `${n}. ${m.name}`, 'The six moves')}</li>`;
}).join('');

/* ---------- the rest ---------- */
const ruleCards = rules.map(r => `<article${r.pending ? ' class="pending"' : ''}><h3>${esc(r.title)}</h3>${r.pending ? `<p>${esc(r.pending)}</p>` : `<ul>${r.items.map(i => `<li>${rich(i)}</li>`).join('')}</ul>${r.note ? `<small>${esc(r.note)}</small>` : ''}`}</article>`).join('');
const groups = practice.groups.map(g => `<article><h3>${esc(g.title)}</h3><dl>${g.drills.map(d => `<dt>${esc(d.name)}</dt><dd>${esc(d.how)}${video(d.id, d.name)}</dd>`).join('')}</dl></article>`).join('');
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

const unknown = Object.keys(videos).filter(k => !skills.some(s => s.id === k));
if (unknown.length) throw Error(`content/videos.json has lines for skills that aren't on the page: ${unknown}`);

const spots = ['The six moves', 'Practice drills', 'Advanced'].map(g => `<h3>${g}</h3><ul>${skills.filter(s => s.group === g).map(s => `<li data-skill="${s.id}" data-name="${esc(s.name)}"${videos[s.id] ? ' data-link' : ''}></li>`).join('')}</ul>`).join('');

const fill = {
  css: readFileSync(at('src/style.css'), 'utf8'), js: ['player', 'video', 'unlock', 'homework'].map(f => readFileSync(at(`src/${f}.js`), 'utf8')).join('\n'),
  levels, moves, rules: ruleCards, groups, credit: esc(practice.credit), home, homeTitle: esc(practice.home.title), total,
  tests, checkTitle: esc(practice.check.title), checkNote: esc(practice.check.note),
  advTitle: esc(advanced.title), advIntro: esc(advanced.intro), advFine: esc(advanced.fine), advRoutine: esc(advanced.routine), advDone: esc(advanced.done),
  hwTitle: esc(homework.title), hwIntro: esc(homework.intro), hwSure: esc(homework.sure), hwVideoHelp: esc(homework.videoHelp), hwPrivacy: esc(homework.privacy),
  hwWeeks: Array.from({ length: homework.weeks }, (_, i) => `<label><input type="radio" name="hwweek" value="${i + 1}" id="hww-${i + 1}"><span>${i + 1}</span></label>`).join(''),
  hwDid: homework.did.map(d => `<label><input type="checkbox" value="${esc(d.id)}" id="hwd-${esc(d.id)}"><span>${esc(d.text)}</span></label>`).join(''),
  gateTitle: esc(advanced.gate.title), gateHow: esc(advanced.gate.how), gate: advanced.gate.checks.map(check).join(''), advLevels,
  recTitle: esc(rec.title), recAbout: esc(rec.about), audio: esc(rec.audio), sheet: esc(rec.sheet), length: clock(rec.length),
  track: JSON.stringify([...track, ...(rec.end ? [{ t: rec.end, tag: 'Finish', hand: '', rows: [], note: 'Great work today', id: '' }] : [])]).replace(/</g, '\\u003c'),
};
const html = readFileSync(at('src/page.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in fill)) throw Error(`Nothing to put in {{${k}}}`);
  return fill[k];
});

// Tests import this file for its checks, and only running it writes dist/
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of [rec.audio, rec.sheet]) if (!existsSync(at(`media/${f}`))) throw Error(`media/${f} is missing`);
  rmSync(at('dist'), { recursive: true, force: true });
  mkdirSync(at('dist'), { recursive: true });
  cpSync(at('media'), at('dist/media'), { recursive: true });
  cpSync(at('src/fonts'), at('dist/fonts'), { recursive: true });
  writeFileSync(at('dist/index.html'), html);
  writeFileSync(at('dist/coach.html'), readFileSync(at('src/coach.html'), 'utf8').replace('{{spots}}', () => spots).replace('{{css}}', () => fill.css + readFileSync(at('src/coach.css'), 'utf8')));
  writeFileSync(at('dist/coach.js'), ['clip', 'coach'].map(f => readFileSync(at(`src/${f}.js`), 'utf8').replace(/^export /gm, '')).join('\n'));
  console.log(`Built dist/index.html: ${drills.blocks.length} blocks, ${track.length} moments in the recording, ${skills.filter(x => videos[x.id]).length} of ${skills.length} videos in`);
}
