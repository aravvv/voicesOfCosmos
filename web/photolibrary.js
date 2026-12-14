// The crew's photographs, as a library rather than one picture in a card.
//
// Five frames from the same NASA set, newest first. The one you pick is shown
// large with its own words, the day it was taken and NASA's credit at a size
// you can read; the strip under it is the rest of the set. Nothing here is
// live and nothing pretends to be: these are photographs the crew took, and
// the note says so once, in the page's own voice.

import { PHOTOS, dateWords, newestWords } from './stationphotos.js';
import { expandable } from './expand.js';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function photoLibrary() {
  const root = el('section', 'library');

  const head = el('h2', 'library-head', 'Some artworks I (ISS) have clicked.');
  const note = el(
    'p',
    'library-note',
    `Five photographs the crew took through the station's windows, newest first. The newest was taken on ${newestWords()}. They are not live views.`
  );

  const main = el('figure', 'library-main');
  const frame = el('div', 'library-frame');
  const image = el('img', 'library-image');
  image.loading = 'lazy';
  image.decoding = 'async';
  frame.append(image);
  expandable(image, 'the photograph');

  const meta = el('figcaption', 'library-meta');
  const title = el('p', 'library-title');
  const caption = el('p', 'library-caption');
  const taken = el('p', 'library-taken');
  const source = el('a', 'library-source', 'at NASA');
  source.target = '_blank';
  source.rel = 'noreferrer';
  taken.append(source);
  meta.append(title, caption, taken);
  main.append(frame, meta);

  const strip = el('div', 'library-strip');
  strip.setAttribute('role', 'list');

  let index = 0;

  const draw = () => {
    const photo = PHOTOS[index];
    if (!photo) return;
    // Two sizes, so a phone downloads the 640 version and a laptop the full
    // one. The full frame is still the fallback for anything without srcset.
    image.src = photo.small || photo.file;
    if (photo.small) {
      // Three widths, and the browser picks the smallest that covers its own
      // pixels: a 380 pixel phone at double density asks for about 760, so it
      // takes the 900 file rather than the 1280 one.
      image.srcset = `${photo.small} 640w, ${photo.mid || photo.file} 900w, ${photo.file} 1280w`;
      image.sizes = '(max-width: 520px) calc(100vw - 48px), min(1160px, 92vw)';
    } else {
      image.removeAttribute('srcset');
    }
    image.alt = photo.title || 'A photograph of Earth taken from the International Space Station';
    title.textContent = photo.title || '';
    caption.textContent = photo.caption || '';
    taken.replaceChildren(
      document.createTextNode(`Taken from the station on ${dateWords(photo.date)}, about 400 km up. `),
      el('span', 'library-credit', photo.credit || 'NASA'),
      document.createTextNode(' '),
      source
    );
    source.href = photo.page || 'https://images.nasa.gov/';
    [...strip.children].forEach((thumb, i) => {
      thumb.setAttribute('aria-pressed', i === index ? 'true' : 'false');
      thumb.classList.toggle('is-current', i === index);
    });
  };

  PHOTOS.forEach((photo, i) => {
    const thumb = el('button', 'library-thumb');
    thumb.type = 'button';
    thumb.setAttribute('role', 'listitem');
    thumb.setAttribute('aria-label', photo.title || `Photograph ${i + 1}`);
    const img = el('img');
    // A thumb is 83 pixels wide: the 640 file is already more than enough at
    // twice that density, so the strip never pulls the full frame.
    img.src = photo.small || photo.file;
    if (photo.small) {
      img.srcset = `${photo.small} 640w, ${photo.mid || photo.file} 900w`;
      img.sizes = '84px';
    }
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    thumb.append(img);
    thumb.addEventListener('click', () => {
      index = i;
      draw();
    });
    strip.append(thumb);
  });

  // Left and right walk the strip, the way a row of pictures should. The
  // browser scrolls a focused thumb into view on its own, so this only has to
  // move the choice and the focus.
  strip.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + PHOTOS.length) % PHOTOS.length;
    index = next;
    draw();
    strip.children[next]?.focus();
  });

  root.append(head, note, main, strip);
  draw();
  return root;
}
