// Array-of-arrays (AoA) helpers shared by xlsx/csv/pdf import & export.
// itemsToAoA builds a re-importable table; parseCsv/aoaToCsv are pure RFC-4180.
import { csvEscape } from './csv.js';

// Base columns use headers that detectMapping recognizes on re-import.
const BASE_COLS = [
  ['name', 'Name'], ['quantity', 'Quantity'], ['condition', 'Condition'],
  ['purchase_price', 'Purchase price'], ['purchase_date', 'Purchase date'],
  ['current_value', 'Value'], ['currency', 'Currency'], ['notes', 'Notes'],
];

// items -> [[headers], ...rows]. Category fields appended by their label.
export function itemsToAoA(items, defs = [], { labelOf = (d) => d.label || d.key } = {}) {
  const headers = [...BASE_COLS.map(([, h]) => h), ...defs.map(labelOf)];
  const rows = [headers];
  for (const item of items) {
    let fields = {};
    try { fields = JSON.parse(item.fields_json || '{}'); } catch { /* keep empty */ }
    rows.push([
      item.name, item.quantity ?? 1, item.condition ?? '',
      item.purchase_price ?? '', item.purchase_date ?? '',
      item.current_value ?? '', item.currency ?? '', item.notes ?? '',
      ...defs.map((d) => fields[d.key] ?? ''),
    ]);
  }
  return rows;
}

export function aoaToCsv(aoa) {
  return aoa.map((row) => row.map(csvEscape).join(',')).join('\r\n') + '\r\n';
}

// Parse CSV text -> AoA. Handles quotes, escaped quotes, CRLF/LF, and picks the
// delimiter (comma or semicolon) from the header line.
export function parseCsv(text) {
  const s = String(text || '').replace(/^﻿/, ''); // strip BOM
  if (!s.trim()) return [];
  const headerLine = s.slice(0, (s.indexOf('\n') + 1 || s.length));
  const delim = (headerLine.split(';').length > headerLine.split(',').length) ? ';' : ',';
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else cell += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c === '\r') { /* handled by \n */ }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  // drop fully-empty trailing rows
  return rows.filter((r) => r.some((v) => String(v).trim() !== ''));
}

// Split an AoA into { headers, rows } for the import mapper.
export function splitHeader(aoa) {
  if (!aoa.length) return { headers: [], rows: [] };
  return { headers: aoa[0].map((h) => String(h ?? '')), rows: aoa.slice(1) };
}
