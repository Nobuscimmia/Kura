// "Search online" modal: type a name (manga, film, card, anything), pick a
// result, and the item form opens pre-filled with the photo and the specs.
// Thumbnails are fetched as base64 (the desktop CSP blocks remote <img>).
import { el, modal } from '../components.js';
import { t, locale } from '../../core/i18n/i18n.js';
import { searchOnline, downloadImage, formatPrice, valueInCurrency } from '../../core/lookup/search.js';
import { Meta, SearchCache } from '../../core/db/dao.js';
import { itemFormModal } from './itemForm.js';

// search with an offline fallback: live results are cached; if the network
// fails (or returns nothing), a previous cached result for the same query wins.
async function searchCached(params) {
  const key = (params.categoryId || '') + '::' + params.query.trim().toLowerCase();
  let live = [];
  try { live = await searchOnline(params); } catch { live = []; }
  if (live.length) { SearchCache.put(key, live).catch(() => {}); return live; }
  const cached = await SearchCache.get(key).catch(() => null);
  return cached?.hits || [];
}

export async function searchAddModal({ collection, category, onSaved }) {
  const currency = await Meta.get('currency', 'EUR');
  let query = '';
  let seq = 0;
  const results = el('div', { class: 'search-results' });
  const status = el('div', { class: 'panel-sub', style: 'margin:10px 0 0' }, t('search.hint'));

  const run = async () => {
    const mySeq = ++seq;
    if (!query.trim()) return;
    results.replaceChildren();
    status.textContent = t('search.searching');
    const hits = await searchCached({ query, categoryId: collection.category_id, locale: locale() });
    if (mySeq !== seq) return; // a newer search took over
    status.textContent = hits.length ? t('search.hint') : t('search.none');

    for (const h of hits) {
      const img = el('div', { class: 'sh-thumb' }, category?.icon || '📦');
      if (h.imageUrl) {
        downloadImage(h.imageUrl).then((b64) => {
          if (b64) {
            h._b64 = b64; // reuse when picked: no second download
            img.replaceChildren(el('img', { src: `data:image/jpeg;base64,${b64}` }));
          }
        });
      }
      const priceText = formatPrice(h.price);
      results.append(el('div', {
        class: 'search-hit',
        onclick: async () => {
          m.close();
          const b64 = h._b64 || (h.imageUrl ? await downloadImage(h.imageUrl) : null);
          itemFormModal({
            collection, category,
            presetName: h.name,
            preset: h.fields,
            presetPhoto: b64 ? { base64: b64, ext: 'jpg' } : null,
            presetValue: valueInCurrency(h.price, currency),
            onSaved,
          });
        },
      },
        img,
        el('div', { class: 'sh-body' },
          el('div', { class: 'sh-name' }, h.name),
          el('div', { class: 'sh-sub' }, h.sub || ''),
          priceText ? el('div', { class: 'sh-price' }, '💰 ' + priceText) : null)));
    }
  };

  const input = el('input', {
    class: 'input', placeholder: t('search.ph'), style: 'flex:1',
    oninput: (e) => (query = e.target.value),
    onkeydown: (e) => { if (e.key === 'Enter') run(); },
  });

  const m = modal({
    title: '🔎 ' + t('search.title'),
    body: el('div', {},
      el('div', { class: 'panel-row' },
        input,
        el('button', { class: 'btn btn-gold', onclick: run }, t('scan.lookup'))),
      status,
      results),
    actions: [],
  });
  input.focus();
}
