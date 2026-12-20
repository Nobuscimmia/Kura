// "Add series" bulk modal: type the series data once, pick the owned
// volumes/issues from a number grid (or type ranges), get one item each.
import { el, modal, toast, buildFields } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Items, Meta, Photos } from '../../core/db/dao.js';
import { isPro, FREE_LIMITS } from '../../core/licensing/gate.js';
import { parseRanges, formatRanges, progressionField, buildSeriesItems } from '../../core/domain/ranges.js';
import { COVER_CATEGORIES, attachCover } from '../../core/lookup/cover.js';

const CONDITIONS = ['mint', 'near_mint', 'excellent', 'good', 'played', 'poor'];
const MAX_TOTAL = 500;

export async function bulkAddModal({ collection, category, presetSeries = '', onSaved }) {
  const defs = JSON.parse(category?.fields_json || '[]');
  const prog = progressionField(defs);
  if (!prog) return;

  const currency = await Meta.get('currency', 'EUR');
  let series = presetSeries;
  let total = 0;
  let condition = '';
  let perPrice = null;
  const selected = new Set();

  // shared fields: everything except the progression field, 'series' (own
  // required input) and 'total_volumes' (auto-filled from the total below)
  const hasSeriesField = defs.some((d) => d.key === 'series');
  const hasTotalField = defs.some((d) => d.key === 'total_volumes');
  const shared = buildFields(
    defs.filter((d) => ![prog.key, 'series', 'total_volumes'].includes(d.key)), {});

  const counter = el('span', { class: 'badge' }, '0');
  const rangeInput = el('input', {
    class: 'input', placeholder: t('bulk.range_ph'),
    oninput: (e) => {
      selected.clear();
      for (const n of parseRanges(e.target.value, total)) selected.add(n);
      paintChips(false);
    },
  });
  const chipGrid = el('div', { class: 'vol-grid' });

  function syncRangeText() { rangeInput.value = formatRanges(selected); }

  function paintChips(updateText = true) {
    chipGrid.replaceChildren();
    for (let n = 1; n <= Math.min(total, MAX_TOTAL); n++) {
      chipGrid.append(el('button', {
        class: 'vol-chip' + (selected.has(n) ? ' on' : ''),
        onclick: () => {
          selected.has(n) ? selected.delete(n) : selected.add(n);
          paintChips();
        },
      }, String(n)));
    }
    counter.textContent = String(selected.size);
    if (updateText) syncRangeText();
  }

  const totalInput = el('input', {
    class: 'input', type: 'number', min: '1', max: String(MAX_TOTAL),
    placeholder: t('bulk.total_ph'),
    oninput: (e) => {
      total = Math.max(0, Math.min(MAX_TOTAL, Number(e.target.value) || 0));
      for (const n of [...selected]) if (n > total) selected.delete(n);
      paintChips();
    },
  });

  const body = el('div', {},
    el('div', { class: 'form-grid' },
      el('div', { class: 'field' }, el('label', {}, t('bulk.series_name')),
        el('input', { class: 'input', placeholder: t('bulk.series_ph'), value: series,
          oninput: (e) => (series = e.target.value) })),
      el('div', { class: 'field' }, el('label', {}, t('bulk.total')), totalInput)),
    el('div', { class: 'field' },
      el('label', {}, t('bulk.owned_label'), ' ', counter),
      rangeInput,
      el('div', { style: 'display:flex;gap:8px;margin:10px 0' },
        el('button', { class: 'btn btn-sm btn-ghost', onclick: () => { for (let n = 1; n <= total; n++) selected.add(n); paintChips(); } }, t('bulk.select_all')),
        el('button', { class: 'btn btn-sm', onclick: () => { selected.clear(); paintChips(); } }, t('bulk.clear'))),
      chipGrid),
    el('div', { class: 'section-title' }, t('bulk.shared')),
    el('div', { class: 'form-grid' },
      el('div', { class: 'field' }, el('label', {}, t('item.condition')),
        el('select', { class: 'input', onchange: (e) => (condition = e.target.value) },
          el('option', { value: '' }, '—'),
          ...CONDITIONS.map((c) => el('option', { value: c }, t('condition.' + c))))),
      el('div', { class: 'field' }, el('label', {}, `${t('bulk.per_item_price')} (${currency})`),
        el('input', { class: 'input', type: 'number', step: 'any',
          oninput: (e) => (perPrice = e.target.value === '' ? null : Number(e.target.value)) })),
      shared.nodes));

  modal({
    title: '📚 ' + t('bulk.title'),
    body,
    actions: [
      { label: t('common.cancel') },
      {
        label: t('bulk.create'), kind: 'gold',
        onClick: async () => {
          if (!series.trim() || !selected.size) { toast(t('common.required'), { error: true }); return true; }
          if (!isPro()) {
            const count = await Items.count();
            if (count + selected.size > FREE_LIMITS.items) {
              toast(t('pro.limit_items', { n: FREE_LIMITS.items }), { error: true });
              return true;
            }
          }
          const records = buildSeriesItems({
            collectionId: collection.id,
            series, numbers: selected, progKey: prog.key,
            sharedFields: shared.state, hasSeriesField,
            totalVolumes: hasTotalField ? total : 0,
            condition, perPrice, currency,
          });
          const savedItems = [];
          for (const r of records) savedItems.push(await Items.save(r));
          toast(t('bulk.created', { n: records.length }));
          onSaved?.();

          // volume covers in the background, one at a time (gentle rate)
          if (COVER_CATEGORIES.has(collection.category_id)
            && (await Meta.get('auto_covers', '1')) !== '0') {
            (async () => {
              let done = 0;
              for (const it of savedItems) {
                const got = await attachCover(it, JSON.parse(it.fields_json || '{}'), Photos)
                  .catch(() => false);
                if (got) done++;
                await new Promise((r) => setTimeout(r, 400));
              }
              if (done) { toast(t('covers.done', { n: done })); onSaved?.(); }
            })();
          }
        },
      },
    ],
  });
}
