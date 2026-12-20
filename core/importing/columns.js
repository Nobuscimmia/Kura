// Flexible table import: recognize spreadsheet columns by header name (no rigid
// template needed) and turn rows into item records. Multilingual synonyms map a
// header to a canonical target: a base item field or a category custom field.
// Pure logic - unit tested; the platform layer only supplies raw rows.

// normalize a header/cell for matching: trim, lowercase, strip accents & punctuation
export const norm = (s) => String(s ?? '')
  .replace(/\s+/g, ' ').trim().toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9 ]/g, '').trim();

// canonical base fields -> header synonyms (normalized)
const BASE_SYNONYMS = {
  name: ['nome', 'name', 'titolo', 'title', 'carta', 'card', 'oggetto', 'item', 'nom', 'nombre'],
  quantity: ['quantita', 'quantity', 'qty', 'qta', 'copie', 'copies', 'num', 'numero copie', 'count', 'pezzi', 'q'],
  purchase_price: ['costo', 'costo di acquisto', 'prezzo', 'prezzo acquisto', 'prezzo di acquisto', 'price', 'cost', 'paid', 'acquisto', 'purchase price', 'pagato', 'spesa'],
  current_value: ['valore', 'valore attuale', 'value', 'market', 'market value', 'prezzo attuale', 'quotazione', 'worth'],
  condition: ['condizione', 'stato', 'condition', 'grade', 'grading', 'conservazione'],
  purchase_date: ['data', 'data acquisto', 'data di acquisto', 'date', 'purchase date', 'purchased', 'acquistato il'],
  notes: ['note', 'notes', 'annotazioni', 'commento', 'comment', 'osservazioni'],
};

// common category-field synonyms (in addition to the field key itself)
const FIELD_SYNONYMS = {
  set: ['edizione', 'set', 'espansione', 'expansion', 'serie carte', 'collezione'],
  card_number: ['numero', 'numero carta', 'number', 'collector number', 'n carta', 'num carta', 'no'],
  series: ['serie', 'series', 'collana', 'saga'],
  author: ['autore', 'author', 'disegnatore', 'mangaka', 'writer', 'sceneggiatore', 'scrittore'],
  publisher: ['editore', 'publisher', 'casa editrice', 'label', 'edizioni'],
  volume: ['volume', 'vol', 'tomo', 'numero volume'],
  issue_number: ['numero', 'issue', 'issue number', 'albo', 'uscita'],
  rarity: ['rarita', 'rarity', 'rareza'],
  language: ['lingua', 'language', 'lang', 'idioma'],
  game: ['gioco', 'game', 'juego'],
  platform: ['piattaforma', 'platform', 'console', 'sistema'],
  artist: ['artista', 'artist', 'interprete'],
  album: ['album', 'disco', 'record'],
  director: ['regista', 'director', 'regia'],
  year: ['anno', 'year', 'ano', 'annata'],
  genre: ['genere', 'genre', 'genero'],
  isbn: ['isbn', 'ean', 'codice'],
  edition: ['edizione', 'edition', 'variante', 'variant'],
  brand: ['marca', 'brand', 'marchio'],
};

// Detect a column->target mapping. targets: base field keys, category field keys,
// or null (ignore). defs = category field definitions [{key,label?}].
export function detectMapping(headers, defs = []) {
  const fieldKeys = new Set(defs.map((d) => d.key));
  // recognize a header that equals a field key or its label (underscore-safe)
  const normToField = new Map();
  for (const d of defs) {
    normToField.set(norm(d.key), d.key);
    if (d.label) normToField.set(norm(d.label), d.key);
  }
  const mapping = headers.map(() => null);
  const used = new Set();

  const claim = (i, target) => {
    if (target && !used.has(target)) { mapping[i] = target; used.add(target); return true; }
    return false;
  };

  headers.forEach((h, i) => {
    const n = norm(h);
    if (!n) return;
    // 1) exact base-field synonym
    for (const [field, syns] of Object.entries(BASE_SYNONYMS)) {
      if (syns.includes(n) && claim(i, field)) return;
    }
    // 2) a category field: its key/label, or a known synonym the category has
    if (normToField.has(n) && claim(i, normToField.get(n))) return;
    for (const [field, syns] of Object.entries(FIELD_SYNONYMS)) {
      if (fieldKeys.has(field) && (n === field || syns.includes(n)) && claim(i, field)) return;
    }
  });

  // 2b) second pass: partial contains match for anything still unmapped
  headers.forEach((h, i) => {
    if (mapping[i]) return;
    const n = norm(h);
    if (!n) return;
    for (const [field, syns] of Object.entries(BASE_SYNONYMS)) {
      if ([field, ...syns].some((s) => n.includes(s) || s.includes(n)) && claim(i, field)) return;
    }
    for (const [field, syns] of Object.entries(FIELD_SYNONYMS)) {
      if (!fieldKeys.has(field)) continue;
      if ([field, ...syns].some((s) => n.includes(s)) && claim(i, field)) return;
    }
  });

  return mapping;
}

const BASE_TARGETS = new Set(Object.keys(BASE_SYNONYMS));

// tolerant number parse: "1,14" / "€2.05" / "1.234,50" -> number
export function parseNum(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^0-9.,-]/g, '').trim();
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,50
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Build item records from rows + a column mapping. Rows without a name are skipped.
export function rowsToItems(rows, mapping, { collectionId, currency = 'EUR' } = {}) {
  const items = [];
  for (const row of rows) {
    const base = {}; const fields = {};
    mapping.forEach((target, i) => {
      if (!target) return;
      const raw = typeof row[i] === 'string' ? row[i].replace(/\s+/g, ' ').trim() : row[i];
      if (raw === '' || raw === null || raw === undefined) return;
      if (BASE_TARGETS.has(target)) base[target] = raw;
      else fields[target] = raw;
    });
    const name = String(base.name ?? '').trim();
    if (!name) continue;
    items.push({
      collection_id: collectionId,
      name,
      quantity: base.quantity != null ? Math.max(1, Math.round(parseNum(base.quantity) || 1)) : 1,
      condition: base.condition ? String(base.condition).trim() : null,
      purchase_price: base.purchase_price != null ? parseNum(base.purchase_price) : null,
      current_value: base.current_value != null ? parseNum(base.current_value) : null,
      purchase_date: base.purchase_date ? String(base.purchase_date).trim() : null,
      notes: base.notes ? String(base.notes).trim() : null,
      currency,
      fields_json: JSON.stringify(fields),
    });
  }
  return items;
}
