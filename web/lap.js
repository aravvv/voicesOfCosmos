// One lap of the station, as a line the page can hang everything on.
//
// The lap runs from one crossing of the equator going north to the next, which
// is how an orbit is counted, and it is drawn from the element set rather than
// from anything invented. Along it: the stretches where the station is in
// sunlight and the stretches where the Earth is between it and the Sun.

import { orbitSamples, periodMinutes } from './passes.js';

/**
 * The lap that contains `at`: when it started, how long it lasts, the light
 * along it, and how far into it the station is right now.
 */
export function lapAt(tle, at = new Date(), { stepSeconds = 30 } = {}) {
  const period = periodMinutes(tle);
  const lookBack = Math.ceil(period + 5);

  // Find the last time the station crossed the equator heading north.
  const past = orbitSamples(tle, new Date(at.getTime() - lookBack * 60000), {
    minutes: lookBack,
    stepSeconds,
  });

  let start = null;
  for (let index = 1; index < past.length; index += 1) {
    const before = past[index - 1];
    const now = past[index];
    if (before.latitude < 0 && now.latitude >= 0 && now.date <= at) start = now.date;
  }
  if (!start) {
    // No crossing in the window (should not happen): fall back to one period ago.
    start = new Date(at.getTime() - period * 60000);
  }

  const samples = orbitSamples(tle, start, { minutes: Math.ceil(period), stepSeconds });
  const raw = [];
  for (const sample of samples) {
    const last = raw[raw.length - 1];
    if (last && last.lit === sample.sunlit) {
      last.to = sample.seconds;
    } else {
      raw.push({ from: sample.seconds, to: sample.seconds, lit: sample.sunlit });
    }
  }
  const bands = closeBands(smoothBands(raw, stepSeconds * 3));

  const totalSeconds = period * 60;
  const phase = Math.min(1, Math.max(0, (at.getTime() - start.getTime()) / (totalSeconds * 1000)));

  return {
    start,
    end: new Date(start.getTime() + totalSeconds * 1000),
    periodMinutes: period,
    totalSeconds,
    bands,
    phase,
  };
}

/**
 * A single sample either side of the terminator can flip the light and flip it
 * back, which would draw a sliver nobody can see. Runs shorter than `minSeconds`
 * are folded into their neighbour.
 */
function smoothBands(bands, minSeconds) {
  const out = [];
  for (const band of bands) {
    const last = out[out.length - 1];
    if (last && (band.to - band.from) < minSeconds) {
      last.to = band.to;
    } else if (last && last.lit === band.lit) {
      last.to = band.to;
    } else {
      out.push({ ...band });
    }
  }
  return out;
}

/** Bands that touch: no gaps, so a strip drawn from them has no holes. */
function closeBands(bands) {
  return bands.map((band, index) => ({
    ...band,
    from: index === 0 ? band.from : bands[index - 1].to,
  }));
}

/** The next moment the station crosses into or out of the Earth's shadow. */
export function nextLightChange(lap, at = new Date()) {
  const elapsed = (at.getTime() - lap.start.getTime()) / 1000;
  for (let index = 1; index < lap.bands.length; index += 1) {
    const band = lap.bands[index];
    if (band.from > elapsed) {
      return { at: new Date(lap.start.getTime() + band.from * 1000), lit: band.lit, seconds: band.from - elapsed };
    }
  }
  return null;
}
