// The real ground under the dot.
//
// NASA GIBS serves daily true-colour imagery of the whole planet, no key, CORS
// open. It is a picture of the actual ground the station is over: the same
// coastlines, plus the cloud that was there. It is not live, and it is never
// described as live. The newest daily image is usually a day or two old, the
// page says which day it is, and if no image loads the map stays the clean
// drawing it has always been.

const GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';

/** Layers to try, in order. All global, all daily, all keyless. */
const LAYERS = ['VIIRS_SNPP_CorrectedReflectance_TrueColor', 'MODIS_Terra_CorrectedReflectance_TrueColor'];

const dayString = (date) => date.toISOString().slice(0, 10);

/** The URL of one day's whole-world image, in the same projection as the map. */
export const GROUND_TOP = 84; // degrees north: the daily image has no data above this
export const GROUND_BOTTOM = -60; // degrees south: nor below this

export function groundUrl(layer, day, { width = 720, height = 288 } = {}) {
  const params = [
    'SERVICE=WMS',
    'REQUEST=GetMap',
    'VERSION=1.1.1',
    `LAYERS=${layer}`,
    'FORMAT=image/jpeg',
    'SRS=EPSG:4326',
    `BBOX=-180,${GROUND_BOTTOM},180,${GROUND_TOP}`,
    `WIDTH=${width}`,
    `HEIGHT=${height}`,
    `TIME=${day}`,
  ];
  return `${GIBS}?${params.join('&')}`;
}

/** The days to try, newest first: the daily image lags by a day or two. */
export function candidateDays(now = new Date(), back = 4) {
  const days = [];
  for (let index = 1; index <= back; index += 1) {
    days.push(dayString(new Date(now.getTime() - index * 86400000)));
  }
  return days;
}

/** "9 December 2026" from "2026-12-09". */
export function dayWords(day) {
  const [year, month, date] = String(day).split('-').map(Number);
  if (!year || !month || !date) return '';
  const when = new Date(Date.UTC(year, month - 1, date));
  return when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function loadImage(url, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    const timer = setTimeout(() => reject(new Error('timed out')), timeout);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      reject(new Error('no image'));
    };
    image.src = url;
  });
}

/** A day with no imagery comes back as a black rectangle, not an error. */
function isBlank(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 24;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, 48, 24);
  const { data } = context.getImageData(0, 0, 48, 24);
  let lit = 0;
  for (let index = 0; index < data.length; index += 4) {
    if (data[index] + data[index + 1] + data[index + 2] > 24) lit += 1;
  }
  return lit / (48 * 24) < 0.05;
}

/**
 * Put the ground under the map, if NASA has a picture of it. Returns the day
 * the picture is from, or null when nothing loaded and the clean map stands.
 */
export async function attachGround(svg, { now = new Date(), onNote = () => {} } = {}) {
  const days = candidateDays(now);
  for (const layer of LAYERS) {
    for (const day of days) {
      try {
        const url = groundUrl(layer, day);
        const image = await loadImage(url);
        // NASA answers a day it has no imagery for with a black rectangle, so
        // an image that loaded is not yet a picture of the ground.
        if (isBlank(image)) throw new Error('no imagery for that day');
        const node = document.createElementNS('http://www.w3.org/2000/svg', 'image');
        node.setAttribute('class', 'map-ground');
        node.setAttribute('href', url);
        node.setAttribute('x', '0');
        // Placed where those latitudes belong on the map, so the picture lines
        // up with the coastlines and stops where the imagery stops.
        node.setAttribute('y', String(90 - GROUND_TOP));
        node.setAttribute('width', '360');
        node.setAttribute('height', String(GROUND_TOP - GROUND_BOTTOM));
        node.setAttribute('preserveAspectRatio', 'none');
        // Over the drawn sea and land, under the shadow and the marker, so the
        // picture is the ground and the drawing becomes its outline.
        const shadow = svg.querySelector('.map-sun-layer');
        if (shadow) svg.insertBefore(node, shadow);
        else svg.append(node);
        svg.classList.add('has-ground');
        // The imagery stops at 60 south, so its bottom edge dissolves into the
        // sea colour instead of ending on a hard line.
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
        gradient.setAttribute('id', 'ground-fade');
        gradient.setAttribute('x1', '0');
        gradient.setAttribute('y1', '0');
        gradient.setAttribute('x2', '0');
        gradient.setAttribute('y2', '1');
        for (const [offset, opacity] of [['0', '0'], ['0.35', '0.55'], ['1', '1']]) {
          const stop = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
          stop.setAttribute('offset', offset);
          stop.setAttribute('stop-color', '#070c1c');
          stop.setAttribute('stop-opacity', opacity);
          gradient.append(stop);
        }
        defs.append(gradient);
        const fade = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        fade.setAttribute('class', 'map-ground-fade');
        fade.setAttribute('x', '0');
        fade.setAttribute('y', '128');
        fade.setAttribute('width', '360');
        fade.setAttribute('height', '22');
        fade.setAttribute('fill', 'url(#ground-fade)');
        svg.insertBefore(fade, shadow);
        svg.insertBefore(defs, fade);
        onNote(day, layer);
        return { day, layer, image };
      } catch (error) {
        // A day with no image is normal; try the one before it.
      }
    }
  }
  return null;
}
