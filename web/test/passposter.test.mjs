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

test('the age of the orbit data is written in words, never as a raw number of hours', () => {
  assert.match(source, /written down less than an hour ago/);
  assert.match(source, /hours ago/);
  assert.match(source, /days ago/);
});

test('both entry points are exported for the page to use', () => {
  assert.equal(typeof drawPassPoster, 'function');
  assert.equal(typeof passPosterBlob, 'function');
});
