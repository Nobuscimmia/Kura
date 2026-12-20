// Real round-trip tests for the LAN and cloud-folder transports
// (the same code the Electron main process runs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { lanStart, lanConnect, cloudScan, cloudPublish, sortLanIps } from '../../desktop/sync-transport.js';

const tmp = (name) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `kura-${name}-`));
  return d;
};

test('LAN: candidate IPs ranked home-LAN first, VPN/CGNAT last', () => {
  assert.deepEqual(
    sortLanIps(['100.113.80.54', '10.0.0.7', '192.168.1.23', '172.20.5.5', '25.1.2.3']),
    ['192.168.1.23', '172.20.5.5', '10.0.0.7', '25.1.2.3', '100.113.80.54']);
});

test('LAN: full host<->client exchange (oplog + photos both ways)', async () => {
  const photosA = tmp('photosA');
  const photosB = tmp('photosB');
  fs.writeFileSync(path.join(photosA, 'aaa.jpg'), 'PHOTO-FROM-A');
  fs.writeFileSync(path.join(photosB, 'bbb.jpg'), 'PHOTO-FROM-B');

  const host = await lanStart({
    oplogText: JSON.stringify([{ op_id: 'op-A1' }]),
    photoNames: ['aaa.jpg'],
    deviceId: 'dev-A',
    photosDir: photosA,
  });

  try {
    const res = await lanConnect({
      host: '127.0.0.1', port: host.port, pin: host.pin,
      deviceId: 'dev-B',
      oplogText: JSON.stringify([{ op_id: 'op-B1' }]),
      photoNames: ['bbb.jpg'],
      photosDir: photosB,
    });

    // client got the host's oplog; host got the client's
    assert.equal(JSON.parse(res.remoteOplogText)[0].op_id, 'op-A1');
    assert.equal(res.peerDevice, 'dev-A');
    assert.equal(JSON.parse(host.state.receivedOps)[0].op_id, 'op-B1');
    assert.equal(host.state.peerDevice, 'dev-B');

    // photos moved both ways, dedup by name
    assert.equal(fs.readFileSync(path.join(photosB, 'aaa.jpg'), 'utf8'), 'PHOTO-FROM-A');
    assert.equal(fs.readFileSync(path.join(photosA, 'bbb.jpg'), 'utf8'), 'PHOTO-FROM-B');
    assert.equal(res.photosDownloaded, 1);
    assert.equal(host.state.photosReceived, 1);
  } finally {
    host.server.close();
  }
});

test('LAN: responses carry CORS headers (Android WebView requires them)', async () => {
  const host = await lanStart({
    oplogText: '[]', photoNames: [], deviceId: 'dev-A', photosDir: tmp('cors'),
  });
  try {
    const base = `http://127.0.0.1:${host.port}`;
    const pre = await fetch(`${base}/kura/oplog?pin=${host.pin}`, { method: 'OPTIONS' });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), '*');

    const ok = await fetch(`${base}/kura/handshake?device=dev-B&pin=${host.pin}`);
    assert.equal(ok.headers.get('access-control-allow-origin'), '*');

    const bad = await fetch(`${base}/kura/oplog?pin=000000`);
    assert.equal(bad.status, 403);
    assert.equal(bad.headers.get('access-control-allow-origin'), '*');
  } finally {
    host.server.close();
  }
});

test('LAN: wrong PIN is rejected', async () => {
  const host = await lanStart({
    oplogText: '[]', photoNames: [], deviceId: 'dev-A', photosDir: tmp('pin'),
  });
  try {
    await assert.rejects(() => lanConnect({
      host: '127.0.0.1', port: host.port, pin: '000000',
      deviceId: 'dev-B', oplogText: '[]', photoNames: [], photosDir: tmp('pin2'),
    }), /peer 403/);
  } finally {
    host.server.close();
  }
});

test('cloud folder: publish + scan across two devices, photos and lock', () => {
  const folder = tmp('cloud');
  const photosA = tmp('cphotosA');
  const photosB = tmp('cphotosB');
  fs.writeFileSync(path.join(photosA, 'pa.jpg'), 'A');

  // device A publishes
  const pubA = cloudPublish({
    folder, deviceId: 'dev-A',
    oplogText: JSON.stringify([{ op_id: 'op-A1' }]),
    photoNames: ['pa.jpg'], photosDir: photosA,
  });
  assert.equal(pubA.ok, true);
  assert.equal(pubA.pushed, 1);

  // device B scans: sees A's oplog and photo
  const scanB = cloudScan(folder);
  assert.equal(scanB.oplogs.length, 1);
  assert.equal(scanB.oplogs[0].file, 'oplog_dev-A.json');
  assert.deepEqual(scanB.photoNames, ['pa.jpg']);

  // device B publishes: pushes nothing, pulls A's photo
  const pubB = cloudPublish({
    folder, deviceId: 'dev-B',
    oplogText: JSON.stringify([{ op_id: 'op-B1' }]),
    photoNames: [], photosDir: photosB,
  });
  assert.equal(pubB.pulled, 1);
  assert.equal(fs.readFileSync(path.join(photosB, 'pa.jpg'), 'utf8'), 'A');

  // both oplogs now live in the folder; a fresh foreign lock blocks writers
  assert.equal(cloudScan(folder).oplogs.length, 2);
  fs.writeFileSync(path.join(folder, 'kura.lock'), JSON.stringify({ device: 'dev-C', ts: Date.now() }));
  const blocked = cloudPublish({ folder, deviceId: 'dev-A', oplogText: '[]', photoNames: [], photosDir: photosA });
  assert.equal(blocked.locked, true);
});
