// The sky behind the page.
//
// Depth, not decoration: three fields of stars at different distances, the far
// ones small and faint and slow, the near ones larger, brighter and quicker, so
// the sky reads as space with something in front of something rather than as a
// pattern. Nothing twinkles and nothing loops on a beat you can catch; the
// drift is slow enough that you only notice it if you watch.
//
// Two things are tied to the real station rather than to a timer: the drift
// speeds up and slows down with the station's own speed, and the warm glow sits
// where the Sun is actually overhead on the ground below, worked out from the
// same reading the card shows.
//
// Everything is one painted layer each, moved with a transform, so the cost is
// three composited layers and no repainting while it moves.

import { subsolarPoint } from './cosmos.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** A small deterministic generator, so the same sky is drawn every time. */
function seeded(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Distance bands. `depth` scales both the parallax and the speed: a near star
// travels further and faster than a far one over the same time.
const BANDS = [
  { name: 'far', seed: 17, count: 120, size: [0.5, 0.85], alpha: [0.16, 0.36], depth: 0.28 },
  { name: 'mid', seed: 41, count: 48, size: [0.85, 1.5], alpha: [0.3, 0.58], depth: 0.55 },
  { name: 'near', seed: 73, count: 13, size: [1.5, 2.5], alpha: [0.55, 0.95], depth: 1 },
];

function fieldFor(band) {
  const rand = seeded(band.seed);
  const dots = [];
  for (let index = 0; index < band.count; index += 1) {
    const x = (rand() * 100).toFixed(2);
    const y = (rand() * 100).toFixed(2);
    const size = (band.size[0] + rand() * (band.size[1] - band.size[0])).toFixed(2);
    const alpha = (band.alpha[0] + rand() * (band.alpha[1] - band.alpha[0])).toFixed(2);
    dots.push(
      `radial-gradient(${size}px ${size}px at ${x}% ${y}%, rgba(255, 255, 255, ${alpha}) 50%, transparent 51%)`
    );
  }
  return dots.join(', ');
}

export function mountSky() {
  if (document.querySelector('.sky')) return null;

  const sky = document.createElement('div');
  sky.className = 'sky';
  sky.setAttribute('aria-hidden', 'true');

  const sun = document.createElement('div');
  sun.className = 'sky-sun';
  sky.append(sun);

  for (const band of BANDS) {
    const layer = document.createElement('div');
    layer.className = `sky-layer sky-${band.name}`;
    layer.style.setProperty('--depth', String(band.depth));
    layer.style.backgroundImage = fieldFor(band);
    sky.append(layer);
  }

  document.body.prepend(sky);

  // A reading carries the station's speed and the moment it was read; the sky
  // takes both, and nothing else. No reading, no drift: a still sky is honest.
  const paint = (reading) => {
    if (!reading) return;
    const speed = Number(reading.velocity);
    if (Number.isFinite(speed) && speed > 0) {
      // 27,600 km/h is the station's usual speed; faster station, quicker drift.
      const seconds = clamp(1500 * (27600 / speed), 700, 2400);
      sky.style.setProperty('--drift', `${seconds.toFixed(0)}s`);
      sky.classList.add('sky-moving');
    }
    if (reading.timestamp) {
      const overhead = subsolarPoint(reading.timestamp);
      const x = ((overhead.longitude + 180) / 360) * 100;
      const y = ((90 - overhead.latitude) / 180) * 100;
      sun.style.left = `${x.toFixed(2)}%`;
      sun.style.top = `${y.toFixed(2)}%`;
      sun.classList.add('sky-sun-placed');
    }
  };

  window.addEventListener('voices:reading', (event) => paint(event.detail));
  paint(window.__voicesReading || null);

  return { paint };
}
