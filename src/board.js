// Who's committing: players in order of how many different days they practiced on their own. For the coach only.
// Ten drills in one day is still one day. Watching a video isn't practice, and the coach's own marks are kept apart.
export function commitment(codes, records, today, weeks = 0) {
  const week = d => Math.floor((Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T00:00:00Z`) / 864e5 + 3) / 7); // from Monday
  const now = week(today), real = records.filter(r => r.kind !== 'v' && r.day <= today && codes.includes(r.code));
  const from = weeks ? now - weeks + 1 : Math.min(now, ...real.map(r => week(r.day)));
  const different = list => new Set(list).size;
  const rows = codes.map(code => {
    const mine = real.filter(r => r.code === code && week(r.day) >= from), own = mine.filter(r => r.kind === 'd').map(r => r.day);
    return { code, days: different(own), weeks: different(own.map(week)), marked: different(mine.filter(r => r.kind === 'c').map(r => r.day)), last: own.sort().at(-1) || '' };
  }).sort((a, b) => b.days - a.days || b.weeks - a.weeks || b.marked - a.marked || (a.code < b.code ? -1 : 1));
  const level = (a, b) => a && a.days === b.days && a.weeks === b.weeks && a.marked === b.marked;
  rows.forEach((r, i) => { r.place = level(rows[i - 1], r) ? rows[i - 1].place : i + 1; });
  return { of: now - from + 1, rows };
}
