// "From the station's window" - real photographs the crew took, shown beside
// the live reading and carried onto the postcard.
//
// The map is a drawing and the ground image is a satellite mosaic; this is the
// only part of the page that shows what a person actually saw from up there.
// So it says who took it and when, and it never lets a visitor think it is
// live: the newest photograph NASA lists can be months old.
//
// The element is made once and reused, because the reading card is rebuilt on
// every refresh and the photograph must not reload or flicker when it is.

import { stationPhotoSet, newestWords } from './stationphotos.js';
import { expandable } from './expand.js';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};

/** How high the station flies, in words. NASA's figure, not a live number. */
const ALTITUDE_WORDS = 'about 400 km up';

let shared = null;

/**
 * The photograph block: one picture, who took it, when, and a way to see
 * another. Created once and handed back on every call.
 */
export function stationPhoto({ load = stationPhotoSet } = {}) {
  if (shared) return shared;

  const note = el(
    'p',
    'photo-note',
    `Not a live picture, and not a view tied to the dot on the map: five photographs the crew took, newest first. The newest here was taken on ${newestWords()}.`
  );

  const root = el('figure', 'photo');
  root.hidden = true;

  const frame = el('div', 'photo-frame');
  const image = el('img', 'photo-image');
  image.loading = 'lazy';
  image.decoding = 'async';
  frame.append(image);

  const caption = el('figcaption', 'photo-caption');
  const words = el('p', 'photo-words');
  const taken = el('p', 'photo-taken');
  const actions = el('p', 'photo-actions');
  const another = el('button', 'link-btn photo-another', 'Another photograph');
  another.type = 'button';
  const source = el('a', 'photo-source', 'at NASA');
  source.target = '_blank';
  source.rel = 'noreferrer';
  actions.append(another, source);
  caption.append(words, taken, actions);
  root.append(frame, caption, note);

  let photos = [];
  let index = 0;
  let shown = null;

  const draw = () => {
    const photo = photos[index];
    if (!photo) return;
    image.src = photo.file;
    image.alt = photo.title || 'A photograph of Earth taken from the International Space Station';
    words.textContent = photo.caption;
    taken.replaceChildren(
      document.createTextNode(`Taken from the station on ${photo.dateWords}, ${ALTITUDE_WORDS}. `),
      el('span', 'photo-credit', photo.credit)
    );
    source.href = photo.page;
    another.hidden = photos.length < 2;
    root.hidden = false;
    // A picture arriving is the only reason this fades: it came off the network.
    image.classList.remove('photo-in');
    void image.offsetWidth;
    image.classList.add('photo-in');
    shown = photo;
  };

  another.addEventListener('click', () => {
    if (photos.length < 2) return;
    index = (index + 1) % photos.length;
    draw();
  });

  // The enlarged photograph keeps its caption, its date and NASA's credit: a
  // picture gets passed around without the page it came from.
  const sheetCaption = () => {
    if (!shown) return null;
    const cap = el('figcaption', 'photo-caption sheet-caption');
    const taken = el('p', 'photo-taken');
    taken.append(
      document.createTextNode(`Taken from the station on ${shown.dateWords}, ${ALTITUDE_WORDS}. `),
      el('span', 'photo-credit', shown.credit)
    );
    const actions = el('p', 'photo-actions');
    const source = el('a', 'photo-source', 'at NASA');
    source.href = shown.page;
    source.target = '_blank';
    source.rel = 'noreferrer';
    actions.append(source);
    cap.append(el('p', 'photo-words', shown.caption), taken, actions);
    return cap;
  };

  expandable(image, 'the photograph', { caption: sheetCaption });

  const ready = Promise.resolve()
    .then(() => load())
    .then((list) => {
      photos = list;
      index = 0;
      if (photos.length) draw();
      return photos;
    })
    .catch(() => []);

  shared = {
    element: root,
    /** The photograph on screen, once one is there. */
    current: () => shown,
    ready,
  };
  return shared;
}

/**
 * The photograph as something a canvas can draw. It comes from this site, so
 * the canvas stays clean and the postcard can be exported.
 */
export async function photoImage(photo) {
  if (!photo) return null;
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = photo.file;
    });
    return image;
  } catch {
    return null;
  }
}
