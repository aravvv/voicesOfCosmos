import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, readEntries, keepEntry, writeEntries, forgetEntries } from '../keepsake.js';

function fakeStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const page = (day, title = 'A quiet morning') => ({ day, date: day, title, entry: 'It was over the sea.' });

test('a day key is the reader\'s own calendar day', () => {
  assert.equal(dayKey(new Date(2026, 11, 11, 23, 59)), '2026-12-11');
  assert.equal(dayKey(new Date(2026, 0, 1, 0, 1)), '2026-01-01');
});

test('an empty store reads as an empty diary, not a crash', () => {
  assert.deepEqual(readEntries(fakeStore()), []);
  assert.deepEqual(readEntries(null), []);
});

test('one page a day: the first reading of the day is the one kept', () => {
  const store = fakeStore();
  assert.equal(keepEntry(page('2026-12-10', 'First'), store).added, true);
  const second = keepEntry(page('2026-12-10', 'Later that day'), store);
  assert.equal(second.added, false);
  assert.equal(second.entries.length, 1);
  assert.equal(second.entries[0].title, 'First');
});

test('entries come back oldest first, whatever order they went in', () => {
  const store = fakeStore();
  keepEntry(page('2026-12-11'), store);
  keepEntry(page('2026-12-09'), store);
  keepEntry(page('2026-12-10'), store);
  assert.deepEqual(readEntries(store).map((entry) => entry.day), ['2026-12-09', '2026-12-10', '2026-12-11']);
});

test('a store that refuses to save is reported, not swallowed silently', () => {
  const store = fakeStore();
  store.setItem = () => {
    throw new Error('quota');
  };
  assert.equal(writeEntries([page('2026-12-11')], store), false);
});

test('forgetting clears the diary', () => {
  const store = fakeStore();
  keepEntry(page('2026-12-11'), store);
  forgetEntries(store);
  assert.deepEqual(readEntries(store), []);
});
