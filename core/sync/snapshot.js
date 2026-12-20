// .kura snapshot export/import + deterministic merge.
// Snapshot = zip: manifest.json, data.json (entity dump), oplog.json, photos/.
// Merge: apply unseen ops, last-write-wins per row on updated_at
// (device_id as tie-break). Soft delete beats older updates by design
// because deletes bump updated_at too.
import { platform } from '../../platform/index.js';
import { dumpAll, applyRemoteRow, SyncLog, SYNCABLE_TABLES, deviceId, Photos } from '../db/dao.js';
import { SCHEMA_VERSION } from '../db/schema.js';

export async function exportSnapshot({ password } = {}) {
  const manifest = {
    app: 'kura',
    schema_version: SCHEMA_VERSION,
    device_id: await deviceId(),
    ts: Date.now(),
  };
  const data = await dumpAll();
  const oplog = await SyncLog.all();
  const photoNames = await Photos.allFilenames();
  return platform.sync.writeSnapshot(manifest, data, oplog, photoNames, password || null);
}

export async function importSnapshot({ password } = {}) {
  const snap = await platform.sync.readSnapshot(password || null);
  if (!snap) return null;
  if (snap.needsPassword || snap.badPassword) return snap;

  let updated = 0;
  for (const table of SYNCABLE_TABLES) {
    for (const row of snap.data[table] || []) {
      if (await applyRemoteRow(table, row)) updated++;
    }
  }
  // record remote ops so re-imports and future deltas are no-ops
  for (const op of snap.oplog || []) {
    if (!(await SyncLog.has(op.op_id))) await SyncLog.record(op);
  }
  return { ok: true, updated, photos: (snap.photosImported || []).length };
}
