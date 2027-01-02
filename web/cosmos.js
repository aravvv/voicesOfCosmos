// Pure logic for the page: no DOM, no network, so it can be tested in node.
//
// Naming the place under the station is web/geo.js’s job: it tests the real
// coastlines first, so open water is named as water and not as the continent
// whose box happens to hold it.

import { placeFor } from './geo.js';

/** Name the part of Earth at these coordinates. */
export function regionFor(latitude, longitude) {
  return placeFor(latitude, longitude);
}

const EARTH_KM = 6371;

/**
 * How far apart two positions are, in kilometres, over the surface.
 * Longitude wraps, so a pass over the date line is a short hop and not most
 * of the way round the planet.
 */
export function greatCircleKm(a, b) {
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(((b.longitude - a.longitude + 540) % 360) - 180);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "the Pacific Ocean" or "North America", for use in a sentence. */
export function regionPhrase(region) {
  return region.ocean ? `the ${region.name}` : region.name;
}

// --- where the Sun is ---------------------------------------------------
// Enough astronomy to shade the night half of the map and to say how high the
// Sun is over the station. Good to about half a degree, which is all a map of
// this size can show.

const RAD = Math.PI / 180;

/** The point on Earth with the Sun directly overhead, at this moment. */
export function subsolarPoint(timestamp) {
  const date = new Date(timestamp * 1000);
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((date.getTime() - startOfYear) / 86400000) + 1;

  // the Sun’s declination: how far north or south of the equator it is
  const declination = -23.44 * Math.cos(RAD * (360 / 365) * (dayOfYear + 10));

  // the equation of time: the Sun’s clock and the mean clock disagree a little
  const B = RAD * (360 / 365) * (dayOfYear - 81);
  const minutes = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);

  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const longitude = (((-15 * (utcHours - 12) - minutes / 4 + 540) % 360) + 360) % 360 - 180;

  return { latitude: declination, longitude };
}

/** How high the Sun is above the horizon at a place, in degrees. */
export function sunElevation(latitude, longitude, timestamp) {
  const sun = subsolarPoint(timestamp);
  const cosZenith =
    Math.sin(latitude * RAD) * Math.sin(sun.latitude * RAD) +
    Math.cos(latitude * RAD) * Math.cos(sun.latitude * RAD) * Math.cos((longitude - sun.longitude) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, cosZenith))) / RAD;
}

/** A sentence about the Sun over the station, in plain words. */
/**
 * What the light is doing at the point on the ground the station is over.
 *
 * This used to end "...the station is in the Earth’s shadow", which is a
 * different fact: at 420 km the station is still in sunlight long after the
 * ground below has gone dark. The ground sentence now says only what the ground
 * is doing, and the station’s own light comes from its reading.
 */
export function sunLine(latitude, longitude, timestamp) {
  const elevation = sunElevation(latitude, longitude, timestamp);
  const rounded = Math.round(elevation);
  if (elevation > 2) return `The ground below is in daylight: the Sun is ${rounded}° above the horizon there.`;
  if (elevation < -2) return `The ground below is in the dark: the Sun is ${Math.abs(rounded)}° below the horizon there.`;
  return 'The ground below is at the edge of sunrise or sunset right now.';
}

/**
 * When the ground and the station disagree about the light, say which is which
 * rather than letting two lines on the card contradict each other.
 */
export function lightNote(iss, timestamp) {
  const when = timestamp ?? iss.timestamp;
  if (!when) return '';
  const elevation = sunElevation(iss.latitude, iss.longitude, when);
  const groundDay = elevation > 0;
  const stationDay = iss.visibility === 'daylight';
  const stationNight = iss.visibility === 'eclipsed';
  const altitude = Number.isFinite(iss.altitude) ? Math.round(iss.altitude) : 420;

  if (stationDay && !groundDay) {
    return `Both can be true: ${altitude} km up the station is still in sunlight while the ground below has already gone dark.`;
  }
  if (stationNight && groundDay) {
    return `The reading says the station is in the Earth’s shadow, but the Sun is above the horizon at the ground below. The two disagree, and the LIGHT row is what the reading says.`;
  }
  return '';
}

// --- keeping a moment in a link -----------------------------------------
// A reading is seven numbers and a word. That fits in a URL, so a link can
// carry the moment itself: the same place, the same music, the same entry,
// without this page storing anything about the people who open it.

const LIGHT_CODES = { daylight: 'd', eclipsed: 'e' };
const LIGHT_WORDS = { d: 'daylight', e: 'eclipsed' };

/** The moment as a short string, safe to put after `#moment=` in a link. */
export function encodeMoment(iss, solarEvents = null) {
  const round = (value, places) => Number(value).toFixed(places);
  return [
    round(iss.latitude, 3),
    round(iss.longitude, 3),
    round(iss.altitude ?? 0, 1),
    Math.round(iss.velocity ?? 0),
    LIGHT_CODES[iss.visibility] || 'u',
    Math.round(iss.timestamp ?? Date.now() / 1000),
    solarEvents === null || solarEvents === undefined ? 'x' : String(Math.max(0, Math.round(solarEvents))),
  ].join(',');
}

/** Read a moment back out of a link. Returns null for anything malformed. */
export function decodeMoment(text) {
  if (typeof text !== 'string') return null;
  const parts = text.split(',');
  if (parts.length !== 7) return null;

  const [lat, lon, altitude, velocity, light, timestamp, solar] = parts;
  const numbers = [lat, lon, altitude, velocity, timestamp].map(Number);
  if (numbers.some((value) => !Number.isFinite(value))) return null;

  const [latitude, longitude, height, speed, when] = numbers;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (height < 0 || height > 2000) return null;
  if (speed < 0 || speed > 50000) return null;
  if (!LIGHT_WORDS[light] && light !== 'u') return null;

  return {
    iss: {
      latitude,
      longitude,
      altitude: height,
      velocity: speed,
      visibility: LIGHT_WORDS[light] || 'unknown',
      timestamp: when,
    },
    solarEvents: solar === 'x' ? null : Number(solar),
  };
}

// --- keeping a place in a link -----------------------------------------
// A pass is only visible from somewhere, so the place is part of the question.
// A link can carry it: the city's name and where it is, in the fragment, which
// a browser never sends to the server. Opening the link works the passes out
// for that place again, from whatever orbit is published on the day it is
// opened - which is the whole point of a link kept for later.

const WHERE_KEY = 'where=';

/** A place as a fragment: `where=Bengaluru%2C%20IN@12.972,77.595,920`. */
export function encodeWhere(city) {
  const name = encodeURIComponent(String(city?.name ?? '').trim());
  const latitude = Number(city?.latitude);
  const longitude = Number(city?.longitude);
  if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
  const height = Math.round(Number(city?.height) || 0);
  return `${WHERE_KEY}${name}@${latitude.toFixed(3)},${longitude.toFixed(3)},${height}`;
}

/** Read a place back out of a fragment. Null for anything malformed. */
export function decodeWhere(hash) {
  if (typeof hash !== 'string') return null;
  const body = hash.replace(/^#/, '');
  // Other things live in this fragment too, so the place is one part of it.
  const part = body.split('&').find((piece) => piece.startsWith(WHERE_KEY));
  if (!part) return null;
  const text = part.slice(WHERE_KEY.length);
  const at = text.lastIndexOf('@');
  if (at <= 0) return null;
  let name;
  try {
    name = decodeURIComponent(text.slice(0, at)).trim();
  } catch (error) {
    // A half-encoded name from a chat app that cut the link short.
    return null;
  }
  if (!name) return null;
  const [latitude, longitude, height] = text.slice(at + 1).split(',').map(Number);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return {
    name,
    latitude,
    longitude,
    height: Number.isFinite(height) ? height : 0,
    // A place that came from a link is not the visitor's, and nothing about it
    // is written to this browser: the link is the record.
    fromLink: true,
  };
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
  Oceania: 'peaceful',
  land: 'mysterious',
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

  // Light, and only light. There used to be a small nudge for high latitudes
  // here, kept because the poles "felt different"; it had no reason behind it
  // that survived being written down, so it is gone.
  let brightness = 0.6;
  if (iss.visibility === 'daylight') brightness = 0.85;
  else if (iss.visibility === 'eclipsed') brightness = 0.35;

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
/**
 * Why this piece sounds the way it does, in one line.
 *
 * A quiet passage is a reading, not a fault: the piece follows the light, the
 * speed and the space weather. Saying which of those is doing it keeps a soft
 * passage from reading as broken.
 */
export function soundReason(music, { solarEvents = null } = {}) {
  const reasons = [];
  const soft = [];

  if (music.brightness <= 0.45) {
    reasons.push('it is on the night side, where the chord is thin');
    soft.push(true);
  } else if (music.brightness >= 0.8) {
    reasons.push('it is in daylight, where the chord is full');
  } else {
    reasons.push('it is in twilight, so the chord sits between the two');
  }

  if (solarEvents === 0) {
    reasons.push('space weather is quiet, so there are no sparkles');
    soft.push(true);
  } else if (solarEvents >= 4) {
    // The same number the card calls space weather notices, called the same
    // thing here: one count with two names reads as two different facts.
    reasons.push(`${solarEvents} space weather notices are adding sparkles`);
  } else if (Number.isFinite(solarEvents) && solarEvents > 0) {
    reasons.push(`${solarEvents} space weather ${solarEvents === 1 ? 'notice' : 'notices'} in the feed`);
  }

  if (music.noteDensity <= 0.4) {
    reasons.push('it is near the slow end of its speed, so notes are sparse');
    soft.push(true);
  } else if (music.noteDensity >= 0.7) {
    reasons.push('it is moving fast, so notes come quickly');
  }

  const lead = soft.length >= 2 ? 'Soft is the reading, not a fault' : 'This one is fuller than most';
  return `${lead}: ${reasons.join('; ')}.`;
}

export function noteName(midi) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** A plain sentence about how the readings became the music. */
export function mappingLine(music) {
  const octave = music.baseOctave.toFixed(1);
  const light = music.brightness > 0.7 ? 'bright' : music.brightness < 0.5 ? 'dark' : 'soft';
  return `octave ${octave} · ${music.tempo} bpm · ${music.scaleType} scale in ${noteName(music.notes[0])} · ${light}`;
}

/**
 * What to say about the Sun, given what the space weather feed did.
 * A feed that is down or out of requests is said plainly; nothing is filled in.
 */
export function solarLabel(solar) {
  if (!solar || solar.status === 'unknown') return { value: 'no word yet', note: '' };

  if (solar.status === 'limited') {
    return {
      value: 'feed out of requests',
      note: "NOAA’s space weather feed did not answer either, and NASA’s demo key allows about ten requests an hour from one address. The music has no solar texture until one of them comes back, and nothing is made up to fill the gap.",
    };
  }

  if (solar.status === 'error') {
    return {
      value: 'feed not answering',
      note: 'The space weather feed did not answer this time. The reading above is still real; the Sun just went unasked.',
    };
  }

  const count = solar.count ?? 0;
  // A count on its own says nothing about what is being counted or who says so,
  // and this is the one number on the card that is not NASA’s: it is NOAA’s
  // space weather alerts.
  // "36 notices" leaves the visitor to guess what a notice is. The noun says
  // it, and the note says whose alerts they are and what the page does with
  // them, without moving the source out of the line.
  // "36 notices" leaves the visitor to guess what is being counted. The noun
  // says it, and the source stays in the line: this is the one number on the
  // card that is NOAA’s rather than NASA’s.
  // The row's label says "Space weather" now, so the value does not say it a
  // second time: it was a sentence in a cell, and it broke across three lines
  // under a label that already named the subject. What a notice is belongs in
  // the line under the facts, where there is room for it.
  return {
    value: count === 0 ? 'quiet' : `${count} ${count === 1 ? 'notice' : 'notices'} from NOAA`,
    note:
      count === 0
        ? 'NOAA’s Space Weather Prediction Center has nothing posted right now, so the music plays plain.'
        : 'NOAA’s Space Weather Prediction Center posts them: solar flares, geomagnetic storms, radio blackouts. They are what makes the music push against its key.',
  };
}

/**
 * The music mapping, said out loud: each reading, the number behind it, and
 * what it decided. This is what the page promises when it says every number
 * comes from a real reading.
 */
export function mappingRows(iss, solarEvents = 0) {
  const music = musicFor(iss, solarEvents);
  const notes = Math.max(1, Math.round(music.noteDensity * 12));
  const light =
    iss.visibility === 'daylight' ? 'in daylight' : iss.visibility === 'eclipsed' ? 'in the dark' : 'light unknown';

  return [
    {
      reading: 'Height',
      value: `${(Number.isFinite(iss.altitude) ? iss.altitude : 418).toFixed(1)} km`,
      decision: `octave ${music.baseOctave.toFixed(1)}, so the piece sits on ${noteName(music.notes[0])}`,
    },
    {
      reading: 'Speed',
      value: `${Math.round(Number.isFinite(iss.velocity) ? iss.velocity : 27600).toLocaleString('en-US')} km/h`,
      decision: `${music.tempo} bpm, ${notes} notes in half a minute`,
    },
    {
      reading: 'Light',
      value: light,
      decision:
        music.brightness > 0.7
          ? 'bright: the chord keeps its seventh'
          : music.brightness < 0.5
            ? 'dark: the seventh comes out of the chord'
            : 'soft, in between',
    },
    {
      // The same label and the same words as the card above it: one count, one
      // name, whichever of the two a reader is looking at.
      reading: 'Space weather',
      value:
        solarEvents === null || solarEvents === undefined
          ? 'not asked'
          : `${solarEvents} ${solarEvents === 1 ? 'notice' : 'notices'} from NOAA`,
      decision: music.complexity > 0.5 ? 'a thicker harmony, and sparkles on top' : 'a thin, plain texture',
    },
    {
      reading: 'Place',
      value: regionPhrase(music.region),
      decision: `the ${music.scaleType} scale`,
    },
  ];
}

// --- the diary ---------------------------------------------------------
// The same shape as the template path in src/journal_generator.py: pick a
// line from a small set, fill it with the real readings, never invent one.

function hash(text) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function pick(options, seedText) {
  return options[hash(seedText) % options.length];
}

const OPENERS = {
  daylight: [
    (region) => `We came over ${region} on the daylight side and I stopped working to watch it slide past the window.`,
    (region) => `The light changed first, then the ground below: ${region}, open and quiet under the station.`,
    (region) => `Somewhere over ${region} the station crossed into day and the cabin went gold for a minute.`,
  ],
  eclipsed: [
    (region) => `We are in eclipse again, crossing ${region} in the dark, with nothing below but the occasional town.`,
    (region) => `Night pass over ${region}. The cabin lights are down and the window is the only bright thing in here.`,
    (region) => `Eclipse over ${region}, and the station is running on the quiet side of its orbit.`,
  ],
  unknown: [
    (region) => `We crossed ${region} while I was between tasks, and the ground below was the only thing worth looking at.`,
    (region) => `Somewhere over ${region} the orbit turned and I lost track of which side of the planet we were on.`,
    (region) => `We came over ${region} on this pass and I watched the coastline go by without writing anything down.`,
  ],
};

const CLOSERS = [
  'Nothing about this is routine yet. I still catch myself watching the curve of the horizon instead of the checklist.',
  'I wrote the same thing in here last week and I will probably write it again: from up here the planet looks like one place.',
  'Then the next task came up and the moment closed behind me, the way it always does on a good day.',
];

const TITLES = [
  (region) => `Over ${region}`,
  (region) => `${region}, In Passing`,
  (region) => `The View Across ${region}`,
  (region) => `One Orbit Over ${region}`,
];

/**
 * Write the diary entry for a snapshot.
 * solarEvents is null when the space weather has not been asked for yet.
 */
export function diaryFor(iss, { solarEvents = null } = {}) {
  const region = regionFor(iss.latitude, iss.longitude);
  const place = regionPhrase(region);
  const light = iss.visibility === 'daylight' ? 'daylight' : iss.visibility === 'eclipsed' ? 'eclipsed' : 'unknown';
  const seed = `${region.name}|${iss.latitude.toFixed(1)}|${iss.longitude.toFixed(1)}|${light}`;

  const opener = pick(OPENERS[light], `${seed}|opener`)(place);

  const latitudeWord = iss.latitude >= 0 ? 'north' : 'south';
  const longitudeWord = iss.longitude >= 0 ? 'east' : 'west';
  const position =
    `Position on the last check: ${Math.abs(iss.latitude).toFixed(2)} degrees ${latitudeWord}, ` +
    `${Math.abs(iss.longitude).toFixed(2)} degrees ${longitudeWord}, ` +
    `${Math.round(iss.altitude)} kilometres up, moving at ${Math.round(iss.velocity)} kilometres an hour.`;

  let weather = '';
  if (solarEvents === 0) {
    weather = 'The Sun has been quiet for the last few days: no space weather notices at all.';
  } else if (typeof solarEvents === 'number' && solarEvents > 0) {
    weather = `Space weather has been busy: ${solarEvents} ${solarEvents === 1 ? 'notice' : 'notices'} in the last few days, and we read every one.`;
  }

  const closing = pick(CLOSERS, `${seed}|closing`);
  const rawTitle = pick(TITLES, `${seed}|title`)(place);
  // "the Pacific Ocean, In Passing" reads as a typo; a title starts a line.
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);

  return {
    title,
    entry: [opener, position, weather, closing].filter(Boolean).join(' '),
    region,
  };
}

// --- things worth knowing about the station -----------------------------
// Two kinds of number here, and they are kept apart on purpose:
//   * worked out from the reading on the page (height and speed), and
//   * NASA’s own published figures, which never change with the reading.
// Every row says which it is, and the pane names its source.

export const NASA_FACTS_URL = 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/';

const EARTH_RADIUS_KM = 6371;

/** One lap of the orbit, from the height and speed that were just read. */
export function orbitFacts(iss) {
  const altitude = Number.isFinite(iss.altitude) ? iss.altitude : 418;
  const speed = Number.isFinite(iss.velocity) ? iss.velocity : 27600; // km per hour
  const radius = EARTH_RADIUS_KM + altitude;
  const circumference = 2 * Math.PI * radius;
  const period = (circumference / speed) * 60; // minutes
  return {
    circumference,
    period,
    orbitsPerDay: 1440 / period,
    daylightMinutes: period / 2,
  };
}

/**
 * The headline's second line: what the station has been doing while you were
 * getting on with your day.
 *
 * It said "It has been moving all night" at every hour, which is a page that
 * has not looked out of the window. Four windows of the clock, so the sentence
 * is true whenever it is read, and the past tense for a moment in a link, which
 * is a thing that already happened.
 */
export function movementWords(when = new Date(), { past = false } = {}) {
  const hour = when.getHours();
  const part =
    hour >= 5 && hour < 12
      ? 'all morning'
      : hour >= 12 && hour < 17
        ? 'all afternoon'
        : hour >= 17 && hour < 21
          ? 'all evening'
          : 'all night';
  return `It ${past ? 'had' : 'has'} been moving ${part}.`;
}

/**
 * The facts pane. `source: 'reading'` rows come from the numbers on the page;
 * the rest are NASA’s published figures.
 */
export function stationFacts(iss) {
  const lap = orbitFacts(iss);

  return [
    {
      text: `One lap of this orbit is ${Math.round(lap.circumference).toLocaleString('en-US')} km and takes ${lap.period.toFixed(
        0
      )} minutes, which is ${lap.orbitsPerDay.toFixed(1)} laps in 24 hours. NASA rounds that to 16.`,
      source: 'reading',
    },
    {
      text: 'Sixteen sunrises and sixteen sunsets every day: the station goes from daylight to darkness and back every lap.',
      source: 'nasa',
    },
    {
      // "five miles a second, about 27,557 km/h on this reading" put an "about"
      // between NASA's rounded figure and the exact number from the card, as if
      // they were the same number. They are 600 km/h apart: five miles a second
      // is 28,163, and NASA rounds it to 28,000. Two numbers, each with the
      // name of whoever says it, so neither has to stand for the other.
      text: `It travels at about five miles a second, which NASA rounds to 28,000 km/h. The number on the card above is this reading's own speed, a little lower.`,
      source: 'nasa',
    },
    {
      // Worked out from this lap rather than quoted: fifteen and a half laps of
      // 42,621 km is about 660,000 km, and the Moon and back is about 769,000.
      // It used to say "the distance to the Moon and back" and carry NASA’s
      // name, which is both a rounding and somebody else’s number.
      text: `In a day it covers about ${(Math.round((lap.circumference * lap.orbitsPerDay) / 10000) * 10000).toLocaleString(
        'en-US'
      )} km: most of the way to the Moon and back.`,
      source: 'reading',
    },
    {
      text: 'It is 356 feet (109 metres) end to end, four feet short of an American football field with both end zones, and it weighs 925,335 pounds (419,725 kg).',
      source: 'nasa',
    },
    {
      text: 'People have lived aboard without a break since 2 November 2000, and its path passes over 90 percent of the world’s population.',
      source: 'nasa',
    },
  ];
}
