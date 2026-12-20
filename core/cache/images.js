// Offline image cache: fetch an image once, keep the bytes locally so repeat
// searches and offline use show it instantly. Returns base64 (no data: prefix)
// or null. Rejects tiny bodies (broken/placeholder images).
import { platform } from '../../platform/index.js';

export async function cachedImageB64(url, { minBytesB64 = 2000 } = {}) {
  if (!url) return null;
  try {
    const hit = await platform.images?.cacheGet?.(url);
    if (hit && hit.length > minBytesB64) return hit;
  } catch { /* cache miss */ }
  try {
    const res = await platform.net.fetch(url, { binary: true });
    if (!res.ok || !res.b64 || res.b64.length <= minBytesB64) return null;
    platform.images?.cachePut?.(url, res.b64); // fire and forget
    return res.b64;
  } catch { return null; }
}
