// A minimal in-memory IndexedDB for tests (2026-09-25) — only what src/storage.js touches: open,
// one object store, get/put/clear in transactions that fire complete/abort like Chromium.
//
// Why it exists: jsdom has no IndexedDB, so every screen test that mounts <App/> used to run on
// storage.js's in-memory FALLBACK — the path a real user only reaches when storage is broken, with
// the "your entries aren't being saved" banner on screen the whole time. The real save path, and
// the localStorage mirror's interplay with it, were never exercised by a screen test.
//
// `abortNextPutWith` makes the next put() fail the way a full disk does in Chromium: an `abort`
// event on the transaction and NO `error` event (verified with Storage.overrideQuotaForOrigin).
function createFakeIDB() {
  const ctl = { data: new Map(), abortNextPutWith: null };
  const later = fn => setTimeout(fn, 0);
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore() {},
    transaction() {
      const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
      tx.objectStore = () => ({
        get(k) { const r = {}; later(() => { r.result = ctl.data.get(k); r.onsuccess && r.onsuccess(); }); return r; },
        put(v, k) {
          const failWith = ctl.abortNextPutWith; ctl.abortNextPutWith = null;
          later(() => {
            if (failWith) { tx.error = failWith; tx.onabort && tx.onabort(); return; }
            ctl.data.set(k, structuredClone(v)); tx.oncomplete && tx.oncomplete();
          });
        },
        clear() { later(() => { ctl.data.clear(); tx.oncomplete && tx.oncomplete(); }); },
      });
      return tx;
    },
  };
  ctl.indexedDB = { open() { const req = {}; later(() => { req.result = db; req.onsuccess && req.onsuccess(); }); return req; } };
  return ctl;
}
module.exports = { createFakeIDB };
