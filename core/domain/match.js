// TCG match mode - pure logic: per-game presets (life, counters, win rules)
// and the running match state machine. No platform, no UI.
//
// Preset shape:
//   life      starting life total (the big number)
//   steps     quick-adjust step buttons (first = default)
//   zeroIs    'loss' -> reaching 0 eliminates | 'win' -> reaching 0 wins
//   countUp   life counts up from 0 toward `target` (Lorcana lore)
//   target    winning total when countUp
//   halve     show the halve button (Yu-Gi-Oh effects)
//   players   [min, max] supported players
//   counters  extra per-player counters: lossAt eliminates, winAt wins
export const GAME_PRESETS = [
  {
    key: 'magic', name: 'Magic: The Gathering', icon: '🔮',
    life: 20, steps: [1, 5], zeroIs: 'loss', players: [2, 4],
    counters: [
      { key: 'poison', icon: '☠️', label: 'match.poison', lossAt: 10 },
      { key: 'energy', icon: '⚡', label: 'match.energy' },
    ],
  },
  {
    key: 'commander', name: 'Commander (EDH)', icon: '👑',
    life: 40, steps: [1, 5], zeroIs: 'loss', players: [2, 4],
    counters: [
      { key: 'poison', icon: '☠️', label: 'match.poison', lossAt: 10 },
      { key: 'cmd', icon: '⚔️', label: 'match.cmd_damage', lossAt: 21 },
    ],
  },
  {
    key: 'yugioh', name: 'Yu-Gi-Oh!', icon: '🃏',
    life: 8000, steps: [50, 100, 500, 1000], zeroIs: 'loss', halve: true, players: [2, 2],
    counters: [],
  },
  {
    key: 'pokemon', name: 'Pokémon TCG', icon: '⭐',
    life: 6, steps: [1], zeroIs: 'win', players: [2, 2], lifeLabel: 'match.prizes',
    counters: [],
  },
  {
    key: 'onepiece', name: 'One Piece Card Game', icon: '🏴‍☠️',
    life: 5, steps: [1], zeroIs: 'loss', players: [2, 2],
    counters: [],
  },
  {
    key: 'lorcana', name: 'Disney Lorcana', icon: '✨',
    life: 0, steps: [1], countUp: true, target: 20, players: [2, 4], lifeLabel: 'match.lore',
    counters: [],
  },
  {
    key: 'fab', name: 'Flesh and Blood', icon: '🛡️',
    life: 40, steps: [1, 5], zeroIs: 'loss', players: [2, 2],
    counters: [],
  },
  {
    key: 'custom', name: '', icon: '🎲', // name set from t('match.custom') by the UI
    life: 20, steps: [1, 5], zeroIs: 'loss', players: [2, 4],
    counters: [],
  },
];

export const presetByKey = (key) => GAME_PRESETS.find((p) => p.key === key) || null;

export function createMatch(preset, playerCount, names = []) {
  const n = Math.max(preset.players[0], Math.min(preset.players[1], playerCount || 2));
  return {
    presetKey: preset.key,
    preset,
    players: Array.from({ length: n }, (_, i) => ({
      name: names[i] || '',
      life: preset.life,
      counters: Object.fromEntries(preset.counters.map((c) => [c.key, 0])),
      out: false,
    })),
    log: [],
    winner: null, // player index
  };
}

const alive = (m) => m.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);

// A player is eliminated (zeroIs loss / counter lossAt) or wins outright
// (zeroIs win / countUp target / counter winAt). Sets match.winner when over.
function settle(m) {
  for (let i = 0; i < m.players.length; i++) {
    const p = m.players[i];
    if (p.out || m.winner !== null) continue;
    const pr = m.preset;
    if (pr.countUp && pr.target && p.life >= pr.target) { m.winner = i; return; }
    if (pr.zeroIs === 'win' && p.life <= 0) { m.winner = i; return; }
    if (pr.zeroIs === 'loss' && p.life <= 0) p.out = true;
    for (const c of pr.counters) {
      const v = p.counters[c.key] || 0;
      if (c.winAt && v >= c.winAt) { m.winner = i; return; }
      if (c.lossAt && v >= c.lossAt) p.out = true;
    }
  }
  const left = alive(m);
  if (left.length === 1 && m.players.length > 1) m.winner = left[0];
}

function push(m, entry) {
  m.log.push(entry);
  if (m.log.length > 200) m.log.shift();
}

// field: 'life' or a counter key. Returns the new value.
export function adjust(m, playerIdx, field, delta) {
  const p = m.players[playerIdx];
  if (!p || m.winner !== null) return null;
  let value;
  if (field === 'life') {
    value = p.life + delta;
    if (m.preset.countUp && value < 0) value = 0;
    p.life = value;
  } else {
    value = Math.max(0, (p.counters[field] || 0) + delta);
    p.counters[field] = value;
  }
  push(m, { p: playerIdx, field, delta, value });
  settle(m);
  return value;
}

// Yu-Gi-Oh style halving (fractions round up, per rules).
export function halve(m, playerIdx) {
  const p = m.players[playerIdx];
  if (!p || m.winner !== null) return null;
  const value = Math.ceil(p.life / 2);
  push(m, { p: playerIdx, field: 'life', delta: value - p.life, value });
  p.life = value;
  settle(m);
  return value;
}

export function undo(m) {
  const last = m.log.pop();
  if (!last) return false;
  const p = m.players[last.p];
  if (last.field === 'life') p.life -= last.delta;
  else p.counters[last.field] = Math.max(0, (p.counters[last.field] || 0) - last.delta);
  // un-eliminate and clear the winner: state is fully derived on next settle
  m.winner = null;
  for (const pl of m.players) pl.out = false;
  settle(m);
  return true;
}
