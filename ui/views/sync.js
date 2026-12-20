// Sync & Backup: .kura export/import, LAN sync (QR), cloud folder, Takara import.
import { el, modal, toast } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { exportSnapshot, importSnapshot } from '../../core/sync/snapshot.js';
import { convertTakaraBackup } from '../../core/sync/import_takara.js';
import { hostStart, hostStop, hostPoll, join } from '../../core/sync/lan.js';
import { cloudSync, getCloudFolder, setCloudFolder } from '../../core/sync/cloud.js';
import { isPro } from '../../core/licensing/gate.js';
import { Collections, Items, Wishlist } from '../../core/db/dao.js';
import { platform } from '../../platform/index.js';
import { app } from '../app.js';

let lanTimer = null;
function stopLanPolling() {
  if (lanTimer) { clearInterval(lanTimer); lanTimer = null; }
}

export async function renderSync(view) {
  stopLanPolling();
  view.append(
    el('div', { class: 'page-title' }, '⛩️ ' + t('sync.title')),
    el('div', { class: 'page-sub' }, ''));

  // export
  let password = '';
  const passField = el('input', {
    class: 'input', type: 'password', placeholder: t('sync.password'),
    style: 'max-width:240px', oninput: (e) => (password = e.target.value),
  });
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '📤 ' + t('sync.export')),
    el('div', { class: 'panel-sub' }, t('sync.export_sub')),
    el('div', { class: 'panel-row' },
      passField,
      el('button', { class: 'btn btn-gold', onclick: async (e) => {
        e.target.disabled = true;
        try {
          const path = await exportSnapshot({ password: password || null });
          if (path) toast(t('sync.export_done', { path }));
        } catch (err) { toast(String(err.message || err), { error: true }); }
        e.target.disabled = false;
      } }, t('sync.export'))),
    el('div', { style: 'font-size:12px;color:var(--text-3);margin-top:10px' }, '🔒 ' + t('sync.encrypt'))));

  // import
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '📥 ' + t('sync.import')),
    el('div', { class: 'panel-sub' }, t('sync.import_sub')),
    el('button', { class: 'btn', onclick: () => doImport(null) }, t('sync.import'))));

  // takara
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '宝 ' + t('sync.takara')),
    el('div', { class: 'panel-sub' }, t('sync.takara_sub')),
    el('button', { class: 'btn', onclick: importTakara }, t('sync.takara'))));

  // ---- LAN sync (Pro)
  const lanBody = el('div');
  view.append(el('div', { class: 'panel' },
    el('div', { style: 'display:flex;align-items:center;gap:10px' },
      el('h4', {}, '📡 ' + t('sync.lan')),
      isPro() ? null : el('span', { class: 'pro-badge' }, 'PRO')),
    el('div', { class: 'panel-sub' }, t('sync.lan_sub')),
    lanBody));
  paintLanIdle();
  if (app.deviceInfo?.autohost) startHosting(); // dev screenshot aid

  function requirePro() {
    if (isPro()) return true;
    toast(t('pro.feature'), { error: true });
    return false;
  }

  // Progress window shown while joining: connection -> data -> photos x/y -> merge.
  function openSyncProgress() {
    const bar = el('div', { class: 'bar', style: 'width:3%' });
    const stepEl = el('div', { class: 'panel-sub', style: 'margin:0' }, t('sync.progress_connect'));
    const pctEl = el('div', { class: 'gold-text', style: 'font-weight:800;font-size:18px' }, '0%');
    const m = modal({
      title: '📡 ' + t('sync.progress_title'),
      body: el('div', {},
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:12px' }, stepEl, pctEl),
        el('div', { class: 'progress', style: 'margin-top:12px' }, bar)),
      actions: [],
    });
    const set = (pct, label) => {
      bar.style.width = Math.min(100, pct) + '%';
      pctEl.textContent = Math.round(Math.min(100, pct)) + '%';
      if (label) stepEl.textContent = label;
    };
    return {
      close: m.close,
      onProgress: (p) => {
        if (p.phase === 'handshake') set(5, t('sync.progress_connect'));
        else if (p.phase === 'oplog') set(15, t('sync.progress_oplog'));
        else if (p.phase === 'photos') {
          const frac = p.total ? p.done / p.total : 1;
          set(15 + frac * 75, t('sync.progress_photos', { done: p.done, total: p.total }));
        } else if (p.phase === 'merge') set(93, t('sync.progress_merge'));
      },
      finish: () => set(100, t('sync.progress_merge')),
    };
  }

  async function runJoin(target) {
    const prog = openSyncProgress();
    try {
      const r = await join({ ...target, onProgress: prog.onProgress });
      await app.refreshCategories();
      prog.finish();
      setTimeout(prog.close, 350);
      toast(t('sync.lan_done', { n: r.applied, photos: r.photos }));
    } catch (err) {
      prog.close();
      toast(String(err.message || err), { error: true });
    }
  }

  async function scanQrAndJoin() {
    if (!requirePro()) return;
    try {
      const raw = await platform.qr.scan();
      if (!raw) { toast(t('sync.lan_bad_qr'), { error: true }); return; }
      const payload = JSON.parse(raw);
      if (!payload || payload.kura !== 1) { toast(t('sync.lan_bad_qr'), { error: true }); return; }
      await runJoin({ host: payload.host, hosts: payload.hosts, port: payload.port, pin: payload.pin });
    } catch (err) { toast(String(err.message || err), { error: true }); }
  }

  function paintLanIdle() {
    stopLanPolling();
    let joinState = { host: '', port: '', pin: '' };
    const isAndroid = platform.name === 'android';
    lanBody.replaceChildren(
      el('div', { class: 'panel-row' },
        isAndroid
          ? el('button', { class: 'btn btn-gold', onclick: scanQrAndJoin }, '📷 ' + t('sync.lan_scan_qr'))
          : el('button', { class: 'btn btn-gold', onclick: startHosting }, '📡 ' + t('sync.lan_start')),
        el('span', { style: 'color:var(--text-3);font-size:13px' }, t('sync.lan_or')),
        el('input', { class: 'input', style: 'max-width:150px', placeholder: t('sync.lan_host_ph'),
          oninput: (e) => (joinState.host = e.target.value) }),
        el('input', { class: 'input', style: 'max-width:90px', placeholder: t('sync.lan_port'),
          oninput: (e) => (joinState.port = e.target.value) }),
        el('input', { class: 'input', style: 'max-width:110px', placeholder: 'PIN',
          oninput: (e) => (joinState.pin = e.target.value) }),
        el('button', { class: 'btn', onclick: async (e) => {
          if (!requirePro()) return;
          if (!joinState.host || !joinState.port || !joinState.pin) { toast(t('common.required'), { error: true }); return; }
          e.target.disabled = true;
          await runJoin(joinState);
          e.target.disabled = false;
        } }, t('sync.lan_connect'))));
  }

  async function startHosting() {
    if (!requirePro()) return;
    try {
      const info = await hostStart();
      const liveEl = el('div', { style: 'font-size:13px;color:var(--text-2);margin-bottom:6px' }, t('sync.lan_waiting'));
      lanBody.replaceChildren(
        el('div', { style: 'display:flex;gap:22px;align-items:center;flex-wrap:wrap' },
          info.qrDataUrl
            ? el('img', { src: info.qrDataUrl, style: 'width:180px;height:180px;border-radius:14px;border:1px solid var(--border)' })
            : null,
          el('div', {},
            liveEl,
            el('div', { style: 'font-size:20px;font-weight:700' }, `${info.host}:${info.port}`),
            el('div', { class: 'gold-text', style: 'font-size:30px;font-weight:800;letter-spacing:6px;margin:6px 0 14px' }, info.pin),
            el('button', { class: 'btn btn-danger btn-sm', onclick: () => { hostStop(); paintLanIdle(); } },
              t('sync.lan_stop')))));
      lanTimer = setInterval(async () => {
        try {
          const st = await hostPoll();
          if (!st.running) { paintLanIdle(); return; }
          if (st.peer) {
            liveEl.textContent = '📥 ' + t('sync.lan_peer', { name: st.peer, n: st.photosReceived || 0 });
          }
          if (st.merged) {
            await app.refreshCategories();
            toast(t('sync.lan_done', { n: st.merged.applied, photos: st.merged.photos }));
          }
        } catch { /* keep polling */ }
      }, 800);
    } catch (err) { toast(String(err.message || err), { error: true }); }
  }

  // ---- cloud folder (Pro)
  const cloudBody = el('div');
  view.append(el('div', { class: 'panel' },
    el('div', { style: 'display:flex;align-items:center;gap:10px' },
      el('h4', {}, '☁️ ' + t('sync.cloud')),
      isPro() ? null : el('span', { class: 'pro-badge' }, 'PRO')),
    el('div', { class: 'panel-sub' }, t('sync.cloud_sub')),
    cloudBody));
  await paintCloud();

  async function paintCloud() {
    const folder = await getCloudFolder();
    cloudBody.replaceChildren(
      el('div', { class: 'panel-row' },
        el('button', { class: 'btn', onclick: async () => {
          if (!requirePro()) return;
          const picked = await platform.cloud.pickFolder();
          if (picked) { await setCloudFolder(picked); await paintCloud(); }
        } }, '📁 ' + t('sync.cloud_pick')),
        folder ? el('button', { class: 'btn btn-gold', onclick: async (e) => {
          if (!requirePro()) return;
          e.target.disabled = true;
          try {
            const r = await cloudSync();
            if (r.locked) toast(t('sync.cloud_locked'), { error: true });
            else { await app.refreshCategories(); toast(t('sync.cloud_done', { n: r.applied, photos: r.pulled })); }
          } catch (err) { toast(String(err.message || err), { error: true }); }
          e.target.disabled = false;
        } }, '🔄 ' + t('sync.cloud_sync_now')) : null),
      el('div', { style: 'font-size:12px;color:var(--text-3);margin-top:10px;word-break:break-all' },
        folder || t('sync.cloud_none')));
  }

  async function doImport(password) {
    try {
      const res = await importSnapshot({ password });
      if (!res) return;
      if (res.badPassword) { toast(t('sync.bad_password'), { error: true }); return; }
      if (res.needsPassword) {
        let pwd = '';
        modal({
          title: t('sync.import'),
          body: el('div', { class: 'field' },
            el('label', {}, t('sync.password_needed')),
            el('input', { class: 'input', type: 'password', oninput: (e) => (pwd = e.target.value) })),
          actions: [
            { label: t('common.cancel') },
            { label: t('common.confirm'), kind: 'gold', onClick: () => doImport(pwd) },
          ],
        });
        return;
      }
      await app.refreshCategories();
      toast(t('sync.import_done', { items: res.updated, photos: res.photos }));
    } catch (err) { toast(String(err.message || err), { error: true }); }
  }

  async function importTakara() {
    const picked = await platform.files.pickText([{ name: 'Takara backup', extensions: ['json'] }]);
    if (!picked) return;
    try {
      const converted = convertTakaraBackup(JSON.parse(picked.text));
      for (const c of converted.collections) await Collections.save(c);
      for (const i of converted.items) await Items.save(i);
      for (const w of converted.wishlist) await Wishlist.save(w);
      toast(t('sync.takara_done', {
        items: converted.items.length + converted.wishlist.length,
        collections: converted.collections.length,
      }));
    } catch {
      toast(t('sync.takara_invalid'), { error: true });
    }
  }
}
