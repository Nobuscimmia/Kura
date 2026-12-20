// The one merge engine every transport uses (file, LAN, cloud folder).
// Applies remote ops never seen before (unknown op_id); conflicts resolve
// last-write-wins on updated_at, tombstones beat older updates.
import { SyncLog, applyRemoteRow, applyRemoteDelete } from '../db/dao.js';

export async function applyOps(ops) {
  let applied = 0;
  for (const op of ops || []) {
    if (!op?.op_id || (await SyncLog.has(op.op_id))) continue;
    try {
      const payload = op.payload_json ? JSON.parse(op.payload_json) : null;
      if (op.op === 'upsert' && payload) {
        if (await applyRemoteRow(op.entity, payload)) applied++;
      } else if (op.op === 'delete') {
        if (await applyRemoteDelete(op.entity, op.entity_id, payload?.deleted_at ?? op.ts)) applied++;
      }
    } catch (e) {
      console.warn('[kura sync] skipped op', op.op_id, e);
    }
    await SyncLog.record(op);
  }
  return applied;
}
