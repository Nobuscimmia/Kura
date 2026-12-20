// Single collection: toolbar (search/sort), windowed item grid, add item.
import { el, svg, itemCard, windowedGrid, emptyState, confirmModal, toast } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Collections, Items } from '../../core/db/dao.js';
import { app } from '../app.js';
import { itemFormModal } from './itemForm.js';
import { bulkAddModal } from './bulkAdd.js';
import { scannerModal } from './scanner.js';
import { progressionField } from '../../core/domain/ranges.js';
import { groupBySeries } from '../../core/domain/series.js';
import { fmtEUR } from '../components.js';
import { platform } from '../../platform/index.js';

export async function renderCollection(view, id) {
  const collection = await Collections.get(id);
  if (!collection || collection.deleted_at) { app.go('home'); return; }
  const category = app.categoryById(collection.category_id);
  const defs = JSON.parse(category?.fields_json || '[]');
  const hasSeries = defs.some((d) => d.key === 'series');
  let items = await Items.byCollection(id);

  let query = '';
  let sort = 'recent';
  let grouped = hasSeries; // series folders by default when supported

  view.append(el('div', {
    class: 'back-link', onclick: () => app.go('home'),
    html: '&#8592;',
  }, ' ' + t('nav.home')));

  view.append(
    el('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' },
      el('div', { class: 'page-title' }, `${category?.icon || ''} ${collection.name}`),
      el('span', { class: 'badge' }, t('collection.items', { n: items.length })),
      el('span', { style: 'flex:1' }),
      category?.tcg
        ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => app.go('tcg-sets/' + id) }, '🎴 ' + t('tcg.sets'))
        : null,
      category?.tcg
        ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => app.go('tcg-decks/' + id) }, '🃏 ' + t('tcg.decks'))
        : null,
      category?.tcg
        ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => app.go('match/' + id) }, '⚔️ ' + t('match.title'))
        : null,
      el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
        const { searchAddModal } = await import('./searchAdd.js');
        searchAddModal({ collection, category, onSaved: async () => { items = await Items.byCollection(id); paint(); } });
      } }, '🔎 ' + t('search.title')),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => openScanner() }, '🔍 ' + t('scan.title')),
      progressionField(defs)
        ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => addSeries() }, '📚 ' + t('bulk.title'))
        : null,
      el('button', { class: 'btn btn-gold btn-sm', onclick: () => addItem() }, '+ ' + t('collection.add_item')),
      el('button', {
        class: 'icon-btn', html: '📥', title: t('import.title'),
        onclick: async () => {
          const { importModal } = await import('./importAdd.js');
          importModal({ collection, category, onSaved: async () => { items = await Items.byCollection(id); paint(); } });
        },
      }),
      el('button', {
        class: 'icon-btn', html: '📤', title: t('export.title'),
        onclick: (e) => exportMenu(e.target),
      }),
      el('button', {
        class: 'icon-btn', html: '🖼️', title: t('covers.fetch'),
        onclick: () => fetchCovers(),
      }),
      el('button', {
        class: 'icon-btn', html: '🗑', title: t('collection.delete'),
        onclick: () => confirmModal(t('collection.delete'), t('collection.delete_confirm'), async () => {
          for (const it of items) await Items.remove(it.id);
          await Collections.remove(id);
          toast(t('common.deleted'));
          app.go('home');
        }),
      })),
    el('div', { class: 'page-sub' }, category ? t(category.name) : ''));

  const searchInput = el('input', {
    class: 'input', type: 'search', placeholder: t('collection.search_ph'),
    oninput: (e) => { query = e.target.value.toLowerCase(); paint(); },
  });
  const sortSelect = el('select', { class: 'input', onchange: (e) => { sort = e.target.value; paint(); } },
    el('option', { value: 'recent' }, t('collection.sort_recent')),
    el('option', { value: 'name' }, t('collection.sort_name')),
    el('option', { value: 'value' }, t('collection.sort_value')));
  const groupBtn = hasSeries
    ? el('button', {
        class: 'btn btn-sm' + (grouped ? ' btn-ghost' : ''),
        onclick: () => { grouped = !grouped; groupBtn.className = 'btn btn-sm' + (grouped ? ' btn-ghost' : ''); groupBtn.textContent = grouped ? '📚 ' + t('collection.group_series') : '▦ ' + t('collection.group_all'); paint(); },
      }, '📚 ' + t('collection.group_series'))
    : null;
  view.append(el('div', { class: 'toolbar' }, searchInput, sortSelect, groupBtn));

  const gridWrap = el('div');
  view.append(gridWrap);

  function visible() {
    let list = items;
    if (query) {
      list = list.filter((i) =>
        i.name.toLowerCase().includes(query) ||
        (i.notes || '').toLowerCase().includes(query) ||
        (i.fields_json || '').toLowerCase().includes(query));
    }
    if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'value') list = [...list].sort((a, b) =>
      (b.current_value ?? b.purchase_price ?? 0) - (a.current_value ?? a.purchase_price ?? 0));
    return list;
  }

  function paint() {
    // searching or toggled off -> flat grid; otherwise series folders
    if (grouped && !query) { paintGrouped(); return; }
    const list = visible();
    gridWrap.replaceChildren(
      list.length
        ? windowedGrid(list, (it, i) => itemCard(it, {
            icon: category?.icon || '📦', index: i,
            onClick: () => app.go('item/' + it.id),
          }))
        : emptyState(category?.icon || '📦', t('collection.empty_title'), t('collection.empty_sub')));
  }

  function paintGrouped() {
    const { seriesList, standalone } = groupBySeries(items);
    if (!seriesList.length && !standalone.length) {
      gridWrap.replaceChildren(emptyState(category?.icon || '📦', t('collection.empty_title'), t('collection.empty_sub')));
      return;
    }
    const parts = [];
    if (seriesList.length) {
      const grid = el('div', { class: 'grid' });
      seriesList.forEach((s, i) => grid.append(seriesFolderCard(s, i)));
      parts.push(grid);
    }
    if (standalone.length) {
      if (seriesList.length) parts.push(el('div', { class: 'section-title' }, t('series.no_series')));
      const grid = el('div', { class: 'grid' });
      standalone.forEach((it, i) => grid.append(itemCard(it, {
        icon: category?.icon || '📦', index: i,
        onClick: () => app.go('item/' + it.id),
      })));
      parts.push(grid);
    }
    gridWrap.replaceChildren(...parts);
  }

  function seriesFolderCard(s, index) {
    const cover = s.cover
      ? el('img', { src: platform.photos.url(s.cover), loading: 'lazy' })
      : el('span', { class: 'cover-emoji' }, category?.icon || '📚');
    return el('div', {
      class: 'card folder-card', style: `animation-delay:${Math.min(index * 40, 320)}ms`,
      onclick: () => app.go(`series/${id}/${encodeURIComponent(s.name)}`),
    },
      el('div', { class: 'folder-tab' }),
      el('div', { class: 'card-cover' }, cover),
      el('div', { class: 'card-body' },
        el('div', { class: 'card-title' }, '📚 ' + s.name),
        el('div', { class: 'card-sub' },
          t('collection.items', { n: s.count }) +
          (s.editions.length > 1 ? ' · ' + t('series.editions_count', { n: s.editions.length }) : '')),
        s.total ? el('div', { class: 'progress', style: 'margin-top:10px' },
          el('div', { class: 'bar', style: `width:${Math.min(100, (s.owned / s.total) * 100)}%` })) : null,
        el('div', { class: 'card-meta' },
          s.total
            ? el('span', { class: 'badge' + (s.owned >= s.total ? ' green' : '') }, `${s.owned}/${s.total}`)
            : el('span'),
          s.value ? el('span', { class: 'card-value' }, fmtEUR(s.value)) : el('span'))));
  }
  paint();

  async function addItem() {
    await itemFormModal({
      collection, category,
      onSaved: async () => { items = await Items.byCollection(id); paint(); },
    });
  }

  async function addSeries() {
    await bulkAddModal({
      collection, category,
      onSaved: async () => { items = await Items.byCollection(id); paint(); },
    });
  }

  function openScanner() {
    scannerModal({
      collection, category,
      onSaved: async () => { items = await Items.byCollection(id); paint(); },
    });
  }

  async function fetchCovers() {
    const { fetchMissingCovers, itemsMissingCovers } = await import('../coverFetch.js');
    const missing = await itemsMissingCovers(items);
    if (!missing) { toast(t('covers.none_missing')); return; }
    const bar = el('div', { class: 'bar', style: 'width:2%' });
    const label = el('div', { class: 'panel-sub', style: 'margin:0' }, t('covers.fetching', { done: 0, total: missing }));
    const m = modal({
      title: '🖼️ ' + t('covers.fetch'),
      body: el('div', {}, label, el('div', { class: 'progress', style: 'margin-top:12px' }, bar)),
      actions: [],
    });
    const r = await fetchMissingCovers(items, collection.category_id, ({ done, total, found }) => {
      bar.style.width = Math.max(2, total ? (done / total) * 100 : 100) + '%';
      label.textContent = t('covers.fetching', { done, total, found });
    });
    m.close();
    items = await Items.byCollection(id); paint();
    toast(t('covers.fetched', { n: r.found }));
  }

  async function exportMenu() {
    const { itemsToAoA, aoaToCsv } = await import('../../core/reports/sheet.js');
    const labelOf = (d) => d.label || t(d.label_key);
    const aoa = itemsToAoA(items, defs, { labelOf });
    const base = collection.name.replace(/\W+/g, '-') || 'kura';
    const rows = [
      platform.files.canXlsx ? { fmt: 'xlsx', label: '📊 Excel (.xlsx)' } : null,
      { fmt: 'csv', label: '📄 CSV' },
      { fmt: 'pdf', label: '📕 PDF' },
    ].filter(Boolean);
    modal({
      title: '📤 ' + t('export.title'),
      body: el('div', { class: 'export-list' }, ...rows.map((r) =>
        el('button', { class: 'btn', style: 'width:100%;justify-content:flex-start;margin-bottom:8px', onclick: async (e) => {
          e.target.closest('.overlay')?.remove();
          try {
            let path;
            if (r.fmt === 'xlsx') path = await platform.files.exportXlsx(`${base}.xlsx`, aoa);
            else if (r.fmt === 'csv') path = await platform.files.saveText(`${base}.csv`, aoaToCsv(aoa), [{ name: 'CSV', extensions: ['csv'] }]);
            else {
              const { buildTablePdf } = await import('../../core/reports/pdf.js');
              const bytes = await buildTablePdf(collection.name, aoa, new Date().toLocaleDateString());
              let bin = '';
              for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
              path = await platform.files.saveBinary(`${base}.pdf`, btoa(bin), [{ name: 'PDF', extensions: ['pdf'] }]);
            }
            if (path) toast(t('export.done', { path }));
          } catch (err) { toast(String(err.message || err), { error: true }); }
        } }, r.label))),
      actions: [{ label: t('common.cancel') }],
    });
  }

  const fab = document.getElementById('fab');
  fab.classList.remove('hidden');
  fab.onclick = addItem;

  if (app.deviceInfo?.devAction === 'bulk') addSeries();   // dev screenshot aid
  if (app.deviceInfo?.devAction === 'scan') openScanner(); // dev screenshot aid
}
