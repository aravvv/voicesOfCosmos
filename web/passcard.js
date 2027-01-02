// "When can I see it?" - the next pass someone standing at a chosen city can
// actually see, worked out from the last published orbit.
//
// Nothing here is fetched as a prediction: the pass is found by propagating a
// real element set with SGP4 and asking when the station is high in the sky,
// in sunlight, while the sky at the city is dark. The page says which element
// set was used and how old it is, so a stale one cannot pass itself off as
// current.

import { parseTle, findPassesCached, ageHours, compass, TLE_URL, timeAbove } from './passes.js';
import { decodeWhere, encodeWhere } from './cosmos.js';
import { nearestCityPlace } from './cities.js';
import { passPosterBlob } from './passposter.js';

const CITY_KEY = 'voc.city';
const SEARCH_DAYS = 10;
// When nothing in the ten-day window can be seen, the question "when can I see
// it?" still has an answer, further out. That look ahead is coarser and runs
// after the page is drawn: it is worth a second of nobody’s first paint.
// The number of days as the sentence says it. A count of days reads as a word
// in prose, and the page says "ten" everywhere else it means this window.
const SEARCH_DAYS_WORD = SEARCH_DAYS === 10 ? 'ten' : String(SEARCH_DAYS);
const LOOK_AHEAD_DAYS = 40;
const LOOK_AHEAD_STEP_SECONDS = 60;
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';

export const DEFAULT_CITY = { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946, height: 920 };

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};

// The reader’s locale gave "Sun, Jan 3, 7:53 PM" - month first, which is the
// one order this page does not use anywhere else. The day and the month are
// named here, and only the clock follows the reader.
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long' });
const dateWords = (date, now = new Date()) => {
  // A pass in January seen in December needs its year: "Mon 4 January" alone
  // reads as next week, and the picture and the diary both name their year.
  // `now` is an argument so the rule can be tested without waiting for a year
  // to turn.
  const sameYear = date.getFullYear() === now.getFullYear();
  return `${weekdayFormat.format(date)} ${date.getDate()} ${monthFormat.format(date)}${
    sameYear ? '' : ` ${date.getFullYear()}`
  }`;
};

/** The clock, once: "7:54 to 8:00 PM", not "7:54 PM to 8:00 PM". */
const timeRange = (start, end) => {
  const from = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const to = end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const half = (text) => (/(AM|PM)$/i.exec(text)?.[0] ?? '').toUpperCase();
  const [a, b] = [half(from), half(to)];
  // A 24-hour locale has no half to share, and a pass across noon needs both.
  if (a && a === b) return `${from.replace(/\s?(AM|PM)$/i, '')} to ${to}`;
  return `${from} to ${to}`;
};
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

/** A day in the page’s own order: 9 September 2026, not September 9, 2026. */
function dayWords(date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** How old the element set is, in words: the reason a distant pass can move. */
function elementAge(hours) {
  if (hours < 1) return 'less than an hour ago';
  if (hours < 48) return `${Math.round(hours)} hours ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/**
 * The clock and the length, from the same rounding.
 *
 * The times were shown to the minute and the length to the second, so one line
 * read "7:54 to 8:00 PM, 6 min 40 s long" and the arithmetic in front of the
 * reader did not add up: 7:54 to 8:00 is six minutes. Thirty seconds is
 * invisible for a pass you watch with your eyes; a line that does not add up is
 * not. Both come from the same rounded minute now, and the length is the
 * difference between the two times on the line.
 */
export function shownWindow(pass) {
  const minute = 60000;
  const start = new Date(Math.round(pass.start.getTime() / minute) * minute);
  const end = new Date(Math.round(pass.end.getTime() / minute) * minute);
  return { start, end, seconds: Math.round((end.getTime() - start.getTime()) / 1000) };
}

export function duration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  // "7 min 0 s" is a number with a nothing on the end of it; a pass that lasts
  // exactly seven minutes says seven minutes.
  if (minutes && !rest) return `${minutes} min`;
  return minutes ? `${minutes} min ${rest} s` : `${rest} s`;
}

/**
 * How far off a pass is, counted in calendar days rather than in hours. At nine
 * in the evening a pass at five the next morning is tomorrow, not "later today",
 * and rounding hours would call it the same day.
 */
export function daysUntil(pass, now = new Date()) {
  const dayOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((dayOf(pass.start) - dayOf(now)) / 86400000);
}

export function daysAway(pass, now = new Date()) {
  const days = daysUntil(pass, now);
  if (days <= 0) return 'later today';
  if (days === 1) return 'tomorrow';
  return `${days} days away`;
}

/** The day before a pass: the one worth coming back on, once it is close. */
function dayBefore(pass) {
  const start = pass.start;
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1);
}

// How far out a pass has to be before the block admits it can move. Under this
// the time has settled to the minute and the sentence is noise.
export const RECHECK_DAYS = 3;

/**
 * The line that tells a reader which day is worth coming back on, or '' when
 * the pass is close enough that it would be noise.
 */
export function recheckWords(pass, now = new Date()) {
  if (!pass?.start) return '';
  if (daysUntil(pass, now) < RECHECK_DAYS) return '';
  return `A pass this far out can still move. Come back on ${dateWords(dayBefore(pass), now)} and it is worked out again from whatever orbit is published then.`;
}

/**
 * What a link may carry.
 *
 * A link is a public thing: whoever receives it reads everything in it. A city
 * the visitor typed, or one a link named, is theirs to send. A place that came
 * from the device is not: it is where the person was standing, so the link
 * names the nearest big city instead, from the public list, and the control
 * says so before anything is copied. Nothing about the device's coordinates
 * ever reaches a URL - not the clipboard, not the address bar, not the field
 * the page offers when a browser will not copy.
 */
export function linkPlace(city) {
  if (city?.fromDevice !== true) return { place: city, derived: false };
  const near = nearestCityPlace(city.latitude, city.longitude);
  if (!near) return { place: null, derived: true };
  return {
    place: { name: near.name, latitude: near.latitude, longitude: near.longitude, height: near.height },
    derived: true,
    km: near.km,
  };
}

/** A link in a field that selects itself, for a browser that will not copy it. */
function copyField(text) {
  const field = el('input', 'copy-field');
  field.type = 'text';
  field.readOnly = true;
  field.spellcheck = false;
  field.value = text;
  field.setAttribute('aria-label', 'The link to this place');
  field.addEventListener('focus', () => field.select());
  field.addEventListener('click', () => field.select());
  return field;
}

/**
 * The pass as a shape in the sky: a chart looking straight up, with the horizon
 * as the ring and the pass drawn from the samples the pass finder recorded.
 * North is up, east is right, and a point high in the sky sits near the middle,
 * which is how a star chart reads.
 */
export function skyPoint(elevation, azimuth, centre = 110, radius = 92) {
  // North is up, east is right, and a point overhead sits in the middle: the
  // way a star chart reads when you hold it above your head.
  const elev = (Math.max(0, Math.min(90, elevation)) * Math.PI) / 180;
  const az = (azimuth * Math.PI) / 180;
  return [centre + radius * Math.cos(elev) * Math.sin(az), centre - radius * Math.cos(elev) * Math.cos(az)];
}

function skyChart(pass) {
  const size = 220;
  const centre = size / 2;
  const radius = centre - 18;
  const project = (elevation, azimuth) => skyPoint(elevation, azimuth, centre, radius);
  const line = (pass.track ?? [])
    .map((point) => project(point.elevation, point.azimuth))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const peak = project(pass.maxElevation, pass.peakAzimuth ?? 0);
  // Which way the pass travels: an arrowhead at the end it sets at, so the line
  // is not just a shape but a direction.
  const end = (pass.track ?? []).length ? pass.track[pass.track.length - 1] : null;
  const tip = end ? project(end.elevation, end.azimuth) : null;
  const before = (pass.track ?? []).length > 1 ? pass.track[pass.track.length - 2] : null;
  const tail = before ? project(before.elevation, before.azimuth) : null;
  const angle = tip && tail ? (Math.atan2(tip[1] - tail[1], tip[0] - tail[0]) * 180) / Math.PI : 0;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'passes-sky');
  svg.setAttribute('role', 'img');
  svg.innerHTML = [
    `<circle class="sky-rim" cx="${centre}" cy="${centre}" r="${radius}" />`,
    // Thirty degrees up: the line the sentence above calls the part worth going
    // out for, drawn so the number has a place on the chart.
    `<circle class="sky-thirty" cx="${centre}" cy="${centre}" r="${(radius * Math.cos(Math.PI / 6)).toFixed(
      1
    )}" />`,
    `<polyline class="sky-track" points="${line}" />`,
    `<circle class="sky-peak" cx="${peak[0].toFixed(1)}" cy="${peak[1].toFixed(1)}" r="3.5" />`,
    tip
      ? `<polygon class="sky-arrow" points="-4,-3.4 4,0 -4,3.4" transform="translate(${tip[0].toFixed(1)} ${tip[1].toFixed(
          1
        )}) rotate(${angle.toFixed(0)})" />`
      : '',
    // 15 in the drawing's own units, which renders at about 12 on a phone: the
    // chart is drawn at 220 and shown at 176, so a 12 became a 9.6.
    `<text class="sky-letter" x="${centre}" y="16" text-anchor="middle">N</text>`,
    `<text class="sky-letter" x="${size - 2}" y="${centre + 5}" text-anchor="end">E</text>`,
    `<text class="sky-letter" x="${centre}" y="${size - 2}" text-anchor="middle">S</text>`,
    `<text class="sky-letter" x="2" y="${centre + 5}" text-anchor="start">W</text>`,
  ].join('');
  return svg;
}

function readCity() {
  // A link that names a place wins over anything this browser kept: someone who
  // was handed "passes over Delhi" wants Delhi, not last week's city. Nothing
  // about a place that arrives this way is written to storage - the link is
  // the record, and keeping it is the visitor's choice, made by keeping the
  // link.
  const linked = decodeWhere(typeof location === 'undefined' ? '' : location.hash);
  if (linked) return linked;
  try {
    const saved = JSON.parse(localStorage.getItem(CITY_KEY) || 'null');
    // A device location is only ever remembered because the visitor asked for
    // it to be, which is what `kept` records. One saved by an older version of
    // this page, before that was true, has no `kept` and is dropped here rather
    // than quietly reused.
    if (saved && saved.fromDevice === true && saved.kept !== true) {
      localStorage.removeItem(CITY_KEY);
      return DEFAULT_CITY;
    }
    if (saved && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude)) return saved;
  } catch (error) {
    // A browser with storage switched off still gets the default city.
  }
  return DEFAULT_CITY;
}

/** Is there a city in this browser’s storage right now? */
function cityIsSaved() {
  try {
    return Boolean(localStorage.getItem(CITY_KEY));
  } catch (error) {
    return false;
  }
}

function forgetCity() {
  try {
    localStorage.removeItem(CITY_KEY);
  } catch (error) {
    // Nothing to forget if it could not be written in the first place.
  }
}

function saveCity(city) {
  try {
    localStorage.setItem(CITY_KEY, JSON.stringify(city));
  } catch (error) {
    // Nothing to do: the choice just will not be remembered.
  }
}

async function geocode(name) {
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`lookup failed: ${response.status}`);
  const data = await response.json();
  const place = data.results?.[0];
  if (!place) throw new Error('no place by that name');
  return {
    name: [place.name, place.country_code].filter(Boolean).join(', '),
    latitude: place.latitude,
    longitude: place.longitude,
    height: place.elevation ?? 0,
  };
}

let elementSet = null;

async function lastElementSet() {
  if (elementSet) return elementSet;
  const response = await fetch(TLE_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`element set unavailable: ${response.status}`);
  elementSet = parseTle(await response.json());
  return elementSet;
}

/** Everything the block needs, computed off the main thread’s critical path. */
async function passFor(city) {
  const tle = await lastElementSet();
  const passes = findPassesCached(tle, city, { days: SEARCH_DAYS, minElevation: 10 });
  return {
    tle,
    city,
    passes,
    visible: passes.filter((pass) => pass.visible),
  };
}

export function mountPasses(root) {
  if (!root) return;

  let city = readCity();

  const heading = el('h2', 'passes-title', 'When can I see it?');
  const when = el('p', 'passes-when', 'Working out the next pass...');
  // The answer is the live region, not the whole block. Announcing the section
  // read out the working-out, the place controls and the basis note as well,
  // every time a city changed.
  when.setAttribute('aria-live', 'polite');
  // The answer past the window, when the window has none.
  const further = el('p', 'passes-further');
  further.hidden = true;
  // Which way to look first and which way it leaves: the highest point alone
  // does not tell a reader standing outside where to face at the start.
  const path = el('p', 'passes-path');
  path.hidden = true;
  // The drawing of the sky, under the sentence that says it in words.
  const sky = el('div', 'passes-sky-wrap');
  sky.hidden = true;
  const skyNote = el('p', 'passes-sky-note', 'Looking up: the outer ring is the horizon, the dashed one is 30° up, the dot is the highest point, the arrow is the way it travels.');
  skyNote.hidden = true;
  const where = el('p', 'passes-where');
  // Said once, next to the control that changes it: the city on this page is
  // not the visitor’s unless they chose it, and the strip at the top of the
  // page names it without being able to say why.
  const cityNote = el('p', 'passes-where passes-default');
  cityNote.hidden = true;
  const change = el('button', 'link-btn', 'Change city');
  change.type = 'button';
  // A pass is only visible from somewhere, so the picture says where.
  // The pass picture is the thing this block is for, so it is a real button:
  // bigger, glass, the same craft as the rest of the page.
  const picture = el('button', 'track-btn primary pass-action', 'Save this pass as a picture');
  picture.type = 'button';
  picture.hidden = true;
  const form = el('form', 'city-form');
  form.hidden = true;
  const input = el('input', 'city-input');
  input.type = 'text';
  input.name = 'city';
  input.placeholder = 'A city';
  input.setAttribute('aria-label', 'City to work out passes for');
  const find = el('button', 'track-btn pass-action', 'Find it');
  find.type = 'submit';
  const locate = el('button', 'track-btn pass-action', 'Use my location');
  locate.type = 'button';
  // What typing a city actually does, said where the typing happens.
  const formNote = el(
    'p',
    'passes-privacy',
    'Typing a city sends that name to Open-Meteo, a public geocoder, to find its coordinates. The city you settle on is kept in this browser so the page opens where you left it.'
  );
  form.append(input, find, locate, formNote);

  // What the location button actually does, said where the button is.
  const locateNote = el(
    'p',
    'passes-privacy',
    'Your own location is read by this browser, used here to work out the pass, and not kept unless you choose to keep it.'
  );
  const keepLocation = el('button', 'link-btn', 'Keep this location on this device');
  keepLocation.type = 'button';
  keepLocation.hidden = true;

  // The note is about the "Use my location" button, which is inside the form.
  // It used to sit on the page from the first paint, explaining a button nobody
  // could see, which read as if the page had already taken a location. It
  // arrives with the form, and stays once a location has actually been read.
  let locationTouched = false;
  const syncLocateNote = () => {
    locateNote.hidden = !(locationTouched || !form.hidden);
  };

  // Forget what was saved, and go back to the default city.
  const forget = el('button', 'link-btn passes-forget', 'Forget this place');
  forget.type = 'button';
  // Nothing to forget when the place came from a link: nothing was stored.
  forget.hidden = city.fromLink === true || !cityIsSaved();
  // If what is saved is the visitor’s own location, the control says so.
  if (city.fromDevice === true) forget.textContent = 'Forget my location';

  // A pass weeks out is a prediction that moves, so the block has to offer the
  // one thing that makes coming back easy: a link that names this place. The
  // sentence above it says which day is worth coming back on.
  const recheck = el('p', 'passes-recheck');
  recheck.hidden = true;
  const copyLink = el('button', 'link-btn', 'Copy a link to this place');
  copyLink.type = 'button';
  const linkNote = el('p', 'passes-link-note');
  linkNote.hidden = true;

  const basis = el('details', 'passes-basis');
  basis.append(el('summary', 'how-summary', 'How this is worked out'));
  const basisBody = el('div', 'passes-basis-body');
  basis.append(basisBody);

  // The next few passes, not just the one: someone who misses tonight wants to
  // know whether the week has another chance in it.
  const upcoming = el('ul', 'passes-next');
  upcoming.hidden = true;

  const actions = el('p', 'note-actions');
  actions.append(picture);
  // The two small controls sit on one line under the place, rather than
  // stacking into a column of loose links above the list of passes.
  const links = el('p', 'passes-links');
  links.append(change, forget, copyLink);
  root.append(
    heading,
    when,
    path,
    sky,
    skyNote,
    further,
    where,
    cityNote,
    recheck,
    links,
    linkNote,
    // The picture saves the next pass, so it sits with it: under three other
    // passes it read as though it saved the list.
    actions,
    upcoming,
    form,
    locateNote,
    keepLocation,
    basis
  );
  where.textContent = `Over ${city.name}.`;
  syncLocateNote();

  // The control names what it will put in the link, so the scope of the copy is
  // on screen before the press rather than in the note afterwards.
  const labelForCopy = () => {
    const { place, derived } = linkPlace(city);
    if (derived) return place ? `Copy a link to ${place.name}, the nearest city` : 'No link from your location';
    return 'Copy a link to this place';
  };

  const setBusy = (busy) => {
    find.disabled = busy;
    locate.disabled = busy;
    change.disabled = busy;
  };

  let current = null;

  const render = (result) => {
    const { tle, passes, visible } = result;
    const next = visible[0] ?? null;
    const hours = ageHours(tle);
    current = next ? { city: result.city, pass: next, hours, epoch: tle.epoch } : null;
    picture.hidden = !current;

    if (!next) {
      // "No visible pass" on its own reads as a broken page. It is the rule
      // being right: every pass in the window falls either in daylight or while
      // the station is in the Earth’s shadow, and neither can be seen.
      // The strip above says the count and stops; the reason belongs here, once.
      when.textContent = `${passes.length} pass${passes.length === 1 ? '' : 'es'} cross ${
        result.city.name
      } in the next ${SEARCH_DAYS_WORD} days. None of them can be seen: each falls in daylight, or while the station is in the Earth’s shadow.`;
      when.classList.add('passes-none');
    } else {
      when.classList.remove('passes-none');
      const facing = compass(next.peakAzimuth);
      const clock = shownWindow(next);
      when.replaceChildren(
        document.createTextNode(`${dateWords(clock.start)}, ${timeRange(clock.start, clock.end)}. `),
        el(
          'span',
          'passes-soft',
          `${next.maxElevation}° high, ${duration(clock.seconds)} long, ${daysAway(next)}${facing ? `, highest in the ${facing}` : ''}.`
        )
      );
    }

    // A pass close to now is worth trusting to the minute; one a week out is
    // not, and the block should say which day is worth coming back on rather
    // than leaving the visitor to guess. Under three days the time has stopped
    // moving enough for the sentence to be noise.
    // The way it crosses the sky, from the same element set as the time.
    const rise = next ? compass(next.riseAzimuth) : null;
    const sets = next ? compass(next.setAzimuth) : null;
    // How much of the pass is worth standing outside for: the part above 30°,
    // from the same track the chart is drawn from. Computed here because both
    // the sentence and the drawing's description count it.
    const high = next ? timeAbove(next) : null;
    if (rise && sets) {
      const above = high ? ` About ${duration(high)} of it is above 30°.` : '';
      path.hidden = false;
      path.textContent = `It comes up in the ${rise} and goes down in the ${sets}.${above}`;
    } else {
      path.hidden = true;
      path.textContent = '';
    }

    // The shape of the pass, when the finder recorded enough of it to draw.
    const drawable = next && Array.isArray(next.track) && next.track.length >= 3;
    sky.hidden = !drawable;
    skyNote.hidden = !drawable;
    if (drawable) {
      const chart = skyChart(next);
      chart.setAttribute(
        'aria-label',
        `The sky looking up over ${result.city.name}: the pass comes up in the ${rise}, reaches ${next.maxElevation}° in the ${
          compass(next.peakAzimuth) ?? 'sky'
        }${high ? `, is above 30° for about ${duration(high)}` : ''} and goes down in the ${sets}.`
      );
      sky.replaceChildren(chart);
    } else {
      sky.replaceChildren();
    }

    const recheckText = next ? recheckWords(next) : '';
    recheck.hidden = !recheckText;
    recheck.textContent = recheckText;

    // The rest of the visible passes, each on one line, in the same shape as
    // the first so they can be compared at a glance.
    const later = visible.slice(1, 4);
    if (later.length) {
      upcoming.replaceChildren(
        el('li', 'passes-next-head', 'Also visible from there:'),
        ...later.map((pass) => {
          const facing = compass(pass.peakAzimuth);
          const clock = shownWindow(pass);
          return el(
            'li',
            'passes-next-row',
            // The same shape as the pass above it, including how long it lasts:
            // the list is there to be compared, and a row without the duration
            // cannot be compared on the thing that decides whether it is worth
            // going out for.
            // The same label as the pass above it: a bare "north-east" next to
            // "highest in the east" leaves the reader to work out what the
            // direction in the row is the direction of.
            `${dateWords(clock.start)}, ${timeRange(clock.start, clock.end)}, ${pass.maxElevation}° high, ${duration(clock.seconds)} long${facing ? `, highest in the ${facing}` : ''}, ${daysAway(pass)}`
          );
        })
      );
      // The list is three rows and the working-out counts more than that, so a
      // closing line says how many are not shown rather than leaving two counts
      // on one screen to contradict each other. Under the rows, because a
      // heading that says it too wraps into two lines of shouting capitals.
      const more = visible.length - later.length - 1;
      if (more > 0) {
        upcoming.append(el('li', 'passes-next-more', `and ${more} more in the next ${SEARCH_DAYS_WORD} days.`));
      }
      upcoming.hidden = false;
    } else {
      upcoming.hidden = true;
      upcoming.replaceChildren();
    }

    // The city, when the sentence above does not already name it. With nothing
    // visible that sentence says "26 passes cross Bengaluru...", so this line
    // made the same screen say the city three times in four lines.
    where.textContent = `Over ${result.city.name}.`;
    // Hidden when the sentence above already names the city, which is when
    // nothing is visible: `next` is the pass, so the line shows only when there
    // is one. This was the other way round, which hid the line in the one case
    // it was kept for.
    where.hidden = !next;
    // One screen, one place: when the block is showing a place that is not in
    // storage, the strip has no way to know about it, so it is told here.
    if (result.city.fromLink === true || result.city.fromDevice === true) {
      window.dispatchEvent(new CustomEvent('voc:place', { detail: { place: result.city } }));
    }

    const chosen = cityIsSaved();
    if (result.city.fromLink === true) {
      // Said plainly, because the visitor did not choose this place: it came
      // with the link. And nothing about it is stored, which is the promise
      // the rest of this block keeps.
      cityNote.hidden = false;
      // The line above already names the place, so this one does not say it
      // again: it says where the place came from, which is the new fact.
      cityNote.textContent = 'This place came from the link you opened. Nothing about it is saved in this browser.';
    } else {
      // The note is about the city the page starts with, so it is only true when
      // that is the city on screen. A place read from the device is not the
      // default one, and saying "your location is the city this page starts
      // with" was exactly the kind of sentence this block should never print.
      const isDefault = !chosen && result.city.fromDevice !== true;
      cityNote.hidden = !isDefault;
      cityNote.textContent = isDefault
        ? `${result.city.name} is the city this page starts with. Change it if you are somewhere else.`
        : '';
    }

    // The day the orbit was written down, not how long ago the page loaded:
    // "33 hours ago" moves every time the block is rebuilt, and the day is the
    // thing a reader can check against the published element set.
    const ageText = `written down on ${dayWords(tle.epoch)}, ${elementAge(hours)}`;

    basisBody.replaceChildren(
      el(
        'p',
        'passes-note',
        `This is a prediction, not a reading. It comes from the last published orbit of the station - an element set ${ageText} - pushed forward with SGP4, the same maths tracking services use. The element set is published by Where the ISS at?, which takes it from US Space Force tracking.`
      ),
      el(
        'p',
        'passes-note',
        `A pass counts here when the station is at least 10° above the horizon from ${result.city.name} (${result.city.latitude.toFixed(
          2
        )}°, ${result.city.longitude.toFixed(2)}°), the station is in sunlight, and the sky there is darker than civil twilight. ${passes.length} passes in the next ${SEARCH_DAYS_WORD} days, ${
          visible.length === 0 ? 'none of them' : `${visible.length} of them`
        } visible.`
      ),
      el(
        'p',
        'passes-note',
        `Accuracy is a few seconds close to now and a few minutes at ten days out; the look past ten days is in one-minute steps, so it is rougher still. The bigger reason a date weeks out moves is that the station is reboosted from time to time, which shifts every pass after the reboost. The orbit comes from Where the ISS at?, the city name from Open-Meteo when you type one, and the city itself is kept in this browser only - a city that came from a link is in the link, not in this browser.`
      )
    );

    return { city: result.city, noVisible: !next };
  };

  // Look past the window for the first pass that can actually be seen. Coarser
  // steps than the window itself: enough to find the night, not enough to claim
  // a second-accurate time, which is what the sentence says.
  let furtherToken = 0;
  async function lookFurther(place) {
    const token = ++furtherToken;
    further.hidden = false;
    further.textContent = 'Looking further ahead...';
    try {
      const tle = await lastElementSet();
      const later = findPassesCached(tle, place, {
        days: LOOK_AHEAD_DAYS,
        minElevation: 10,
        stepSeconds: LOOK_AHEAD_STEP_SECONDS,
      });
      if (token !== furtherToken) return;
      const first = later.find((pass) => pass.visible) ?? null;
      if (!first) {
        // The window is written in words everywhere else on this page, so forty is
        // not written as 40 here.
        further.textContent = `Nothing visible from ${place.name} in the next ${
          LOOK_AHEAD_DAYS === 40 ? 'forty' : LOOK_AHEAD_DAYS
        } days either.`;
        return;
      }
      const facing = compass(first.peakAzimuth);
      const firstClock = shownWindow(first);
      further.replaceChildren(
        document.createTextNode(
          `The first one you could see is ${dateWords(firstClock.start)}, ${timeRange(firstClock.start, firstClock.end)}, ${daysAway(first)}. `
        ),
        el(
          'span',
          'passes-soft',
          // A date this far out is not only coarser: the orbit itself moves.
          // Saying which orbit and how old it is gives the reader the reason
          // without a made-up margin of error.
          `${first.maxElevation}° high${facing ? `, highest in the ${facing}` : ''}. Treat it as tentative: the orbit it comes from was written down on ${dayWords(tle.epoch)}, ${elementAge(ageHours(tle))}, and the station is reboosted now and then, which moves every pass after it. ${recheckWords(first)}`
        )
      );
    } catch (error) {
      if (token !== furtherToken) return;
      further.textContent = 'Could not look past the next ten days just now.';
      console.error(error);
    }
  }

  const load = async () => {
    setBusy(true);
    furtherToken += 1;
    further.hidden = true;
    further.replaceChildren();
    // A copied link is about the city it was copied for, so it goes with the
    // city: the note and the label start clean on every load.
    linkNote.hidden = true;
    linkNote.replaceChildren();
    copyLink.textContent = labelForCopy();
    when.classList.remove('passes-none');
    when.textContent = 'Working out the next pass...';
    try {
      const result = render(await passFor(city));
      // Only when there is nothing to see, and only on a page that is showing
      // this block: a kept moment hides it, and a search nobody can read is
      // just battery.
      if (result?.noVisible && !root.hidden && root.offsetParent !== null) {
        lookFurther(result.city);
      }
    } catch (error) {
      when.textContent = 'Could not work out the next pass just now.';
      basisBody.replaceChildren(
        el('p', 'passes-note', 'The orbit data could not be fetched, so nothing is shown rather than a guess.')
      );
      console.error(error);
    } finally {
      setBusy(false);
    }
  };

  picture.addEventListener('click', async () => {
    if (!current) return;
    picture.disabled = true;
    const label = picture.textContent;
    picture.textContent = 'Drawing...';
    try {
      const blob = await passPosterBlob({
        city: current.city,
        pass: current.pass,
        elementAgeHours: current.hours,
        elementDate: current.epoch,
      });
      const url = URL.createObjectURL(blob);
      const link = el('a');
      link.href = url;
      // The pass date as the reader’s own calendar shows it, not the UTC one.
      const day = current.pass.start;
      const stamp = [
        day.getFullYear(),
        String(day.getMonth() + 1).padStart(2, '0'),
        String(day.getDate()).padStart(2, '0'),
      ].join('-');
      link.download = `pass-over-${current.city.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${stamp}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      picture.textContent = 'Saved';
    } catch (error) {
      picture.textContent = 'Could not draw it';
      console.error(error);
    } finally {
      picture.disabled = false;
      setTimeout(() => {
        picture.textContent = label;
      }, 4000);
    }
  });

  copyLink.addEventListener('click', async () => {
    // The place, and only the place: opening this link works the passes out
    // again from the orbit that is published on the day it is opened, which is
    // the whole reason to keep it.
    const { place, derived, km } = linkPlace(city);
    linkNote.hidden = false;
    if (!place) {
      copyLink.textContent = 'No link from your location';
      linkNote.textContent =
        'There is no city near enough to name in a link, and this page does not put your own coordinates in one. Type a city name to get a link.';
      return;
    }
    const href = `${location.origin}${location.pathname}${location.search}#${encodeWhere(place)}`;
    try {
      await navigator.clipboard.writeText(href);
      copyLink.textContent = 'Link copied';
      // The address bar keeps the place too, so a bookmark made right now is
      // the same link without the clipboard.
      history.replaceState(null, '', href.slice(location.origin.length));
      linkNote.textContent = derived
        ? `The link carries ${place.name}, the nearest big city to your location (${km} km away), not your coordinates. Open it nearer the day and the pass is worked out again for that city.`
        : `Anyone who opens it sees the passes over ${place.name}, worked out again from the orbit published that day.`;
      setTimeout(() => {
        copyLink.textContent = labelForCopy();
      }, 4000);
    } catch (error) {
      // Same fallback as the moment link: hand it over in a field rather than
      // pretending the button copied something.
      console.warn('Could not copy the link', error);
      copyLink.textContent = 'Copy the link below';
      // The field carries the same link the clipboard would have had, and the
      // note says what is in it before the reader copies it by hand.
      linkNote.replaceChildren(
        document.createTextNode(
          derived
            ? `This browser would not let the page copy it. The link below carries ${place.name}, the nearest big city to your location (${km} km away), not your coordinates. Tap it to select it, then copy:`
            : 'This browser would not let the page copy it. Tap the link to select it, then copy:'
        ),
        copyField(href)
      );
    }
  });

  change.addEventListener('click', () => {
    form.hidden = !form.hidden;
    syncLocateNote();
    if (!form.hidden) input.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    setBusy(true);
    when.textContent = `Looking for ${name}...`;
    try {
      city = await geocode(name);
      saveCity(city);
      forget.textContent = 'Forget this place';
      forget.hidden = !cityIsSaved();
      await load();
    } catch (error) {
      // The block keeps the city it had, so it has to say so: an error line
      // over "Over Bengaluru." reads as if the page had switched to nowhere.
      when.textContent = `Could not find a place called ${name}. Still showing ${city.name}. Try a nearby town or city.`;
      setBusy(false);
    }
  });

  locate.addEventListener('click', () => {
    if (!navigator.geolocation) {
      when.textContent = 'This browser will not share a location. A city name works just as well.';
      return;
    }
    setBusy(true);
    locationTouched = true;
    syncLocateNote();
    when.textContent = 'Asking for your location...';
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        city = {
          name: 'your location',
          latitude: Number(position.coords.latitude.toFixed(3)),
          longitude: Number(position.coords.longitude.toFixed(3)),
          height: position.coords.altitude ?? 0,
          fromDevice: true,
        };
        // Not saved here. The button below is the only way this location stays
        // on the device, and it is a choice the visitor makes with a tap.
        keepLocation.hidden = false;
        await load();
      },
      () => {
        when.textContent = 'No location shared. A city name works just as well.';
        setBusy(false);
      },
      { maximumAge: 600000, timeout: 10000 }
    );
  });

  keepLocation.addEventListener('click', () => {
    if (city.fromDevice !== true) return;
    // The one place a device location is written to storage, and only because
    // this button was pressed.
    city = { ...city, kept: true };
    saveCity(city);
    forget.textContent = 'Forget my location';
    forget.hidden = !cityIsSaved();
    keepLocation.hidden = true;
    // Kept or not, this place is still the device's, so the link still names
    // the nearest city rather than the coordinates.
    copyLink.textContent = labelForCopy();
    locateNote.textContent = 'Kept in this browser only. Forget my location removes it.';
  });

  forget.addEventListener('click', () => {
    forgetCity();
    city = DEFAULT_CITY;
    forget.hidden = true;
    keepLocation.hidden = true;
    locationTouched = false;
    syncLocateNote();
    locateNote.textContent =
      'Your own location is read by this browser, used here to work out the pass, and not kept unless you choose to keep it.';
    copyLink.textContent = labelForCopy();
    load();
  });

  // Let the page paint before the maths starts.
  setTimeout(load, 60);
}
