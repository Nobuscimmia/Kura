// Value-history math: per-item series, per-collection daily totals, top movers.
// Pure functions over price_history rows ({item_id, value, checked_at, ...}).

const dayOf = (ts) => Math.floor(ts / 86400000) * 86400000;

export function buildItemSeries(rows) {
  return [...(rows || [])]
    .filter((r) => Number.isFinite(r.value))
    .sort((a, b) => a.checked_at - b.checked_at)
    .map((r) => ({ ts: r.checked_at, value: r.value }));
}

// Collection total over time: for each day with at least one data point,
// sum every item's last-known value at that day (purchase_price as seed).
export function buildCollectionSeries(items, historyByItem) {
  const days = new Set();
  for (const rows of Object.values(historyByItem)) {
    for (const r of rows) days.add(dayOf(r.checked_at));
  }
  const sortedDays = [...days].sort((a, b) => a - b);
  if (!sortedDays.length) return [];

  return sortedDays.map((day) => {
    let total = 0;
    for (const item of items) {
      const rows = historyByItem[item.id] || [];
      let last = item.purchase_price ?? null;
      for (const r of rows) {
        if (dayOf(r.checked_at) <= day) last = r.value;
        else break;
      }
      if (Number.isFinite(last)) total += last * (item.quantity || 1);
    }
    return { ts: day, value: Math.round(total * 100) / 100 };
  });
}

// Movers: items whose two most recent price points differ; sorted by |delta%|.
export function topMovers(items, historyByItem, limit = 5) {
  const movers = [];
  for (const item of items) {
    const rows = buildItemSeries(historyByItem[item.id] || []);
    if (rows.length < 2) continue;
    const prev = rows[rows.length - 2].value;
    const last = rows[rows.length - 1].value;
    if (!prev || prev === last) continue;
    movers.push({
      item,
      from: prev,
      to: last,
      delta: Math.round((last - prev) * 100) / 100,
      pct: Math.round(((last - prev) / prev) * 1000) / 10,
    });
  }
  movers.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  return movers.slice(0, limit);
}
