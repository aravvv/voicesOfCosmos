// A camera on the outside of the station, live from NASA.
//
// The stream is NASA's own, and it is embedded rather than copied: NASA's
// player, NASA's bandwidth, and when NASA moves the stream this slot does not
// pretend otherwise. The id below was checked in a real player on 11 December
// 2026 - it loaded, played, and reported playableInEmbed - and it is the id
// NASA's own channel live page resolves to.
//
// Three rules this slot keeps:
//   - the space is reserved before the player exists, so the card never jumps;
//   - a phone on mobile data loads nothing until it is tapped;
//   - the night side is said out loud, above the picture, because the first
//     thing a visitor sees when the station is over the dark half of the planet
//     is a black rectangle, and a black rectangle with no explanation is the
//     failure this project exists to avoid.

import { PHOTOS } from './stationphotos.js';

const STREAM_ID = 'zY-ep8L9KGQ';
const DURABLE = 'https://www.youtube.com/@NASA/live';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Is this a connection where a video should wait to be asked? */
function metered() {
  const connection = navigator.connection;
  if (!connection) return false;
  if (connection.saveData) return true;
  return /(^|-)2g$|(^|-)3g$/.test(connection.effectiveType || '');
}

export function liveSlot(reading = null) {
  const root = el('figure', 'live');

  const head = el('p', 'live-head');
  head.append(el('span', 'live-dot'), document.createTextNode('Live from the station'));
  head.hidden = true;

  // Said before the picture, not under it, and tied to the light the card
  // already knows: a sentence that claimed the dark was the night side while
  // the card said the ground below was in daylight would be inventing a cause.
  const night = el('p', 'live-night');
  const paintNight = (state) => {
    const light = state && state.visibility;
    if (light === 'eclipsed' || light === 'shadow') {
      night.textContent =
        'A camera on the outside of the station, streaming from NASA. The station is in the Earth\u2019s shadow right now, so the view can be dark until it comes back into sunlight: that is what a camera up there sees, not a fault.';
    } else if (light === 'daylight' || light === 'sunlit') {
      night.textContent =
        'A camera on the outside of the station, streaming from NASA. The station is in sunlight right now, so a dark frame means NASA\u2019s camera is not running, not that the page is broken.';
    } else {
      night.textContent =
        'A camera on the outside of the station, streaming from NASA. It can be dark: sometimes because the station is over the night side, sometimes because NASA\u2019s cameras are not running. A dark frame is not a fault in the page.';
    }
  };
  paintNight(reading);

  const slot = el('div', 'live-slot');
  const poster = el('button', 'live-poster');
  poster.type = 'button';
  // A photograph the crew took, under everything: if the player is blocked or
  // slow, the slot is a real picture of the station's view, not a dark hole.
  // The 900 wide cut, not the 1280: this sits under a dark gradient at the
  // size of the slot, and a background image cannot offer the browser a choice
  // of widths, so the smaller one is the only way not to send phones the full
  // frame.
  const backdrop = PHOTOS && PHOTOS[0] ? PHOTOS[0].mid || PHOTOS[0].file : null;
  if (backdrop) poster.style.backgroundImage = `linear-gradient(180deg, rgba(5, 7, 14, 0.25), rgba(5, 7, 14, 0.7)), url('${backdrop}')`;
  poster.append(el('span', 'live-play'), el('span', 'live-poster-text', "The station's cameras, live"));
  slot.append(poster);

  const foot = el('p', 'live-foot');
  const link = el('a', 'live-link', 'Watch at NASA');
  link.href = DURABLE;
  link.target = '_blank';
  link.rel = 'noreferrer';
  foot.append(
    document.createTextNode(
      'If the player will not start, or asks you to prove you are not a robot, that is YouTube\u2019s check rather than this page\u2019s, and the stream is always at NASA: '
    ),
    link
  );

  root.append(head, night, slot, foot);

  const failed = () => {
    const message = el('p', 'live-failed', 'The player did not load. ');
    const fallback = el('a', 'live-link', 'Watch it at NASA');
    fallback.href = DURABLE;
    fallback.target = '_blank';
    fallback.rel = 'noreferrer';
    message.append(fallback);
    return message;
  };

  const load = () => {
    if (slot.dataset.loaded) return;
    slot.dataset.loaded = '1';
    head.hidden = false;

    const frame = document.createElement('iframe');
    frame.className = 'live-frame';
    frame.title = 'Live video from the International Space Station, from NASA';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.setAttribute('allowfullscreen', '');
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src =
      `https://www.youtube.com/embed/${STREAM_ID}` +
      `?autoplay=1&mute=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;

    const watchdog = setTimeout(() => {
      if (frame.dataset.arrived) return;
      frame.remove();
      slot.append(failed());
    }, 15000);

    frame.addEventListener('load', () => {
      frame.dataset.arrived = '1';
      clearTimeout(watchdog);
    });

    // The poster stays underneath: a player that never paints leaves the
    // photograph and its label, never a bare black rectangle.
    poster.classList.add('live-poster-behind');
    poster.disabled = true;
    slot.append(frame);
  };

  poster.addEventListener('click', load);

  // Desktop, a connection that is not metered, and no request for less motion:
  // the camera is already running, so it starts muted by itself. Everywhere
  // else it waits to be asked, which is the honest default on a phone.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = window.matchMedia('(min-width: 720px)').matches;
  if (wide && !metered() && !calm) load();

  window.addEventListener('voices:reading', (event) => paintNight(event.detail));

  return { element: root, load };
}
