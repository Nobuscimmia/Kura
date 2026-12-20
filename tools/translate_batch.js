// Translation pipeline: finds keys present in it.json/en.json but missing in
// the other locales and emits a per-language TODO file to fill (manually or
// with an LLM pass). Usage: node tools/translate_batch.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'core', 'i18n', 'locales');
const reference = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8'));
const refKeys = Object.keys(reference);

const TARGETS = ['ja', 'es', 'de', 'fr', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'ar', 'hi', 'id', 'vi', 'th', 'ko', 'zh', 'zh-TW', 'sv', 'cs', 'el', 'ro'];

for (const lang of TARGETS) {
  const file = path.join(dir, `${lang}.json`);
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const missing = refKeys.filter((k) => !(k in existing));
  if (!missing.length) { console.log(`${lang}: complete`); continue; }
  const todo = Object.fromEntries(missing.map((k) => [k, reference[k]]));
  fs.writeFileSync(path.join(dir, `${lang}.todo.json`), JSON.stringify(todo, null, 2));
  console.log(`${lang}: ${missing.length} missing keys -> ${lang}.todo.json`);
}
