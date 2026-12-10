import test from 'node:test';
import assert from 'node:assert/strict';

import { regionFor, regionPhrase } from '../cosmos.js';

const cases = [
  [12.97, 77.59, 'Asia'],            // Bengaluru
  [39.0, -98.0, 'North America'],    // Kansas, used to come out as ocean
  [48.85, 2.35, 'Europe'],           // Paris
  [-1.29, 36.82, 'Africa'],          // Nairobi
  [-33.87, 151.21, 'Australia'],     // Sydney
  [-15.79, -47.88, 'South America'], // Brasilia
  [0.0, -150.0, 'Pacific Ocean'],
  [-70.0, 100.0, 'Antarctica'],
  [-41.3, 174.8, 'Oceania'],         // Wellington, the box that used to fall through
  [64.1, -21.9, 'Iceland'],          // Reykjavik, which used to come out as Greenland
  [25.0, -40.0, 'Atlantic Ocean'],   // open water in the mid Atlantic
];

for (const [latitude, longitude, expected] of cases) {
  test(`region at ${latitude}, ${longitude} is ${expected}`, () => {
    assert.equal(regionFor(latitude, longitude).name, expected);
  });
}

test('oceans keep the definite article and land does not', () => {
  assert.equal(regionPhrase(regionFor(0, -150)), 'the Pacific Ocean');
  assert.equal(regionPhrase(regionFor(12.97, 77.59)), 'Asia');
});

// 0, 0 is open water in the Gulf of Guinea. The coastlines say so, so it is
// the Atlantic and not "Africa" just because the Africa box holds the point.
test('open water is named as water, not as the continent whose box holds it', () => {
  assert.equal(regionFor(0, 0).name, 'Atlantic Ocean');
  assert.equal(regionFor(0, 0).ocean, true);
  assert.equal(regionFor(10, 80).name, 'Indian Ocean');
});

// --- the music mapping -------------------------------------------------

import { musicFor, noteName, mappingLine } from '../cosmos.js';

const snapshot = {
  latitude: 49.85,
  longitude: -126.37,
  altitude: 418.02,
  velocity: 27609.49,
  visibility: 'daylight',
};

test('altitude sets the octave and therefore the root', () => {
  const music = musicFor(snapshot, 0);
  assert.equal(music.baseOctave.toFixed(2), '4.20');
  assert.equal(music.rootShift, 2);
  assert.equal(noteName(music.notes[0]), 'D4');
});

test('speed sets the tempo and the density', () => {
  const slow = musicFor({ ...snapshot, velocity: 27400 }, 0);
  const fast = musicFor({ ...snapshot, velocity: 27800 }, 0);
  assert.equal(slow.tempo, 56);
  assert.equal(fast.tempo, 68);
  assert.ok(fast.noteDensity > slow.noteDensity);
});

test('eclipse is darker than daylight', () => {
  const day = musicFor(snapshot, 0);
  const night = musicFor({ ...snapshot, visibility: 'eclipsed' }, 0);
  assert.ok(night.brightness < day.brightness);
});

test('space weather thickens the harmony', () => {
  assert.ok(musicFor(snapshot, 12).complexity > musicFor(snapshot, 0).complexity);
});

test('the region picks the scale', () => {
  assert.equal(musicFor(snapshot, 0).scaleType, 'cosmic'); // North America
  assert.equal(musicFor({ ...snapshot, latitude: 12.97, longitude: 77.59 }, 0).scaleType, 'ethereal'); // Asia
});

test('the mapping line reads like a sentence', () => {
  const line = mappingLine(musicFor(snapshot, 0));
  assert.match(line, /octave 4\.2/);
  assert.match(line, /62 bpm/);
  assert.match(line, /cosmic scale in D4/);
});

// --- the diary ---------------------------------------------------------

import { diaryFor } from '../cosmos.js';

test('the diary uses the real position and place', () => {
  const diary = diaryFor(snapshot, { solarEvents: 1 });
  assert.match(diary.title, /North America/);
  assert.match(diary.entry, /49\.85 degrees north/);
  assert.match(diary.entry, /126\.37 degrees west/);
  assert.match(diary.entry, /418 kilometres up/);
  assert.match(diary.entry, /1 notice/);
});

test('the diary is the same every time for the same snapshot', () => {
  assert.deepEqual(diaryFor(snapshot), diaryFor(snapshot));
});

test('a quiet Sun and an unknown Sun read differently', () => {
  const quiet = diaryFor(snapshot, { solarEvents: 0 }).entry;
  const unknown = diaryFor(snapshot).entry;
  assert.match(quiet, /quiet for the last few days/);
  assert.ok(!/space weather/i.test(unknown));
});

// --- distance over the surface -----------------------------------------

import { greatCircleKm } from '../cosmos.js';

test('distance between two cities is about right', () => {
  const bengaluru = { latitude: 12.97, longitude: 77.59 };
  const delhi = { latitude: 28.61, longitude: 77.21 };
  const km = greatCircleKm(bengaluru, delhi);
  assert.ok(km > 1700 && km < 1800, `expected about 1740 km, got ${km}`);
});

test('a crossing of the date line is a short hop, not a trip round the world', () => {
  const before = { latitude: 0, longitude: 179.9 };
  const after = { latitude: 0, longitude: -179.9 };
  const km = greatCircleKm(before, after);
  assert.ok(km < 30, `expected about 22 km, got ${km}`);
});
