// Data access layer. EVERY write goes through here and feeds sync_log.
// No SQL anywhere else in the app.
import { platform } from '../../platform/index.js';

export const uuid = () =>
  (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'
    .replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    }));

let _deviceId = null;
export async function deviceId() {
  if (!_deviceId) _deviceId = (await platform.device.info()).deviceId;
  return _deviceId;
}

// ---- sync log ------------------------------------------------------------
async function logOp(entity, entityId, op, payload) {
  await platform.db.run(
    `INSERT OR IGNORE INTO sync_log (op_id, device_id, entity, entity_id, op, payload_json, ts)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [uuid(), await deviceId(), entity, entityId, op, payload ? JSON.stringify(payload) : null, Date.now()]
  );
}

// ---- generic helpers -----------------------------------------------------
const SYNCABLE = {
  categories: ['id', 'name', 'kind', 'icon', 'color', 'tcg', 'fields_json', 'hidden', 'created_at', 'updated_at', 'deleted_at'],
  collections: ['id', 'name', 'category_id', 'icon', 'sort', 'archived', 'created_at', 'updated_at', 'deleted_at'],
  items: ['id', 'collection_id', 'name', 'fields_json', 'condition', 'quantity', 'purchase_price', 'purchase_date', 'current_value', 'currency', 'notes', 'favorite', 'for_trade', 'created_at', 'updated_at', 'deleted_at'],
  item_photos: ['id', 'item_id', 'filename', 'is_cover', 'created_at', 'updated_at', 'deleted_at'],
  wishlist: ['id', 'category_id', 'collection_id', 'name', 'fields_json', 'target_price', 'currency', 'priority', 'notes', 'created_at', 'updated_at', 'deleted_at'],
  price_history: ['id', 'item_id', 'source', 'value', 'currency', 'checked_at', 'created_at', 'updated_at', 'deleted_at'],
  tcg_sets: ['id', 'category_id', 'name', 'code', 'total_cards', 'created_at', 'updated_at', 'deleted_at'],
  decks: ['id', 'category_id', 'name', 'notes', 'max_copies', 'created_at', 'updated_at', 'deleted_at'],
  deck_cards: ['id', 'deck_id', 'item_id', 'qty', 'sideboard', 'created_at', 'updated_at', 'deleted_at'],
};

export const SYNCABLE_TABLES = Object.keys(SYNCABLE);

async function upsert(table, row, { silent = false } = {}) {
  const now = Date.now();
  const rec = { ...row };
  if (!rec.id) rec.id = uuid();
  if (!rec.created_at) rec.created_at = now;
  rec.updated_at = rec.updated_at ?? now;
  // only the provided columns: missing ones fall back to schema DEFAULTs
  const cols = SYNCABLE[table].filter((c) => rec[c] !== undefined);
  const values = cols.map((c) => rec[c]);
  await platform.db.run(
    `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})
     ON CONFLICT(id) DO UPDATE SET ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`,
    values
  );
  if (!silent) await logOp(table, rec.id, 'upsert', rec);
  return rec;
}

async function softDelete(table, id, { silent = false } = {}) {
  const now = Date.now();
  await platform.db.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`, [now, now, id]);
  if (!silent) await logOp(table, id, 'delete', { deleted_at: now });
}

// ---- categories ----------------------------------------------------------
export const Categories = {
  all: () => platform.db.all(`SELECT * FROM categories WHERE deleted_at IS NULL ORDER BY name`),
  get: (id) => platform.db.get(`SELECT * FROM categories WHERE id = ?`, [id]),
  save: (cat) => upsert('categories', cat),
  remove: (id) => softDelete('categories', id),
  // seeding writes template rows without polluting the oplog of first launch
  seed: (cat) => upsert('categories', cat, { silent: true }),
  count: async () => (await platform.db.get(`SELECT COUNT(*) AS n FROM categories WHERE deleted_at IS NULL`)).n,
};

// ---- collections ----------------------------------------------------------
export const Collections = {
  all: () => platform.db.all(
    `SELECT c.*,
            (SELECT COUNT(*) FROM items i WHERE i.collection_id = c.id AND i.deleted_at IS NULL) AS item_count,
            (SELECT IFNULL(SUM(IFNULL(i.current_value, i.purchase_price) * i.quantity), 0)
               FROM items i WHERE i.collection_id = c.id AND i.deleted_at IS NULL) AS total_value
     FROM collections c WHERE c.deleted_at IS NULL AND c.archived = 0
     ORDER BY c.sort, c.created_at`),
  get: (id) => platform.db.get(`SELECT * FROM collections WHERE id = ?`, [id]),
  save: (col) => upsert('collections', col),
  remove: (id) => softDelete('collections', id),
  count: async () => (await platform.db.get(`SELECT COUNT(*) AS n FROM collections WHERE deleted_at IS NULL AND archived = 0`)).n,
};

// ---- items -----------------------------------------------------------------
export const Items = {
  byCollection: (collectionId) => platform.db.all(
    `SELECT i.*, (SELECT filename FROM item_photos p WHERE p.item_id = i.id AND p.deleted_at IS NULL ORDER BY p.is_cover DESC, p.created_at LIMIT 1) AS cover
     FROM items i WHERE i.collection_id = ? AND i.deleted_at IS NULL ORDER BY i.created_at DESC`,
    [collectionId]),
  get: (id) => platform.db.get(`SELECT * FROM items WHERE id = ?`, [id]),
  search: (q) => platform.db.all(
    `SELECT i.*, (SELECT filename FROM item_photos p WHERE p.item_id = i.id AND p.deleted_at IS NULL ORDER BY p.is_cover DESC LIMIT 1) AS cover
     FROM items i WHERE i.deleted_at IS NULL AND (i.name LIKE ? OR i.notes LIKE ? OR i.fields_json LIKE ?)
     ORDER BY i.updated_at DESC LIMIT 200`,
    [`%${q}%`, `%${q}%`, `%${q}%`]),
  save: (item) => upsert('items', item),
  remove: (id) => softDelete('items', id),
  count: async () => (await platform.db.get(`SELECT COUNT(*) AS n FROM items WHERE deleted_at IS NULL`)).n,
  favorites: () => platform.db.all(
    `SELECT i.*, (SELECT filename FROM item_photos p WHERE p.item_id = i.id AND p.deleted_at IS NULL ORDER BY p.is_cover DESC LIMIT 1) AS cover
     FROM items i WHERE i.deleted_at IS NULL AND i.favorite = 1 ORDER BY i.updated_at DESC`),
  totals: async () => (await platform.db.get(
    `SELECT COUNT(*) AS n,
            IFNULL(SUM(IFNULL(current_value, purchase_price) * quantity), 0) AS value,
            IFNULL(SUM(purchase_price * quantity), 0) AS spent
     FROM items WHERE deleted_at IS NULL`)),
  recent: (limit = 8) => platform.db.all(
    `SELECT i.*, (SELECT filename FROM item_photos p WHERE p.item_id = i.id AND p.deleted_at IS NULL ORDER BY p.is_cover DESC LIMIT 1) AS cover
     FROM items i WHERE i.deleted_at IS NULL ORDER BY i.created_at DESC LIMIT ?`, [limit]),
};

// ---- photos ---------------------------------------------------------------
export const Photos = {
  byItem: (itemId) => platform.db.all(
    `SELECT * FROM item_photos WHERE item_id = ? AND deleted_at IS NULL ORDER BY is_cover DESC, created_at`, [itemId]),
  save: (photo) => upsert('item_photos', photo),
  remove: (id) => softDelete('item_photos', id),
  allFilenames: async () =>
    (await platform.db.all(`SELECT filename FROM item_photos WHERE deleted_at IS NULL`)).map((r) => r.filename),
};

// ---- wishlist ---------------------------------------------------------------
export const Wishlist = {
  all: () => platform.db.all(`SELECT * FROM wishlist WHERE deleted_at IS NULL ORDER BY priority, created_at DESC`),
  get: (id) => platform.db.get(`SELECT * FROM wishlist WHERE id = ?`, [id]),
  save: (w) => upsert('wishlist', w),
  remove: (id) => softDelete('wishlist', id),
  count: async () => (await platform.db.get(`SELECT COUNT(*) AS n FROM wishlist WHERE deleted_at IS NULL`)).n,
};

// ---- price history -----------------------------------------------------------
export const Prices = {
  byItem: (itemId) => platform.db.all(
    `SELECT * FROM price_history WHERE item_id = ? AND deleted_at IS NULL ORDER BY checked_at`, [itemId]),
  save: (p) => upsert('price_history', { checked_at: Date.now(), ...p }),
};

// ---- offline search cache (local only, never synced) --------------------------
export const SearchCache = {
  get: async (key) => {
    const r = await platform.db.get(`SELECT json, updated_at FROM search_cache WHERE key = ?`, [key]);
    if (!r) return null;
    try { return { hits: JSON.parse(r.json), updatedAt: r.updated_at }; } catch { return null; }
  },
  put: (key, hits) => platform.db.run(
    `INSERT INTO search_cache(key, json, updated_at) VALUES(?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
    [key, JSON.stringify(hits), Date.now()]),
};

// ---- TCG (v1.4) -----------------------------------------------------------------
export const TcgSets = {
  byCategory: (categoryId) => platform.db.all(
    `SELECT * FROM tcg_sets WHERE category_id = ? AND deleted_at IS NULL ORDER BY name`, [categoryId]),
  save: (s) => upsert('tcg_sets', s),
  remove: (id) => softDelete('tcg_sets', id),
};

export const Decks = {
  byCategory: (categoryId) => platform.db.all(
    `SELECT d.*, (SELECT IFNULL(SUM(qty), 0) FROM deck_cards c WHERE c.deck_id = d.id AND c.deleted_at IS NULL AND c.sideboard = 0) AS card_count
     FROM decks d WHERE d.category_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC`, [categoryId]),
  get: (id) => platform.db.get(`SELECT * FROM decks WHERE id = ?`, [id]),
  save: (d) => upsert('decks', d),
  remove: (id) => softDelete('decks', id),
};

export const DeckCards = {
  byDeck: (deckId) => platform.db.all(
    `SELECT c.*, i.name, i.fields_json, i.condition
     FROM deck_cards c JOIN items i ON i.id = c.item_id
     WHERE c.deck_id = ? AND c.deleted_at IS NULL AND i.deleted_at IS NULL
     ORDER BY c.sideboard, i.name`, [deckId]),
  find: (deckId, itemId) => platform.db.get(
    `SELECT * FROM deck_cards WHERE deck_id = ? AND item_id = ? AND deleted_at IS NULL`, [deckId, itemId]),
  save: (c) => upsert('deck_cards', c),
  remove: (id) => softDelete('deck_cards', id),
};

export const Trade = {
  all: () => platform.db.all(
    `SELECT i.*, c.name AS collection_name,
            (SELECT filename FROM item_photos p WHERE p.item_id = i.id AND p.deleted_at IS NULL ORDER BY p.is_cover DESC LIMIT 1) AS cover
     FROM items i JOIN collections c ON c.id = i.collection_id
     WHERE i.deleted_at IS NULL AND i.for_trade = 1 ORDER BY c.name, i.name`),
  duplicates: () => platform.db.all(
    `SELECT i.*, c.name AS collection_name
     FROM items i JOIN collections c ON c.id = i.collection_id
     WHERE i.deleted_at IS NULL AND i.for_trade = 0 AND i.quantity > 1 ORDER BY c.name, i.name`),
};

// ---- meta / settings ----------------------------------------------------------
export const Meta = {
  get: async (key, fallback = null) => {
    const r = await platform.db.get(`SELECT value FROM meta WHERE key = ?`, [key]);
    return r ? r.value : fallback;
  },
  set: (key, value) => platform.db.run(
    `INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, String(value)]),
};

// ---- sync support ---------------------------------------------------------------
export const SyncLog = {
  all: () => platform.db.all(`SELECT * FROM sync_log ORDER BY ts`),
  has: async (opId) => !!(await platform.db.get(`SELECT op_id FROM sync_log WHERE op_id = ?`, [opId])),
  record: (op) => platform.db.run(
    `INSERT OR IGNORE INTO sync_log (op_id, device_id, entity, entity_id, op, payload_json, ts)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [op.op_id, op.device_id, op.entity, op.entity_id, op.op, op.payload_json, op.ts]),
};

export async function dumpAll() {
  const dump = {};
  for (const t of SYNCABLE_TABLES) dump[t] = await platform.db.all(`SELECT * FROM ${t}`);
  return dump;
}

// Applies a remote row with last-write-wins semantics (used by sync merge).
export async function applyRemoteRow(table, row) {
  if (!SYNCABLE[table]) return false;
  const local = await platform.db.get(`SELECT id, updated_at FROM ${table} WHERE id = ?`, [row.id]);
  if (local && local.updated_at >= row.updated_at) return false;
  await upsert(table, row, { silent: true });
  return true;
}

// Remote tombstone: wins over any older local update.
export async function applyRemoteDelete(table, id, deletedAt) {
  if (!SYNCABLE[table]) return false;
  const r = await platform.db.run(
    `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND updated_at < ?`,
    [deletedAt, deletedAt, id, deletedAt]);
  return r.changes > 0;
}
