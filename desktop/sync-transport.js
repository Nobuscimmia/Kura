// LAN + cloud-folder transport. Plain Node (no Electron imports) so the
// main process delegates here and tests can exercise the real code.
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Rank candidate IPs: real home-LAN ranges first, VPN/CGNAT adapters
// (Tailscale & co, 100.64.0.0/10) last - the QR must point to a reachable IP.
export const sortLanIps = (ips) => {
  const rank = (ip) =>
    ip.startsWith('192.168.') ? 0
      : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 1
        : /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip) ? 4
          : ip.startsWith('10.') ? 2
            : 3;
  return [...ips].sort((a, b) => rank(a) - rank(b));
};

export function lanIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const it of list || []) {
      if (it.family === 'IPv4' && !it.internal) out.push(it.address);
    }
  }
  return sortLanIps(out);
}

function readBody(req, limit = 64 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { req.destroy(); reject(new Error('too-big')); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// ---- host --------------------------------------------------------------
export function lanStart({ oplogText, photoNames, deviceId, photosDir }) {
  const pin = String(crypto.randomInt(100000, 999999));
  const state = {
    pin, oplogText, deviceId, photosDir,
    photoNames: new Set(photoNames || []),
    receivedOps: null, photosReceived: 0, peerDevice: null,
  };

  // The Android client is a WebView (origin http://localhost): it enforces
  // CORS even on LAN, so every response needs these headers or fetch() fails.
  const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
      const url = new URL(req.url, 'http://x');
      if (url.searchParams.get('pin') !== state.pin) {
        res.writeHead(403, CORS); res.end('bad pin'); return;
      }
      const send = (code, data, type = 'application/json') => {
        res.writeHead(code, { 'Content-Type': type, ...CORS });
        res.end(type === 'application/json' ? JSON.stringify(data) : data);
      };
      const p = url.pathname;

      if (p === '/kura/handshake') {
        state.peerDevice = url.searchParams.get('device') || 'unknown';
        send(200, { app: 'kura', device: state.deviceId });
      } else if (p === '/kura/oplog' && req.method === 'GET') {
        send(200, state.oplogText, 'text/plain');
      } else if (p === '/kura/oplog' && req.method === 'POST') {
        state.receivedOps = (await readBody(req)).toString('utf8');
        send(200, { ok: true });
      } else if (p === '/kura/photos') {
        send(200, [...state.photoNames]);
      } else if (p.startsWith('/kura/photo/') && req.method === 'GET') {
        const name = path.basename(decodeURIComponent(p.slice('/kura/photo/'.length)));
        const file = path.join(state.photosDir, name);
        if (!fs.existsSync(file)) { send(404, { err: 'not-found' }); return; }
        send(200, fs.readFileSync(file), 'application/octet-stream');
      } else if (p.startsWith('/kura/photo/') && req.method === 'POST') {
        const name = path.basename(decodeURIComponent(p.slice('/kura/photo/'.length)));
        const dest = path.join(state.photosDir, name);
        if (!fs.existsSync(dest)) {
          fs.writeFileSync(dest, await readBody(req));
          state.photosReceived++;
          state.photoNames.add(name);
        }
        send(200, { ok: true });
      } else {
        send(404, { err: 'not-found' });
      }
    } catch (e) {
      try { res.writeHead(500, CORS); res.end(String(e.message)); } catch {}
    }
  });

  server.listen(0, '0.0.0.0');
  return new Promise((resolve) => {
    server.on('listening', () => {
      resolve({ server, state, port: server.address().port, pin, ips: lanIps() });
    });
  });
}

// ---- client --------------------------------------------------------------
async function lanFetch(base, pathname, { method = 'GET', body, pin, timeoutMs } = {}) {
  const url = `${base}${pathname}${pathname.includes('?') ? '&' : '?'}pin=${pin}`;
  const res = await fetch(url, {
    method, body,
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  if (!res.ok) throw new Error(`peer ${res.status}`);
  return res;
}

export async function lanConnect({ host, port, pin, deviceId, oplogText, photoNames, photosDir }) {
  const base = `http://${host}:${port}`;
  const hs = await (await lanFetch(base, `/kura/handshake?device=${deviceId}`, { pin, timeoutMs: 6000 })).json();
  if (hs.app !== 'kura') throw new Error('not-kura');

  const remoteOplogText = await (await lanFetch(base, '/kura/oplog', { pin })).text();
  await lanFetch(base, '/kura/oplog', { method: 'POST', body: oplogText, pin });

  // photos both ways, dedup by UUID filename
  const remotePhotos = new Set(await (await lanFetch(base, '/kura/photos', { pin })).json());
  const localPhotos = new Set(photoNames || []);
  let downloaded = 0;
  for (const name of remotePhotos) {
    if (localPhotos.has(name)) continue;
    const buf = Buffer.from(await (await lanFetch(base, `/kura/photo/${encodeURIComponent(name)}`, { pin })).arrayBuffer());
    fs.writeFileSync(path.join(photosDir, path.basename(name)), buf);
    downloaded++;
  }
  for (const name of localPhotos) {
    if (remotePhotos.has(name)) continue;
    const buf = fs.readFileSync(path.join(photosDir, path.basename(name)));
    await lanFetch(base, `/kura/photo/${encodeURIComponent(name)}`, { method: 'POST', body: buf, pin });
  }
  return { peerDevice: hs.device, remoteOplogText, photosDownloaded: downloaded };
}

// ---- cloud folder -----------------------------------------------------------
export function cloudScan(folder) {
  const oplogs = [];
  for (const f of fs.readdirSync(folder)) {
    if (/^oplog_[\w-]+\.json$/.test(f)) {
      oplogs.push({ file: f, text: fs.readFileSync(path.join(folder, f), 'utf8') });
    }
  }
  const photosFolder = path.join(folder, 'photos');
  const photoNames = fs.existsSync(photosFolder) ? fs.readdirSync(photosFolder) : [];
  return { oplogs, photoNames };
}

export function cloudPublish({ folder, deviceId, oplogText, photoNames, photosDir }) {
  const lock = path.join(folder, 'kura.lock');
  try {
    const st = fs.existsSync(lock) ? JSON.parse(fs.readFileSync(lock, 'utf8')) : null;
    if (st && st.device !== deviceId && Date.now() - st.ts < 60000) return { locked: true };
  } catch {}
  fs.writeFileSync(lock, JSON.stringify({ device: deviceId, ts: Date.now() }));
  try {
    fs.writeFileSync(path.join(folder, `oplog_${deviceId}.json`), oplogText);
    const photosFolder = path.join(folder, 'photos');
    fs.mkdirSync(photosFolder, { recursive: true });
    const there = new Set(fs.readdirSync(photosFolder));
    let pushed = 0;
    for (const name of photoNames || []) {
      if (there.has(name)) continue;
      const src = path.join(photosDir, path.basename(name));
      if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(photosFolder, path.basename(name))); pushed++; }
    }
    let pulled = 0;
    for (const name of fs.readdirSync(photosFolder)) {
      const dest = path.join(photosDir, path.basename(name));
      if (!fs.existsSync(dest)) { fs.copyFileSync(path.join(photosFolder, name), dest); pulled++; }
    }
    return { ok: true, pushed, pulled };
  } finally {
    try { fs.unlinkSync(lock); } catch {}
  }
}
