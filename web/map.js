// The map: one small picture of Earth with the station drawn on it.
//
// The coastlines are real (Natural Earth), the projection is the plain one
// every flat map uses: longitude across, latitude up and down. Nothing here
// is drawn to scale of height; this is a "where", not a "how far".

import { LAND_PATHS, project } from './geo.js';

const SVG = 'http://www.w3.org/2000/svg';

function svgEl(tag, attributes = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

/**
 * A map of Earth with a marker at latitude/longitude.
 * Returns an <svg> element ready to drop into the card.
 */
function label(latitude, longitude) {
  return `Earth, with the station at ${Math.abs(latitude).toFixed(1)} degrees ${
    latitude >= 0 ? 'north' : 'south'
  }, ${Math.abs(longitude).toFixed(1)} degrees ${longitude >= 0 ? 'east' : 'west'}`;
}

export function mapFor(latitude, longitude) {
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

  const marker = svgEl('g', { class: 'map-marker', transform: `translate(${x} ${y})` });
  marker.append(svgEl('circle', { class: 'map-halo', r: 9 }));
  marker.append(svgEl('circle', { class: 'map-dot', r: 2.6 }));
  svg.append(marker);

  return svg;
}

/** Move the marker on an existing map, for a new reading of the same card. */
export function moveMarker(svg, latitude, longitude) {
  const { x, y } = project(latitude, longitude);
  const marker = svg.querySelector('.map-marker');
  if (marker) marker.setAttribute('transform', `translate(${x} ${y})`);
  svg.setAttribute('aria-label', label(latitude, longitude));
}
