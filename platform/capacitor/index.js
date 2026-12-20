// Android adapter (Capacitor). Same interface as platform/electron.
// Uses the RAW native bridge (window.Capacitor.Plugins.*) so the app ships
// unbundled ES modules, exactly like the desktop build.
// Plugins required in the Android project: @capacitor-community/sqlite,
// @capacitor/filesystem, @capacitor/device, @capacitor/share,
// capacitor-secure-storage-plugin, @capacitor-mlkit/barcode-scanning.

const Cap = () => window.Capacitor;
const P = (name) => {
  const p = Cap()?.Plugins?.[name];
  if (!p) throw new Error(`plugin not available: ${name}`);
  return p;
};

const DB_NAME = 'kura';
let dbReady = null;
let photosBaseUrl = ''; // http://localhost/_capacitor_file_/... prefix, cached

async function ensureDb() {
  if (!dbReady) {
    dbReady = (async () => {
      const sqlite = P('CapacitorSQLite');
      try {
        await sqlite.createConnection({ database: DB_NAME, version: 1, encrypted: false, mode: 'no-encryption' });
      } catch { /* connection may already exist (hot reload) */ }
      await sqlite.open({ database: DB_NAME });
      // cache the photos base URL for sync photo.url() calls
      try {
        const fs = P('Filesystem');
        await fs.mkdir({ path: 'photos', directory: 'DATA', recursive: true }).catch(() => {});
        const { uri } = await fs.getUri({ path: 'photos', directory: 'DATA' });
        photosBaseUrl = Cap().convertFileSrc(uri) + '/';
      } catch { /* photos stay emoji-only until available */ }
      return sqlite;
    })();
  }
  return dbReady;
}

// filename-safe deterministic hash for the image cache (no crypto in WebView)
const hashUrl = (url) => {
  let h = 5381;
  const s = String(url);
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'i' + h.toString(36) + '_' + (s.length.toString(36));
};

const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const bytesToB64 = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
};

// hidden <input type=file> picker (WebView opens the system document picker)
function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}

// write to cache and open the share sheet (Android's way of "saving" a file)
async function shareFile(name, dataBase64) {
  const fs = P('Filesystem');
  await fs.writeFile({ path: name, data: dataBase64, directory: 'CACHE' });
  const { uri } = await fs.getUri({ path: name, directory: 'CACHE' });
  await P('Share').share({ title: name, url: uri });
  return name;
}

export const platform = {
  name: 'android',

  db: {
    all: async (sql, params = []) => {
      const sqlite = await ensureDb();
      const r = await sqlite.query({ database: DB_NAME, statement: sql, values: params });
      return r.values || [];
    },
    get: async (sql, params = []) => {
      const sqlite = await ensureDb();
      const r = await sqlite.query({ database: DB_NAME, statement: sql, values: params });
      return (r.values || [])[0] ?? null;
    },
    run: async (sql, params = []) => {
      const sqlite = await ensureDb();
      const r = await sqlite.run({ database: DB_NAME, statement: sql, values: params });
      return { changes: r.changes?.changes ?? 0, lastInsertRowid: r.changes?.lastId ?? 0 };
    },
    tx: async (stmts) => {
      const sqlite = await ensureDb();
      await sqlite.executeSet({
        database: DB_NAME,
        set: stmts.map((s) => ({ statement: s.sql, values: s.params || [] })),
      });
      return { ok: true };
    },
  },

  secure: {
    set: async (key, value) => {
      if (value === null || value === undefined) {
        await P('SecureStoragePlugin').remove({ key }).catch(() => {});
        return true;
      }
      await P('SecureStoragePlugin').set({ key, value: String(value) });
      return true;
    },
    get: async (key) => {
      try { return (await P('SecureStoragePlugin').get({ key })).value; }
      catch { return null; }
    },
    remove: async (key) => {
      await P('SecureStoragePlugin').remove({ key }).catch(() => {});
      return true;
    },
  },

  device: {
    info: async () => {
      const device = P('Device');
      const [{ identifier }, { value: locale }] = await Promise.all([
        device.getId(), device.getLanguageCode(),
      ]);
      return { platform: 'android', deviceId: identifier, locale, version: '1.0.0' };
    },
  },

  photos: {
    save: async (dataBase64, ext) => {
      const name = `${crypto.randomUUID()}.${ext || 'jpg'}`;
      await P('Filesystem').writeFile({
        path: `photos/${name}`, data: dataBase64, directory: 'DATA', recursive: true,
      });
      return name;
    },
    remove: async (filename) => {
      await P('Filesystem').deleteFile({ path: `photos/${filename}`, directory: 'DATA' }).catch(() => {});
      return true;
    },
    url: (filename) => (photosBaseUrl ? photosBaseUrl + encodeURIComponent(filename) : ''),
  },

  files: {
    pickText: async (filters) => {
      const exts = (filters || []).flatMap((f) => f.extensions || []).map((e) => '.' + e).join(',');
      const file = await pickFile(exts || undefined);
      if (!file) return null;
      return { path: file.name, text: await file.text() };
    },
    saveText: async (defaultName, text) => {
      return shareFile(defaultName, btoa(unescape(encodeURIComponent(text))));
    },
    saveBinary: async (defaultName, dataBase64) => {
      return shareFile(defaultName, dataBase64);
    },
    // Android: no native xlsx - import CSV only (pick a .csv), export via csv/pdf
    importTable: async () => {
      const file = await pickFile('.csv,text/csv');
      if (!file) return null;
      return { path: file.name, format: 'csv', text: await file.text() };
    },
    exportXlsx: async () => { throw new Error('android: export in CSV o PDF'); },
    canXlsx: false,
  },

  // .kura snapshot on Android: JSON only (no zip/photos) - data still merges
  // losslessly thanks to the shared oplog; photos travel via LAN sync.
  sync: {
    writeSnapshot: async (manifest, data, oplog) => {
      const name = `kura-backup-${new Date().toISOString().slice(0, 10)}.kurajson`;
      const payload = JSON.stringify({ manifest: { ...manifest, photosIncluded: false }, data, oplog });
      return shareFile(name, btoa(unescape(encodeURIComponent(payload))));
    },
    readSnapshot: async () => {
      const file = await pickFile('.kurajson,.json');
      if (!file) return null;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed?.manifest?.app !== 'kura') return null;
        return { ...parsed, photosImported: [] };
      } catch { return null; }
    },
  },

  // LAN sync: Android is CLIENT only - scan the desktop QR, then exchange
  // oplog + photos over the local network (requires cleartext http).
  lan: {
    start: async () => { throw new Error('android: host mode not supported'); },
    stop: async () => true,
    status: async () => ({ running: false }),
    clearReceived: async () => true,
    connect: async ({ host, port, pin, deviceId, oplogText, photoNames, onProgress }) => {
      const tick = (phase, done = 0, total = 0) => { try { onProgress?.({ phase, done, total }); } catch { /* ui only */ } };
      const base = `http://${host}:${port}`;
      const get = async (path, type = 'json', timeoutMs) => {
        const res = await fetch(`${base}${path}${path.includes('?') ? '&' : '?'}pin=${pin}`,
          timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : undefined);
        if (!res.ok) throw new Error(`peer ${res.status}`);
        return type === 'json' ? res.json() : type === 'text' ? res.text() : res.arrayBuffer();
      };
      const post = async (path, body) => {
        const res = await fetch(`${base}${path}?pin=${pin}`, { method: 'POST', body });
        if (!res.ok) throw new Error(`peer ${res.status}`);
      };

      tick('handshake');
      // short timeout: unreachable candidate IPs (VPN adapters) must fail fast
      const hs = await get(`/kura/handshake?device=${deviceId}`, 'json', 6000);
      if (hs.app !== 'kura') throw new Error('not-kura');

      tick('oplog');
      const remoteOplogText = await get('/kura/oplog', 'text');
      await post('/kura/oplog', oplogText);

      const remotePhotos = new Set(await get('/kura/photos'));
      const localPhotos = new Set(photoNames || []);
      const toDownload = [...remotePhotos].filter((n) => !localPhotos.has(n));
      const toUpload = [...localPhotos].filter((n) => !remotePhotos.has(n));
      const total = toDownload.length + toUpload.length;
      let moved = 0;
      tick('photos', 0, total);

      const fs = P('Filesystem');
      let downloaded = 0;
      for (const name of toDownload) {
        const buf = await get(`/kura/photo/${encodeURIComponent(name)}`, 'bin');
        await fs.writeFile({
          path: `photos/${name}`, data: bytesToB64(new Uint8Array(buf)),
          directory: 'DATA', recursive: true,
        });
        downloaded++;
        tick('photos', ++moved, total);
      }
      for (const name of toUpload) {
        const { data } = await fs.readFile({ path: `photos/${name}`, directory: 'DATA' });
        await post(`/kura/photo/${encodeURIComponent(name)}`, b64ToBytes(data));
        tick('photos', ++moved, total);
      }
      return { peerDevice: hs.device, remoteOplogText, photosDownloaded: downloaded };
    },
  },

  cloud: {
    pickFolder: async () => null, // SAF folder access: planned, not in v1 Android
    scan: async () => ({ oplogs: [], photoNames: [] }),
    publish: async () => ({ ok: false }),
  },

  qr: {
    make: async () => null, // Android only scans QRs (host is desktop)
    // extra, Android-only: scan a QR/barcode with ML Kit, returns the raw text
    scan: async () => {
      const scanner = P('BarcodeScanner');
      const { camera } = await scanner.requestPermissions();
      if (camera !== 'granted' && camera !== 'limited') throw new Error('camera-denied');
      const { barcodes } = await scanner.scan();
      return barcodes?.[0]?.rawValue || null;
    },
  },

  net: {
    // WebView fetch is CORS-blocked on external APIs (origin http://localhost):
    // go through the native CapacitorHttp plugin, which has no origin checks.
    fetch: async (url, { method = 'GET', headers = {}, body, rawBody, binary } = {}) => {
      const http = Cap()?.Plugins?.CapacitorHttp;
      if (http) {
        const res = await http.request({
          url, method, headers,
          // objects are serialized natively per content-type; rawBody stays raw
          data: rawBody !== undefined ? rawBody : (body ?? undefined),
          responseType: binary ? 'blob' : 'text',
        });
        const ok = res.status >= 200 && res.status < 300;
        if (binary) return { status: res.status, ok, b64: typeof res.data === 'string' ? res.data : null };
        const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');
        return { status: res.status, ok, text };
      }
      const payload = rawBody !== undefined ? rawBody : (body ? JSON.stringify(body) : undefined);
      const res = await fetch(url, { method, headers, body: payload });
      if (binary) return { status: res.status, ok: res.ok, b64: bytesToB64(new Uint8Array(await res.arrayBuffer())) };
      return { status: res.status, ok: res.ok, text: await res.text() };
    },
  },

  shell: {
    open: async (url) => { window.open(url, '_blank'); },
  },

  // offline image cache: bytes keyed by a hash of the URL, in DATA/imgcache
  images: {
    cacheGet: async (url) => {
      try {
        const { data } = await P('Filesystem').readFile({ path: `imgcache/${hashUrl(url)}`, directory: 'DATA' });
        return typeof data === 'string' ? data : null;
      } catch { return null; }
    },
    cachePut: async (url, b64) => {
      try {
        await P('Filesystem').writeFile({ path: `imgcache/${hashUrl(url)}`, data: b64, directory: 'DATA', recursive: true });
        return true;
      } catch { return false; }
    },
  },

  app: {
    // hardware back button (@capacitor/app); cb decides navigate vs minimize
    onBack: (cb) => {
      try { P('App').addListener('backButton', () => cb()); } catch { /* plugin missing */ }
    },
    minimize: () => { try { P('App').minimizeApp(); } catch { /* ignore */ } },
  },
};
