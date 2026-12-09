// Pure logic for the page: no DOM, no network, so it can be tested in node.
//
// The region boxes mirror src/data_ingestion.py. They are a coarse guess at
// which part of Earth the station is over, which is all the music needs.

const LAND = [
  ['Antarctica', -90, -60, -180, 180],
  ['Greenland', 59, 84, -73, -12],
  ['Europe', 36, 71, -10, 40],
  ['Africa', -35, 37, -18, 51],
  ['Australia', -44, -10, 113, 154],
  ['South America', -56, 13, -82, -34],
  ['North America', 15, 83, -168, -52],
  ['Asia', -11, 82, 26, 180],
];

const OCEANS = [
  ['Arctic Ocean', 66, 90, -180, 180],
  ['Southern Ocean', -90, -50, -180, 180],
  ['Indian Ocean', -50, 30, 20, 147],
  ['Atlantic Ocean', -60, 66, -80, 20],
];

const inside = (latitude, longitude, [, minLat, maxLat, minLon, maxLon]) =>
  latitude >= minLat && latitude <= maxLat && longitude >= minLon && longitude <= maxLon;

/**
 * Name the part of Earth at these coordinates.
 * Returns { name, ocean } where ocean decides whether the phrase needs "the".
 */
export function regionFor(latitude, longitude) {
  for (const box of LAND) {
    if (inside(latitude, longitude, box)) return { name: box[0], ocean: false };
  }
  for (const box of OCEANS) {
    if (inside(latitude, longitude, box)) return { name: box[0], ocean: true };
  }
  return { name: 'Pacific Ocean', ocean: true };
}

/** "the Pacific Ocean" or "North America", for use in a sentence. */
export function regionPhrase(region) {
  return region.ocean ? `the ${region.name}` : region.name;
}
