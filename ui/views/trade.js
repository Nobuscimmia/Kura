// Trade binder (v1.4): everything flagged "for trade" across collections,
// duplicate suggestions (qty > 1), shareable text export.
import { el, toast, itemCard, emptyState } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Trade, Items } from '../../core/db/dao.js';
import { tradeListText } from '../../core/domain/tcg.js';
import { platform } from '../../platform/index.js';
import { app } from '../app.js';

export async function renderTrade(view) {
  const paint = async () => {
    view.replaceChildren();
    const [items, dupes] = await Promise.all([Trade.all(), Trade.duplicates()]);

    view.append(
      el('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' },
        el('div', { class: 'page-title' }, '🔄 ' + t('trade.title')),
        items.length ? el('span', { class: 'badge' }, String(items.length)) : null,
        el('span', { style: 'flex:1' }),
        items.length ? el('button', { class: 'btn btn-gold btn-sm', onclick: exportList }, '📤 ' + t('trade.export')) : null),
      el('div', { class: 'page-sub' }, t('trade.sub')));

    // duplicate suggestions: qty > 1, not yet flagged
    if (dupes.length) {
      view.append(el('div', { class: 'section-title' }, t('trade.dupes')));
      const list = el('div', { class: 'row-list' });
      for (const d of dupes) {
        list.append(el('div', { class: 'row' },
          el('div', { class: 'row-icon' }, `x${d.quantity}`),
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title' }, d.name),
            el('div', { class: 'row-sub' }, d.collection_name)),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            await Items.save({ ...d, for_trade: 1 });
            toast(t('common.saved'));
            paint();
          } }, t('trade.mark'))));
      }
      view.append(list);
    }

    if (!items.length) {
      if (!dupes.length) view.append(emptyState('換', t('trade.empty'), t('trade.empty_sub')));
      return;
    }

    // binder, grouped by collection
    const byCollection = new Map();
    for (const i of items) {
      if (!byCollection.has(i.collection_name)) byCollection.set(i.collection_name, []);
      byCollection.get(i.collection_name).push(i);
    }
    for (const [name, list] of byCollection) {
      view.append(el('div', { class: 'section-title' }, name,
        el('span', { class: 'badge' }, String(list.length))));
      const grid = el('div', { class: 'grid' });
      list.forEach((i, idx) => grid.append(itemCard(i, {
        icon: '🎴', index: idx, onClick: () => app.go('item/' + i.id),
      })));
      view.append(grid);
    }
  };

  async function exportList() {
    const items = await Trade.all();
    const path = await platform.files.saveText('kura-scambi.txt', tradeListText(items),
      [{ name: 'Trade list', extensions: ['txt'] }]);
    if (path) toast(t('tcg.exported', { path }));
  }

  await paint();
}
