// Where the numbers come from, and what the page does when a source is down.
//
// Two chains, both of them honest about which link answered. The position
// chain prefers the station's own feed, then propagates the orbit data it
// publishes, then the same data from a different operator. The space weather
// chain prefers NOAA, which needs no key, and falls back to NASA.
//
// Nothing here invents a reading: every link either returns a number it was
// given or throws, and the caller says which link it used and how old the
// element set was.

import { twoline2satrec, propagate, gstime, eciToGeodetic, degreesLat, degreesLong } from './vendor/satellite.js';
import { inSunlight } from './passes.js';

export const ISS_POSITION_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
export const ISS_TLE_URL = 'https://api.wheretheiss.at/v1/satellites/25544/tles';
export const CELESTRAK_TLE_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=tle';
export const SWPC_ALERTS_URL = 'https://services.swpc.noaa.gov/products/alerts.json';
export const DONKI_URL = 'https://api.nasa.gov/DONKI/notifications';

/**
 * The epoch of a two-line element set, from the year and day-of-year in line 1.
 * "26343.84114907" is day 343 of 2026, at 0.84114907 of the way through it.
 */
export function tleEpoch(line1) {
  const stamp = String(line1 ?? '').slice(18, 32).trim();
  const match = /^(\d{2})(\d{3}\.\d+)$/.exec(stamp);
  if (!match) return null;
  const year = Number(match[1]) < 57 ? 2000 + Number(match[1]) : 1900 + Number(match[1]);
  const dayOfYear = Number(match[2]);
  const ms = Date.UTC(year, 0, 1) + (dayOfYear - 1) * 86400000;
  return new Date(ms);
}

/** How old the orbit data is, in minutes. */
export function elementAgeMinutes(epoch, now = Date.now()) {
  if (!epoch) return null;
  return Math.max(0, Math.round((now - epoch.getTime()) / 60000));
}

/** "3 h 12 m ago" for a number of minutes. */
export function ageWords(minutes) {
  if (minutes === null || minutes === undefined) return '';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 48) return rest ? `${hours} h ${rest} m ago` : `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/** Celestrak answers a three-line TLE: a name, then the two lines. */
export function parseTleText(text) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const one = lines.find((line) => line.startsWith('1 '));
  const two = lines.find((line) => line.startsWith('2 '));
  if (!one || !two) return null;
  return { line1: one, line2: two };
}

/**
 * Where the station is at this moment, from an element set.
 * SGP4, the same propagation the pass finder uses. Not a position report: a
 * computed one, and the caller says so.
 */
export function positionFromTle(tle, when = new Date()) {
  const satrec = twoline2satrec(tle.line1, tle.line2);
  const state = propagate(satrec, when);
  if (!state || !state.position || !state.velocity) return null;
  const gmst = gstime(when);
  const geo = eciToGeodetic(state.position, gmst);
  const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
  return {
    latitude: degreesLat(geo.latitude),
    longitude: degreesLong(geo.longitude),
    altitude: geo.height,
    velocity: speed * 3600,
    // The station's own light, worked out the same way the pass finder does it,
    // so a propagated reading never has to claim a light it does not know.
    visibility: inSunlight(state.position, when) ? 'daylight' : 'eclipsed',
    timestamp: Math.floor(when.getTime() / 1000),
  };
}

/** How many space weather notices NOAA is carrying right now. */
export function countSwpcAlerts(json) {
  if (!Array.isArray(json)) return null;
  return json.length;
}

async function getJson(url, { timeout = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getText(url, { timeout = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

const WHY = {
  wheretheiss: 'the station\'s own feed',
  tle: 'propagated from the orbit data the station\'s feed publishes',
  celestrak: 'propagated from Celestrak\'s orbit data',
};

/** The plain-words name of a source, for a line on the card. */
export function sourceWords(source) {
  return WHY[source] ?? source;
}

/**
 * The one line the card shows when a later link in the chain answered: what
 * this position is, and how old the orbit data behind it is.
 */
export function provenanceLine(source, elementAge) {
  if (!source || source === 'wheretheiss') return '';
  const age = ageWords(elementAge);
  return `The station's own feed did not answer. This position is ${sourceWords(source)}${
    age ? `, ${age}` : ''
  }, and the light is worked out from it.`;
}

/**
 * The position chain: the station's own feed, then its published orbit data
 * propagated with SGP4, then Celestrak's copy of the same data, propagated the
 * same way. Returns the reading and which link gave it.
 */
export async function fetchPosition({ now = new Date(), warn = () => {} } = {}) {
  const problems = [];

  try {
    const data = await getJson(ISS_POSITION_URL, { timeout: 20000 });
    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      return { iss: data, source: 'wheretheiss', elementAge: null, problems };
    }
    problems.push('the station feed answered without a position in it');
  } catch (error) {
    problems.push(String(error.message ?? error));
  }

  // Second link: the element set the same feed publishes, propagated here.
  let tle = null;
  let tleSource = null;
  try {
    const data = await getJson(ISS_TLE_URL, { timeout: 20000 });
    if (data?.line1 && data?.line2) {
      tle = { line1: data.line1, line2: data.line2 };
      tleSource = 'tle';
    }
  } catch (error) {
    problems.push(String(error.message ?? error));
  }

  if (!tle) {
    // Third link: a different operator, same element set.
    try {
      const text = await getText(CELESTRAK_TLE_URL, { timeout: 20000 });
      tle = parseTleText(text);
      tleSource = tle ? 'celestrak' : null;
    } catch (error) {
      problems.push(String(error.message ?? error));
    }
  }

  if (tle) {
    const iss = positionFromTle(tle, now);
    if (iss) {
      return {
        iss,
        source: tleSource,
        elementAge: elementAgeMinutes(tleEpoch(tle.line1), now.getTime()),
        problems,
      };
    }
    problems.push('the orbit data would not propagate');
  }

  const error = new Error('no source gave a position');
  error.problems = problems;
  throw error;
}

/**
 * Space weather: NOAA first, because it needs no key and answers across
 * origins, then NASA's feed, which runs on a shared demo key with a small
 * hourly limit.
 */
export async function fetchSpaceWeather({ apiKey = 'DEMO_KEY', warn = () => {} } = {}) {
  const problems = [];

  try {
    const alerts = await getJson(SWPC_ALERTS_URL, { timeout: 15000 });
    const count = countSwpcAlerts(alerts);
    if (count !== null) return { status: 'ok', count, source: 'swpc', problems };
    problems.push('NOAA answered with something that was not a list');
  } catch (error) {
    problems.push(String(error.message ?? error));
  }

  const end = new Date();
  const start = new Date(end.getTime() - 2 * 24 * 60 * 60 * 1000);
  const day = (date) => date.toISOString().slice(0, 10);
  const url = `${DONKI_URL}?startDate=${day(start)}&endDate=${day(end)}&type=all&api_key=${apiKey}`;

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (response.status === 429) return { status: 'limited', count: null, source: 'donki', problems };
    if (!response.ok) {
      let message = '';
      try {
        const body = await response.json();
        message = String(body?.error?.message || body?.error || '');
      } catch (error) {
        message = '';
      }
      if (/limit|quota|DEMO_KEY|hour/i.test(message)) {
        return { status: 'limited', count: null, source: 'donki', problems };
      }
      warn('NASA answered', response.status, message);
      return { status: 'error', count: null, source: 'donki', problems };
    }
    const notices = await response.json();
    return { status: 'ok', count: Array.isArray(notices) ? notices.length : 0, source: 'donki', problems };
  } catch (error) {
    problems.push(String(error.message ?? error));
    warn('No space weather this time', error);
    return { status: 'error', count: null, source: 'donki', problems };
  }
}
