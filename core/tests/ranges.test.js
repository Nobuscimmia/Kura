// Bulk series add: range parsing/formatting and progression-field detection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRanges, formatRanges, progressionField, progressionLabel, buildSeriesItems } from '../domain/ranges.js';

test('parseRanges handles singles, ranges, reversed, dupes, junk', () => {
  assert.deepEqual([...parseRanges('1-4')].sort((a, b) => a - b), [1, 2, 3, 4]);
  assert.deepEqual([...parseRanges('3, 1, 3')].sort((a, b) => a - b), [1, 3]);
  assert.deepEqual([...parseRanges('5-3')].sort((a, b) => a - b), [3, 4, 5]); // reversed
  assert.deepEqual([...parseRanges('1-3; 7,  9-10')].sort((a, b) => a - b), [1, 2, 3, 7, 9, 10]);
  assert.deepEqual([...parseRanges('abc, -, 2')], [2]);
  assert.deepEqual([...parseRanges('')], []);
});

test('parseRanges clamps to max and drops zero/negatives', () => {
  assert.deepEqual([...parseRanges('8-99', 10)].sort((a, b) => a - b), [8, 9, 10]);
  assert.deepEqual([...parseRanges('0, 1')], [1]);
});

test('formatRanges compacts consecutive numbers', () => {
  assert.equal(formatRanges([1, 2, 3, 7, 9, 10, 11]), '1-3, 7, 9-11');
  assert.equal(formatRanges([5]), '5');
  assert.equal(formatRanges([]), '');
  assert.equal(formatRanges(new Set([2, 1])), '1-2');
});

test('progressionField finds volume/issue_number, labels differ', () => {
  const manga = [{ key: 'series', type: 'text' }, { key: 'volume', type: 'number' }];
  const comics = [{ key: 'issue_number', type: 'number' }];
  const books = [{ key: 'author', type: 'text' }];
  assert.equal(progressionField(manga).key, 'volume');
  assert.equal(progressionField(comics).key, 'issue_number');
  assert.equal(progressionField(books), null);
  assert.equal(progressionLabel('volume', 3), 'Vol. 3');
  assert.equal(progressionLabel('issue_number', 3), '#3');
});

test('buildSeriesItems creates one record per number with shared data', () => {
  const records = buildSeriesItems({
    collectionId: 'col-1',
    series: '  Berserk ',
    numbers: new Set([3, 1, 2]),
    progKey: 'volume',
    sharedFields: { author: 'Kentaro Miura', publisher: 'Panini' },
    hasSeriesField: true,
    totalVolumes: 41,
    condition: 'mint',
    perPrice: 5.5,
    currency: 'EUR',
  });
  assert.equal(records.length, 3);
  assert.deepEqual(records.map((r) => r.name), ['Berserk Vol. 1', 'Berserk Vol. 2', 'Berserk Vol. 3']);
  const f = JSON.parse(records[2].fields_json);
  assert.equal(f.volume, 3);
  assert.equal(f.series, 'Berserk');
  assert.equal(f.total_volumes, 41);
  assert.equal(f.author, 'Kentaro Miura');
  assert.equal(records[0].purchase_price, 5.5);
  assert.equal(records[0].condition, 'mint');
  assert.equal(records[0].collection_id, 'col-1');

  // comics variant: no series field, no total
  const comics = buildSeriesItems({
    collectionId: 'c', series: 'Dylan Dog', numbers: [400], progKey: 'issue_number',
  });
  assert.equal(comics[0].name, 'Dylan Dog #400');
  assert.equal(JSON.parse(comics[0].fields_json).series, undefined);
  assert.equal(comics[0].condition, null);
});
