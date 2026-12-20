// Custom category editor (v1.5, Pro): name, icon, color and typed custom
// fields built from scratch. Labels are stored inline (no i18n key needed);
// keys are slugified from the label so filters and sync stay stable.
import { el, modal, toast } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Categories } from '../../core/db/dao.js';
import { isPro } from '../../core/licensing/gate.js';
import { slugify } from '../../core/domain/slug.js';
import { app } from '../app.js';

const TYPES = ['text', 'number', 'select', 'date', 'bool', 'rating', 'url'];
const COLORS = ['#C79B53', '#8a5cb4', '#4a8fa8', '#4ab475', '#b45c8a', '#b4494a', '#8a8a5c', '#5c8ab4'];
const EMOJIS = ['📦', '🎁', '💎', '🏺', '🧩', '🎯', '🪆', '🗿', '🎨', '⚙️', '🌟', '🔮'];

export function categoryEditorModal({ onSaved }) {
  if (!isPro()) { toast(t('pro.feature'), { error: true }); return; }

  const state = { name: '', icon: EMOJIS[0], color: COLORS[0], fields: [] };

  const fieldsBox = el('div', { class: 'row-list' });
  const paintFields = () => {
    fieldsBox.replaceChildren(...state.fields.map((f, i) => el('div', { class: 'row' },
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title' }, f.label),
        el('div', { class: 'row-sub' }, f.type + (f.options ? `: ${f.options.join(', ')}` : ''))),
      el('button', { class: 'icon-btn', html: '✕', onclick: () => { state.fields.splice(i, 1); paintFields(); } }))));
  };

  function addFieldRow() {
    const f = { label: '', type: 'text', optionsText: '' };
    const optionsInput = el('input', {
      class: 'input hidden', placeholder: t('catedit.options_ph'),
      oninput: (e) => (f.optionsText = e.target.value),
    });
    modal({
      title: t('catedit.add_field'),
      body: el('div', {},
        el('div', { class: 'field' }, el('label', {}, t('catedit.field_label')),
          el('input', { class: 'input', placeholder: t('catedit.field_label_ph'), oninput: (e) => (f.label = e.target.value) })),
        el('div', { class: 'field' }, el('label', {}, t('catedit.field_type')),
          el('select', { class: 'input', onchange: (e) => {
            f.type = e.target.value;
            optionsInput.classList.toggle('hidden', f.type !== 'select');
          } }, ...TYPES.map((ty) => el('option', { value: ty }, t('type.' + ty))))),
        el('div', { class: 'field' }, optionsInput)),
      actions: [
        { label: t('common.cancel') },
        { label: t('common.save'), kind: 'gold', onClick: async () => {
          if (!f.label.trim()) { toast(t('common.required'), { error: true }); return true; }
          const def = { key: slugify(f.label), label: f.label.trim(), type: f.type, filterable: true };
          if (f.type === 'select') {
            def.options = f.optionsText.split(',').map((s) => s.trim()).filter(Boolean);
            if (!def.options.length) { toast(t('catedit.options_required'), { error: true }); return true; }
          }
          // unique keys
          if (state.fields.some((x) => x.key === def.key)) def.key += '_' + (state.fields.length + 1);
          state.fields.push(def);
          paintFields();
        } },
      ],
    });
  }

  const pickerRow = (values, current, onPick) => {
    const row = el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' });
    for (const v of values) {
      const b = el('button', {
        class: 'icon-btn',
        style: `font-size:16px;${v.startsWith('#') ? `background:${v};border-color:transparent` : ''}`,
        onclick: () => { onPick(v); [...row.children].forEach((c) => (c.style.outline = '')); b.style.outline = '2px solid var(--gold-hi)'; },
      }, v.startsWith('#') ? '' : v);
      if (v === current) b.style.outline = '2px solid var(--gold-hi)';
      row.append(b);
    }
    return row;
  };

  modal({
    title: '🛠️ ' + t('catedit.title'),
    body: el('div', {},
      el('div', { class: 'field' }, el('label', {}, t('catedit.name')),
        el('input', { class: 'input', placeholder: t('catedit.name_ph'), oninput: (e) => (state.name = e.target.value) })),
      el('div', { class: 'field' }, el('label', {}, t('catedit.icon')),
        pickerRow(EMOJIS, state.icon, (v) => (state.icon = v))),
      el('div', { class: 'field' }, el('label', {}, t('catedit.color')),
        pickerRow(COLORS, state.color, (v) => (state.color = v))),
      el('div', { class: 'section-title' }, t('catedit.fields'),
        el('button', { class: 'btn btn-ghost btn-sm', style: 'margin-left:auto', onclick: addFieldRow }, '+ ' + t('catedit.add_field'))),
      fieldsBox),
    actions: [
      { label: t('common.cancel') },
      { label: t('common.save'), kind: 'gold', onClick: async () => {
        if (!state.name.trim()) { toast(t('common.required'), { error: true }); return true; }
        const saved = await Categories.save({
          name: state.name.trim(),          // plain text: t() passes it through
          kind: 'custom',
          icon: state.icon,
          color: state.color,
          tcg: 0,
          fields_json: JSON.stringify(state.fields),
        });
        await app.refreshCategories();
        toast(t('common.saved'));
        onSaved?.(saved);
      } },
    ],
  });
}
