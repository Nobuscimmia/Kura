// CSV export - pure functions (RFC 4180-ish escaping).
export function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// items of one collection -> CSV with base columns + the category's fields.
export function itemsToCsv(items, defs = [], { labelOf = (d) => d.key } = {}) {
  const base = ['name', 'condition', 'quantity', 'purchase_price', 'purchase_date', 'current_value', 'currency', 'notes', 'for_trade'];
  const header = [...base, ...defs.map((d) => labelOf(d))];
  const lines = [header.map(csvEscape).join(',')];
  for (const item of items) {
    let fields = {};
    try { fields = JSON.parse(item.fields_json || '{}'); } catch {}
    const row = [
      item.name, item.condition, item.quantity, item.purchase_price,
      item.purchase_date, item.current_value, item.currency, item.notes,
      item.for_trade ? 1 : 0,
      ...defs.map((d) => fields[d.key]),
    ];
    lines.push(row.map(csvEscape).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
