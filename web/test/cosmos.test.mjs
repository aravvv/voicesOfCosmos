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

// --- keeping a moment in a link ----------------------------------------

import { encodeMoment, decodeMoment } from '../cosmos.js';

const realSnapshot = {
  latitude: 48.8512,
  longitude: -2.3512,
  altitude: 418.24,
  velocity: 27609.4,
  visibility: 'daylight',
  timestamp: 1765350000,
};

test('a moment survives a round trip through a link', () => {
  const back = decodeMoment(encodeMoment(realSnapshot, 2));
  assert.equal(back.iss.latitude, 48.851);
  assert.equal(back.iss.longitude, -2.351);
  assert.equal(back.iss.altitude, 418.2);
  assert.equal(back.iss.velocity, 27609);
  assert.equal(back.iss.visibility, 'daylight');
  assert.equal(back.iss.timestamp, 1765350000);
  assert.equal(back.solarEvents, 2);
});

test('a moment with no space weather is not the same as a quiet Sun', () => {
  assert.equal(decodeMoment(encodeMoment(realSnapshot, null)).solarEvents, null);
  assert.equal(decodeMoment(encodeMoment(realSnapshot, 0)).solarEvents, 0);
});

test('the same moment always encodes to the same link', () => {
  assert.equal(encodeMoment(realSnapshot, 1), encodeMoment(realSnapshot, 1));
});

test('a broken link is refused rather than half read', () => {
  const bad = ['', 'nonsense', '1,2,3', '1,2,3,4,d,5', '1,2,3,4,d,5,x,9', '91,0,418,27600,d,5,0', '0,0,-5,27600,d,5,0', '0,0,418,99999,d,5,0', '0,0,418,27600,z,5,0'];
  for (const text of bad) assert.equal(decodeMoment(text), null, `expected null for ${JSON.stringify(text)}`);
  assert.equal(decodeMoment(undefined), null);
});

// --- keeping a place in a link -----------------------------------------

import { encodeWhere, decodeWhere } from '../cosmos.js';

const delhi = { name: 'Delhi, IN', latitude: 28.6139, longitude: 77.209, height: 216 };

test('a place survives a round trip through a link', () => {
  const back = decodeWhere(`#${encodeWhere(delhi)}`);
  assert.equal(back.name, 'Delhi, IN');
  assert.equal(back.latitude, 28.614);
  assert.equal(back.longitude, 77.209);
  assert.equal(back.height, 216);
  assert.equal(back.fromLink, true);
});

test('a place from a link is never mistaken for a stored one', () => {
  // Nothing about a link may end up treated as the visitor's own city: the
  // block saves a city only when someone typed it or kept their location.
  assert.equal(decodeWhere(`#${encodeWhere(delhi)}`).kept, undefined);
});

test('the place is one part of a fragment that carries other things', () => {
  const back = decodeWhere(`#moment=1,2,3&${encodeWhere(delhi)}`);
  assert.equal(back.name, 'Delhi, IN');
});

test('a place whose name has a comma and an accent survives the link', () => {
  const zurich = { name: 'Zürich, CH', latitude: 47.3769, longitude: 8.5417, height: 408 };
  const back = decodeWhere(`#${encodeWhere(zurich)}`);
  assert.equal(back.name, 'Zürich, CH');
  assert.equal(back.latitude, 47.377);
});

test('a place with no height still opens', () => {
  const back = decodeWhere(`#where=Bengaluru%2C%20IN@12.972,77.595`);
  assert.equal(back.name, 'Bengaluru, IN');
  assert.equal(back.height, 0);
});

test('a broken place link is refused rather than half read', () => {
  const bad = ['', '#', '#moment=1,2,3', '#where=', '#where=Delhi', '#where=@12,77', '#where=Delhi@12', '#where=Delhi@91,0', '#where=Delhi@0,181', '#where=Delhi@x,y', '#where=%E0%A4%A@12,77'];
  for (const hash of bad) assert.equal(decodeWhere(hash), null, `expected null for ${JSON.stringify(hash)}`);
  assert.equal(decodeWhere(undefined), null);
});

// --- saying the mapping out loud ---------------------------------------

import { mappingRows } from '../cosmos.js';

test('the mapping is five rows, each with a reading and a decision', () => {
  const rows = mappingRows(snapshot, 2);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map((row) => row.reading), ['Height', 'Speed', 'Light', 'Space weather', 'Place']);
  for (const row of rows) {
    assert.ok(row.value.length > 0, `${row.reading} needs a value`);
    assert.ok(row.decision.length > 0, `${row.reading} needs a decision`);
  }
});

test('the rows say the numbers the mapping actually used', () => {
  const [height, speed, light, sun, place] = mappingRows(snapshot, 2);
  assert.equal(height.value, '418.0 km');
  assert.match(height.decision, /octave 4\.2/);
  assert.equal(speed.value, '27,609 km/h');
  assert.match(speed.decision, /62 bpm/);
  assert.equal(light.value, 'in daylight');
  assert.equal(sun.value, '2 notices from NOAA');
  assert.equal(place.value, 'North America');
  assert.match(place.decision, /cosmic scale/);
});

test('a Sun that was never asked says so', () => {
  assert.equal(mappingRows(snapshot, null)[3].value, 'not asked');
});

// --- what the page says when the Sun goes unasked ----------------------

import { solarLabel } from '../cosmos.js';

test('a working feed reports the notices it found', () => {
  // A count on its own leaves the reader to guess what was counted: the line
  // under the facts says what a notice is and who posts them.
  const quiet = solarLabel({ status: 'ok', count: 0 });
  assert.equal(quiet.value, 'quiet');
  assert.match(quiet.note, /Space Weather Prediction Center/);
  assert.match(solarLabel({ status: 'ok', count: 4 }).note, /solar flares/);
  assert.equal(solarLabel({ status: 'ok', count: 1 }).value, '1 notice from NOAA');
  assert.equal(solarLabel({ status: 'ok', count: 4 }).value, '4 notices from NOAA');
});

test('a feed that is out of requests says so, and does not pretend', () => {
  const limited = solarLabel({ status: 'limited', count: null });
  assert.equal(limited.value, 'feed out of requests');
  assert.match(limited.note, /demo key/);
});

test('a broken feed is a different thing from a quiet Sun', () => {
  assert.equal(solarLabel({ status: 'error', count: null }).value, 'feed not answering');
  assert.equal(solarLabel(null).value, 'no word yet');
});

// --- where the Sun is --------------------------------------------------

import { subsolarPoint, sunElevation, sunLine } from '../cosmos.js';

const seconds = (year, month, day, hour) => Date.UTC(year, month - 1, day, hour, 0, 0) / 1000;

test('the Sun is overhead at the right latitude on the solstices', () => {
  assert.ok(Math.abs(subsolarPoint(seconds(2026, 6, 21, 12)).latitude - 23.4) < 0.6);
  assert.ok(Math.abs(subsolarPoint(seconds(2026, 12, 21, 12)).latitude + 23.4) < 0.6);
});

test('at noon UTC the Sun is overhead near the prime meridian', () => {
  assert.ok(Math.abs(subsolarPoint(seconds(2026, 6, 21, 12)).longitude) < 4);
  assert.ok(Math.abs(subsolarPoint(seconds(2026, 12, 21, 12)).longitude) < 4);
});

test('the Sun is straight up at the subsolar point and straight down at its antipode', () => {
  const when = seconds(2026, 6, 21, 6);
  const sun = subsolarPoint(when);
  assert.ok(sunElevation(sun.latitude, sun.longitude, when) > 89);
  assert.ok(sunElevation(-sun.latitude, sun.longitude + 180, when) < -89);
});

test('daylight and eclipse are on the right sides of the terminator', () => {
  const when = seconds(2026, 6, 21, 12);
  assert.ok(sunElevation(50, 0, when) > 0, 'Europe in June at noon is in daylight');
  assert.ok(sunElevation(-50, 180, when) < 0, 'the south Pacific at the same moment is in the dark');
});

test('the sentence about the Sun says which side of the horizon it is on', () => {
  const noon = seconds(2026, 6, 21, 12);
  assert.match(sunLine(50, 0, noon), /above the horizon/);
  assert.match(sunLine(-50, 180, noon), /below the horizon/);
});

// --- the facts pane ----------------------------------------------------

import { orbitFacts, stationFacts, NASA_FACTS_URL } from '../cosmos.js';

test('one lap is worked out from the height and the speed', () => {
  const lap = orbitFacts({ altitude: 418.02, velocity: 27609.49 });
  assert.ok(Math.abs(lap.period - 92.7) < 0.2, `period ${lap.period}`);
  assert.ok(Math.abs(lap.orbitsPerDay - 15.5) < 0.1, `orbits ${lap.orbitsPerDay}`);
  assert.ok(Math.abs(lap.circumference - 42657) < 5, `circumference ${lap.circumference}`);
});

test('a higher orbit is a longer lap', () => {
  assert.ok(orbitFacts({ altitude: 500, velocity: 27600 }).period > orbitFacts({ altitude: 400, velocity: 27600 }).period);
});

test('every fact says where it came from', () => {
  const facts = stationFacts({ altitude: 418, velocity: 27600 });
  assert.equal(facts.length, 6);
  for (const fact of facts) {
    assert.ok(fact.text.length > 20);
    assert.ok(['reading', 'nasa'].includes(fact.source));
  }
  assert.ok(NASA_FACTS_URL.startsWith('https://www.nasa.gov/'));
});

test('a diary title starts with a capital, even over an ocean', () => {
  const diary = diaryFor({ latitude: 8.37, longitude: 150.06, altitude: 414, velocity: 27600, visibility: 'daylight' }, { solarEvents: 1 });
  assert.match(diary.title, /^[A-Z]/);
});

import { movementWords } from '../cosmos.js';

test('the headline follows the clock, not the hour it was written', () => {
  const at = (hour) => new Date(2027, 0, 2, hour, 30);
  assert.equal(movementWords(at(2)), 'It has been moving all night.');
  assert.equal(movementWords(at(7)), 'It has been moving all morning.');
  assert.equal(movementWords(at(14)), 'It has been moving all afternoon.');
  assert.equal(movementWords(at(19)), 'It has been moving all evening.');
  assert.equal(movementWords(at(23)), 'It has been moving all night.');
  // A moment in a link already happened, so it is in the past tense and in the
  // hour it happened in, not the hour it is opened in.
  assert.equal(movementWords(at(9), { past: true }), 'It had been moving all morning.');
});
