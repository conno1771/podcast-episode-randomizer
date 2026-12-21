/** Makes an id. crypto.randomUUID isn't available over plain http, which is how a phone reaches the local server. */
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function randomItem(items, random = Math.random) {
  return items[Math.floor(random() * items.length)];
}

export function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Every episode has an equal chance, but never the last one again unless it's the only one left. */
export function pickEpisode(pool, lastId, random = Math.random) {
  const candidates = pool.length > 1 ? pool.filter((item) => item.episode.id !== lastId) : pool;
  return randomItem(candidates, random);
}
