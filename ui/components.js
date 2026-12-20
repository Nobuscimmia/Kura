// Shared UI building blocks: element helper, icons, toast, modal, form builder.
import { t } from '../core/i18n/i18n.js';
import { platform } from '../platform/index.js';

// ---- tiny element helper ---------------------------------------------------
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined) continue;
    node.append(c.nodeType ? c : document.createTextNode(c));
  }
  return node;
}

// ---- icons (stroke svg, inherit currentColor) -------------------------------
const I = (paths, vb = '0 0 24 24') =>
  `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

export const icons = {
  home: I('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>'),
  box: I('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>'),
  heart: I('<path d="M12 21s-7.5-4.7-10-9.3C.5 8 2.5 4.5 6 4.5c2.2 0 3.8 1.2 4.7 2.9h2.6c.9-1.7 2.5-2.9 4.7-2.9 3.5 0 5.5 3.5 4 7.2C19.5 16.3 12 21 12 21z"/>'),
  chart: I('<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>'),
  sync: I('<path d="M21 12a9 9 0 01-15.5 6.2M3 12a9 9 0 0115.5-6.2"/><path d="M21 4v5h-5"/><path d="M3 20v-5h5"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h0a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h0a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v0a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  trash: I('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
  edit: I('<path d="M11 4H4v16h16v-7"/><path d="M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z"/>'),
  back: I('<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>'),
  star: I('<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>'),
  swap: I('<path d="M7 10h13"/><path d="M17 7l3 3-3 3"/><path d="M17 14H4"/><path d="M7 17l-3-3 3-3"/>'),
};

export const svg = (name) => { const s = el('span'); s.innerHTML = icons[name] || ''; s.firstChild.style.width = '100%'; return s.firstChild; };

// ---- toast -------------------------------------------------------------------
export function toast(msg, { error = false, ms = 2600 } = {}) {
  const root = document.getElementById('toast-root');
  const node = el('div', { class: 'toast' + (error ? ' err' : '') }, msg);
  root.append(node);
  setTimeout(() => { node.classList.add('out'); setTimeout(() => node.remove(), 350); }, ms);
}

// ---- modal -------------------------------------------------------------------
export function modal({ title, body, actions = [], onClose }) {
  const root = document.getElementById('modal-root');
  const close = () => { overlay.remove(); onClose?.(); };
  const foot = actions.length
    ? el('div', { class: 'modal-foot' },
        ...actions.map((a) => el('button', {
          class: `btn ${a.kind === 'gold' ? 'btn-gold' : a.kind === 'danger' ? 'btn-danger' : ''}`,
          onclick: async () => { const keep = await a.onClick?.(close); if (!keep) close(); },
        }, a.label)))
    : null;
  const overlay = el('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) close(); } },
    el('div', { class: 'modal' },
      el('div', { class: 'modal-head' },
        el('h3', {}, title),
        el('button', { class: 'icon-btn', onclick: close, html: icons.plus, style: 'transform:rotate(45deg)' })),
      el('div', { class: 'modal-body' }, body),
      foot));
  root.append(overlay);
  return { close, overlay };
}

export function confirmModal(title, message, onYes) {
  modal({
    title,
    body: el('p', { style: 'font-size:14px;color:var(--text-2);line-height:1.6' }, message),
    actions: [
      { label: t('common.cancel') },
      { label: t('common.confirm'), kind: 'danger', onClick: async () => { await onYes(); } },
    ],
  });
}

// ---- form builder: renders typed custom fields from fields_json ---------------
// def: [{key, type, label_key, options?}], values: {key: value}
export function buildFields(defs, values = {}) {
  const state = { ...values };
  // custom categories store the label directly; templates use i18n keys
  const labelText = (d) => d.label || t(d.label_key);
  const nodes = defs.map((d) => {
    const label = el('label', {}, labelText(d));
    let control;
    switch (d.type) {
      case 'select':
        control = el('select', { class: 'input', onchange: (e) => (state[d.key] = e.target.value) },
          el('option', { value: '' }, '—'),
          ...(d.options || []).map((o) => {
            const opt = el('option', { value: o }, o);
            if (String(values[d.key] ?? '') === String(o)) opt.selected = true;
            return opt;
          }));
        break;
      case 'bool': {
        const input = el('input', { type: 'checkbox', onchange: (e) => (state[d.key] = e.target.checked) });
        if (values[d.key]) input.checked = true;
        return el('div', { class: 'field' },
          el('label', { class: 'switch' }, input, el('span', { class: 'track' }),
            el('span', { class: 'switch-label' }, labelText(d))));
      }
      case 'rating': {
        const wrap = el('div', { class: 'rating-stars' });
        const paint = () => [...wrap.children].forEach((s, i) => s.classList.toggle('on', i < (state[d.key] || 0)));
        for (let i = 1; i <= 5; i++) {
          wrap.append(el('span', {
            class: 'star', html: '★',
            onclick: () => { state[d.key] = state[d.key] === i ? 0 : i; paint(); },
          }));
        }
        setTimeout(paint);
        return el('div', { class: 'field' }, label, wrap);
      }
      case 'number':
      case 'currency':
        control = el('input', {
          class: 'input', type: 'number', step: 'any', value: values[d.key] ?? '',
          oninput: (e) => (state[d.key] = e.target.value === '' ? null : Number(e.target.value)),
        });
        break;
      case 'date':
        control = el('input', {
          class: 'input', type: 'date', value: values[d.key] ?? '',
          oninput: (e) => (state[d.key] = e.target.value),
        });
        break;
      default: // text, url, multiselect(v1: text)
        control = el('input', {
          class: 'input', type: 'text', value: values[d.key] ?? '',
          oninput: (e) => (state[d.key] = e.target.value),
        });
    }
    return el('div', { class: 'field' }, label, control);
  });
  return { nodes, state };
}

// ---- item card ------------------------------------------------------------------
export function itemCard(item, { icon = '📦', onClick, index = 0 } = {}) {
  const cover = item.cover
    ? el('img', { src: platform.photos.url(item.cover), loading: 'lazy' })
    : el('span', { class: 'cover-emoji' }, icon);
  const value = item.current_value ?? item.purchase_price;
  return el('div', { class: 'card', style: `animation-delay:${Math.min(index * 35, 350)}ms`, onclick: onClick },
    el('div', { class: 'card-cover' }, cover),
    item.favorite ? el('span', { class: 'fav-dot' }, '⭐') : null,
    el('div', { class: 'card-body' },
      el('div', { class: 'card-title' }, item.name),
      el('div', { class: 'card-sub' }, item.condition ? t('condition.' + item.condition) : ''),
      el('div', { class: 'card-meta' },
        item.quantity > 1 ? el('span', { class: 'badge' }, `x${item.quantity}`) : el('span'),
        value ? el('span', { class: 'card-value' }, fmtEUR(value, item.currency)) : el('span'))));
}

// windowed grid: appends cards in chunks as the sentinel becomes visible
export function windowedGrid(items, renderCard, { chunk = 40 } = {}) {
  const grid = el('div', { class: 'grid' });
  let cursor = 0;
  const sentinel = el('div', { style: 'height:1px' });
  const pump = () => {
    const slice = items.slice(cursor, cursor + chunk);
    slice.forEach((it, i) => grid.append(renderCard(it, cursor + i)));
    cursor += slice.length;
    if (cursor >= items.length) observer.disconnect();
  };
  const observer = new IntersectionObserver((e) => { if (e[0].isIntersecting) pump(); });
  pump();
  const wrap = el('div', {}, grid, sentinel);
  observer.observe(sentinel);
  return wrap;
}

export function emptyState(kanji, title, sub, action) {
  return el('div', { class: 'empty' },
    el('div', { class: 'empty-kanji' }, kanji),
    el('div', { class: 'empty-title' }, title),
    el('div', { class: 'empty-sub' }, sub),
    action || null);
}

import { fmtCurrency } from '../core/i18n/i18n.js';
export const fmtEUR = (v, c = 'EUR') => fmtCurrency(v, c);

// read a picked image file -> {base64, ext}, downscaled to max 1280px
export function readImageFile(file, maxSide = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ base64: canvas.toDataURL('image/jpeg', 0.88).split(',')[1], ext: 'jpg' });
    };
    img.onerror = reject;
    img.src = url;
  });
}
