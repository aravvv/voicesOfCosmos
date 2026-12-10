import test from 'node:test';
import assert from 'node:assert/strict';

import { project, ringPath, isOnLand, placeFor, LAND_PATHS } from '../geo.js';

test('the projection puts the corners where they belong', () => {
  assert.deepEqual(project(0, 0), { x: 180, y: 90 });
  assert.deepEqual(project(90, -180), { x: 0, y: 0 });
  assert.deepEqual(project(-90, 180), { x: 360, y: 180 });
});

test('a ring becomes a closed path in the 360 by 180 box', () => {
  const path = ringPath([0, 0, 100, 100, 100, 0]);
  assert.equal(path, 'M180.0 90.0 L190.0 80.0 L190.0 90.0 Z');
});

test('every coastline is a path, and there are a lot of them', () => {
  assert.ok(LAND_PATHS.length > 100);
  for (const path of LAND_PATHS.slice(0, 5)) {
    assert.match(path, /^M[\d.\- ]+ L/);
    assert.ok(path.endsWith(' Z'));
  }
});

test('land is land and water is water', () => {
  assert.equal(isOnLand(12.97, 77.59), true); // Bengaluru
  assert.equal(isOnLand(39.0, -98.0), true); // Kansas
  assert.equal(isOnLand(-70.0, 100.0), true); // Antarctica
  assert.equal(isOnLand(0, 0), false); // Gulf of Guinea
  assert.equal(isOnLand(0, -150), false); // Pacific
  assert.equal(isOnLand(25, -40), false); // mid Atlantic
});

test('a place is a name and whether it needs "the"', () => {
  assert.deepEqual(placeFor(48.85, 2.35), { name: 'Europe', ocean: false });
  assert.deepEqual(placeFor(0, -150), { name: 'Pacific Ocean', ocean: true });
  assert.deepEqual(placeFor(0, 0), { name: 'Atlantic Ocean', ocean: true });
});

import { nightColumns } from '../geo.js';

test('the shadow covers half the map at any season', () => {
  for (const latitude of [23.4, 0, -23.4, 12]) {
    const columns = nightColumns({ latitude, longitude: 20 });
    const area = columns.reduce((total, column) => total + column.height, 0);
    assert.ok(Math.abs(area - 16200) < 200, `expected about half of 180 by 180, got ${area} at ${latitude}`);
  }
});

test('the shadow is on the far side of the Sun', () => {
  const sun = { latitude: 23.4, longitude: 0 };
  const columns = nightColumns(sun, 2);
  const near = columns.filter((column) => column.x > 160 && column.x < 200);
  const far = columns.filter((column) => column.x < 20 || column.x > 340);
  // Near the Sun's meridian only a thin southern strip is dark; opposite it, the whole column.
  assert.ok(near.every((column) => column.height < 60), 'the shadow should be thin under the Sun');
  assert.ok(far.every((column) => column.height > 120), 'the shadow should be deep opposite the Sun');
});
