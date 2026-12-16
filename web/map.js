// The map: one small picture of Earth with the station drawn on it.
//
// The coastlines are real (Natural Earth), the projection is the plain one
// every flat map uses: longitude across, latitude up and down. The shaded half
// is the part of the planet in the dark right now, worked out from the Sun's
// position at the moment of the reading.

import { LAND_PATHS, project, nightColumns } from './geo.js';
import { subsolarPoint } from './cosmos.js';
import { pulse } from './motion.js';

const SVG = 'http://www.w3.org/2000/svg';

function svgEl(tag, attributes = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function label(latitude, longitude) {
  return `Earth, with the station at ${Math.abs(latitude).toFixed(1)} degrees ${
    latitude >= 0 ? 'north' : 'south'
  }, ${Math.abs(longitude).toFixed(1)} degrees ${longitude >= 0 ? 'east' : 'west'}`;
}

/** Draw the shadow, and put the Sun where it is overhead. */
function drawSun(group, timestamp) {
  group.replaceChildren();
  const sun = subsolarPoint(timestamp);
  for (const column of nightColumns(sun)) {
    group.append(
      svgEl('rect', {
        class: 'map-night',
        x: column.x,
        y: column.y,
        width: column.width + 0.25,
        height: column.height,
      })
    );
  }

  // The sun is a star, never a dot: a second round marker on this map reads as
  // a second station. It carries its own words for a hover, and a tap shows them.
  const { x, y } = project(sun.latitude, sun.longitude);
  const star = svgEl('g', { class: 'map-sun-mark', transform: `translate(${x} ${y})` });
  star.append(
    svgEl('path', {
      class: 'map-sun',
      d: 'M 0 -5.2 L 1.35 -1.35 L 5.2 0 L 1.35 1.35 L 0 5.2 L -1.35 1.35 L -5.2 0 L -1.35 -1.35 Z',
    })
  );
  const title = document.createElementNS(SVG, 'title');
  // The map is drawn for one timestamp, so the tooltip does not claim a tense it
  // cannot know: a kept moment draws the star where the Sun was overhead then.
  title.textContent = 'The sun, overhead here at the time of this map';
  star.append(title);
  const words = svgEl('text', { class: 'map-sun-words', x: 0, y: -7.4, 'text-anchor': 'middle' });
  words.textContent = 'the sun, overhead here';
  star.append(words);
  star.addEventListener('click', () => star.classList.toggle('open'));
  group.append(star);
}

/**
 * A map of Earth with a marker at latitude/longitude, shaded for night.
 * Returns an <svg> element ready to drop into the card.
 */
export function mapFor(latitude, longitude, timestamp = Date.now() / 1000) {
  const { x, y } = project(latitude, longitude);

  const svg = svgEl('svg', {
    class: 'map',
    viewBox: '0 0 360 180',
    preserveAspectRatio: 'xMidYMid meet',
    role: 'img',
    'aria-label': label(latitude, longitude),
  });

  svg.append(svgEl('rect', { class: 'map-sea', x: 0, y: 0, width: 360, height: 180 }));

  // the equator and the prime meridian, so the picture has a frame of reference
  svg.append(svgEl('line', { class: 'map-grid', x1: 0, y1: 90, x2: 360, y2: 90 }));
  svg.append(svgEl('line', { class: 'map-grid', x1: 180, y1: 0, x2: 180, y2: 180 }));

  for (const path of LAND_PATHS) svg.append(svgEl('path', { class: 'map-land', d: path }));

  const sunLayer = svgEl('g', { class: 'map-sun-layer' });
  svg.append(sunLayer);
  drawSun(sunLayer, timestamp);

  const marker = svgEl('g', { class: 'map-marker', transform: `translate(${x} ${y})` });
  // A ring that fires once when a new reading lands, so a fresh observation is
  // visible as an event rather than a silent swap of numbers.
  marker.append(svgEl('circle', { class: 'map-ping', r: 3 }));
  marker.append(svgEl('circle', { class: 'map-halo', r: 9 }));
  marker.append(svgEl('circle', { class: 'map-dot', r: 2.6 }));
  svg.append(marker);
  svg.append(frameTicks());

  return svg;
}

/** Corner marks, so the map reads as an instrument rather than an illustration. */
function frameTicks() {
  const group = svgEl('g', { class: 'map-frame' });
  const size = 9;
  const inset = 2.5;
  const corners = [
    [inset, inset, 1, 1],
    [360 - inset, inset, -1, 1],
    [inset, 180 - inset, 1, -1],
    [360 - inset, 180 - inset, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    group.append(
      svgEl('path', {
        class: 'map-tick',
        d: `M ${x + dx * size} ${y} L ${x} ${y} L ${x} ${y + dy * size}`,
      })
    );
  }
  return group;
}

/** Fire the one-shot ring: a new reading just landed on this map. */
export function markReading(svg) {
  const ping = svg?.querySelector('.map-ping');
  if (ping) pulse(ping, 'fresh');
}

/** Move the marker, and the shadow, for a new reading of the same card. */
export function updateMap(svg, latitude, longitude, timestamp = Date.now() / 1000) {
  const { x, y } = project(latitude, longitude);
  const marker = svg.querySelector('.map-marker');
  if (marker) marker.setAttribute('transform', `translate(${x} ${y})`);
  const sunLayer = svg.querySelector('.map-sun-layer');
  if (sunLayer) drawSun(sunLayer, timestamp);
  svg.setAttribute('aria-label', label(latitude, longitude));
}

/** Move only the marker: cheap enough to run every frame while watching. */
export function moveMarker(svg, latitude, longitude) {
  const { x, y } = project(latitude, longitude);
  const marker = svg.querySelector('.map-marker');
  if (marker) marker.setAttribute('transform', `translate(${x} ${y})`);
  svg.setAttribute('aria-label', label(latitude, longitude));
}

/** Close in on a place, so a minute of orbit is a journey and not a nudge. */
export function zoomMap(svg, latitude, longitude, span = 90) {
  const { x, y } = project(latitude, longitude);
  const width = Math.min(360, Math.max(30, span));
  const height = width / 2;
  const left = Math.min(Math.max(x - width / 2, 0), 360 - width);
  const top = Math.min(Math.max(y - height / 2, 0), 180 - height);
  svg.setAttribute('viewBox', `${left} ${top} ${width} ${height}`);
  svg.classList.add('zoomed');
}

/** Back out to the whole world. */
export function resetZoom(svg) {
  svg.setAttribute('viewBox', '0 0 360 180');
  svg.classList.remove('zoomed');
}

const TRAIL_LIMIT = 60;

/** Leave a dot behind, so the map keeps a short record of where it has been. */
export function addTrailPoint(svg, latitude, longitude) {
  let trail = svg.querySelector('.map-trail');
  if (!trail) {
    trail = svgEl('g', { class: 'map-trail' });
    svg.insertBefore(trail, svg.querySelector('.map-marker'));
  }
  const { x, y } = project(latitude, longitude);
  trail.append(svgEl('circle', { class: 'map-trail-dot', cx: x, cy: y, r: 0.9 }));
  while (trail.childElementCount > TRAIL_LIMIT) trail.firstElementChild.remove();
}

/** Forget the trail. */
export function clearTrail(svg) {
  const trail = svg.querySelector('.map-trail');
  if (trail) trail.replaceChildren();
}
