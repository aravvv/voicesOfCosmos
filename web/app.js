// Ask the station where it is, and put the answer on the page.
import {
  regionFor,
  regionPhrase,
  musicFor,
  mappingLine,
  soundReason,
  diaryFor,
  mappingRows,
  solarLabel,
  sunLine,
  lightNote,
  stationFacts,
  NASA_FACTS_URL,
  greatCircleKm,
  encodeMoment,
  decodeMoment,
} from './cosmos.js';
import { play, playOrbit, renderWav, renderBuffer, envelope } from './audio.js';
import { orbitChapters } from './orbit.js';
import { postcardBlob } from './postcard.js';
import { mapFor, updateMap, moveMarker, zoomMap, addTrailPoint, clearTrail, markReading } from './map.js';
import { mountPasses } from './passcard.js';
import { mountSpine } from './spine.js';
import { countTo, pulse } from './motion.js';
import { dayKey, readEntries, keepEntry, forgetEntries, browserStore } from './keepsake.js';

const ISS_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
const SOLAR_URL = 'https://api.nasa.gov/DONKI/notifications';
// NASA's shared demo key: not a secret, rate limited, and the page copes
// with it being busy.
const NASA_KEY = 'DEMO_KEY';

const ask = document.querySelector('#ask');

// Watching the station for a minute polls faster than the refresh below, so the
// two do not run at the same time.
let watching = false;
let refreshTimer = 0;
const REFRESH_MS = 45000;
const askLabel = ask.querySelector('.ask-label');
const story = document.querySelector('#story');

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
  const time = when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const date = when.toLocaleDateString([], { day: 'numeric', month: 'long' });
  return `${saved ? 'Kept' : 'Read'} at ${time} on ${date}`;
}

function latitude(value) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? 'N' : 'S'}`;
}

function longitude(value) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? 'E' : 'W'}`;
}

/**
 * Ask NASA what the Sun has been doing.
 * Returns what happened, not just a number: a feed that is out of requests and
 * a feed that is broken are different things, and the page says which it was.
 */
async function fetchSolarEvents() {
  const end = new Date();
  const start = new Date(end.getTime() - 2 * 24 * 60 * 60 * 1000);
  const day = (date) => date.toISOString().slice(0, 10);
  const url = `${SOLAR_URL}?startDate=${day(start)}&endDate=${day(end)}&type=all&api_key=${NASA_KEY}`;

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (response.status === 429) return { status: 'limited', count: null };
    if (!response.ok) {
      // Over its hourly limit, the demo key comes back as an error body rather than a 429.
      let message = '';
      try {
        const body = await response.json();
        message = String(body?.error?.message || body?.error || '');
      } catch (error) {
        message = '';
      }
      if (/limit|quota|DEMO_KEY|hour/i.test(message)) return { status: 'limited', count: null };
      console.warn('NASA answered', response.status, message);
      return { status: 'error', count: null };
    }
    const notices = await response.json();
    return { status: 'ok', count: Array.isArray(notices) ? notices.length : 0 };
  } catch (error) {
    console.warn('No space weather this time', error);
    return { status: 'error', count: null };
  }
}

/**
 * The card that answers the question. It keeps its own parts, so a new reading
 * can be dropped into the same card instead of rebuilding it.
 */
let ageTimer = 0;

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
  const map = mapFor(iss.latitude, iss.longitude, iss.timestamp);
  const sub = el('p', 'sub');
  const stamp = el('p', 'stamp');
  const age = el('span', 'stamp-age');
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
  const sun = fact('Sun');

  const sunLabel = solarLabel(solar);
  sun.textContent = sunLabel.value;
  const feedNote = el('p', 'feed-note', sunLabel.note);
  feedNote.hidden = !sunLabel.note;

  card.append(big, map, sub, stamp, sunline, sunSplit, facts, feedNote);
  card.append(el('p', 'note', 'The numbers never sit still. Ask again in a minute and it will be somewhere else.'));

  // The two numbers that move between readings travel from the old value to the
  // new one, so a change is something you can see rather than a jump. Everything
  // else changes at once: a coordinate is read, not watched.
  let shown = null;

  const update = (next) => {
    const altitude = Number(next.altitude);
    const velocity = Number(next.velocity);

    big.textContent = `Over ${regionPhrase(regionFor(next.latitude, next.longitude))}`;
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
    stamp.append(' · ', age);
    if (typeof window.__spineUpdate === 'function') window.__spineUpdate();
    startAge(age, next.timestamp);
    sunline.textContent = next.timestamp ? sunLine(next.latitude, next.longitude, next.timestamp) : '';
    // The ground sentence and the station's own light are two different facts;
    // when they seem to contradict, one line says how both can be true.
    sunSplit.textContent = next.timestamp ? lightNote(next, next.timestamp) : '';
    sunSplit.hidden = !sunSplit.textContent;
  };

  update(iss);
  return { card, update, map };
}

async function fetchIss() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(ISS_URL, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`the station answered ${response.status}`);
    const data = await response.json();
    if (typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
      throw new Error('the answer had no position in it');
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function actionsBlock(state) {
  const wrap = el('div', 'actions');
  wrap.append(el('p', 'actions-kicker', 'Three things it can do with this moment'));

  const music = el('button', 'act');
  music.type = 'button';
  music.dataset.action = 'music';
  music.append(el('span', 'act-icon', '♪'), el('span', 'act-label', 'Make music from this spot'));

  const diary = el('button', 'act');
  diary.type = 'button';
  diary.dataset.action = 'diary';
  diary.append(el('span', 'act-icon', '✎'), el('span', 'act-label', 'Read what it wrote in its diary'));

  const orbit = el('button', 'act');
  orbit.type = 'button';
  orbit.dataset.action = 'orbit';
  orbit.append(el('span', 'act-icon', '↻'), el('span', 'act-label', 'Hear a whole orbit'));

  const note = el('p', 'act-note');
  note.hidden = true;

  const how = el('details', 'how');
  how.append(el('summary', 'how-summary', 'How these numbers became music'));
  const rows = el('dl', 'how-rows');
  for (const row of mappingRows(state.iss, state.solar?.count ?? 0)) {
    const line = el('div', 'how-row');
    line.append(el('dt', null, `${row.reading}: ${row.value}`), el('dd', null, row.decision));
    rows.append(line);
  }
  how.append(rows);
  how.append(
    el('p', 'how-note', 'The same reading always makes the same piece: the note choices are seeded from the position.')
  );

  wrap.append(music, diary, orbit, note, how);

  let player = null;
  let orbitPlayer = null;

  const clock = (seconds) => {
    const whole = Math.max(0, Math.floor(seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  };

  // The button says what the next tap will do: play, pause, or carry on from
  // where it stopped. A paused piece has to look paused, not merely stop.
  const setActionState = (button, state, labels) => {
    button.querySelector('.act-label').textContent = labels[state];
    button.classList.toggle('playing', state === 'playing');
    button.classList.toggle('paused', state === 'paused');
    button.setAttribute('aria-pressed', state === 'playing' ? 'true' : 'false');
  };
  const setMusicState = (state) =>
    setActionState(music, state, {
      idle: 'Make music from this spot',
      playing: 'Pause the music',
      paused: 'Resume the music',
    });
  const setOrbitState = (state) =>
    setActionState(orbit, state, {
      idle: 'Hear a whole orbit',
      playing: 'Pause the orbit',
      paused: 'Resume the orbit',
    });

  wrap.addEventListener('click', (event) => {
    const button = event.target.closest('button.act');
    if (!button) return;
    note.hidden = false;

    // Only one thing at a time: starting one stops the other.
    if (button.dataset.action !== 'orbit' && orbitPlayer) {
      orbitPlayer.stop();
      orbitPlayer = null;
      setOrbitState('idle');
    }
    if (button.dataset.action !== 'music' && player) {
      player.stop();
      player = null;
      setMusicState('idle');
    }

    const solarCount = state.solar?.count ?? 0;

    if (button.dataset.action === 'music') {
      // A tap while it is playing pauses it; a tap while it is paused carries on
      // from the same place, because the audio clock is suspended rather than
      // thrown away. Ending it is a separate, explicit thing to ask for.
      if (player) {
        if (player.paused) {
          player.resume();
          setMusicState('playing');
          if (player.status) player.status.textContent = '· playing';
        } else {
          player.pause();
          setMusicState('paused');
          if (player.status) player.status.textContent = `· paused at ${clock(player.elapsed())}`;
        }
        return;
      }

      const music = musicFor(state.iss, solarCount);
      const started = play(music);
      player = started;
      setMusicState('playing');

      const progress = el('span', 'progress', '0:00');
      const status = el('span', 'act-state', '· playing');
      const why = el('span', 'act-why', soundReason(music, { solarEvents: state.solar?.count ?? null }));
      started.status = status;
      note.replaceChildren(
        document.createTextNode(`Playing ${mappingLine(music)}. Thirty seconds of the station, made from its own numbers. `),
        why,
        document.createTextNode(' '),
        progress,
        status
      );

      // The clock on the page is the audio clock, so it stops when the sound
      // stops instead of running on without it.
      const follow = () => {
        if (player !== started) return;
        progress.textContent = clock(started.elapsed());
        requestAnimationFrame(follow);
      };
      requestAnimationFrame(follow);

      // A meter, so a silent graph is obvious instead of mysterious.
      const meter = el('span', 'meter');
      const fill = el('span', 'meter-fill');
      meter.append(fill);
      note.append(meter);

      const samples = new Float32Array(started.analyser ? started.analyser.fftSize : 0);
      const readLevel = () => {
        if (!started.analyser) return;
        // A paused piece has no level: the analyser keeps its last buffer, and
        // showing that would look like sound still coming out.
        if (started.paused) {
          fill.style.width = '0%';
        } else {
          started.analyser.getFloatTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) sum += sample * sample;
          const rms = Math.sqrt(sum / samples.length);
          const shown = Math.min(1, rms * 6);
          fill.style.width = `${Math.round(shown * 100)}%`;
        }
        if (player === started) requestAnimationFrame(readLevel);
      };
      requestAnimationFrame(readLevel);

      const save = el('button', 'link-btn', 'Save it as a .wav');
      save.type = 'button';
      save.addEventListener('click', async () => {
        save.disabled = true;
        save.textContent = 'Rendering...';
        try {
          const blob = await renderWav(music);
          const url = URL.createObjectURL(blob);
          const link = el('a');
          link.href = url;
          link.download = `space-music-${new Date().toISOString().slice(0, 10)}.wav`;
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

      const stop = el('button', 'link-btn', 'Stop');
      stop.type = 'button';
      stop.addEventListener('click', () => {
        started.stop();
        player = null;
        setMusicState('idle');
        note.replaceChildren(document.createTextNode(`Stopped. This moment maps to ${mappingLine(music)}.`));
      });

      const actions = el('p', 'note-actions');
      actions.append(save, stop);
      note.append(actions);

      // A browser can refuse to start audio. If it did, say so and let the
      // next tap try again, rather than leaving a silent page that looks like
      // it is playing.
      started.ok.then((running) => {
        if (running) return;
        player = null;
        setMusicState('idle');
        const retry = el('button', 'track-btn', 'Tap to play');
        retry.type = 'button';
        // A fresh context inside a fresh tap: the one thing a WebView will accept.
        retry.addEventListener('click', () => music.click());
        note.replaceChildren(
          document.createTextNode('This browser wants another tap before it will make a sound. '),
          retry
        );
      });

      started.done.then(() => {
        if (player !== started) return;
        player = null;
        setMusicState('idle');
      });
      return;
    }

    if (button.dataset.action === 'orbit') {
      if (orbitPlayer) {
        if (orbitPlayer.paused) {
          orbitPlayer.resume();
          setOrbitState('playing');
          if (orbitPlayer.status) orbitPlayer.status.textContent = '· playing';
        } else {
          orbitPlayer.pause();
          setOrbitState('paused');
          if (orbitPlayer.status) {
            orbitPlayer.status.textContent = `· paused at ${clock(orbitPlayer.elapsed())} of ${clock(orbitPlayer.total)}`;
          }
        }
        return;
      }

      const { lap, chapters } = orbitChapters(state.iss);
      const pieces = chapters.map((chapter) =>
        musicFor(
          {
            ...state.iss,
            latitude: chapter.latitude,
            longitude: chapter.longitude,
            visibility: chapter.daylight > 0.5 ? 'daylight' : 'eclipsed',
          },
          solarCount
        )
      );

      const secondsPerChapter = 6;
      const started = playOrbit(pieces, { secondsPerChapter });
      orbitPlayer = started;
      setOrbitState('playing');

      const lit = chapters.reduce((sum, chapter) => sum + chapter.daylight, 0) / chapters.length;
      const places = [...new Set(chapters.map((chapter) => chapter.region))];
      const progress = el('span', 'progress', '0:00');
      const status = el('span', 'act-state', '· playing');
      started.status = status;
      note.replaceChildren(
        document.createTextNode(
          `One lap takes about ${Math.round(lap)} minutes. Here it is in ${
            pieces.length * secondsPerChapter
          } seconds: the key changes as it crosses ${places.join(', ')}, and ${Math.round(
            lit * 100
          )}% of the lap is in daylight. Worked out from this reading, not from an orbit forecast. `
        ),
        progress,
        status
      );

      // The lap, drawn: one band per chapter, pale where the station is in the
      // Earth's shadow, and a playhead that crosses it as the music plays. The
      // strip is the same 48 seconds the ears are hearing.
      const strip = el('span', 'lap');
      for (const chapter of chapters) {
        const band = el('span', chapter.daylight >= 0.5 ? 'lap-band lit' : 'lap-band');
        band.style.flexGrow = String(Math.max(1, chapter.to - chapter.from + 1));
        band.title = `${chapter.region}: ${Math.round(chapter.daylight * 100)}% in daylight`;
        strip.append(band);
      }
      const head = el('span', 'lap-head');
      strip.append(head);
      note.append(strip);
      note.append(
        el('span', 'lap-key', 'One band per chapter of the lap; pale bands are in the Earth\'s shadow.')
      );

      // Two bars could be confused for one another, so the second one says what
      // it is: the lap above is where in the orbit the ears are, this is how loud.
      note.append(el('span', 'lap-key', 'Level while it plays:'));
      const meter = el('span', 'meter');
      const fill = el('span', 'meter-fill');
      meter.append(fill);
      note.append(meter);

      const total = started.total || pieces.length * secondsPerChapter;
      const follow = () => {
        if (orbitPlayer !== started) return;
        const elapsed = started.elapsed();
        progress.textContent = clock(elapsed);
        head.style.left = `${(elapsed / total) * 100}%`;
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
        if (orbitPlayer === started) requestAnimationFrame(readLevel);
      };
      requestAnimationFrame(readLevel);

      const stop = el('button', 'link-btn', 'Stop the orbit');
      stop.type = 'button';
      stop.addEventListener('click', () => {
        started.stop();
        orbitPlayer = null;
        setOrbitState('idle');
        note.replaceChildren(document.createTextNode('Stopped. Ask again to hear another lap.'));
      });
      const actions = el('p', 'note-actions');
      actions.append(stop);
      note.append(actions);

      started.ok.then((running) => {
        if (running) return;
        orbitPlayer = null;
        setOrbitState('idle');
        const retry = el('button', 'track-btn', 'Tap to play');
        retry.type = 'button';
        retry.addEventListener('click', () => orbit.click());
        note.replaceChildren(
          document.createTextNode('This browser wants another tap before it will make a sound. '),
          retry
        );
      });

      started.done.then(() => {
        if (orbitPlayer !== started) return;
        orbitPlayer = null;
        setOrbitState('idle');
      });
      return;
    }

    const diary = diaryFor(state.iss, { solarEvents: state.solar?.count ?? null });
    story.querySelectorAll('.diary').forEach((old) => old.remove());
    const page = el('article', 'diary');
    page.append(el('p', 'diary-date', diaryDate(state.iss)));
    page.append(el('h2', 'diary-title', diary.title));
    page.append(el('p', 'diary-body', diary.entry));
    page.append(el('p', 'diary-note', 'Written from the same numbers as the music. No model, no key, just the readings.'));
    story.append(page);

    // The diary accumulates: one page a day, kept in this browser.
    const today = dayKey();
    const kept = keepEntry(
      {
        day: today,
        date: diaryDate(state.iss),
        title: diary.title,
        entry: diary.entry,
        writtenAt: new Date().toISOString(),
      },
      browserStore()
    );

    const count = kept.entries.length;
    const keptNote = el('p', 'diary-kept');
    if (!browserStore()) {
      keptNote.textContent = 'This browser will not let the page keep a diary, so this entry goes when the tab does.';
    } else if (!kept.added) {
      keptNote.textContent = `Today's page was already written. ${count} page${count === 1 ? '' : 's'} kept in this browser only.`;
    } else {
      keptNote.textContent = `Kept. One page a day: the first reading of the day is the one that stays. ${count} page${
        count === 1 ? '' : 's'
      } in this browser only.`;
    }
    page.append(keptNote);

    if (count > 0) {
      const all = el('details', 'diary-all');
      const summary = el('summary', 'how-summary', `Your diary so far (${count})`);
      all.append(summary);
      const shelf = el('div', 'diary-shelf');
      for (const entry of kept.entries) {
        const leaf = el('article', 'kept-page');
        leaf.append(el('p', 'diary-date', entry.date), el('h3', 'kept-title', entry.title), el('p', 'diary-body', entry.entry));
        shelf.append(leaf);
      }
      all.append(shelf);
      const forget = el('button', 'link-btn', 'Forget all of it');
      forget.type = 'button';
      forget.addEventListener('click', () => {
        forgetEntries(browserStore());
        all.remove();
        keptNote.textContent = 'Forgotten. The diary in this browser is empty again.';
      });
      all.append(forget);
      page.append(all);
    }

    if (!player) note.hidden = true;
  });

  return wrap;
}

// --- following the station for a minute ---------------------------------

const TRACK_SECONDS = 60;
const TRACK_EVERY = 3000;
let startedAt = 0;

/**
 * A button that re-asks the station every few seconds for a minute, so you can
 * watch the dot cross the map instead of taking one still photo of it.
 */
function cardTools(state, update, map, { saved = false } = {}) {
  const wrap = el('div', 'track');
  const button = el('button', 'track-btn', 'Watch it move for a minute');
  button.type = 'button';
  const share = el('button', 'track-btn', 'Copy a link to this moment');
  share.type = 'button';
  const picture = el('button', 'track-btn', 'Save it as a picture');
  picture.type = 'button';
  const status = el('p', 'track-status');
  status.hidden = true;
  wrap.append(button, share, picture, status);

  share.addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}#moment=${encodeMoment(state.iss, state.solar?.count ?? null)}`;
    status.hidden = false;
    try {
      await navigator.clipboard.writeText(link);
      share.textContent = 'Link copied';
      status.textContent = 'Anyone who opens it sees this same moment, and hears the same piece.';
    } catch (error) {
      // No clipboard permission: show the link so it can be copied by hand.
      console.warn('Could not copy the link', error);
      status.textContent = link;
    }
    setTimeout(() => {
      share.textContent = 'Copy a link to this moment';
    }, 4000);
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
      const blob = await postcardBlob({ iss: state.iss, solarEvents: state.solar?.count ?? null, envelope: peaks });
      const url = URL.createObjectURL(blob);
      const link = el('a');
      link.href = url;
      link.download = `voices-of-cosmos-${new Date().toISOString().slice(0, 10)}.png`;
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
    button.hidden = true;
    return wrap;
  }

  let timer = null;
  let frame = null;
  let travelled = 0;
  let last = state.iss;
  let motion = { latitude: 0, longitude: 0, at: 0, from: state.iss };

  // The station moves at a steady 7.7 km a second, so between readings the dot
  // is carried forward along its own track instead of jumping every few
  // seconds. Watching then looks like watching.
  const glide = () => {
    const seconds = Math.min((Date.now() - motion.at) / 1000, TRACK_EVERY / 1000 + 1);
    moveMarker(
      map,
      motion.from.latitude + motion.latitude * seconds,
      motion.from.longitude + motion.longitude * seconds
    );
    frame = requestAnimationFrame(glide);
  };

  const stopGliding = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    moveMarker(map, last.latitude, last.longitude);
  };

  const finish = (reason) => {
    clearInterval(timer);
    timer = null;
    watching = false;
    stopGliding();
    button.textContent = 'Watch it move for a minute';
    button.classList.remove('on');
    if (reason === 'done') {
      status.textContent = `One minute, ${whole.format(Math.round(travelled))} km. The line it left is on the map.`;
    }
  };

  const tick = async () => {
    const left = Math.round(TRACK_SECONDS - (Date.now() - startedAt) / 1000);
    if (left <= 0) {
      finish('done');
      return;
    }
    status.textContent = `${left}s left · ${whole.format(Math.round(travelled))} km so far`;
    try {
      const next = await fetchIss();
      const seconds = Math.max(1, (next.timestamp ?? 0) - (last.timestamp ?? 0));
      motion = {
        latitude: (next.latitude - last.latitude) / seconds,
        longitude: (next.longitude - last.longitude) / seconds,
        at: Date.now(),
        from: next,
      };
      travelled += greatCircleKm(last, next);
      last = next;
      state.iss = next;
      update(next);
      addTrailPoint(map, next.latitude, next.longitude);
    } catch (error) {
      // A missed reading is not a failure worth stopping for; the next one may land.
      console.warn('Missed a reading while following', error);
    }
  };

  button.addEventListener('click', () => {
    if (timer) {
      finish('stopped');
      status.hidden = false;
      status.textContent = `Stopped after ${whole.format(Math.round(travelled))} km.`;
      return;
    }
    startedAt = Date.now();
    travelled = 0;
    watching = true;
    last = state.iss;
    motion = { latitude: 0, longitude: 0, at: Date.now(), from: state.iss };
    status.hidden = false;
    status.textContent = `${TRACK_SECONDS}s left · 0 km so far`;
    button.textContent = 'Stop following';
    button.classList.add('on');
    // Close in, so a minute of orbit is a journey across the map and not a
    // twitch of one pixel.
    zoomMap(map, state.iss.latitude, state.iss.longitude, 90);
    clearTrail(map);
    addTrailPoint(map, state.iss.latitude, state.iss.longitude);
    frame = requestAnimationFrame(glide);
    timer = setInterval(tick, TRACK_EVERY);
  });

  return wrap;
}

function diaryDate(iss) {
  const when = iss.timestamp ? new Date(iss.timestamp * 1000) : new Date();
  const date = when.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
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

  const list = el('ul', 'facts-list');
  for (const fact of stationFacts(state.iss)) {
    const row = el('li', 'facts-row');
    row.append(el('p', 'facts-text', fact.text));
    if (fact.source === 'reading') row.append(el('span', 'facts-source', 'worked out from this reading'));
    list.append(row);
  }
  wrap.append(list);

  const note = el('p', 'facts-note');
  note.append(document.createTextNode('Unless it says otherwise, the numbers are NASA’s own, from '));
  const link = el('a', null, 'Space Station Facts and Figures');
  link.href = NASA_FACTS_URL;
  link.rel = 'noreferrer';
  note.append(link, document.createTextNode('.'));
  wrap.append(note);

  return wrap;
}

function savedBanner(state) {
  const wrap = el('div', 'saved');
  wrap.append(el('p', 'saved-kicker', 'A moment someone kept'));
  wrap.append(
    el('p', 'saved-line', `${stampFor(state.iss, { saved: true })}. Nothing here is live; it is the reading they sent you.`)
  );
  const now = el('button', 'track-btn', 'Ask for right now');
  now.type = 'button';
  now.addEventListener('click', () => askStation());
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
    if (watching || document.hidden) return;
    try {
      const next = await fetchIss();
      state.iss = next;
      update(next);
    } catch (error) {
      // A missed refresh is not worth an error on the card: the age beside the
      // timestamp keeps counting, so the card cannot pretend to be fresh.
      console.warn('Missed a refresh', error);
    }
  };
  refreshTimer = setInterval(refresh, REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
}


/**
 * The diary, on the front page: one handwritten line from today's page, on
 * paper, under the reading. Tap it and it turns to the next line, then the next
 * page. The full entry lives in the diary itself.
 */
function diaryStrip(iss, solar) {
  const wrap = el('article', 'diary-line');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'button');
  const date = el('p', 'diary-line-date');
  const text = el('p', 'diary-line-text');
  const hint = el('p', 'diary-line-hint', 'tap to turn the page');
  wrap.append(date, text, hint);

  const lines = (entry) => entry.split(/(?<=[.!?])\s+/).filter((line) => line.trim().length > 0);

  const pages = () => {
    const kept = readEntries();
    if (kept.length) {
      return kept
        .slice()
        .reverse()
        .map((entry) => ({ date: entry.date ?? entry.day, lines: lines(entry.entry) }));
    }
    // Nothing kept yet (storage off, or the very first moment): read today's.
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

/** Keep today's page the first time the page is opened, so the diary starts at once. */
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

function showMoment(state, { saved = false } = {}) {
  const place = regionPhrase(regionFor(state.iss.latitude, state.iss.longitude));
  document.title = saved ? `Over ${place}, kept · voices of cosmos` : 'voices of cosmos';
  const { card, update, map } = positionCard(state.iss, state.solar, { saved });
  card.append(cardTools(state, update, map, { saved }));
  keepTodaysPage(state.iss, state.solar);
  const diary = diaryStrip(state.iss, state.solar);
  if (saved) {
    story.replaceChildren(savedBanner(state), card, diary, actionsBlock(state), factsPane(state));
  } else {
    story.replaceChildren(card, diary, actionsBlock(state), factsPane(state));
  }
  if (saved) {
    clearInterval(refreshTimer);
    askLabel.textContent = 'Ask for right now';
    ask.hidden = false;
  } else {
    // The answer is already on the screen, so there is nothing to ask for.
    ask.hidden = true;
    startRefresh(state, update);
  }
}

function showLoading() {
  const line = el('p', 'say say-loading', 'Asking the station where it is...');
  story.replaceChildren(line);
}

function showError() {
  story.replaceChildren(
    el('p', 'say say-error', 'The station is not answering right now. Its signal comes and goes. Try again in a moment.')
  );
}

async function askStation() {
  ask.disabled = true;
  askLabel.textContent = 'Asking the station...';
  showLoading();

  try {
    const [iss, solar] = await Promise.all([fetchIss(), fetchSolarEvents()]);
    showMoment({ iss, solar });
    // The live reading replaces any moment the link was carrying.
    history.replaceState(null, '', `${location.pathname}${location.search}`);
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

const spine = mountSpine(document.getElementById('spine'));
window.__spineUpdate = () => spine.update();
mountPasses(document.getElementById('passes'));
