import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tleEpoch,
  elementAgeMinutes,
  ageWords,
  parseTleText,
  positionFromTle,
  countSwpcAlerts,
  fetchPosition,
  fetchSpaceWeather,
  provenanceLine,
  resetFeedCache,
  CELESTRAK_TTL_MS,
  BACKOFF_MS,
} from '../feeds.js';

const TLE = {
  line1: '1 25544U 98067A   26343.84114907  .00007229  00000+0  13536-3 0  9992',
  line2: '2 25544  51.6298 150.7633 0007239 112.8990 247.2764 15.49809537598981',
};

function countingStub(routes) {
  const calls = [];
  const stub = async (url) => {
    calls.push(url);
    return stubFetch(routes)(url);
  };
  stub.calls = calls;
  return stub;
}

function stubFetch(routes) {
  return async (url) => {
    const match = Object.keys(routes).find((key) => url.includes(key));
    if (!match) throw new Error(`no stub for ${url}`);
    const route = routes[match];
    if (route instanceof Error) throw route;
    if (route.status && route.status !== 200) {
      return { ok: false, status: route.status, json: async () => route.body ?? {}, text: async () => '' };
    }
    return {
      ok: true,
      status: 200,
      json: async () => route.body ?? route,
      text: async () => route.text ?? '',
    };
  };
}

test('the element set epoch is read from line 1', () => {
  const epoch = tleEpoch(TLE.line1);
  assert.ok(epoch instanceof Date);
  assert.equal(epoch.getUTCFullYear(), 2026);
  const days = (epoch.getTime() - Date.UTC(2026, 0, 1)) / 86400000;
  assert.ok(Math.abs(days - 342.84114907) < 0.01, `day ${days}`);
});

test('an element set with no readable epoch makes no age claim', () => {
  assert.equal(tleEpoch('nonsense'), null);
  assert.equal(elementAgeMinutes(null), null);
});

test('ages are said in words a person reads', () => {
  assert.equal(ageWords(12), '12 min ago');
  assert.equal(ageWords(192), '3 h 12 m ago');
  assert.equal(ageWords(120), '2 h ago');
  assert.equal(ageWords(60 * 50), '2 days ago');
});

test('a three-line Celestrak answer is parsed to its two lines', () => {
  const text = `ISS (ZARYA)\n${TLE.line1}\n${TLE.line2}\n`;
  assert.deepEqual(parseTleText(text), TLE);
  assert.equal(parseTleText('<html>busy</html>'), null);
});

test('an element set propagates to a position with speed and height', () => {
  const at = new Date(Date.UTC(2026, 11, 11, 2, 0, 0));
  const position = positionFromTle(TLE, at);
  assert.ok(position.latitude >= -52 && position.latitude <= 52);
  assert.ok(position.longitude >= -180 && position.longitude <= 180);
  assert.ok(position.altitude > 350 && position.altitude < 500, `altitude ${position.altitude}`);
  assert.ok(position.velocity > 26000 && position.velocity < 29000, `speed ${position.velocity}`);
});

test('the position chain prefers the station feed', async () => {
  resetFeedCache();
  globalThis.fetch = stubFetch({
    '/v1/satellites/25544/tles': { body: TLE },
    '/v1/satellites/25544': { body: { latitude: 12.4, longitude: 77.6, altitude: 421, velocity: 27586, timestamp: 1 } },
  });
  const result = await fetchPosition();
  assert.equal(result.source, 'wheretheiss');
  assert.equal(result.iss.latitude, 12.4);
});

test('when the station feed fails, its own orbit data is propagated and the age is kept', async () => {
  resetFeedCache();
  globalThis.fetch = stubFetch({
    '/v1/satellites/25544/tles': { body: TLE },
    '/v1/satellites/25544': new Error('timeout'),
  });
  const result = await fetchPosition({ now: new Date(Date.UTC(2026, 11, 11, 4, 0, 0)) });
  assert.equal(result.source, 'tle');
  assert.ok(typeof result.iss.latitude === 'number');
  assert.ok(result.elementAge > 60, `expected an element age in minutes, got ${result.elementAge}`);
});

test('when both of those fail, Celestrak is asked for the same data', async () => {
  resetFeedCache();
  globalThis.fetch = stubFetch({
    'celestrak.org': { text: `ISS (ZARYA)\n${TLE.line1}\n${TLE.line2}` },
    '/v1/satellites/25544/tles': new Error('timeout'),
    '/v1/satellites/25544': new Error('timeout'),
  });
  const result = await fetchPosition();
  assert.equal(result.source, 'celestrak');
  assert.ok(result.problems.length >= 2);
});

test('with every link down, the chain throws instead of inventing a position', async () => {
  resetFeedCache();
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  await assert.rejects(() => fetchPosition(), /no source gave a position/);
});

test('space weather is asked of NOAA first', async () => {
  resetFeedCache();
  globalThis.fetch = stubFetch({
    'services.swpc.noaa.gov': { body: [{}, {}, {}] },
    'api.nasa.gov': { body: [{}] },
  });
  const weather = await fetchSpaceWeather();
  assert.equal(weather.source, 'swpc');
  assert.equal(weather.count, 3);
  assert.equal(weather.status, 'ok');
});

test('space weather falls back to NASA when NOAA fails', async () => {
  resetFeedCache();
  globalThis.fetch = stubFetch({
    'services.swpc.noaa.gov': new Error('blocked'),
    'api.nasa.gov': { body: [{}, {}] },
  });
  const weather = await fetchSpaceWeather();
  assert.equal(weather.source, 'donki');
  assert.equal(weather.count, 2);
});

test('with both weather feeds down, the page says so rather than showing quiet', async () => {
  resetFeedCache();
  globalThis.fetch = stubFetch({
    'services.swpc.noaa.gov': new Error('blocked'),
    'api.nasa.gov': { status: 503 },
  });
  const weather = await fetchSpaceWeather();
  assert.equal(weather.status, 'error');
  assert.equal(weather.count, null);
});

test('NOAA answers that are not a list make no count', () => {
  assert.equal(countSwpcAlerts({ message: 'nope' }), null);
  assert.equal(countSwpcAlerts([]), 0);
});

test('a propagated reading carries a light it worked out, never a guess', () => {
  const at = new Date(Date.UTC(2026, 11, 11, 2, 0, 0));
  const position = positionFromTle(TLE, at);
  assert.ok(['daylight', 'eclipsed'].includes(position.visibility));
});

test('the provenance line says what answered and how old the orbit data is', () => {
  assert.equal(provenanceLine('wheretheiss', null), '');
  const line = provenanceLine('celestrak', 192);
  assert.match(line, /did not answer/);
  assert.match(line, /Celestrak/);
  assert.match(line, /3 h 12 m ago/);
  assert.match(provenanceLine('tle', 5), /the orbit data the station/);
});

const OUTAGE = {
  'celestrak.org': { text: `ISS (ZARYA)\n${TLE.line1}\n${TLE.line2}` },
  '/v1/satellites/25544/tles': new Error('timeout'),
  '/v1/satellites/25544': new Error('timeout'),
};

test('an outage does not turn the page into a scraper of the backup source', async () => {
  resetFeedCache();
  const stub = countingStub(OUTAGE);
  globalThis.fetch = stub;
  const start = Date.UTC(2026, 11, 11, 4, 0, 0);
  // twelve refreshes, one every forty-five seconds: nine minutes of outage
  for (let index = 0; index < 12; index += 1) {
    const result = await fetchPosition({ now: new Date(start + index * 45000) });
    assert.equal(result.source, 'celestrak');
  }
  const celestrakCalls = stub.calls.filter((url) => url.includes('celestrak')).length;
  assert.equal(celestrakCalls, 1, `expected one Celestrak fetch in nine minutes, got ${celestrakCalls}`);
});

test('the held element set is used until its two hours are up, then refreshed', async () => {
  resetFeedCache();
  const stub = countingStub(OUTAGE);
  globalThis.fetch = stub;
  const start = Date.UTC(2026, 11, 11, 4, 0, 0);
  await fetchPosition({ now: new Date(start) });
  await fetchPosition({ now: new Date(start + CELESTRAK_TTL_MS - 60000) });
  assert.equal(stub.calls.filter((url) => url.includes('celestrak')).length, 1);
  await fetchPosition({ now: new Date(start + CELESTRAK_TTL_MS + 1000) });
  assert.equal(stub.calls.filter((url) => url.includes('celestrak')).length, 2);
});

test('two callers at once make one request, not two', async () => {
  resetFeedCache();
  const stub = countingStub(OUTAGE);
  globalThis.fetch = stub;
  const when = new Date(Date.UTC(2026, 11, 11, 4, 0, 0));
  const results = await Promise.all([fetchPosition({ now: when }), fetchPosition({ now: when }), fetchPosition({ now: when })]);
  assert.ok(results.every((result) => result.source === 'celestrak'));
  assert.equal(stub.calls.filter((url) => url.includes('celestrak')).length, 1);
});

test('a source that says no is left alone for the backoff window', async () => {
  resetFeedCache();
  const stub = countingStub({
    'celestrak.org': { status: 429 },
    '/v1/satellites/25544/tles': { status: 500 },
    '/v1/satellites/25544': new Error('timeout'),
  });
  globalThis.fetch = stub;
  const start = Date.UTC(2026, 11, 11, 4, 0, 0);
  await assert.rejects(() => fetchPosition({ now: new Date(start) }));
  const first = stub.calls.length;
  // the page keeps refreshing during the window; the sources are not asked again
  for (let index = 1; index <= 6; index += 1) {
    await assert.rejects(() => fetchPosition({ now: new Date(start + index * 45000) }));
  }
  const celestrakCalls = stub.calls.filter((url) => url.includes('celestrak')).length;
  const tleCalls = stub.calls.filter((url) => url.includes('/tles')).length;
  assert.equal(celestrakCalls, 1, `Celestrak asked ${celestrakCalls} times`);
  assert.equal(tleCalls, 1, `the station's element set asked ${tleCalls} times`);
  assert.ok(first >= 3);
  // after the window it tries again
  await assert.rejects(() => fetchPosition({ now: new Date(start + BACKOFF_MS + 1000) }));
  assert.equal(stub.calls.filter((url) => url.includes('celestrak')).length, 2);
});

test('an element set that will not propagate sends the chain to the next source', async () => {
  resetFeedCache();
  const stub = countingStub({
    'celestrak.org': { text: `ISS (ZARYA)\n${TLE.line1}\n${TLE.line2}` },
    '/v1/satellites/25544/tles': { body: { line1: '1 not a tle at all', line2: '2 nor is this' } },
    '/v1/satellites/25544': new Error('timeout'),
  });
  globalThis.fetch = stub;
  const result = await fetchPosition({ now: new Date(Date.UTC(2026, 11, 11, 4, 0, 0)) });
  assert.equal(result.source, 'celestrak');
  assert.ok(result.problems.some((problem) => /would not propagate/.test(problem)));
});
