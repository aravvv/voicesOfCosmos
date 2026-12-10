// One whole orbit, worked out from the reading on the page.
//
// This is not an ephemeris: no TLE, no SGP4. It is the shape of the orbit that
// the station's own numbers imply - a circle at this height, tilted 51.64
// degrees, turning once every 92.4 minutes while the Earth turns underneath it.
// Good enough to say which part of the world the station will cross next and
// which of those crossings are in daylight, which is what the music needs.

import { regionFor, sunElevation } from './cosmos.js';

const EARTH_RADIUS_KM = 6371;
const INCLINATION = 51.64;
const EARTH_MINUTES_PER_TURN = 1436.07; // 23h 56m 4s
const RAD = Math.PI / 180;

/** The minutes one lap takes, from the height and the speed that were read. */
export function lapMinutes(iss) {
  const altitude = Number.isFinite(iss.altitude) ? iss.altitude : 418;
  const speed = Number.isFinite(iss.velocity) ? iss.velocity : 27600;
  return ((2 * Math.PI * (EARTH_RADIUS_KM + altitude)) / speed) * 60;
}

/**
 * Where the station goes over one lap: one sample a minute.
 * The latitude swings between the inclinations; the longitude advances by a
 * lap's worth of orbit minus the turn the Earth makes in the same time.
 */
export function orbitTrack(iss, { minutes = 96, step = 1 } = {}) {
  const lap = lapMinutes(iss);
  const start = iss.timestamp ?? Math.floor(Date.now() / 1000);

  // where it is in the lap now, from the latitude it is at
  const sinU = Math.sin((iss.latitude * RAD) / 1) / Math.sin(INCLINATION * RAD);
  const u0 = Math.asin(Math.max(-1, Math.min(1, sinU)));

  const samples = [];
  for (let minute = 0; minute <= minutes; minute += step) {
    const u = u0 + (2 * Math.PI * minute) / lap;
    const latitude = Math.asin(Math.sin(INCLINATION * RAD) * Math.sin(u)) / RAD;
    const longitude = ((iss.longitude + (minute * 360) / lap - (minute * 360) / EARTH_MINUTES_PER_TURN + 540) % 360) - 180;
    const region = regionFor(latitude, longitude);
    samples.push({
      minute,
      latitude,
      longitude,
      region: region.name,
      ocean: region.ocean,
      sun: sunElevation(latitude, longitude, start + minute * 60),
    });
  }

  return { lap, samples };
}

/**
 * Eight chapters across the lap, each with the scale of the part of the world
 * it is over and the brightness of the light it is in.
 */
export function orbitChapters(iss, { chapters = 8 } = {}) {
  const { samples } = orbitTrack(iss, { minutes: Math.round(lapMinutes(iss)), step: 1 });
  const perChapter = Math.floor(samples.length / chapters);
  const out = [];

  for (let index = 0; index < chapters; index += 1) {
    const slice = samples.slice(index * perChapter, (index + 1) * perChapter);
    if (!slice.length) continue;
    const middle = slice[Math.floor(slice.length / 2)];
    const lit = slice.filter((sample) => sample.sun > 0).length / slice.length;
    out.push({
      from: slice[0].minute,
      to: slice[slice.length - 1].minute,
      region: middle.region,
      ocean: middle.ocean,
      daylight: lit,
      latitude: middle.latitude,
      longitude: middle.longitude,
    });
  }

  return { lap: lapMinutes(iss), chapters: out };
}
