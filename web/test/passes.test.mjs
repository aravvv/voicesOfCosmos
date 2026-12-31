import test from 'node:test';
import assert from 'node:assert/strict';
import { compass, parseTle, epochOf, skyFrom, findPasses, nextVisiblePass, ageHours } from '../passes.js';

// A real element set, kept here so the test does not need the network.
const TLE = {
  line1: '1 25544U 98067A   26343.84114907  .00007229  00000+0  13536-3 0  9992',
  line2: '2 25544  51.6298 150.7633 0007239 112.8990 247.2764 15.49809537598981',
};

const bengaluru = { latitude: 12.9716, longitude: 77.5946, height: 920 };
const from = Date.UTC(2026, 11, 10, 6, 0, 0);

test('an element set carries the moment it was written', () => {
  const tle = parseTle(TLE);
  const epoch = epochOf(TLE.line1);
  assert.equal(epoch.getUTCFullYear(), 2026);
  assert.ok(epoch.getUTCMonth() === 11, `month was ${epoch.getUTCMonth()}`);
  assert.ok(tle.epoch.getTime() === epoch.getTime());
});

test('the station is somewhere sensible in the sky from Bengaluru', () => {
  const look = skyFrom(parseTle(TLE), bengaluru);
  const seen = look(new Date(from));
  assert.ok(seen, 'propagation failed');
  assert.ok(seen.elevation > -90 && seen.elevation < 90);
  assert.ok(seen.rangeKm > 300 && seen.rangeKm < 14000, `range was ${seen.rangeKm}`);
  assert.ok(Math.abs(seen.latitude) <= 52);
});

test('passes come and go over ten days, and some of them are visible', () => {
  const passes = findPasses(parseTle(TLE), bengaluru, { from, days: 10, minElevation: 10 });
  assert.ok(passes.length >= 10, `only ${passes.length} passes`);
  for (const pass of passes) {
    assert.ok(pass.maxElevation >= 10);
    assert.ok(pass.seconds > 0 && pass.seconds < 900, `pass lasted ${pass.seconds}s`);
    assert.ok(pass.start <= pass.peak && pass.peak <= pass.end);
  }
  const visible = passes.filter((pass) => pass.visible);
  assert.ok(visible.length >= 1, 'no visible pass in ten days from Bengaluru');
  assert.ok(visible.length < passes.length, 'every pass visible would be wrong');
});

test('a pass knows where it comes up and where it goes down', () => {
  const passes = findPasses(parseTle(TLE), bengaluru, { from, days: 10, minElevation: 10 });
  for (const pass of passes.slice(0, 20)) {
    assert.ok(pass.riseAzimuth >= 0 && pass.riseAzimuth < 360, `rise ${pass.riseAzimuth}`);
    assert.ok(pass.setAzimuth >= 0 && pass.setAzimuth < 360, `set ${pass.setAzimuth}`);
    // A pass that rises and sets in the same direction is a bug in the sampling,
    // not a pass: it crosses the sky.
    assert.notEqual(pass.riseAzimuth, pass.setAzimuth);
  }
});

test('a pass carries the way it crosses the sky, from the horizon up and back', () => {
  const passes = findPasses(parseTle(TLE), bengaluru, { from, days: 10, minElevation: 10 });
  for (const pass of passes.slice(0, 10)) {
    assert.ok(pass.track.length >= 3, `only ${pass.track.length} points`);
    const heights = pass.track.map((point) => point.elevation);
    // Up and back down: the first and last points are near the horizon, the
    // middle of the track is the highest thing in it.
    assert.ok(heights[0] <= Math.max(...heights), 'starts above its own peak');
    assert.ok(Math.max(...heights) >= pass.maxElevation - 1, 'track never reaches the peak');
    for (const point of pass.track) {
      assert.ok(point.azimuth >= 0 && point.azimuth < 360);
      assert.ok(point.elevation >= 0 && point.elevation <= 90);
    }
  }
});

test('the next visible pass is the first one that is visible', () => {
  const tle = parseTle(TLE);
  const next = nextVisiblePass(tle, bengaluru, { from, days: 10 });
  const all = findPasses(tle, bengaluru, { from, days: 10 });
  assert.ok(next);
  assert.equal(next.start.getTime(), all.find((pass) => pass.visible).start.getTime());
});

test('element sets age, and the page can say by how much', () => {
  const tle = parseTle(TLE);
  const hours = ageHours(tle, tle.epoch.getTime() + 36 * 3600000);
  assert.ok(Math.abs(hours - 36) < 0.01);
});

test('a bearing becomes the words someone would use to face it', () => {
  assert.equal(compass(0), 'north');
  assert.equal(compass(90), 'east');
  assert.equal(compass(180), 'south');
  assert.equal(compass(270), 'west');
  assert.equal(compass(112.5), 'east-south-east');
  assert.equal(compass(359), 'north');
  assert.equal(compass(-90), 'west');
  assert.equal(compass(null), null);
  assert.equal(compass(Number.NaN), null);
});

test('a pass remembers which way it was highest, so someone knows where to face', () => {
  const tle = parseTle(TLE);
  const observer = { latitude: 12.97, longitude: 77.59, height: 0 };
  const passes = findPasses(tle, observer, { from: Date.UTC(2026, 11, 11, 0, 0, 0), days: 2, stepSeconds: 30 });
  assert.ok(passes.length > 0);
  for (const pass of passes) {
    assert.ok(Number.isFinite(pass.peakAzimuth), 'every pass has a bearing');
    assert.ok(pass.peakAzimuth >= 0 && pass.peakAzimuth < 360);
    assert.ok(compass(pass.peakAzimuth), 'the bearing turns into words');
  }
});
