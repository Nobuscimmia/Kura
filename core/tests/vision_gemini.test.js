// Gemini provider: model fallback chain (retired models answer 429/404 even
// with a valid key). Bridge mocked at the net:fetch/secure:get IPC level.
import test from 'node:test';
import assert from 'node:assert/strict';

const urls = [];
let allFail = false;

globalThis.window = {
  kuraNative: {
    invoke: async (channel, payload) => {
      if (channel === 'secure:get') {
        return payload.key === 'ai_provider' ? 'gemini' : 'test-key';
      }
      if (channel === 'net:fetch') {
        urls.push(payload.url);
        if (allFail || payload.url.includes('gemini-flash-latest')) {
          return { status: 429, ok: false, text: '{"error":{"message":"Quota exceeded for this model, limit: 0"}}' };
        }
        return {
          status: 200, ok: true,
          text: JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"name":"Charizard EX","confidence":0.9,"fields":{}}' }] } }],
          }),
        };
      }
      throw new Error('unexpected channel ' + channel);
    },
  },
};

const { scanPhoto, GEMINI_MODELS } = await import('../ai/vision.js');

test('gemini falls back to the next model on 429', async () => {
  urls.length = 0;
  const r = await scanPhoto({ base64: 'AAA', defs: [] });
  assert.equal(r.name, 'Charizard EX');
  assert.equal(urls.length, 2);
  assert.match(urls[0], /gemini-flash-latest/);
  assert.ok(urls[1].includes(GEMINI_MODELS[1]));
});

test('gemini surfaces the google error detail when every model fails', async () => {
  urls.length = 0;
  allFail = true;
  await assert.rejects(
    () => scanPhoto({ base64: 'AAA', defs: [] }),
    (err) => /Gemini 429/.test(err.message) && /Quota exceeded/.test(err.message));
  assert.equal(urls.length, GEMINI_MODELS.length); // tried the whole chain
  allFail = false;
});
