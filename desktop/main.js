// Kura - Electron main process
// Owns: window, SQLite database, secure storage, dialogs, photos, snapshot zip.
// The renderer talks to this process only through the whitelisted IPC channels
// exposed by preload.cjs; the shared core never imports Electron directly.
import { app, BrowserWindow, ipcMain, dialog, safeStorage, protocol, net, shell } from 'electron';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

// dev: isolated profile for multi-instance testing (KURA_PROFILE=b)
if (process.env.KURA_PROFILE) {
  app.setPath('userData', path.join(app.getPath('appData'), 'Kura-' + process.env.KURA_PROFILE));
}

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let win = null;
let db = null;

// ---------------------------------------------------------------- paths
const userData = () => app.getPath('userData');
const photosDir = () => path.join(userData(), 'photos');
const dbPath = () => path.join(userData(), 'kura.db');
const securePath = () => path.join(userData(), 'secure.json');
const devicePath = () => path.join(userData(), 'device.json');

function ensureDirs() {
  fs.mkdirSync(photosDir(), { recursive: true });
}

// ---------------------------------------------------------------- database
// Prefer better-sqlite3 (same engine family as capacitor-sqlite on Android).
// If the native binding does not match the Electron ABI, fall back to the
// built-in node:sqlite so the app still boots.
function openDatabase() {
  try {
    const Database = require('better-sqlite3');
    const d = new Database(dbPath());
    d.pragma('journal_mode = WAL');
    d.pragma('foreign_keys = ON');
    return {
      engine: 'better-sqlite3',
      all: (sql, params = []) => d.prepare(sql).all(...normalize(params)),
      get: (sql, params = []) => d.prepare(sql).get(...normalize(params)) ?? null,
      run: (sql, params = []) => {
        const r = d.prepare(sql).run(...normalize(params));
        return { changes: r.changes, lastInsertRowid: Number(r.lastInsertRowid) };
      },
      tx: (stmts) => {
        const fn = d.transaction((list) => {
          for (const s of list) d.prepare(s.sql).run(...normalize(s.params || []));
        });
        fn(stmts);
        return { ok: true };
      },
    };
  } catch (err) {
    console.warn('[kura] better-sqlite3 unavailable, falling back to node:sqlite:', err.message);
    const { DatabaseSync } = require('node:sqlite');
    const d = new DatabaseSync(dbPath());
    d.exec('PRAGMA journal_mode = WAL');
    d.exec('PRAGMA foreign_keys = ON');
    return {
      engine: 'node:sqlite',
      all: (sql, params = []) => d.prepare(sql).all(...normalize(params)),
      get: (sql, params = []) => d.prepare(sql).get(...normalize(params)) ?? null,
      run: (sql, params = []) => {
        const r = d.prepare(sql).run(...normalize(params));
        return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
      },
      tx: (stmts) => {
        d.exec('BEGIN');
        try {
          for (const s of stmts) d.prepare(s.sql).run(...normalize(s.params || []));
          d.exec('COMMIT');
        } catch (e) {
          d.exec('ROLLBACK');
          throw e;
        }
        return { ok: true };
      },
    };
  }
}

// SQLite bindings reject undefined; map to null.
function normalize(params) {
  return params.map((p) => (p === undefined ? null : p));
}

// ---------------------------------------------------------------- device id
function deviceId() {
  try {
    return JSON.parse(fs.readFileSync(devicePath(), 'utf8')).id;
  } catch {
    const id = crypto.randomUUID();
    fs.writeFileSync(devicePath(), JSON.stringify({ id }));
    return id;
  }
}

// ---------------------------------------------------------------- secure store
function secureRead() {
  try { return JSON.parse(fs.readFileSync(securePath(), 'utf8')); } catch { return {}; }
}
function secureWrite(obj) {
  fs.writeFileSync(securePath(), JSON.stringify(obj));
}
function secureSet(key, value) {
  const store = secureRead();
  if (value === null || value === undefined) {
    delete store[key];
  } else if (safeStorage.isEncryptionAvailable()) {
    store[key] = { enc: true, v: safeStorage.encryptString(String(value)).toString('base64') };
  } else {
    store[key] = { enc: false, v: Buffer.from(String(value)).toString('base64') };
  }
  secureWrite(store);
}
function secureGet(key) {
  const e = secureRead()[key];
  if (!e) return null;
  try {
    return e.enc
      ? safeStorage.decryptString(Buffer.from(e.v, 'base64'))
      : Buffer.from(e.v, 'base64').toString('utf8');
  } catch { return null; }
}

// ---------------------------------------------------------------- crypto (.kura encrypted backup)
function encryptPayload(buf, password) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(buf), cipher.final()]);
  return Buffer.concat([Buffer.from('KURAENC1'), salt, iv, cipher.getAuthTag(), data]);
}
function decryptPayload(buf, password) {
  if (buf.subarray(0, 8).toString() !== 'KURAENC1') throw new Error('not-encrypted');
  const salt = buf.subarray(8, 24);
  const iv = buf.subarray(24, 36);
  const tag = buf.subarray(36, 52);
  const data = buf.subarray(52);
  const key = crypto.scryptSync(password, salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

// ---------------------------------------------------------------- LAN + cloud sync (v1.1)
// Transport lives in sync-transport.js (plain Node, covered by tests);
// here we only keep the host state and wire the IPC.
import { lanStart as transportLanStart, lanConnect as transportLanConnect, cloudScan, cloudPublish } from './sync-transport.js';

let lan = null; // { server, state, port }

async function lanStart(payload) {
  lanStop();
  lan = await transportLanStart({ ...payload, photosDir: photosDir() });
  return { port: lan.port, pin: lan.pin, ips: lan.ips };
}

function lanStop() {
  if (lan?.server) try { lan.server.close(); } catch {}
  lan = null;
}

const lanConnect = (payload) => transportLanConnect({ ...payload, photosDir: photosDir() });

// ---------------------------------------------------------------- ipc
function registerIpc() {
  ipcMain.handle('db:all', (_e, { sql, params }) => db.all(sql, params));
  ipcMain.handle('db:get', (_e, { sql, params }) => db.get(sql, params));
  ipcMain.handle('db:run', (_e, { sql, params }) => db.run(sql, params));
  ipcMain.handle('db:tx', (_e, { stmts }) => db.tx(stmts));

  ipcMain.handle('secure:set', (_e, { key, value }) => { secureSet(key, value); return true; });
  ipcMain.handle('secure:get', (_e, { key }) => secureGet(key));

  ipcMain.handle('device:info', () => ({
    platform: 'desktop',
    os: process.platform,
    deviceId: deviceId(),
    locale: app.getLocale(),
    version: app.getVersion(),
    dbEngine: db.engine,
    userData: userData(),
    // dev-only helpers, inert in packaged builds
    devPro: !app.isPackaged && !!process.env.KURA_PRO,
    autohost: !app.isPackaged && !!process.env.KURA_AUTOHOST,
    devAction: !app.isPackaged ? (process.env.KURA_DEV_ACTION || null) : null,
  }));

  ipcMain.handle('shell:open', (_e, { url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return true;
  });

  // -- photos: stored on disk as <uuid>.<ext>, served via kura-photo://
  ipcMain.handle('photo:save', (_e, { dataBase64, ext }) => {
    const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes((ext || '').toLowerCase()) ? ext.toLowerCase() : 'jpg';
    const name = `${crypto.randomUUID()}.${safeExt}`;
    fs.writeFileSync(path.join(photosDir(), name), Buffer.from(dataBase64, 'base64'));
    return name;
  });
  ipcMain.handle('photo:delete', (_e, { filename }) => {
    const p = path.join(photosDir(), path.basename(filename));
    try { fs.unlinkSync(p); } catch {}
    return true;
  });

  // -- generic text file pick/save (Takara import, CSV, ...)
  ipcMain.handle('file:pickText', async (_e, { filters }) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: filters || [] });
    if (r.canceled || !r.filePaths[0]) return null;
    return { path: r.filePaths[0], text: fs.readFileSync(r.filePaths[0], 'utf8') };
  });
  ipcMain.handle('file:saveText', async (_e, { defaultName, text, filters }) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters: filters || [] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, text, 'utf8');
    return r.filePath;
  });
  ipcMain.handle('file:saveBinary', async (_e, { defaultName, dataBase64, filters }) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters: filters || [] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, Buffer.from(dataBase64, 'base64'));
    return r.filePath;
  });

  // -- spreadsheet import/export (xlsx via adm-zip + minimal OOXML, csv as text)
  const decodeXml = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
  const escXml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const colToIdx = (ref) => { let n = 0; for (const ch of ref) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
  const idxToCol = (i) => { let s = '', n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

  function readXlsx(filePath) {
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(filePath);
    const ssXml = zip.getEntry('xl/sharedStrings.xml') ? zip.readAsText('xl/sharedStrings.xml') : '';
    const shared = [];
    for (const si of ssXml.match(/<si>[\s\S]*?<\/si>/g) || []) {
      shared.push((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map((t) => decodeXml(t.replace(/<[^>]+>/g, ''))).join(''));
    }
    const sheetEntry = (zip.getEntries().find((e) => e.entryName === 'xl/worksheets/sheet1.xml')
      || zip.getEntries().find((e) => /^xl\/worksheets\/.*\.xml$/.test(e.entryName)));
    if (!sheetEntry) return [];
    const sheetXml = zip.readAsText(sheetEntry.entryName);
    const rows = [];
    for (const rowXml of sheetXml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || []) {
      const cells = [];
      for (const cm of rowXml.matchAll(/<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1]; const inner = cm[2] || '';
        const ref = (attrs.match(/r="([A-Z]+)\d+"/) || [])[1];
        const t = (attrs.match(/t="([^"]+)"/) || [])[1];
        let val = '';
        if (t === 's') val = shared[Number((inner.match(/<v>(\d+)<\/v>/) || [])[1])] ?? '';
        else if (t === 'inlineStr' || t === 'str') val = decodeXml((inner.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '');
        else { const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; val = v != null ? decodeXml(v) : ''; }
        if (ref) cells[colToIdx(ref)] = val;
      }
      for (let i = 0; i < cells.length; i++) if (cells[i] == null) cells[i] = '';
      rows.push(cells);
    }
    return rows;
  }

  function writeXlsx(filePath, aoa) {
    const AdmZip = require('adm-zip');
    const zip = new AdmZip();
    let sd = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
    aoa.forEach((row, r) => {
      sd += `<row r="${r + 1}">`;
      row.forEach((v, c) => {
        const ref = idxToCol(c) + (r + 1);
        if (typeof v === 'number' && Number.isFinite(v)) sd += `<c r="${ref}"><v>${v}</v></c>`;
        else { const s = escXml(v); if (s !== '') sd += `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${s}</t></is></c>`; }
      });
      sd += '</row>';
    });
    sd += '</sheetData></worksheet>';
    zip.addFile('[Content_Types].xml', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'));
    zip.addFile('_rels/.rels', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'));
    zip.addFile('xl/workbook.xml', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Kura" sheetId="1" r:id="rId1"/></sheets></workbook>'));
    zip.addFile('xl/_rels/workbook.xml.rels', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'));
    zip.addFile('xl/worksheets/sheet1.xml', Buffer.from(sd));
    zip.writeZip(filePath);
  }

  ipcMain.handle('table:import', async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Spreadsheet', extensions: ['xlsx', 'csv'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const p = r.filePaths[0];
    if (/\.xlsx$/i.test(p)) return { path: p, format: 'xlsx', aoa: readXlsx(p) };
    return { path: p, format: 'csv', text: fs.readFileSync(p, 'utf8') };
  });
  ipcMain.handle('table:exportXlsx', async (_e, { defaultName, aoa }) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
    if (r.canceled || !r.filePath) return null;
    writeXlsx(r.filePath, aoa);
    return r.filePath;
  });

  // -- offline image cache (cover/thumbnail bytes keyed by URL hash)
  const imgCacheDir = () => path.join(userData(), 'imgcache');
  const cacheFileFor = (url) => {
    const h = require('crypto').createHash('sha1').update(String(url)).digest('hex');
    return path.join(imgCacheDir(), h);
  };
  ipcMain.handle('imgcache:get', async (_e, { url }) => {
    try {
      const f = cacheFileFor(url);
      return fs.existsSync(f) ? fs.readFileSync(f).toString('base64') : null;
    } catch { return null; }
  });
  ipcMain.handle('imgcache:put', async (_e, { url, b64 }) => {
    try {
      fs.mkdirSync(imgCacheDir(), { recursive: true });
      fs.writeFileSync(cacheFileFor(url), Buffer.from(b64, 'base64'));
      return true;
    } catch { return false; }
  });

  // -- .kura snapshot: zip(manifest.json, data.json, oplog.json, photos/*)
  ipcMain.handle('sync:writeSnapshot', async (_e, { manifest, data, oplog, photoNames, password }) => {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: `kura-backup-${new Date().toISOString().slice(0, 10)}.kura`,
      filters: [{ name: 'Kura snapshot', extensions: ['kura'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const AdmZip = require('adm-zip');
    const zip = new AdmZip();
    let dataBuf = Buffer.from(JSON.stringify(data));
    let oplogBuf = Buffer.from(JSON.stringify(oplog));
    if (password) {
      dataBuf = encryptPayload(dataBuf, password);
      oplogBuf = encryptPayload(oplogBuf, password);
      manifest.encrypted = true;
    }
    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest)));
    zip.addFile('data.json', dataBuf);
    zip.addFile('oplog.json', oplogBuf);
    for (const name of photoNames || []) {
      const p = path.join(photosDir(), path.basename(name));
      if (fs.existsSync(p)) zip.addFile(`photos/${path.basename(name)}`, fs.readFileSync(p));
    }
    zip.writeZip(r.filePath);
    return r.filePath;
  });

  // -- v1.1: LAN sync
  ipcMain.handle('lan:start', (_e, payload) => lanStart(payload));
  ipcMain.handle('lan:stop', () => { lanStop(); return true; });
  ipcMain.handle('lan:status', () => lan ? {
    running: true, port: lan.port, pin: lan.state.pin,
    receivedOps: lan.state.receivedOps, photosReceived: lan.state.photosReceived,
    peerDevice: lan.state.peerDevice,
  } : { running: false });
  ipcMain.handle('lan:clearReceived', () => { if (lan) lan.state.receivedOps = null; return true; });
  ipcMain.handle('lan:connect', (_e, payload) => lanConnect(payload));

  // -- v1.1: cloud folder
  ipcMain.handle('cloud:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('cloud:scan', (_e, { folder }) => cloudScan(folder));
  ipcMain.handle('cloud:publish', (_e, payload) => cloudPublish({ ...payload, photosDir: photosDir() }));

  // -- outbound HTTP for lookup/AI (renderer CSP stays locked down)
  const NET_ALLOWED_HOSTS = new Set([
    'www.googleapis.com',              // Google Books (ISBN, free, no key)
    'api.upcitemdb.com',               // EAN lookup (free trial tier)
    'generativelanguage.googleapis.com', // Gemini (free tier, user key)
    'api.anthropic.com',               // Claude (user key)
    'api.ebay.com',                    // eBay Browse (user keys, v1.3)
    'www.pricecharting.com',           // PriceCharting (user key, v1.3)
    'covers.openlibrary.org',          // book/manga covers by ISBN (free)
    'openlibrary.org',                 // OpenLibrary title search (free)
    'graphql.anilist.co',              // AniList manga search (free, no key)
    's4.anilist.co',                   // AniList cover images
    'itunes.apple.com',                // movies/music search (free, no key)
    'api.scryfall.com',                // Magic cards (free, no key)
    'cards.scryfall.io',               // Magic card images
    'api.pokemontcg.io',               // Pokemon TCG cards (free tier)
    'images.pokemontcg.io',            // Pokemon card images
    'db.ygoprodeck.com',               // Yu-Gi-Oh cards (free, no key)
    'images.ygoprodeck.com',           // Yu-Gi-Oh card images
    'it.wikipedia.org',                // generic search (photo + description)
    'en.wikipedia.org',
    'upload.wikimedia.org',            // Wikipedia thumbnails
    'books.google.com',                // Google Books cover thumbnails
    'books.googleusercontent.com',     // Google Books cover CDN
  ]);
  ipcMain.handle('net:fetch', async (_e, { url, method, headers, body, rawBody, binary }) => {
    const host = new URL(url).hostname;
    if (!NET_ALLOWED_HOSTS.has(host)) throw new Error('host not allowed: ' + host);
    const res = await net.fetch(url, {
      method: method || 'GET',
      headers: headers || {},
      body: rawBody !== undefined ? rawBody : (body ? JSON.stringify(body) : undefined),
    });
    if (binary) {
      const b64 = Buffer.from(await res.arrayBuffer()).toString('base64');
      return { status: res.status, ok: res.ok, b64 };
    }
    const text = await res.text();
    return { status: res.status, ok: res.ok, text };
  });

  // -- QR data-url (qrcode is CJS, so it lives main-side)
  ipcMain.handle('qr:make', async (_e, { text }) => {
    const QRCode = require('qrcode');
    return QRCode.toDataURL(text, {
      margin: 1, width: 240,
      color: { dark: '#F1C777', light: '#090B0F' },
    });
  });

  ipcMain.handle('sync:readSnapshot', async (_e, { password }) => {
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Kura snapshot', extensions: ['kura', 'zip'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(r.filePaths[0]);
    const readEntry = (n) => { const e = zip.getEntry(n); return e ? e.getData() : null; };
    const manifest = JSON.parse(readEntry('manifest.json').toString());
    let dataBuf = readEntry('data.json');
    let oplogBuf = readEntry('oplog.json');
    if (manifest.encrypted) {
      if (!password) return { needsPassword: true };
      try {
        dataBuf = decryptPayload(dataBuf, password);
        oplogBuf = decryptPayload(oplogBuf, password);
      } catch { return { badPassword: true }; }
    }
    // extract photos that we do not have yet (filenames are UUIDs -> dedup by name)
    const imported = [];
    for (const entry of zip.getEntries()) {
      if (!entry.entryName.startsWith('photos/') || entry.isDirectory) continue;
      const name = path.basename(entry.entryName);
      const dest = path.join(photosDir(), name);
      if (!fs.existsSync(dest)) { fs.writeFileSync(dest, entry.getData()); imported.push(name); }
    }
    return {
      manifest,
      data: JSON.parse(dataBuf.toString()),
      oplog: oplogBuf ? JSON.parse(oplogBuf.toString()) : [],
      photosImported: imported,
    };
  });
}

// ---------------------------------------------------------------- window
function createWindow() {
  win = new BrowserWindow({
    width: process.env.KURA_MOBILE ? 400 : 1360,
    height: process.env.KURA_MOBILE ? 820 : 860,
    minWidth: 380,
    minHeight: 620,
    show: false,
    backgroundColor: '#090B0F',
    autoHideMenuBar: true,
    title: 'Kura',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.loadFile(path.join(__dirname, '..', 'ui', 'index.html'),
    process.env.KURA_ROUTE ? { hash: process.env.KURA_ROUTE } : {});
  win.once('ready-to-show', () => win.show());

  // dev aid: KURA_SHOT=<file.png> captures the window and quits
  if (process.env.KURA_SHOT) {
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(process.env.KURA_SHOT, img.toPNG());
          console.log('[kura] screenshot saved:', process.env.KURA_SHOT);
        } catch (e) { console.error('[kura] screenshot failed:', e); }
        app.quit();
      }, Number(process.env.KURA_SHOT_DELAY || 2500));
    });
  }
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'kura-photo', privileges: { secure: true, supportFetchAPI: true, stream: true } },
]);

app.whenReady().then(() => {
  ensureDirs();
  db = openDatabase();
  console.log('[kura] db engine:', db.engine);

  // photos served to the renderer without exposing fs
  protocol.handle('kura-photo', (req) => {
    const name = path.basename(decodeURIComponent(new URL(req.url).hostname + new URL(req.url).pathname));
    return net.fetch(pathToFileURL(path.join(photosDir(), name)).toString());
  });

  registerIpc();
  createWindow();

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
