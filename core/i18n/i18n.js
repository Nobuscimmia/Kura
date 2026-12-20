// Minimal i18n engine: flat JSON locales, {var} interpolation, EN fallback.
// New keys ALWAYS land in it.json + en.json first; other languages via
// tools/translate_batch.js.

export const AVAILABLE_LOCALES = [
  'it', 'en', 'ja', 'es', 'de', 'fr', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr',
  'ar', 'hi', 'id', 'vi', 'th', 'ko', 'zh', 'zh-TW', 'sv', 'cs', 'el', 'ro',
];

let current = 'en';
let dict = {};
let fallback = {};

async function loadLocale(code) {
  try {
    const mod = await import(`./locales/${code}.json`, { with: { type: 'json' } });
    return mod.default;
  } catch {
    return null;
  }
}

export async function initI18n(preferred) {
  fallback = (await loadLocale('en')) || {};
  const short = (preferred || 'en').toLowerCase();
  const match =
    AVAILABLE_LOCALES.find((l) => l.toLowerCase() === short) ||
    AVAILABLE_LOCALES.find((l) => short.startsWith(l.toLowerCase())) || 'en';
  dict = (await loadLocale(match)) || fallback;
  current = match;
  return current;
}

export function locale() { return current; }

export function t(key, vars) {
  let s = dict[key] ?? fallback[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export function fmtCurrency(value, currency = 'EUR') {
  try {
    return new Intl.NumberFormat(current, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value || 0);
  } catch { return `${(value || 0).toFixed(2)} ${currency}`; }
}

export function fmtDate(ts) {
  try { return new Intl.DateTimeFormat(current, { dateStyle: 'medium' }).format(new Date(ts)); }
  catch { return String(ts); }
}
