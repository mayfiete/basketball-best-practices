// Turns the files in content/ into the pages in dist/: home, and one for each skill. Run: npm run build
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = p => new URL(p, import.meta.url);
const json = f => JSON.parse(readFileSync(at(`content/${f}.json`), 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const HAND = { R: 'Right', L: 'Left' };

const drills = json('drills'), rec = json('recording'), rules = json('rules'), practice = json('practice'), advanced = json('advanced'), homework = json('homework'), videos = json('videos');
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
const bullets = items => `<ul>${items.map(i => `<li>${rich(i)}</li>`).join('')}</ul>`;
const cards = list => list.map(r => `<article${r.pending ? ' class="pending"' : ''}><h3>${esc(r.title)}</h3>${r.pending ? `<p>${esc(r.pending)}</p>` : bullets(r.items)}</article>`).join('');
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

/* ---------- the other skill pages ---------- */
const WHERE = { home: 'On your own', practice: 'At practice' };
const drillsOn = p => Object.entries(WHERE).map(([where, title]) => `<h3>${title}</h3><div class="drills">${p.drills.filter(d => d.where === where).map(d => `<article><h4>${esc(d.name)}</h4><p class="dose">${esc(d.dose)}</p><ol>${d.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>${video(d.id, d.name, p.title)}</article>`).join('')}</div>`).join('');
for (const p of PAGES) for (const d of p.drills || []) if (!WHERE[d.where]) throw Error(`"where" for "${d.id}" has to be one of: ${Object.keys(WHERE).join(', ')}`);
const know = p => `<section id="know" class="band know"><div><h2>Remember</h2>${bullets(p.cues)}</div><div><h2>Rules to know</h2>${bullets(p.rules)}</div></section>`;

/* ---------- a picture for each skill ---------- */
// Drawn the way coaches draw plays: a wavy line is a dribble, dashes are a pass or shot, a solid line is a run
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
const picture = id => `<svg class="art" viewBox="0 0 200 120" aria-hidden="true"><rect width="200" height="120" fill="#e9b777"/>${ART[id]}</svg>`;

/* ---------- what every page shares ---------- */
const SITE = 'Basketball Best Practices';
const ICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23ff7a2b'/%3E%3Cpath d='M1 16h30M16 1v30M5 5q9 11 0 22M27 5q-9 11 0 22' fill='none' stroke='%23131a3a' stroke-width='2'/%3E%3C/svg%3E`;
const css = readFileSync(at('src/style.css'), 'utf8');
const top = (id, title, about) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="${esc(about)}">
<meta name="theme-color" content="#2338b8">
<link rel="icon" href="${ICON}">
<style>${css}</style>
</head>
<body>
<nav><a href="./"><b>Best Practices</b></a><div>${PAGES.map(p => `<a href="${p.id}"${p.id === id ? ' aria-current="page"' : ''}>${esc(p.title)}</a>`).join('')}</div></nav>`;
const footer = motto => `<footer class="band"><b>${esc(motto)}</b><a href="./">All skills and game rules</a></footer>`;
const screen = '<dialog id="screen" aria-labelledby="screenname"><header><b id="screenname"></b><button id="screenclose">Close</button></header><div id="screenbox"></div><a id="screenlink" rel="noopener">Open it on YouTube</a></dialog>';
const script = (...names) => names.map(f => readFileSync(at(`src/${f}.js`), 'utf8')).join('\n');
const shared = p => ({ top: top(p.id, `${p.title} | ${SITE}`, `${p.title} for our team. ${p.line}`), title: esc(p.title), line: esc(p.line), know: know(p), footer: footer(p.motto), screen });
const skillPages = PAGES.slice(1).map(p => ({ ...p, drills: drillsOn(p) })); // also lists their video spots, so it comes before the check below

const unknown = Object.keys(videos).filter(k => !skills.some(s => s.id === k));
if (unknown.length) throw Error(`content/videos.json has lines for skills that aren't on the page: ${unknown}`);

const spots = ['The six moves', 'Dribbling drills', 'Advanced', ...PAGES.slice(1).map(p => p.title)].map(g => `<h3>${g}</h3><ul>${skills.filter(s => s.group === g).map(s => `<li data-skill="${s.id}" data-name="${esc(s.name)}"${videos[s.id] ? ' data-link' : ''}></li>`).join('')}</ul>`).join('');

const fill = {
  ...shared(PAGES[0]), js: script('player', 'video', 'unlock', 'homework'),
  levels, moves, groups, credit: esc(practice.credit), home, homeTitle: esc(practice.home.title), total,
  tests, checkTitle: esc(practice.check.title), checkNote: esc(practice.check.note),
  advTitle: esc(advanced.title), advIntro: esc(advanced.intro), advFine: esc(advanced.fine), advRoutine: esc(advanced.routine), advDone: esc(advanced.done),
  hwTitle: esc(homework.title), hwIntro: esc(homework.intro), hwSure: esc(homework.sure), hwVideoHelp: esc(homework.videoHelp), hwPrivacy: esc(homework.privacy),
  hwWeeks: Array.from({ length: homework.weeks }, (_, i) => `<label><input type="radio" name="hwweek" value="${i + 1}" id="hww-${i + 1}"><span>${i + 1}</span></label>`).join(''),
  hwDid: homework.did.map(d => `<label><input type="checkbox" value="${esc(d.id)}" id="hwd-${esc(d.id)}"><span>${esc(d.text)}</span></label>`).join(''),
  gateTitle: esc(advanced.gate.title), gateHow: esc(advanced.gate.how), gate: advanced.gate.checks.map(check).join(''), advLevels,
  recTitle: esc(rec.title), recAbout: esc(rec.about), audio: esc(rec.audio), sheet: esc(rec.sheet), length: clock(rec.length),
  track: JSON.stringify([...track, ...(rec.end ? [{ t: rec.end, tag: 'Finish', hand: '', rows: [], note: 'Great work today', id: '' }] : [])]).replace(/</g, '\\u003c'),
};
const page = (file, values) => readFileSync(at(`src/${file}.html`), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in values)) throw Error(`Nothing to put in {{${k}}} in src/${file}.html`);
  return values[k];
});
const site = {
  index: page('home', {
    top: top('', SITE, 'Dribbling, shooting, passing, defense and cardio for our team, and the game rules in short.'),
    tiles: PAGES.map(p => `<li><a href="${p.id}">${picture(p.id)}<b>${esc(p.title)}</b><span>${esc(p.tile)}</span></a></li>`).join(''),
    numbers: rules.numbers.map(x => `<li><b>${esc(x.n)}</b> ${esc(x.what)}</li>`).join(''),
    game: cards(rules.game), team: cards(rules.team), source: esc(rules.source),
    footer: '<footer class="band"><b>Work hard. Share the ball. Have fun.</b><a href="#top">Back to the top</a></footer>',
  }),
  dribbling: page('dribbling', fill),
  ...Object.fromEntries(skillPages.map(p => [p.id, page('skill', { ...shared(p), picture: picture(p.id), drills: p.drills, js: script('video') })])),
};

// Tests import this file for its checks, and only running it writes dist/
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of [rec.audio, rec.sheet]) if (!existsSync(at(`media/${f}`))) throw Error(`media/${f} is missing`);
  rmSync(at('dist'), { recursive: true, force: true });
  mkdirSync(at('dist'), { recursive: true });
  cpSync(at('media'), at('dist/media'), { recursive: true });
  cpSync(at('src/fonts'), at('dist/fonts'), { recursive: true });
  for (const [name, html] of Object.entries(site)) writeFileSync(at(`dist/${name}.html`), html);
  writeFileSync(at('dist/coach.html'), readFileSync(at('src/coach.html'), 'utf8').replace('{{spots}}', () => spots).replace('{{css}}', () => css + readFileSync(at('src/coach.css'), 'utf8')));
  writeFileSync(at('dist/coach.js'), ['clip', 'coach'].map(f => readFileSync(at(`src/${f}.js`), 'utf8').replace(/^export /gm, '')).join('\n'));
  console.log(`Built ${Object.keys(site).length} pages: ${drills.blocks.length} blocks, ${track.length} moments in the recording, ${skills.filter(x => videos[x.id]).length} of ${skills.length} videos in`);
}
