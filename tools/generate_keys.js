// Generates offline Pro keys: node tools/generate_keys.js [count] [months]
//   count  : how many keys (default 5)
//   months : license duration; omit or 0 = perpetual key
// Uses the same HMAC scheme/helpers as core/licensing/hmac.js.
import crypto from 'node:crypto';
import { encodeExpiryBlock, KEY_ALPHABET, loadSecret } from '../core/licensing/hmac.js';

const SECRET = await loadSecret();
if (!SECRET) {
  console.error('Missing core/licensing/secret.local.js (see secret.example.js).');
  process.exit(1);
}

const block = () =>
  Array.from(crypto.randomBytes(4)).map((b) => KEY_ALPHABET[b % KEY_ALPHABET.length]).join('');

const sign = (base) =>
  crypto.createHmac('sha256', SECRET).update(base).digest('hex').slice(0, 4).toUpperCase();

const count = Number(process.argv[2] || 5);
const months = Number(process.argv[3] || 0);

let expiryBlock = null;
if (months > 0) {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + months);
  expiryBlock = encodeExpiryBlock(d.getTime());
  console.log(`# valid until ${d.toISOString().slice(0, 10)} (${months} months)`);
}

for (let i = 0; i < count; i++) {
  const base = expiryBlock
    ? `KURA-${block()}-${block()}-${expiryBlock}`
    : `KURA-${block()}-${block()}`;
  console.log(`${base}-${sign(base)}`);
}
