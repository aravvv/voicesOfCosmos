// The lap, as the spine of the page: one orbit of the station, always on screen.
//
// The strip is the lap the station is in right now, drawn from the element set:
// warm where the station is in sunlight, dim where the Earth is between it and
// the Sun, a head that is where the station is at this second, and the next
// visible pass marked on it when that pass falls inside this lap.
//
// Everything else on the page is a point on this line: the reading is where the
// head is, the diary is that point's page, the music is that point's sound.

import { lapAt, nextLightChange } from './lap.js';
import { fetchElementSet, findPassesCached } from './passes.js';
import { decodeWhere } from './cosmos.js';

const CITY_KEY = 'voc.city';
const DEFAULT_CITY = { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946, height: 920 };
const PASS_REFRESH_MS = 15 * 60 * 1000;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};


function readCity() {
  // The strip and the pass block have to agree about the city. A link that
  // names one is the newest thing the visitor said, so it comes first here too;
  // without this the strip called a linked city "default city" over a block
  // that was working out passes for it.
  const linked = decodeWhere(typeof location === 'undefined' ? '' : location.hash);
  if (linked) return { ...linked, chosen: true };
  try {
    const saved = JSON.parse(localStorage.getItem(CITY_KEY) || 'null');
    if (saved && Number.isFinite(saved.latitude)) return { ...saved, chosen: true };
  } catch (error) {
    // Storage off: the default city still works.
  }
  // `chosen` is false for the city the page starts with, which a visitor never
  // picked: the line that names it has to say so, or the first thing they read
  // is passes over a place they have nothing to do with.
  return { ...DEFAULT_CITY, chosen: false };
}

function minutesFromNow(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes <= 0) return 'now';
  if (minutes === 1) return 'in a minute';
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `in ${hours} h ${rest} min` : `in ${hours} h`;
}

/**
 * How far off a pass is, in the words someone would use. Under a day it counts
 * down in hours and minutes, because that is the part that is moving; beyond
 * that the day itself is the useful thing.
 */
export function passWords(start, now = Date.now()) {
  const seconds = Math.round((new Date(start).getTime() - now) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds <= 0) return 'now';
  if (seconds < 90) return 'in a minute';
  const minutes = Math.round(seconds / 60);
  // Each number stays with its unit, so "12 h 31 min" can never become
  // "in 12 h 31" with a lonely "min" on the next line.
  const NBSP = '\u00a0';
  if (minutes < 60) return `in ${minutes}${NBSP}min`;
  if (seconds < 86400) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `in ${hours}${NBSP}h ${rest}${NBSP}min` : `in ${hours}${NBSP}h`;
  }
  // Counted in calendar days, the way the pass block counts them: 6.2 days of
  // hours rounded to 6 while the block, looking at the same pass, said 7.
  const dayOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((dayOf(new Date(start)) - dayOf(new Date(now))) / 86400000);
  if (days <= 1) return 'tomorrow';
  // The pass block calls the same number "6 days away", and the two lines sit on
  // one screen: one count, one phrase.
  return `${days}${NBSP}days away`;
}

export function mountSpine(root, { at = null } = {}) {
  if (!root) return { update() {} };
  // A kept moment is a point in the past, so its strip is that point: the lap
  // the station was in, the head where it was, and no countdown, because a
  // countdown to a moment that has already happened is not a fact about now.
  const frozen = Number.isFinite(at) ? at : null;
  const nowMs = () => (frozen ?? Date.now());

  // The strip is a picture of the lap, and its description changes as the
  // station moves. `aria-label` on a plain div is not exposed to anything, so
  // the label went nowhere while the section around it carried a fixed one; the
  // strip is an image now and the label lives on it.
  const strip = el('div', 'spine-strip');
  strip.setAttribute('role', 'img');
  const head = el('span', 'spine-head');
  const passMark = el('span', 'spine-pass');
  const nowLine = el('span', 'spine-now', 'Reading the orbit...');
  const passLine = el('span', 'spine-next');
  const line = el('p', 'spine-line');
  line.append(nowLine, passLine);
  root.append(strip, line);

  // The strip names the next pass, and the block that answers "when can I see
  // it?" is below the card, the facts and the photographs on a phone. The line
  // is the signpost, so it is one: a tap or a keyboard press goes there.
  const goToPasses = () => {
    const block = document.getElementById('passes');
    if (!block) return;
    block.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Focus, so a keyboard or a screen reader lands where the eye does.
    if (!block.hasAttribute('tabindex')) block.setAttribute('tabindex', '-1');
    block.focus({ preventScroll: true });
  };
  // It is only a link while it has a pass in it. In a kept moment the line is
  // empty, and an empty span with a role and a tab stop is a link a keyboard
  // reader lands on and hears nothing from.
  const signpost = (on) => {
    if (on) {
      passLine.tabIndex = 0;
      passLine.setAttribute('role', 'link');
      passLine.setAttribute('aria-label', 'When can I see it: go to the pass finder');
    } else {
      passLine.removeAttribute('tabindex');
      passLine.removeAttribute('role');
      passLine.removeAttribute('aria-label');
    }
  };
  signpost(false);
  passLine.addEventListener('click', goToPasses);
  passLine.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    goToPasses();
  });

  let tle = null;
  let lap = null;
  let nextPass = null;
  let passTotal = 0;
  let passCity = readCity();
  let passCheckedAt = 0;

  const drawBands = () => {
    strip.querySelectorAll('.spine-band').forEach((band) => band.remove());
    if (!lap) return;
    for (const band of lap.bands) {
      const width = ((band.to - band.from) / lap.totalSeconds) * 100;
      const node = el('span', band.lit ? 'spine-band lit' : 'spine-band dark');
      node.style.width = `${width}%`;
      node.title = band.lit ? 'in sunlight' : "in the Earth's shadow";
      strip.append(node);
    }
    strip.append(head, passMark);
  };

  const drawHead = () => {
    if (!lap) return;
    const seconds = (nowMs() - lap.start.getTime()) / 1000;
    if (seconds > lap.totalSeconds && !frozen) {
      // A new lap has begun: redraw rather than let the head run off the end.
      lap = lapAt(tle, new Date());
      drawBands();
    }
    const phase = Math.min(1, Math.max(0, seconds / lap.totalSeconds));
    head.style.left = `${phase * 100}%`;

    // What the head is standing in, and when that changes.
    const elapsed = Math.max(0, Math.min(lap.totalSeconds, (nowMs() - lap.start.getTime()) / 1000));
    const band = lap.bands.find((candidate) => elapsed >= candidate.from && elapsed <= candidate.to) ?? lap.bands[0];
    const where = band && band.lit ? 'In sunlight' : "In the Earth's shadow";
    if (frozen) {
      // The moment's own lap, stated as a place on the lap rather than as a
      // countdown: nothing in a kept moment is counting.
      nowLine.textContent = `${where} at this moment`;
      strip.setAttribute(
        'aria-label',
        `One orbit of the station, ${Math.round(lap.periodMinutes)} minutes, at the moment in the link. ${nowLine.textContent}.`
      );
      return;
    }
    const change = nextLightChange(lap, new Date());
    // Both halves of this line are about the station, not about the ground: it
    // is in shadow now, and the shadow ends in 43 minutes. Written as a change
    // with a verb, because "in the Earth's shadow · daylight now" reads as a
    // contradiction when it means sunlight starts now. The ground below is a
    // different fact and it is stated in the card, not here.
    const starts = change
      ? `${change.lit ? 'sunlight' : 'the shadow'} starts ${minutesFromNow(change.seconds)}`
      : '';
    // "Until the lap ends" says nothing a visitor can use: they do not know
    // when the lap ends, and the strip is the only thing on the page that knows.
    const left = minutesFromNow(lap.totalSeconds - elapsed);
    nowLine.textContent = starts ? `${where} · ${starts}` : `${where} until the lap ends, ${left}`;
    // The same sentence a reader sees, so the spoken description cannot drift
    // from the drawn one.
    strip.setAttribute(
      'aria-label',
      `One orbit of the station, ${Math.round(lap.periodMinutes)} minutes. ${nowLine.textContent}.`
    );
  };

  // The pass is getting closer, so the line that names it is allowed to say so.
  // Half a minute is enough for a number measured in minutes, and it stops once
  // the pass is far enough away that the day is the useful unit.
  let passTimer = 0;

  // The clock time stays where it is; only the countdown after it changes, and
  // it moves whole rather than splitting a number from its unit.
  const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
  const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long' });
  const writePassLine = () => {
    // A weekday alone is ambiguous once the pass is not today: "Wed 6:33 AM"
    // six days out reads as this Wednesday. The day and the month join it, in
    // the same order the pass block uses.
    const at = nextPass.start;
    const dayOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const daysAway = Math.round((dayOf(at) - dayOf(new Date())) / 86400000);
    const clock = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    // The year joins it when the pass is not in this one, the way the pass block
    // names it: on 27 December a pass on 4 January is next year.
    const year = at.getFullYear() === new Date().getFullYear() ? '' : ` ${at.getFullYear()}`;
    const when =
      daysAway > 1
        ? `${weekdayFormat.format(at)} ${at.getDate()} ${monthFormat.format(at)}${year}, ${clock}`
        : `${weekdayFormat.format(at)} ${clock}`;
    passLine.textContent = `Next visible pass over ${passCity.name}${passCity.chosen ? '' : ' (default city)'}: ${when}, `;
    const tail = document.createElement('span');
    tail.className = 'pass-count';
    tail.textContent = passWords(nextPass.start);
    passLine.append(tail);
    signpost(true);
  };

  const tickPass = () => {
    if (!nextPass) return;
    writePassLine();
  };
  function startPassClock() {
    clearInterval(passTimer);
    if (!nextPass) return;
    if (nextPass.start.getTime() - Date.now() > 86400000) return;
    passTimer = setInterval(tickPass, 30000);
  }

  const drawPass = () => {
    if (frozen) {
      // A pass that has already happened is not a pass you can go and watch.
      passMark.hidden = true;
      passLine.textContent = '';
      signpost(false);
      return;
    }
    if (!nextPass) {
      passMark.hidden = true;
      passLine.textContent = passCity.name
        ? `${passTotal} pass${passTotal === 1 ? '' : 'es'} over ${passCity.name}${passCity.chosen ? '' : ' (default city)'} in the next ten days, none you could see.`
        : '';
      // "None you could see" is still worth going to the block for: the block
      // says which passes cross and why none of them can be seen.
      signpost(Boolean(passCity.name));
      return;
    }
    // The pass is getting closer, so this one line is allowed to say so.
    writePassLine();
    startPassClock();

    // Mark it on the strip only when it falls inside this lap; otherwise the
    // strip would be claiming a pass it does not show.
    const offset = (nextPass.start.getTime() - lap.start.getTime()) / 1000;
    const inside = lap && offset >= 0 && offset <= lap.totalSeconds;
    passMark.hidden = false;
    passMark.classList.toggle('off', !inside);
    passMark.style.left = inside ? `${(offset / lap.totalSeconds) * 100}%` : '100%';
    passMark.title = inside
      ? `visible pass over ${passCity.name}, ${when}`
      : `beyond this lap: visible pass over ${passCity.name}, ${when}`;
  };

  const refreshPass = async () => {
    if (!tle) return;
    if (Date.now() - passCheckedAt < PASS_REFRESH_MS && nextPass) return;
    // A place the block settled on without storing it outranks what storage
    // says: the visitor is looking at that place right now.
    passCity = followed ? { ...followed, chosen: true } : readCity();
    const passes = findPassesCached(tle, passCity, { days: 10, minElevation: 10 });
    nextPass = passes.find((pass) => pass.visible) ?? null;
    passTotal = passes.length;
    passCheckedAt = Date.now();
    drawPass();
  };

  // The pass block is the thing that knows which place the visitor is asking
  // about, and it can change without anything being written to storage: a
  // device location used once, or a city a link named. The strip follows it, so
  // one screen cannot name two different places.
  let followed = null;
  const applyFollowed = () => {
    if (!followed || !tle) return;
    if (passCity.name === followed.name && passCity.latitude === followed.latitude) return;
    passCity = { ...followed, chosen: true };
    const passes = findPassesCached(tle, passCity, { days: 10, minElevation: 10 });
    nextPass = passes.find((pass) => pass.visible) ?? null;
    passTotal = passes.length;
    passCheckedAt = Date.now();
    drawPass();
  };
  window.addEventListener('voc:place', (event) => {
    const place = event?.detail?.place;
    if (!place || !Number.isFinite(place.latitude)) return;
    followed = place;
    // The strip may not have its orbit yet when the block settles on a place;
    // start() applies whatever arrived while it was waiting.
    applyFollowed();
  });

  const start = async () => {
    try {
      tle = await fetchElementSet();
      lap = lapAt(tle, new Date(nowMs()));
      drawBands();
      drawHead();
      await refreshPass();
      drawPass();
      applyFollowed();
    } catch (error) {
      nowLine.textContent = 'The orbit data is not answering, so this line is empty rather than guessed.';
      console.warn('No orbit for the spine', error);
    }
  };

  if (!frozen) setInterval(drawHead, 1000);
  start();

  return {
    update() {
      if (!tle || frozen) return;
      lap = lapAt(tle, new Date());
      drawBands();
      drawHead();
      refreshPass();
    },
  };
}
