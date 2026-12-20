// Online search mappers (pure: sample JSON in -> uniform suggestions out).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapOpenLibrary, mapItunes, mapScryfall, mapPokemonTcg, mapYgo, mapWikipedia, extractMovieFields, stripMerchNoise, mapAniList, mapGoogleBooksList, formatPrice, valueInCurrency }
  from '../lookup/search.js';

test('OpenLibrary mapper: author/year/isbn only where the category has them', () => {
  const json = { docs: [
    { title: 'One Piece Vol. 3', author_name: ['Eiichiro Oda'], first_publish_year: 1998, cover_i: 42, isbn: ['9781234567890'] },
    { noTitle: true },
  ] };
  const manga = mapOpenLibrary(json, 'tpl_manga');
  assert.equal(manga.length, 1);
  assert.equal(manga[0].name, 'One Piece Vol. 3');
  assert.equal(manga[0].fields.author, 'Eiichiro Oda');
  assert.equal(manga[0].fields.isbn, undefined); // manga template has no isbn field
  assert.match(manga[0].imageUrl, /covers\.openlibrary\.org\/b\/id\/42-L/);
  const books = mapOpenLibrary(json, 'tpl_books');
  assert.equal(books[0].fields.isbn, '9781234567890');
  assert.equal(books[0].fields.year, 1998);
});

test('AniList mapper: series/author/total_volumes from a manga node', () => {
  const s = mapAniList({
    id: 30002, title: { romaji: 'Berserk', english: 'Berserk', native: 'ベルセルク' },
    coverImage: { large: 'https://s4.anilist.co/x.jpg' }, volumes: 41,
    startDate: { year: 1989 }, staff: { nodes: [{ name: { full: 'Kentaro Miura' } }] },
  });
  assert.equal(s.name, 'Berserk');
  assert.equal(s.sub, 'Kentaro Miura · 1989');
  assert.deepEqual(s.fields, { series: 'Berserk', author: 'Kentaro Miura', total_volumes: 41 });
  assert.equal(mapAniList({ id: 1 }), null); // no title -> dropped
});

test('Google Books list mapper: comics get author/publisher, books also isbn/year', () => {
  const json = { items: [{ volumeInfo: {
    title: 'Rat-Man Collection', subtitle: 'Vol. 1', authors: ['Leo Ortolani'],
    publisher: 'Panini', publishedDate: '2010-05',
    imageLinks: { thumbnail: 'http://books.google.com/x?edge=curl' },
    industryIdentifiers: [{ type: 'ISBN_13', identifier: '9788899999999' }],
  } }, { volumeInfo: { noTitle: true } }] };
  const comic = mapGoogleBooksList(json, 'tpl_comics')[0];
  assert.equal(comic.name, 'Rat-Man Collection - Vol. 1');
  assert.deepEqual(comic.fields, { author: 'Leo Ortolani', publisher: 'Panini' });
  assert.match(comic.imageUrl, /^https:/);
  assert.ok(!comic.imageUrl.includes('edge=curl'));
  const book = mapGoogleBooksList(json, 'tpl_books')[0];
  assert.equal(book.fields.year, 2010);
  assert.equal(book.fields.isbn, '9788899999999');
});

test('Google Books retail price read from saleInfo (list or retail, any currency)', () => {
  const eur = mapGoogleBooksList({ items: [{ volumeInfo: { title: 'A' },
    saleInfo: { listPrice: { amount: 12.9, currencyCode: 'EUR' } } }] }, 'tpl_comics')[0];
  assert.deepEqual(eur.price, { eur: 12.9 });
  assert.equal(valueInCurrency(eur.price, 'EUR'), 12.9);

  const gbp = mapGoogleBooksList({ items: [{ volumeInfo: { title: 'B' },
    saleInfo: { retailPrice: { amount: 8.5, currencyCode: 'GBP' } } }] }, 'tpl_books')[0];
  assert.deepEqual(gbp.price, { amount: 8.5, cur: 'GBP' });
  assert.match(formatPrice(gbp.price), /8\.50 GBP/);
  assert.equal(valueInCurrency(gbp.price, 'EUR'), 8.5); // used as the value

  const free = mapGoogleBooksList({ items: [{ volumeInfo: { title: 'C' },
    saleInfo: { saleability: 'NOT_FOR_SALE' } }] }, 'tpl_comics')[0];
  assert.equal(free.price, undefined);
});

test('iTunes mapper: movie vs album shapes', () => {
  const movie = mapItunes({ results: [{
    trackName: 'Interstellar', artistName: 'Christopher Nolan',
    releaseDate: '2014-11-06T08:00:00Z', primaryGenreName: 'Sci-Fi',
    artworkUrl100: 'https://x/100x100bb.jpg',
  }] }, 'movie')[0];
  assert.equal(movie.name, 'Interstellar');
  assert.deepEqual(movie.fields, { director: 'Christopher Nolan', year: 2014, genre: 'Sci-Fi' });
  assert.match(movie.imageUrl, /600x600/);

  const album = mapItunes({ results: [{
    artistName: 'Daft Punk', collectionName: 'Discovery', releaseDate: '2001-03-12',
  }] }, 'album')[0];
  assert.equal(album.name, 'Daft Punk - Discovery');
  assert.deepEqual(album.fields, { artist: 'Daft Punk', album: 'Discovery', year: 2001 });
});

test('card mappers: game/set/number fields, rarity translated for Magic', () => {
  const m = mapScryfall({ data: [{ name: 'Black Lotus', set_name: 'Alpha', collector_number: '232', rarity: 'mythic', image_uris: { normal: 'https://cards.scryfall.io/x.jpg' } }] })[0];
  assert.equal(m.fields.game, 'Magic: The Gathering');
  assert.equal(m.fields.rarity, 'Ultra Rare');
  assert.equal(m.fields.card_number, '232');

  const p = mapPokemonTcg({ data: [{ name: 'Charizard', number: '4', rarity: 'Holo Rare', set: { name: 'Base Set' }, images: { large: 'https://images.pokemontcg.io/x.png' } }] })[0];
  assert.equal(p.fields.game, 'Pokemon');
  assert.equal(p.fields.set, 'Base Set');

  const y = mapYgo({ data: [{ name: 'Dark Magician', card_sets: [{ set_name: 'Legend of Blue Eyes', set_code: 'LOB-005' }], card_images: [{ image_url: 'https://images.ygoprodeck.com/x.jpg' }] }] })[0];
  assert.equal(y.fields.game, 'Yu-Gi-Oh!');
  assert.equal(y.fields.card_number, 'LOB-005');
});

test('card mappers: free market prices normalized to eur/usd (+ foil for Magic)', () => {
  const m = mapScryfall({ data: [{ name: 'Sol Ring', prices: { eur: '2.50', usd: '3.10', eur_foil: '9.00', usd_foil: null } }] })[0];
  assert.deepEqual(m.price, { eur: 2.5, usd: 3.1, foilEur: 9 });

  const p = mapPokemonTcg({ data: [{ name: 'Charizard', cardmarket: { prices: { averageSellPrice: 643.27 } }, tcgplayer: { prices: { holofoil: { market: 500.5 } } } }] })[0];
  assert.deepEqual(p.price, { eur: 643.27, usd: 500.5 });

  const y = mapYgo({ data: [{ name: 'Dark Magician', card_prices: [{ cardmarket_price: '0.02', tcgplayer_price: '0.26' }] }] })[0];
  assert.deepEqual(y.price, { eur: 0.02, usd: 0.26 });

  // no price data -> undefined, never a zero
  const none = mapScryfall({ data: [{ name: 'X', prices: { eur: null, usd: '0' } }] })[0];
  assert.equal(none.price, undefined);
});

test('price prefill picks the item currency and formats both', () => {
  const p = { eur: 12.5, usd: 14, foilEur: 30 };
  assert.equal(valueInCurrency(p, 'EUR'), 12.5);
  assert.equal(valueInCurrency(p, 'USD'), 14);
  assert.equal(valueInCurrency({ usd: 5 }, 'EUR'), 5); // fall back to usd
  assert.equal(valueInCurrency(null, 'EUR'), null);
  assert.match(formatPrice(p), /€12\.50/);
  assert.match(formatPrice(p), /Foil €30/);
  assert.equal(formatPrice(undefined), '');
});

test('merch product-line words stripped so the subject stays searchable', () => {
  assert.equal(stripMerchNoise('Goku Figuarts'), 'Goku');
  assert.equal(stripMerchNoise('Batman Funko Pop'), 'Batman');
  assert.equal(stripMerchNoise('Nendoroid Hatsune Miku'), 'Hatsune Miku');
  assert.equal(stripMerchNoise('Iron Man statue'), 'Iron Man');
  assert.equal(stripMerchNoise('Zelda'), 'Zelda'); // nothing to strip
  assert.equal(stripMerchNoise('Figuarts'), 'Figuarts'); // don't blank it out
});

test('movie fields extracted from Wikipedia blurbs (it + en)', () => {
  assert.deepEqual(extractMovieFields('film del 2014 diretto da Christopher Nolan'),
    { year: 2014, director: 'Christopher Nolan' });
  assert.deepEqual(extractMovieFields('2010 science fiction film directed by Christopher Nolan'),
    { year: 2010, director: 'Christopher Nolan' });
  assert.deepEqual(extractMovieFields('serie televisiva anime'), {});
});

test('Wikipedia mapper: protocol-relative thumbs upgraded and upscaled', () => {
  const w = mapWikipedia({ pages: [{
    title: 'Gundam RX-78-2', description: 'Mobile suit',
    thumbnail: { url: '//upload.wikimedia.org/wikipedia/en/thumb/a/b/60px-Gundam.jpg' },
  }] })[0];
  assert.equal(w.name, 'Gundam RX-78-2');
  assert.match(w.imageUrl, /^https:\/\/upload\.wikimedia\.org/);
  assert.match(w.imageUrl, /440px-/);
  assert.deepEqual(w.fields, {});
});
