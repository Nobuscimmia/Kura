// Series grouping: items sharing fields.series become one "folder", split
// inside by edition (fields.edition or fields.variant: Variant, Limited,
// Deluxe, Anime Edition, ...). Pure logic, UI-independent.
import { formatRanges } from './ranges.js';

const fieldsOf = (item) => {
  try { return JSON.parse(item.fields_json || '{}'); } catch { return {}; }
};

export const itemNumber = (f) => {
  const n = Number(f.volume ?? f.issue_number);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export const itemEdition = (f) =>
  String(f.edition ?? f.variant ?? '').trim();

const itemValue = (i) => (i.current_value ?? i.purchase_price ?? 0) * (i.quantity || 1);

export function groupBySeries(items) {
  const map = new Map();
  const standalone = [];

  for (const item of items) {
    const f = fieldsOf(item);
    const series = String(f.series ?? '').trim();
    if (!series) { standalone.push(item); continue; }

    if (!map.has(series)) map.set(series, { name: series, items: [], editions: new Map() });
    const g = map.get(series);
    g.items.push(item);

    const ed = itemEdition(f);
    if (!g.editions.has(ed)) g.editions.set(ed, { name: ed, items: [], numbers: new Set(), total: 0 });
    const e = g.editions.get(ed);
    e.items.push({ item, number: itemNumber(f) });
    const n = itemNumber(f);
    if (n) e.numbers.add(n);
    const tot = Number(f.total_volumes) || 0;
    if (tot > e.total) e.total = tot;
  }

  const seriesList = [...map.values()].map((g) => {
    const editions = [...g.editions.values()].map((e) => {
      e.items.sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9) || a.item.name.localeCompare(b.item.name));
      const missing = [];
      if (e.total) {
        for (let n = 1; n <= e.total; n++) if (!e.numbers.has(n)) missing.push(n);
      }
      return {
        name: e.name,
        items: e.items.map((x) => x.item),
        owned: e.numbers.size || e.items.length,
        total: e.total,
        missingText: missing.length ? formatRanges(missing) : '',
        complete: e.total > 0 && missing.length === 0,
      };
    });
    // standard edition ('' name) first, then alphabetical
    editions.sort((a, b) => (a.name === '') - (b.name === '') ? (a.name === '' ? -1 : 1) : a.name.localeCompare(b.name));

    const main = editions.find((e) => e.name === '') || editions[0];
    return {
      name: g.name,
      items: g.items,
      editions,
      count: g.items.length,
      value: g.items.reduce((s, i) => s + itemValue(i), 0),
      cover: g.items.find((i) => i.cover)?.cover || null,
      owned: main?.owned || 0,
      total: main?.total || 0,
    };
  });

  seriesList.sort((a, b) => a.name.localeCompare(b.name));
  return { seriesList, standalone };
}
