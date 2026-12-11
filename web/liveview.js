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

export function liveSlot() {
  const root = el('figure', 'live');

  const head = el('p', 'live-head');
  head.append(el('span', 'live-dot'), document.createTextNode('Live from the station'));
  head.hidden = true;

  // Said before the picture, not under it.
  const night = el(
    'p',
    'live-night',
    'A camera on the outside of the station, streaming from NASA. It goes dark whenever the station is over the night side, about half of every ninety minutes: that is what a camera up there sees, not a fault.'
  );

  const slot = el('div', 'live-slot');
  const poster = el('button', 'live-poster');
  poster.type = 'button';
  poster.append(el('span', 'live-play'), el('span', 'live-poster-text', "The station's cameras, live"));
  slot.append(poster);

  const foot = el('p', 'live-foot');
  const link = el('a', 'live-link', 'Watch at NASA');
  link.href = DURABLE;
  link.target = '_blank';
  link.rel = 'noreferrer';
  foot.append(
    document.createTextNode('If the player will not start, or says the stream is unavailable, watch it at NASA: '),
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

    poster.replaceWith(frame);
  };

  poster.addEventListener('click', load);

  // Desktop, a connection that is not metered, and no request for less motion:
  // the camera is already running, so it starts muted by itself. Everywhere
  // else it waits to be asked, which is the honest default on a phone.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = window.matchMedia('(min-width: 720px)').matches;
  if (wide && !metered() && !calm) load();

  return { element: root, load };
}
