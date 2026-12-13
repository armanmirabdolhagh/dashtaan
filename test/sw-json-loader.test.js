const test = require('node:test');
const assert = require('node:assert/strict');

// `src/swJsonLoader.js` (2026-10-06): the service worker's per-locale JSON loader must WRITE what it
// fetches into the locale cache. Before it did, nothing ever cached those files (the runtime route
// never sees a worker's own fetch), so an offline background run always fell back to Persian.

const URL_ = '/assets/en-abc123.json';

function fakeCaches({ hit = null, putThrows = false } = {}) {
  const puts = [];
  return {
    puts,
    async match(url) { return url === URL_ ? hit : undefined; },
    async open(name) {
      return { async put(url, res) { if (putThrows) throw new Error('quota'); puts.push({ name, url, res }); } };
    },
  };
}

function jsonResponse(body, ok = true) {
  return { ok, json: async () => body, clone() { return jsonResponse(body, ok); } };
}

async function load() { return import('../src/swJsonLoader.js'); }

test('a cache hit is returned without touching the network', async () => {
  const { makeCachedJsonLoader } = await load();
  let fetched = 0;
  const caches = fakeCaches({ hit: jsonResponse({ a: 1 }) });
  const data = await makeCachedJsonLoader(URL_, { cachesApi: caches, fetchFn: async () => { fetched++; } })();
  assert.deepEqual(data, { a: 1 });
  assert.equal(fetched, 0);
});

test('a miss fetches, returns the data, and writes it into the locale cache', async () => {
  const { makeCachedJsonLoader, SW_LOCALE_CACHE } = await load();
  const caches = fakeCaches();
  const data = await makeCachedJsonLoader(URL_, { cachesApi: caches, fetchFn: async () => jsonResponse({ b: 2 }) })();
  assert.deepEqual(data, { b: 2 });
  assert.equal(caches.puts.length, 1, 'the fetched response must be cached, or the next offline run falls back to Persian');
  assert.equal(caches.puts[0].name, SW_LOCALE_CACHE);
  assert.equal(caches.puts[0].url, URL_);
});

test('a failed fetch rejects and caches nothing', async () => {
  const { makeCachedJsonLoader } = await load();
  const caches = fakeCaches();
  await assert.rejects(makeCachedJsonLoader(URL_, { cachesApi: caches, fetchFn: async () => jsonResponse(null, false) })());
  assert.equal(caches.puts.length, 0);
});

test('an unwritable cache does not turn a successful fetch into a failure', async () => {
  const { makeCachedJsonLoader } = await load();
  const caches = fakeCaches({ putThrows: true });
  const data = await makeCachedJsonLoader(URL_, { cachesApi: caches, fetchFn: async () => jsonResponse({ c: 3 }) })();
  assert.deepEqual(data, { c: 3 });
});

test('missing dependencies fail fast', async () => {
  const { makeCachedJsonLoader } = await load();
  assert.throws(() => makeCachedJsonLoader(URL_, { cachesApi: fakeCaches() }));
  assert.throws(() => makeCachedJsonLoader('', { cachesApi: fakeCaches(), fetchFn: async () => {} }));
});
