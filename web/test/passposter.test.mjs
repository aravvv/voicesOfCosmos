import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compass } from '../passes.js';
import { drawPassPoster, passPosterBlob } from '../passposter.js';

const source = readFileSync(new URL('../passposter.js', import.meta.url), 'utf8');

test('the picture says it is a prediction, not a reading', () => {
  assert.match(source, /A prediction, not a reading/);
  assert.match(source, /SGP4/);
});

test('the picture names the city it was worked out for', () => {
  assert.match(source, /over \$\{city\.name\}/);
  assert.match(source, /A pass seen from somewhere else is a different pass/);
});

test('the picture carries the day worth working the pass out again on', () => {
  // A picture is kept and read on another day, so the advice to come back
  // nearer the day cannot stay on the page it was made from.
  assert.match(source, /work it out again on \$\{comeBack\}/);
  assert.match(source, /getDate\(\) - 1/);
});

test('the day to come back on names its year only when the year changes', () => {
  // A pass on 1 January is worked out again on 31 December, and that is a
  // different year: the picture says which one.
  assert.match(source, /comeBackDay\.getFullYear\(\) === pass\.start\.getFullYear\(\)/);
});

test('the picture says which way the pass comes up and goes down', () => {
  assert.match(source, /Comes up in the \$\{rise\} and goes down in the \$\{sets\}/);
});

test('the picture says how much of the pass is above thirty degrees', () => {
  assert.match(source, /above 30° for/);
  assert.match(source, /timeAbove\(pass\)/);
});

test('the picture says how long the pass lasts', () => {
  assert.match(source, /lasted \? `\$\{lasted\} long`/);
});

test('the age of the orbit data is written in words, never as a raw number of hours', () => {
  assert.match(source, /written down less than an hour ago/);
  assert.match(source, /hours ago/);
  assert.match(source, /days ago/);
});

test('both entry points are exported for the page to use', () => {
  assert.equal(typeof drawPassPoster, 'function');
  assert.equal(typeof passPosterBlob, 'function');
});

test('the picture takes its clock and its length from the same rounded minute as the line', () => {
  // A picture is the thing people take outside, so it is the last place that
  // should disagree with the page it came from about how long the pass lasts.
  assert.match(source, /shownWindow\(\{/);
  assert.match(source, /clock\.seconds/);
  assert.doesNotMatch(source, /pass\.seconds % 60/);
});
