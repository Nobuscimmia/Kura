// Batch cover fetch: for items in a collection that have no photo, download a
// cover and attach it. Book-like categories use the ISBN/title cover sources;
// everything else uses the online search's first image. Gentle rate limit.
import { Photos } from '../core/db/dao.js';
import { COVER_CATEGORIES, findCoverB64 } from '../core/lookup/cover.js';
import { searchOnline, downloadImage } from '../core/lookup/search.js';
import { platform } from '../platform/index.js';
import { locale } from '../core/i18n/i18n.js';

async function coverForItem(item, categoryId) {
  const fields = (() => { try { return JSON.parse(item.fields_json || '{}'); } catch { return {}; } })();
  if (COVER_CATEGORIES.has(categoryId)) {
    const b64 = await findCoverB64({ name: item.name, fields });
    if (b64) return b64;
  }
  // fallback / non-book categories: first online-search hit with an image
  const hits = await searchOnline({ query: item.name, categoryId, locale: locale() }).catch(() => []);
  const withImg = hits.find((h) => h.imageUrl);
  return withImg ? downloadImage(withImg.imageUrl) : null;
}

// items: the collection's items. onProgress({done,total,found}). Returns count.
export async function fetchMissingCovers(items, categoryId, onProgress) {
  const targets = [];
  for (const it of items) {
    const photos = await Photos.byItem(it.id);
    if (!photos.length) targets.push(it);
  }
  let done = 0, found = 0;
  onProgress?.({ done, total: targets.length, found });
  for (const it of targets) {
    try {
      const b64 = await coverForItem(it, categoryId);
      if (b64) {
        const filename = await platform.photos.save(b64, 'jpg');
        await Photos.save({ item_id: it.id, filename, is_cover: 1 });
        found++;
      }
    } catch { /* skip this item */ }
    done++;
    onProgress?.({ done, total: targets.length, found });
    await new Promise((r) => setTimeout(r, 350)); // be nice to the free APIs
  }
  return { found, total: targets.length };
}

export const itemsMissingCovers = async (items) => {
  let n = 0;
  for (const it of items) if (!(await Photos.byItem(it.id)).length) n++;
  return n;
};
