// The picture that runs with the whole-orbit piece.
//
// The track is the lap the music is playing: every minute of it, from the same
// reading the sound came from. The dot is the station on that track, moved by
// the audio clock rather than the wall clock, so pausing the sound stops the
// dot. Every change you can hear has a mark on the track before the dot gets
// there, and a few words when it arrives.

import { LAND_PATHS, project } from './geo.js';

const SVG = 'http://www.w3.org/2000/svg';

function svgEl(tag, attributes = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Longitude the short way round, so a lap does not jump at the dateline. */
function shortWay(from, to) {
  let change = to - from;
  if (change > 180) change -= 360;
  if (change < -180) change += 360;
  return from + change;
}

/** Split a run of points wherever it wraps across the edge of the map. */
function runsOf(points) {
  const runs = [];
  let run = [];
  for (const point of points) {
    if (run.length && Math.abs(point.longitude - run[run.length - 1].longitude) > 180) {
      runs.push(run);
      run = [];
    }
    run.push(point);
  }
  if (run.length) runs.push(run);
  return runs;
}

function pathFor(points) {
  return points
    .map((point, index) => {
      const { x, y } = project(point.latitude, point.longitude);
      return `${index ? 'L' : 'M'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(' ');
}

/** One path made of every run, so a lap that crosses the edge stays one lap. */
function pathOfAll(points) {
  return runsOf(points)
    .filter((run) => run.length > 1)
    .map(pathFor)
    .join(' ');
}

/**
 * Build the view for one lap.
 *
 * samples:   one point a minute along the lap (latitude, longitude, region, sun)
 * chapters:  the eight slices the music is made of, each with from/to minutes
 * secondsPerChapter: how long each slice lasts in the piece
 */
export function orbitView({ samples, chapters, secondsPerChapter }) {
  const element = document.createElement('div');
  element.className = 'orbit-view';

  const total = chapters.length * secondsPerChapter;
  const first = chapters[0];
  const last = chapters[chapters.length - 1];
  const lapPoints = samples.filter((sample) => sample.minute >= first.from && sample.minute <= last.to);

  const svg = svgEl('svg', {
    class: 'orbit-map',
    viewBox: '0 0 360 180',
    preserveAspectRatio: 'xMidYMid meet',
    role: 'img',
    'aria-label': 'The station on the lap the music is playing, with the changes marked on the track',
  });
  svg.append(svgEl('rect', { class: 'map-sea', x: 0, y: 0, width: 360, height: 180 }));
  svg.append(svgEl('line', { class: 'map-grid', x1: 0, y1: 90, x2: 360, y2: 90 }));
  svg.append(svgEl('line', { class: 'map-grid', x1: 180, y1: 0, x2: 180, y2: 180 }));
  for (const path of LAND_PATHS) svg.append(svgEl('path', { class: 'map-land', d: path }));

  // The track, warm where the station is in daylight and dim in the shadow.
  const trackLayer = svgEl('g', { class: 'orbit-track' });
  let run = [];
  let lit = lapPoints[0]?.sun > 0;
  const flush = () => {
    if (run.length > 1) {
      trackLayer.append(svgEl('path', { class: lit ? 'orbit-line lit' : 'orbit-line', d: pathOfAll(run) }));
    }
    run = [];
  };
  for (const sample of lapPoints) {
    const now = sample.sun > 0;
    if (now !== lit && run.length) {
      run.push(sample);
      flush();
      lit = now;
    }
    run.push(sample);
  }
  flush();
  svg.append(trackLayer);

  // Where the music changes, marked before the dot gets there.
  const marks = svgEl('g', { class: 'orbit-marks' });
  const markNodes = [];
  const boundaries = [];
  for (let index = 1; index < chapters.length; index += 1) {
    const before = chapters[index - 1];
    const after = chapters[index];
    const daylight = (after.daylight >= 0.5) !== (before.daylight >= 0.5);
    const region = after.region !== before.region;
    const seconds = index * secondsPerChapter;
    const { x, y } = project(after.latitude, after.longitude);
    // A diamond, never a dot: the only round thing on this track is the station.
    const mark = svgEl('g', {
      class: `orbit-mark${daylight ? ' light' : ''}${region ? ' region' : ''}`,
      transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})`,
    });
    mark.append(svgEl('circle', { class: 'orbit-mark-ring', cx: 0, cy: 0, r: 4.2 }));
    mark.append(svgEl('path', { class: 'orbit-mark-shape', d: 'M 0 -2.7 L 2.7 0 L 0 2.7 L -2.7 0 Z' }));
    marks.append(mark);
    markNodes.push(mark);
    boundaries.push({ seconds, x, y, daylight, region, chapter: after, before });
  }
  svg.append(marks);

  // The part already played, so progress along the lap is visible, not guessed.
  const travelled = svgEl('path', { class: 'orbit-travelled', d: '' });
  svg.append(travelled);

  const dot = svgEl('g', { class: 'orbit-dot' });
  dot.append(svgEl('circle', { class: 'orbit-dot-halo', r: 6.4 }));
  dot.append(svgEl('circle', { class: 'orbit-dot-ring', r: 4 }));
  dot.append(svgEl('circle', { class: 'orbit-dot-core', r: 2.6 }));
  svg.append(dot);

  // The reason, next to the dot, for a moment.
  const why = svgEl('g', { class: 'orbit-why hidden' });
  const whyText = svgEl('text', { class: 'orbit-why-text', x: 0, y: 0 });
  why.append(whyText);
  svg.append(why);

  const caption = document.createElement('p');
  caption.className = 'orbit-caption';

  // One line, doing the whole job: what to look at, and what it is not.
  const key = document.createElement('p');
  key.className = 'orbit-key';
  key.textContent =
    'The dot is the station, moved by the sound. A diamond is a change you will hear. The track is worked out from this one reading, not a forecast.';

  element.append(svg, caption, key);

  const minuteAt = (seconds) => {
    const index = clamp(Math.floor(seconds / secondsPerChapter), 0, chapters.length - 1);
    const part = clamp((seconds - index * secondsPerChapter) / secondsPerChapter, 0, 1);
    const chapter = chapters[index];
    return chapter.from + part * (chapter.to - chapter.from);
  };

  const pointAt = (minute) => {
    const low = Math.floor(minute);
    const high = Math.min(low + 1, last.to);
    const part = minute - low;
    const a = samples.find((sample) => sample.minute === low) ?? samples[0];
    const b = samples.find((sample) => sample.minute === high) ?? a;
    return {
      latitude: a.latitude + (b.latitude - a.latitude) * part,
      longitude: a.longitude + (shortWay(a.longitude, b.longitude) - a.longitude) * part,
    };
  };

  const lightWord = (chapter) => (chapter.daylight >= 0.5 ? 'in daylight' : "in the shadow");
  const stateLine = (chapter, index) =>
    `Over ${chapter.region}, ${lightWord(chapter)} · ${index + 1} of ${chapters.length}`;

  caption.textContent = stateLine(first, 0);

  let announced = -1;
  let fade = 0;
  let calm = 0;

  const showWhy = (boundary) => {
    const short = [];
    const full = [];
    if (boundary.region) {
      short.push('new key');
      full.push(`crossing into the ${boundary.chapter.region}: a new key`);
    }
    if (boundary.daylight) {
      const lit = boundary.chapter.daylight >= 0.5;
      short.push(lit ? 'daylight' : 'shadow');
      full.push(lit ? 'into daylight: the chord fills out' : "into the shadow: the chord thins");
    }
    if (!full.length) {
      const up = boundary.chapter.latitude > boundary.before.latitude;
      short.push(up ? 'north' : 'south');
      full.push(`${up ? 'further north' : 'further south'}: the notes move ${up ? 'up' : 'down'}`);
    }

    // A few words on the track, next to the dot.
    whyText.textContent = short.join(' · ');
    const width = whyText.textContent.length * 4.6;
    const anchorEnd = boundary.x > 180;
    let x = anchorEnd ? boundary.x - 6 : boundary.x + 6;
    if (anchorEnd && x - width < 4) x = 4 + width;
    if (!anchorEnd && x + width > 356) x = 356 - width;
    whyText.setAttribute('x', String(clamp(x, 4, 356)));
    whyText.setAttribute('text-anchor', anchorEnd ? 'end' : 'start');
    whyText.setAttribute('y', String(clamp(boundary.y - 6, 12, 172)));
    why.classList.remove('hidden');
    clearTimeout(fade);
    fade = setTimeout(() => why.classList.add('hidden'), 3600);

    // And the whole cause in a sentence, for a little longer.
    caption.textContent = full.join(' · ');
    caption.classList.add('fresh');
    clearTimeout(calm);
    calm = setTimeout(() => {
      caption.classList.remove('fresh');
      caption.textContent = stateLine(boundary.chapter, chapters.indexOf(boundary.chapter));
    }, 7000);
  };

  const paint = (seconds) => {
    const minute = minuteAt(seconds);
    const here = pointAt(minute);
    const { x, y } = project(here.latitude, here.longitude);
    dot.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);

    const walked = lapPoints.filter((sample) => sample.minute <= minute);
    walked.push({ ...here });
    travelled.setAttribute('d', walked.length > 1 ? pathOfAll(walked) : '');

    let due = null;
    let next = null;
    for (const boundary of boundaries) {
      if (seconds >= boundary.seconds - 0.15) {
        if (boundary.seconds > announced) due = boundary;
      } else if (!next) {
        next = boundary;
      }
    }
    if (due) {
      announced = due.seconds;
      showWhy(due);
    }
    // The next change glows before it arrives, so it is not a surprise.
    markNodes.forEach((mark, index) => mark.classList.toggle('next', boundaries[index] === next));

    return { minute, total };
  };

  return { element, paint, boundaries, total };
}
