// TCG v1.4: card-number parsing, set completion, deck stats, exports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cardNumber, setCompletion, missingListText, deckStats, deckExportText, tradeListText,
} from '../domain/tcg.js';

const card = (name, set, num) => ({
  id: name, name, fields_json: JSON.stringify({ set, card_number: num }),
});

test('cardNumber parses common formats', () => {
  assert.equal(cardNumber({ card_number: '4/102' }), 4);
  assert.equal(cardNumber({ card_number: 'SV045' }), 45);
  assert.equal(cardNumber({ card_number: 'TG12/TG30' }), 12);
  assert.equal(cardNumber({ card_number: '' }), null);
  assert.equal(cardNumber({}), null);
});

test('setCompletion matches by set name or code, computes missing', () => {
  const set = { name: 'Base Set', code: 'BS1', total_cards: 5 };
  const items = [
    card('Charizard', 'Base Set', '4/102'),      // matched by name
    card('Blastoise', 'bs1', '2/102'),           // matched by code, case-insensitive
    card('Pikachu', 'Jungle', '60/64'),          // other set: excluded
    card('Charizard dup', 'Base Set', '4/102'),  // duplicate number: counted once
    card('Alakazam', 'Base Set', '1/102'),
  ];
  const c = setCompletion(set, items);
  assert.equal(c.cards.length, 4);
  assert.equal(c.owned, 3);                       // {1, 2, 4}
  assert.equal(c.pct, 60);
  assert.deepEqual(c.missing, [3, 5]);
  assert.equal(c.missingText, '3, 5');
  assert.equal(c.complete, false);

  const done = setCompletion({ name: 'S', total_cards: 2 }, [card('a', 'S', '1'), card('b', 'S', '2')]);
  assert.equal(done.complete, true);
  assert.ok(missingListText({ name: 'S' }, done).includes('COMPLETE'));
});

test('missingListText produces a shareable want list', () => {
  const set = { name: 'Base Set', code: 'BS1' };
  const text = missingListText(set, { owned: 3, total: 5, missing: [3, 5], missingText: '3, 5' });
  assert.ok(text.includes('Base Set (BS1) - 3/5'));
  assert.ok(text.includes('#3'));
  assert.ok(text.includes('#5'));
});

test('deckStats counts main/side and flags over-limit copies', () => {
  const cards = [
    { name: 'Bolt', qty: 4, sideboard: 0 },
    { name: 'Rift', qty: 5, sideboard: 0 },   // over 4x
    { name: 'Duress', qty: 2, sideboard: 1 },
  ];
  const s = deckStats(cards, 4);
  assert.equal(s.mainCount, 9);
  assert.equal(s.sideCount, 2);
  assert.deepEqual(s.overLimit, ['Rift']);
  assert.deepEqual(deckStats(cards, 0).overLimit, []); // 0 = no limit
});

test('deckExportText emits the standard list format', () => {
  const text = deckExportText({ name: 'Mono Red' }, [
    { name: 'Lightning Bolt', qty: 4, sideboard: 0 },
    { name: 'Duress', qty: 2, sideboard: 1 },
  ]);
  assert.ok(text.startsWith('// Mono Red\n4 Lightning Bolt'));
  assert.ok(text.includes('Sideboard:\n2 Duress'));
});

test('tradeListText groups by collection with qty/condition/value', () => {
  const text = tradeListText([
    { name: 'Charizard', collection_name: 'Pokemon', quantity: 2, condition: 'near_mint', current_value: 80 },
    { name: 'Slowpoke', collection_name: 'Pokemon', quantity: 1 },
    { name: 'Berserk 1', collection_name: 'Manga', quantity: 1, purchase_price: 5 },
  ]);
  assert.ok(text.includes('== Pokemon =='));
  assert.ok(text.includes('- Charizard x2 [near_mint] ~80'));
  assert.ok(text.includes('== Manga =='));
  assert.ok(text.includes('- Berserk 1 ~5'));
});
