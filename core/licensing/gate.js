// Free/Pro gating. One Gumroad license = Pro on both platforms.
// Key format: KURA-XXXX-XXXX-XXXX (offline HMAC check) or a Gumroad key
// validated online. The license never travels through sync.
import { platform } from '../../platform/index.js';
import { checkKey } from './hmac.js';
import { verifyGumroad } from './gumroad.js';

export const FREE_LIMITS = { collections: 3, items: 100 };

let _pro = null;
let _expiresAt = null; // ms, null = perpetual/gumroad

export async function initLicense() {
  const info = await platform.device.info().catch(() => null);
  if (info?.devPro) { _pro = true; return true; } // dev builds only
  const stored = await platform.secure.get('license_key');
  const chk = stored ? await checkKey(stored) : { valid: false };
  _pro = chk.valid && !chk.expired;
  _expiresAt = _pro ? chk.expiresAt : null;
  return _pro;
}

export function isPro() { return !!_pro; }

// expiry of the active offline key (ms) or null if perpetual / not pro
export function licenseExpiry() { return _pro ? _expiresAt : null; }

// true | 'expired' | false
export async function activate(key) {
  const clean = (key || '').trim().toUpperCase();
  const chk = await checkKey(clean);
  if (chk.valid && chk.expired) return 'expired';
  if (!chk.valid) {
    if (!(await verifyGumroad(key.trim()))) return false;
    await platform.secure.set('license_key', key.trim());
    _pro = true; _expiresAt = null;
    return true;
  }
  await platform.secure.set('license_key', clean);
  _pro = true;
  _expiresAt = chk.expiresAt;
  return true;
}

export async function deactivate() {
  await platform.secure.remove('license_key');
  _pro = false;
  _expiresAt = null;
}

// returns null if allowed, otherwise the i18n key + vars of the block reason
export function checkLimit(kind, currentCount) {
  if (_pro) return null;
  if (kind === 'collections' && currentCount >= FREE_LIMITS.collections)
    return { key: 'pro.limit_collections', vars: { n: FREE_LIMITS.collections } };
  if (kind === 'items' && currentCount >= FREE_LIMITS.items)
    return { key: 'pro.limit_items', vars: { n: FREE_LIMITS.items } };
  return null;
}
