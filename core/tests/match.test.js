// Match mode domain logic (pure, no platform).
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetByKey, createMatch, adjust, halve, undo } from '../domain/match.js';

test('magic: life to 0 loses, opponent wins', () => {
  const m = createMatch(presetByKey('magic'), 2);
  assert.equal(m.players[0].life, 20);
  adjust(m, 0, 'life', -20);
  assert.equal(m.players[0].out, true);
  assert.equal(m.winner, 1);
});

test('magic: 10 poison counters eliminate', () => {
  const m = createMatch(presetByKey('magic'), 2);
  for (let i = 0; i < 10; i++) adjust(m, 1, 'poison', +1);
  assert.equal(m.players[1].out, true);
  assert.equal(m.winner, 0);
});

test('commander: 21 commander damage eliminates, 40 starting life', () => {
  const m = createMatch(presetByKey('commander'), 2);
  assert.equal(m.players[0].life, 40);
  adjust(m, 0, 'cmd', +21);
  assert.equal(m.winner, 1);
});

test('commander multiplayer: last player standing wins', () => {
  const m = createMatch(presetByKey('commander'), 4);
  adjust(m, 0, 'life', -40);
  adjust(m, 1, 'life', -40);
  assert.equal(m.winner, null);
  adjust(m, 3, 'life', -40);
  assert.equal(m.winner, 2);
});

test('yugioh: halving rounds up', () => {
  const m = createMatch(presetByKey('yugioh'), 2);
  assert.equal(m.players[0].life, 8000);
  adjust(m, 0, 'life', -7995); // 5 left
  assert.equal(halve(m, 0), 3);
  assert.equal(halve(m, 0), 2);
});

test('pokemon: taking all 6 prizes wins (zero is a win)', () => {
  const m = createMatch(presetByKey('pokemon'), 2);
  for (let i = 0; i < 6; i++) adjust(m, 0, 'life', -1);
  assert.equal(m.winner, 0);
});

test('lorcana: 20 lore wins, lore never goes below 0', () => {
  const m = createMatch(presetByKey('lorcana'), 2);
  adjust(m, 1, 'life', -5);
  assert.equal(m.players[1].life, 0);
  adjust(m, 1, 'life', +20);
  assert.equal(m.winner, 1);
});

test('undo reverts the last op and the outcome', () => {
  const m = createMatch(presetByKey('magic'), 2);
  adjust(m, 0, 'life', -3);
  adjust(m, 0, 'life', -17);
  assert.equal(m.winner, 1);
  undo(m);
  assert.equal(m.winner, null);
  assert.equal(m.players[0].life, 17);
  assert.equal(m.players[0].out, false);
});

test('no adjustments after the match is decided', () => {
  const m = createMatch(presetByKey('magic'), 2);
  adjust(m, 0, 'life', -20);
  assert.equal(adjust(m, 1, 'life', -5), null);
  assert.equal(m.players[1].life, 20);
});
