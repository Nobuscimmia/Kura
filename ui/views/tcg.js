// TCG sets view (v1.4): per-set completion, missing checklist, want-list export.
import { el, modal, toast, confirmModal, emptyState } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Collections, Items, TcgSets } from '../../core/db/dao.js';
import { setCompletion, missingListText } from '../../core/domain/tcg.js';
import { platform } from '../../platform/index.js';
import { app } from '../app.js';

export async function renderTcgSets(view, collectionId) {
  const collection = await Collections.get(collectionId);
  if (!collection || collection.deleted_at) { app.go('home'); return; }
  const category = app.categoryById(collection.category_id);

  const paint = async () => {
    view.replaceChildren();
    const [sets, items] = await Promise.all([
      TcgSets.byCategory(collection.category_id),
      Items.byCollection(collectionId),
    ]);

    view.append(el('div', {
      class: 'back-link', html: '&#8592;',
      onclick: () => app.go('collection/' + collectionId),
    }, ' ' + collection.name));

    view.append(
      el('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' },
        el('div', { class: 'page-title' }, '🎴 ' + t('tcg.sets')),
        el('span', { style: 'flex:1' }),
        el('button', { class: 'btn btn-gold btn-sm', onclick: () => setModal(null) }, '+ ' + t('tcg.new_set'))),
      el('div', { class: 'page-sub' }, t('tcg.sets_sub')));

    if (!sets.length) {
      view.append(emptyState('組', t('tcg.no_sets'), t('tcg.no_sets_sub'),
        el('button', { class: 'btn btn-gold', onclick: () => setModal(null) }, '+ ' + t('tcg.new_set'))));
      return;
    }

    for (const set of sets) {
      const c = setCompletion(set, items);
      const panel = el('div', { class: 'panel' },
        el('div', { style: 'display:flex;align-items:center;gap:12px;flex-wrap:wrap' },
          el('h4', {}, set.name),
          set.code ? el('span', { class: 'badge' }, set.code) : null,
          el('span', { class: 'badge' + (c.complete ? ' green' : '') },
            c.total ? `${c.owned}/${c.total}` : String(c.owned)),
          el('span', { style: 'flex:1' }),
          el('button', { class: 'btn btn-sm', onclick: () => exportMissing(set, c) }, '📤 ' + t('tcg.export_missing')),
          el('button', { class: 'icon-btn', html: '✎', onclick: () => setModal(set) }),
          el('button', { class: 'icon-btn', html: '🗑', onclick: () =>
            confirmModal(t('common.delete'), t('tcg.delete_set_confirm'), async () => {
              await TcgSets.remove(set.id); paint();
            }) })),
        c.total ? el('div', { class: 'progress', style: 'margin:12px 0' },
          el('div', { class: 'bar', style: `width:${c.pct}%` })) : null,
        c.complete
          ? el('div', { class: 'missing-note complete' }, '✓ ' + t('series.complete'))
          : (c.missingText ? el('div', { class: 'missing-note' }, t('series.missing', { list: c.missingText })) : null));
      view.append(panel);
    }
  };

  async function exportMissing(set, completion) {
    const path = await platform.files.saveText(
      `wantlist-${(set.code || set.name).replace(/\W+/g, '-')}.txt`,
      missingListText(set, completion),
      [{ name: 'Want list', extensions: ['txt'] }]);
    if (path) toast(t('tcg.exported', { path }));
  }

  function setModal(set) {
    const state = { name: set?.name || '', code: set?.code || '', total_cards: set?.total_cards || '' };
    modal({
      title: set ? t('tcg.edit_set') : t('tcg.new_set'),
      body: el('div', { class: 'form-grid' },
        el('div', { class: 'field span-2' }, el('label', {}, t('tcg.set_name')),
          el('input', { class: 'input', value: state.name, placeholder: t('tcg.set_name_ph'), oninput: (e) => (state.name = e.target.value) })),
        el('div', { class: 'field' }, el('label', {}, t('tcg.set_code')),
          el('input', { class: 'input', value: state.code, placeholder: 'es. SV01', oninput: (e) => (state.code = e.target.value) })),
        el('div', { class: 'field' }, el('label', {}, t('tcg.set_total')),
          el('input', { class: 'input', type: 'number', min: '0', value: state.total_cards,
            oninput: (e) => (state.total_cards = Number(e.target.value) || 0) }))),
      actions: [
        { label: t('common.cancel') },
        { label: t('common.save'), kind: 'gold', onClick: async () => {
          if (!state.name.trim()) { toast(t('common.required'), { error: true }); return true; }
          await TcgSets.save({ ...(set || {}), category_id: collection.category_id,
            name: state.name.trim(), code: state.code.trim() || null, total_cards: state.total_cards || 0 });
          toast(t('common.saved'));
          paint();
        } },
      ],
    });
  }

  await paint();
}
