import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestCity, nearestCityPlace, cityLine } from '../cities.js';

test('the nearest city to a known point is that city', () => {
  const near = nearestCity(17.4, 78.5);
  assert.equal(near.name, 'Hyderabad');
  assert.ok(near.km < 30, `expected Hyderabad within 30 km, got ${near.km}`);
});

test('a point in open water gets a distance, not a city name', () => {
  const line = cityLine(0, -150, { name: 'Pacific Ocean', ocean: true });
  assert.match(line, /^Open water:/);
  assert.match(line, /km away/);
  assert.ok(!line.startsWith('Near'), 'open water must never be "near" a city');
});

test('a city on land is named with its distance', () => {
  const line = cityLine(12.4, 77.6, { name: 'Asia', ocean: false });
  assert.match(line, /Bengaluru/);
  assert.match(line, /\d+ km away/);
});

test('a distant city is never called near', () => {
  const line = cityLine(45, -30, { name: 'Atlantic Ocean', ocean: true });
  assert.ok(!/^Near/.test(line));
  assert.match(line, /km away/);
});

test('a reading with no numbers makes no claim', () => {
  assert.equal(nearestCity(NaN, 10), null);
});

test('a place carries the city own coordinates, not the point it came from', () => {
  // A point a few kilometres from the middle of Bengaluru. What comes back is
  // the city on the list, so a link can name it instead of the reader: the
  // coordinates in it are the city's, and they are coarser than a GPS fix.
  const point = { latitude: 12.95, longitude: 77.62 };
  const place = nearestCityPlace(point.latitude, point.longitude);
  assert.equal(place.name, 'Bengaluru');
  assert.notEqual(place.latitude, point.latitude);
  assert.notEqual(place.longitude, point.longitude);
  assert.ok(Math.abs(place.latitude - point.latitude) < 0.5, 'the named city is near the point');
  assert.ok(place.km > 0 && place.km < 20, `expected a few km, got ${place.km}`);
});

test('a reading with no numbers names no place', () => {
  assert.equal(nearestCityPlace(NaN, 10), null);
});
