// Spreadsheet import: column auto-detection + row->item conversion, and the
// CSV/AoA round-trip used by export/import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectMapping, rowsToItems, parseNum, norm } from '../importing/columns.js';
import { itemsToAoA, aoaToCsv, parseCsv, splitHeader } from '../reports/sheet.js';

const TCG_DEFS = [{ key: 'game' }, { key: 'set' }, { key: 'card_number' }, { key: 'rarity' }];

test('detects the real Magic sheet headers (IT, with quotes/spaces)', () => {
  const headers = ["QUANTITA'", 'NOME ', 'EDIZIONE ', 'COSTO DI ACQUISTO '];
  const m = detectMapping(headers, TCG_DEFS);
  assert.deepEqual(m, ['quantity', 'name', 'set', 'purchase_price']);
});

test('English + custom-field headers, underscore keys round-trip', () => {
  const headers = ['Name', 'Qty', 'Condition', 'Value', 'Card number', 'Rarity'];
  const m = detectMapping(headers, TCG_DEFS);
  assert.deepEqual(m, ['name', 'quantity', 'condition', 'current_value', 'card_number', 'rarity']);
});

test('rows -> items: trims, parses numbers, routes base vs custom fields', () => {
  const headers = ["QUANTITA'", 'NOME ', 'EDIZIONE ', 'COSTO DI ACQUISTO '];
  const m = detectMapping(headers, TCG_DEFS);
  const rows = [
    ['1', 'Squee, Nababbo Goblin', 'Commander Masters (CMM) ', '0,34'],
    ['2', '  Sliver of Hope  ', '\nMystery Booster (CMB2)', '1.30'],
    ['', '', '', ''], // empty -> skipped
  ];
  const items = rowsToItems(rows, m, { collectionId: 'c1', currency: 'EUR' });
  assert.equal(items.length, 2);
  assert.equal(items[0].name, 'Squee, Nababbo Goblin');
  assert.equal(items[0].quantity, 1);
  assert.equal(items[0].purchase_price, 0.34);
  assert.equal(JSON.parse(items[0].fields_json).set, 'Commander Masters (CMM)');
  assert.equal(items[1].name, 'Sliver of Hope');
  assert.equal(items[1].quantity, 2);
  assert.equal(items[1].purchase_price, 1.30);
});

test('parseNum handles comma decimals, currency symbols, thousands', () => {
  assert.equal(parseNum('1,14'), 1.14);
  assert.equal(parseNum('€2.05'), 2.05);
  assert.equal(parseNum('1.234,50'), 1234.5);
  assert.equal(parseNum(''), null);
  assert.equal(norm("QUANTITA' "), 'quantita');
});

test('export AoA -> CSV -> parse -> import reproduces the items', () => {
  const items = [{
    name: 'Charizard', quantity: 2, condition: 'near_mint',
    purchase_price: 5, current_value: 250, currency: 'EUR', notes: 'holo, "graded"',
    fields_json: JSON.stringify({ game: 'Pokemon', set: 'Base Set', card_number: '4' }),
  }];
  const aoa = itemsToAoA(items, TCG_DEFS, { labelOf: (d) => d.key });
  const csv = aoaToCsv(aoa);
  const { headers, rows } = splitHeader(parseCsv(csv));
  const m = detectMapping(headers, TCG_DEFS);
  const back = rowsToItems(rows, m, { collectionId: 'c1' });
  assert.equal(back.length, 1);
  assert.equal(back[0].name, 'Charizard');
  assert.equal(back[0].quantity, 2);
  assert.equal(back[0].current_value, 250);
  assert.equal(back[0].notes, 'holo, "graded"'); // quotes/comma survive CSV
  assert.equal(JSON.parse(back[0].fields_json).set, 'Base Set');
});

test('parseCsv picks the semicolon delimiter when it dominates', () => {
  const rows = parseCsv('Name;Qty\r\nGoku;3\r\n');
  assert.deepEqual(rows, [['Name', 'Qty'], ['Goku', '3']]);
});
