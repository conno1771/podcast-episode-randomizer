import assert from 'node:assert/strict';
import test from 'node:test';
import { pickEpisode } from '../js/random.js';

const pool = ['a', 'b', 'c', 'd'].map((id) => ({ episode: { id } }));

test('never repeats the last pick unless it is the only one', () => {
  for (let i = 0; i < 500; i++) assert.notEqual(pickEpisode(pool, 'b').episode.id, 'b');
  assert.equal(pickEpisode(pool.slice(0, 1), 'a').episode.id, 'a');
});

test('every episode gets an equal share', () => {
  const counts = {};
  for (let i = 0; i < 4000; i++) {
    const { id } = pickEpisode(pool, null, () => i / 4000).episode;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  assert.deepEqual(counts, { a: 1000, b: 1000, c: 1000, d: 1000 });
});
