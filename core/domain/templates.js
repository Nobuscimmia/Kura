// 40+ category templates. Field labels resolve through i18n (label = key in locales).
// Types: text, number, select, multiselect, date, bool, rating, currency, url.
// Seeded into the categories table on first run; users can hide fields, add
// custom fields to a template, or build custom categories from scratch (Pro).

const f = (key, type, opts = {}) => ({ key, type, label_key: `field.${opts.label || key}`, ...opts });

const YEAR = f('year', 'number');
const BRAND = f('brand', 'text');
const EDITION = f('edition', 'text');
const CONDITION_NOTES = f('condition_notes', 'text');
const COUNTRY = f('country', 'text');
const SIGNED = f('signed', 'bool');
const RATING = f('rating', 'rating');

export const TEMPLATES = [
  { id: 'tpl_tcg', icon: '🎴', color: '#8a5cb4', tcg: 1, fields: [
    f('game', 'select', { options: ['Pokemon', 'Magic: The Gathering', 'Yu-Gi-Oh!', 'One Piece', 'Dragon Ball Super', 'Lorcana', 'Altro'], filterable: true }),
    f('set', 'text', { filterable: true }),
    f('card_number', 'text'),
    f('rarity', 'select', { options: ['Common', 'Uncommon', 'Rare', 'Holo Rare', 'Ultra Rare', 'Secret Rare', 'Full Art', 'Promo'], filterable: true }),
    f('language', 'select', { options: ['IT', 'EN', 'JP', 'FR', 'DE', 'ES', 'Altro'], filterable: true }),
    f('grading', 'text'),
    f('first_edition', 'bool'),
  ]},
  { id: 'tpl_videogames', icon: '🎮', color: '#4a8fa8', fields: [
    f('platform', 'select', { options: ['PC', 'PS5', 'PS4', 'Xbox Series', 'Switch', 'Switch 2', 'Steam Deck', 'Altro'], filterable: true }),
    f('genre', 'text', { filterable: true }),
    f('region', 'select', { options: ['PAL', 'NTSC-U', 'NTSC-J', 'Region free'] }),
    f('complete_in_box', 'bool'),
    YEAR, EDITION, RATING,
  ]},
  { id: 'tpl_retrogames', icon: '👾', color: '#b45c8a', fields: [
    f('platform', 'select', { options: ['NES', 'SNES', 'N64', 'GameCube', 'Game Boy', 'GBA', 'DS', 'PS1', 'PS2', 'PS3', 'Xbox', 'Mega Drive', 'Saturn', 'Dreamcast', 'Atari', 'Amiga', 'Altro'], filterable: true }),
    f('region', 'select', { options: ['PAL', 'NTSC-U', 'NTSC-J'], filterable: true }),
    f('complete_in_box', 'bool'),
    f('manual_included', 'bool'),
    YEAR, CONDITION_NOTES,
  ]},
  { id: 'tpl_consoles', icon: '🕹️', color: '#5c8ab4', fields: [
    BRAND, f('model', 'text'), f('serial_number', 'text'),
    f('modded', 'bool'), f('working', 'bool'), YEAR, CONDITION_NOTES,
  ]},
  { id: 'tpl_manga', icon: '📖', color: '#c9a040', fields: [
    f('series', 'text', { filterable: true }),
    f('author', 'text', { filterable: true }),
    f('publisher', 'text', { filterable: true }),
    f('volume', 'number'),
    f('total_volumes', 'number'),
    EDITION, f('language', 'select', { options: ['IT', 'EN', 'JP', 'Altro'] }),
  ]},
  { id: 'tpl_comics', icon: '💥', color: '#b4664a', fields: [
    f('series', 'text', { filterable: true }),
    f('author', 'text'),
    f('publisher', 'text', { filterable: true }),
    f('issue_number', 'number'),
    f('variant', 'text'),
    f('grading', 'text'), YEAR, SIGNED,
  ]},
  { id: 'tpl_books', icon: '📚', color: '#4a8fa8', fields: [
    f('author', 'text', { filterable: true }),
    f('publisher', 'text'),
    f('isbn', 'text'),
    f('genre', 'text', { filterable: true }),
    f('first_edition', 'bool'), YEAR, SIGNED, RATING,
  ]},
  { id: 'tpl_vinyl', icon: '💿', color: '#8a5cb4', fields: [
    f('artist', 'text', { filterable: true }),
    f('album', 'text'),
    f('music_label', 'text'),
    f('pressing', 'text'),
    f('rpm', 'select', { options: ['33', '45', '78'] }),
    f('vinyl_color', 'text'), YEAR, RATING,
  ]},
  { id: 'tpl_cd', icon: '💽', color: '#5cb4a0', fields: [
    f('artist', 'text', { filterable: true }),
    f('album', 'text'),
    f('music_label', 'text'),
    f('format', 'select', { options: ['CD', 'SACD', 'Box set', 'Singolo', 'Cassetta'] }),
    YEAR, SIGNED,
  ]},
  { id: 'tpl_movies', icon: '🎬', color: '#b4494a', fields: [
    f('director', 'text', { filterable: true }),
    f('format', 'select', { options: ['4K UHD', 'Blu-ray', 'DVD', 'VHS', 'LaserDisc'], filterable: true }),
    f('genre', 'text', { filterable: true }),
    f('steelbook', 'bool'),
    EDITION, YEAR, RATING,
  ]},
  { id: 'tpl_actionfigures', icon: '🦾', color: '#b4664a', fields: [
    f('franchise', 'text', { filterable: true }),
    f('character', 'text', { filterable: true }),
    f('manufacturer', 'text', { filterable: true }),
    f('line', 'text'),
    f('scale', 'text'),
    f('in_box', 'bool'), YEAR,
  ]},
  { id: 'tpl_statues', icon: '🗿', color: '#8a8a5c', fields: [
    f('franchise', 'text', { filterable: true }),
    f('character', 'text'),
    f('manufacturer', 'text', { filterable: true }),
    f('scale', 'text'),
    f('limited_edition', 'text'),
    f('material', 'text'), YEAR,
  ]},
  { id: 'tpl_lego', icon: '🧱', color: '#c94040', fields: [
    f('set_number', 'text', { filterable: true }),
    f('theme', 'text', { filterable: true }),
    f('pieces', 'number'),
    f('minifigures', 'number'),
    f('sealed', 'bool'),
    f('instructions_included', 'bool'),
    f('retired', 'bool'), YEAR,
  ]},
  { id: 'tpl_modelkits', icon: '✈️', color: '#5c8ab4', fields: [
    BRAND, f('scale', 'text', { filterable: true }),
    f('subject', 'text'),
    f('built', 'bool'),
    f('painted', 'bool'), YEAR,
  ]},
  { id: 'tpl_gunpla', icon: '🤖', color: '#4ab475', fields: [
    f('grade', 'select', { options: ['HG', 'RG', 'MG', 'MGEX', 'PG', 'SD', 'EG', 'Altro'], filterable: true }),
    f('scale', 'select', { options: ['1/144', '1/100', '1/60', 'SD'] }),
    f('series', 'text', { filterable: true }),
    f('built', 'bool'),
    f('painted', 'bool'),
    f('p_bandai', 'bool'),
  ]},
  { id: 'tpl_coins', icon: '🪙', color: '#c9a040', fields: [
    COUNTRY, f('denomination', 'text'),
    f('mint', 'text'),
    f('material', 'select', { options: ['Oro', 'Argento', 'Rame', 'Bronzo', 'Nichel', 'Bimetallica', 'Altro'], filterable: true }),
    f('grading', 'text'),
    f('km_number', 'text'), YEAR,
  ]},
  { id: 'tpl_banknotes', icon: '💵', color: '#4ab475', fields: [
    COUNTRY, f('denomination', 'text'),
    f('serial_number', 'text'),
    f('grading', 'text'),
    f('pick_number', 'text'), YEAR,
  ]},
  { id: 'tpl_stamps', icon: '📮', color: '#b4494a', fields: [
    COUNTRY, f('face_value', 'text'),
    f('catalog_number', 'text'),
    f('mint_never_hinged', 'bool'),
    f('cancelled', 'bool'), YEAR,
  ]},
  { id: 'tpl_watches', icon: '⌚', color: '#8a8a5c', fields: [
    BRAND, f('model', 'text', { filterable: true }),
    f('reference', 'text'),
    f('movement', 'select', { options: ['Automatico', 'Manuale', 'Quarzo', 'Solare', 'Smartwatch'], filterable: true }),
    f('case_size', 'text'),
    f('box_papers', 'bool'),
    f('service_date', 'date'), YEAR,
  ]},
  { id: 'tpl_pens', icon: '🖋️', color: '#5c8ab4', fields: [
    BRAND, f('model', 'text'),
    f('pen_type', 'select', { options: ['Stilografica', 'Roller', 'Sfera', 'Matita'] }),
    f('nib', 'select', { options: ['EF', 'F', 'M', 'B', 'Stub', 'Flex', 'Altro'] }),
    f('nib_material', 'text'),
    f('filling_system', 'text'), YEAR,
  ]},
  { id: 'tpl_knives', icon: '🔪', color: '#8a8a8a', fields: [
    BRAND, f('model', 'text'),
    f('blade_steel', 'text'),
    f('blade_length', 'text'),
    f('lock_type', 'text'),
    f('handle_material', 'text'), YEAR,
  ]},
  { id: 'tpl_sneakers', icon: '👟', color: '#b45c8a', fields: [
    BRAND, f('model', 'text', { filterable: true }),
    f('colorway', 'text'),
    f('size_eu', 'text', { filterable: true }),
    f('sku', 'text'),
    f('deadstock', 'bool'),
    f('release_date', 'date'),
  ]},
  { id: 'tpl_clothing', icon: '🧥', color: '#5cb4a0', fields: [
    BRAND, f('garment_type', 'text', { filterable: true }),
    f('size', 'text'),
    f('color', 'text'),
    f('material', 'text'),
    f('season', 'text'), YEAR,
  ]},
  { id: 'tpl_bags', icon: '👜', color: '#c9a040', fields: [
    BRAND, f('model', 'text'),
    f('material', 'text'),
    f('color', 'text'),
    f('serial_number', 'text'),
    f('dustbag_box', 'bool'), YEAR,
  ]},
  { id: 'tpl_perfumes', icon: '🌸', color: '#b45c8a', fields: [
    f('fragrance_house', 'text', { filterable: true }),
    f('concentration', 'select', { options: ['Extrait', 'EDP', 'EDT', 'EDC', 'Altro'], filterable: true }),
    f('volume_ml', 'number'),
    f('fill_level', 'select', { options: ['100%', '75%', '50%', '25%', 'Vuoto'] }),
    f('batch_code', 'text'),
    f('discontinued', 'bool'),
  ]},
  { id: 'tpl_wines', icon: '🍷', color: '#b4494a', fields: [
    f('winery', 'text', { filterable: true }),
    f('vintage_year', 'number', { filterable: true }),
    f('wine_region', 'text', { filterable: true }),
    f('grape', 'text'),
    f('format', 'select', { options: ['0.375L', '0.75L', 'Magnum 1.5L', 'Jeroboam 3L', 'Altro'] }),
    f('drink_by', 'number'),
    f('storage_location', 'text'),
  ]},
  { id: 'tpl_whisky', icon: '🥃', color: '#c9a040', fields: [
    f('distillery', 'text', { filterable: true }),
    f('whisky_region', 'text', { filterable: true }),
    f('age_statement', 'text'),
    f('abv', 'number'),
    f('cask_type', 'text'),
    f('bottled_year', 'number'),
    f('opened', 'bool'),
  ]},
  { id: 'tpl_tea', icon: '🍵', color: '#4ab475', fields: [
    f('tea_type', 'select', { options: ['Verde', 'Nero', 'Oolong', 'Bianco', 'Pu-erh', 'Matcha', 'Tisana', 'Altro'], filterable: true }),
    f('origin', 'text', { filterable: true }),
    f('harvest_year', 'number'),
    f('weight_g', 'number'),
    f('vendor', 'text'),
  ]},
  { id: 'tpl_minerals', icon: '💎', color: '#5cb4a0', fields: [
    f('mineral_species', 'text', { filterable: true }),
    f('locality', 'text', { filterable: true }),
    f('size_cm', 'text'),
    f('weight_g', 'number'),
    f('fluorescent', 'bool'),
  ]},
  { id: 'tpl_fossils', icon: '🦴', color: '#8a8a5c', fields: [
    f('species', 'text', { filterable: true }),
    f('geological_period', 'text', { filterable: true }),
    f('locality', 'text'),
    f('size_cm', 'text'),
    f('preparation', 'text'),
  ]},
  { id: 'tpl_shells', icon: '🐚', color: '#b45c8a', fields: [
    f('species', 'text', { filterable: true }),
    f('family', 'text'),
    f('locality', 'text'),
    f('size_cm', 'text'),
    f('self_collected', 'bool'),
  ]},
  { id: 'tpl_vintagetoys', icon: '🚂', color: '#b4664a', fields: [
    BRAND, f('toy_line', 'text', { filterable: true }),
    f('in_box', 'bool'),
    f('working', 'bool'),
    COUNTRY, YEAR,
  ]},
  { id: 'tpl_plush', icon: '🧸', color: '#b45c8a', fields: [
    f('franchise', 'text', { filterable: true }),
    f('character', 'text'),
    BRAND, f('size_cm', 'text'),
    f('with_tags', 'bool'), YEAR,
  ]},
  { id: 'tpl_amiibo', icon: '🎏', color: '#4a8fa8', fields: [
    f('franchise', 'text', { filterable: true }),
    f('character', 'text', { filterable: true }),
    f('sealed', 'bool'),
    f('region', 'select', { options: ['EU', 'US', 'JP'] }), YEAR,
  ]},
  { id: 'tpl_funko', icon: '🎁', color: '#5c8ab4', fields: [
    f('franchise', 'text', { filterable: true }),
    f('character', 'text', { filterable: true }),
    f('pop_number', 'number'),
    f('exclusive', 'text'),
    f('chase', 'bool'),
    f('vaulted', 'bool'),
    f('in_box', 'bool'),
  ]},
  { id: 'tpl_gadgets', icon: '🔮', color: '#8a5cb4', fields: [
    f('franchise', 'text', { filterable: true }),
    f('gadget_type', 'text'),
    BRAND, f('limited_edition', 'text'), YEAR,
  ]},
  { id: 'tpl_memorabilia', icon: '🎟️', color: '#c9a040', fields: [
    f('event', 'text', { filterable: true }),
    f('memorabilia_type', 'select', { options: ['Biglietto', 'Poster', 'Autografo', 'Programma', 'Maglia', 'Oggetto di scena', 'Altro'], filterable: true }),
    f('event_date', 'date'),
    f('venue', 'text'),
    f('authenticated', 'bool'), SIGNED,
  ]},
  { id: 'tpl_instruments', icon: '🎸', color: '#b4664a', fields: [
    BRAND, f('model', 'text'),
    f('instrument_type', 'text', { filterable: true }),
    f('serial_number', 'text'),
    f('made_in', 'text'),
    f('case_included', 'bool'), YEAR,
  ]},
  { id: 'tpl_cameras', icon: '📷', color: '#5c8ab4', fields: [
    BRAND, f('model', 'text', { filterable: true }),
    f('camera_type', 'select', { options: ['Reflex', 'Mirrorless', 'Telemetro', 'Compatta', 'Istantanea', 'Medio formato', 'Cine', 'Obiettivo'], filterable: true }),
    f('mount', 'text'),
    f('serial_number', 'text'),
    f('working', 'bool'),
    f('film_format', 'text'), YEAR,
  ]},
  { id: 'tpl_retrohardware', icon: '🖥️', color: '#4ab475', fields: [
    BRAND, f('model', 'text', { filterable: true }),
    f('hardware_type', 'select', { options: ['Computer', 'Monitor', 'Periferica', 'Console', 'Calcolatrice', 'Telefono', 'Audio', 'Altro'], filterable: true }),
    f('cpu', 'text'),
    f('ram', 'text'),
    f('working', 'bool'),
    f('recapped', 'bool'), YEAR,
  ]},
  { id: 'tpl_art', icon: '🖼️', color: '#8a5cb4', fields: [
    f('artist', 'text', { filterable: true }),
    f('technique', 'text', { filterable: true }),
    f('dimensions', 'text'),
    f('framed', 'bool'),
    f('certificate', 'bool'),
    f('provenance', 'text'), YEAR, SIGNED,
  ]},
  { id: 'tpl_other', icon: '📦', color: '#8a8a8a', fields: [
    BRAND, f('origin', 'text'), YEAR, CONDITION_NOTES, RATING,
  ]},
];

// name_key -> locales: category.tpl_manga etc.
export const templateNameKey = (id) => `category.${id}`;

export async function seedTemplates(Categories) {
  const existing = new Set((await Categories.all()).map((c) => c.id));
  for (const t of TEMPLATES) {
    if (existing.has(t.id)) continue;
    await Categories.seed({
      id: t.id,
      name: templateNameKey(t.id), // resolved through i18n at render time
      kind: 'template',
      icon: t.icon,
      color: t.color,
      tcg: t.tcg ? 1 : 0,
      fields_json: JSON.stringify(t.fields),
    });
  }
}
