// v1.5: CSV escaping, shelf-mode parsing, slug keys, PDF smoke test.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || { kuraNative: { invoke: async () => { throw new Error('no net'); } } };

const { csvEscape, itemsToCsv } = await import('../reports/csv.js');
const { parseShelfResult } = await import('../ai/vision.js');
const { buildInsuranceReport } = await import('../reports/pdf.js');
const { slugify } = await import('../domain/slug.js');

test('csvEscape quotes commas, quotes and newlines', () => {
  assert.equal(csvEscape('plain'), 'plain');
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('line\nbreak'), '"line\nbreak"');
  assert.equal(csvEscape(null), '');
});

test('itemsToCsv emits base columns + category fields with custom labels', () => {
  const csv = itemsToCsv(
    [{ name: 'Berserk, Vol 1', condition: 'mint', quantity: 1, purchase_price: 5,
       currency: 'EUR', for_trade: 1, fields_json: '{"author":"Miura"}' }],
    [{ key: 'author', label_key: 'field.author' }],
    { labelOf: (d) => 'Autore' });
  const [head, row] = csv.trim().split('\r\n');
  assert.ok(head.endsWith(',Autore'));
  assert.ok(row.startsWith('"Berserk, Vol 1",mint,1,5'));
  assert.ok(row.endsWith(',Miura'));
  assert.ok(row.includes(',1,')); // for_trade as 1
});

test('parseShelfResult handles arrays, fences, single-object and garbage', () => {
  const arr = parseShelfResult('```json\n[{"name":"A","fields":{}},{"name":"B","confidence":0.7,"fields":{"set":"X"}},{"fields":{}}]\n```');
  assert.equal(arr.length, 2); // nameless entry dropped
  assert.equal(arr[1].fields.set, 'X');
  // model answered with a single object instead of an array
  assert.equal(parseShelfResult('{"name":"Solo","fields":{}}')[0].name, 'Solo');
  assert.deepEqual(parseShelfResult('cannot help'), []);
  assert.deepEqual(parseShelfResult(''), []);
});

test('slugify produces stable ascii keys', () => {
  assert.equal(slugify('Anno di produzione'), 'anno_di_produzione');
  assert.equal(slugify('Città / Località'), 'citta_localita');
  assert.equal(slugify('   '), 'campo');
});

test('buildInsuranceReport produces a real multi-item PDF', async () => {
  const bytes = await buildInsuranceReport({
    dateText: '11 lug 2026',
    collections: [{
      name: 'Carte Pokemon', categoryName: 'Carte TCG', subtotalText: '1.035,00 €',
      items: Array.from({ length: 60 }, (_, i) => ({
        name: `Carta ${i + 1}`, quantity: 1, conditionText: 'Near Mint',
        paidText: '10,00 €', valueText: '17,25 €', current_value: 17.25,
      })),
    }],
    totals: { items: 60, valueText: '1.035,00 €', spentText: '600,00 €' },
    labels: {
      app: 'Kura', title: 'Report assicurativo', totalItems: 'Oggetti',
      totalValue: 'Valore', totalSpent: 'Speso', item: 'Oggetto',
      condition: 'Condizione', qty: 'Qta', paid: 'Pagato', value: 'Valore',
      subtotal: 'Subtotale', note: 'Nota legale.',
    },
  });
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(String.fromCharCode(...bytes.slice(0, 5)), '%PDF-');
  assert.ok(bytes.length > 5000);
});
