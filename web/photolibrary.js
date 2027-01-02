// The crew’s photographs, as a library rather than one picture in a card.
//
// Five frames from the same NASA set, newest first. The one you pick is shown
// large with its own words, the day it was taken and NASA’s credit at a size
// you can read; the strip under it is the rest of the set. Nothing here is
// live and nothing pretends to be: these are photographs the crew took, and
// the note says so once, in the page’s own voice.

import { PHOTOS, dateWords, newestWords, altitudeKm, titleAdds } from './stationphotos.js';
import { expandable } from './expand.js';

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** A small count as a word, capitalised: "Five photographs", "One photograph". */
const countWord = (count) => {
  const word = COUNT_WORDS[count] ?? String(count);
  return word[0].toUpperCase() + word.slice(1);
};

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
    // Counted, not written down: the set is five today, and a number typed
    // into a sentence goes wrong the first time a photograph is added.
    `${countWord(PHOTOS.length)} photograph${PHOTOS.length === 1 ? '' : 's'} the crew took through the station’s windows, newest first. The newest was taken on ${newestWords()}. They are not live views.`
  );

  const main = el('figure', 'library-main');
  const frame = el('div', 'library-frame');
  const image = el('img', 'library-image');
  image.loading = 'lazy';
  image.decoding = 'async';
  frame.append(image);
  // The sheet shows the photograph full screen; without this it showed the
  // picture and a Close button, and the credit stayed behind on the page.
  expandable(image, 'the photograph', {
    caption: () => {
      const photo = PHOTOS[index];
      if (!photo) return null;
      const line = el('p', 'sheet-caption', `${photo.title} · ${photo.credit || 'NASA'}`);
      return line;
    },
  });

  const meta = el('figcaption', 'library-meta');
  const title = el('p', 'library-title');
  const caption = el('p', 'library-caption');
  const taken = el('p', 'library-taken');
  // "NASA/Jessica Meir at NASA" said the same thing twice. The credit stays
  // the photographer’s, and the link says what it goes to.
  const source = el('a', 'library-source', 'the original at NASA');
  source.target = '_blank';
  source.rel = 'noreferrer';
  taken.append(source);
  meta.append(title, caption, taken);
  main.append(frame, meta);

  const strip = el('ul', 'library-strip');
  // Pressing a thumb changes everything on screen and nothing that is spoken:
  // the title, the caption and the picture all swap silently. One short line,
  // read out and not shown, says which photograph is now in the frame.
  const announced = el('p', 'sr-only');
  announced.setAttribute('aria-live', 'polite');

  let index = 0;

  // Three widths, and the browser picks the smallest that covers its own
  // pixels: a 380 pixel phone at double density asks for about 760, so it
  // takes the 900 file rather than the 1280 one.
  const FRAME_SIZES = '(max-width: 520px) calc(100vw - 48px), min(1160px, 92vw)';

  /** Put a photograph, and everything that belongs to it, in the frame. */
  const apply = (photo) => {
    if (!photo) return;
    // Two sizes, so a phone downloads the 640 version and a laptop the full
    // one. The full frame is still the fallback for anything without srcset.
    image.src = photo.small || photo.file;
    if (photo.small) {
      image.srcset = `${photo.small} 640w, ${photo.mid || photo.file} 900w, ${photo.file} 1280w`;
      image.sizes = FRAME_SIZES;
    } else {
      image.removeAttribute('srcset');
    }
    image.alt = photo.title || 'A photograph of Earth taken from the International Space Station';
    // A title that is only the caption's own opening words is the reader
    // meeting the same sentence twice, so it is not shown.
    title.textContent = titleAdds(photo) ? photo.title || '' : '';
    title.hidden = !title.textContent;
    caption.textContent = photo.caption || '';
    // The photograph’s own altitude, from the caption NASA published with it.
    const altitude = altitudeKm(photo.caption);
    taken.replaceChildren(
      document.createTextNode(
        `Taken from the station on ${dateWords(photo.date)}${altitude ? `, about ${altitude} km up` : ''}. `
      ),
      el('span', 'library-credit', photo.credit || 'NASA'),
      document.createTextNode(' · '),
      source
    );
    source.href = photo.page || 'https://images.nasa.gov/';
    announced.textContent = `Photograph ${index + 1} of ${PHOTOS.length}: ${photo.title || 'a view of Earth'}, taken ${dateWords(photo.date)}.`;
    [...strip.querySelectorAll('.library-thumb')].forEach((thumb, i) => {
      thumb.setAttribute('aria-pressed', i === index ? 'true' : 'false');
      thumb.classList.toggle('is-current', i === index);
    });
  };

  /**
   * Show the photograph at `at`, but not before it is ready.
   *
   * Changing an `img`'s src empties the element until the new file arrives, so
   * tapping a thumbnail used to leave the frame blank for the better part of a
   * second - and longer on a phone, where the file is bigger than the thumb
   * that was tapped. The new file is fetched into an image nobody can see, and
   * the frame keeps the photograph it has until the swap costs nothing.
   */
  let token = 0;
  const show = (at, { first = false } = {}) => {
    const photo = PHOTOS[at];
    if (!photo) return;
    index = at;
    const mine = ++token;
    if (first) {
      apply(photo);
      return;
    }
    const ahead = new Image();
    ahead.decoding = 'async';
    ahead.sizes = FRAME_SIZES;
    if (photo.small) ahead.srcset = `${photo.small} 640w, ${photo.mid || photo.file} 900w, ${photo.file} 1280w`;
    ahead.src = photo.small || photo.file;
    const ready = () => {
      // A thumb tapped while the last one was still loading wins: only the
      // newest request is allowed to change the frame.
      if (mine === token) apply(photo);
    };
    if (ahead.complete && ahead.naturalWidth) ready();
    else {
      ahead.onload = ready;
      // A photograph that never arrives must not leave the frame on the last
      // one for ever: the frame changes and says what is missing, as it did.
      ahead.onerror = ready;
    }
  };

  PHOTOS.forEach((photo, i) => {
    // The thumb is a button, and it stays one. It used to carry
    // role="listitem" so the strip could be a list, which took the button role
    // away from it: a screen reader said "list item" and never said the thing
    // could be pressed. The list item is the wrapper now.
    const item = el('li', 'library-item');
    const thumb = el('button', 'library-thumb');
    thumb.type = 'button';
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
      show(i);
    });
    item.append(thumb);
    strip.append(item);
  });

  // Left and right walk the strip, the way a row of pictures should. The
  // browser scrolls a focused thumb into view on its own, so this only has to
  // move the choice and the focus.
  strip.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + PHOTOS.length) % PHOTOS.length;
    show(next);
    strip.querySelectorAll('.library-thumb')[next]?.focus();
  });

  root.append(head, note, main, strip, announced);
  show(0, { first: true });
  return root;
}
