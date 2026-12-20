// Kura database schema - shared between desktop and Android.
// Rules: UUID ids, updated_at + soft delete on syncable entities,
// photos on disk (never blobs), every write mirrored into sync_log.
export const MIGRATIONS = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'template',      -- template | custom
        icon TEXT,
        color TEXT,
        tcg INTEGER NOT NULL DEFAULT 0,
        fields_json TEXT NOT NULL DEFAULT '[]',
        hidden INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS collections (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category_id TEXT NOT NULL,
        icon TEXT,
        sort INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        collection_id TEXT NOT NULL,
        name TEXT NOT NULL,
        fields_json TEXT NOT NULL DEFAULT '{}',
        condition TEXT,
        quantity INTEGER NOT NULL DEFAULT 1,
        purchase_price REAL,
        purchase_date TEXT,
        current_value REAL,
        currency TEXT NOT NULL DEFAULT 'EUR',
        notes TEXT,
        favorite INTEGER NOT NULL DEFAULT 0,
        for_trade INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_items_collection ON items(collection_id, deleted_at)`,
      `CREATE TABLE IF NOT EXISTS item_photos (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        filename TEXT NOT NULL,
        is_cover INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_photos_item ON item_photos(item_id, deleted_at)`,
      `CREATE TABLE IF NOT EXISTS wishlist (
        id TEXT PRIMARY KEY,
        category_id TEXT,
        collection_id TEXT,
        name TEXT NOT NULL,
        fields_json TEXT NOT NULL DEFAULT '{}',
        target_price REAL,
        currency TEXT NOT NULL DEFAULT 'EUR',
        priority INTEGER NOT NULL DEFAULT 2,        -- 1 alta, 2 media, 3 bassa
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS price_history (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'manual',      -- manual | ebay | pricecharting
        value REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'EUR',
        checked_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS idx_price_item ON price_history(item_id, checked_at)`,
      `CREATE TABLE IF NOT EXISTS tcg_sets (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL,
        name TEXT NOT NULL,
        code TEXT,
        total_cards INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS decks (
        id TEXT PRIMARY KEY,
        category_id TEXT NOT NULL,
        name TEXT NOT NULL,
        notes TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS deck_cards (
        id TEXT PRIMARY KEY,
        deck_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1,
        sideboard INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS sync_log (
        op_id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        entity TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        op TEXT NOT NULL,                            -- upsert | delete
        payload_json TEXT,
        ts INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_synclog_ts ON sync_log(ts)`,
    ],
  },
  {
    version: 2, // v1.4 TCG: per-deck copy limit (soft validation, per game)
    statements: [
      `ALTER TABLE decks ADD COLUMN max_copies INTEGER NOT NULL DEFAULT 4`,
    ],
  },
  {
    version: 3, // offline online-search cache (local only, never synced)
    statements: [
      `CREATE TABLE IF NOT EXISTS search_cache (
        key TEXT PRIMARY KEY,
        json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    ],
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
