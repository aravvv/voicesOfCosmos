// Who is on the station right now.
//
// Open Notify is the obvious source and it cannot be used from this page: it is
// served over plain http, and its https address does not answer, so a fetch
// from an https page is blocked as mixed content. Its astros.json is also
// years out of date (it still lists the 2024 crew).
//
// This uses the same data, kept current: a public JSON that mirrors Open
// Notify’s people-in-space list and is updated from launch and landing
// records. It is https, it allows a cross-origin call, and it separates the
// station’s crew from the crew of Tiangong (iss: true / false). The list is
// checked against the current expedition before it went on the page; what the
// page shows is what the file says, with the time it was read.

const PEOPLE_URL =
  'https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dayText(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const d = new Date(seconds * 1000);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function clockText(date) {
  const h = date.getHours();
  const m = String(date.getMinutes()).padStart(2, '0');
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  // Upper case, the way the card writes its own clock ("Read at 7:52 PM"):
  // two clocks on one page in two cases read as two different times.
  return `${hour12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** The people the file says are on the station, not everyone in space. */
export function crewFrom(payload) {
  const people = Array.isArray(payload?.people) ? payload.people : [];
  return people
    .filter((person) => person && person.iss === true && typeof person.name === 'string')
    .map((person) => ({
      name: person.name,
      agency: person.agency || '',
      position: person.position || '',
      spacecraft: person.spacecraft || '',
      launched: Number.isFinite(person.launched) ? person.launched : null,
      country: typeof person.country === 'string' ? person.country : '',
      url: typeof person.url === 'string' ? person.url : '',
    }));
}

/** Whole days between the launch and now, or null if the date is unusable. */
function daysSince(seconds) {
  if (!Number.isFinite(seconds)) return null;
  const days = Math.floor((Date.now() - seconds * 1000) / 86400000);
  return days >= 0 ? days : null;
}

function rowFor(person) {
  const item = el('li', 'crew-row');
  const head = el('p', 'crew-name');
  if (person.url) {
    const link = el('a', 'crew-link', person.name);
    link.href = person.url;
    link.rel = 'noreferrer';
    head.append(link);
  } else {
    head.append(document.createTextNode(person.name));
  }
  item.append(head);

  const parts = [];
  if (person.position) parts.push(person.position);
  // The agency says who sent them; the country says where they are from, and
  // the two are not the same thing for an astronaut flying someone else’s ship.
  const from = person.agency && person.country ? `${person.agency}, ${person.country}` : person.agency || person.country;
  if (from) parts.push(from);
  if (person.spacecraft) {
    const when = dayText(person.launched);
    parts.push(when ? `${person.spacecraft}, launched ${when}` : person.spacecraft);
  }
  item.append(el('p', 'crew-role', parts.join(' · ')));

  // How long they have been up there, counted from the launch date in the same
  // file, because the file does not carry a day count that can be trusted:
  // several of its own are zero. That it is counted is said once in the note
  // under the list rather than seven times down the list.
  const days = daysSince(person.launched);
  if (days !== null) {
    const label = days === 0 ? 'launched today' : `${days} day${days === 1 ? '' : 's'} in orbit`;
    item.append(el('p', 'crew-days', label));
  }
  return item;
}

/**
 * A button that opens the crew list. It fetches when it is opened, so the list
 * is as current as the moment it was asked for, and it says so on the panel.
 */
export function crewBlock({ fetchImpl = (url) => fetch(url) } = {}) {
  const wrap = el('section', 'crew');
  const button = el('button', 'track-btn crew-open', 'See who’s on the ISS right now');
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  const panel = el('div', 'crew-panel');
  panel.hidden = true;
  wrap.append(button, panel);

  let open = false;
  let loaded = false;

  const say = (text, className = 'crew-note') => {
    panel.replaceChildren(el('p', className, text));
  };

  const load = async () => {
    say('Asking for the crew list…', 'crew-note crew-wait');
    try {
      const response = await fetchImpl(PEOPLE_URL);
      if (!response.ok) throw new Error(`the list answered ${response.status}`);
      const payload = await response.json();
      const crew = crewFrom(payload);
      if (!crew.length) throw new Error('the list came back empty');
      const read = new Date();
      const expedition = Number.isFinite(payload.iss_expedition) ? payload.iss_expedition : null;

      const head = el('p', 'crew-head');
      head.append(
        document.createTextNode(
          `${crew.length} ${crew.length === 1 ? 'person is' : 'people are'} on the station right now`
        )
      );
      // Everyone else in space, so the station’s seven are in proportion. The
      // list carries a total for all of space; the difference is the crew of
      // Tiangong, which this panel deliberately leaves out.
      const inSpace = Number.isFinite(payload.number) ? payload.number : null;
      const elsewhere = inSpace !== null ? inSpace - crew.length : null;
      if (elsewhere > 0) {
        head.append(
          document.createTextNode(
            // A full stop, not a space: the two counts are two sentences, and
            // run together they read as "right now 10 people are in space".
            `. ${inSpace} people are in space altogether; the other ${elsewhere} are on Tiangong.`
          )
        );
      }

      // The expedition, named and dated, with the record it comes from: the
      // number is only useful if a reader can check it.
      let expeditionLine = null;
      if (expedition) {
        expeditionLine = el('p', 'crew-expedition');
        // The list dates the expedition itself, and its date is a day earlier
        // than the record’s own for the current one, so the sentence says whose
        // date it is rather than asserting a day.
        // Named source and date, in that order: "which this list dates to"
        // pointed at a list the reader has not met yet.
        const began = Number.isFinite(payload.expedition_start_date)
          ? `, dated ${dayText(payload.expedition_start_date)} in the people-in-space list`
          : '';
        expeditionLine.append(document.createTextNode(`Expedition ${expedition}${began}. `));
        if (typeof payload.expedition_url === 'string' && payload.expedition_url.startsWith('https://')) {
          const record = el('a', 'crew-link', 'The expedition record');
          record.href = payload.expedition_url;
          record.rel = 'noreferrer';
          expeditionLine.append(record);
        }
      }
      const list = el('ul', 'crew-list');
      for (const person of crew) list.append(rowFor(person));
      const source = el('p', 'crew-source');
      source.append(
        document.createTextNode(
          `Read at ${clockText(read)} from a public people-in-space list that follows launch and landing records. Days in orbit are counted from each launch date here, because the list’s own counts are not reliable. It is not a NASA feed, and it only knows what has been logged, so a crew change can take a day to appear. `
        )
      );
      const link = el('a', 'crew-link', 'The list itself');
      link.href = PEOPLE_URL;
      link.rel = 'noreferrer';
      source.append(link);
      // The list is read once and kept for the visit, so it needs a way to be
      // read again without reloading the page.
      const again = el('button', 'link-btn crew-again', 'Read the list again');
      again.type = 'button';
      again.addEventListener('click', () => {
        loaded = false;
        load();
      });

      panel.replaceChildren(head, ...(expeditionLine ? [expeditionLine] : []), list, source, again);
      loaded = true;
    } catch (error) {
      loaded = false;
      say(
        `The crew list did not load: ${error.message}. That is the source being unreachable, not an empty station. The button will ask again.`,
        'crew-note crew-fail'
      );
    }
  };

  button.addEventListener('click', () => {
    open = !open;
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Hide the crew list' : 'See who’s on the ISS right now';
    panel.hidden = !open;
    if (open && !loaded) load();
  });

  return wrap;
}
