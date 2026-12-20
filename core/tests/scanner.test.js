// Scanner v1.2: defensive AI-response parsing, prompt building, barcode mappers.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// vision.js/barcode.js import platform (window-dependent) — stub it first
globalThis.window = globalThis.window || { kuraNative: { invoke: async () => { throw new Error('no net in tests'); } } };

const { parseScanResult, buildScanPrompt } = await import('../ai/vision.js');
const { mapGoogleBook, mapUpcItem, cleanCode, isISBN } = await import('../lookup/barcode.js');

test('parseScanResult handles clean JSON, fences, prose and garbage', () => {
  assert.deepEqual(parseScanResult('{"name":"Berserk Vol. 1","confidence":0.9,"fields":{"author":"Miura"}}'), {
    name: 'Berserk Vol. 1', confidence: 0.9, fields: { author: 'Miura' },
  });
  // markdown fences + prose around the object
  const fenced = 'Sure! Here is the JSON:\n```json\n{"name":"Charizard","fields":{"set":"Base Set"}}\n```\nHope it helps!';
  assert.equal(parseScanResult(fenced).name, 'Charizard');
  assert.equal(parseScanResult(fenced).confidence, null);
  // garbage
  assert.equal(parseScanResult('I cannot identify this image.'), null);
  assert.equal(parseScanResult('{"fields":{}}'), null); // no name
  assert.equal(parseScanResult(''), null);
  assert.equal(parseScanResult('{broken json'), null);
});

test('buildScanPrompt lists the category fields with types and options', () => {
  const p = buildScanPrompt([
    { key: 'author', type: 'text' },
    { key: 'rarity', type: 'select', options: ['Common', 'Rare'] },
  ]);
  assert.ok(p.includes('"author" (text)'));
  assert.ok(p.includes('"rarity" (select, one of: Common | Rare)'));
  assert.ok(p.includes('ONLY a JSON object'));
});

test('ISBN detection and code cleaning', () => {
  assert.equal(cleanCode('978-88-345-6789-0'), '9788834567890');
  assert.equal(isISBN('9788834567890'), true);
  assert.equal(isISBN('885909031X'.replace('X', 'X')), true); // ISBN-10 with X
  assert.equal(isISBN('4902370542912'), false); // EAN (not 978/979)
});

test('Google Books mapper extracts title, authors, publisher, year, isbn13', () => {
  const hit = mapGoogleBook({
    items: [{ volumeInfo: {
      title: 'Norwegian Wood',
      authors: ['Haruki Murakami'],
      publisher: 'Einaudi',
      publishedDate: '2006-05-01',
      industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788806181820' }],
    } }],
  });
  assert.equal(hit.name, 'Norwegian Wood');
  assert.equal(hit.fields.author, 'Haruki Murakami');
  assert.equal(hit.fields.publisher, 'Einaudi');
  assert.equal(hit.fields.year, 2006);
  assert.equal(hit.fields.isbn, '9788806181820');
  assert.equal(mapGoogleBook({ totalItems: 0 }), null);
});

test('UPCitemdb mapper extracts title and brand', () => {
  const hit = mapUpcItem({ items: [{ title: 'Amiibo Link', brand: 'Nintendo' }] });
  assert.equal(hit.name, 'Amiibo Link');
  assert.equal(hit.fields.brand, 'Nintendo');
  assert.equal(mapUpcItem({ items: [] }), null);
});
