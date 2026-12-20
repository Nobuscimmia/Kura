// Deck builder (v1.4): decks per TCG category, cards from the collection,
// qty/sideboard, soft copy-limit validation, standard text export.
import { el, modal, toast, confirmModal, emptyState } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Collections, Items, Decks, DeckCards } from '../../core/db/dao.js';
import { deckStats, deckExportText } from '../../core/domain/tcg.js';
import { platform } from '../../platform/index.js';
import { app } from '../app.js';

export async function renderDecks(view, collectionId) {
  const collection = await Collections.get(collectionId);
  if (!collection || collection.deleted_at) { app.go('home'); return; }

  const paint = async () => {
    view.replaceChildren();
    const decks = await Decks.byCategory(collection.category_id);

    view.append(el('div', {
      class: 'back-link', html: '&#8592;',
      onclick: () => app.go('collection/' + collectionId),
    }, ' ' + collection.name));

    view.append(
      el('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' },
        el('div', { class: 'page-title' }, '🃏 ' + t('tcg.decks')),
        el('span', { style: 'flex:1' }),
        el('button', { class: 'btn btn-gold btn-sm', onclick: () => deckModal() }, '+ ' + t('tcg.new_deck'))),
      el('div', { class: 'page-sub' }, ''));

    if (!decks.length) {
      view.append(emptyState('札', t('tcg.no_decks'), t('tcg.no_decks_sub'),
        el('button', { class: 'btn btn-gold', onclick: () => deckModal() }, '+ ' + t('tcg.new_deck'))));
      return;
    }
    const list = el('div', { class: 'row-list' });
    for (const d of decks) {
      list.append(el('div', { class: 'row', style: 'cursor:pointer', onclick: () => app.go(`deck/${collectionId}/${d.id}`) },
        el('div', { class: 'row-icon' }, '🃏'),
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, d.name),
          el('div', { class: 'row-sub' }, t('tcg.deck_cards', { n: d.card_count }))),
        el('span', { class: 'badge' }, `max ${d.max_copies}x`)));
    }
    view.append(list);
  };

  function deckModal() {
    const state = { name: '', max_copies: 4 };
    modal({
      title: t('tcg.new_deck'),
      body: el('div', { class: 'form-grid' },
        el('div', { class: 'field span-2' }, el('label', {}, t('item.name')),
          el('input', { class: 'input', placeholder: t('tcg.deck_name_ph'), oninput: (e) => (state.name = e.target.value) })),
        el('div', { class: 'field' }, el('label', {}, t('tcg.max_copies')),
          el('select', { class: 'input', onchange: (e) => (state.max_copies = Number(e.target.value)) },
            ...[1, 2, 3, 4, 0].map((n) => {
              const o = el('option', { value: n }, n === 0 ? t('common.no') : `${n}x`);
              if (n === 4) o.selected = true;
              return o;
            })))),
      actions: [
        { label: t('common.cancel') },
        { label: t('common.save'), kind: 'gold', onClick: async () => {
          if (!state.name.trim()) { toast(t('common.required'), { error: true }); return true; }
          const d = await Decks.save({ category_id: collection.category_id, name: state.name.trim(), max_copies: state.max_copies });
          app.go(`deck/${collectionId}/${d.id}`);
        } },
      ],
    });
  }

  await paint();
}

// ---- deck detail -----------------------------------------------------------
export async function renderDeck(view, collectionId, deckId) {
  const [collection, deck] = await Promise.all([Collections.get(collectionId), Decks.get(deckId)]);
  if (!collection || !deck || deck.deleted_at) { app.go('home'); return; }

  const paint = async () => {
    view.replaceChildren();
    const cards = await DeckCards.byDeck(deckId);
    const stats = deckStats(cards, deck.max_copies);

    view.append(el('div', {
      class: 'back-link', html: '&#8592;',
      onclick: () => app.go(`tcg-decks/${collectionId}`),
    }, ' ' + t('tcg.decks')));

    view.append(
      el('div', { style: 'display:flex;align-items:center;gap:12px;flex-wrap:wrap' },
        el('div', { class: 'page-title' }, '🃏 ' + deck.name),
        el('span', { class: 'badge' }, t('tcg.main_count', { n: stats.mainCount })),
        stats.sideCount ? el('span', { class: 'badge' }, t('tcg.side_count', { n: stats.sideCount })) : null,
        el('span', { style: 'flex:1' }),
        el('button', { class: 'btn btn-sm', onclick: exportDeck }, '📤 ' + t('tcg.export_deck')),
        el('button', { class: 'btn btn-gold btn-sm', onclick: addCardModal }, '+ ' + t('tcg.add_card')),
        el('button', { class: 'icon-btn', html: '🗑', onclick: () =>
          confirmModal(t('common.delete'), t('tcg.delete_deck_confirm'), async () => {
            for (const c of cards) await DeckCards.remove(c.id);
            await Decks.remove(deckId);
            app.go(`tcg-decks/${collectionId}`);
          }) })),
      el('div', { class: 'page-sub' }, ''));

    if (stats.overLimit.length) {
      view.append(el('div', { class: 'missing-note' },
        '⚠ ' + t('tcg.over_limit', { n: deck.max_copies, list: stats.overLimit.join(', ') })));
    }

    if (!cards.length) {
      view.append(emptyState('札', t('tcg.empty_deck'), t('tcg.empty_deck_sub')));
      return;
    }

    for (const side of [0, 1]) {
      const group = cards.filter((c) => Number(c.sideboard) === side);
      if (!group.length) continue;
      view.append(el('div', { class: 'section-title' }, side ? 'Sideboard' : t('tcg.main_deck')));
      const list = el('div', { class: 'row-list' });
      for (const c of group) {
        list.append(el('div', { class: 'row' },
          el('div', { class: 'row-icon' }, '🎴'),
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title' }, c.name),
            el('div', { class: 'row-sub' }, c.condition ? t('condition.' + c.condition) : '')),
          el('div', { style: 'display:flex;gap:6px;align-items:center' },
            el('button', { class: 'icon-btn', html: '−', onclick: async () => {
              if ((c.qty || 1) <= 1) await DeckCards.remove(c.id);
              else await DeckCards.save({ ...c, qty: c.qty - 1 });
              paint();
            } }),
            el('span', { class: 'badge' }, `${c.qty}x`),
            el('button', { class: 'icon-btn', html: '+', onclick: async () => {
              await DeckCards.save({ ...c, qty: (c.qty || 1) + 1 });
              paint();
            } }),
            el('button', { class: 'btn btn-sm', onclick: async () => {
              await DeckCards.save({ ...c, sideboard: side ? 0 : 1 });
              paint();
            } }, side ? '↑ Main' : '↓ Side'))));
      }
      view.append(list);
    }
  };

  async function exportDeck() {
    const cards = await DeckCards.byDeck(deckId);
    const path = await platform.files.saveText(
      `${deck.name.replace(/\W+/g, '-')}.txt`,
      deckExportText(deck, cards),
      [{ name: 'Deck list', extensions: ['txt'] }]);
    if (path) toast(t('tcg.exported', { path }));
  }

  async function addCardModal() {
    const items = await Items.byCollection(collectionId);
    let query = '';
    const listBox = el('div', { class: 'row-list', style: 'max-height:320px;overflow-y:auto' });
    const paintList = () => {
      const q = query.toLowerCase();
      const hits = items.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 30);
      listBox.replaceChildren(...hits.map((i) => el('div', { class: 'row', style: 'cursor:pointer', onclick: async () => {
        const existing = await DeckCards.find(deckId, i.id);
        if (existing) await DeckCards.save({ ...existing, qty: (existing.qty || 1) + 1 });
        else await DeckCards.save({ deck_id: deckId, item_id: i.id, qty: 1, sideboard: 0 });
        toast(t('common.saved'));
        close();
        paint();
      } },
        el('div', { class: 'row-icon' }, '🎴'),
        el('div', { class: 'row-main' }, el('div', { class: 'row-title' }, i.name)))));
    };
    const { close } = modal({
      title: t('tcg.add_card'),
      body: el('div', {},
        el('input', { class: 'input', placeholder: t('common.search'), style: 'margin-bottom:12px',
          oninput: (e) => { query = e.target.value; paintList(); } }),
        listBox),
    });
    paintList();
  }

  await paint();
}
