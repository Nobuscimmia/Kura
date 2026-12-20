// TCG mode (v1.4) - pure logic: set completion, deck stats, export lists.
// Cards are ordinary items; they link to a set via fields.set (name or code)
// and carry a number in fields.card_number ("4/102", "SV045", "TG12/TG30").
import { formatRanges } from './ranges.js';

export const cardNumber = (fields) => {
  const m = /\d+/.exec(String(fields?.card_number ?? ''));
  return m ? Number(m[0]) : null;
};

const norm = (s) => String(s || '').trim().toLowerCase();

// Which of the collection's items belong to this set (match by name or code).
export function cardsOfSet(set, items) {
  const names = new Set([norm(set.name), norm(set.code)].filter(Boolean));
  return items.filter((i) => {
    try { return names.has(norm(JSON.parse(i.fields_json || '{}').set)); }
    catch { return false; }
  });
}

export function setCompletion(set, items) {
  const cards = cardsOfSet(set, items);
  const owned = new Set();
  for (const c of cards) {
    try {
      const n = cardNumber(JSON.parse(c.fields_json || '{}'));
      if (n && n >= 1 && n <= (set.total_cards || Infinity)) owned.add(n);
    } catch { /* skip */ }
  }
  const total = set.total_cards || 0;
  const missing = [];
  if (total) for (let n = 1; n <= total; n++) if (!owned.has(n)) missing.push(n);
  return {
    cards,
    owned: owned.size || cards.length,
    total,
    pct: total ? Math.min(100, Math.round((owned.size / total) * 100)) : 0,
    missing,
    missingText: missing.length ? formatRanges(missing) : '',
    complete: total > 0 && missing.length === 0,
  };
}

// Want-list text for a set (shareable at fairs / trade groups).
export function missingListText(set, completion) {
  const head = `${set.name}${set.code ? ` (${set.code})` : ''} - ${completion.owned}/${completion.total}`;
  if (!completion.missing.length) return `${head}\nCOMPLETE!`;
  return `${head}\nMissing: ${completion.missingText}\n\n` +
    completion.missing.map((n) => `#${n}`).join('\n');
}

// ---- decks --------------------------------------------------------------------
// cards: deck_cards rows joined with items ({name, qty, sideboard}).
export function deckStats(cards, maxCopies = 4) {
  const main = cards.filter((c) => !c.sideboard);
  const side = cards.filter((c) => c.sideboard);
  const count = (list) => list.reduce((s, c) => s + (c.qty || 1), 0);
  return {
    mainCount: count(main),
    sideCount: count(side),
    overLimit: cards.filter((c) => maxCopies > 0 && (c.qty || 1) > maxCopies).map((c) => c.name),
  };
}

export function deckExportText(deck, cards) {
  const line = (c) => `${c.qty || 1} ${c.name}`;
  const main = cards.filter((c) => !c.sideboard).map(line);
  const side = cards.filter((c) => c.sideboard).map(line);
  let out = `// ${deck.name}\n${main.join('\n')}`;
  if (side.length) out += `\n\nSideboard:\n${side.join('\n')}`;
  return out + '\n';
}

// ---- trade binder ---------------------------------------------------------------
export function tradeListText(items) {
  const byCollection = new Map();
  for (const i of items) {
    const key = i.collection_name || '?';
    if (!byCollection.has(key)) byCollection.set(key, []);
    byCollection.get(key).push(i);
  }
  const blocks = [];
  for (const [col, list] of byCollection) {
    blocks.push(`== ${col} ==\n` + list.map((i) => {
      const value = i.current_value ?? i.purchase_price;
      return `- ${i.name}${i.quantity > 1 ? ` x${i.quantity}` : ''}${i.condition ? ` [${i.condition}]` : ''}${value ? ` ~${value}` : ''}`;
    }).join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}
