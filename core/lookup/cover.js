// Automatic cover download for book-like items (manga, comics, books).
// Free sources, no API key: OpenLibrary covers by ISBN, then Google Books
// search by ISBN/title. Returns a base64 jpeg (or null) - the caller saves it
// through platform.photos and links it as the item cover.
import { platform } from '../../platform/index.js';
import { cachedImageB64 } from '../cache/images.js';

export const COVER_CATEGORIES = new Set(['tpl_manga', 'tpl_comics', 'tpl_books']);

const cleanIsbn = (v) => String(v || '').replace(/[^0-9Xx]/g, '').toUpperCase();

// download via the offline cache; rejects tiny bodies (placeholders/broken thumbs)
const grab = (url) => cachedImageB64(url);

export function coverQuery(name, fields = {}) {
  const isbn = cleanIsbn(fields.isbn);
  if (isbn.length >= 10) return `isbn:${isbn}`;
  return String(name || '').trim();
}

async function fromOpenLibrarySearch(q) {
  const res = await platform.net.fetch(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=cover_i,title&limit=5`);
  if (!res.ok) return null;
  const docs = JSON.parse(res.text)?.docs || [];
  for (const d of docs) {
    if (!d?.cover_i) continue;
    const b64 = await grab(`https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`);
    if (b64) return b64;
  }
  return null;
}

async function fromGoogleBooks(q) {
  const res = await platform.net.fetch(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5&printType=books`);
  if (!res.ok) return null;
  const items = JSON.parse(res.text)?.items || [];
  for (const it of items) {
    let url = it?.volumeInfo?.imageLinks?.thumbnail || it?.volumeInfo?.imageLinks?.smallThumbnail;
    if (!url) continue;
    url = url.replace(/^http:/, 'https:').replace(/[?&]edge=curl/, '');
    const b64 = await grab(url);
    if (b64) return b64;
  }
  return null;
}

export async function findCoverB64({ name, fields = {} }) {
  const isbn = cleanIsbn(fields.isbn);
  if (isbn.length >= 10) {
    const b64 = await grab(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`);
    if (b64) return b64;
  }
  const q = coverQuery(name, fields);
  if (!q) return null;
  // OpenLibrary search first (no hard daily quota), Google Books as fallback
  try {
    const b64 = await fromOpenLibrarySearch(q);
    if (b64) return b64;
  } catch { /* best-effort */ }
  try {
    return await fromGoogleBooks(q);
  } catch { return null; }
}

// Fetch + attach as cover photo of an item that has none. Best-effort.
export async function attachCover(item, fields, Photos) {
  const b64 = await findCoverB64({ name: item.name, fields });
  if (!b64) return false;
  const filename = await platform.photos.save(b64, 'jpg');
  await Photos.save({ item_id: item.id, filename, is_cover: 1 });
  return true;
}
