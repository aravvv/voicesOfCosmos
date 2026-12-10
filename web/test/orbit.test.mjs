import test from 'node:test';
import assert from 'node:assert/strict';
import { lapMinutes, orbitTrack, orbitChapters } from '../orbit.js';

const reading = {
  latitude: 12.4,
  longitude: 77.6,
  altitude: 418,
  velocity: 27600,
  timestamp: 1765350000,
  visibility: 'daylight',
};

test('a lap at this height and speed is about 92 minutes', () => {
  const lap = lapMinutes(reading);
  assert.ok(lap > 90 && lap < 94, `lap was ${lap}`);
});

test('one lap of latitude stays inside the orbit inclination', () => {
  const { samples } = orbitTrack(reading, { minutes: 96, step: 2 });
  for (const sample of samples) {
    assert.ok(Math.abs(sample.latitude) <= 51.7, `latitude ${sample.latitude} left the inclination`);
  }
  // and it really does swing both ways
  assert.ok(Math.max(...samples.map((s) => s.latitude)) > 40);
  assert.ok(Math.min(...samples.map((s) => s.latitude)) < -40);
});

test('longitude comes back to where it started, less what the Earth turned', () => {
  const lap = lapMinutes(reading);
  const { samples } = orbitTrack(reading, { minutes: Math.round(lap), step: 1 });
  const first = samples[0];
  const last = samples[samples.length - 1];
  const drift = ((last.longitude - first.longitude + 540) % 360) - 180;
  // the orbit outruns the Earth, so a lap ends about 22.5 degrees further west
  assert.ok(drift < -18 && drift > -27, `drift was ${drift}`);
});

test('every longitude stays on the map', () => {
  const { samples } = orbitTrack(reading);
  for (const sample of samples) {
    assert.ok(sample.longitude >= -180 && sample.longitude < 180, `longitude ${sample.longitude}`);
    assert.equal(typeof sample.region, 'string');
    assert.ok(sample.region.length > 0);
  }
});

test('a lap breaks into chapters that name where it is and how lit it is', () => {
  const { lap, chapters } = orbitChapters(reading, { chapters: 8 });
  assert.equal(chapters.length, 8);
  assert.ok(lap > 90);
  for (const chapter of chapters) {
    assert.ok(chapter.daylight >= 0 && chapter.daylight <= 1);
    assert.ok(chapter.to >= chapter.from);
    assert.ok(chapter.region.length > 0);
  }
  assert.ok(new Set(chapters.map((c) => c.region)).size >= 2, 'a lap should cross more than one named region');
});
