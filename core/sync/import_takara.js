// Converts a Takara backup ({items, settings, customCats, version}) into the
// Kura schema. Mandatory at launch: no Takara user loses data.
// Pure function: json in -> {collections, items, wishlist} out; the caller
// persists through the DAOs so the oplog stays consistent.
import { uuid } from '../db/dao.js';

// Takara categoryId -> Kura template id
const CAT_MAP = {
  manga: 'tpl_manga',
  books: 'tpl_books',
  tcg: 'tpl_tcg',
  videogames: 'tpl_videogames',
  retrogames: 'tpl_retrogames',
  consoles: 'tpl_consoles',
  comics: 'tpl_comics',
  vinyl: 'tpl_vinyl',
  cd: 'tpl_cd',
  music: 'tpl_cd',
  movies: 'tpl_movies',
  dvd: 'tpl_movies',
  figures: 'tpl_actionfigures',
  actionfigures: 'tpl_actionfigures',
  statues: 'tpl_statues',
  lego: 'tpl_lego',
  modelkits: 'tpl_modelkits',
  gunpla: 'tpl_gunpla',
  coins: 'tpl_coins',
  banknotes: 'tpl_banknotes',
  stamps: 'tpl_stamps',
  watches: 'tpl_watches',
  pens: 'tpl_pens',
  knives: 'tpl_knives',
  sneakers: 'tpl_sneakers',
  clothing: 'tpl_clothing',
  bags: 'tpl_bags',
  perfumes: 'tpl_perfumes',
  wines: 'tpl_wines',
  whisky: 'tpl_whisky',
  tea: 'tpl_tea',
  minerals: 'tpl_minerals',
  fossils: 'tpl_fossils',
  shells: 'tpl_shells',
  vintagetoys: 'tpl_vintagetoys',
  plush: 'tpl_plush',
  amiibo: 'tpl_amiibo',
  funko: 'tpl_funko',
  gadgets: 'tpl_gadgets',
  memorabilia: 'tpl_memorabilia',
  instruments: 'tpl_instruments',
  cameras: 'tpl_cameras',
  retrohardware: 'tpl_retrohardware',
  art: 'tpl_art',
};

// Takara item keys that map to base Kura columns, not custom fields
const BASE_KEYS = new Set([
  'id', 'title', 'name', 'status', 'notes', 'pricePaid', 'priceEstimate',
  'coverUrl', 'categoryId', 'addedAt', 'updatedAt', 'photo', 'photos',
]);

const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export function convertTakaraBackup(backup) {
  if (!backup || !Array.isArray(backup.items)) throw new Error('invalid-takara-backup');

  const collections = new Map(); // templateId -> collection record
  const items = [];
  const wishlist = [];
  const now = Date.now();

  for (const raw of backup.items) {
    const takaraCat = raw.categoryId || 'other';
    const templateId = CAT_MAP[takaraCat] || 'tpl_other';
    const name = raw.title || raw.name || 'Senza nome';

    // one Kura collection per Takara category, created lazily
    if (!collections.has(templateId) && raw.status !== 'wishlist') {
      collections.set(templateId, {
        id: uuid(),
        name: `Takara - ${takaraCat}`,
        category_id: templateId,
        created_at: now,
        updated_at: now,
      });
    }

    // everything non-base becomes a typed custom field value
    const fields = {};
    for (const [k, v] of Object.entries(raw)) {
      if (BASE_KEYS.has(k) || v === '' || v === null || v === undefined) continue;
      fields[k] = v;
    }

    if (raw.status === 'wishlist') {
      wishlist.push({
        id: uuid(),
        category_id: templateId,
        name,
        fields_json: JSON.stringify(fields),
        target_price: num(raw.priceEstimate),
        notes: raw.notes || null,
        created_at: raw.addedAt || now,
        updated_at: raw.updatedAt || now,
      });
    } else {
      items.push({
        id: uuid(),
        collection_id: collections.get(templateId).id,
        name,
        fields_json: JSON.stringify(fields),
        condition: raw.condition || null,
        quantity: num(raw.quantity) || 1,
        purchase_price: num(raw.pricePaid),
        current_value: num(raw.priceEstimate),
        notes: raw.notes || null,
        created_at: raw.addedAt || now,
        updated_at: raw.updatedAt || now,
      });
    }
  }

  return { collections: [...collections.values()], items, wishlist };
}
