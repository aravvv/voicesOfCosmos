import test from 'node:test';
import assert from 'node:assert/strict';
import { passWords } from '../spine.js';

const now = Date.UTC(2026, 11, 11, 10, 0, 0);
const at = (minutes) => new Date(now + minutes * 60000);
// A number and its unit are joined with a non-breaking space, so the pair can
// never be split across two lines.
const N = '\u00a0';

test('a pass an hour or more away counts down in hours and minutes', () => {
  assert.equal(passWords(at(200), now), `in 3${N}h 20${N}min`);
  assert.equal(passWords(at(120), now), `in 2${N}h`);
  assert.equal(passWords(at(45), now), `in 45${N}min`);
});

test('the last minutes before a pass are said in minutes', () => {
  assert.equal(passWords(at(2), now), `in 2${N}min`);
  assert.equal(passWords(at(1), now), 'in a minute');
});

test('a pass a day or more away is named by its day, not by a big number of hours', () => {
  assert.equal(passWords(at(60 * 30), now), 'tomorrow');
  assert.equal(passWords(at(60 * 24 * 3), now), `3${N}days away`);
});

test('a pass days away is counted in calendar days, not in rounded hours', () => {
  // 7 days and 5 hours from 10:00 on the 11th is the afternoon of the 18th.
  // Rounded hours called that 7; the calendar says 7 too - but a pass at 6.2
  // days, the evening of the 17th, was 6 by hours and 6 by the calendar.
  assert.equal(passWords(new Date(Date.UTC(2026, 11, 18, 15, 0, 0)), now), `7${N}days away`);
  // The case that disagreed: 6.2 days of hours is the 17th, which is 6 days.
  assert.equal(passWords(new Date(Date.UTC(2026, 11, 17, 15, 0, 0)), now), `6${N}days away`);
});

test('a pass that has started says so, rather than counting backwards', () => {
  assert.equal(passWords(at(-5), now), 'now');
});

test('a broken date produces nothing rather than a wrong count', () => {
  assert.equal(passWords('nonsense', now), '');
});

test('no countdown ever puts a plain space between a number and its unit', () => {
  for (const minutes of [2, 45, 120, 200, 60 * 24 * 3]) {
    const words = passWords(at(minutes), now);
    assert.doesNotMatch(words, /\d \w/, `${words} binds its units`);
  }
});
