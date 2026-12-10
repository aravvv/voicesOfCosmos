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

/**
 * The night half of the map, as a column per few degrees of longitude.
 * Each column runs from the terminator to the pole that is in shadow.
 *
 * Columns rather than one polygon: at an equinox the terminator is a pair of
 * meridians, and a filled polygon has to be closed the right way round. A
 * column is either almost the whole height or nothing, which is correct there
 * and everywhere else.
 */
export function nightColumns(subsolar, step = 2) {
  const sunLat = subsolar.latitude;
  const tan = Math.tan((sunLat * Math.PI) / 180);
  const columns = [];

  for (let longitude = -180; longitude < 180; longitude += step) {
    const h = ((longitude + step / 2 - subsolar.longitude) * Math.PI) / 180;
    let terminator;
    if (Math.abs(tan) < 1e-9) {
      // equinox: the shadow is everything more than a quarter turn from the Sun
      terminator = Math.cos(h) < 0 ? 90 : -90;
    } else {
      terminator = (Math.atan(-Math.cos(h) / tan) * 180) / Math.PI;
    }

    const { x } = project(0, longitude);
    if (sunLat >= 0) {
      // the Sun is north, so the shadow is the southern part of the column
      const { y } = project(terminator, longitude);
      columns.push({ x, y, width: step, height: 180 - y });
    } else {
      const { y } = project(terminator, longitude);
      columns.push({ x, y: 0, width: step, height: y });
    }
  }

  return columns.filter((column) => column.height > 0.01);
}

// A coarse box for each ocean, used only for points that are not on land.
// Order matters: the first box that holds the point names the water.
const OCEANS = [
  ['Arctic Ocean', 66, 90, -180, 180],
  ['Southern Ocean', -90, -50, -180, 180],
  ['Indian Ocean', -50, 30, 20, 147],
  ['Atlantic Ocean', -60, 66, -80, 20],
  ['Pacific Ocean', -60, 66, 147, 180],
  ['Pacific Ocean', -60, 66, -180, -80],
];

// A coarse box for each continent, used only for points that are on land.
const LAND_BOXES = [
  ['Antarctica', -90, -60, -180, 180],
  ['Iceland', 63, 67, -25, -13],
  ['Greenland', 59, 84, -73, -12],
  ['Europe', 36, 71, -10, 40],
  ['Africa', -35, 37, -18, 51],
  ['Australia', -44, -10, 113, 154],
  ['Oceania', -50, -10, 154, 180],
  ['South America', -56, 13, -82, -34],
  ['North America', 15, 83, -168, -52],
  ['Asia', -11, 82, 26, 180],
];

const inside = (latitude, longitude, [, minLat, maxLat, minLon, maxLon]) =>
  latitude >= minLat && latitude <= maxLat && longitude >= minLon && longitude <= maxLon;

function boxName(boxes, latitude, longitude) {
  for (const box of boxes) {
    if (inside(latitude, longitude, box)) return box[0];
  }
  return null;
}

/**
 * Name the part of Earth at these coordinates.
 * Returns { name, ocean } where ocean decides whether the phrase needs "the".
 *
 * The coastlines decide land or water first, so a point in the Gulf of Guinea
 * is the Atlantic and not "Africa"; the boxes only pick a name once that is known.
 */
export function placeFor(latitude, longitude) {
  if (isOnLand(latitude, longitude)) {
    const name = boxName(LAND_BOXES, latitude, longitude) || 'land';
    return { name, ocean: false };
  }
  const name = boxName(OCEANS, latitude, longitude) || 'Pacific Ocean';
  return { name, ocean: true };
}
