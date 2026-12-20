// Price sources - pure mappers and math, network-free (testable offline).
// eBay Browse API (active listings median) and PriceCharting (games/cards).

export function median(values) {
  const list = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
}

// eBay Browse item_summary/search response -> {value, currency, samples}
export function mapEbaySearch(json) {
  const items = json?.itemSummaries || [];
  const prices = items
    .map((i) => ({ v: parseFloat(i.price?.value), c: i.price?.currency }))
    .filter((p) => Number.isFinite(p.v) && p.v > 0);
  if (!prices.length) return null;
  const currency = prices[0].c || 'EUR';
  const same = prices.filter((p) => p.c === currency).map((p) => p.v);
  return { value: Math.round(median(same) * 100) / 100, currency, samples: same.length };
}

// PriceCharting /api/product response (prices in US cents) -> {value, currency}
// Preference: cib-price (complete) > loose-price > new-price.
export function mapPriceCharting(json) {
  if (!json || json.status === 'error') return null;
  const cents = json['cib-price'] ?? json['loose-price'] ?? json['new-price'];
  if (!Number.isFinite(cents) || cents <= 0) return null;
  return {
    value: Math.round(cents) / 100,
    currency: 'USD',
    product: json['product-name'] || null,
  };
}

// Search query for an item: name + the most identifying category fields.
export function buildQuery(item, fields = {}) {
  const extra = [fields.platform, fields.set, fields.edition]
    .filter((v) => v && String(v).trim())
    .join(' ');
  return `${item.name} ${extra}`.trim().slice(0, 100);
}

// Which source fits the category (used when both keys are configured).
const PRICECHARTING_CATS = new Set([
  'tpl_videogames', 'tpl_retrogames', 'tpl_consoles', 'tpl_tcg', 'tpl_amiibo',
]);
export function preferredSource(categoryId, { hasEbay, hasPriceCharting }) {
  if (hasPriceCharting && PRICECHARTING_CATS.has(categoryId)) return 'pricecharting';
  if (hasEbay) return 'ebay';
  if (hasPriceCharting) return 'pricecharting';
  return null;
}

export function shouldAutoRefresh(lastTs, days = 7) {
  if (!lastTs) return true;
  return Date.now() - Number(lastTs) > days * 24 * 60 * 60 * 1000;
}
