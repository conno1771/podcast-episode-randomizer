// The only module that touches localStorage.
const prefix = 'picker:v1:';
const showKey = (id) => `${prefix}show:${id}`;
const defaultPrefs = { show: 'all', skip: true, palette: 'forest' };

function read(key, fallback) {
  const text = localStorage.getItem(key);
  return text === null ? fallback : JSON.parse(text);
}

function write(key, text) {
  if (text === null) localStorage.removeItem(key);
  else localStorage.setItem(key, text);
}

export function loadState() {
  return {
    shows: read(`${prefix}shows`, []).map((show) => ({ ...show, episodes: read(showKey(show.id), []) })),
    seen: read(`${prefix}seen`, {}),
    prefs: { ...defaultPrefs, ...read(`${prefix}prefs`, {}) },
  };
}

/** Writes only what changed. If any write fails, puts the earlier values back and throws. */
export function saveState(before, after) {
  const changes = new Map();
  const oldShows = new Map(before.shows.map((show) => [show.id, show]));
  for (const show of after.shows) {
    if (oldShows.get(show.id)?.episodes !== show.episodes) changes.set(showKey(show.id), show.episodes);
    oldShows.delete(show.id);
  }
  if (before.shows !== after.shows) changes.set(`${prefix}shows`, after.shows.map(({ id, name }) => ({ id, name })));
  if (before.seen !== after.seen) changes.set(`${prefix}seen`, after.seen);
  if (before.prefs !== after.prefs) changes.set(`${prefix}prefs`, after.prefs);
  for (const id of oldShows.keys()) changes.set(showKey(id), null); // deleted shows

  const undo = [];
  try {
    for (const [key, value] of changes) {
      undo.unshift([key, localStorage.getItem(key)]);
      write(key, value === null ? null : JSON.stringify(value));
    }
  } catch (error) {
    for (const [key, text] of undo) write(key, text);
    throw error;
  }
}
