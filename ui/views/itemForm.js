// Shared add/edit item modal. Renders base fields + the category's typed
// custom fields through the form builder, plus the photo strip.
import { el, modal, toast, buildFields, readImageFile } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Items, Photos, Prices, Meta, uuid } from '../../core/db/dao.js';
import { checkLimit } from '../../core/licensing/gate.js';
import { COVER_CATEGORIES, attachCover } from '../../core/lookup/cover.js';
import { platform } from '../../platform/index.js';

const CONDITIONS = ['mint', 'near_mint', 'excellent', 'good', 'played', 'poor'];

export async function itemFormModal({
  collection, category, item = null,
  preset = null,          // pre-filled custom fields (series view, scanner)
  presetName = '',        // pre-filled item name (scanner)
  presetPhoto = null,     // {base64, ext} captured during an AI scan
  presetValue = null,     // pre-filled current value (online search price)
  onSaved,
}) {
  if (!item) {
    const block = checkLimit('items', await Items.count());
    if (block) { toast(t(block.key, block.vars), { error: true }); return; }
  }

  const defs = JSON.parse(category?.fields_json || '[]');
  const values = item ? JSON.parse(item.fields_json || '{}') : { ...(preset || {}) };
  const currency = item?.currency || (await Meta.get('currency', 'EUR'));

  const base = {
    name: item?.name || presetName || '',
    condition: item?.condition || '',
    quantity: item?.quantity ?? 1,
    purchase_price: item?.purchase_price ?? '',
    purchase_date: item?.purchase_date || '',
    current_value: item?.current_value ?? (presetValue != null ? presetValue : ''),
    notes: item?.notes || '',
    favorite: !!item?.favorite,
    for_trade: !!item?.for_trade,
  };

  const nameInput = el('input', {
    class: 'input', type: 'text', value: base.name,
    placeholder: t('item.name_ph'),
    oninput: (e) => (base.name = e.target.value),
  });

  const condSelect = el('select', { class: 'input', onchange: (e) => (base.condition = e.target.value) },
    el('option', { value: '' }, '—'),
    ...CONDITIONS.map((c) => {
      const o = el('option', { value: c }, t('condition.' + c));
      if (base.condition === c) o.selected = true;
      return o;
    }));

  const numInput = (key, step = 'any') => el('input', {
    class: 'input', type: 'number', step, value: base[key],
    oninput: (e) => (base[key] = e.target.value === '' ? null : Number(e.target.value)),
  });
  const dateInput = el('input', {
    class: 'input', type: 'date', value: base.purchase_date,
    oninput: (e) => (base.purchase_date = e.target.value),
  });
  const notesArea = el('textarea', {
    class: 'input', placeholder: t('item.notes_ph'),
    oninput: (e) => (base.notes = e.target.value),
  }, base.notes);

  const boolSwitch = (key, labelKey) => {
    const input = el('input', { type: 'checkbox', onchange: (e) => (base[key] = e.target.checked) });
    if (base[key]) input.checked = true;
    return el('label', { class: 'switch' }, input, el('span', { class: 'track' }),
      el('span', { class: 'switch-label' }, t(labelKey)));
  };

  const custom = buildFields(defs, values);

  // ---- photos: existing rows delete immediately; new ones persist on save
  const pending = presetPhoto ? [presetPhoto] : [];
  const existing = item ? await Photos.byItem(item.id) : [];
  const strip = el('div', { class: 'photo-strip' });

  const renderStrip = () => {
    strip.replaceChildren(
      ...existing.map((p) => el('div', { class: 'photo-thumb' },
        el('img', { src: platform.photos.url(p.filename) }),
        el('button', { class: 'del', html: '✕', onclick: async () => {
          await Photos.remove(p.id);
          existing.splice(existing.indexOf(p), 1);
          renderStrip();
        } }))),
      ...pending.map((p, i) => el('div', { class: 'photo-thumb' },
        el('img', { src: `data:image/jpeg;base64,${p.base64}` }),
        el('button', { class: 'del', html: '✕', onclick: () => { pending.splice(i, 1); renderStrip(); } }))),
      el('button', { class: 'photo-add', onclick: pickPhoto }, '+'));
  };
  const pickPhoto = () => {
    const input = el('input', { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      if (!input.files[0]) return;
      pending.push(await readImageFile(input.files[0]));
      renderStrip();
    };
    input.click();
  };
  renderStrip();

  const body = el('div', {},
    el('div', { class: 'field' }, el('label', {}, t('item.name')), nameInput),
    el('div', { class: 'form-grid' },
      el('div', { class: 'field' }, el('label', {}, t('item.condition')), condSelect),
      el('div', { class: 'field' }, el('label', {}, t('item.quantity')), numInput('quantity', '1')),
      el('div', { class: 'field' }, el('label', {}, `${t('item.purchase_price')} (${currency})`), numInput('purchase_price')),
      el('div', { class: 'field' }, el('label', {}, `${t('item.current_value')} (${currency})`), numInput('current_value')),
      el('div', { class: 'field span-2' }, el('label', {}, t('item.purchase_date')), dateInput)),
    defs.length ? el('div', { class: 'section-title' }, t('item.details')) : null,
    el('div', { class: 'form-grid' }, custom.nodes),
    el('div', { class: 'section-title' }, t('item.photos')),
    strip,
    el('div', { class: 'field', style: 'margin-top:16px' }, el('label', {}, t('item.notes')), notesArea),
    el('div', { style: 'display:flex;gap:24px' },
      boolSwitch('favorite', 'item.favorite'),
      boolSwitch('for_trade', 'item.for_trade')));

  modal({
    title: item ? t('item.edit') : t('item.new'),
    body,
    actions: [
      { label: t('common.cancel') },
      {
        label: t('item.save'), kind: 'gold',
        onClick: async () => {
          if (!base.name.trim()) { toast(t('common.required'), { error: true }); return true; }
          // manual value change -> a price_history point (feeds the chart)
          const newValue = base.current_value === '' ? null : base.current_value;
          const valueChanged = newValue != null && newValue !== (item?.current_value ?? null);
          const saved = await Items.save({
            id: item?.id || uuid(),
            collection_id: item?.collection_id || collection.id,
            name: base.name.trim(),
            fields_json: JSON.stringify(custom.state),
            condition: base.condition || null,
            quantity: base.quantity || 1,
            purchase_price: base.purchase_price === '' ? null : base.purchase_price,
            purchase_date: base.purchase_date || null,
            current_value: base.current_value === '' ? null : base.current_value,
            currency,
            notes: base.notes || null,
            favorite: base.favorite ? 1 : 0,
            for_trade: base.for_trade ? 1 : 0,
            created_at: item?.created_at,
          });
          if (valueChanged) {
            await Prices.save({ item_id: saved.id, source: 'manual', value: newValue, currency });
          }
          for (const [i, p] of pending.entries()) {
            const filename = await platform.photos.save(p.base64, p.ext);
            await Photos.save({
              item_id: saved.id, filename,
              is_cover: existing.length === 0 && i === 0 ? 1 : 0,
            });
          }
          // new book-like item without photos: fetch the volume cover (best-effort)
          if (!item && !pending.length && !existing.length
            && COVER_CATEGORIES.has(collection.category_id)
            && (await Meta.get('auto_covers', '1')) !== '0') {
            await attachCover(saved, custom.state, Photos).catch(() => false);
          }
          toast(t('common.saved'));
          onSaved?.(saved);
        },
      },
    ],
  });
}
