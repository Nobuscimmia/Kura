// Dashboard: hero stats, collections grid, recent items.
import { el, modal, toast, itemCard, emptyState, fmtEUR } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Collections, Items, Wishlist } from '../../core/db/dao.js';
import { checkLimit } from '../../core/licensing/gate.js';
import { app } from '../app.js';

export async function renderHome(view) {
  const [collections, totals, wishCount] = await Promise.all([
    Collections.all(), Items.totals(), Wishlist.count(),
  ]);

  view.append(
    el('div', { class: 'page-title' }, el('span', { class: 'gold-text' }, '蔵'), ' ', t('app.name')),
    el('div', { class: 'page-sub' }, t('home.greeting')));

  // hero stats
  view.append(el('div', { class: 'stat-row' },
    statTile('📦', totals.n, t('home.total_items')),
    statTile('💰', fmtEUR(totals.value), t('home.total_value'), true),
    statTile('🧾', fmtEUR(totals.spent), t('home.total_spent')),
    statTile('💛', wishCount, t('home.wishlist_count'))));

  if (!collections.length) {
    view.append(emptyState('蔵', t('home.empty_title'), t('home.empty_sub'),
      el('button', { class: 'btn btn-gold', onclick: () => newCollectionModal() }, '+ ' + t('home.new_collection'))));
    return;
  }

  // collections
  view.append(el('div', { class: 'section-title' }, t('home.collections'),
    el('button', { class: 'btn btn-ghost btn-sm', style: 'margin-left:auto', onclick: () => newCollectionModal() },
      '+ ' + t('home.new_collection'))));

  const grid = el('div', { class: 'grid' });
  collections.forEach((c, i) => {
    const cat = app.categoryById(c.category_id);
    grid.append(el('div', {
      class: 'card', style: `animation-delay:${Math.min(i * 40, 320)}ms`,
      onclick: () => app.go('collection/' + c.id),
    },
      el('div', { class: 'card-cover' }, el('span', { class: 'cover-emoji' }, cat?.icon || '📦')),
      el('div', { class: 'card-body' },
        el('div', { class: 'card-title' }, c.name),
        el('div', { class: 'card-sub' }, cat ? t(cat.name) : ''),
        el('div', { class: 'card-meta' },
          el('span', { class: 'badge' }, t('collection.items', { n: c.item_count })),
          c.total_value ? el('span', { class: 'card-value' }, fmtEUR(c.total_value)) : el('span')))));
  });
  view.append(grid);

  // recent
  const recent = await Items.recent(8);
  if (recent.length) {
    view.append(el('div', { class: 'section-title' }, t('home.recent')));
    const rgrid = el('div', { class: 'grid' });
    recent.forEach((it, i) => rgrid.append(itemCard(it, {
      icon: '📦', index: i, onClick: () => app.go('item/' + it.id),
    })));
    view.append(rgrid);
  }

  // mobile FAB -> new collection
  const fab = document.getElementById('fab');
  fab.classList.remove('hidden');
  fab.onclick = () => newCollectionModal();
}

function statTile(icon, value, label, accent = false) {
  return el('div', { class: 'stat-tile' + (accent ? ' accent' : '') },
    el('div', { class: 'stat-icon' }, icon),
    el('div', { class: 'stat-value' }, String(value)),
    el('div', { class: 'stat-label' }, label));
}

export async function newCollectionModal(onDone) {
  const block = checkLimit('collections', await Collections.count());
  if (block) { toast(t(block.key, block.vars), { error: true }); return; }

  let name = '';
  let categoryId = app.categories[0]?.id;

  const nameInput = el('input', {
    class: 'input', type: 'text', placeholder: t('collection.name_ph'),
    oninput: (e) => (name = e.target.value),
  });
  const catSelect = el('select', { class: 'input', onchange: (e) => (categoryId = e.target.value) },
    ...app.categories.map((c) => el('option', { value: c.id }, `${c.icon || ''} ${t(c.name)}`)));

  modal({
    title: t('collection.new'),
    body: el('div', {},
      el('div', { class: 'field' }, el('label', {}, t('collection.name')), nameInput),
      el('div', { class: 'field' }, el('label', {}, t('collection.category')), catSelect),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
        const { categoryEditorModal } = await import('./categoryEditor.js');
        categoryEditorModal({ onSaved: (cat) => {
          catSelect.append(el('option', { value: cat.id }, `${cat.icon || ''} ${cat.name}`));
          catSelect.value = cat.id;
          categoryId = cat.id;
        } });
      } }, '🛠️ ' + t('catedit.title'))),
    actions: [
      { label: t('common.cancel') },
      {
        label: t('common.save'), kind: 'gold',
        onClick: async () => {
          if (!name.trim()) { toast(t('common.required'), { error: true }); return true; }
          const saved = await import('../../core/db/dao.js').then(({ Collections }) =>
            Collections.save({ name: name.trim(), category_id: categoryId }));
          toast(t('common.saved'));
          if (onDone) onDone(saved);
          else app.go('collection/' + saved.id);
        },
      },
    ],
  });
  setTimeout(() => nameInput.focus(), 50);
}
