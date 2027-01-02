import test from 'node:test';
import assert from 'node:assert/strict';
import { daysAway, linkPlace, recheckWords, duration, skyPoint } from '../passcard.js';
import { timeAbove, shownWindow, aboutMinutes } from '../passes.js';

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

test('a pass three days out says which day to come back on', () => {
  const now = new Date(2026, 11, 25, 21, 0);
  const pass = { start: new Date(2026, 11, 28, 6, 40) };
  assert.match(recheckWords(pass, now), /Come back on Sun 27 December/);
});

test('a pass two days out says nothing about coming back', () => {
  const now = new Date(2026, 11, 25, 21, 0);
  assert.equal(recheckWords({ start: new Date(2026, 11, 27, 6, 40) }, now), '');
});

test('a come-back day in this year is named without one', () => {
  const now = new Date(2026, 11, 25, 21, 0);
  const pass = { start: new Date(2027, 0, 1, 18, 40) };
  assert.match(recheckWords(pass, now), /Come back on Thu 31 December and/);
});

test('a come-back day in another year says which year', () => {
  // Read on 28 December 2027, a pass on 2 January 2028 is worked out again on
  // 1 January 2028: the year is the part that is not obvious.
  const now = new Date(2027, 11, 28, 21, 0);
  const pass = { start: new Date(2028, 0, 2, 18, 40) };
  assert.match(recheckWords(pass, now), /Come back on Sat 1 January 2028 and/);
});

test('no pass, no line', () => {
  assert.equal(recheckWords(null), '');
});

test('a pass that lasts whole minutes does not end in zero seconds', () => {
  assert.equal(duration(420), '7 min');
  assert.equal(duration(400), '6 min 40 s');
  assert.equal(duration(45), '45 s');
  assert.equal(duration(60), '1 min');
});

// --- the chart looking up -----------------------------------------------

test('the chart puts north at the top and east on the right', () => {
  const [nx, ny] = skyPoint(0, 0);
  assert.equal(Math.round(nx), 110);
  assert.equal(Math.round(ny), 18);
  const [ex, ey] = skyPoint(0, 90);
  assert.equal(Math.round(ex), 202);
  assert.equal(Math.round(ey), 110);
});

test('a point overhead is the middle of the chart', () => {
  const [x, y] = skyPoint(90, 0);
  assert.equal(Math.round(x), 110);
  assert.equal(Math.round(y), 110);
});

test('an elevation off the end of the scale is held at the horizon or overhead', () => {
  assert.deepEqual(skyPoint(-5, 0), skyPoint(0, 0));
  assert.deepEqual(skyPoint(120, 0), skyPoint(90, 0));
});

test('the time above a height is the time, not the number of samples', () => {
  // Samples bunched near the peak, where the sky moves slowly: a count would
  // say most of the pass is above 30 degrees, and the times say otherwise.
  const pass = {
    track: [
      { elevation: 10, azimuth: 250, t: 0 },
      { elevation: 25, azimuth: 260, t: 30 },
      { elevation: 40, azimuth: 270, t: 60 },
      { elevation: 60, azimuth: 280, t: 150 },
      { elevation: 40, azimuth: 290, t: 240 },
      { elevation: 20, azimuth: 300, t: 300 },
      { elevation: 5, azimuth: 310, t: 330 },
    ],
  };
  // Above 30, interval by interval, on the midpoint of each: 30..60 (32.5),
  // 60..150 (50), 150..240 (50) and 240..300 (30), which is 270 seconds of a
  // 330-second pass. A count of samples would have said 4 of 7, near two thirds.
  assert.equal(timeAbove(pass), 270);
  assert.equal(timeAbove(pass, 90), 0);
  assert.equal(timeAbove({ track: [] }), null);
});

test('the clock on the line and the length on the line add up', () => {
  // A real pass of six minutes and forty seconds: the block used to show
  // "7:54 to 8:00 PM, 6 min 40 s long", and 7:54 to 8:00 is six minutes.
  const pass = { start: new Date(2027, 0, 3, 19, 54, 12), end: new Date(2027, 0, 3, 20, 0, 52) };
  const clock = shownWindow(pass);
  assert.equal(clock.start.getMinutes(), 54);
  assert.equal(clock.start.getHours(), 19);
  assert.equal(clock.end.getMinutes(), 1);
  assert.equal(clock.end.getHours(), 20);
  assert.equal(duration(clock.seconds), '7 min');
});

test('a pass that already lands on whole minutes is left alone', () => {
  const pass = { start: new Date(2027, 0, 4, 5, 48, 0), end: new Date(2027, 0, 4, 5, 53, 0) };
  const clock = shownWindow(pass);
  assert.equal(duration(clock.seconds), '5 min');
  assert.equal(clock.start.getMinutes(), 48);
});

test('the time above thirty degrees is counted in whole minutes, the way the picture counts it', () => {
  // 210 seconds is three and a half minutes. "About 3 min 30 s" is a second of
  // a pass you watch with your eyes, said twice over, after the word "about".
  assert.equal(aboutMinutes(210), '4 min');
  assert.equal(aboutMinutes(180), '3 min');
  assert.equal(aboutMinutes(40), '1 min');
  assert.equal(aboutMinutes(20), 'under a minute');
  assert.equal(aboutMinutes(0), '');
});
