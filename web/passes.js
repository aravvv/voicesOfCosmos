// Real passes, from a real orbit.
//
// The position on the rest of the page comes from a live reading. A pass in the
// future can't come from a reading, so this uses a two-line element set - the
// orbit written down by US Space Force tracking and published by Celestrak or
// Where the ISS at? - and propagates it with SGP4 (satellite.js). No invented
// curve: if the element set is old, the page says how old it is.
//
// A pass counts as visible when the station is above the horizon, the station
// is in sunlight, and the sky where the reader is standing is dark enough to
// see it. That is the same rule a star chart uses.

import {
  twoline2satrec,
  propagate,
  gstime,
  eciToEcf,
  eciToGeodetic,
  ecfToLookAngles,
  degreesLat,
  degreesLong,
} from './vendor/satellite.js';
import { sunElevation } from './cosmos.js';

export const TLE_URL = 'https://api.wheretheiss.at/v1/satellites/25544/tles';

let cachedTle = null;

/** The last published element set, fetched once and kept for the visit. */
export async function fetchElementSet() {
  if (cachedTle) return cachedTle;
  const response = await fetch(TLE_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`element set unavailable: ${response.status}`);
  cachedTle = parseTle(await response.json());
  return cachedTle;
}

/** The element set, either as the API returns it or as two plain lines. */
export function parseTle(input) {
  const line1 = input.line1 ?? String(input).split('\n').map((line) => line.trim()).find((line) => line.startsWith('1 '));
  const line2 = input.line2 ?? String(input).split('\n').map((line) => line.trim()).find((line) => line.startsWith('2 '));
  if (!line1 || !line2) throw new Error('no element set in that text');
  return { line1, line2, epoch: epochOf(line1) };
}

/** The moment the element set was written, read out of its first line. */
export function epochOf(line1) {
  const year = 2000 + Number(line1.slice(18, 20));
  const day = Number(line1.slice(20, 32));
  return new Date(Date.UTC(year, 0, 1) + (day - 1) * 86400000);
}

const RAD = Math.PI / 180;

const EARTH_KM = 6371;

/** Which way the Sun is, as a unit vector in the same frame as the orbit. */
export function sunUnitEci(date) {
  const n = (date.getTime() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;
  const meanLongitude = (280.46 + 0.9856474 * n) * RAD;
  const meanAnomaly = (357.528 + 0.9856003 * n) * RAD;
  const longitude =
    meanLongitude + (1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * RAD;
  const tilt = (23.439 - 0.0000004 * n) * RAD;
  return [Math.cos(longitude), Math.cos(tilt) * Math.sin(longitude), Math.sin(tilt) * Math.sin(longitude)];
}

/**
 * Is the station in sunlight? The Earth's shadow is a cylinder the width of the
 * planet: anything on the Sun's side is lit, and behind the Earth only what is
 * more than one Earth radius off the Sun-station line is still lit. That is why
 * a pass at dusk can be visible when one at midnight cannot.
 */
export function inSunlight(positionEci, date) {
  const sun = sunUnitEci(date);
  const along = positionEci.x * sun[0] + positionEci.y * sun[1] + positionEci.z * sun[2];
  if (along > 0) return true;
  const across = Math.hypot(
    positionEci.x - along * sun[0],
    positionEci.y - along * sun[1],
    positionEci.z - along * sun[2]
  );
  return across > EARTH_KM;
}

/** A function that says where the station is in the sky from one place, at one time. */
export function skyFrom(tle, observer) {
  const satrec = twoline2satrec(tle.line1, tle.line2);
  const observerGd = {
    longitude: observer.longitude * RAD,
    latitude: observer.latitude * RAD,
    height: (observer.height ?? 0) / 1000,
  };

  return function look(date) {
    const state = propagate(satrec, date);
    if (!state || !state.position) return null;
    const gmst = gstime(date);
    const positionEcf = eciToEcf(state.position, gmst);
    const angles = ecfToLookAngles(observerGd, positionEcf);
    const geo = eciToGeodetic(state.position, gmst);
    const latitude = degreesLat(geo.latitude);
    const longitude = degreesLong(geo.longitude);
    return {
      elevation: angles.elevation / RAD,
      azimuth: angles.azimuth / RAD,
      rangeKm: angles.rangeSat,
      latitude,
      longitude,
      sunlit: inSunlight(state.position, date),
    };
  };
}

/**
 * Every pass over the observer in the next `days`, each with the highest point
 * it reaches and whether it will be visible to someone standing there.
 */
export function findPasses(tle, observer, { from = Date.now(), days = 10, minElevation = 10, stepSeconds = 20 } = {}) {
  const look = skyFrom(tle, observer);
  const end = from + days * 86400000;
  const passes = [];
  let current = null;
  let previous = null;

  for (let time = from; time <= end; time += stepSeconds * 1000) {
    const date = new Date(time);
    const now = look(date);

    if (now && now.elevation >= minElevation) {
      if (!current) {
        current = {
          start: previous?.time ?? time,
          peak: time,
          maxElevation: now.elevation,
          peakAzimuth: now.azimuth,
          // Where it comes up and where it goes down: the highest point alone
          // does not tell a reader which way to look first.
          riseAzimuth: now.azimuth,
          setAzimuth: now.azimuth,
          visible: false,
        };
      }
      if (now.elevation > current.maxElevation) {
        current.maxElevation = now.elevation;
        current.peak = time;
        current.peakAzimuth = now.azimuth;
      }
      if (now.sunlit && sunElevation(observer.latitude, observer.longitude, Math.round(time / 1000)) < -6) {
        current.visible = true;
      }
      current.end = time;
      current.setAzimuth = now.azimuth;
      // A few points along the pass, so the page can draw the way it crosses
      // the sky rather than only naming the two ends. Every sixth sample is
      // about two minutes at the window's step, which is enough for a curve and
      // small enough to keep the object cheap.
      current.samples = current.samples ?? [];
      if (current.samples.length < 24) {
        const last = current.samples[current.samples.length - 1];
        if (!last || Math.abs(now.azimuth - last.azimuth) > 0.5 || Math.abs(now.elevation - last.elevation) > 0.5) {
          current.samples.push({
            elevation: now.elevation,
            azimuth: now.azimuth,
            // Seconds into the pass: the samples are not evenly spaced, because
            // they are recorded when the sky has moved half a degree, so a
            // count of samples would over-weight the fast part of the pass.
            t: Math.round((time - current.start) / 1000),
          });
        }
      }
    } else if (current) {
      passes.push(finish(current));
      current = null;
    }

    if (now) previous = { time, ...now };
  }

  if (current) passes.push(finish(current));
  return passes;
}

function finish(pass) {
  return {
    start: new Date(pass.start),
    end: new Date(pass.end),
    peak: new Date(pass.peak),
    maxElevation: Math.round(pass.maxElevation * 10) / 10,
    peakAzimuth: Number.isFinite(pass.peakAzimuth) ? Math.round(pass.peakAzimuth) : null,
    riseAzimuth: Number.isFinite(pass.riseAzimuth) ? Math.round(pass.riseAzimuth) : null,
    // The way across the sky, rounded to a tenth of a degree: a drawing needs a
    // shape, not the precision of the prediction.
    track: Array.isArray(pass.samples)
      ? pass.samples.map((point) => ({
          elevation: Math.round(point.elevation * 10) / 10,
          azimuth: Math.round(point.azimuth * 10) / 10,
          t: point.t,
        }))
      : [],
    setAzimuth: Number.isFinite(pass.setAzimuth) ? Math.round(pass.setAzimuth) : null,
    seconds: Math.round((pass.end - pass.start) / 1000),
    visible: pass.visible,
  };
}

/**
 * How long a pass spends above a given height, from the track it carries. The
 * intervals are weighted by the time between samples, so the answer is the
 * time above the line rather than the share of samples above it.
 */
export function timeAbove(pass, degrees = 30) {
  const track = Array.isArray(pass?.track) ? pass.track : [];
  if (track.length < 2) return null;
  let seconds = 0;
  for (let index = 1; index < track.length; index += 1) {
    const middle = (track[index].elevation + track[index - 1].elevation) / 2;
    if (middle >= degrees) seconds += track[index].t - track[index - 1].t;
  }
  return Math.round(seconds);
}

/**
 * The clock and the length, from the same rounding.
 *
 * The times were shown to the minute and the length to the second, so one line
 * read "7:54 to 8:00 PM, 6 min 40 s long" and the arithmetic in front of the
 * reader did not add up: 7:54 to 8:00 is six minutes. Thirty seconds is
 * invisible for a pass you watch with your eyes; a line that does not add up is
 * not. Both come from the same rounded minute now, and the length is the
 * difference between the two times on the line.
 */
export function shownWindow(pass) {
  const minute = 60000;
  const start = new Date(Math.round(pass.start.getTime() / minute) * minute);
  const end = new Date(Math.round(pass.end.getTime() / minute) * minute);
  return { start, end, seconds: Math.round((end.getTime() - start.getTime()) / 1000) };
}

/**
 * A part of a pass, in whole minutes.
 *
 * The time above thirty degrees is measured from the track in seconds, and the
 * sentence that used it said "about 3 min 30 s": a second of a pass you watch
 * with your eyes, said twice over, in a sentence that had already said "about".
 * Whole minutes, the same way the picture counts them, so the page and the
 * picture cannot disagree about the same part of the same pass.
 */
export function aboutMinutes(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const minutes = Math.round(seconds / 60);
  return minutes < 1 ? 'under a minute' : `${minutes} min`;
}

const COMPASS = [
  'north',
  'north-north-east',
  'north-east',
  'east-north-east',
  'east',
  'east-south-east',
  'south-east',
  'south-south-east',
  'south',
  'south-south-west',
  'south-west',
  'west-south-west',
  'west',
  'west-north-west',
  'north-west',
  'north-north-west',
];

/** Which way to face, in words, from a bearing in degrees. */
export function compass(azimuth) {
  if (!Number.isFinite(azimuth)) return null;
  const turn = ((azimuth % 360) + 360) % 360;
  return COMPASS[Math.round(turn / 22.5) % 16];
}

/** The next pass someone standing there can actually see, or null if none in the window. */
export function nextVisiblePass(tle, observer, options = {}) {
  const passes = findPasses(tle, observer, options);
  return passes.find((pass) => pass.visible) ?? null;
}

/** How many minutes one lap takes, straight from the element set's mean motion. */
export function periodMinutes(tle) {
  const revsPerDay = Number(tle.line2.slice(52, 63));
  if (!Number.isFinite(revsPerDay) || revsPerDay <= 0) return 92.9;
  return 1440 / revsPerDay;
}

/**
 * Where the station goes over the next `minutes`, sampled - latitude, longitude
 * and whether it is in sunlight at that moment.
 */
export function orbitSamples(tle, from, { minutes = 95, stepSeconds = 30 } = {}) {
  const look = skyFrom(tle, { latitude: 0, longitude: 0 });
  const samples = [];
  for (let seconds = 0; seconds <= minutes * 60; seconds += stepSeconds) {
    const date = new Date(from.getTime() + seconds * 1000);
    const seen = look(date);
    if (!seen) continue;
    samples.push({ date, seconds, latitude: seen.latitude, longitude: seen.longitude, sunlit: seen.sunlit });
  }
  return samples;
}

/**
 * The same search, cached for the hour: the spine and the pass block both ask
 * for the next visible pass, and ten days of propagation is too much to do twice.
 */
const passCache = new Map();

export function findPassesCached(tle, observer, options = {}) {
  // The window is part of the key: a longer look ahead asks the same sky for
  // more days, and answering it with the ten-day answer would be a wrong pass
  // presented as a found one.
  const { days = 10, stepSeconds = 20, minElevation = 10 } = options;
  const key = `${observer.latitude.toFixed(2)},${observer.longitude.toFixed(2)},${Math.floor(
    Date.now() / 3600000
  )},${days},${stepSeconds},${minElevation}`;
  if (!passCache.has(key)) passCache.set(key, findPasses(tle, observer, options));
  return passCache.get(key);
}

/** How long a set of elements has been sitting around, in hours. */
export function ageHours(tle, now = Date.now()) {
  return (now - tle.epoch.getTime()) / 3600000;
}
