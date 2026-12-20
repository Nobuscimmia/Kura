// Series folder: all volumes of one series inside a collection, grouped by
// edition (Standard, Variant, Limited, Deluxe, Anime Edition, ...), with
// per-edition progress and missing-volumes checklist.
import { el, itemCard, emptyState, fmtEUR, confirmModal, toast } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Collections, Items } from '../../core/db/dao.js';
import { groupBySeries } from '../../core/domain/series.js';
import { app } from '../app.js';
import { itemFormModal } from './itemForm.js';
import { bulkAddModal } from './bulkAdd.js';

export async function renderSeries(view, collectionId, seriesName) {
  const collection = await Collections.get(collectionId);
  if (!collection || collection.deleted_at) { app.go('home'); return; }
  const category = app.categoryById(collection.category_id);

  const paint = async () => {
    view.replaceChildren();
    const items = await Items.byCollection(collectionId);
    const group = groupBySeries(items).seriesList.find((s) => s.name === seriesName);

    view.append(el('div', {
      class: 'back-link', html: '&#8592;',
      onclick: () => app.go('collection/' + collectionId),
    }, ' ' + collection.name));

    if (!group) {
      view.append(emptyState(category?.icon || '📚', t('collection.empty_title'), ''));
      return;
    }

    view.append(
      el('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' },
        el('div', { class: 'page-title' }, '📚 ' + group.name),
        el('span', { class: 'badge' }, t('collection.items', { n: group.count })),
        group.value ? el('span', { class: 'badge' }, fmtEUR(group.value)) : null,
        el('span', { style: 'flex:1' }),
        el('button', {
          class: 'btn btn-ghost btn-sm',
          onclick: () => bulkAddModal({ collection, category, presetSeries: group.name, onSaved: paint }),
        }, '📚 ' + t('series.add_edition')),
        el('button', {
          class: 'btn btn-gold btn-sm',
          onclick: () => itemFormModal({ collection, category, preset: { series: group.name }, onSaved: paint }),
        }, '+ ' + t('collection.add_item')),
        el('button', { class: 'icon-btn', html: '🗑', title: t('series.delete'), onclick: () =>
          confirmModal(t('series.delete'), t('series.delete_confirm', { n: group.count }), async () => {
            for (const ed of group.editions) for (const it of ed.items) await Items.remove(it.id);
            toast(t('common.deleted'));
            app.go('collection/' + collectionId);
          }) })),
      el('div', { class: 'page-sub' },
        t('series.editions_count', { n: group.editions.length })));

    for (const ed of group.editions) {
      const head = el('div', { class: 'section-title' },
        el('span', {}, ed.name || t('series.standard')),
        el('span', { class: 'badge' + (ed.complete ? ' green' : '') },
          ed.total ? `${ed.owned}/${ed.total}` : String(ed.owned)));
      view.append(head);

      if (ed.total) {
        view.append(el('div', { class: 'progress', style: 'margin-bottom:12px;max-width:420px' },
          el('div', { class: 'bar', style: `width:${Math.min(100, (ed.owned / ed.total) * 100)}%` })));
      }
      if (ed.missingText) {
        view.append(el('div', { class: 'missing-note' },
          t('series.missing', { list: ed.missingText })));
      } else if (ed.complete) {
        view.append(el('div', { class: 'missing-note complete' }, '✓ ' + t('series.complete')));
      }

      const grid = el('div', { class: 'grid', style: 'margin-top:12px' });
      ed.items.forEach((it, i) => grid.append(itemCard(it, {
        icon: category?.icon || '📚', index: i,
        onClick: () => app.go('item/' + it.id),
      })));
      view.append(grid);
    }
  };

  await paint();

  const fab = document.getElementById('fab');
  fab.classList.remove('hidden');
  fab.onclick = () => itemFormModal({ collection, category, preset: { series: seriesName }, onSaved: paint });
}
