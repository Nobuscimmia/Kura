// Import items from a spreadsheet (xlsx on desktop, csv everywhere). Columns are
// auto-detected from the header row; a preview lets you correct each mapping
// before importing. Works for any category - cards, manga, books, anything.
import { el, modal, toast } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Items, Meta } from '../../core/db/dao.js';
import { isPro, FREE_LIMITS } from '../../core/licensing/gate.js';
import { platform } from '../../platform/index.js';
import { detectMapping, rowsToItems } from '../../core/importing/columns.js';
import { parseCsv, splitHeader } from '../../core/reports/sheet.js';

// base targets offered in the column dropdowns (value -> i18n label key)
const BASE = [
  ['name', 'item.name'], ['quantity', 'item.quantity'], ['condition', 'item.condition'],
  ['purchase_price', 'item.purchase_price'], ['purchase_date', 'item.purchase_date'],
  ['current_value', 'item.current_value'], ['notes', 'item.notes'],
];

export async function importModal({ collection, category, onSaved }) {
  const defs = JSON.parse(category?.fields_json || '[]');
  const picked = await platform.files.importTable().catch((e) => { toast(String(e.message || e), { error: true }); return null; });
  if (!picked) return;

  const aoa = picked.format === 'csv' ? parseCsv(picked.text) : (picked.aoa || []);
  const { headers, rows } = splitHeader(aoa);
  if (!headers.length || !rows.length) { toast(t('import.empty'), { error: true }); return; }

  const mapping = detectMapping(headers, defs);
  const currency = await Meta.get('currency', 'EUR');

  const options = [
    ['', '— ' + t('import.ignore') + ' —'],
    ...BASE.map(([v, k]) => [v, t(k)]),
    ...defs.map((d) => [d.key, d.label || t(d.label_key)]),
  ];

  // per-column selectors, pre-set from auto-detection
  const selects = headers.map((h, i) => {
    const sel = el('select', { class: 'input', style: 'font-size:12px;padding:6px' },
      ...options.map(([v, label]) => {
        const o = el('option', { value: v }, label);
        if (v === (mapping[i] || '')) o.selected = true;
        return o;
      }));
    sel.onchange = () => { mapping[i] = sel.value || null; };
    return sel;
  });

  // preview: header + selector + up to 4 sample values per column
  const sample = rows.slice(0, 4);
  const grid = el('div', { class: 'import-grid', style: `grid-template-columns:repeat(${headers.length},minmax(120px,1fr))` });
  headers.forEach((h, i) => grid.append(el('div', { class: 'import-col' },
    el('div', { class: 'import-h' }, h || `#${i + 1}`),
    selects[i],
    ...sample.map((r) => el('div', { class: 'import-cell' }, String(r[i] ?? ''))))));

  modal({
    title: '📥 ' + t('import.title'),
    body: el('div', {},
      el('div', { class: 'panel-sub', style: 'margin-bottom:12px' }, t('import.sub', { n: rows.length })),
      el('div', { style: 'overflow-x:auto' }, grid)),
    actions: [
      { label: t('common.cancel') },
      { label: t('import.do', { n: rows.length }), kind: 'gold', onClick: async () => {
        if (!mapping.some((m) => m === 'name')) { toast(t('import.need_name'), { error: true }); return true; }
        const records = rowsToItems(rows, mapping, { collectionId: collection.id, currency });
        if (!records.length) { toast(t('import.empty'), { error: true }); return true; }
        if (!isPro()) {
          const have = await Items.count();
          if (have + records.length > FREE_LIMITS.items) { toast(t('pro.limit_items', { n: FREE_LIMITS.items }), { error: true }); return true; }
        }
        for (const r of records) await Items.save(r);
        toast(t('import.done', { n: records.length }));
        onSaved?.();
      } },
    ],
  });
}
