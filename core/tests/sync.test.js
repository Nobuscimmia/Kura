// Core tests: real DAOs + merge engine on an in-memory node:sqlite,
// with the native bridge mocked before the platform module loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const db = new DatabaseSync(':memory:');
const norm = (p = []) => p.map((x) => (x === undefined ? null : x));

globalThis.window = {
  kuraNative: {
    async invoke(channel, { sql, params, stmts } = {}) {
      switch (channel) {
        case 'db:all': return db.prepare(sql).all(...norm(params));
        case 'db:get': return db.prepare(sql).get(...norm(params)) ?? null;
        case 'db:run': { const r = db.prepare(sql).run(...norm(params)); return { changes: Number(r.changes) }; }
        case 'db:tx':
          db.exec('BEGIN');
          try { for (const s of stmts) db.prepare(s.sql).run(...norm(s.params)); db.exec('COMMIT'); }
          catch (e) { db.exec('ROLLBACK'); throw e; }
          return { ok: true };
        case 'device:info': return { deviceId: 'device-A', platform: 'test', locale: 'it', version: '1.0.0' };
        default: throw new Error('unmocked channel ' + channel);
      }
    },
  },
};

const { migrate } = await import('../db/migrate.js');
const { Items, Collections, SyncLog, uuid } = await import('../db/dao.js');
const { applyOps } = await import('../sync/merge.js');
const { convertTakaraBackup } = await import('../sync/import_takara.js');
const { verifyOffline, loadSecret } = await import('../licensing/hmac.js');

await migrate();
const col = await Collections.save({ name: 'Test', category_id: 'tpl_other' });

const remoteOp = (entity, payload, op = 'upsert') => ({
  op_id: uuid(), device_id: 'device-B', entity,
  entity_id: payload.id, op,
  payload_json: JSON.stringify(payload), ts: Date.now(),
});

test('local writes feed sync_log', async () => {
  const item = await Items.save({ collection_id: col.id, name: 'Local card' });
  const ops = await SyncLog.all();
  assert.ok(ops.some((o) => o.entity === 'items' && o.entity_id === item.id && o.op === 'upsert'));
});

test('merge inserts unseen remote rows', async () => {
  const id = uuid();
  const applied = await applyOps([remoteOp('items', {
    id, collection_id: col.id, name: 'Remote card',
    quantity: 1, currency: 'EUR', created_at: 1000, updated_at: 1000,
  })]);
  assert.equal(applied, 1);
  assert.equal((await Items.get(id)).name, 'Remote card');
});

test('last-write-wins: older remote update is ignored, newer applied', async () => {
  const item = await Items.save({ collection_id: col.id, name: 'Mine', notes: 'local' });
  const older = await applyOps([remoteOp('items', { ...item, notes: 'stale', updated_at: item.updated_at - 5000 })]);
  assert.equal(older, 0);
  assert.equal((await Items.get(item.id)).notes, 'local');

  const newer = await applyOps([remoteOp('items', { ...item, notes: 'fresh', updated_at: item.updated_at + 5000 })]);
  assert.equal(newer, 1);
  assert.equal((await Items.get(item.id)).notes, 'fresh');
});

test('remote tombstone beats older local update', async () => {
  const item = await Items.save({ collection_id: col.id, name: 'Doomed' });
  const ts = item.updated_at + 1000;
  const applied = await applyOps([{
    op_id: uuid(), device_id: 'device-B', entity: 'items', entity_id: item.id,
    op: 'delete', payload_json: JSON.stringify({ deleted_at: ts }), ts,
  }]);
  assert.equal(applied, 1);
  assert.ok((await Items.get(item.id)).deleted_at);
});

test('replayed ops are idempotent', async () => {
  const op = remoteOp('items', {
    id: uuid(), collection_id: col.id, name: 'Once only',
    quantity: 1, currency: 'EUR', created_at: 2000, updated_at: 2000,
  });
  assert.equal(await applyOps([op]), 1);
  assert.equal(await applyOps([op]), 0); // op_id already recorded
});

test('takara backup converts to collections/items/wishlist', () => {
  const out = convertTakaraBackup({
    items: [
      { title: 'Naruto 1', categoryId: 'manga', status: 'owned', author: 'Kishimoto', pricePaid: '4,50', priceEstimate: '12' },
      { title: 'Lugia', categoryId: 'tcg', status: 'wishlist', priceEstimate: '400' },
    ],
  });
  assert.equal(out.collections.length, 1);
  assert.equal(out.collections[0].category_id, 'tpl_manga');
  assert.equal(out.items.length, 1);
  assert.equal(out.items[0].purchase_price, 4.5);
  assert.equal(JSON.parse(out.items[0].fields_json).author, 'Kishimoto');
  assert.equal(out.wishlist.length, 1);
  assert.equal(out.wishlist[0].target_price, 400);
});

test('offline license keys verify (and garbage does not)', async (t) => {
  const SECRET = await loadSecret();
  if (!SECRET) return t.skip('core/licensing/secret.local.js is missing');
  const base = 'KURA-TEST-KEYA';
  const sig = crypto.createHmac('sha256', SECRET).update(base).digest('hex').slice(0, 4).toUpperCase();
  assert.equal(await verifyOffline(`${base}-${sig}`), true);
  assert.equal(await verifyOffline('KURA-AAAA-BBBB-0000'), false);
  assert.equal(await verifyOffline('garbage'), false);
});

test('timed license keys carry an expiry and expired ones are refused', async (t) => {
  const { encodeExpiryBlock, checkKey } = await import('../licensing/hmac.js');
  const SECRET = await loadSecret();
  if (!SECRET) return t.skip('core/licensing/secret.local.js is missing');
  const sign = (b) => crypto.createHmac('sha256', SECRET).update(b).digest('hex').slice(0, 4).toUpperCase();

  const future = Date.now() + 180 * 86400000;
  const okBase = `KURA-TEST-KEYA-${encodeExpiryBlock(future)}`;
  const okKey = `${okBase}-${sign(okBase)}`;
  assert.equal(await verifyOffline(okKey), true);
  const chk = await checkKey(okKey);
  assert.ok(chk.expiresAt > Date.now() + 170 * 86400000);

  const past = Date.now() - 5 * 86400000;
  const oldBase = `KURA-TEST-KEYA-${encodeExpiryBlock(past)}`;
  const oldKey = `${oldBase}-${sign(oldBase)}`;
  assert.equal(await verifyOffline(oldKey), false);
  assert.equal((await checkKey(oldKey)).expired, true);

  // tampering with the expiry block breaks the signature
  const tampered = `KURA-TEST-KEYA-${encodeExpiryBlock(future + 365 * 86400000)}-${sign(oldBase)}`;
  assert.equal(await verifyOffline(tampered), false);
});
