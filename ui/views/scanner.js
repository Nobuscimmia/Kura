// Scanner modal: barcode/ISBN lookup (free - works with USB barcode readers
// too, they type digits) + AI photo scan (Pro; Gemini free tier or Claude).
// Both paths end in the item form, pre-filled and editable.
import { el, modal, toast, readImageFile, fmtEUR } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { lookupBarcode } from '../../core/lookup/barcode.js';
import { scanPhoto, scanShelf } from '../../core/ai/vision.js';
import { isPro } from '../../core/licensing/gate.js';
import { Items } from '../../core/db/dao.js';
import { platform } from '../../platform/index.js';
import { app } from '../app.js';
import { itemFormModal } from './itemForm.js';

export function scannerModal({ collection, category, onSaved }) {
  const defs = JSON.parse(category?.fields_json || '[]');
  let busy = false;

  const resultBox = el('div');

  const showResult = (hit, photo = null) => {
    resultBox.replaceChildren(el('div', { class: 'row', style: 'margin-top:14px' },
      el('div', { class: 'row-icon' },
        photo ? el('img', { src: `data:image/jpeg;base64,${photo.base64}`, style: 'width:100%;height:100%;object-fit:cover;border-radius:11px' }) : '🔍'),
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title' }, hit.name),
        el('div', { class: 'row-sub' },
          Object.entries(hit.fields || {}).slice(0, 3).map(([k, v]) => `${v}`).join(' · ') +
          (hit.confidence != null ? ` · ${Math.round(hit.confidence * 100)}%` : ''))),
      el('button', {
        class: 'btn btn-gold btn-sm',
        onclick: () => {
          close();
          itemFormModal({
            collection, category,
            presetName: hit.name,
            preset: hit.fields || {},
            presetPhoto: photo,
            onSaved,
          });
        },
      }, '+ ' + t('scan.create'))));
  };

  // ---- barcode (free)
  let code = '';
  const codeInput = el('input', {
    class: 'input', placeholder: t('scan.barcode_ph'),
    onkeydown: (e) => { if (e.key === 'Enter') doLookup(); },
    oninput: (e) => (code = e.target.value),
  });
  async function doLookup() {
    if (!code.trim() || busy) return;
    busy = true;
    resultBox.replaceChildren(el('div', { style: 'margin-top:14px;color:var(--text-2)' }, t('common.loading')));
    try {
      const hit = await lookupBarcode(code);
      if (hit) showResult(hit);
      else resultBox.replaceChildren(el('div', { class: 'missing-note', style: 'margin-top:14px' }, t('scan.not_found')));
    } catch (err) {
      toast(String(err.message || err), { error: true });
      resultBox.replaceChildren();
    }
    busy = false;
  }

  // ---- AI photo (Pro)
  async function doPhotoScan() {
    if (!isPro()) { toast(t('pro.feature'), { error: true }); return; }
    const input = el('input', { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      if (!input.files[0] || busy) return;
      busy = true;
      resultBox.replaceChildren(el('div', { style: 'margin-top:14px;color:var(--text-2)' }, '🤖 ' + t('scan.ai_working')));
      try {
        const photo = await readImageFile(input.files[0]);
        const res = await scanPhoto({ base64: photo.base64, defs });
        if (res.needsKey) {
          resultBox.replaceChildren(el('div', { class: 'missing-note', style: 'margin-top:14px' }, t('scan.needs_key')));
        } else {
          showResult(res, photo);
        }
      } catch (err) {
        toast(t('scan.ai_failed') + ' (' + String(err.message || err) + ')', { error: true });
        resultBox.replaceChildren();
      }
      busy = false;
    };
    input.click();
  }

  // ---- AI shelf mode (v1.5, Pro): one photo, many items, review checklist
  async function doShelfScan() {
    if (!isPro()) { toast(t('pro.feature'), { error: true }); return; }
    const input = el('input', { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      if (!input.files[0] || busy) return;
      busy = true;
      resultBox.replaceChildren(el('div', { style: 'margin-top:14px;color:var(--text-2)' }, '🤖 ' + t('scan.ai_working')));
      try {
        const photo = await readImageFile(input.files[0], 1600);
        const res = await scanShelf({ base64: photo.base64, defs });
        if (res.needsKey) {
          resultBox.replaceChildren(el('div', { class: 'missing-note', style: 'margin-top:14px' }, t('scan.needs_key')));
        } else if (!res.hits.length) {
          resultBox.replaceChildren(el('div', { class: 'missing-note', style: 'margin-top:14px' }, t('scan.shelf_none')));
        } else {
          showShelfReview(res.hits);
        }
      } catch (err) {
        toast(t('scan.ai_failed') + ' (' + String(err.message || err) + ')', { error: true });
        resultBox.replaceChildren();
      }
      busy = false;
    };
    input.click();
  }

  function showShelfReview(hits) {
    const selected = new Set(hits.map((_, i) => i));
    const list = el('div', { class: 'row-list', style: 'margin-top:14px;max-height:300px;overflow-y:auto' });
    hits.forEach((h, i) => {
      const checkbox = el('input', { type: 'checkbox', onchange: (e) =>
        e.target.checked ? selected.add(i) : selected.delete(i) });
      checkbox.checked = true;
      list.append(el('label', { class: 'row', style: 'cursor:pointer' },
        checkbox,
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, h.name),
          el('div', { class: 'row-sub' },
            Object.values(h.fields || {}).slice(0, 3).join(' · ') +
            (h.confidence != null ? ` · ${Math.round(h.confidence * 100)}%` : '')))));
    });
    resultBox.replaceChildren(
      el('div', { class: 'section-title' }, t('scan.shelf_found', { n: hits.length })),
      list,
      el('div', { style: 'margin-top:12px' },
        el('button', { class: 'btn btn-gold', onclick: async (e) => {
          e.target.disabled = true;
          let created = 0;
          for (const i of [...selected].sort((a, b) => a - b)) {
            const h = hits[i];
            await Items.save({
              collection_id: collection.id,
              name: h.name,
              fields_json: JSON.stringify(h.fields || {}),
            });
            created++;
          }
          toast(t('bulk.created', { n: created }));
          close();
          onSaved?.();
        } }, t('scan.shelf_create'))));
  }

  const { close } = modal({
    title: '🔍 ' + t('scan.title'),
    body: el('div', {},
      el('div', { class: 'field' },
        el('label', {}, t('scan.barcode_label')),
        el('div', { class: 'panel-row' },
          codeInput,
          platform.name === 'android'
            ? el('button', { class: 'btn', onclick: async () => {
                try {
                  const raw = await platform.qr.scan(); // ML Kit reads EAN/ISBN too
                  if (raw) { code = raw; codeInput.value = raw; doLookup(); }
                } catch (err) { toast(String(err.message || err), { error: true }); }
              } }, '📷')
            : null,
          el('button', { class: 'btn', onclick: doLookup }, t('scan.lookup')))),
      el('div', { class: 'section-title' }, t('scan.ai_title'),
        isPro() ? null : el('span', { class: 'pro-badge' }, 'PRO')),
      el('div', { style: 'font-size:13px;color:var(--text-2);margin-bottom:12px' }, t('scan.ai_sub')),
      el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' },
        el('button', { class: 'btn btn-gold', onclick: doPhotoScan }, '📷 ' + t('scan.ai_button')),
        el('button', { class: 'btn', onclick: doShelfScan }, '🗄️ ' + t('scan.shelf_button'))),
      resultBox),
  });

  setTimeout(() => codeInput.focus(), 50);
}
