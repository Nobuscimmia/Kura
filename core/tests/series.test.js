// Series folders: grouping by series + per-edition split, missing volumes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupBySeries } from '../domain/series.js';

const item = (name, fields, extra = {}) => ({
  id: name, name, fields_json: JSON.stringify(fields),
  quantity: 1, cover: null, ...extra,
});

test('groups by series, splits editions, computes missing and progress', () => {
  const items = [
    item('Berserk Vol. 1', { series: 'Berserk', volume: 1, total_volumes: 5 }, { purchase_price: 5 }),
    item('Berserk Vol. 2', { series: 'Berserk', volume: 2, total_volumes: 5 }, { current_value: 10 }),
    item('Berserk Vol. 5', { series: 'Berserk', volume: 5, total_volumes: 5 }),
    item('Berserk Deluxe Vol. 1', { series: 'Berserk', volume: 1, edition: 'Deluxe', total_volumes: 2 }),
    item('Berserk Deluxe Vol. 2', { series: 'Berserk', volume: 2, edition: 'Deluxe', total_volumes: 2 }),
    item('One Piece Vol. 100', { series: 'One Piece', volume: 100 }),
    item('Artbook', { author: 'X' }), // no series -> standalone
  ];

  const { seriesList, standalone } = groupBySeries(items);
  assert.equal(standalone.length, 1);
  assert.equal(seriesList.length, 2);
  assert.deepEqual(seriesList.map((s) => s.name), ['Berserk', 'One Piece']);

  const berserk = seriesList[0];
  assert.equal(berserk.count, 5);
  assert.equal(berserk.value, 15); // 5 paid + 10 current
  assert.equal(berserk.editions.length, 2);

  // standard edition first, sorted volumes, missing computed
  const std = berserk.editions[0];
  assert.equal(std.name, '');
  assert.deepEqual(std.items.map((i) => i.name), ['Berserk Vol. 1', 'Berserk Vol. 2', 'Berserk Vol. 5']);
  assert.equal(std.owned, 3);
  assert.equal(std.total, 5);
  assert.equal(std.missingText, '3-4');
  assert.equal(std.complete, false);

  const deluxe = berserk.editions[1];
  assert.equal(deluxe.name, 'Deluxe');
  assert.equal(deluxe.complete, true);
  assert.equal(deluxe.missingText, '');

  // series card progress uses the standard edition
  assert.equal(berserk.owned, 3);
  assert.equal(berserk.total, 5);
});

test('comics variant field acts as edition; no total -> no missing', () => {
  const { seriesList } = groupBySeries([
    item('DD #400', { series: 'Dylan Dog', issue_number: 400 }),
    item('DD #400 Variant', { series: 'Dylan Dog', issue_number: 400, variant: 'Variant Cover' }),
  ]);
  const dd = seriesList[0];
  assert.equal(dd.editions.length, 2);
  assert.deepEqual(dd.editions.map((e) => e.name), ['', 'Variant Cover']);
  assert.equal(dd.editions[0].missingText, '');
  assert.equal(dd.editions[0].complete, false);
});

test('cover comes from the first item that has one', () => {
  const { seriesList } = groupBySeries([
    item('A Vol. 1', { series: 'A', volume: 1 }),
    item('A Vol. 2', { series: 'A', volume: 2 }, { cover: 'photo.jpg' }),
  ]);
  assert.equal(seriesList[0].cover, 'photo.jpg');
});
