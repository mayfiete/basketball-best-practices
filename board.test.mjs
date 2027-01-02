import test from 'node:test';
import assert from 'node:assert/strict';
import { commitment } from './src/board.js';

const today = '20270106'; // a Wednesday
const r = (code, day, kind = 'd', skill = 'mikan') => ({ code, skill, kind, day });
const order = (...a) => commitment(...a).rows.map(x => x.code);

test('showing up on more days beats doing more in one', () => {
  const crammed = ['mikan', 'box-out', 'superman', 'pound-series'].map(s => r('AAAAAA', today, 'd', s));
  const { rows } = commitment(['AAAAAA', 'BBBBBB'], [...crammed, r('BBBBBB', '20270104'), r('BBBBBB', '20270105')], today, 4);
  assert.deepEqual(rows.map(x => [x.code, x.days, x.place]), [['BBBBBB', 2, 1], ['AAAAAA', 1, 2]]);
});

test('videos and the coach\'s marks don\'t raise a player\'s days, and steady wins a tie', () => {
  const records = [r('AAAAAA', '20270104'), r('AAAAAA', '20270105'), r('AAAAAA', '20270105', 'c'), r('BBBBBB', '20270105'), r('BBBBBB', '20261229'), r('CCCCCC', '20270105', 'v'), r('CCCCCC', '20270105', 'c')];
  const { of, rows } = commitment(['CCCCCC', 'AAAAAA', 'BBBBBB'], records, today, 4);
  assert.equal(of, 4);
  assert.deepEqual(rows, [
    { code: 'BBBBBB', days: 2, weeks: 2, marked: 0, last: '20270105', place: 1 },
    { code: 'AAAAAA', days: 2, weeks: 1, marked: 1, last: '20270105', place: 2 },
    { code: 'CCCCCC', days: 0, weeks: 0, marked: 1, last: '', place: 3 },
  ]);
});

test('four weeks starts on a Monday, and all season goes back to the first record', () => {
  const records = [r('AAAAAA', '20261213'), r('AAAAAA', '20261206'), r('BBBBBB', '20261214')];
  assert.deepEqual(order(['AAAAAA', 'BBBBBB'], records, today, 4), ['BBBBBB', 'AAAAAA']);
  const all = commitment(['AAAAAA', 'BBBBBB'], records, today);
  assert.deepEqual([all.of, all.rows[0].code, all.rows[0].weeks], [6, 'AAAAAA', 2]);
});

test('equal players share a place, and future days and old codes are left out', () => {
  const { rows } = commitment(['BBBBBB', 'AAAAAA', 'CCCCCC'], [r('AAAAAA', today), r('BBBBBB', today), r('BBBBBB', '20270107'), r('GONE99', today)], today, 4);
  assert.deepEqual(rows.map(x => [x.code, x.place]), [['AAAAAA', 1], ['BBBBBB', 1], ['CCCCCC', 3]]);
  assert.equal(commitment([], [], today).of, 1);
});
