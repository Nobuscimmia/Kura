// Range helpers for bulk series add: "1-12, 15, 20-24" <-> Set of numbers.
export function parseRanges(text, max = Infinity) {
  const out = new Set();
  for (const part of String(text || '').split(/[,;]+/)) {
    const p = part.trim();
    if (!p) continue;
    const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(p);
    if (m) {
      let a = Number(m[1]), b = Number(m[2]);
      if (a > b) [a, b] = [b, a];
      for (let n = a; n <= b && n <= max; n++) if (n >= 1) out.add(n);
    } else if (/^\d+$/.test(p)) {
      const n = Number(p);
      if (n >= 1 && n <= max) out.add(n);
    }
  }
  return out;
}

export function formatRanges(numbers) {
  const list = [...numbers].sort((a, b) => a - b);
  if (!list.length) return '';
  const parts = [];
  let start = list[0], prev = list[0];
  for (const n of list.slice(1)) {
    if (n === prev + 1) { prev = n; continue; }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = prev = n;
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return parts.join(', ');
}

// The field a category can bulk-add on (numeric progression).
export const PROGRESSION_KEYS = ['volume', 'issue_number'];
export function progressionField(defs) {
  return (defs || []).find((d) => PROGRESSION_KEYS.includes(d.key) && d.type === 'number') || null;
}
export const progressionLabel = (key, n) => (key === 'issue_number' ? `#${n}` : `Vol. ${n}`);

// Builds the item records for a bulk series add (pure; the UI persists them).
export function buildSeriesItems({
  collectionId, series, numbers, progKey,
  sharedFields = {}, hasSeriesField = false, totalVolumes = 0,
  condition = null, perPrice = null, currency = 'EUR',
}) {
  const name = series.trim();
  return [...numbers].sort((a, b) => a - b).map((n) => {
    const fields = { ...sharedFields, [progKey]: n };
    if (hasSeriesField) fields.series = name;
    if (totalVolumes) fields.total_volumes = totalVolumes;
    return {
      collection_id: collectionId,
      name: `${name} ${progressionLabel(progKey, n)}`,
      fields_json: JSON.stringify(fields),
      condition: condition || null,
      purchase_price: perPrice,
      currency,
    };
  });
}
