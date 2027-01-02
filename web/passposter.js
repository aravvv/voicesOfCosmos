// A pass as a picture: the next time the station is visible from a named city,
// drawn as a postcard someone can keep or send.
//
// It is a prediction and the picture says so. The city is on the image, because
// a pass is only visible from somewhere: a postcard that does not say where
// would be claiming a sighting nobody can stand under.

import { project } from './geo.js';
import { LAND } from './world.js';
import { compass, timeAbove, shownWindow } from './passes.js';

const WIDTH = 1200;
const HEIGHT = 630;
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap(context, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function clockWords(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function windowWords(start, end) {
  const from = clockWords(start);
  const to = clockWords(end);
  const suffix = (text) => text.slice(-2);
  if (suffix(from) === suffix(to) && /[AP]M$/.test(from)) {
    return `${from.slice(0, -3)} to ${to}`;
  }
  return `${from} to ${to}`;
}

function ageWords(hours) {
  if (hours === null || hours === undefined) return 'written down recently';
  if (hours < 1) return 'written down less than an hour ago';
  if (hours < 48) return `written down ${Math.round(hours)} hours ago`;
  return `written down ${Math.round(hours / 24)} days ago`;
}

/** The small map: the city, and the part of the world it is in. */
function drawCityMap(context, box, city) {
  const { x, y, width, height } = box;
  // Close enough in that a reader can see which coast they are standing on,
  // wide enough that the shape is recognisable.
  const lonSpan = Math.min(360, Math.max(24, width / 9));
  const latSpan = lonSpan / 2;
  const lonFrom = Math.max(-180, Math.min(180 - lonSpan, city.longitude - lonSpan / 2));
  const latFrom = Math.max(-90, Math.min(90 - latSpan, city.latitude - latSpan / 2));
  const scale = Math.min(width / lonSpan, height / latSpan);
  const seaWidth = lonSpan * scale;
  const seaHeight = latSpan * scale;
  const left = x + (width - seaWidth) / 2;
  const top = y + (height - seaHeight) / 2;

  context.save();
  context.beginPath();
  context.rect(left, top, seaWidth, seaHeight);
  context.clip();
  // Sea reads as water, land reads as land: the city dot has to sit on something.
  context.fillStyle = '#101a33';
  context.fillRect(left, top, seaWidth, seaHeight);

  context.fillStyle = 'rgba(208, 214, 230, 0.5)';
  context.strokeStyle = 'rgba(244, 239, 230, 0.45)';
  context.lineWidth = 1;
  for (const ring of LAND) {
    context.beginPath();
    for (let index = 0; index < ring.length; index += 2) {
      const point = project(ring[index + 1] / 10, ring[index] / 10);
      const px = left + (point.x - (lonFrom + 180)) * scale;
      const py = top + (point.y - (90 - (latFrom + latSpan))) * scale;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.stroke();
  }

  const at = project(city.latitude, city.longitude);
  const cx = left + (at.x - (lonFrom + 180)) * scale;
  const cy = top + (at.y - (90 - (latFrom + latSpan))) * scale;
  context.beginPath();
  context.arc(cx, cy, 7, 0, Math.PI * 2);
  context.fillStyle = 'rgba(255, 207, 138, 0.25)';
  context.fill();
  context.beginPath();
  context.arc(cx, cy, 3.4, 0, Math.PI * 2);
  context.fillStyle = '#ffcf8a';
  context.fill();
  context.restore();

  context.strokeStyle = 'rgba(126, 148, 196, 0.28)';
  context.lineWidth = 1;
  context.strokeRect(left, top, seaWidth, seaHeight);
}

/**
 * Draw one pass as a postcard.
 * city: {name, latitude, longitude}; pass: {start, end, maxElevation, seconds};
 * elementAgeHours: how old the orbit data behind the prediction is.
 */
export function drawPassPoster(canvas, { city, pass, elementAgeHours = null, elementDate = null }) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');

  const sky = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  sky.addColorStop(0, '#0b0d1a');
  sky.addColorStop(0.55, '#14162b');
  sky.addColorStop(1, '#241a33');
  context.fillStyle = sky;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = context.createRadialGradient(900, 80, 20, 900, 80, 640);
  glow.addColorStop(0, 'rgba(255, 207, 138, 0.16)');
  glow.addColorStop(1, 'rgba(255, 207, 138, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const random = seeded(Math.round(city.latitude * 100) ^ Math.round(city.longitude * 100));
  for (let index = 0; index < 70; index += 1) {
    context.beginPath();
    context.arc(random() * WIDTH, random() * HEIGHT * 0.8, 0.4 + random() * 1.1, 0, Math.PI * 2);
    context.fillStyle = `rgba(255, 255, 255, ${0.1 + random() * 0.35})`;
    context.fill();
  }

  const pad = 64;

  context.fillStyle = 'rgba(169, 163, 184, 0.95)';
  context.font = `500 18px ${FONT}`;
  context.fillText('✦  voices of cosmos', pad, pad + 6);

  context.fillStyle = 'rgba(226, 232, 245, 0.9)';
  context.font = `400 26px ${FONT}`;
  context.fillText('The next pass you can see', pad, 150);

  // The city, because a pass is only visible from somewhere.
  context.fillStyle = '#ffcf8a';
  context.font = `600 64px ${FONT}`;
  const place = wrap(context, `over ${city.name}`, 620);
  place.forEach((line, index) => context.fillText(line, pad, 232 + index * 70));

  const afterPlace = 232 + (place.length - 1) * 70;

  // The same rounded minute the block uses, so a picture taken out of the house
  // cannot say a different length from the line it was made from.
  const clock = shownWindow({
    start: pass.start instanceof Date ? pass.start : new Date(pass.start),
    end: pass.end instanceof Date ? pass.end : new Date(pass.end),
  });
  const start = clock.start;
  const end = clock.end;
  // Day then month, like every date the page writes: the reader's locale gave
  // "Wednesday, December 30" on a picture made by a page that says 30 December.
  // The year is in it because the picture is kept: a pass read a year later
  // needs to know which January it was.
  const day = start.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  context.fillStyle = 'rgba(244, 239, 230, 0.95)';
  context.font = `500 34px ${FONT}`;
  context.fillText(`${day}, ${windowWords(start, end)}`, pad, afterPlace + 62);

  const facing = compass(pass.peakAzimuth);
  const peak = pass.peak ? (pass.peak instanceof Date ? pass.peak : new Date(pass.peak)) : null;
  // How long you get, which is the other thing you want when you are outside
  // with the picture open on a phone.
  // The window's own length, which is a whole number of minutes by
  // construction, so the picture never carries a "6 min 40 s" beside a clock
  // that says six minutes.
  const lasted = clock.seconds > 0 ? `${Math.round(clock.seconds / 60)} min` : null;
  // One "highest", not two: the peak is a time and a direction, and saying
  // "highest at 10:07 PM · highest in the east" repeats the word without adding
  // anything.
  const highest =
    peak && Number.isFinite(peak.getTime())
      ? facing
        ? `highest at ${clockWords(peak)} in the ${facing}`
        : `highest at ${clockWords(peak)}`
      : facing
        ? `highest in the ${facing}`
        : null;
  // How much of it is worth standing outside for, which is the number you want
  // when the picture is the only thing you took with you.
  const above = timeAbove(pass);
  const good = above ? `above 30° for ${Math.floor(above / 60) ? `${Math.round(above / 60)} min` : `${above} s`}` : null;
  const facts = [
    `${Math.round(pass.maxElevation)}° above the horizon`,
    lasted ? `${lasted} long` : null,
    good,
    highest,
  ].filter(Boolean);
  context.fillStyle = 'rgba(169, 163, 184, 0.95)';
  // Measured against the column and set smaller until it fits, the way the
  // postcard's numbers line is: the duration made this line long enough to run
  // into the map at a fixed size.
  const factsText = facts.join('  ·  ');
  const factsWidth = 764 - pad - 24;
  let factsSize = 22;
  context.font = `400 ${factsSize}px ${FONT}`;
  while (context.measureText(factsText).width > factsWidth && factsSize > 13) {
    factsSize -= 1;
    context.font = `400 ${factsSize}px ${FONT}`;
  }
  context.fillText(factsText, pad, afterPlace + 104);

  // Which way to look first. On the page this line sits under the time; on a
  // picture taken outside it is the difference between facing the right way and
  // missing the pass.
  const rise = compass(pass.riseAzimuth);
  const sets = compass(pass.setAzimuth);
  if (rise && sets) {
    context.fillStyle = 'rgba(169, 163, 184, 0.9)';
    context.font = `400 20px ${FONT}`;
    context.fillText(`Comes up in the ${rise} and goes down in the ${sets}.`, pad, afterPlace + 140);
  }

  drawCityMap(context, { x: 764, y: 150, width: 372, height: 210 }, city);
  context.fillStyle = 'rgba(169, 163, 184, 0.8)';
  context.font = `400 15px ${FONT}`;
  context.textAlign = 'right';
  // The card's stamp says "30.34° S, 164.31° W", and a bare pair of numbers on
  // the picture would leave the reader to work out which side of the equator
  // and of the meridian the pass is on.
  const north = city.latitude >= 0 ? 'N' : 'S';
  const east = city.longitude >= 0 ? 'E' : 'W';
  context.fillText(
    `${Math.abs(city.latitude).toFixed(1)}° ${north}, ${Math.abs(city.longitude).toFixed(1)}° ${east}`,
    1136,
    384
  );
  context.textAlign = 'left';

  // The honest part, in the same words the page uses.
  context.strokeStyle = 'rgba(244, 239, 230, 0.12)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(pad, HEIGHT - 196);
  context.lineTo(WIDTH - pad, HEIGHT - 196);
  context.stroke();

  context.fillStyle = 'rgba(255, 207, 138, 0.92)';
  context.font = `500 19px ${FONT}`;
  // A picture is kept and read on another day, so it carries the day worth
  // working the pass out again on rather than leaving that advice on the page.
  const comeBackDay =
    pass?.start instanceof Date
      ? new Date(pass.start.getFullYear(), pass.start.getMonth(), pass.start.getDate() - 1)
      : null;
  // The year only when it is not the pass's own: a pass on 1 January is worked
  // out again on 31 December, and that is a different year.
  const comeBack = comeBackDay
    ? comeBackDay.toLocaleDateString(
        'en-GB',
        comeBackDay.getFullYear() === pass.start.getFullYear()
          ? { weekday: 'short', day: 'numeric', month: 'long' }
          : { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }
      )
    : null;
  const honesty = wrap(
    context,
    // The day the orbit was written down, not how long ago it was: the picture
    // is saved and read later, and "20 hours ago" is wrong by tomorrow.
    `A prediction, not a reading: the last published orbit, ${
      elementDate instanceof Date && Number.isFinite(elementDate.getTime())
        ? `written down on ${elementDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`
        : ageWords(elementAgeHours)
    }, pushed forward with SGP4.${comeBack ? ` A time this far out can move: work it out again on ${comeBack}.` : ''}`,
    640
  );
  // Anchored by its last line rather than its first: a third line of honesty
  // used to land 22 pixels above the line below it, close enough to read as one
  // paragraph. The block now ends where it always ended.
  const honestyTop = HEIGHT - 120 - (honesty.length - 1) * 26;
  honesty.forEach((line, index) => context.fillText(line, pad, honestyTop + index * 26));

  context.fillStyle = 'rgba(169, 163, 184, 0.8)';
  context.font = `400 17px ${FONT}`;
  context.fillText('Worked out for this one city. A pass seen from somewhere else is a different pass.', pad, HEIGHT - 76);

  context.textAlign = 'right';
  context.fillStyle = 'rgba(244, 239, 230, 0.8)';
  context.font = `400 17px ${FONT}`;
  context.fillText('aravvv.github.io/voicesOfCosmos', WIDTH - pad, HEIGHT - 40);
  context.textAlign = 'left';
}

/** The pass postcard as a PNG blob, ready to download. */
export function passPosterBlob(options) {
  const canvas = document.createElement('canvas');
  drawPassPoster(canvas, options);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
