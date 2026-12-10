import test from 'node:test';
import assert from 'node:assert/strict';
import { groundUrl, candidateDays, dayWords, GROUND_TOP, GROUND_BOTTOM } from '../ground.js';

test('the ground image is asked for in the map projection, keyless', () => {
  const url = groundUrl('VIIRS_SNPP_CorrectedReflectance_TrueColor', '2026-12-09');
  assert.match(url, /gibs\.earthdata\.nasa\.gov/);
  assert.match(url, /SRS=EPSG:4326/);
  assert.match(url, /TIME=2026-12-09/);
  assert.match(url, new RegExp(`BBOX=-180,${GROUND_BOTTOM},180,${GROUND_TOP}`));
  assert.ok(!/api_key|KEY=/.test(url), 'no key anywhere in the URL');
});

test('the days it tries run backwards from yesterday', () => {
  const days = candidateDays(new Date(Date.UTC(2026, 11, 11, 12, 0, 0)), 3);
  assert.deepEqual(days, ['2026-12-10', '2026-12-09', '2026-12-08']);
});

test('the label names the day the picture was taken', () => {
  assert.equal(dayWords('2026-12-09'), '9 December 2026');
  assert.equal(dayWords('nonsense'), '');
});

test('the image band is placed where those latitudes belong', () => {
  assert.equal(90 - GROUND_TOP, 6);
  assert.equal(GROUND_TOP - GROUND_BOTTOM, 144);
});
