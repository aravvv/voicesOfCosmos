import test from 'node:test';
import assert from 'node:assert/strict';
import { sunLine, lightNote, sunElevation } from '../cosmos.js';

// A moment over the Indian Ocean at 02:09 IST: the ground below is in night.
const nightGround = { latitude: 12.4, longitude: 77.6, altitude: 437, velocity: 27586, timestamp: 1765399200 };
// A moment in local afternoon over the Pacific.
const dayGround = { latitude: 0, longitude: -140, altitude: 420, velocity: 27590, timestamp: 1765399200 };

test('the ground sentence talks about the ground, never about the station', () => {
  const line = sunLine(nightGround.latitude, nightGround.longitude, nightGround.timestamp);
  assert.match(line, /ground below/i);
  assert.doesNotMatch(line, /station is in the Earth's shadow/i);
});

test('when the station is lit and the ground is dark, the page says both can be true', () => {
  const note = lightNote({ ...nightGround, visibility: 'daylight' }, nightGround.timestamp);
  assert.match(note, /Both can be true/);
  assert.match(note, /sunlight/);
});

test('when the reading and the ground disagree the other way, the page says so', () => {
  const note = lightNote({ ...dayGround, visibility: 'eclipsed' }, dayGround.timestamp);
  assert.match(note, /disagree/);
});

test('when they agree there is nothing to explain', () => {
  const groundDark = sunElevation(nightGround.latitude, nightGround.longitude, nightGround.timestamp) < 0;
  const note = lightNote({ ...nightGround, visibility: groundDark ? 'eclipsed' : 'daylight' }, nightGround.timestamp);
  assert.equal(note, '');
});
