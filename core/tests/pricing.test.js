// Pricing v1.3: source mappers, query building, series math, movers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  median, mapEbaySearch, mapPriceCharting, buildQuery, preferredSource, shouldAutoRefresh,
} from '../pricing/sources.js';
import { buildItemSeries, buildCollectionSeries, topMovers } from '../pricing/history.js';

const DAY = 86400000;

test('median is robust to outliers and empty input', () => {
  assert.equal(median([10, 12, 11, 500]), 11.5); // scam listing does not skew
  assert.equal(median([5]), 5);
  assert.equal(median([]), null);
  assert.equal(median([NaN, 3, 1]), 2);
});

test('eBay mapper takes the median of same-currency prices', () => {
  const hit = mapEbaySearch({ itemSummaries: [
    { price: { value: '10.00', currency: 'EUR' } },
    { price: { value: '14.00', currency: 'EUR' } },
    { price: { value: '999.99', currency: 'USD' } }, // different currency, ignored
    { price: { value: '12.00', currency: 'EUR' } },
  ] });
  assert.equal(hit.value, 12);
  assert.equal(hit.currency, 'EUR');
  assert.equal(hit.samples, 3);
  assert.equal(mapEbaySearch({ itemSummaries: [] }), null);
});

test('PriceCharting mapper prefers CIB, converts cents, rejects errors', () => {
  assert.deepEqual(mapPriceCharting({ 'cib-price': 4550, 'loose-price': 2000, 'product-name': 'Zelda OoT' }),
    { value: 45.5, currency: 'USD', product: 'Zelda OoT' });
  assert.equal(mapPriceCharting({ 'loose-price': 2000 }).value, 20);
  assert.equal(mapPriceCharting({ status: 'error' }), null);
  assert.equal(mapPriceCharting({}), null);
});

test('buildQuery combines name and identifying fields, capped at 100 chars', () => {
  assert.equal(buildQuery({ name: 'Zelda Ocarina of Time' }, { platform: 'N64' }), 'Zelda Ocarina of Time N64');
  assert.equal(buildQuery({ name: 'X' }, {}), 'X');
  assert.equal(buildQuery({ name: 'A'.repeat(200) }, {}).length, 100);
});

test('preferredSource routes games to PriceCharting, the rest to eBay', () => {
  const both = { hasEbay: true, hasPriceCharting: true };
  assert.equal(preferredSource('tpl_retrogames', both), 'pricecharting');
  assert.equal(preferredSource('tpl_manga', both), 'ebay');
  assert.equal(preferredSource('tpl_manga', { hasEbay: false, hasPriceCharting: true }), 'pricecharting');
  assert.equal(preferredSource('tpl_manga', { hasEbay: false, hasPriceCharting: false }), null);
});

test('shouldAutoRefresh respects the staleness window', () => {
  assert.equal(shouldAutoRefresh(null), true);
  assert.equal(shouldAutoRefresh(Date.now() - 8 * DAY, 7), true);
  assert.equal(shouldAutoRefresh(Date.now() - 2 * DAY, 7), false);
});

test('buildCollectionSeries sums last-known values per day (quantity-aware)', () => {
  const items = [
    { id: 'a', purchase_price: 10, quantity: 1 },
    { id: 'b', purchase_price: null, quantity: 2 },
  ];
  const hist = {
    a: [{ checked_at: 1 * DAY, value: 12 }, { checked_at: 3 * DAY, value: 20 }],
    b: [{ checked_at: 2 * DAY, value: 5 }],
  };
  const series = buildCollectionSeries(items, hist);
  assert.deepEqual(series.map((p) => p.value), [
    12,        // day1: a=12, b unknown
    12 + 10,   // day2: a=12, b=5*2
    20 + 10,   // day3: a=20, b=5*2
  ]);
});

test('topMovers ranks by absolute % change and skips flat/single-point items', () => {
  const items = [{ id: 'up', name: 'Up' }, { id: 'down', name: 'Down' }, { id: 'flat', name: 'Flat' }, { id: 'one', name: 'One' }];
  const hist = {
    up: [{ checked_at: 1, value: 10 }, { checked_at: 2, value: 15 }],   // +50%
    down: [{ checked_at: 1, value: 100 }, { checked_at: 2, value: 20 }], // -80%
    flat: [{ checked_at: 1, value: 9 }, { checked_at: 2, value: 9 }],
    one: [{ checked_at: 1, value: 3 }],
  };
  const movers = topMovers(items, hist);
  assert.deepEqual(movers.map((m) => m.item.id), ['down', 'up']);
  assert.equal(movers[0].pct, -80);
  assert.equal(movers[1].delta, 5);
});
