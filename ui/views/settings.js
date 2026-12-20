// Settings: language, currency, license (Free/Pro), about.
import { el, toast } from '../components.js';
import { t, initI18n, AVAILABLE_LOCALES, locale } from '../../core/i18n/i18n.js';
import { Meta, Collections, Items } from '../../core/db/dao.js';
import { isPro, activate, licenseExpiry, FREE_LIMITS } from '../../core/licensing/gate.js';
import { platform } from '../../platform/index.js';
import { app, reload } from '../app.js';

const LANG_NAMES = {
  it: 'Italiano', en: 'English', ja: '日本語', es: 'Español', de: 'Deutsch',
  fr: 'Français', pt: 'Português', nl: 'Nederlands', pl: 'Polski', ru: 'Русский',
  uk: 'Українська', tr: 'Türkçe', ar: 'العربية', hi: 'हिन्दी', id: 'Bahasa Indonesia',
  vi: 'Tiếng Việt', th: 'ไทย', ko: '한국어', zh: '中文（简体）', 'zh-TW': '中文（繁體）',
  sv: 'Svenska', cs: 'Čeština', el: 'Ελληνικά', ro: 'Română',
};

export async function renderSettings(view) {
  view.append(
    el('div', { class: 'page-title' }, '⚙️ ' + t('settings.title')),
    el('div', { class: 'page-sub' }, ''));

  // --- license
  const [cols, items] = await Promise.all([Collections.count(), Items.count()]);
  const licPanel = el('div', { class: 'panel' });
  paintLicense();
  view.append(licPanel);

  function paintLicense() {
    licPanel.replaceChildren(
      el('div', { style: 'display:flex;align-items:center;gap:12px;margin-bottom:6px' },
        isPro()
          ? el('span', { class: 'pro-badge' }, '蔵 PRO')
          : el('span', { class: 'badge' }, t('settings.license_free')),
        el('h4', {}, t('settings.license'))),
      el('div', { class: 'panel-sub' },
        isPro()
          ? t('settings.license_sub_pro') + (licenseExpiry()
            ? ' · ' + t('settings.license_expires', {
              date: new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(licenseExpiry()) })
            : '')
          : t('settings.license_sub_free', { cols, maxCols: FREE_LIMITS.collections, items, maxItems: FREE_LIMITS.items })));

    if (!isPro()) {
      licPanel.append(el('div', { class: 'progress', style: 'margin-bottom:16px' },
        el('div', { class: 'bar', style: `width:${Math.min(100, (items / FREE_LIMITS.items) * 100)}%` })));
      let key = '';
      licPanel.append(el('div', { class: 'panel-row' },
        el('input', {
          class: 'input', style: 'max-width:280px', placeholder: t('settings.license_key_ph'),
          oninput: (e) => (key = e.target.value),
        }),
        el('button', { class: 'btn btn-gold', onclick: async (e) => {
          e.target.disabled = true;
          const ok = await activate(key);
          e.target.disabled = false;
          if (ok === true) { toast(t('settings.activated')); paintLicense(); reload(); }
          else toast(t(ok === 'expired' ? 'settings.key_expired' : 'settings.invalid_key'), { error: true });
        } }, t('settings.activate')),
        el('button', {
          class: 'btn btn-ghost',
          onclick: () => platform.shell.open('https://artianova.gumroad.com'),
        }, '✨ ' + t('settings.buy_pro'))));
      licPanel.append(el('div', { style: 'font-size:12px;color:var(--text-3);margin-top:10px' }, t('settings.buy_sub')));
    }
  }

  // --- language
  const langSelect = el('select', { class: 'input', style: 'max-width:260px', onchange: async (e) => {
    await Meta.set('language', e.target.value);
    await initI18n(e.target.value);
    await reload();
  } }, ...AVAILABLE_LOCALES.map((l) => {
    const o = el('option', { value: l }, LANG_NAMES[l] || l);
    if (l === locale()) o.selected = true;
    return o;
  }));
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '🌐 ' + t('settings.language')),
    el('div', { class: 'panel-sub' }, ''),
    langSelect));

  // --- currency
  const currency = await Meta.get('currency', 'EUR');
  const curSelect = el('select', { class: 'input', style: 'max-width:260px', onchange: (e) => Meta.set('currency', e.target.value) },
    ...['EUR', 'USD', 'GBP', 'JPY', 'CHF'].map((c) => {
      const o = el('option', { value: c }, c);
      if (c === currency) o.selected = true;
      return o;
    }));
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '💱 ' + t('settings.currency')),
    el('div', { class: 'panel-sub' }, ''),
    curSelect));

  // --- automatic covers (manga/comics/books)
  const autoCovers = (await Meta.get('auto_covers', '1')) !== '0';
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '🖼️ ' + t('settings.auto_covers')),
    el('div', { class: 'panel-sub' }, t('settings.auto_covers_sub')),
    el('label', { class: 'panel-row', style: 'cursor:pointer;gap:10px' },
      (() => {
        const cb = el('input', { type: 'checkbox', onchange: (e) => Meta.set('auto_covers', e.target.checked ? '1' : '0') });
        cb.checked = autoCovers;
        return cb;
      })(),
      el('span', { style: 'font-size:14px' }, t('settings.auto_covers_toggle')))));

  // --- AI scanner provider
  const { PROVIDERS } = await import('../../core/ai/vision.js');
  let aiProvider = (await platform.secure.get('ai_provider')) || 'gemini';
  let aiKey = '';
  const keyInput = el('input', {
    class: 'input', type: 'password', style: 'max-width:320px',
    placeholder: t('settings.ai_key_ph'),
    oninput: (e) => (aiKey = e.target.value),
  });
  const keyLink = el('button', {
    class: 'btn btn-ghost btn-sm',
    onclick: () => platform.shell.open(PROVIDERS[aiProvider].keyUrl),
  }, '🔑 ' + t('settings.ai_get_key'));
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '🤖 ' + t('settings.ai')),
    el('div', { class: 'panel-sub' }, t('settings.ai_sub')),
    el('div', { class: 'panel-row' },
      el('select', { class: 'input', style: 'max-width:240px', onchange: async (e) => {
        aiProvider = e.target.value;
        await platform.secure.set('ai_provider', aiProvider);
      } }, ...Object.entries(PROVIDERS).map(([id, p]) => {
        const o = el('option', { value: id }, p.label);
        if (id === aiProvider) o.selected = true;
        return o;
      })),
      keyInput,
      el('button', { class: 'btn btn-gold btn-sm', onclick: async () => {
        if (!aiKey.trim()) return;
        await platform.secure.set(PROVIDERS[aiProvider].keyName, aiKey.trim());
        keyInput.value = '';
        toast(t('common.saved'));
      } }, t('common.save')),
      keyLink),
    el('div', { style: 'font-size:12px;color:var(--text-3);margin-top:10px' }, t('settings.ai_note'))));

  // --- pricing sources (Pro)
  const priceState = {
    ebay_client_id: '', ebay_client_secret: '', pricecharting_key: '',
  };
  const priceInput = (key, ph) => el('input', {
    class: 'input', type: 'password', style: 'max-width:220px', placeholder: ph,
    oninput: (e) => (priceState[key] = e.target.value),
  });
  const refreshDays = await Meta.get('price_refresh_days', '7');
  const progress = el('span', { style: 'font-size:12px;color:var(--text-2)' });
  view.append(el('div', { class: 'panel' },
    el('div', { style: 'display:flex;align-items:center;gap:10px' },
      el('h4', {}, '📈 ' + t('settings.pricing')),
      isPro() ? null : el('span', { class: 'pro-badge' }, 'PRO')),
    el('div', { class: 'panel-sub' }, t('settings.pricing_sub')),
    el('div', { class: 'panel-row', style: 'margin-bottom:10px' },
      priceInput('ebay_client_id', 'eBay Client ID'),
      priceInput('ebay_client_secret', 'eBay Client Secret'),
      priceInput('pricecharting_key', 'PriceCharting API key'),
      el('button', { class: 'btn btn-gold btn-sm', onclick: async () => {
        for (const [k, v] of Object.entries(priceState)) {
          if (v.trim()) await platform.secure.set(k, v.trim());
        }
        toast(t('common.saved'));
      } }, t('common.save'))),
    el('div', { class: 'panel-row' },
      el('label', { style: 'font-size:13px;color:var(--text-2)' }, t('settings.pricing_auto')),
      el('select', { class: 'input', style: 'max-width:170px', onchange: (e) => Meta.set('price_refresh_days', e.target.value) },
        ...[['0', t('common.no')], ['3', '3 gg'], ['7', '7 gg'], ['14', '14 gg'], ['30', '30 gg']].map(([v, l]) => {
          const o = el('option', { value: v }, l);
          if (v === refreshDays) o.selected = true;
          return o;
        })),
      el('button', { class: 'btn btn-sm', onclick: async (e) => {
        if (!isPro()) { toast(t('pro.feature'), { error: true }); return; }
        const { hasAnySource, refreshAll } = await import('../../core/pricing/refresh.js');
        if (!(await hasAnySource())) { toast(t('settings.pricing_no_keys'), { error: true }); return; }
        e.target.disabled = true;
        const r = await refreshAll({ onProgress: (p) => (progress.textContent = `${p.done}/${p.total}`) })
          .catch((err) => { toast(String(err.message || err), { error: true }); return null; });
        if (r) toast(t('settings.pricing_done', { n: r.updated, failed: r.failed }));
        progress.textContent = '';
        e.target.disabled = false;
      } }, '🔄 ' + t('settings.pricing_now')),
      progress)));

  // --- about
  view.append(el('div', { class: 'panel' },
    el('h4', {}, '蔵 ' + t('settings.about')),
    el('div', { class: 'panel-sub' },
      `Kura · ${t('settings.version', { v: app.deviceInfo?.version || '1.0.0' })} · Nobuscimmia · ${app.deviceInfo?.dbEngine || ''}`),
    el('div', { style: 'font-size:12px;color:var(--text-3)' }, t('app.tagline'))));
}
