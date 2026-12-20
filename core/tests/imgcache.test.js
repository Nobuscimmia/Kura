// Offline image cache: serves from cache when present, fetches + stores on miss,
// rejects tiny bodies, survives a fetch failure by returning null.
import test from 'node:test';
import assert from 'node:assert/strict';

const BIG = 'A'.repeat(5000);
let store = {};
let fetchCalls = 0;
let netMode = 'ok'; // ok | tiny | fail

globalThis.window = {
  kuraNative: {
    invoke: async (channel, payload) => {
      if (channel === 'imgcache:get') return store[payload.url] ?? null;
      if (channel === 'imgcache:put') { store[payload.url] = payload.b64; return true; }
      if (channel === 'net:fetch') {
        fetchCalls++;
        if (netMode === 'fail') throw new Error('offline');
        return { status: 200, ok: true, b64: netMode === 'tiny' ? 'x' : BIG };
      }
      throw new Error('unexpected ' + channel);
    },
  },
};

const { cachedImageB64 } = await import('../cache/images.js');

test('first call fetches and stores; second call serves from cache', async () => {
  store = {}; fetchCalls = 0; netMode = 'ok';
  const a = await cachedImageB64('http://x/img.jpg');
  assert.equal(a, BIG);
  assert.equal(fetchCalls, 1);
  const b = await cachedImageB64('http://x/img.jpg');
  assert.equal(b, BIG);
  assert.equal(fetchCalls, 1); // no second network hit
});

test('tiny/broken bodies are rejected (not cached)', async () => {
  store = {}; fetchCalls = 0; netMode = 'tiny';
  assert.equal(await cachedImageB64('http://x/broken.jpg'), null);
  assert.deepEqual(store, {});
});

test('offline with an empty cache returns null; a cached hit still serves', async () => {
  store = {}; netMode = 'fail';
  assert.equal(await cachedImageB64('http://x/gone.jpg'), null);
  store['http://x/have.jpg'] = BIG;
  assert.equal(await cachedImageB64('http://x/have.jpg'), BIG);
});
