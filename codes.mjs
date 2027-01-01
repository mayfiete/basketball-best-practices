// Makes random player codes. Run: npm run codes -- 16
// Keep the list of who has which code yourself, never in this repo.
import { randomInt } from 'node:crypto';
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // none that look alike
const n = Math.min(60, Math.max(1, Number(process.argv[2]) || 16)), all = new Set();
while (all.size < n) all.add(Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join(''));
console.log([...all].join(','));
