// Price refresh engine (v1.3, Pro). Keys belong to the user (platform.secure),
// never synced. Desktop-only job: batch with rate limiting; Android reads the
// synced price_history.
import { platform } from '../../platform/index.js';
import { Items, Prices, Meta, Collections } from '../db/dao.js';
import {
  mapEbaySearch, mapPriceCharting, buildQuery, preferredSource, shouldAutoRefresh,
} from './sources.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getPricingConfig() {
  return {
    ebayClientId: await platform.secure.get('ebay_client_id'),
    ebayClientSecret: await platform.secure.get('ebay_client_secret'),
    priceChartingKey: await platform.secure.get('pricecharting_key'),
  };
}

export async function hasAnySource() {
  const c = await getPricingConfig();
  return !!((c.ebayClientId && c.ebayClientSecret) || c.priceChartingKey);
}

// ---- eBay (Browse API, client-credentials token cached in memory) ----------
let ebayToken = null; // { value, expiresAt }

async function getEbayToken({ ebayClientId, ebayClientSecret }) {
  if (ebayToken && Date.now() < ebayToken.expiresAt - 60000) return ebayToken.value;
  const res = await platform.net.fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + btoa(`${ebayClientId}:${ebayClientSecret}`),
    },
    // main.js JSON-encodes objects; pass the form body as a raw string instead
    rawBody: 'grant_type=client_credentials&scope=' +
      encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  if (!res.ok) throw new Error(`eBay auth ${res.status}`);
  const json = JSON.parse(res.text);
  ebayToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in || 7200) * 1000 };
  return ebayToken.value;
}

async function searchEbay(query, config) {
  const token = await getEbayToken(config);
  const res = await platform.net.fetch(
    `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(query)}&limit=25`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-EBAY-C-MARKETPLACE-ID': 'EBAY_IT',
      },
    });
  if (!res.ok) throw new Error(`eBay ${res.status}`);
  return mapEbaySearch(JSON.parse(res.text));
}

// ---- PriceCharting -----------------------------------------------------------
async function searchPriceCharting(query, { priceChartingKey }) {
  const res = await platform.net.fetch(
    `https://www.pricecharting.com/api/product?t=${encodeURIComponent(priceChartingKey)}&q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`PriceCharting ${res.status}`);
  return mapPriceCharting(JSON.parse(res.text));
}

// ---- refresh -------------------------------------------------------------------
export async function refreshItem(item, categoryId, config) {
  const source = preferredSource(categoryId, {
    hasEbay: !!(config.ebayClientId && config.ebayClientSecret),
    hasPriceCharting: !!config.priceChartingKey,
  });
  if (!source) return null;
  const query = buildQuery(item, JSON.parse(item.fields_json || '{}'));
  const hit = source === 'pricecharting'
    ? await searchPriceCharting(query, config)
    : await searchEbay(query, config);
  if (!hit) return null;

  await Prices.save({ item_id: item.id, source, value: hit.value, currency: hit.currency });
  await Items.save({ ...item, current_value: hit.value });
  return { ...hit, source };
}

// Batch: every item of every collection, ~1 call/second (API-friendly).
export async function refreshAll({ onProgress } = {}) {
  const config = await getPricingConfig();
  const collections = await Collections.all();
  let done = 0, updated = 0, failed = 0, total = 0;

  const work = [];
  for (const col of collections) {
    for (const item of await Items.byCollection(col.id)) {
      work.push({ item, categoryId: col.category_id });
    }
  }
  total = work.length;

  for (const { item, categoryId } of work) {
    try {
      if (await refreshItem(item, categoryId, config)) updated++;
    } catch (e) {
      failed++;
      console.warn('[kura pricing]', item.name, e.message);
    }
    done++;
    onProgress?.({ done, total, updated, failed });
    await sleep(1000);
  }
  await Meta.set('last_price_refresh', Date.now());
  return { total, updated, failed };
}

export async function maybeAutoRefresh() {
  const days = Number(await Meta.get('price_refresh_days', '7'));
  if (!days) return null; // 0 = disabled
  if (!(await hasAnySource())) return null;
  const last = await Meta.get('last_price_refresh');
  if (!shouldAutoRefresh(last, days)) return null;
  return refreshAll();
}
