// Item detail: hero with photo + values, typed fields, notes, edit/delete.
import { el, confirmModal, toast, fmtEUR } from '../components.js';
import { t, fmtDate } from '../../core/i18n/i18n.js';
import { Items, Photos, Collections, Prices } from '../../core/db/dao.js';
import { lineChart } from '../chart.js';
import { buildItemSeries } from '../../core/pricing/history.js';
import { isPro } from '../../core/licensing/gate.js';
import { platform } from '../../platform/index.js';
import { app } from '../app.js';
import { itemFormModal } from './itemForm.js';

export async function renderItemDetail(view, id) {
  const item = await Items.get(id);
  if (!item || item.deleted_at) { app.go('home'); return; }
  const collection = await Collections.get(item.collection_id);
  const category = collection ? app.categoryById(collection.category_id) : null;
  const photos = await Photos.byItem(id);
  const fields = JSON.parse(item.fields_json || '{}');
  const defs = JSON.parse(category?.fields_json || '[]');

  view.append(el('div', {
    class: 'back-link', html: '&#8592;',
    onclick: () => app.go(collection ? 'collection/' + collection.id : 'home'),
  }, ' ' + (collection?.name || t('nav.home'))));

  const value = item.current_value ?? item.purchase_price;
  const gain = item.current_value != null && item.purchase_price != null
    ? item.current_value - item.purchase_price : null;

  const hero = el('div', { class: 'detail-hero' },
    el('div', { class: 'hero-photo' },
      photos[0] ? el('img', { src: platform.photos.url(photos[0].filename) }) : (category?.icon || '📦')),
    el('div', { class: 'hero-main' },
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        item.condition ? el('span', { class: 'badge' }, t('condition.' + item.condition)) : null,
        item.favorite ? el('span', { class: 'badge' }, '⭐ ' + t('item.favorite')) : null,
        item.for_trade ? el('span', { class: 'badge red' }, t('item.for_trade')) : null,
        item.quantity > 1 ? el('span', { class: 'badge' }, `x${item.quantity}`) : null),
      el('h2', {}, item.name),
      el('div', { style: 'display:flex;gap:26px;flex-wrap:wrap;margin:8px 0 14px' },
        value != null ? bigVal(t('item.current_value'), fmtEUR(value, item.currency), true) : null,
        item.purchase_price != null ? bigVal(t('item.purchase_price'), fmtEUR(item.purchase_price, item.currency)) : null,
        gain != null ? bigVal(t('item.gain'), (gain >= 0 ? '+' : '') + fmtEUR(gain, item.currency), false, gain >= 0 ? 'var(--green)' : 'var(--laque-hi)') : null),
      el('div', { style: 'font-size:12px;color:var(--text-3)' }, t('item.added_on', { date: fmtDate(item.created_at) })),
      el('div', { style: 'display:flex;gap:10px;margin-top:16px' },
        el('button', {
          class: 'btn btn-gold btn-sm',
          onclick: () => itemFormModal({ collection, category, item, onSaved: () => renderReload(view, id) }),
        }, '✎ ' + t('item.edit')),
        el('button', {
          class: 'btn btn-danger btn-sm',
          onclick: () => confirmModal(t('item.delete'), t('item.delete_confirm'), async () => {
            await Items.remove(id);
            toast(t('common.deleted'));
            app.go('collection/' + item.collection_id);
          }),
        }, t('common.delete')))));
  view.append(hero);

  // value history (chart appears from the second data point)
  const history = await Prices.byItem(id);
  const series = buildItemSeries(history);
  if (series.length >= 2) {
    view.append(el('div', { class: 'section-title' }, t('price.history')));
    const chart = lineChart(series, { currency: item.currency });
    if (chart) view.append(el('div', { class: 'panel' }, chart));
  }
  if (isPro()) {
    const { hasAnySource } = await import('../../core/pricing/refresh.js');
    if (await hasAnySource()) {
      view.append(el('div', { style: 'margin-top:10px' },
        el('button', { class: 'btn btn-ghost btn-sm', onclick: async (e) => {
          e.target.disabled = true;
          try {
            const { refreshItem, getPricingConfig } = await import('../../core/pricing/refresh.js');
            const hit = await refreshItem(item, collection.category_id, await getPricingConfig());
            if (hit) { toast(t('price.updated', { v: fmtEUR(hit.value, hit.currency) })); await renderReload(view, id); return; }
            toast(t('price.no_result'), { error: true });
          } catch (err) { toast(String(err.message || err), { error: true }); }
          e.target.disabled = false;
        } }, '📈 ' + t('price.refresh'))));
    }
  }

  // typed fields
  const shown = defs.filter((d) => fields[d.key] !== undefined && fields[d.key] !== '' && fields[d.key] !== null);
  if (shown.length) {
    view.append(el('div', { class: 'section-title' }, t('item.details')));
    view.append(el('div', { class: 'detail-fields' },
      ...shown.map((d) => el('div', { class: 'detail-field' },
        el('div', { class: 'k' }, d.label || t(d.label_key)),
        el('div', { class: 'v' }, formatFieldValue(d, fields[d.key]))))));
  }

  // photo gallery
  if (photos.length > 1) {
    view.append(el('div', { class: 'section-title' }, t('item.photos')));
    view.append(el('div', { class: 'photo-strip' },
      ...photos.map((p) => el('div', { class: 'photo-thumb', style: 'width:130px;height:130px' },
        el('img', { src: platform.photos.url(p.filename) })))));
  }

  if (item.notes) {
    view.append(el('div', { class: 'section-title' }, t('item.notes')));
    view.append(el('div', { class: 'panel', style: 'font-size:14px;color:var(--text-2);line-height:1.7;white-space:pre-wrap' }, item.notes));
  }
}

function bigVal(label, val, gold = false, color = null) {
  return el('div', {},
    el('div', { style: 'font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--text-3)' }, label),
    el('div', {
      class: gold ? 'gold-text' : '',
      style: `font-size:22px;font-weight:700;${color ? 'color:' + color : ''}`,
    }, val));
}

function formatFieldValue(def, v) {
  if (def.type === 'bool') return v ? t('common.yes') : t('common.no');
  if (def.type === 'rating') return '★'.repeat(v) + '☆'.repeat(Math.max(0, 5 - v));
  return String(v);
}

async function renderReload(view, id) {
  view.replaceChildren();
  const { renderItemDetail } = await import('./item.js');
  await renderItemDetail(view, id);
}
