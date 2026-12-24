import test from 'node:test';
import assert from 'node:assert/strict';
import { daysAway, linkPlace } from '../passcard.js';

const at = (iso) => ({ start: new Date(iso) });

test('a pass the next morning is tomorrow, not later today', () => {
  // nine in the evening, a pass at five the next morning
  const now = new Date(2026, 11, 10, 21, 0);
  assert.equal(daysAway(at(new Date(2026, 11, 11, 5, 34).toISOString()), now), 'tomorrow');
});

test('a pass later the same evening is later today', () => {
  const now = new Date(2026, 11, 10, 21, 0);
  assert.equal(daysAway(at(new Date(2026, 11, 10, 23, 10).toISOString()), now), 'later today');
});

test('a pass three days out says so', () => {
  const now = new Date(2026, 11, 10, 9, 0);
  assert.equal(daysAway(at(new Date(2026, 11, 13, 18, 0).toISOString()), now), '3 days away');
});

test('a pass just after midnight is still tomorrow from the evening before', () => {
  const now = new Date(2026, 11, 10, 22, 30);
  assert.equal(daysAway(at(new Date(2026, 11, 11, 0, 20).toISOString()), now), 'tomorrow');
});

// --- what a link may carry ----------------------------------------------

test('a typed city is what the link carries', () => {
  const delhi = { name: 'Delhi, IN', latitude: 28.6139, longitude: 77.209, height: 216 };
  const { place, derived } = linkPlace(delhi);
  assert.equal(derived, false);
  assert.equal(place, delhi);
});

test('a device location is never what the link carries', () => {
  // A few kilometres from the middle of Bengaluru, as a browser would report it.
  const here = { name: 'your location', latitude: 12.95, longitude: 77.62, height: 0, fromDevice: true };
  const { place, derived, km } = linkPlace(here);
  assert.equal(derived, true);
  assert.equal(place.name, 'Bengaluru');
  assert.notEqual(place.latitude, here.latitude);
  assert.notEqual(place.longitude, here.longitude);
  assert.ok(km > 0 && km < 20, `expected a few km, got ${km}`);
});
