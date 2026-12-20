// Wi-Fi LAN sync (v1.1, Pro). Zero config, zero internet.
// Host (desktop): ephemeral HTTP server + session PIN, pairing via QR.
// Client: scans the QR (Android) or types host/PIN (desktop) and exchanges
// oplog + photos both ways; both sides merge with the shared engine.
import { platform } from '../../platform/index.js';
import { SyncLog, Photos, deviceId } from '../db/dao.js';
import { applyOps } from './merge.js';

export async function hostStart() {
  const info = await platform.lan.start({
    oplogText: JSON.stringify(await SyncLog.all()),
    photoNames: await Photos.allFilenames(),
    deviceId: await deviceId(),
  });
  // ips are ranked (LAN first, VPN last); the client tries them in order
  const hosts = (info.ips || []).slice(0, 4);
  const host = hosts[0] || '127.0.0.1';
  const qrPayload = JSON.stringify({ kura: 1, host, hosts, port: info.port, pin: info.pin });
  return { ...info, host, qrDataUrl: await platform.qr.make(qrPayload) };
}

export async function hostStop() {
  await platform.lan.stop();
}

// Poll while hosting: when the peer pushed its oplog, merge it.
// peer/photosReceived are always returned so the UI can show live transfer state.
export async function hostPoll() {
  const st = await platform.lan.status();
  if (!st.running) return { running: false };
  const live = { running: true, peer: st.peerDevice, photosReceived: st.photosReceived };
  if (!st.receivedOps) return { ...live, merged: null };
  await platform.lan.clearReceived();
  const applied = await applyOps(JSON.parse(st.receivedOps));
  return {
    ...live,
    merged: { applied, photos: st.photosReceived, peer: st.peerDevice },
  };
}

export async function join({ host, hosts, port, pin, onProgress }) {
  const candidates = [...new Set([...(hosts || []), host].filter(Boolean))];
  const base = {
    port: Number(port), pin: String(pin).trim(),
    deviceId: await deviceId(),
    oplogText: JSON.stringify(await SyncLog.all()),
    photoNames: await Photos.allFilenames(),
    onProgress,
  };
  let res = null;
  let lastErr = null;
  for (const h of candidates) {
    try {
      res = await platform.lan.connect({ ...base, host: h });
      break;
    } catch (err) {
      lastErr = err;
      // the peer answered but refused (wrong pin / not kura): no point retrying
      if (/peer |not-kura/.test(String(err?.message))) throw err;
    }
  }
  if (!res) throw lastErr || new Error('no-host');
  onProgress?.({ phase: 'merge', done: 0, total: 0 });
  const applied = await applyOps(JSON.parse(res.remoteOplogText));
  return { applied, photos: res.photosDownloaded, peer: res.peerDevice };
}
