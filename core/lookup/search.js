// Online item search ("type a name, get photo + specs"): routes the query to
// free no-key sources by category and returns uniform suggestions:
//   { name, sub, imageUrl, fields }
// Sources: AniList (manga), Google Books + OpenLibrary (comics/books),
// iTunes (music), Scryfall + Pokemon TCG + YGOPRODeck (cards),
// Wikipedia (everything else). Caller downloads imageUrl and prefills the form.
import { platform } from '../../platform/index.js';

const withTimeout = (promise, timeoutMs) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
]);

// Fetch + parse with a hard cap: a slow provider must never hang the search
// (the Pokemon API can take 10s+). platform.net.fetch can't be aborted on
// desktop, so we just stop waiting and let the stray call resolve unheard.
const J = (url, timeoutMs = 8000) => withTimeout((async () => {
  const res = await platform.net.fetch(url);
  if (!res.ok) throw new Error(`search ${res.status}`);
  return JSON.parse(res.text);
})(), timeoutMs);

const graphql = (url, query, variables, timeoutMs = 8000) => withTimeout((async () => {
  const res = await platform.net.fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: { query, variables },
  });
  if (!res.ok) throw new Error(`graphql ${res.status}`);
  return JSON.parse(res.text);
})(), timeoutMs);

// ---- pure mappers (unit-tested) ---------------------------------------------
export const mapOpenLibrary = (json, categoryId) =>
  (json?.docs || []).filter((d) => d?.title).slice(0, 15).map((d) => ({
    name: d.title,
    sub: [d.author_name?.[0], d.first_publish_year].filter(Boolean).join(' · '),
    imageUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
    fields: {
      ...(d.author_name?.[0] ? { author: d.author_name[0] } : {}),
      ...(categoryId === 'tpl_books' && d.first_publish_year ? { year: d.first_publish_year } : {}),
      ...(categoryId === 'tpl_books' && d.isbn?.[0] ? { isbn: d.isbn[0] } : {}),
    },
  }));

export const mapAniList = (node) => {
  if (!node?.title) return null;
  const name = node.title.english || node.title.romaji || node.title.native;
  if (!name) return null;
  const author = node.staff?.nodes?.[0]?.name?.full || '';
  return {
    name,
    sub: [author, node.startDate?.year].filter(Boolean).join(' · '),
    imageUrl: node.coverImage?.large || node.coverImage?.medium || null,
    fields: {
      series: node.title.romaji || name,
      ...(author ? { author } : {}),
      ...(node.volumes ? { total_volumes: node.volumes } : {}),
    },
  };
};

// listPrice/retailPrice from Google Books saleInfo -> our price shape.
// This is the NEW retail price (in-print items only), not a used-market value.
const salePrice = (saleInfo) => {
  const lp = saleInfo?.listPrice || saleInfo?.retailPrice;
  const amt = num(lp?.amount);
  if (!amt) return undefined;
  if (lp.currencyCode === 'EUR') return { eur: amt };
  if (lp.currencyCode === 'USD') return { usd: amt };
  return { amount: amt, cur: lp.currencyCode };
};

// Google Books volume list -> suggestions (rich manga/comic + IT coverage).
export const mapGoogleBooksList = (json, categoryId) =>
  (json?.items || []).slice(0, 15).map((it) => {
    const v = it.volumeInfo || {};
    if (!v.title) return null;
    let img = v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || null;
    if (img) img = img.replace(/^http:/, 'https:').replace(/[?&]edge=curl/, '');
    const year = Number(String(v.publishedDate || '').slice(0, 4)) || null;
    const isbn13 = v.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier;
    return {
      name: v.title + (v.subtitle ? ` - ${v.subtitle}` : ''),
      sub: [v.authors?.[0], year].filter(Boolean).join(' · '),
      imageUrl: img,
      price: salePrice(it.saleInfo),
      fields: {
        ...(v.authors?.[0] ? { author: v.authors[0] } : {}),
        ...(v.publisher ? { publisher: v.publisher } : {}),
        ...(categoryId === 'tpl_books' && year ? { year } : {}),
        ...(categoryId === 'tpl_books' && isbn13 ? { isbn: isbn13 } : {}),
      },
    };
  }).filter(Boolean);

export const mapItunes = (json, kind) =>
  (json?.results || []).slice(0, 15).map((r) => {
    const year = Number(String(r.releaseDate || '').slice(0, 4)) || null;
    const imageUrl = (r.artworkUrl100 || '').replace('100x100', '600x600') || null;
    if (kind === 'movie') {
      return {
        name: r.trackName || r.collectionName || '',
        sub: [r.artistName, year].filter(Boolean).join(' · '),
        imageUrl,
        fields: {
          ...(r.artistName ? { director: r.artistName } : {}),
          ...(year ? { year } : {}),
          ...(r.primaryGenreName ? { genre: r.primaryGenreName } : {}),
        },
      };
    }
    return {
      name: [r.artistName, r.collectionName].filter(Boolean).join(' - '),
      sub: [r.primaryGenreName, year].filter(Boolean).join(' · '),
      imageUrl,
      fields: {
        ...(r.artistName ? { artist: r.artistName } : {}),
        ...(r.collectionName ? { album: r.collectionName } : {}),
        ...(year ? { year } : {}),
      },
    };
  }).filter((s) => s.name);

// TCG APIs carry live market prices for free. Normalize to { eur, usd, foilEur,
// foilUsd } - numbers only, nulls dropped. These are ~Near Mint market values.
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const price = (obj) => {
  const p = {};
  for (const [k, v] of Object.entries(obj)) { const n = num(v); if (n) p[k] = n; }
  return Object.keys(p).length ? p : undefined;
};

const SCRYFALL_RARITY = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Ultra Rare' };
export const mapScryfall = (json) =>
  (json?.data || []).slice(0, 8).map((c) => ({
    name: c.name,
    sub: ['Magic', c.set_name, c.collector_number ? '#' + c.collector_number : null].filter(Boolean).join(' · '),
    imageUrl: c.image_uris?.normal || c.card_faces?.[0]?.image_uris?.normal || null,
    price: price({ eur: c.prices?.eur, usd: c.prices?.usd, foilEur: c.prices?.eur_foil, foilUsd: c.prices?.usd_foil }),
    fields: {
      game: 'Magic: The Gathering',
      ...(c.set_name ? { set: c.set_name } : {}),
      ...(c.collector_number ? { card_number: c.collector_number } : {}),
      ...(SCRYFALL_RARITY[c.rarity] ? { rarity: SCRYFALL_RARITY[c.rarity] } : {}),
    },
  }));

export const mapPokemonTcg = (json) =>
  (json?.data || []).slice(0, 8).map((c) => {
    const cm = c.cardmarket?.prices || {};
    const tcg = Object.values(c.tcgplayer?.prices || {})[0] || {};
    return {
      name: c.name,
      sub: ['Pokémon', c.set?.name, c.number ? '#' + c.number : null].filter(Boolean).join(' · '),
      imageUrl: c.images?.large || c.images?.small || null,
      price: price({ eur: cm.averageSellPrice ?? cm.trendPrice, usd: tcg.market ?? tcg.mid }),
      fields: {
        game: 'Pokemon',
        ...(c.set?.name ? { set: c.set.name } : {}),
        ...(c.number ? { card_number: c.number } : {}),
        ...(c.rarity ? { rarity: c.rarity } : {}),
      },
    };
  });

export const mapYgo = (json) =>
  (json?.data || []).slice(0, 8).map((c) => {
    const cp = c.card_prices?.[0] || {};
    return {
      name: c.name,
      sub: ['Yu-Gi-Oh!', c.card_sets?.[0]?.set_name].filter(Boolean).join(' · '),
      imageUrl: c.card_images?.[0]?.image_url || null,
      price: price({ eur: cp.cardmarket_price, usd: cp.tcgplayer_price }),
      fields: {
        game: 'Yu-Gi-Oh!',
        ...(c.card_sets?.[0]?.set_name ? { set: c.card_sets[0].set_name } : {}),
        ...(c.card_sets?.[0]?.set_code ? { card_number: c.card_sets[0].set_code } : {}),
      },
    };
  });

// Pick the value to prefill (item currency preferred, else the other), and a
// short label for the search row ("€12.50 · $14  ·  Foil €30").
export const valueInCurrency = (p, currency = 'EUR') => {
  if (!p) return null;
  if (currency === 'USD') return p.usd ?? p.eur ?? p.amount ?? null;
  return p.eur ?? p.amount ?? p.usd ?? null; // EUR & others prefer the EUR/local market
};
export const formatPrice = (p) => {
  if (!p) return '';
  const parts = [];
  if (p.eur) parts.push('€' + p.eur.toFixed(2));
  if (p.usd) parts.push('$' + p.usd.toFixed(2));
  if (p.amount && p.cur) parts.push(`${p.amount.toFixed(2)} ${p.cur}`);
  const foil = p.foilEur || p.foilUsd;
  let out = parts.join(' · ');
  if (foil) out += `  ·  Foil ${p.foilEur ? '€' + p.foilEur.toFixed(2) : '$' + p.foilUsd.toFixed(2)}`;
  return out;
};

// year + director from a Wikipedia description ("film del 2014 diretto da...",
// "2014 film directed by ..."). Best-effort, used for tpl_movies.
export const extractMovieFields = (desc = '') => {
  const f = {};
  const y = /\b(19|20)\d{2}\b/.exec(desc);
  if (y) f.year = Number(y[0]);
  const dir = /(?:diretto da|regia di|directed by|film by)\s+([^,.;()]+)/i.exec(desc);
  if (dir) f.director = dir[1].trim();
  return f;
};

export const mapWikipedia = (json) =>
  (json?.pages || []).filter((p) => p?.title).slice(0, 15).map((p) => {
    let imageUrl = p.thumbnail?.url || null;
    if (imageUrl) {
      if (imageUrl.startsWith('//')) imageUrl = 'https:' + imageUrl;
      imageUrl = imageUrl.replace(/\/(\d{2,3})px-/, '/440px-');
    }
    return { name: p.title, sub: p.description || '', imageUrl, fields: {} };
  });

// AniList: one request covers both a title match (Page.media) and an author
// match (Staff.staffMedia). staffMedia is paginated, so a prolific author's
// catalog spans several pages - we walk them until exhausted (capped).
const ANI_NODE = 'id title{romaji english native} coverImage{large medium} volumes startDate{year} staff(perPage:1){nodes{name{full}}}';
const ANILIST_QUERY = `query($s:String,$p:Int){
  Page(perPage:12){media(search:$s,type:MANGA){${ANI_NODE}}}
  Staff(search:$s){staffMedia(page:$p,perPage:50,type:MANGA,sort:POPULARITY_DESC){pageInfo{hasNextPage} nodes{${ANI_NODE}}}}
}`;
const ANILIST_STAFF_PAGE = `query($s:String,$p:Int){
  Staff(search:$s){staffMedia(page:$p,perPage:50,type:MANGA,sort:POPULARITY_DESC){pageInfo{hasNextPage} nodes{${ANI_NODE}}}}
}`;
const ANILIST_MAX_PAGES = 5; // up to ~250 author works, plenty for anyone

async function searchAniList(term) {
  const first = await graphql('https://graphql.anilist.co', ANILIST_QUERY, { s: term, p: 1 });
  const nodes = [...(first?.data?.Page?.media || [])];
  let sm = first?.data?.Staff?.staffMedia;
  if (sm) nodes.push(...(sm.nodes || []));
  let page = 1;
  while (sm?.pageInfo?.hasNextPage && page < ANILIST_MAX_PAGES) {
    page++;
    const more = await graphql('https://graphql.anilist.co', ANILIST_STAFF_PAGE, { s: term, p: page })
      .catch(() => null);
    sm = more?.data?.Staff?.staffMedia;
    if (!sm) break;
    nodes.push(...(sm.nodes || []));
  }
  const seen = new Set();
  const out = [];
  for (const node of nodes) {
    if (!node || seen.has(node.id)) continue;
    seen.add(node.id);
    const s = mapAniList(node);
    if (s) out.push(s);
  }
  return out;
}

const dedupByName = (lists) => {
  const seen = new Set();
  const out = [];
  for (const s of [].concat(...lists)) {
    const k = (s.name || '').toLowerCase().trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
};

// ---- orchestrator -----------------------------------------------------------
const OL_FIELDS = 'title,author_name,first_publish_year,cover_i,isbn';
const olUrl = (q) => `https://openlibrary.org/search.json?q=${q}&fields=${OL_FIELDS}&limit=20`;
// author-specific queries surface a full bibliography (the plain search misses works)
const olAuthorUrl = (term) => `https://openlibrary.org/search.json?author=${encodeURIComponent(term)}&fields=${OL_FIELDS}&limit=25`;
const gbUrl = (qExpr, country) => `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(qExpr)}&maxResults=20&printType=books&country=${country}`;

// Encyclopedic sources (Wikipedia) index the SUBJECT, not the merch line, so
// "Goku Figuarts" finds nothing while "Goku" finds the character. Strip the
// common toy/figure product-line words so generic searches still land.
const MERCH_NOISE = /\b(figuarts?|s\.?h\.?\s*figuarts?|nendoroid|nendo|figma|funko|pop!?|amiibo|revoltech|mafex|kotobukiya|banpresto|bandai|good\s*smile|hot\s*toys|prime\s*1|statue|figure|figurine|action\s*figure)\b/gi;
export function stripMerchNoise(term) {
  const cleaned = String(term || '').replace(MERCH_NOISE, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || String(term || '').trim();
}

export async function searchOnline({ query, categoryId, locale = 'en' }) {
  const term = String(query || '').trim();
  if (!term) return [];
  const q = encodeURIComponent(term);
  const wiki = (lang, limit = 12) =>
    J(`https://${lang}.wikipedia.org/w/rest.php/v1/search/page?q=${q}&limit=${limit}`).then(mapWikipedia);
  try {
    const country = String(locale).toLowerCase().startsWith('it') ? 'IT' : 'US';
    // Manga: AniList (whole author catalog, series, covers) first, then Google
    // Books - both a plain and an inauthor: query - for priced volumes.
    if (categoryId === 'tpl_manga') {
      const [ani, gb, gbAuthor] = await Promise.all([
        searchAniList(term).catch(() => []),
        J(gbUrl(term, country)).then((j) => mapGoogleBooksList(j, categoryId)).catch(() => []),
        J(gbUrl(`inauthor:"${term}"`, country)).then((j) => mapGoogleBooksList(j, categoryId)).catch(() => []),
      ]);
      let hits = dedupByName([ani, gb, gbAuthor]);
      if (hits.length < 5) {
        const ol = await J(olUrl(q)).then((j) => mapOpenLibrary(j, categoryId)).catch(() => []);
        hits = dedupByName([hits, ol]);
      }
      return hits.slice(0, 80);
    }
    // Comics & books: plain + author queries on both Google Books and
    // OpenLibrary, so an author search returns the full bibliography.
    if (categoryId === 'tpl_comics' || categoryId === 'tpl_books') {
      const [gb, gbAuthor, ol, olAuthor] = await Promise.all([
        J(gbUrl(term, country)).then((j) => mapGoogleBooksList(j, categoryId)).catch(() => []),
        J(gbUrl(`inauthor:"${term}"`, country)).then((j) => mapGoogleBooksList(j, categoryId)).catch(() => []),
        J(olUrl(q)).then((j) => mapOpenLibrary(j, categoryId)).catch(() => []),
        J(olAuthorUrl(term)).then((j) => mapOpenLibrary(j, categoryId)).catch(() => []),
      ]);
      return dedupByName([gb, gbAuthor, ol, olAuthor]).slice(0, 60);
    }
    // NOTE: the iTunes Search API no longer returns movies (store dismissed),
    // so films go through Wikipedia with year/director extracted from the blurb.
    if (categoryId === 'tpl_movies') {
      const lang = String(locale).toLowerCase().startsWith('it') ? 'it' : 'en';
      const hits = await wiki(lang);
      return hits.map((h) => ({ ...h, fields: extractMovieFields(h.sub) }));
    }
    if (categoryId === 'tpl_vinyl' || categoryId === 'tpl_cd') {
      return mapItunes(await J(`https://itunes.apple.com/search?term=${q}&media=music&entity=album&limit=15`), 'album');
    }
    if (categoryId === 'tpl_tcg') {
      // Pokemon Lucene: no quotes around the wildcard (that returns HTTP 400),
      // spaces become wildcards so "charizard ex" -> name:charizard*ex*
      const pkTerm = term.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, '*');
      const [poke, magic, ygo] = await Promise.all([
        J(`https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(`name:${pkTerm}*`)}&pageSize=12&orderBy=-set.releaseDate`)
          .then(mapPokemonTcg).catch(() => []),
        J(`https://api.scryfall.com/cards/search?q=${q}`).then(mapScryfall).catch(() => []),
        J(`https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${q}`).then(mapYgo).catch(() => []),
      ]);
      const out = []; // interleave so every game surfaces near the top
      for (let i = 0; i < 12; i++) for (const list of [poke, magic, ygo]) if (list[i]) out.push(list[i]);
      return out.slice(0, 18);
    }
    // generic fallback: Wikipedia in the app language, then English.
    // Retry with product-line words stripped when the raw query finds little.
    const lang = String(locale).toLowerCase().startsWith('it') ? 'it' : 'en';
    const wikiFor = (t, l) =>
      J(`https://${l}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(t)}&limit=12`)
        .then(mapWikipedia).catch(() => []);
    let hits = await wikiFor(term, lang);
    const stripped = stripMerchNoise(term);
    if (hits.length < 5 && stripped !== term) hits = await wikiFor(stripped, lang);
    if (hits.length < 5 && lang !== 'en') {
      const en = await wikiFor(stripped, 'en');
      const seen = new Set(hits.map((h) => h.name.toLowerCase()));
      hits = hits.concat(en.filter((h) => !seen.has(h.name.toLowerCase())));
    }
    return hits;
  } catch {
    return [];
  }
}

export { cachedImageB64 as downloadImage } from '../cache/images.js';
