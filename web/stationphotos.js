// The photographs the page shows: five views of Earth the crew took from the
// station, copied into the site from NASA's public image library.
//
// They are copied rather than linked for one hard reason: NASA's image host
// sends no Access-Control-Allow-Origin header, so a picture loaded from it can
// be displayed but cannot be drawn into a canvas. The postcard is a canvas, and
// it has to be able to carry one of these.
//
// They are also a fixed set, and the page says so. The newest is dated below.
// It is not the latest photograph the crew took, and it is not a view tied to
// where the station is at the moment you open the page.

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The day a photograph was taken, in words, from the library's date. */
export function dateWords(iso) {
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return null;
  return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
}

/**
 * How high the station was when a photograph was taken, in kilometres.
 *
 * NASA publishes each caption with its own altitude, in miles, and every other
 * number on this page is in kilometres. The line under a photograph therefore
 * carries the photograph's own figure, converted, rather than a general
 * altitude for the station that could disagree with the caption above it: the
 * page used to say "about 400 km up" under a caption that said 263 miles,
 * which is 423.
 */
export function altitudeKm(caption) {
  const match = /(\d+)\s*miles/i.exec(caption || '');
  if (!match) return null;
  return Math.round(Number(match[1]) * 1.609344);
}

/**
 * The set, newest first. Each one carries the day it was taken, the credit NASA
 * asks for, and the caption NASA published with it, so nothing here is written
 * by the page.
 */
export const PHOTOS = [
  {
    id: 'iss075e0103110',
    file: 'photos/iss075e0103110.jpg',
    // The same frame at 640 wide, for phones: the full one is 1280 and 48 to
    // 133 kB, which is a lot of bytes for a 380 pixel screen.
    small: 'photos/iss075e0103110-640.jpg',
    mid: 'photos/iss075e0103110-900.jpg',
    date: '2026-09-09T00:00:00Z',
    credit: 'NASA/Jessica Meir',
    title: 'The sun illuminating a cloudy Pacific Ocean',
    caption:
      'This view from a window on the SpaceX Dragon highlights the sun illuminating a cloudy Pacific Ocean as the International Space Station orbited 263 miles above Earth.',
  },
  {
    id: 'iss075e0102764',
    file: 'photos/iss075e0102764.jpg',
    // The same frame at 640 wide, for phones: the full one is 1280 and 48 to
    // 133 kB, which is a lot of bytes for a 380 pixel screen.
    small: 'photos/iss075e0102764-640.jpg',
    mid: 'photos/iss075e0102764-900.jpg',
    date: '2026-09-08T00:00:00Z',
    credit: 'NASA/Jessica Meir',
    title: 'Nighttime view of the United States from the International Space Station',
    caption:
      'This nighttime view of the United States, dotted with city lights looking toward New York City (center), was taken at approximately 3:40 a.m. local time from the International Space Station as it orbited 259 miles above Earth.',
  },
  {
    id: 'iss074e0796136',
    file: 'photos/iss074e0796136.jpg',
    // The same frame at 640 wide, for phones: the full one is 1280 and 48 to
    // 133 kB, which is a lot of bytes for a 380 pixel screen.
    small: 'photos/iss074e0796136-640.jpg',
    mid: 'photos/iss074e0796136-900.jpg',
    date: '2026-07-06T00:00:00Z',
    credit: 'NASA/Chris Williams',
    title: 'Noctilucent clouds pictured above far western Kazakhstan',
    caption:
      'Noctilucent clouds, polar mesospheric clouds illuminated by sunlight just after the Sun has set below the horizon, are pictured from the International Space Station as it orbited 267 miles above far western Kazakhstan. These high-altitude clouds are more easily seen from space than from the ground and form when extremely low temperatures freeze water vapour in the mesosphere during summer months at high latitudes.',
  },
  {
    id: 'iss074e0791058',
    file: 'photos/iss074e0791058.jpg',
    // The same frame at 640 wide, for phones: the full one is 1280 and 48 to
    // 133 kB, which is a lot of bytes for a 380 pixel screen.
    small: 'photos/iss074e0791058-640.jpg',
    mid: 'photos/iss074e0791058-900.jpg',
    date: '2026-07-01T00:00:00Z',
    credit: 'ESA/Sophie Adenot',
    title: 'Clouds surround the rugged peaks of the Andes mountain range',
    caption:
      'Clouds surround the rugged peaks of the Andes mountain range in this photograph taken from the International Space Station as it orbited 264 miles above Argentina. The dramatic contrast between the sharp mountaintops and the shifting cloud layers highlights the region’s dynamic weather patterns and diverse terrain.',
  },
  {
    id: 'iss074e0556690',
    file: 'photos/iss074e0556690.jpg',
    // The same frame at 640 wide, for phones: the full one is 1280 and 48 to
    // 133 kB, which is a lot of bytes for a 380 pixel screen.
    small: 'photos/iss074e0556690-640.jpg',
    mid: 'photos/iss074e0556690-900.jpg',
    date: '2026-05-05T00:00:00Z',
    credit: 'NASA/Jessica Meir',
    title: "The last rays of an orbital sunset illuminate Earth's atmosphere and the cloud tops",
    caption:
      "The last rays of an orbital sunset illuminate Earth's atmosphere and the cloud tops in this photograph from the International Space Station as it orbited 258 miles above the Pacific Ocean north of Papua New Guinea.",
  },
].map((photo) => ({
  ...photo,
  dateWords: dateWords(photo.date),
  page: `https://images.nasa.gov/details/${photo.id}`,
}));

/**
 * Whether a photograph's title is worth showing above its caption.
 *
 * Every title here is a short summary of NASA's caption, so on most of them the
 * reader met the same words twice in a row: "The sun illuminating a cloudy
 * Pacific Ocean" sat directly above a caption that opens "This view from a
 * window on the SpaceX Dragon highlights the sun illuminating a cloudy Pacific
 * Ocean". The title stays when it says something the caption does not, and goes
 * when it is the caption's own words moved up a line.
 */
export function titleAdds(photo) {
  const words = (text) =>
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  const title = words(photo?.title);
  if (!title.length) return false;
  const caption = ` ${words(photo?.caption).join(' ')} `;
  if (!caption.trim()) return true;
  const opening = title.slice(0, Math.min(4, title.length)).join(' ');
  return !caption.includes(` ${opening} `);
}

/** The set, newest first, with the words each one needs. */
export function stationPhotoSet() {
  return PHOTOS;
}

/** The day the newest photograph in this set was taken. */
export function newestWords() {
  return PHOTOS[0].dateWords;
}
