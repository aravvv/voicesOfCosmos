import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTle, periodMinutes } from '../passes.js';
import { lapAt, nextLightChange } from '../lap.js';

const TLE = parseTle({
  line1: '1 25544U 98067A   26343.84114907  .00007229  00000+0  13536-3 0  9992',
  line2: '2 25544  51.6298 150.7633 0007239 112.8990 247.2764 15.49809537598981',
});

const at = new Date(Date.UTC(2026, 11, 10, 18, 0, 0));

test('a lap is about ninety-three minutes, from the element set', () => {
  const period = periodMinutes(TLE);
  assert.ok(period > 90 && period < 95, `period was ${period}`);
});

test('the lap starts where the station crossed the equator going north', () => {
  const lap = lapAt(TLE, at);
  assert.ok(lap.start <= at, 'the lap should have started before now');
  const minutesIn = (at - lap.start) / 60000;
  assert.ok(minutesIn >= 0 && minutesIn <= lap.periodMinutes + 0.1, `phase put us ${minutesIn} minutes in`);
});

test('the light bands cover the whole lap, back to back', () => {
  const lap = lapAt(TLE, at);
  assert.ok(lap.bands.length >= 2, 'a lap should cross into or out of the shadow');
  assert.equal(lap.bands[0].from, 0);
  for (let index = 1; index < lap.bands.length; index += 1) {
    assert.equal(lap.bands[index].from, lap.bands[index - 1].to);
  }
  assert.ok(lap.bands[lap.bands.length - 1].to >= lap.totalSeconds - 60);
  const lit = lap.bands.filter((band) => band.lit).reduce((sum, band) => sum + (band.to - band.from), 0);
  const share = lit / lap.totalSeconds;
  assert.ok(share > 0.4 && share < 0.85, `sunlit share was ${share}`);
});

test('the phase says how far into the lap the station is', () => {
  const lap = lapAt(TLE, at);
  assert.ok(lap.phase >= 0 && lap.phase <= 1);
  const minutes = lap.phase * lap.periodMinutes;
  assert.ok(Math.abs((at - lap.start) / 60000 - minutes) < 0.2);
});

test('the next change of light is ahead of us and inside the lap', () => {
  const lap = lapAt(TLE, at);
  const change = nextLightChange(lap, at);
  assert.ok(change, 'there should be a light change ahead in the lap');
  assert.ok(change.seconds > 0);
  assert.ok(change.seconds <= lap.totalSeconds);
  assert.equal(typeof change.lit, 'boolean');
});
