import test from 'node:test';
import assert from 'node:assert/strict';
import { daysAway } from '../passcard.js';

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
