// The postcard: one observed moment, drawn as a picture you can keep or send.
//
// Nothing is uploaded. The picture is drawn on a canvas in the browser and
// downloaded as a PNG, so a postcard costs nobody an account.

import { LAND } from './world.js';
import { project } from './geo.js';
import { regionFor, regionPhrase, diaryFor, subsolarPoint } from './cosmos.js';

const WIDTH = 1200;
const HEIGHT = 630;

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

/** Deterministic stars, so the same moment always makes the same picture. */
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

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

/** Draw the coastlines and the station into a box, in the flat projection. */
function drawMap(context, { x, y, width, height }, latitude, longitude) {
  const scale = Math.min(width / 360, height / 180);
  const seaWidth = 360 * scale;
  const seaHeight = 180 * scale;
  const left = x + (width - seaWidth) / 2;
  const top = y + (height - seaHeight) / 2;

  context.save();
  roundedRect(context, x, y, width, height, 18);
  context.clip();

  context.fillStyle = '#070c1c';
  context.fillRect(x, y, width, height);

  context.strokeStyle = 'rgba(244, 239, 230, 0.08)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(left, top + seaHeight / 2);
  context.lineTo(left + seaWidth, top + seaHeight / 2);
  context.stroke();

  context.fillStyle = 'rgba(196, 188, 214, 0.3)';
  context.strokeStyle = 'rgba(244, 239, 230, 0.35)';
  context.lineWidth = 0.8;
  for (const ring of LAND) {
    context.beginPath();
    for (let index = 0; index < ring.length; index += 2) {
      const px = left + (ring[index] / 10 + 180) * scale;
      const py = top + (90 - ring[index + 1] / 10) * scale;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.stroke();
  }

  const { x: markerX, y: markerY } = project(latitude, longitude);
  const px = left + markerX * scale;
  const py = top + markerY * scale;
  context.beginPath();
  context.arc(px, py, 16, 0, Math.PI * 2);
  context.fillStyle = 'rgba(255, 207, 138, 0.22)';
  context.fill();
  context.beginPath();
  context.arc(px, py, 6, 0, Math.PI * 2);
  context.fillStyle = '#ffcf8a';
  context.fill();
  context.restore();

  context.strokeStyle = 'rgba(244, 239, 230, 0.16)';
  context.lineWidth = 1.5;
  roundedRect(context, x, y, width, height, 18);
  context.stroke();
}

/**
 * Draw the whole postcard.
 * envelope is an array of 0..1 peaks for the piece, or null if it has none.
 */
/**
 * A photograph drawn to fill a box without stretching it: the parts that do
 * not fit are cropped evenly, the way a person would crop a postcard.
 */
function drawCover(context, image, { x, y, width, height }) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function drawPostcard(canvas, { iss, solarEvents, envelope, entry, photo = null }) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const region = regionFor(iss.latitude, iss.longitude);
  const diary = entry || diaryFor(iss, { solarEvents });

  // the sky
  const sky = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  sky.addColorStop(0, '#0b0d1a');
  sky.addColorStop(0.55, '#14162b');
  sky.addColorStop(1, '#241a33');
  context.fillStyle = sky;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = context.createRadialGradient(200, -80, 20, 200, -80, 700);
  glow.addColorStop(0, 'rgba(58, 74, 130, 0.55)');
  glow.addColorStop(1, 'rgba(58, 74, 130, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const random = seeded(Math.round(iss.latitude * 1000) ^ Math.round(iss.longitude * 1000));

  // Three depths of stars, the same idea as the page: many small and faint, a
  // few larger and brighter, so the sky has something in front of something.
  const bands = [
    { count: 150, size: [0.35, 0.75], alpha: [0.1, 0.3] },
    { count: 55, size: [0.7, 1.25], alpha: [0.2, 0.5] },
    { count: 16, size: [1.3, 2.1], alpha: [0.45, 0.85] },
  ];
  for (const band of bands) {
    for (let index = 0; index < band.count; index += 1) {
      const radius = band.size[0] + random() * (band.size[1] - band.size[0]);
      const alpha = band.alpha[0] + random() * (band.alpha[1] - band.alpha[0]);
      context.beginPath();
      context.arc(random() * WIDTH, random() * HEIGHT, radius, 0, Math.PI * 2);
      context.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      context.fill();
    }
  }

  // The Sun, where it actually is over the ground below the station at this
  // moment: the same point the map draws its pale star on.
  if (iss.timestamp) {
    const overhead = subsolarPoint(iss.timestamp);
    const sunX = ((overhead.longitude + 180) / 360) * WIDTH;
    const sunY = ((90 - overhead.latitude) / 180) * HEIGHT;
    const sun = context.createRadialGradient(sunX, sunY, 10, sunX, sunY, 420);
    sun.addColorStop(0, 'rgba(255, 176, 102, 0.22)');
    sun.addColorStop(0.45, 'rgba(255, 140, 80, 0.09)');
    sun.addColorStop(1, 'rgba(255, 140, 80, 0)');
    context.fillStyle = sun;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // A vignette, so the card has an edge and the words sit in the calm part.
  const vignette = context.createRadialGradient(WIDTH * 0.42, HEIGHT * 0.42, 120, WIDTH * 0.42, HEIGHT * 0.42, 820);
  vignette.addColorStop(0, 'rgba(4, 6, 14, 0)');
  vignette.addColorStop(1, 'rgba(4, 6, 14, 0.55)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  // A hairline frame, so it reads as a card rather than a screenshot.
  context.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  context.lineWidth = 2;
  context.strokeRect(16, 16, WIDTH - 32, HEIGHT - 32);

  const pad = 64;

  // the wordmark
  context.fillStyle = 'rgba(169, 163, 184, 0.95)';
  context.font = `500 18px ${FONT}`;
  context.fillText('✦  voices of cosmos', pad, pad + 6);

  // the place, in the same words the page uses
  context.fillStyle = '#ffcf8a';
  context.font = `600 58px ${FONT}`;
  const place = wrap(context, `Over ${regionPhrase(region)}`, 620);
  place.forEach((line, index) => context.fillText(line, pad, 190 + index * 66));

  const afterPlace = 190 + (place.length - 1) * 66;

  context.fillStyle = 'rgba(169, 163, 184, 0.95)';
  context.font = `400 20px ${FONT}`;
  const when = iss.timestamp ? new Date(iss.timestamp * 1000) : new Date();
  // The card is passed around as a picture, so its time says which clock it is
  // on: a bare "5:30 PM" on a picture someone sent you is a time in a place you
  // cannot know.
  const stamp = `${Math.abs(iss.latitude).toFixed(2)}° ${iss.latitude >= 0 ? 'N' : 'S'}, ${Math.abs(
    iss.longitude
  ).toFixed(2)}° ${iss.longitude >= 0 ? 'E' : 'W'}  ·  read at ${when.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  // Day then month, the way the page writes every date: this said "December
  // 22, 2026" from the reader's locale, on a card made by a page that says
  // "22 December 2026" everywhere else.
  })} on ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  context.fillText(stamp, pad, afterPlace + 46);

  // the numbers behind the picture, on one line
  const facts = [
    `${Math.round(iss.altitude ?? 0)} km up`,
    `${Math.round(iss.velocity ?? 0).toLocaleString('en-US')} km/h`,
    iss.visibility === 'daylight' ? 'in daylight' : 'in the dark',
    solarEvents === null || solarEvents === undefined
      ? 'no space weather yet'
      : solarEvents === 0
        ? 'a quiet Sun'
        : // The card on the page names the source for this one, because it is
          // the only number here that is NOAA's rather than NASA's or the
          // reading's, and the picture travels without the page around it.
          `${solarEvents} space weather ${solarEvents === 1 ? 'notice' : 'notices'} from NOAA`,
  ].join('   ·   ');
  context.fillStyle = 'rgba(244, 239, 230, 0.72)';
  // Never off the card and never under the map: the line is measured and, if
  // it does not fit the column, set smaller until it does. "42 space weather
  // notices from NOAA" ran past the edge into the map box at 18px.
  const factsWidth = 720 - pad - 32;
  let factsSize = 18;
  context.font = `400 ${factsSize}px ${FONT}`;
  while (context.measureText(facts).width > factsWidth && factsSize > 12) {
    factsSize -= 1;
    context.font = `400 ${factsSize}px ${FONT}`;
  }
  context.fillText(facts, pad, afterPlace + 88);

  // one line from the diary, the part written for this place
  context.fillStyle = '#f4efe6';
  context.font = `400 26px ${SERIF}`;
  const line = diary.entry.split(/(?<=\.)\s/)[0];
  wrap(context, line, 620)
    .slice(0, 3)
    .forEach((text, index) => context.fillText(text, pad, afterPlace + 144 + index * 36));

  // The photograph, when there is one: what a person up there actually saw.
  // It takes the big panel, and the map moves down beside the piece, because a
  // postcard that only carried a drawing was the thing worth fixing.
  if (photo?.image) {
    context.save();
    roundedRect(context, 720, 104, 416, 234, 16);
    context.clip();
    drawCover(context, photo.image, { x: 720, y: 104, width: 416, height: 234 });
    context.restore();
    context.strokeStyle = 'rgba(244, 239, 230, 0.14)';
    context.lineWidth = 1;
    roundedRect(context, 720, 104, 416, 234, 16);
    context.stroke();

    context.fillStyle = 'rgba(169, 163, 184, 0.9)';
    context.font = `400 14px ${FONT}`;
    const credit = photo.credit && photo.credit !== 'NASA' ? photo.credit : 'NASA';
    context.fillText(`taken from the station on ${photo.dateWords} · ${credit}`, 720, 358);

    drawMap(context, { x: 720, y: 388, width: 200, height: 100 }, iss.latitude, iss.longitude);
  } else {
    drawMap(context, { x: 720, y: 120, width: 416, height: 208 }, iss.latitude, iss.longitude);
  }

  // the piece, as its own shape
  if (envelope && envelope.length) {
    const waveX = photo?.image ? 940 : 720;
    const waveY = photo?.image ? 400 : 372;
    const waveWidth = photo?.image ? 196 : 416;
    const waveHeight = photo?.image ? 60 : 76;
    const step = waveWidth / envelope.length;
    context.strokeStyle = 'rgba(255, 207, 138, 0.75)';
    context.lineWidth = 2;
    context.beginPath();
    envelope.forEach((peak, index) => {
      const x = waveX + index * step;
      const y = waveY + waveHeight / 2 - (peak * waveHeight) / 2;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();

    context.fillStyle = 'rgba(169, 163, 184, 0.9)';
    context.font = `400 15px ${FONT}`;
    const label = 'the piece this moment made';
    const labelWidth = context.measureText(label).width;
    context.fillText(label, photo?.image ? waveX + waveWidth - labelWidth : waveX, waveY + waveHeight + 26);
  }

  // the foot
  context.strokeStyle = 'rgba(244, 239, 230, 0.12)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(pad, HEIGHT - 92);
  context.lineTo(WIDTH - pad, HEIGHT - 92);
  context.stroke();

  context.fillStyle = 'rgba(169, 163, 184, 0.85)';
  context.font = `400 16px ${FONT}`;
  context.fillText('one reading of the station, made into music and a diary entry', pad, HEIGHT - 56);
  context.textAlign = 'right';
  context.fillStyle = 'rgba(244, 239, 230, 0.8)';
  context.fillText('aravvv.github.io/voicesOfCosmos', WIDTH - pad, HEIGHT - 56);
  context.textAlign = 'left';
}

/** The postcard as a PNG blob, ready to download. */
export function postcardBlob(options) {
  const canvas = document.createElement('canvas');
  drawPostcard(canvas, options);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
