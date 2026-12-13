// The service worker's per-locale JSON loader (2026-10-06). Shared by the six message bundles and
// the six daily-quote pools that sw.js fetches as `?url` assets instead of carrying them inline.
//
// WHY IT WRITES THE CACHE ITSELF. The previous loader read `caches.match` first and the network
// second, and its comment said the runtime CacheFirst rule would hold her locale "after her first
// foreground visit". It could not: the page never requests these JSON files (the app loads the
// `messages.??-*.js` / `content.??-*.js` chunks instead), and a fetch made BY the service worker
// does not pass through its own fetch handler, so no runtime route ever saw them. Every background
// run therefore hit the network, and an offline phone rendered every non-Persian notification in
// the Persian fallback. Putting the response into the locale cache here is what makes the
// "offline after the first successful run" promise true.
//
// A cache write that fails (quota, private mode) is not a load failure: the data is in hand, so it
// is returned anyway. A failed FETCH throws — callers (`ensureBundle`, `ensureContent`) are total
// and turn that into `false`.
//
// Dependencies are injected so the behaviour is testable in node without a service-worker realm.

export const SW_LOCALE_CACHE = 'dashtan-locale-v1';

/**
 * @param {string} url  a `?url` asset URL
 * @param {{ cachesApi: CacheStorage, fetchFn: typeof fetch, cacheName?: string }} deps
 * @returns {() => Promise<unknown>} a loader that resolves to the parsed JSON
 */
export function makeCachedJsonLoader(url, { cachesApi, fetchFn, cacheName = SW_LOCALE_CACHE }) {
  if (!url || !cachesApi || typeof fetchFn !== 'function') {
    throw new Error('makeCachedJsonLoader: expected (url, { cachesApi, fetchFn })');
  }
  return async () => {
    const cached = await cachesApi.match(url);
    if (cached) return cached.json();

    const res = await fetchFn(url);
    if (!res || !res.ok) throw new Error(`locale asset fetch failed: ${url}`);
    try {
      const cache = await cachesApi.open(cacheName);
      await cache.put(url, res.clone());
    } catch { /* data is already in hand; an unwritable cache only costs the next run a fetch */ }
    return res.json();
  };
}
