// Photographs the crew actually took from the station, from NASA's public
// image library.
//
// A photograph is not a reading. It was taken at one moment, by a person, from
// a window, and the page says when - because the newest one is months old and
// the page must never let a visitor think it is a live feed.
//
// The library also holds crew portraits, insignia, training rooms and launch
// shots. Those are filtered out here rather than on the page, so the only
// pictures that reach the page are views of Earth from orbit.

const API = 'https://images-api.nasa.gov/search';

/** The searches whose results are mostly out-the-window photographs. */
export const QUERIES = ['view of Earth', 'Earth observation', "Earth's horizon", 'clouds from space'];

// Station photographs are filed as iss075e0103110: expedition, then frame.
const STATION_PHOTO = /^iss\d{3}e\d+$/i;

// Not a view of Earth: crew, hardware, and the things photographed on the ground.
const NOT_A_VIEW = new RegExp(
  [
    'insignia',
    'patch',
    'logo',
    'portrait',
    'preflight',
    'training',
    'simulator',
    'briefing',
    'interview',
    'handover',
    'ceremony',
    'sample',
    'laboratory',
    'module',
    'spacesuit',
    'space ?walk',
    'robotic arm',
    'canadarm',
    'cargo vehicle',
    'dragon capsule',
    'cygnus',
    'progress vehicle',
  ].join('|'),
  'i'
);

// What a view of Earth talks about.
const A_VIEW = /earth|cloud|ocean|coast|island|storm|aurora|wildfire|iceberg|glacier|\bsea\b|river|mountain|desert|horizon|city|land/i;

/** The search call for one query. */
export function searchUrl(query, year, pageSize = 40) {
  const params = new URLSearchParams({
    q: query,
    media_type: 'image',
    year_start: String(year),
    page_size: String(pageSize),
  });
  return `${API}?${params}`;
}

/** Is this library record a photograph of Earth taken from the station? */
export function isStationEarthPhoto(data) {
  if (!data || typeof data !== 'object') return false;
  const id = data.nasa_id ?? '';
  if (!STATION_PHOTO.test(id)) return false;
  if (!data.date_created) return false;
  const text = `${data.title ?? ''} ${data.description ?? ''}`;
  if (NOT_A_VIEW.test(text)) return false;
  return A_VIEW.test(text);
}

/** The biggest copy that is still sensible to load on a phone. */
export function pickImage(links = []) {
  const hrefs = links.map((link) => (typeof link === 'string' ? link : link?.href)).filter(Boolean);
  for (const size of ['~medium.jpg', '~large.jpg', '~small.jpg', '~orig.jpg', '~thumb.jpg']) {
    const found = hrefs.find((href) => href.includes(size));
    if (found) return found;
  }
  return hrefs[0] ?? null;
}

/**
 * NASA's caption without the frame number and date it is filed under:
 * "iss075e0103110 (Sept. 9, 2026) --- This view ..." becomes "This view ...".
 */
export function captionText(description) {
  if (!description) return '';
  const afterDash = description.replace(/^.*?\s---\s/, '');
  const withoutCredit = afterDash.replace(/\s*Credit:\s*[^.]*\.?\s*$/i, '');
  return withoutCredit.replace(/\s+/g, ' ').trim();
}

/** NASA names the photographer at the end of the caption; that is the credit. */
export function creditFrom(description) {
  const found = /Credit:\s*([^.]*)/i.exec(description ?? '');
  return found ? found[1].trim() : 'NASA';
}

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

/** One library record as the page uses it, or null if it is not a view of Earth. */
export function photoFromItem(item) {
  const data = item?.data?.[0];
  if (!isStationEarthPhoto(data)) return null;
  const image = pickImage(item.links);
  if (!image) return null;
  return {
    id: data.nasa_id,
    title: (data.title ?? '').trim(),
    date: data.date_created,
    dateWords: dateWords(data.date_created),
    caption: captionText(data.description),
    image,
    credit: creditFrom(data.description),
    page: `https://images.nasa.gov/details/${data.nasa_id}`,
  };
}

/**
 * The newest photographs of Earth taken from the station.
 * Never throws: a search that fails is just left out.
 */
export async function loadStationPhotos({ limit = 8, year, fetchImpl } = {}) {
  const doFetch = fetchImpl ?? globalThis.fetch;
  const from = year ?? new Date().getFullYear();
  const results = await Promise.all(
    QUERIES.map(async (query) => {
      try {
        const response = await doFetch(searchUrl(query, from));
        if (!response?.ok) return [];
        const body = await response.json();
        return body?.collection?.items ?? [];
      } catch {
        return [];
      }
    })
  );

  const byId = new Map();
  for (const item of results.flat()) {
    const photo = photoFromItem(item);
    if (photo && !byId.has(photo.id)) byId.set(photo.id, photo);
  }
  return [...byId.values()]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, limit);
}
