// Auto-cover lookup: source order (OpenLibrary ISBN -> OpenLibrary search ->
// Google Books), placeholder rejection, thumbnail URL cleanup.
import test from 'node:test';
import assert from 'node:assert/strict';

const BIG = 'A'.repeat(5000); // plausible image body (b64)
const calls = [];
let olIsbnBody = BIG;
let olSearchDocs = [];

globalThis.window = {
  kuraNative: {
    invoke: async (channel, payload) => {
      if (channel === 'imgcache:get') return null;   // always a cache miss in these tests
      if (channel === 'imgcache:put') return true;
      if (channel !== 'net:fetch') throw new Error('unexpected ' + channel);
      calls.push(payload.url);
      if (payload.url.includes('covers.openlibrary.org/b/isbn/')) {
        return olIsbnBody
          ? { status: 200, ok: true, b64: olIsbnBody }
          : { status: 404, ok: false, b64: null };
      }
      if (payload.url.includes('covers.openlibrary.org/b/id/')) {
        return { status: 200, ok: true, b64: BIG };
      }
      if (payload.url.includes('openlibrary.org/search.json')) {
        return { status: 200, ok: true, text: JSON.stringify({ docs: olSearchDocs }) };
      }
      if (payload.url.includes('googleapis.com/books')) {
        return {
          status: 200, ok: true,
          text: JSON.stringify({ items: [
            { volumeInfo: {} }, // no image: skipped
            { volumeInfo: { imageLinks: { thumbnail: 'http://books.google.com/books/content?id=x&zoom=1&edge=curl' } } },
          ] }),
        };
      }
      if (payload.url.includes('books.google.com')) {
        return { status: 200, ok: true, b64: BIG };
      }
      throw new Error('unexpected url ' + payload.url);
    },
  },
};

const { findCoverB64, coverQuery, COVER_CATEGORIES } = await import('../lookup/cover.js');

test('ISBN goes straight to the OpenLibrary cover', async () => {
  calls.length = 0;
  const b64 = await findCoverB64({ name: 'One Piece Vol. 1', fields: { isbn: '978-88-828-3695-4' } });
  assert.equal(b64, BIG);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /covers\.openlibrary\.org\/b\/isbn\/9788882836954-L/);
});

test('name search uses OpenLibrary search first', async () => {
  calls.length = 0;
  olSearchDocs = [{ title: 'no cover' }, { title: 'One Piece Vol. 12', cover_i: 777 }];
  const b64 = await findCoverB64({ name: 'One Piece Vol. 12', fields: {} });
  assert.equal(b64, BIG);
  assert.match(calls[0], /openlibrary\.org\/search\.json\?q=One%20Piece%20Vol\.%2012/);
  assert.match(calls[1], /covers\.openlibrary\.org\/b\/id\/777-L/);
});

test('placeholder + empty search fall back to Google Books, thumbnail cleaned', async () => {
  calls.length = 0;
  olIsbnBody = 'tiny'; // too small: rejected as placeholder
  olSearchDocs = [];
  const b64 = await findCoverB64({ name: 'Berserk Vol. 3', fields: { isbn: '9788882836954' } });
  assert.equal(b64, BIG);
  const thumb = calls.find((u) => u.includes('books.google.com'));
  assert.match(thumb, /^https:/);
  assert.ok(!thumb.includes('edge=curl'));
  olIsbnBody = BIG;
});

test('cover categories and query builder', () => {
  assert.ok(COVER_CATEGORIES.has('tpl_manga'));
  assert.ok(COVER_CATEGORIES.has('tpl_books'));
  assert.ok(!COVER_CATEGORIES.has('tpl_tcg'));
  assert.equal(coverQuery('X', { isbn: '88-8283-695-4' }), 'isbn:8882836954');
  assert.equal(coverQuery('  Naruto Vol. 5 ', {}), 'Naruto Vol. 5');
});
