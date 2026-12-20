// Barcode/ISBN/EAN lookup - free, no API key.
// ISBN -> Google Books; other EAN/UPC -> UPCitemdb trial tier.
// Mappers are pure (json in -> suggestion out) so they are testable offline.
import { platform } from '../../platform/index.js';

export const cleanCode = (raw) => String(raw || '').replace(/[^0-9Xx]/g, '').toUpperCase();

export const isISBN = (code) =>
  /^(97[89]\d{10}|\d{9}[\dX])$/.test(code);

// ---- pure mappers ----------------------------------------------------------
export function mapGoogleBook(json) {
  const item = json?.items?.[0]?.volumeInfo;
  if (!item) return null;
  const fields = {};
  if (item.authors?.length) fields.author = item.authors.join(', ');
  if (item.publisher) fields.publisher = item.publisher;
  if (item.publishedDate) fields.year = Number(String(item.publishedDate).slice(0, 4)) || undefined;
  const isbn13 = item.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier;
  if (isbn13) fields.isbn = isbn13;
  return { name: item.title || '', fields, source: 'google-books' };
}

export function mapUpcItem(json) {
  const item = json?.items?.[0];
  if (!item) return null;
  const fields = {};
  if (item.brand) fields.brand = item.brand;
  return { name: item.title || '', fields, source: 'upcitemdb' };
}

// ---- network ----------------------------------------------------------------
export async function lookupBarcode(raw) {
  const code = cleanCode(raw);
  if (code.length < 8) return null;

  if (isISBN(code)) {
    const res = await platform.net.fetch(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${code}`);
    if (res.ok) {
      const hit = mapGoogleBook(JSON.parse(res.text));
      if (hit) return hit;
    }
  }
  const res = await platform.net.fetch(
    `https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`);
  if (res.ok) return mapUpcItem(JSON.parse(res.text));
  return null;
}
