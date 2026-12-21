// Reading, merging and exporting episode lists.
import { newId } from './random.js';

const aliases = {
  title: ['name'],
  url: ['link'],
  description: ['summary'],
  date: ['pubDate', 'published'],
  number: ['episode'],
  listened: ['played'],
};

const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

export const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Dates like "Tue, 01 May 2018 07:00:00 GMT" become YYYY-MM-DD. Anything unreadable is kept as it was. */
function cleanDate(value) {
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? text : parsed.toISOString().slice(0, 10);
}

export function cleanNumber(value) {
  const text = String(value).trim();
  return /^\d+$/.test(text) ? Number(text) : text;
}

/** Turns one entry from a file into an episode, or null if it has no title and no number. */
function readEpisode(entry) {
  if (typeof entry === 'string') entry = { title: entry };
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;

  const episode = { ...entry };
  for (const [field, others] of Object.entries(aliases)) {
    for (const other of others) {
      if (isBlank(episode[field]) && !isBlank(episode[other])) {
        episode[field] = episode[other];
        delete episode[other];
      }
    }
    if (isBlank(episode[field])) delete episode[field];
  }

  if (episode.title === undefined && episode.number === undefined) return null;
  if (episode.number !== undefined) episode.number = cleanNumber(episode.number);
  episode.title = episode.title === undefined ? `Episode ${episode.number}` : String(episode.title).trim();
  if (episode.date !== undefined) episode.date = cleanDate(episode.date);
  if (episode.url !== undefined) episode.url = String(episode.url).trim();
  if (episode.description !== undefined) episode.description = String(episode.description);
  if ([true, 1, 'true'].includes(episode.listened)) episode.listened = true;
  else delete episode.listened;

  episode.id = newId();
  return episode;
}

function findLists(data, fallbackName) {
  if (Array.isArray(data)) return [{ name: fallbackName, entries: data }];
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.shows)) return data.shows.flatMap((show) => findLists(show, fallbackName));
  if (Array.isArray(data.episodes)) {
    const name = [data.show, data.name, data.title, data.podcast].find((value) => !isBlank(value));
    return [{ name: String(name ?? fallbackName).trim(), entries: data.episodes }];
  }
  return Object.entries(data)
    .filter(([, value]) => Array.isArray(value))
    .map(([name, entries]) => ({ name, entries }));
}

/** Reads parsed JSON in any accepted shape. Throws if there are no episodes in it. */
export function readLists(data, fallbackName) {
  let skipped = 0;
  const lists = findLists(data, fallbackName).map(({ name, entries }) => {
    const episodes = entries.map(readEpisode).filter(Boolean);
    skipped += entries.length - episodes.length;
    return { name, episodes };
  });
  if (!lists.some((list) => list.episodes.length)) throw new Error('No episodes found.');
  return { lists, skipped };
}

export function readJsonText(text, fallbackName) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error("This isn't valid JSON.");
  }
  return readLists(data, fallbackName);
}

const matchKey = (episode) => JSON.stringify([String(episode.number ?? ''), episode.title]);

/** Merges imported lists into the saved shows, matching shows by name and episodes by number and title. */
export function mergeLists(shows, lists) {
  const result = [...shows];
  let added = 0;
  let updated = 0;
  let duplicates = 0;

  for (const list of lists) {
    let index = result.findIndex((show) => sameName(show.name, list.name));
    if (index === -1) index = result.push({ id: newId(), name: list.name, episodes: [] }) - 1;

    const episodes = [...result[index].episodes];
    const positions = new Map(episodes.map((episode, i) => [matchKey(episode), i]));
    for (const episode of list.episodes) {
      const position = positions.get(matchKey(episode));
      if (position === undefined) {
        positions.set(matchKey(episode), episodes.push(episode) - 1);
        added++;
      } else if (episode.listened && !episodes[position].listened) {
        episodes[position] = { ...episodes[position], listened: true };
        updated++;
      } else {
        duplicates++;
      }
    }
    result[index] = { ...result[index], episodes };
  }
  return { shows: result, added, updated, duplicates };
}

const exportShow = (show) => ({ show: show.name, episodes: show.episodes.map(({ id, ...episode }) => episode) });

export function exportJson(shows, all) {
  return JSON.stringify(all ? { shows: shows.map(exportShow) } : exportShow(shows[0]), null, 2);
}

/** Identifies an entry in a bundled file, so it's only ever loaded once. */
const seedKey = (episode) => episode.url || matchKey(episode);

/**
 * Adds anything new from a bundled file.
 * `seen` maps each file to the show it created and the entries already loaded, so removed ones stay gone.
 */
export function mergeSeed(shows, seen, file, data) {
  const [list] = readLists(data, file.replace(/\.json$/i, '')).lists;
  const { name } = list;
  const episodes = list.episodes.map(({ listened, ...episode }) => episode);
  const record = seen[file];

  if (!record) {
    const merged = mergeLists(shows, [{ name, episodes }]).shows;
    const { id } = merged.find((show) => sameName(show.name, name));
    return { shows: merged, seen: { ...seen, [file]: { showId: id, entries: episodes.map(seedKey) } } };
  }

  const known = new Set(record.entries);
  const fresh = episodes.filter((episode) => !known.has(seedKey(episode)));
  if (!fresh.length) return { shows, seen };
  // If the show was deleted there's nothing to add to, so it stays deleted.
  return {
    shows: shows.map((show) => (show.id === record.showId ? { ...show, episodes: [...show.episodes, ...fresh] } : show)),
    seen: { ...seen, [file]: { ...record, entries: [...record.entries, ...fresh.map(seedKey)] } },
  };
}
