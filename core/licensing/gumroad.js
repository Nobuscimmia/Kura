// Online validation of a Gumroad license key (soft limit: 3 devices via uses).
const PRODUCT_ID = 'kura';                 // set the real product_id before launch
const ENDPOINT = 'https://api.gumroad.com/v2/licenses/verify';
const MAX_USES = 3;

export async function verifyGumroad(key) {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ product_id: PRODUCT_ID, license_key: key, increment_uses_count: 'true' }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data.success) return false;
    if (data.purchase?.refunded || data.purchase?.chargebacked) return false;
    if ((data.uses || 0) > MAX_USES) return false;
    return true;
  } catch {
    return false; // offline: only the offline-format key unlocks without net
  }
}
