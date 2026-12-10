// The map: one small picture of Earth with the station drawn on it.
//
// The coastlines are real (Natural Earth), the projection is the plain one
// every flat map uses: longitude across, latitude up and down. The shaded half
// is the part of the planet in the dark right now, worked out from the Sun's
// position at the moment of the reading.

import { LAND_PATHS, project, nightColumns } from './geo.js';
import { subsolarPoint } from './cosmos.js';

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

  const { x, y } = project(sun.latitude, sun.longitude);
  group.append(svgEl('circle', { class: 'map-sun-halo', cx: x, cy: y, r: 6 }));
  group.append(svgEl('circle', { class: 'map-sun', cx: x, cy: y, r: 2 }));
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
  marker.append(svgEl('circle', { class: 'map-halo', r: 9 }));
  marker.append(svgEl('circle', { class: 'map-dot', r: 2.6 }));
  svg.append(marker);

  return svg;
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

/** Older name, kept so the page keeps working while the map grows. */
export const moveMarker = updateMap;
