// The diary that accumulates: one page a day, kept in this browser.
//
// Nothing leaves the device. There is no account to sign into and no server to
// lose it on, which also means a reader who clears their browser data loses the
// diary - so the page says that plainly rather than implying a keepsake that
// survives a new phone.

const KEY = 'voc.diary';
const LIMIT = 400;

/** The browser's storage, or nothing if it has been switched off. */
export function browserStore() {
  try {
    const store = window.localStorage;
    store.getItem(KEY);
    return store;
  } catch (error) {
    return null;
  }
}

/** The day a reading belongs to, in the reader's own timezone. */
export function dayKey(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Every kept entry, oldest first, so the diary reads the way a diary reads. */
export function readEntries(store = browserStore()) {
  if (!store) return [];
  try {
    const raw = JSON.parse(store.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((entry) => entry && typeof entry.day === 'string' && typeof entry.entry === 'string')
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  } catch (error) {
    return [];
  }
}

/**
 * Keep today's entry. One page a day: the first reading of the day is the page
 * that stays, so asking again later does not overwrite the morning.
 */
export function keepEntry(entry, store = browserStore()) {
  const entries = readEntries(store);
  if (entries.some((kept) => kept.day === entry.day)) {
    return { entries, added: false };
  }
  const next = [...entries, entry].slice(-LIMIT);
  writeEntries(next, store);
  return { entries: next, added: true };
}

export function writeEntries(entries, store = browserStore()) {
  if (!store) return false;
  try {
    store.setItem(KEY, JSON.stringify(entries));
    return true;
  } catch (error) {
    // A full or blocked store: the page says it could not keep it.
    return false;
  }
}

export function forgetEntries(store = browserStore()) {
  if (!store) return;
  try {
    store.removeItem(KEY);
  } catch (error) {
    // Nothing to do.
  }
}
