// Wishlist: priority list, add wish, convert to item ("Got it!").
import { el, modal, toast, emptyState, fmtEUR } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Wishlist, Collections, Items } from '../../core/db/dao.js';
import { app } from '../app.js';

const PRIORITY = { 1: 'wishlist.priority_high', 2: 'wishlist.priority_medium', 3: 'wishlist.priority_low' };

export async function renderWishlist(view) {
  const wishes = await Wishlist.all();

  view.append(
    el('div', { style: 'display:flex;align-items:center;gap:14px' },
      el('div', { class: 'page-title' }, '💛 ' + t('wishlist.title')),
      el('span', { style: 'flex:1' }),
      el('button', { class: 'btn btn-gold btn-sm', onclick: () => wishModal(null, view) }, '+ ' + t('wishlist.new'))),
    el('div', { class: 'page-sub' }, ''));

  if (!wishes.length) {
    view.append(emptyState('願', t('wishlist.empty_title'), t('wishlist.empty_sub'),
      el('button', { class: 'btn btn-gold', onclick: () => wishModal(null, view) }, '+ ' + t('wishlist.new'))));
    return;
  }

  const list = el('div', { class: 'row-list' });
  for (const w of wishes) {
    const cat = w.category_id ? app.categoryById(w.category_id) : null;
    list.append(el('div', { class: 'row' },
      el('div', { class: 'row-icon' }, cat?.icon || '💛'),
      el('div', { class: 'row-main', style: 'cursor:pointer', onclick: () => wishModal(w, view) },
        el('div', { class: 'row-title' }, w.name),
        el('div', { class: 'row-sub' },
          `${cat ? t(cat.name) + ' · ' : ''}${t(PRIORITY[w.priority] || PRIORITY[2])}`)),
      w.target_price ? el('div', { class: 'row-end' }, fmtEUR(w.target_price, w.currency)) : null,
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => acquireModal(w, view) }, t('wishlist.acquire'))));
  }
  view.append(list);

  const fab = document.getElementById('fab');
  fab.classList.remove('hidden');
  fab.onclick = () => wishModal(null, view);
}

function wishModal(wish, view) {
  const state = {
    name: wish?.name || '',
    category_id: wish?.category_id || app.categories[0]?.id,
    target_price: wish?.target_price ?? '',
    priority: wish?.priority ?? 2,
    notes: wish?.notes || '',
  };

  const body = el('div', {},
    el('div', { class: 'field' }, el('label', {}, t('item.name')),
      el('input', { class: 'input', value: state.name, placeholder: t('item.name_ph'), oninput: (e) => (state.name = e.target.value) })),
    el('div', { class: 'form-grid' },
      el('div', { class: 'field' }, el('label', {}, t('collection.category')),
        el('select', { class: 'input', onchange: (e) => (state.category_id = e.target.value) },
          ...app.categories.map((c) => {
            const o = el('option', { value: c.id }, `${c.icon || ''} ${t(c.name)}`);
            if (c.id === state.category_id) o.selected = true;
            return o;
          }))),
      el('div', { class: 'field' }, el('label', {}, t('wishlist.priority')),
        el('select', { class: 'input', onchange: (e) => (state.priority = Number(e.target.value)) },
          ...[1, 2, 3].map((p) => {
            const o = el('option', { value: p }, t(PRIORITY[p]));
            if (p === state.priority) o.selected = true;
            return o;
          }))),
      el('div', { class: 'field span-2' }, el('label', {}, t('wishlist.target_price')),
        el('input', { class: 'input', type: 'number', step: 'any', value: state.target_price,
          oninput: (e) => (state.target_price = e.target.value === '' ? null : Number(e.target.value)) }))),
    el('div', { class: 'field' }, el('label', {}, t('item.notes')),
      el('textarea', { class: 'input', oninput: (e) => (state.notes = e.target.value) }, state.notes)));

  modal({
    title: wish ? t('item.edit') : t('wishlist.new'),
    body,
    actions: [
      ...(wish ? [{ label: t('common.delete'), kind: 'danger', onClick: async () => {
        await Wishlist.remove(wish.id);
        toast(t('common.deleted'));
        rerender(view);
      } }] : []),
      { label: t('common.cancel') },
      { label: t('common.save'), kind: 'gold', onClick: async () => {
        if (!state.name.trim()) { toast(t('common.required'), { error: true }); return true; }
        await Wishlist.save({ ...(wish || {}), ...state, name: state.name.trim() });
        toast(t('common.saved'));
        rerender(view);
      } },
    ],
  });
}

async function acquireModal(wish, view) {
  const collections = await Collections.all();
  let target = collections.find((c) => c.category_id === wish.category_id)?.id || collections[0]?.id;
  if (!target) { toast(t('home.empty_title'), { error: true }); return; }

  modal({
    title: t('wishlist.acquire'),
    body: el('div', { class: 'field' },
      el('label', {}, t('wishlist.acquire_pick')),
      el('select', { class: 'input', onchange: (e) => (target = e.target.value) },
        ...collections.map((c) => {
          const o = el('option', { value: c.id }, c.name);
          if (c.id === target) o.selected = true;
          return o;
        }))),
    actions: [
      { label: t('common.cancel') },
      { label: t('common.confirm'), kind: 'gold', onClick: async () => {
        await Items.save({
          collection_id: target,
          name: wish.name,
          fields_json: wish.fields_json || '{}',
          purchase_price: wish.target_price,
          currency: wish.currency,
          notes: wish.notes,
        });
        await Wishlist.remove(wish.id);
        toast(t('common.saved'));
        rerender(view);
      } },
    ],
  });
}

async function rerender(view) {
  view.replaceChildren();
  await renderWishlist(view);
}
