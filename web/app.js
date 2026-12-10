// Ask the station where it is, and put the answer on the page.
import { regionFor, regionPhrase, musicFor, mappingLine, diaryFor } from './cosmos.js';
import { play, renderWav } from './audio.js';
import { mapFor } from './map.js';

const ISS_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
const SOLAR_URL = 'https://api.nasa.gov/DONKI/notifications';
// NASA's shared demo key: not a secret, rate limited, and the page copes
// with it being busy.
const NASA_KEY = 'DEMO_KEY';

const ask = document.querySelector('#ask');
const askLabel = ask.querySelector('.ask-label');
const story = document.querySelector('#story');

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function latitude(value) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? 'N' : 'S'}`;
}

function longitude(value) {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? 'E' : 'W'}`;
}

async function fetchSolarEvents() {
  const end = new Date();
  const start = new Date(end.getTime() - 2 * 24 * 60 * 60 * 1000);
  const day = (date) => date.toISOString().slice(0, 10);
  const url = `${SOLAR_URL}?startDate=${day(start)}&endDate=${day(end)}&type=all&api_key=${NASA_KEY}`;

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`NASA answered ${response.status}`);
    const notices = await response.json();
    return Array.isArray(notices) ? notices.length : 0;
  } catch (error) {
    console.warn('No space weather this time', error);
    return null;
  }
}

function locationCard(iss, solarEvents) {
  const region = regionFor(iss.latitude, iss.longitude);

  const card = el('article', 'card');
  card.append(el('p', 'kicker', 'Right now'));
  card.append(el('p', 'big', `Over ${regionPhrase(region)}`));
  card.append(mapFor(iss.latitude, iss.longitude));
  card.append(el('p', 'sub', `${latitude(iss.latitude)}, ${longitude(iss.longitude)}`));

  const facts = el('dl', 'facts');
  const fact = (label, value) => {
    const row = el('div', 'fact');
    row.append(el('dt', null, label), el('dd', null, value));
    facts.append(row);
  };
  fact('Height', `${iss.altitude.toFixed(1)} km`);
  fact('Speed', `${whole.format(iss.velocity)} km/h`);
  fact('Light', iss.visibility === 'daylight' ? 'in daylight' : 'in the dark');
  fact(
    'Sun',
    solarEvents === null
      ? 'no word yet'
      : solarEvents === 0
        ? 'quiet'
        : `${solarEvents} ${solarEvents === 1 ? 'notice' : 'notices'}`
  );
  card.append(facts);

  card.append(el('p', 'note', 'The numbers never sit still. Ask again in a minute and it will be somewhere else.'));
  return card;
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

function actionsBlock(iss, solarEvents) {
  const wrap = el('div', 'actions');
  wrap.append(el('p', 'actions-kicker', 'Two things it can do with this moment'));

  const music = el('button', 'act');
  music.type = 'button';
  music.dataset.action = 'music';
  music.append(el('span', 'act-icon', '♪'), el('span', 'act-label', 'Make music from this spot'));

  const diary = el('button', 'act');
  diary.type = 'button';
  diary.dataset.action = 'diary';
  diary.append(el('span', 'act-icon', '✎'), el('span', 'act-label', 'Read what it wrote in its diary'));

  const note = el('p', 'act-note');
  note.hidden = true;

  wrap.append(music, diary, note);

  let player = null;
  const setMusicLabel = (playing) => {
    music.querySelector('.act-label').textContent = playing ? 'Stop the music' : 'Make music from this spot';
    music.classList.toggle('playing', playing);
  };

  wrap.addEventListener('click', (event) => {
    const button = event.target.closest('button.act');
    if (!button) return;
    note.hidden = false;

    if (button.dataset.action === 'music') {
      if (player) {
        player.stop();
        player = null;
        setMusicLabel(false);
        note.textContent = `Stopped. This moment maps to ${mappingLine(musicFor(iss, solarEvents ?? 0))}.`;
        return;
      }
      const music = musicFor(iss, solarEvents ?? 0);
      player = play(music);
      setMusicLabel(true);

      note.replaceChildren(
        document.createTextNode(`Playing ${mappingLine(music)}. Thirty seconds of the station, made from its own numbers. `)
      );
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
      note.append(save);

      player.done.then(() => {
        player = null;
        setMusicLabel(false);
      });
      return;
    }

    const diary = diaryFor(iss, { solarEvents });
    story.querySelectorAll('.diary').forEach((old) => old.remove());
    const page = el('article', 'diary');
    page.append(el('p', 'diary-kicker', 'From the station diary'));
    page.append(el('h2', 'diary-title', diary.title));
    page.append(el('p', 'diary-body', diary.entry));
    page.append(el('p', 'diary-note', 'Written from the same numbers as the music. No model, no key, just the readings.'));
    story.append(page);
    if (!player) note.hidden = true;
  });

  return wrap;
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
    const [iss, solarEvents] = await Promise.all([fetchIss(), fetchSolarEvents()]);
    story.replaceChildren(locationCard(iss, solarEvents), actionsBlock(iss, solarEvents));
    askLabel.textContent = 'Ask again';
  } catch (error) {
    showError();
    askLabel.textContent = 'Where is the International Space Station right now?';
    console.error(error);
  } finally {
    ask.disabled = false;
  }
}

ask.addEventListener('click', askStation);
