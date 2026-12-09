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

// --- turning the numbers into music -------------------------------------
// Same mapping as src/music_generator.py, kept in step by hand.

export const SCALES = {
  peaceful: [60, 62, 64, 67, 69, 72, 74, 76],
  mysterious: [60, 62, 63, 67, 69, 70, 72, 75],
  cosmic: [60, 64, 67, 71, 74, 77, 81, 84],
  ethereal: [60, 65, 67, 72, 74, 79, 81, 86],
};

export const REGION_SCALES = {
  'Pacific Ocean': 'peaceful',
  'Atlantic Ocean': 'peaceful',
  'Indian Ocean': 'ethereal',
  'Southern Ocean': 'mysterious',
  'Arctic Ocean': 'mysterious',
  Antarctica: 'mysterious',
  Greenland: 'mysterious',
  'North America': 'cosmic',
  'South America': 'ethereal',
  Europe: 'cosmic',
  Africa: 'cosmic',
  Asia: 'ethereal',
  Australia: 'peaceful',
};

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const between = (value, from, to, low, high) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return low + t * (high - low);
};

/**
 * Map a station snapshot to musical decisions.
 * Every number here comes from a real reading; nothing is random.
 */
export function musicFor(iss, solarEvents = 0) {
  const altitude = Number.isFinite(iss.altitude) ? iss.altitude : 418;
  const velocity = Number.isFinite(iss.velocity) ? iss.velocity : 27600;
  const region = regionFor(iss.latitude, iss.longitude);

  const scaleType = REGION_SCALES[region.name] || 'peaceful';
  const baseOctave = between(altitude, 400, 430, 3, 5);
  const noteDensity = between(velocity, 27400, 27800, 0.3, 0.8);

  let brightness = 0.6;
  if (iss.visibility === 'daylight') brightness = 0.85;
  else if (iss.visibility === 'eclipsed') brightness = 0.35;
  if (Math.abs(iss.latitude) > 60) brightness = Math.min(1, brightness + 0.05);

  const complexity = between(solarEvents, 0, 10, 0.2, 0.9);
  const volume = Math.round(between(complexity, 0.2, 0.9, 58, 88));
  const tempo = Math.round(between(velocity, 27400, 27800, 56, 68));

  // Altitude is the only thing that moves the root: whole semitones up or down.
  const rootShift = Math.trunc((baseOctave - 4) * 12);
  const notes = SCALES[scaleType].map((note) => note + rootShift);

  return {
    region,
    scaleType,
    baseOctave,
    noteDensity,
    brightness,
    complexity,
    volume,
    tempo,
    rootShift,
    notes,
  };
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** 62 -> "D4" */
export function noteName(midi) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** A plain sentence about how the readings became the music. */
export function mappingLine(music) {
  const octave = music.baseOctave.toFixed(1);
  const light = music.brightness > 0.7 ? 'bright' : music.brightness < 0.5 ? 'dark' : 'soft';
  return `octave ${octave} · ${music.tempo} bpm · ${music.scaleType} scale in ${noteName(music.notes[0])} · ${light}`;
}
