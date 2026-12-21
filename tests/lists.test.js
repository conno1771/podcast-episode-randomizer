import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { exportJson, mergeLists, mergeSeed, readJsonText, readLists } from '../js/lists.js';

const morbid = JSON.parse(readFileSync(new URL('../data/morbid.json', import.meta.url), 'utf8'));
const listA = (...episodes) => ({ show: 'A', episodes });
const titles = (show) => show.episodes.map((episode) => episode.title);

test('first launch loads all 918 Morbid episodes, and the next launch changes nothing', () => {
  const first = mergeSeed([], {}, 'morbid.json', morbid);
  assert.equal(first.shows[0].name, 'Morbid');
  assert.equal(new Set(first.shows[0].episodes.map((episode) => episode.id)).size, 918);
  const second = mergeSeed(first.shows, first.seen, 'morbid.json', morbid);
  assert.equal(second.shows, first.shows);
  assert.equal(second.seen, first.seen);
});

test('later launches add new entries, and removed ones stay gone', () => {
  const { shows, seen } = mergeSeed([], {}, 'a.json', listA('one', 'two'));
  const changed = [{ ...shows[0], name: 'Renamed', episodes: shows[0].episodes.slice(1) }];
  const next = mergeSeed(changed, seen, 'a.json', listA('one', 'two', 'three'));
  assert.equal(next.shows.length, 1);
  assert.deepEqual(titles(next.shows[0]), ['two', 'three']);
});

test('a deleted show stays deleted even when its file gets new episodes', () => {
  const { seen } = mergeSeed([], {}, 'a.json', listA('one'));
  assert.deepEqual(mergeSeed([], seen, 'a.json', listA('one', 'two')).shows, []);
});

test('bundled files ignore listened, and a second file adds a second show', () => {
  const first = mergeSeed([], {}, 'a.json', listA({ title: 'one', listened: true }));
  const { shows } = mergeSeed(first.shows, first.seen, 'b.json', { show: 'B', episodes: ['x'] });
  assert.equal(shows[0].episodes[0].listened, undefined);
  assert.deepEqual(shows.map((show) => show.name), ['A', 'B']);
});

test('reads every accepted shape', () => {
  const names = (data) => readLists(data, 'file').lists.map((list) => [list.name, list.episodes.length]);
  assert.deepEqual(names(['a', 'b']), [['file', 2]]);
  assert.deepEqual(names([{ title: 'a' }]), [['file', 1]]);
  for (const key of ['show', 'name', 'title', 'podcast']) {
    assert.deepEqual(names({ [key]: 'X', episodes: ['a'] }), [['X', 1]]);
  }
  assert.deepEqual(names({ shows: [{ show: 'X', episodes: ['a'] }, { show: 'Y', episodes: ['b'] }] }), [['X', 1], ['Y', 1]]);
  assert.deepEqual(names({ X: ['a'], Y: ['b', 'c'] }), [['X', 1], ['Y', 2]]);
});

test('maps other field names, keeps extras and counts skipped entries', () => {
  const entry = { name: 'T', link: 'https://x.y', summary: 'S', pubDate: 'Tue, 01 May 2018 07:00:00 GMT', episode: '7', played: true, type: 'bonus' };
  const { lists, skipped } = readLists([entry, { number: 3 }, { url: 'https://x.y' }, null], 'file');
  const { id, ...first } = lists[0].episodes[0];
  assert.deepEqual(first, { title: 'T', url: 'https://x.y', description: 'S', date: '2018-05-01', number: 7, listened: true, type: 'bonus' });
  assert.equal(lists[0].episodes[1].title, 'Episode 3');
  assert.equal(skipped, 2);
});

test('broken or empty files are refused', () => {
  assert.throws(() => readJsonText('{"show": ', 'f'), /valid JSON/);
  for (const text of ['{}', '[]', '3', 'null', '{"show":"X","episodes":[]}']) {
    assert.throws(() => readJsonText(text, 'f'), /No episodes/);
  }
});

test('merging skips duplicates and carries listened marks over', () => {
  const saved = mergeLists([], readLists(listA({ number: 1, title: 'one' }, { number: 2, title: 'two', listened: true })).lists).shows;
  const incoming = { show: 'a', episodes: [{ number: '1', title: 'one', listened: true }, { number: 2, title: 'two' }, { number: 1, title: 'other' }] };
  const result = mergeLists(saved, readLists(incoming).lists);
  assert.deepEqual([result.added, result.updated, result.duplicates], [1, 1, 1]);
  assert.deepEqual(result.shows[0].episodes.map((episode) => Boolean(episode.listened)), [true, true, false]);
  assert.equal(saved[0].episodes[0].listened, undefined);
});

test('an export imports back the same on another device', () => {
  const { shows } = mergeSeed([], {}, 'morbid.json', morbid);
  shows[0].episodes[5].listened = true;
  const withoutIds = (show) => show.episodes.map(({ id, ...episode }) => episode);
  for (const all of [true, false]) {
    const copy = mergeLists([], readJsonText(exportJson(shows, all), 'f').lists).shows;
    assert.deepEqual(withoutIds(copy[0]), withoutIds(shows[0]));
  }
});
