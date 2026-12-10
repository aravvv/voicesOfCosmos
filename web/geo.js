// Geometry for the map and for naming the part of Earth under the station.
// No DOM and no network, so node can test it.
//
// The coastlines come from web/world.js as rings of whole tenths of a degree.

import { LAND } from './world.js';

/** Degrees of longitude and latitude to a point on the 360 by 180 map. */
export function project(latitude, longitude) {
  return { x: longitude + 180, y: 90 - latitude };
}

/** One ring as an SVG path, in the 360 by 180 viewBox. */
export function ringPath(ring) {
  const parts = [];
  for (let index = 0; index < ring.length; index += 2) {
    const x = (ring[index] / 10 + 180).toFixed(1);
    const y = (90 - ring[index + 1] / 10).toFixed(1);
    parts.push(`${index === 0 ? 'M' : 'L'}${x} ${y}`);
  }
  return `${parts.join(' ')} Z`;
}

/** Every coastline as a path, built once when the module loads. */
export const LAND_PATHS = LAND.map(ringPath);

/** Is this point on land? Ray casting, counted across every ring. */
export function isOnLand(latitude, longitude) {
  let inside = false;
  for (const ring of LAND) {
    let previousLon = ring[ring.length - 2] / 10;
    let previousLat = ring[ring.length - 1] / 10;
    for (let index = 0; index < ring.length; index += 2) {
      const lon = ring[index] / 10;
      const lat = ring[index + 1] / 10;
      if (lat > latitude !== previousLat > latitude) {
        const crossing = previousLon + ((latitude - previousLat) * (lon - previousLon)) / (lat - previousLat);
        if (longitude < crossing) inside = !inside;
      }
      previousLon = lon;
      previousLat = lat;
    }
  }
  return inside;
}
