// Ask the station where it is, and put the answer on the page.
import {
  regionFor,
  regionPhrase,
  musicFor,
  mappingLine,
  soundReason,
  diaryFor,

  solarLabel,
  sunLine,
  lightNote,
  stationFacts,
  NASA_FACTS_URL,
  encodeMoment,
  decodeMoment,
  greatCircleKm,
  movementWords,
} from './cosmos.js';
import { play, playOrbit, renderWav, renderBuffer, envelope } from './audio.js';
import { orbitChapters, orbitTrack, lapMinutes } from './orbit.js';
import { orbitView } from './orbitview.js';
import { musicRules } from './rules.js';
import { cityLine } from './cities.js';
import { attachGround, dayWords } from './ground.js';
import { fetchPosition, fetchSpaceWeather, provenanceLine } from './feeds.js';
import { postcardBlob } from './postcard.js';
import { mapFor, updateMap, moveMarker, addTrailPoint, clearTrail, zoomMap, resetZoom, markReading } from './map.js';
import { mountPasses } from './passcard.js';
import { stationPhoto, photoImage } from './windowview.js';
import { expandable } from './expand.js';
import { mountSky } from './sky.js';
import { liveSlot } from './liveview.js';
import { photoLibrary } from './photolibrary.js';
import { crewBlock } from './crew.js';
import { mountSpine } from './spine.js';
import { countTo } from './motion.js';
import { dayKey, readEntries, keepEntry, forgetEntries, browserStore, diaryText } from './keepsake.js';

const ISS_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
// NASA’s shared demo key: not a secret, rate limited, and the page copes
// with it being busy.
const NASA_KEY = 'DEMO_KEY';

mountSky();

const ask = document.querySelector('#ask');

// Watching the station for a minute polls faster than the refresh below, so the
// two do not run at the same time.
let refreshTimer = 0;
const REFRESH_MS = 45000;
const askLabel = ask.querySelector('.ask-label');
const story = document.querySelector('#story');
const aside = document.querySelector('#aside');
const stageWords = document.querySelector('.stage-words');
const spineStrip = document.getElementById('spine');
const library = document.querySelector('#library');
const crew = document.querySelector('#crew');
const passes = document.querySelector('#passes');
const keptSlot = document.querySelector('#kept');

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function stampFor(iss, { saved = false } = {}) {
  if (!iss.timestamp) return '';
  const when = new Date(iss.timestamp * 1000);
  // "5:22 AM", not "05:22 AM": the leading zero is a clock-face habit, and a
  // sentence is not a clock face.
  const time = when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // Day then month, the way every fixed date on the page is written ("9
  // September 2026" in the library, "18 December 2026" under the pass block).
  // The reader’s locale gave "December 20" here, so one page had two date
  // orders depending on who was reading it.
  // The year joins it only when it is not this one. A kept moment is the one
  // stamp that can be read a year later, and "Kept at 5:30 PM on 15 December"
  // would leave the reader to guess which December.
  const sameYear = when.getFullYear() === new Date().getFullYear();
  const date = when.toLocaleDateString(
    'en-GB',
    sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' }
  );
  // The time is the reader’s own clock, not the clock at the place the card
  // names. Said, because a moment over the Pacific read in India would
  // otherwise look like a time over the Pacific.
  return `${saved ? 'Kept' : 'Read'} at ${time} on ${date}, your time`;
}

function latitude(value) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? 'N' : 'S'}`;
}

function longitude(value) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? 'E' : 'W'}`;
}

/**
 * The card that answers the question. It keeps its own parts, so a new reading
 * can be dropped into the same card instead of rebuilding it.
 */
let ageTimer = 0;

// The last region the card named. It lives outside the card because the card is
// rebuilt on every reading, and the question "has the station moved somewhere
// else" is about the station, not about this particular card.
let lastRegion = null;

/**
 * The day a saved file belongs to: the reading’s own day, not the day it was
 * opened. A picture of a moment from Tuesday, saved on Friday, is a picture of
 * Tuesday, and the name is the only thing about it that says so.
 */
function fileDay(iss) {
  const when = iss && iss.timestamp ? new Date(iss.timestamp * 1000) : new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
}

/** How old the reading is, counting, so a stale card cannot look fresh. */
function startAge(node, timestamp) {
  clearInterval(ageTimer);
  const started = timestamp ? timestamp * 1000 : Date.now();
  const tick = () => {
    const seconds = Math.max(0, Math.round((Date.now() - started) / 1000));
    if (seconds < 5) node.textContent = 'just now';
    else if (seconds < 90) node.textContent = `${seconds} s ago`;
    else if (seconds < 5400) node.textContent = `${Math.round(seconds / 60)} min ago`;
    else node.textContent = `${Math.round(seconds / 3600)} h ago`;
  };
  tick();
  ageTimer = setInterval(tick, 1000);
}

function positionCard(iss, solar, { saved = false } = {}) {
  const card = el('article', 'card');
  card.append(el('p', 'kicker', saved ? 'As it was' : 'Right now'));

  const big = el('p', 'big');
  // One line under the region name: the city, always with how far away it is,
  // so "near" never means "somewhere in the same country".
  const near = el('p', 'near-line');
  const map = mapFor(iss.latitude, iss.longitude, iss.timestamp);
  const sub = el('p', 'sub');
  const stamp = el('p', 'stamp');
  const age = el('span', 'stamp-age');
  // Which link in the chain answered, when it was not the first one.
  const provenance = el('p', 'provenance');
  provenance.hidden = true;
  const sunline = el('p', 'sun-line');
  const sunSplit = el('p', 'sun-split');

  const facts = el('dl', 'facts');
  const fact = (label) => {
    const row = el('div', 'fact');
    const value = el('dd');
    row.append(el('dt', null, label), value);
    facts.append(row);
    return value;
  };
  const height = fact('Height');
  const speed = fact('Speed');
  const light = fact('Light');
  const sun = fact('Space weather');
  // The light is a state, not a number, and it used to share a row with the
  // count. With the count on its own line the light was left alone in half a
  // row, so it takes the width too: two numbers side by side, then two states
  // one under the other.
  light.parentElement.classList.add('fact-wide');

  const sunLabel = solarLabel(solar);
  sun.textContent = sunLabel.value;
  // This row is a count with the name of who counted it, not a number with a
  // unit. In half the card it broke into three lines and left the grid looking
  // broken, so it takes the whole width.
  sun.parentElement.classList.add('fact-wide');
  const feedNote = el('p', 'feed-note', sunLabel.note);
  feedNote.hidden = !sunLabel.note;

  // One line, because a second marker on the map reads as a second station
  // until something says what it is.
  // The star is where the Sun was overhead at the reading, which in a kept
  // moment is not now. The legend says which of the two it means.
  const legend = el(
    'p',
    'map-legend',
    saved
      ? 'Warm dot: the station. Pale star: the point the sun was straight overhead at this moment. The shaded part of the map was night on the ground.'
      : 'Warm dot: the station. Pale star: the point the sun is straight overhead right now. The shaded part of the map is where it is night on the ground.'
  );
  // The ground itself, when NASA has a picture of it: never called live, always
  // with the day it was taken.
  const groundLine = el('p', 'ground-line');
  groundLine.hidden = true;

  // The map first, at full width, because it answers the question the card was
  // opened for; the photograph after it, because it is what the station saw.
  // Side by side, the shorter column left a hole under the map.
  expandable(map, 'the map');
  // The camera is the card’s headline visual now; the photograph is the extra
  // at the foot of it, where it explains what the station saw on the day the
  // picture was taken rather than competing with what it is seeing now.
  card.append(big, near, map, legend, groundLine, sub, stamp, provenance, sunline, sunSplit, facts, feedNote);
  // The card asks again on its own, so the sentence says that rather than
  // pointing at a button that is not there. In a kept moment there is nothing
  // asking at all, and the sentence says that instead.
  card.append(
    el(
      'p',
      'note',
      saved
        ? 'These are the numbers from that moment. Nothing here is asking the station again.'
        : `The numbers never sit still. This card asks the station again every ${Math.round(
            REFRESH_MS / 1000
          )} seconds, and the dot keeps moving in between.`
    )
  );

  // The two numbers that move between readings travel from the old value to the
  // new one, so a change is something you can see rather than a jump. Everything
  // else changes at once: a coordinate is read, not watched.
  let shown = null;

  const update = (next) => {
    const altitude = Number(next.altitude);
    const velocity = Number(next.velocity);

    const region = regionFor(next.latitude, next.longitude);
    const regionWords = regionPhrase(region);
    big.textContent = `Over ${regionWords}`;
    // The one thing on the card that is allowed to move on its own: the name of
    // where the station is, when the station has moved somewhere else.
    if (lastRegion !== null && lastRegion !== regionWords) {
      big.classList.remove('just-changed');
      void big.offsetWidth;
      big.classList.add('just-changed');
    }
    lastRegion = regionWords;
    near.textContent = cityLine(next.latitude, next.longitude, region);
    updateMap(map, next.latitude, next.longitude, next.timestamp);
    if (shown) markReading(map);
    sub.textContent = `${latitude(next.latitude)}, ${longitude(next.longitude)}`;

    if (shown && Number.isFinite(shown.altitude) && Number.isFinite(shown.velocity)) {
      countTo(height, shown.altitude, altitude, { ms: 650, format: (value) => `${value.toFixed(1)} km` });
      countTo(speed, shown.velocity, velocity, {
        ms: 650,
        format: (value) => `${whole.format(Math.round(value))} km/h`,
      });
    } else {
      height.textContent = `${altitude.toFixed(1)} km`;
      speed.textContent = `${whole.format(velocity)} km/h`;
    }
    shown = { altitude, velocity };

    light.textContent = next.visibility === 'daylight' ? 'in daylight' : 'in the dark';
    stamp.textContent = stampFor(next);
    // The age is a counter, and a counter belongs to a page that is watching
    // something live. In a kept moment the line above already says when it was
    // kept, and "Read at ... 61 s ago" was doing two jobs badly.
    if (saved) {
      age.remove();
    } else {
      // A no-break space on both sides of the dot keeps "· 6 s ago" together:
      // a line that ends on the dot, or splits the number from its unit, reads
      // like two facts rather than one.
      stamp.append('\u00a0·\u00a0', age);
    }
    const chain = provenanceLine(next.source, next.elementAge);
    provenance.textContent = chain;
    provenance.hidden = !chain;
    if (typeof window.__spineUpdate === 'function') window.__spineUpdate();
    if (!saved) startAge(age, next.timestamp);
    sunline.textContent = next.timestamp ? sunLine(next.latitude, next.longitude, next.timestamp) : '';
    // The ground sentence and the station’s own light are two different facts;
    // when they seem to contradict, one line says how both can be true.
    sunSplit.textContent = next.timestamp ? lightNote(next, next.timestamp) : '';
    sunSplit.hidden = !sunSplit.textContent;
  };

  attachGround(map, {
    onNote: (day) => {
      groundLine.textContent = `The ground below: NASA’s true-colour image of ${dayWords(day)}, the newest this page could fetch.`;
      groundLine.hidden = false;
    },
  }).catch(() => {
    // No picture is fine: the drawn map is the fallback and it is not blank.
  });

  update(iss);
  glideCard(map, iss);
  return { card, update, map, mapFoot: groundLine };
}

/**
 * Carry the dot forward between readings, so the map is alive the whole time
 * the page is open instead of only when someone asks it to be. Reduced motion
 * turns the gliding off and leaves the dot where the last reading put it.
 */
let glidingPace = null;
let glideHeld = false;

/** Hold the quiet glide while the live watch is driving the dot itself. */
function holdGlide(on) {
  glideHeld = on;
}

function glideCard(map, first) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  if (reduced) return;
  let from = first;
  let lat = 0;
  let lon = 0;
  let at = Date.now();
  let trailAt = Date.now();
  let seen = first;

  // A new reading sets the pace for the glide: how far it moved, and how long
  // the gap between the two readings actually was.
  const pace = (next) => {
    if (!seen) {
      seen = next;
      from = next;
      at = Date.now();
      return;
    }
    const seconds = Math.max(1, (next.timestamp ?? 0) - (seen.timestamp ?? 0));
    let change = next.longitude - seen.longitude;
    // Over the antimeridian the number wraps; the station did not turn around.
    if (change > 180) change -= 360;
    if (change < -180) change += 360;
    lat = (next.latitude - seen.latitude) / seconds;
    lon = change / seconds;
    from = next;
    seen = next;
    at = Date.now();
  };
  if (glidingPace) window.removeEventListener('voices:reading', glidingPace);
  glidingPace = (event) => pace(event.detail);
  window.addEventListener('voices:reading', glidingPace, { passive: true });

  const step = () => {
    if (glideHeld) {
      requestAnimationFrame(step);
      return;
    }
    const seconds = Math.min((Date.now() - at) / 1000, GLIDE_MAX);
    const here = { latitude: from.latitude + lat * seconds, longitude: from.longitude + lon * seconds };
    moveMarker(map, here.latitude, here.longitude);
    if (Date.now() - trailAt > TRAIL_EVERY) {
      trailAt = Date.now();
      addTrailPoint(map, here.latitude, here.longitude);
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * The station’s position, through the fallback chain: its own feed first, then
 * the orbit data it publishes propagated here, then Celestrak’s copy of the
 * same data. Whatever answers, the reading carries the name of the link it came
 * from, so the card can say it.
 */
async function fetchIss() {
  const { iss, source, elementAge, problems } = await fetchPosition({ warn: console.warn });
  if (problems.length) console.warn('Position chain:', problems);
  return { ...iss, source, elementAge };
}

/** Space weather, NOAA first because it needs no key, then NASA. */
async function fetchSolarEvents() {
  const weather = await fetchSpaceWeather({ apiKey: NASA_KEY, warn: console.warn });
  if (weather.problems.length) console.warn('Space weather chain:', weather.problems);
  return weather;
}

function actionsBlock(state) {
  // No tab bar. There were three things behind it; Listen moved into the page,
  // Pages went with the paper diary it used to hold, and one tab is not a tab
  // bar, so Orbit is a block in the page too. The page is one column that reads
  // top to bottom now, which is the whole point of it.

  const clock = (seconds) => {
    const whole = Math.max(0, Math.floor(seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  };

  let musicPlayer = null;
  let orbitPlayer = null;
  // Assigned once the orbit block exists, so the listen handler can call it.
  let offerOrbitRef = () => {};

  const markTab = () => {};

  // --- Listen ------------------------------------------------------------
  const buildListen = () => {
    const piece = musicFor(state.iss, state.solar?.count ?? 0);
    const started = play(piece);
    const view = el('div', 'player');

    const progress = el('span', 'progress', '0:00');
    // Said out loud, not only written: the player lives in the aside, which is
    // not a live region, so a screen reader that presses Play heard nothing.
    const status = el('span', 'act-state', '· playing');
    status.setAttribute('aria-live', 'polite');
    const why = el('span', 'act-why', soundReason(piece, { solarEvents: state.solar?.count ?? null }));
    const line = el('p', 'player-line');
    line.append(document.createTextNode(`${mappingLine(piece)}. `), why, document.createTextNode(' '), progress, status);

    // A waveform, not a level bar: the sound itself, drawn. Forty-eight bars
    // read from the player’s own analyser, so what moves on the page is what is
    // coming out of it, and it falls back to a flat line when nothing is
    // playing rather than pretending to move.
    const wave = el('canvas', 'wave');
    wave.width = 480;
    wave.height = 64;
    wave.setAttribute('aria-hidden', 'true');

    const controls = el('div', 'player-controls');
    const toggle = el('button', 'track-btn', 'Pause');
    toggle.type = 'button';
    const stop = el('button', 'link-btn', 'Stop');
    stop.type = 'button';
    const save = el('button', 'link-btn', 'Save it as a .wav');
    save.type = 'button';
    controls.append(toggle, stop, save);

    // The whole rulebook, not a summary: every rule, its input now, the
    // mapping, the result, and whether it is arithmetic on a measurement or a
    // choice I made.
    const rules = musicRules(state.iss, state.solar?.count ?? null);
    const how = el('details', 'rules');
    how.append(el('summary', 'how-summary', `Every rule that turns this reading into this piece (${rules.length})`));
    how.append(
      el(
        'p',
        'rules-lede',
        'Each rule below shows the reading it uses, what that reading is right now, and what I turned it into. The label on each one says whether it is arithmetic on a number the station measured, or a musical choice of mine. Where a rule is a choice, the reason is mine too.'
      )
    );
    for (const rule of rules) {
      const one = el('div', 'rule');
      const head = el('p', 'rule-head');
      head.append(
        el('span', 'rule-name', rule.rule),
        el('span', `rule-basis ${rule.basis}`, rule.basis === 'reading' ? 'from the reading' : 'a choice')
      );
      one.append(head);
      const list = el('dl', 'rule-rows');
      for (const [label, text] of [
        ['Reading', `${rule.input}: ${rule.value}`],
        ['Mapping', rule.mapping],
        ['Now', rule.now],
        ['Why', rule.why],
      ]) {
        const row = el('div', 'rule-row');
        row.append(el('dt', null, label), el('dd', null, text));
        list.append(row);
      }
      one.append(list);
      how.append(one);
    }

    view.append(line, wave, controls, how);

    // The piece has an end, and a player that keeps saying "playing" after the
    // last note is telling the reader something untrue. When it finishes the
    // line says so and the button offers the piece again.
    let finished = false;
    toggle.addEventListener('click', () => {
      if (finished) {
        const fresh = buildListen();
        view.replaceWith(fresh);
        return;
      }
      if (started.paused) {
        started.resume();
        toggle.textContent = 'Pause';
        status.textContent = '· playing';
        markTab('listen', true);
      } else {
        started.pause();
        toggle.textContent = 'Resume';
        status.textContent = '· paused';
        markTab('listen', false);
      }
    });

    stop.addEventListener('click', () => {
      started.stop();
      musicPlayer = null;
      markTab('listen', false);
      const again = el('button', 'track-btn primary', 'Play this moment again');
      again.type = 'button';
      again.addEventListener('click', () => {
        const fresh = buildListen();
        view.replaceWith(fresh);
      });
      view.replaceChildren(
        el('p', 'player-line', 'Stopped. This reading makes the same piece every time, so it will sound the same.'),
        again
      );
    });

    save.addEventListener('click', async () => {
      save.disabled = true;
      save.textContent = 'Rendering...';
      try {
        const blob = await renderWav(piece);
        const url = URL.createObjectURL(blob);
        const link = el('a');
        link.href = url;
        link.download = `space-music-${fileDay(state.iss)}.wav`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        save.textContent = 'Saved';
      } catch (error) {
        save.textContent = 'Could not save it';
        console.error(error);
      } finally {
        save.disabled = false;
      }
    });

    const follow = () => {
      if (!musicPlayer || musicPlayer.started !== started) return;
      progress.textContent = clock(started.elapsed());
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);

    const drawWave = () => {
      const ctx = wave.getContext('2d');
      if (!ctx) return;
      // Motion is a courtesy, not the content. With reduced motion asked for,
      // the waveform is drawn once and then left alone: a still picture of the
      // sound rather than a bar chart that flickers at someone who asked it not
      // to.
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const bins = started.analyser ? new Uint8Array(started.analyser.frequencyBinCount) : null;
      const bars = 48;
      const step = () => {
        const w = wave.width;
        const h = wave.height;
        ctx.clearRect(0, 0, w, h);
        const quiet = !started.analyser || started.paused;
        if (bins && !quiet) started.analyser.getByteFrequencyData(bins);
        const slot = w / bars;
        const barW = Math.max(2, slot * 0.62);
        for (let i = 0; i < bars; i += 1) {
          // Low frequencies on the left, where the ear finds them, and the
          // bars sit on a floor so a quiet passage still reads as a shape.
          let level = 0;
          if (bins && !quiet) {
            // Log spacing, so the low half of the spectrum does not eat the
            // whole drawing and the bars further right still have something to
            // say. The top of the range is where this music actually lives.
            const top = Math.floor(bins.length * 0.45);
            const from = Math.floor(top * (i / bars) ** 1.9);
            const to = Math.max(from + 1, Math.floor(top * ((i + 1) / bars) ** 1.9));
            let sum = 0;
            for (let b = from; b < to; b += 1) sum += bins[b];
            level = Math.pow(sum / (to - from) / 255, 0.62);
          }
          // Mirrored around the middle, which is what a waveform looks like,
          // and a floor of two pixels so silence is a line rather than a gap.
          const half = Math.max(1.5, level * (h / 2 - 3));
          const x = i * slot + (slot - barW) / 2;
          ctx.fillStyle = quiet ? 'rgba(169, 163, 184, 0.3)' : 'rgba(244, 239, 230, 0.85)';
          ctx.fillRect(x, h / 2 - half, barW, half * 2);
        }
        if (!still && musicPlayer && musicPlayer.started === started) requestAnimationFrame(step);
      };
      if (still) setTimeout(step, 500);
      else requestAnimationFrame(step);
    };
    drawWave();

    // A browser can refuse to start audio. Say so and let the next tap try.
    started.ok.then((running) => {
      if (running) return;
      musicPlayer = null;
      markTab('listen', false);
      const retry = el('button', 'track-btn', 'Tap to play');
      retry.type = 'button';
      retry.addEventListener('click', () => {
        musicPlayer = null;
        const fresh = buildListen();
        view.replaceWith(fresh);
      });
      view.replaceChildren(
        el('p', 'player-line', 'This browser wants another tap before it will make a sound. '),
        retry
      );
    });

    started.done.then(() => {
      if (!musicPlayer || musicPlayer.started !== started) return;
      musicPlayer = null;
      finished = true;
      markTab('listen', false);
      status.textContent = '· finished';
      toggle.textContent = 'Play it again';
      stop.hidden = true;
      progress.textContent = clock(started.elapsed());
    });

    musicPlayer = { started, view };
    return view;
  };

  // --- Orbit -------------------------------------------------------------
  const buildOrbit = () => {
    const { lap, chapters } = orbitChapters(state.iss);
    const pieces = chapters.map((chapter) =>
      musicFor(
        {
          ...state.iss,
          latitude: chapter.latitude,
          longitude: chapter.longitude,
          visibility: chapter.daylight > 0.5 ? 'daylight' : 'eclipsed',
        },
        state.solar?.count ?? 0
      )
    );

    const secondsPerChapter = 6;
    const started = playOrbit(pieces, { secondsPerChapter });
    const view = el('div', 'player');

    const progress = el('span', 'progress', '0:00');
    // Said out loud, not only written: the player lives in the aside, which is
    // not a live region, so a screen reader that presses Play heard nothing.
    const status = el('span', 'act-state', '· playing');
    status.setAttribute('aria-live', 'polite');
    const line = el('p', 'player-line');
    line.append(
      document.createTextNode(
        // The block above already lists the regions this lap crosses and how
        // much of it is in daylight; saying both again when the sound starts
        // made the same paragraph twice. What the player adds is the
        // compression, and that is all it says now.
        `One lap takes about ${Math.round(lap)} minutes. Here it is in ${
          pieces.length * secondsPerChapter
        } seconds, a new key for each stretch it crosses. Worked out from this reading, not from an orbit forecast. `
      ),
      progress,
      status
    );

    // The picture that runs with the sound: the lap, the dot on it, and a mark
    // wherever the music changes.
    const track = orbitTrack(state.iss, { minutes: Math.round(lapMinutes(state.iss)), step: 1 });
    const visual = orbitView({ samples: track.samples, chapters, secondsPerChapter });
    const strip = visual.element;

    const meter = el('span', 'meter');
    const fill = el('span', 'meter-fill');
    meter.append(fill);

    const controls = el('div', 'player-controls');
    const toggle = el('button', 'track-btn', 'Pause');
    toggle.type = 'button';
    const stop = el('button', 'link-btn', 'Stop');
    stop.type = 'button';
    controls.append(toggle, stop);

    view.append(line, strip, meter, controls);

    const total = started.total || pieces.length * secondsPerChapter;
    const follow = () => {
      if (!orbitPlayer || orbitPlayer.started !== started) return;
      const elapsed = started.elapsed();
      progress.textContent = clock(elapsed);
      visual.paint(elapsed);
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);

    const samples = new Float32Array(started.analyser ? started.analyser.fftSize : 0);
    const readLevel = () => {
      if (!started.analyser) return;
      if (started.paused) {
        fill.style.width = '0%';
      } else {
        started.analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += sample * sample;
        fill.style.width = `${Math.round(Math.min(1, Math.sqrt(sum / samples.length) * 6) * 100)}%`;
      }
      if (orbitPlayer && orbitPlayer.started === started) requestAnimationFrame(readLevel);
    };
    requestAnimationFrame(readLevel);

    let finished = false;
    toggle.addEventListener('click', () => {
      if (finished) {
        const fresh = buildOrbit();
        view.replaceWith(fresh);
        return;
      }
      if (started.paused) {
        started.resume();
        toggle.textContent = 'Pause';
        status.textContent = '· playing';
        markTab('orbit', true);
      } else {
        started.pause();
        toggle.textContent = 'Resume';
        status.textContent = `· paused · ${clock(total)} long`;
        markTab('orbit', false);
      }
    });

    stop.addEventListener('click', () => {
      started.stop();
      orbitPlayer = null;
      markTab('orbit', false);
      view.replaceChildren(el('p', 'player-line', 'Stopped. Choose Orbit again to hear another lap.'));
    });

    started.ok.then((running) => {
      if (running) return;
      orbitPlayer = null;
      markTab('orbit', false);
      const retry = el('button', 'track-btn', 'Tap to play');
      retry.type = 'button';
      retry.addEventListener('click', () => {
        orbitPlayer = null;
        select('orbit');
      });
      view.replaceChildren(
        el('p', 'player-line', 'This browser wants another tap before it will make a sound. '),
        retry
      );
    });

    started.done.then(() => {
      if (!orbitPlayer || orbitPlayer.started !== started) return;
      orbitPlayer = null;
      finished = true;
      markTab('orbit', false);
      // A lap that has finished is finished. Say it, and offer the lap again.
      status.textContent = `· finished · ${clock(total)} of lap`;
      toggle.textContent = 'Play the lap again';
      stop.hidden = true;
      progress.textContent = clock(total);
      visual.paint(total);
    });

    orbitPlayer = { started, view };
    return view;
  };

  // Listen lives in the page now, not behind a tab. The heading is the sentence
  // the page already makes a promise with, and the player is one tap away so
  // nothing makes a sound on its own.
  const listenBlock = el('section', 'listen-block');
  listenBlock.append(el('h2', 'listen-head', 'Listen to my position, turned into music'));
  listenBlock.append(
    el(
      'p',
      'listen-lede',
      'The same reading, played. Latitude picks the key, altitude the octave, speed the tempo, daylight the brightness, and the space weather decides how much the notes push against the key.'
    )
  );
  const listenSlot = el('div', 'listen-slot');
  const listenStart = el('button', 'track-btn primary listen-start', 'Play this moment');
  listenStart.type = 'button';
  listenStart.addEventListener('click', () => {
    const player = buildListen();
    listenSlot.replaceChildren(player);
    listenStart.remove();
    // Three seconds in, once there is actually something to hear, the page
    // mentions the lap. Not before: an offer made before the sound is a pop-up.
    setTimeout(() => offerOrbitRef(), 3000);
  });
  listenBlock.append(listenStart, listenSlot);

  // The whole lap, in the page under the listen, so the two are a sequence
  // rather than two tabs you have to choose between before you know what
  // either one is.
  const orbitBlock = el('section', 'orbit-block');
  orbitBlock.append(el('h2', 'orbit-head', 'Hear the whole orbit'));
  // The numbers come from the same calculation the player uses, so the sentence
  // cannot say twelve chapters while the player plays eight.
  const lapInfo = orbitChapters(state.iss);
  const lapCount = lapInfo.chapters.length;
  const lapLength = Math.round(lapInfo.lap);
  const orbitLede = el(
    'p',
    'orbit-lede',
    `One moment is a few seconds of music. This is the whole lap: about ${lapLength} minutes of the station\u2019s life, in ${lapCount} short chapters, with the map showing where it is as it plays.`
  );
  // What the lap actually crosses, before you press anything: the same chapters
  // the player will play, named.
  const crossed = [...new Set(lapInfo.chapters.map((chapter) => chapter.region))];
  const litShare = Math.round(
    (lapInfo.chapters.reduce((sum, chapter) => sum + chapter.daylight, 0) / lapCount) * 100
  );
  // Oceans take an article and continents do not, and a list of four things
  // joined by commas alone reads as a data field rather than a sentence.
  const named = crossed.map((region) => (/Ocean$/.test(region) ? `the ${region}` : region));
  const list =
    named.length < 2 ? named.join('') : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
  const orbitRoute = el(
    'p',
    'orbit-route',
    `This lap crosses ${list}. ${litShare}% of it is in daylight.`
  );
  const orbitOffer = el('p', 'orbit-offer', 'That was one moment. The whole lap is below.');
  orbitOffer.hidden = true;
  orbitBlock.append(orbitLede, orbitRoute, orbitOffer);
  const orbitSlot = el('div', 'orbit-slot');
  const orbitStart = el('button', 'track-btn orbit-start', 'Play the whole lap');
  orbitStart.type = 'button';
  orbitStart.addEventListener('click', () => {
    const player = buildOrbit();
    orbitSlot.replaceChildren(player);
    orbitStart.remove();
    orbitOffer.hidden = true;
  });
  orbitBlock.append(orbitStart, orbitSlot);

  // Offered once, gently, and only after the moment is actually playing: the
  // suggestion is a line of text and a warmer edge on the button, never a
  // panel over the sound and never something that stops it.
  let offered = false;
  const offerOrbit = () => {
    if (offered) return;
    offered = true;
    orbitOffer.hidden = false;
    orbitBlock.classList.add('is-offered');
  };

  offerOrbitRef = offerOrbit;

  return { listenBlock, orbitBlock };
}

// --- the map keeps moving -----------------------------------------------

// The station does not stop between answers, so the dot does not either: it is
// carried forward along its own track from the last reading. The trail is a
// quiet record of where it has been since this page opened.
const GLIDE_MAX = 90;       // seconds of carrying forward before the dot waits
const TRAIL_EVERY = 8000;   // one trail dot every eight seconds

const WATCH_SECONDS = 60;
const WATCH_EVERY = 3000;

/** A link in a field that selects itself, for a browser that will not copy it. */
function copyField(text) {
  const field = el('input', 'copy-field');
  field.type = 'text';
  field.readOnly = true;
  field.spellcheck = false;
  field.value = text;
  field.setAttribute('aria-label', 'The link to this moment');
  field.addEventListener('focus', () => field.select());
  field.addEventListener('click', () => field.select());
  return field;
}

function cardTools(state, update, map, { saved = false } = {}) {
  // The watch button acts on the map, so it sits with the map. The two that
  // hand the moment to someone else stay at the foot of the card, quieter.
  const wrap = el('div', 'track watch-track');
  // Not the cameras: this one carries the dot forward along its own track and
  // draws the line it walked. The name says that, so the two controls are not
  // two ways of saying the same thing.
  const button = el('button', 'track-btn primary', 'Follow the station for a minute');
  button.type = 'button';
  const watchStatus = el('p', 'track-status');
  watchStatus.hidden = true;
  // The line the map draws while it follows has no label of its own, and an
  // unexplained mark on a map is a puzzle. Said once, where the button is.
  const trailNote = el('p', 'track-status track-trail-note', 'The faint line on the map is the path it walked.');
  trailNote.hidden = true;
  wrap.append(button, watchStatus, trailNote);

  const foot = el('div', 'track card-actions');
  const share = el('button', 'track-btn quiet', 'Copy a link to this moment');
  share.type = 'button';
  const picture = el('button', 'track-btn', 'Save it as a picture');
  picture.type = 'button';
  const status = el('p', 'track-status');
  status.hidden = true;
  foot.append(share, picture, status);

  share.addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}#moment=${encodeMoment(state.iss, state.solar?.count ?? null)}`;
    status.hidden = false;
    try {
      await navigator.clipboard.writeText(link);
      share.textContent = 'Link copied';
      status.textContent = 'Anyone who opens it sees this same moment, and hears the same piece.';
      setTimeout(() => {
        share.textContent = 'Copy a link to this moment';
      }, 4000);
    } catch (error) {
      // The browser would not let the page copy. Hand the link over in a field
      // that selects itself, because a long-press on a paragraph of URL is a
      // fiddle on a phone, and leave the button alone: it has not copied.
      console.warn('Could not copy the link', error);
      share.textContent = 'Copy the link below';
      status.replaceChildren(
        document.createTextNode('This browser would not let the page copy it. Tap the link to select it, then copy:'),
        copyField(link)
      );
    }
  });

  picture.addEventListener('click', async () => {
    picture.disabled = true;
    picture.textContent = 'Drawing...';
    status.hidden = false;
    status.textContent = 'Drawing the postcard: the map, one diary line, and the shape of the piece.';
    try {
      let peaks = null;
      try {
        peaks = envelope(await renderBuffer(musicFor(state.iss, state.solar?.count ?? 0), { sampleRate: 22050 }));
      } catch (error) {
        // A postcard without the waveform is still a postcard.
        console.warn('Could not draw the sound this time', error);
      }
      // The photograph on the card goes onto the postcard too, so the picture
      // someone sends carries what the station actually saw.
      const shown = stationPhoto().current();
      const photo = shown
        ? { image: await photoImage(shown), credit: shown.credit, dateWords: shown.dateWords }
        : null;
      const blob = await postcardBlob({
        iss: state.iss,
        solarEvents: state.solar?.count ?? null,
        envelope: peaks,
        photo: photo?.image ? photo : null,
      });
      const url = URL.createObjectURL(blob);
      const link = el('a');
      link.href = url;
      link.download = `voices-of-cosmos-${fileDay(state.iss)}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      picture.textContent = 'Saved as a picture';
      status.textContent = 'A postcard of this moment, on your machine. Nothing was uploaded anywhere.';
    } catch (error) {
      picture.textContent = 'Could not draw it';
      status.textContent = 'The picture would not draw this time. The link above still works.';
      console.error(error);
    } finally {
      picture.disabled = false;
      setTimeout(() => {
        picture.textContent = 'Save it as a picture';
      }, 5000);
    }
  });

  if (saved) {
    // A kept moment has nothing to follow and nothing live in it, so the
    // follow control goes. It still returns the same shape: this used to return
    // the element alone, and showMoment read .watch off it and threw, which
    // took the whole page with it for anyone who opened a shared link.
    button.hidden = true;
    return { watch: wrap, foot };
  }

  // The map already moves on its own. This is the deliberate version: ask the
  // station every few seconds for a minute, close in on the map, and leave the
  // line it drew. A minute of orbit at this zoom is a journey, not a nudge.
  const zoomOut = el('button', 'link-btn', 'Back to the whole world');
  zoomOut.type = 'button';
  zoomOut.hidden = true;
  zoomOut.addEventListener('click', () => {
    resetZoom(map);
    zoomOut.hidden = true;
  });

  let timer = null;
  let travelled = 0;
  let startedAt = 0;
  let last = state.iss;

  const finish = (reason) => {
    clearInterval(timer);
    timer = null;
    holdGlide(false);
    button.textContent = reason === 'done' ? 'Follow another minute' : 'Follow the station for a minute';
    button.classList.remove('on');
    if (reason === 'done') {
      watchStatus.textContent = `One minute, ${whole.format(Math.round(travelled))} km. The line it drew is on the map.`;
    }
    // The note stays while the line is on the map, and goes when the line does.
    trailNote.hidden = false;
  };

  const tick = async () => {
    const left = Math.round(WATCH_SECONDS - (Date.now() - startedAt) / 1000);
    if (left <= 0) {
      finish('done');
      return;
    }
    watchStatus.textContent = `${left}s left · ${whole.format(Math.round(travelled))} km so far`;
    try {
      const next = await fetchIss();
      travelled += greatCircleKm(last, next);
      last = next;
      state.iss = next;
      update(next);
      addTrailPoint(map, next.latitude, next.longitude);
    } catch (error) {
      // A missed reading is not a failure worth stopping for; the next may land.
      console.warn('Missed a reading while watching', error);
    }
  };

  button.addEventListener('click', () => {
    if (timer) {
      finish('stopped');
      watchStatus.hidden = false;
      watchStatus.textContent = `Stopped after ${whole.format(Math.round(travelled))} km.`;
      return;
    }
    startedAt = Date.now();
    travelled = 0;
    last = state.iss;
    watchStatus.hidden = false;
    watchStatus.textContent = `${WATCH_SECONDS}s left · 0 km so far`;
    button.textContent = 'Stop following';
    button.classList.add('on');
    trailNote.hidden = false;
    holdGlide(true);
    zoomMap(map, state.iss.latitude, state.iss.longitude, 90);
    zoomOut.hidden = false;
    clearTrail(map);
    addTrailPoint(map, state.iss.latitude, state.iss.longitude);
    timer = setInterval(tick, WATCH_EVERY);
  });

  wrap.append(zoomOut);
  return { watch: wrap, foot };
}

function diaryDate(iss) {
  const when = iss.timestamp ? new Date(iss.timestamp * 1000) : new Date();
  // Day then month, like every other date on the page; the reader’s locale
  // gave "Monday, December 21, 2026" over a page that writes "21 December".
  const date = when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${date} · over ${regionPhrase(regionFor(iss.latitude, iss.longitude))}`;
}

function factsPane(state) {
  const wrap = el('details', 'facts-pane');
  const summary = el('summary', 'facts-title');
  summary.append(
    document.createTextNode('Worth knowing about the station '),
    el('span', 'facts-teaser', '16 orbits a day, five miles a second')
  );
  wrap.append(summary);

  // Two groups, not one list with a tag in the middle of it. A tag inside a
  // running list of facts reads as a heading over whatever follows it, and
  // what followed was sometimes NASA’s own figures - so the label said
  // "worked out from this reading" over numbers that were not.
  const facts = stationFacts(state.iss);
  const groups = [
    { key: 'reading', label: 'Worked out from this reading', facts: facts.filter((fact) => fact.source === 'reading') },
    { key: 'nasa', label: 'NASA’s own figures', facts: facts.filter((fact) => fact.source !== 'reading') },
  ];
  for (const group of groups) {
    if (!group.facts.length) continue;
    const section = el('div', 'facts-group');
    section.dataset.group = group.key;
    section.append(el('p', 'facts-source', group.label));
    const list = el('ul', 'facts-list');
    for (const fact of group.facts) {
      const row = el('li', 'facts-row');
      row.dataset.source = fact.source;
      row.append(el('p', 'facts-text', fact.text));
      list.append(row);
    }
    section.append(list);
    wrap.append(section);
  }

  const note = el('p', 'facts-note');
  note.append(document.createTextNode('NASA’s figures come from '));
  const link = el('a', null, 'Space Station Facts and Figures');
  link.href = NASA_FACTS_URL;
  link.rel = 'noreferrer';
  note.append(link, document.createTextNode('. The rest are worked out from the reading above.'));
  wrap.append(note);

  return wrap;
}

function savedBanner(state) {
  const wrap = el('div', 'saved');
  wrap.append(el('p', 'saved-kicker', 'A moment someone kept'));
  wrap.append(
    el('p', 'saved-line', `${stampFor(state.iss, { saved: true })}. Nothing here is live; it is the reading they sent you.`)
  );
  // Where the moment actually lives, said where someone who wants to keep it is
  // looking. There is no server holding a copy, so losing the link loses it.
  wrap.append(el('p', 'saved-where', 'The moment is in the link itself, and this is the only copy of it.'));
  const now = el('button', 'track-btn', 'Ask for right now');
  now.type = 'button';
  // Asking for now throws the moment away and builds the page again, so the
  // button that was pressed no longer exists. Put the reader at the reading
  // rather than back at the top of the page: a keyboard that was on the banner
  // would otherwise be on nothing at all.
  now.addEventListener('click', async () => {
    await askStation();
    const reading = story.querySelector('.card .big');
    if (!reading) return;
    reading.tabIndex = -1;
    reading.focus();
  });
  wrap.append(now);
  return wrap;
}

/**
 * Keep the card live without asking: a new reading every forty-five seconds,
 * numbers rolling from the old value to the new one. A saved moment is never
 * refreshed - it is a moment, not a feed.
 */
function startRefresh(state, update) {
  clearInterval(refreshTimer);
  const refresh = async () => {
    if (document.hidden) return;
    try {
      const next = await fetchIss();
      state.iss = next;
      update(next);
      window.dispatchEvent(new CustomEvent('voices:reading', { detail: next }));
    } catch (error) {
      // A missed refresh is not worth an error on the card: the age beside the
      // timestamp keeps counting, so the card cannot pretend to be fresh.
      console.warn('Missed a refresh', error);
    }
  };
  // The first follow-up lands a few seconds after the page opens, so the dot
  // starts moving straight away instead of waiting three quarters of a minute.
  setTimeout(refresh, 5000);
  refreshTimer = setInterval(refresh, REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
}

/**
 * The diary, on the front page: one handwritten line from today’s page, on
 * paper, under the reading. Tap it and it turns to the next line, then the next
 * page. The full entry lives in the diary itself.
 */
/** The diary as a block: its own heading, then the page you can turn. */
function diaryBlock(iss, solar, { saved = false } = {}) {
  const block = el('section', 'diary-block');
  // In a kept moment the page is the one this reading writes, not the page a
  // visitor’s own diary happens to be on: the heading says so, because "today"
  // is not what a moment from Tuesday is.
  const head = el(
    'h2',
    'diary-head',
    saved ? 'What the ISS wrote about this moment' : 'Look what the ISS wrote in its diary today!'
  );
  // Said next to the diary rather than in a footer: this is the one thing the
  // page keeps, it keeps it here, and clearing browser data takes it away.
  // One page a day is a rule a reader cannot guess from turning the pages, so
  // it is said with the other thing they cannot guess: where the pages live.
  const kept = el(
    'p',
    'diary-privacy',
    'One page a day, kept in this browser only: the first reading of the day is the one that stays. Nothing about them is sent anywhere, and a file you save is made here rather than on a server.'
  );
  // The diary is in this browser and nowhere else, which is the promise and the
  // catch: clearing browser data loses it. A file is the way out that keeps the
  // promise - it is made here, from what is here.
  const savePages = el('button', 'link-btn diary-save', 'Save the pages as a file');
  savePages.type = 'button';
  // A press that produces a file somewhere in the downloads folder needs a
  // word back, or the visitor is left wondering whether it happened.
  // A live region, and empty rather than hidden: a hidden element is not in the
  // accessibility tree, so text that appears in it is not announced. This one
  // stays in the tree and is hidden by being empty.
  const saveNote = el('p', 'diary-save-note');
  saveNote.setAttribute('aria-live', 'polite');
  savePages.addEventListener('click', () => {
    const blob = new Blob([diaryText(readEntries())], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = el('a');
    link.href = url;
    // The day it was made is in the name, the way the postcard and the pass
    // picture name theirs: two files from two days are two files.
    link.download = `voices-of-cosmos-diary-${dayKey()}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    savePages.textContent = 'Saved';
    saveNote.textContent = 'Saved. The file is in your downloads.';
    setTimeout(() => {
      savePages.textContent = 'Save the pages as a file';
      saveNote.textContent = '';
    }, 6000);
  });

  // If it is kept, it has to be forgettable. The button says what it does and
  // asks once, in the same place, rather than opening a dialog over the page.
  const forget = el('button', 'link-btn diary-forget', 'Forget the pages kept here');
  forget.type = 'button';
  let armed = false;
  let disarm = 0;
  const LABEL = 'Forget the pages kept here';
  const disarmNow = () => {
    armed = false;
    clearTimeout(disarm);
    forget.textContent = LABEL;
    document.removeEventListener('pointerdown', elsewhere, true);
    document.removeEventListener('click', elsewhere, true);
  };
  // Tapping anywhere else stands it down as well as the clock does. Listening
  // only while it is armed keeps this from piling up a listener per reading.
  const elsewhere = (event) => {
    if (event.target !== forget) disarmNow();
  };
  forget.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      forget.textContent = 'Tap again and they are gone';
      // An armed button that stays armed is a trap: a visitor who tapped it by
      // accident and then tapped anything else came back to a button one tap
      // from deleting the diary. It stands down on its own.
      clearTimeout(disarm);
      disarm = setTimeout(disarmNow, 8000);
      // pointerdown is the first thing a finger does; click covers a keyboard
      // or a synthetic press that never had one.
      document.addEventListener('pointerdown', elsewhere, true);
      document.addEventListener('click', elsewhere, true);
      return;
    }
    clearTimeout(disarm);
    forgetEntries(browserStore());
    armed = false;
    forget.textContent = 'Forgotten. Today’s page stays on the page above.';
    forget.disabled = true;
  });
  block.append(head, diaryStrip(iss, solar, { saved }));
  // The privacy note and the forget button are about the visitor’s own diary.
  // A kept moment is not showing that diary, so they are not here.
  if (!saved) block.append(kept, savePages, saveNote, forget);
  return block;
}

function diaryStrip(iss, solar, { saved = false } = {}) {
  const wrap = el('article', 'diary-line');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'button');
  const date = el('p', 'diary-line-date');
  const text = el('p', 'diary-line-text');
  // A page turn changes what is in here, so a screen reader is told rather than
  // left to discover it. Polite: it waits its turn instead of interrupting.
  text.setAttribute('aria-live', 'polite');
  const hint = el('p', 'diary-line-hint', 'tap to turn the page');
  wrap.append(date, text, hint);

  const lines = (entry) => entry.split(/(?<=[.!?])\s+/).filter((line) => line.trim().length > 0);

  const pages = () => {
    if (saved) {
      // The reading in the link, and the page it writes. The visitor’s own kept
      // pages are theirs; showing them inside someone else’s moment would make
      // the banner’s promise ("the reading they sent you") untrue.
      const diary = diaryFor(iss, { solarEvents: solar?.count ?? null });
      return [{ date: diaryDate(iss), lines: lines(diary.entry) }];
    }
    const kept = readEntries();
    if (kept.length) {
      return kept
        .slice()
        .reverse()
        .map((entry) => ({ date: entry.date ?? entry.day, lines: lines(entry.entry) }));
    }
    // Nothing kept yet (storage off, or the very first moment): read today’s.
    const diary = diaryFor(iss, { solarEvents: solar?.count ?? null });
    return [{ date: diaryDate(iss), lines: lines(diary.entry) }];
  };

  let pageIndex = 0;
  let lineIndex = 0;

  const draw = () => {
    const all = pages();
    const page = all[Math.min(pageIndex, all.length - 1)];
    if (!page) return;
    date.textContent = page.date;
    text.textContent = page.lines[Math.min(lineIndex, page.lines.length - 1)] ?? '';
    // Where you are in the diary, so turning it is a known number of taps
    // rather than a guess. One page reads "the only page so far".
    // With one page there is no page to turn: a tap moves to the next line of
    // the page you are on, and the hint says that instead of promising a turn
    // that will not happen. With one page it also says which line you are on,
    // because otherwise there is no way to know how many taps the entry takes.
    const line = Math.min(lineIndex, page.lines.length - 1) + 1;
    const pageNo = Math.min(pageIndex, all.length - 1) + 1;
    // On the last line of the last page a tap starts the diary again, so the
    // hint cannot promise a next line: it says the page has ended and what the
    // tap will do, which is the one thing it was not saying.
    const lastLine = line === page.lines.length;
    // Not `pages`: that is the function that reads the kept diary, and a const
    // of the same name in this block puts it in the temporal dead zone.
    const pageNote = all.length > 1 ? `, page ${pageNo} of ${all.length}` : '';
    // A tap moves to the next line until the page runs out, and only then to
    // the next page. With more than one page the hint said "tap to turn the
    // page" from the first line, which was a turn that did not happen: it says
    // which line you are on, and only offers the page turn on the last one.
    if (lastLine && pageNo === all.length) {
      hint.textContent = `line ${line} of ${page.lines.length}${pageNote} · the last line, tap to start again`;
      return;
    }
    if (lastLine) {
      hint.textContent = `tap to turn the page · page ${pageNo} of ${all.length}`;
      return;
    }
    hint.textContent = `tap for the next line · line ${line} of ${page.lines.length}${pageNote}`;
  };

  const turn = () => {
    const all = pages();
    const page = all[Math.min(pageIndex, all.length - 1)];
    hint.hidden = true;
    if (page && lineIndex + 1 < page.lines.length) {
      lineIndex += 1;
    } else {
      lineIndex = 0;
      pageIndex = (pageIndex + 1) % all.length;
    }
    draw();
  };

  wrap.addEventListener('click', turn);
  wrap.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      turn();
    }
  });

  draw();
  return wrap;
}

/** Keep today’s page the first time the page is opened, so the diary starts at once. */
function keepTodaysPage(iss, solar) {
  const diary = diaryFor(iss, { solarEvents: solar?.count ?? null });
  return keepEntry({
    day: dayKey(),
    date: diaryDate(iss),
    title: diary.title,
    entry: diary.entry,
    writtenAt: new Date().toISOString(),
  });
}

/**
 * A moment link that arrived cut short.
 *
 * Chat apps break long links, and a link with half a moment in it used to fall
 * back to the live reading without a word, so the person who opened it saw a
 * card labelled "Right now" and had no way to tell that the moment they were
 * sent was gone. Said once, above the card, in the same voice as the other
 * notes: nothing is broken, the page simply cannot show what was not in the
 * link.
 */
function cutLinkNotice() {
  return el(
    'p',
    'cut-link',
    'The link you opened was cut short, so the moment it carried is not in it. This is the station right now, and the card below will make a fresh link.'
  );
}

function showMoment(state, { saved = false } = {}) {
  const place = regionPhrase(regionFor(state.iss.latitude, state.iss.longitude));
  // A tab, a bookmark and a search result all get this line, so it says what
  // the page answers rather than the name it already shows at the top.
  document.title = saved
    ? `Over ${place}, kept · voices of cosmos`
    : 'Where is the space station right now · voices of cosmos';
  const { card, update, map, mapFoot } = positionCard(state.iss, state.solar, { saved });
  const tools = cardTools(state, update, map, { saved });
  // Beside the map, because that is what it moves.
  mapFoot.after(tools.watch);
  // The cameras come after the map and before the still photograph: where the
  // station is, what it is seeing now, what it saw on the day it was taken.
  // Not in a kept moment: a live camera inside a reading labelled "as it was"
  // would be the page showing the present under a picture of the past.
  if (!saved) tools.watch.after(liveSlot(state.iss).element);
  card.append(tools.foot);
  // Opening someone’s moment is not a reading of the visitor’s own: it must not
  // become the page their diary keeps for today.
  if (!saved) keepTodaysPage(state.iss, state.solar);
  // The diary is a priority block, not a footnote under the card: it sits in
  // the left column under the ask button, and on a phone that means directly
  // after the ask button, before the reading.
  const actions = actionsBlock(state);
  // A kept moment is sent to be heard: the sound goes above the diary there, so
  // the one button the sender meant is nearer the top of the page. On the live
  // page the diary stays first, because the page is about what the station
  // wrote today.
  const diary = diaryBlock(state.iss, state.solar, { saved });
  aside.replaceChildren(
    ...(saved ? [actions.listenBlock, diary, actions.orbitBlock] : [diary, actions.listenBlock, actions.orbitBlock])
  );
  // Two blocks would be about now rather than about the moment being shown:
  // the crew list, and the pass finder, which counts down to a pass tonight
  // from a city the visitor picked. The banner above says nothing here is live,
  // so neither is here.
  crew.hidden = saved;
  passes.hidden = saved;
  // Two copies of the banner, one per layout: this one is the phone’s, at the
  // top of the page, and the story’s is the laptop’s, above the reading. CSS
  // shows one of them.
  keptSlot.replaceChildren(...(saved ? [savedBanner(state)] : []));
  if (saved) {
    story.replaceChildren(savedBanner(state), card, factsPane(state));
  } else if (cutLink) {
    // Said once: asking again is a new reading, not a broken link.
    cutLink = false;
    story.replaceChildren(cutLinkNotice(), card, factsPane(state));
  } else {
    story.replaceChildren(card, factsPane(state));
  }
  // The photographs are their own block, under everything: a library, not a
  // picture competing with the live view inside the card.
  library.replaceChildren(photoLibrary());
  if (saved) {
    clearInterval(refreshTimer);
    // The banner at the top of the page already offers the way back to now, and
    // on a phone both buttons sit in the same two screens. One of them.
    ask.hidden = true;
  } else {
    // The answer is already on the screen, so there is nothing to ask for.
    ask.hidden = true;
    startRefresh(state, update);
  }
}

/**
 * The card holds its shape while the answer is on its way, so nothing jumps
 * when the numbers land. Every placeholder is a place a real number will go.
 */
function showLoading() {
  const card = el('article', 'card card-waiting');
  card.setAttribute('aria-busy', 'true');
  card.append(el('p', 'kicker', 'Right now'));
  card.append(el('p', 'big big-waiting', 'Asking the station'));
  const map = el('div', 'waiting-map');
  map.setAttribute('aria-hidden', 'true');
  card.append(map);
  card.append(el('p', 'map-legend', 'Warm dot: the station. Pale star: the point the sun is straight overhead right now. The shaded part of the map is where it is night on the ground.'));
  card.append(el('p', 'waiting-line waiting-line-wide'));
  card.append(el('p', 'waiting-line waiting-line-narrow'));
  card.append(el('p', 'waiting-line waiting-line-wide'));
  card.append(el('p', 'waiting-line waiting-line-wide'));

  const facts = el('dl', 'facts');
  for (const label of ['Height', 'Speed', 'Light']) {
    const row = el('div', 'fact');
    const value = el('dd');
    value.append(el('span', 'waiting-line'));
    row.append(el('dt', null, label), value);
    facts.append(row);
  }
  card.append(facts);
  card.append(el('p', 'waiting-line waiting-line-wide'));
  card.append(
    el(
      'p',
      'waiting-note',
      'Waiting on the station for its position, and on NASA for the space weather. Nothing here is guessed: the shape waits, and the numbers come from them.'
    )
  );
  story.replaceChildren(card);
}

/**
 * If the station does not answer, say which feed failed and leave a way back,
 * rather than showing an empty card.
 */
function showError() {
  const card = el('article', 'card card-error');
  card.append(el('p', 'kicker', 'Right now'));
  card.append(el('p', 'big', 'The station is not answering'));
  card.append(
    el(
      'p',
      'say say-error',
      'Its position feed (Where the ISS at?) did not answer. That is the one thing this page cannot work out for itself, so nothing is shown rather than something made up.'
    )
  );
  const retry = el('button', 'track-btn', 'Ask the station again');
  retry.type = 'button';
  retry.addEventListener('click', () => askStation());
  const row = el('p', 'note-actions');
  row.append(retry);
  card.append(row);
  story.replaceChildren(card);

  // The left column would otherwise be the headline and a button, with nothing
  // saying why the rest of the page is missing. Everything that is missing is
  // worked out from the reading, so one line explains all of it.
  aside.replaceChildren(
    el(
      'p',
      'aside-missing',
      'The diary, the music and the orbit are all worked out from that reading, so they are not here either. When the station answers, they come back with it.'
    )
  );
}

async function askStation() {
  ask.disabled = true;
  askLabel.textContent = 'Asking the station...';
  showLoading();

  try {
    const [iss, solar] = await Promise.all([fetchIss(), fetchSolarEvents()]);
    showMoment({ iss, solar });
    // The live reading replaces any moment the link was carrying. A place in
    // the fragment is not a moment: it is the visitor's link to the passes,
    // and taking a fresh reading must not throw it out of the address bar.
    history.replaceState(null, '', `${location.pathname}${location.search}${whereFragment()}`);
  } catch (error) {
    showError();
    ask.hidden = false;
    askLabel.textContent = 'Try again';
    console.error(error);
  } finally {
    ask.disabled = false;
  }
}

ask.addEventListener('click', askStation);

// The frost bar arrives once the headline has gone by and leaves again at the
// top, so the page at rest keeps its whole first screen and nothing else. Read
// on scroll rather than on a timer, and passive, because it only ever toggles a
// class.
let frostOn = false;
const frostCheck = () => {
  const on = window.scrollY > 140;
  if (on === frostOn) return;
  frostOn = on;
  document.body.classList.toggle('is-scrolled', on);
};
window.addEventListener('scroll', frostCheck, { passive: true });
frostCheck();

/**
 * The part of the fragment that names a place, if there is one. The pass block
 * reads it on load; this keeps it in the address bar after the page has taken
 * a fresh reading, so the link the visitor arrived with is still the link they
 * can bookmark or send on.
 */
function whereFragment() {
  const part = location.hash
    .replace(/^#/, '')
    .split('&')
    .find((piece) => piece.startsWith('where='));
  return part ? `#${part}` : '';
}

// A link can carry a whole moment: same place, same music, same diary entry.
function momentFromHash() {
  const hash = location.hash.replace(/^#/, '');
  if (!hash.startsWith('moment=')) return null;
  try {
    return decodeMoment(decodeURIComponent(hash.slice('moment='.length)));
  } catch (error) {
    return null;
  }
}

const savedMoment = momentFromHash();
// A link that says it carries a moment but does not: cut short by a chat app,
// or a moment from a version of the page that encoded it differently.
let cutLink = /^#?moment=/.test(location.hash) && !savedMoment;
if (!savedMoment) {
  // Live at first paint: the station is asked for before anyone clicks.
  askStation();
} else if (savedMoment) {
  const solar =
    savedMoment.solarEvents === null
      ? { status: 'unknown', count: null }
      : { status: 'ok', count: savedMoment.solarEvents };
  showMoment({ iss: savedMoment.iss, solar }, { saved: true });
}

/**
 * The headline is the page’s one present-tense claim, and a kept moment is not
 * the present. It keeps the voice and the rhythm and loses the claim: the same
 * small house, in the past.
 */
function headlineForMoment() {
  const headline = document.querySelector('.headline');
  if (!headline) return;
  // The moment's own hour, not the reader's: a link to a reading taken at
  // eleven in the morning cannot say the station had been moving all night.
  const soft = el('span', 'soft', movementWords(new Date(savedMoment.iss.timestamp * 1000), { past: true }));
  headline.replaceChildren(document.createTextNode('There was a small house above your head. '), soft);
}

/**
 * On the live page the second line follows the clock, once, as the page opens.
 * It is the one sentence above the reading, so it is set before anything is
 * asked for rather than after: nothing about it depends on the station
 * answering.
 */
function headlineForNow() {
  const soft = document.querySelector('.headline .soft');
  if (soft) soft.textContent = movementWords(new Date());
}

if (savedMoment) headlineForMoment();
else headlineForNow();

/**
 * Where the reading sits in a kept moment.
 *
 * A shared link is opened to see the moment someone sent, so on a phone the
 * reading comes straight after the orbit strip and before the players. On a
 * laptop the two columns already put it at the top of the right one, so there
 * it stays in its own column. The placeholder remembers where it came from.
 */
const storyHome = document.createElement('span');
storyHome.id = 'story-home';
storyHome.hidden = true;
story.parentElement.insertBefore(storyHome, story);

function placeStory(saved) {
  if (!saved) {
    if (story.parentElement !== storyHome.parentElement) storyHome.after(story);
    return;
  }
  const narrow = window.matchMedia('(max-width: 1079px)').matches;
  if (narrow) {
    if (story.previousElementSibling !== spineStrip) spineStrip.after(story);
  } else if (story.parentElement !== storyHome.parentElement) {
    storyHome.after(story);
  }
}

if (savedMoment) {
  placeStory(true);
  window.matchMedia('(max-width: 1079px)').addEventListener('change', () => placeStory(true));
}

// A kept moment gets the lap it was in, frozen where the station was then.
const spine = mountSpine(
  document.getElementById('spine'),
  savedMoment ? { at: savedMoment.iss.timestamp * 1000 } : {}
);
window.__spineUpdate = () => spine.update();
mountPasses(document.getElementById('passes'));
crew.replaceChildren(crewBlock());
