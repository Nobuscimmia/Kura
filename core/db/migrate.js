// Applies pending migrations. Runs at startup on every platform.
import { platform } from '../../platform/index.js';
import { MIGRATIONS, SCHEMA_VERSION } from './schema.js';

export async function migrate() {
  await platform.db.run(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`);
  const row = await platform.db.get(`SELECT value FROM meta WHERE key = 'schema_version'`);
  const current = row ? Number(row.value) : 0;
  if (current >= SCHEMA_VERSION) return current;

  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    // statements run one by one so a partially-applied migration can resume:
    // idempotent errors (column already added) are tolerated, not fatal.
    for (const sql of m.statements) {
      try {
        await platform.db.run(sql);
      } catch (e) {
        if (!/duplicate column name|already exists/i.test(String(e?.message))) throw e;
      }
    }
    await platform.db.run(
      `INSERT INTO meta (key, value) VALUES ('schema_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [String(m.version)]
    );
  }
  return SCHEMA_VERSION;
}
