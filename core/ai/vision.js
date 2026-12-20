// AI photo scanner - identifies a collectible from a photo and pre-fills the
// item form. Provider is pluggable, key belongs to the USER (platform.secure):
//   - gemini : Google AI Studio free tier (default free option)
//   - claude : Anthropic API (premium quality)
// One shared prompt + one defensive JSON parser for both providers.
import { platform } from '../../platform/index.js';

export const PROVIDERS = {
  gemini: {
    label: 'Google Gemini (gratis)',
    keyName: 'gemini_key',
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  claude: {
    label: 'Claude (Anthropic)',
    keyName: 'anthropic_key',
    keyUrl: 'https://platform.claude.com/',
  },
};

export function buildScanPrompt(defs) {
  const fieldLines = (defs || [])
    .map((d) => `- "${d.key}" (${d.type}${d.options ? `, one of: ${d.options.join(' | ')}` : ''})`)
    .join('\n');
  return `You identify collectible items from a photo for a collection tracker.
Look at the image and respond with ONLY a JSON object, no prose, no markdown fences:
{"name": "<item name, specific edition/volume if visible>", "confidence": <0..1>, "fields": { ... }}
"fields" may contain any of these keys (omit the ones you cannot determine):
${fieldLines || '- (no extra fields)'}
Use the same language as the item itself for names. Numbers as numbers, booleans as booleans.`;
}

// Shelf mode (v1.5, Pro): one photo, many items -> array to review with checkboxes.
export function buildShelfPrompt(defs) {
  const fieldLines = (defs || [])
    .map((d) => `- "${d.key}" (${d.type}${d.options ? `, one of: ${d.options.join(' | ')}` : ''})`)
    .join('\n');
  return `You identify collectible items from a photo of a shelf/binder/pile for a collection tracker.
List EVERY distinct item you can identify. Respond with ONLY a JSON array, no prose, no markdown fences:
[{"name": "<item name, specific edition/volume if readable>", "confidence": <0..1>, "fields": { ... }}, ...]
Each "fields" may contain any of these keys (omit unknown ones):
${fieldLines || '- (no extra fields)'}
Use the same language as the items themselves. Skip items too blurry to identify. Max 40 items.`;
}

export function parseShelfResult(text) {
  if (!text) return [];
  const t = String(text).replace(/```json|```/g, '').trim();
  const start = t.indexOf('[');
  const end = t.lastIndexOf(']');
  if (start === -1 || end <= start) {
    const single = parseScanResult(text); // model answered with one object
    return single ? [single] : [];
  }
  try {
    const arr = JSON.parse(t.slice(start, end + 1));
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((o) => o && typeof o.name === 'string' && o.name.trim())
      .map((o) => ({
        name: o.name.trim(),
        confidence: typeof o.confidence === 'number' ? o.confidence : null,
        fields: o.fields && typeof o.fields === 'object' ? o.fields : {},
      }));
  } catch {
    return [];
  }
}

// Defensive parse: strip fences, find the outermost JSON object, validate shape.
export function parseScanResult(text) {
  if (!text) return null;
  let t = String(text).replace(/```json|```/g, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const obj = JSON.parse(t.slice(start, end + 1));
    if (!obj || typeof obj.name !== 'string' || !obj.name.trim()) return null;
    return {
      name: obj.name.trim(),
      confidence: typeof obj.confidence === 'number' ? obj.confidence : null,
      fields: obj.fields && typeof obj.fields === 'object' ? obj.fields : {},
    };
  } catch {
    return null;
  }
}

// ---- providers ----------------------------------------------------------------
// Google retires Gemini models over time (2.0-flash is shut down and answers
// 429/404 even with a valid key): try the alias first, then current stables.
export const GEMINI_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];

const geminiError = (status, text) => {
  let detail = '';
  try { detail = JSON.parse(text)?.error?.message || ''; } catch { /* not json */ }
  return new Error(`Gemini ${status}${detail ? ': ' + detail.slice(0, 180) : ''}`);
};

async function scanGemini({ apiKey, base64, prompt }) {
  let lastErr = null;
  for (const model of GEMINI_MODELS) {
    const res = await platform.net.fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          contents: [{
            parts: [
              { inline_data: { mime_type: 'image/jpeg', data: base64 } },
              { text: prompt },
            ],
          }],
          generationConfig: { response_mime_type: 'application/json' },
        },
      });
    if (res.ok) {
      const json = JSON.parse(res.text);
      return json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    }
    lastErr = geminiError(res.status, res.text);
    // 404 = model retired, 429 = no quota for this model: try the next one
    if (res.status !== 404 && res.status !== 429) throw lastErr;
  }
  throw lastErr;
}

async function scanClaude({ apiKey, base64, prompt }) {
  const res = await platform.net.fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: {
      model: 'claude-opus-4-8',
      max_tokens: 4096,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
          { type: 'text', text: prompt },
        ],
      }],
    },
  });
  if (!res.ok) throw new Error(`Claude ${res.status}`);
  const json = JSON.parse(res.text);
  return (json?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

// ---- entry point ----------------------------------------------------------------
export async function getScannerConfig() {
  const provider = (await platform.secure.get('ai_provider')) || 'gemini';
  const apiKey = await platform.secure.get(PROVIDERS[provider]?.keyName || 'gemini_key');
  return { provider, apiKey };
}

export async function scanPhoto({ base64, defs }) {
  const { provider, apiKey } = await getScannerConfig();
  if (!apiKey) return { needsKey: true, provider };
  const prompt = buildScanPrompt(defs);
  const text = provider === 'claude'
    ? await scanClaude({ apiKey, base64, prompt })
    : await scanGemini({ apiKey, base64, prompt });
  const parsed = parseScanResult(text);
  if (!parsed) throw new Error('unparseable-ai-response');
  return { ...parsed, provider };
}

export async function scanShelf({ base64, defs }) {
  const { provider, apiKey } = await getScannerConfig();
  if (!apiKey) return { needsKey: true, provider };
  const prompt = buildShelfPrompt(defs);
  const text = provider === 'claude'
    ? await scanClaude({ apiKey, base64, prompt })
    : await scanGemini({ apiKey, base64, prompt });
  return { hits: parseShelfResult(text), provider };
}
