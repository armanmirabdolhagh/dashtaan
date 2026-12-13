// Storage mirror / corruption-recovery tests (added 2026-07-25).
//
// Guards the localStorage mirror added to src/storage.js after two Samsung test users repeatedly
// lost their entire history overnight. Root cause: Chromium DELETES an IndexedDB backing store
// wholesale when it detects corruption at open time, and LevelDB corrupts on unclean shutdown —
// which Samsung's Device Care produces nightly by force-stopping Chrome. navigator.storage.persist()
// does NOT protect against this (it guards eviction, not corruption recovery), so the mirror in a
// separate backing store is the actual protection. These tests exist so nobody "simplifies" the
// mirror away later without understanding what it's load-bearing for.
//
// CommonJS harness (this directory pins "type":"commonjs"), ESM module under test loaded via
// dynamic import() with a cache-busting query so each case gets a FRESH module instance —
// that's how we simulate "new browser session against the same device storage".
// ✅ NEGATIVE-CONTROLLED 2026-09-12. Mutation: deleted the MIRROR_PREFIX sweep from storage.js's
// clear(), so "delete all my data" leaves the plaintext localStorage mirror behind. Result: TWO
// vectors fail — "clear() destroys the mirror and breadcrumb, not just the vault" and "DataTab
// wipe() ordering leaves no mirror behind" — which is the right shape: the second drives the real
// user path, and a unit test of clear() alone could not have caught a wipe that never calls it.
// Restored and re-run green.

const test = require('node:test');
const assert = require('node:assert/strict');

// Minimal localStorage shim. Backed by a plain Map we control, so a "session" boundary is just a
// fresh module import against the same map.
function installLocalStorage(map = new Map()) {
  globalThis.localStorage = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    key: i => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
  return map;
}

// Fresh module instance = fresh "session". indexedDB is left undefined, which drives storage.js
// down its catch path — the same observable state as an IDB that opened but lost its contents,
// for the purposes of the mirror.
let seq = 0;
function freshStore() {
  return import(`../src/storage.js?session=${++seq}`).then(m => m.store);
}

const PROFILE = {
  days: { '2026-07-01': { flow: 'medium', symptoms: [], _m: 1 } },
  onboarded: true, theme: 'dark', schemaVersion: 3,
};

test('set() writes a localStorage mirror and a breadcrumb', async () => {
  const map = installLocalStorage();
  const store = await freshStore();
  await store.set(PROFILE);
  assert.equal(map.get('dashtan_seen'), '1', 'breadcrumb must be set so a later wipe is detectable');
  const mirrored = JSON.parse(map.get('dashtan_mirror_profile'));
  assert.deepEqual(mirrored, PROFILE);
});

test('a wiped vault recovers from the mirror in the next session', async () => {
  const map = installLocalStorage();
  const s1 = await freshStore();
  await s1.set(PROFILE);

  // New session against the same device storage, with the vault gone. This is the Samsung case.
  const s2 = await freshStore();
  const got = await s2.get();
  assert.deepEqual(got, PROFILE, 'user history must survive destruction of the IDB vault');
  assert.equal(s2.recovered, true, 'recovery must be observable so App.jsx can warn the user');
  assert.ok(map.get('dashtan_mirror_profile'), 'mirror stays intact after a recovering read');
});

test('a genuinely new device reports no data and no recovery', async () => {
  installLocalStorage();
  const store = await freshStore();
  assert.equal(await store.get(), null);
  assert.equal(store.recovered, false, 'must not claim recovery for a first-run user');
  assert.equal(store.wasWiped, false, 'no breadcrumb means new user, not a wipe');
});

test('clear() destroys the mirror and breadcrumb, not just the vault', async () => {
  // Privacy-critical: this app is used under coercion. Leaving a full readable profile behind in
  // localStorage after "delete all my data" would be a serious failure, not an inconvenience.
  const map = installLocalStorage();
  const s1 = await freshStore();
  await s1.set(PROFILE);
  await s1.clear();
  assert.equal(map.get('dashtan_mirror_profile'), undefined, 'mirror must not survive a clear()');
  assert.equal(map.get('dashtan_seen'), undefined, 'breadcrumb must not survive a clear()');

  // And it must not resurrect in a later session.
  const s2 = await freshStore();
  assert.equal(await s2.get(), null, 'cleared data must stay gone across sessions');
  assert.equal(s2.recovered, false);
});

test('DataTab wipe() ordering leaves no mirror behind', async () => {
  // Reproduces the exact call sequence in DataTab.jsx's wipe(): setDays({}) is `saveDays`, which
  // is saveAll -> store.set(FULL profile with empty days), fired WITHOUT await, immediately
  // followed by an un-awaited store.clear(). Two async writes racing on the one path where
  // getting it wrong is a security failure rather than a bug.
  //
  // It's safe because both functions do their localStorage work SYNCHRONOUSLY before their first
  // await: set() mirrors at the top, clear() purges at the top, and clear() is called second. If
  // anyone ever moves those writes after an await, this test is what catches it.
  const map = installLocalStorage();
  const store = await freshStore();
  const withPin = { ...PROFILE, lock: { enabled: true, hash: 'SECRET_PIN_HASH' } };
  await store.set(withPin);

  store.set({ ...withPin, days: {} });  // not awaited — as in wipe()
  store.clear().catch(() => {});        // not awaited — as in wipe()
  await new Promise(r => setTimeout(r, 50));

  assert.equal(map.get('dashtan_mirror_profile'), undefined, 'wipe() must not leave a mirror');
  assert.equal(map.get('dashtan_seen'), undefined, 'wipe() must not leave a breadcrumb');
  assert.equal(await store.get(), null, 'wipe() must leave nothing readable');
});

test('an oversized profile is skipped rather than throwing', async () => {
  // localStorage is ~5MB/origin and throws QuotaExceededError past it. A mirror failure must
  // never break an otherwise-successful save.
  const map = installLocalStorage();
  const store = await freshStore();
  const huge = { blob: 'x'.repeat(2_100_000) };
  await store.set(huge);
  assert.equal(map.get('dashtan_mirror_profile'), undefined, 'oversized profile is not mirrored');
  assert.equal(map.get('dashtan_seen'), '1', 'breadcrumb is still written');
});

test('a corrupt mirror is treated as absent, not thrown', async () => {
  const map = installLocalStorage();
  map.set('dashtan_seen', '1');
  map.set('dashtan_mirror_profile', '{not valid json');
  const store = await freshStore();
  assert.equal(await store.get(), null);
  assert.equal(store.recovered, false);
});

test('a throwing localStorage does not break get/set', async () => {
  // Private-browsing modes and some low-end Android WebViews throw on localStorage access.
  globalThis.localStorage = {
    getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); },
    removeItem() { throw new Error('denied'); }, key() { throw new Error('denied'); },
    get length() { throw new Error('denied'); },
  };
  const store = await freshStore();
  await store.set(PROFILE);          // must not throw
  assert.deepEqual(await store.get(), PROFILE); // served from the in-memory fallback
  assert.equal(store.usingFallback, true);
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Mirror health (added 2026-09-05, task 4).
//
// Until this date `mirrorWrite` discarded `lsSet`'s return value, so a QuotaExceededError was
// caught, dropped, and never reported anywhere. The mirror — the ONLY protection against the
// Samsung/Chromium corruption event this whole file exists for — could stop working entirely while
// the app reported healthy. Attachments made that reachable: base64 lab photos were mirrored into
// the same ~5 MB origin quota her cycle history depends on.

test('mirror: a failing localStorage write sets mirrorDegraded, and does NOT claim data is unsaved', async () => {
  installLocalStorage();
  const store = await freshStore();
  assert.equal(store.mirrorDegraded, false, 'healthy to begin with');

  // Quota exhausted: setItem throws for everything from here on. Note there is NO successful set()
  // before this — one would flip usingFallback via the (always-failing) IDB path and make the
  // second assertion below vacuous.
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };

  // Observed SYNCHRONOUSLY, and that is the whole technique. This harness leaves `indexedDB`
  // undefined on purpose (see freshStore), so IDB is always dead here and usingFallback becomes
  // true for every set() eventually — which would make a post-await assertion about it meaningless.
  // But set()'s body runs mirrorWrite BEFORE its first await, and markFallback() only runs in the
  // microtask that handles openDB()'s rejection. So between the call and the await, mirrorDegraded
  // reflects the mirror write and usingFallback still reflects only IndexedDB.
  const pending = store.set({ ...PROFILE, onboarded: false });
  assert.equal(store.mirrorDegraded, true, 'a lost mirror write must be reported');
  // The important half. usingFallback drives "your entries aren't being saved" — which would be
  // FALSE for a mirror failure and would teach the user to ignore the banner that means it.
  // Research pass 14 recommended calling markFallback() from this path; this is why it was not.
  assert.equal(store.usingFallback, false, 'mirrorWrite must not call markFallback');
  await pending;
});

test('mirror: attachments are never mirrored, and a stale attachments mirror is evicted', async () => {
  const map = installLocalStorage();
  // An older build already wrote one. Excluding the key going forward would leave this user just as
  // stuck, so the exclusion path actively deletes it — that is the line that rescues her.
  map.set('dashtan_mirror_attachments', '"stale base64 lab photos"');
  const store = await freshStore();

  await store.set({ a1: { dataUrl: 'data:image/png;base64,AAAA' } }, 'attachments');
  assert.equal(map.has('dashtan_mirror_attachments'), false,
    'attachments must not be mirrored, and the stale one must be gone');
  assert.equal(store.mirrorDegraded, false, 'skipping an excluded key is not a failure');

  // Ordinary keys are unaffected.
  await store.set(PROFILE);
  assert.ok(map.has('dashtan_mirror_profile'), 'the profile mirror still works');
});

test('mirror: a quota failure evicts the stale attachments mirror and retries before giving up', async () => {
  const map = installLocalStorage();
  map.set('dashtan_mirror_attachments', 'x'.repeat(1000));
  const store = await freshStore();

  // Simulate a full quota that is freed by removing the attachments mirror — the real-world shape
  // of this failure. The retry must succeed, and the user must never hear about it.
  const realSet = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = (k, v) => {
    if (map.has('dashtan_mirror_attachments')) throw new Error('QuotaExceededError');
    realSet(k, v);
  };

  await store.set(PROFILE);
  assert.equal(store.mirrorDegraded, false, 'a recoverable quota failure is not reported');
  assert.ok(map.has('dashtan_mirror_profile'), 'the retry after eviction wrote the mirror');
  assert.equal(map.has('dashtan_mirror_attachments'), false, 'the stale attachments mirror was evicted');
});

test('mirror: clear() resets mirrorDegraded', async () => {
  const map = installLocalStorage();
  const store = await freshStore();
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  await store.set(PROFILE);
  assert.equal(store.mirrorDegraded, true);

  globalThis.localStorage.setItem = (k, v) => { map.set(k, String(v)); };
  await store.clear();
  // Whatever filled the quota went with the mirror keys, so a warning left standing after a wipe is
  // both wrong and — under this app's threat model — a small tell that something was there.
  assert.equal(store.mirrorDegraded, false);
});

test('storagePressure: reports tight only above the threshold, and null when it cannot tell', async () => {
  installLocalStorage();
  const mod = await import(`../src/storage.js?session=${++seq}`);
  // `navigator` is a read-only accessor on globalThis in modern Node, so a plain assignment
  // silently does nothing and every case below would read the real (estimate-less) navigator and
  // pass vacuously as null. defineProperty is required, not stylistic.
  const realNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setNav = v => Object.defineProperty(globalThis, 'navigator', { value: v, configurable: true, writable: true });

  setNav({ storage: { estimate: async () => ({ usage: 4_800_000, quota: 5_000_000 }) } });
  assert.equal((await mod.storagePressure()).tight, true, '96% of quota is tight');

  setNav({ storage: { estimate: async () => ({ usage: 1_000_000, quota: 5_000_000 }) } });
  assert.equal((await mod.storagePressure()).tight, false, '20% of quota is not');

  // Older Android WebViews have no estimate(). Null means "couldn't tell" and callers must not read
  // it as healthy — which is why the caller in App.jsx branches on `p && p.tight`, never on `!p`.
  setNav({ storage: {} });
  assert.equal(await mod.storagePressure(), null, 'absent API returns null');

  setNav({ storage: { estimate: async () => { throw new Error('nope'); } } });
  assert.equal(await mod.storagePressure(), null, 'a throwing estimate() returns null');

  setNav({ storage: { estimate: async () => ({ usage: 5, quota: 0 }) } });
  assert.equal(await mod.storagePressure(), null, 'a zero quota is not a divide-by-zero');

  if (realNav) Object.defineProperty(globalThis, 'navigator', realNav);
});

// --- a real (fake) IndexedDB: the commit that fails, and the newer copy that only the mirror has ---
//
// Every case above runs with `indexedDB` undefined, so none of them can reach the two failures fixed
// 2026-09-24: (1) a full disk fails the COMMIT with QuotaExceededError, which fires ONLY `abort` on
// the transaction (verified in Chromium with Storage.overrideQuotaForOrigin) — set() listened for
// `complete` and `error`, so its promise never settled; (2) a write that reached the mirror but not
// the vault (that abort, or a force-stop mid-write) lost to the older vault copy on the next launch,
// because get() consulted the mirror only when the vault was EMPTY.
// The fake (test/fake-indexeddb.cjs, shared with ui-smoke) keeps its data across "sessions" (fresh
// module imports) the way a real vault does. Each vector names its negative control.
const { createFakeIDB } = require('./fake-indexeddb.cjs');
function installFakeIDB() {
  const ctl = createFakeIDB();
  globalThis.indexedDB = ctl.indexedDB;
  return ctl;
}
const quotaError = () => Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
const withTimeout = (p, ms = 1000) => Promise.race([p.then(() => 'settled'), new Promise(r => setTimeout(() => r('HUNG'), ms))]);

test('a quota abort on commit settles set() and raises the not-saved flag, instead of hanging', async () => {
  // Negative control: deleting set()'s tx.onabort line makes this report 'HUNG'.
  installLocalStorage();
  const idb = installFakeIDB();
  try {
    const store = await freshStore();
    idb.abortNextPutWith = quotaError();
    assert.equal(await withTimeout(store.set(PROFILE)), 'settled', 'set() must settle when the commit aborts');
    assert.equal(store.usingFallback, true, 'and App.jsx must be able to show "your entries aren’t being saved"');
  } finally { delete globalThis.indexedDB; }
});

test('a write that reached the mirror but not the vault wins on the next launch — silently', async () => {
  // Negative control: removing get()'s revision comparison returns the OLD profile here.
  const map = installLocalStorage();
  const idb = installFakeIDB();
  try {
    const s1 = await freshStore();
    await s1.set(PROFILE);
    const newer = { ...PROFILE, days: { ...PROFILE.days, '2026-07-02': { flow: 'heavy', symptoms: [], _m: 2 } } };
    idb.abortNextPutWith = quotaError();
    await s1.set(newer);                       // the mirror has it, the vault does not
    assert.deepEqual(idb.data.get('profile'), PROFILE, 'fixture: the vault still holds the old copy');

    const s2 = await freshStore();             // next launch, disk space available again
    assert.deepEqual(await s2.get(), newer, 'the newer revision must win over the older vault copy');
    assert.deepEqual(idb.data.get('profile'), newer, 'and be written back, so the recovery is durable');
    assert.equal(s2.recovered, false, 'not the "browser wiped your data" banner — that is not what happened');
    assert.equal(map.get('dashtan_rev_mirror_profile'), map.get('dashtan_rev_idb_profile'), 'both sides agree again');
  } finally { delete globalThis.indexedDB; }
});

test('a stale mirror never beats a newer vault copy (the mirror write is the one that failed)', async () => {
  // The opposite direction, so the preference cannot simply be "mirror first".
  const map = installLocalStorage();
  installFakeIDB();
  try {
    const s1 = await freshStore();
    await s1.set(PROFILE);
    const realSet = globalThis.localStorage.setItem;
    globalThis.localStorage.setItem = (k, v) => { if (k.startsWith('dashtan_mirror_')) throw quotaError(); map.set(k, String(v)); };
    const newer = { ...PROFILE, theme: 'light' };
    await s1.set(newer);                       // vault commits, mirror write fails
    globalThis.localStorage.setItem = realSet;
    const s2 = await freshStore();
    assert.deepEqual(await s2.get(), newer, 'the committed vault copy is newer and must win');
  } finally { delete globalThis.indexedDB; }
});

test('clear() removes the revision stamps with the mirror', async () => {
  // A stamp left behind says "this device saved something", which is the kind of residue a wipe
  // must not leave. Negative control: dropping REV_PREFIX from clear()'s sweep fails here.
  const map = installLocalStorage();
  const idb = installFakeIDB();
  try {
    const store = await freshStore();
    await store.set(PROFILE);
    assert.ok([...map.keys()].some(k => k.startsWith('dashtan_rev_')), 'fixture: stamps exist');
    await store.clear();
    assert.deepEqual([...map.keys()].filter(k => k.startsWith('dashtan_')), [], 'nothing of the app may remain');
    assert.equal(idb.data.size, 0);
  } finally { delete globalThis.indexedDB; }
});

test('a wipe during the memory fallback still empties the vault, so nothing returns on the next launch', async () => {
  // 2026-11-14. A full disk aborts a commit and drops the session to memory, while the last good copy
  // stays in IndexedDB. clear() used to return early in that state: the wipe emptied memory and the
  // mirror, and the next launch read the "deleted" profile back from the vault.
  // Negative control: restoring `if(memFallback!==null){memFallback={};return;}` fails both asserts.
  const map = installLocalStorage();
  const idb = installFakeIDB();
  try {
    const s1 = await freshStore();
    await s1.set(PROFILE);
    idb.abortNextPutWith = quotaError();
    await s1.set({ ...PROFILE, theme: 'light' });
    assert.equal(s1.usingFallback, true, 'fixture: the session is in the memory fallback');
    await s1.clear();
    assert.equal(idb.data.size, 0, 'the vault itself is empty after the wipe');
    const s2 = await freshStore();                 // next launch
    assert.equal(await s2.get(), null, 'nothing comes back');
    assert.deepEqual([...map.keys()].filter(k => k.startsWith('dashtan_')), []);
  } finally { delete globalThis.indexedDB; }
});
