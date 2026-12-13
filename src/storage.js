// On-device IndexedDB vault (with localStorage mirror + in-memory fallback). No React/app deps.
const DB_NAME='dashtan', STORE='vault', KEY='profile', VER=1;
// localStorage mirror keys. See the "Why a mirror exists" block below.
const MIRROR_PREFIX='dashtan_mirror_', SEEN_KEY='dashtan_seen';
// Skip mirroring a profile larger than this (localStorage is ~5MB/origin and throws
// QuotaExceededError on overflow — a throw here must never break a successful IDB write).
const MIRROR_MAX_BYTES=2_000_000;
let memFallback=null;
// Set the instant IndexedDB fails and we drop to the in-memory object. This was previously
// silent: the app kept working from memFallback for the rest of the tab's life, looking exactly
// like normal saving, then everything vanished on close/reload with zero warning. Private
// browsing modes, storage-quota denial, and some low-end/old WebViews on Android can all trigger
// this. `store.usingFallback` lets App.jsx detect it right after the first get()/set() call and
// show a persistent "your entries aren't being saved" banner instead of failing silently.
let usingFallback=false;
function markFallback(){ usingFallback=true; }

// SEPARATE from usingFallback, and the distinction is the whole point (2026-09-05).
//
//   usingFallback   IndexedDB is dead. We are running out of a volatile in-memory object and
//                   everything vanishes on reload. Its banner says "your entries aren't being
//                   saved", which is true.
//   mirrorDegraded  IndexedDB is FINE and every write is landing. What has stopped working is the
//                   localStorage mirror — the backstop that exists solely for the Samsung/Chromium
//                   corruption event documented below. Her data survives a reload; it would not
//                   survive that event.
//
// Research pass 14 recommended calling markFallback() from the mirror-write path. That would be
// wrong: it would tell a user whose storage is working perfectly that her entries are not being
// saved — false, alarming under this app's threat model, and it would dilute the real banner into
// something users learn to ignore. Two states, two flags, two messages.
let mirrorDegraded=false;

// ---------------------------------------------------------------------------
// Why a mirror exists (2026-07-25) — Samsung/Chromium IndexedDB destruction
// ---------------------------------------------------------------------------
// Two Samsung test users lost ALL data overnight, repeatedly, and were dropped back into
// onboarding. Neither storage pressure nor eviction explains it — one had ~1GB free, the other
// had plenty, and both were running an installed Chrome WebAPK where navigator.storage.persist()
// is granted. The actual mechanism:
//
//   1. Chromium's IndexedDB deletes the ENTIRE backing store when it detects corruption at open
//      time, then treats the open as a first-run (dataLoss:"total"). It does not repair.
//   2. LevelDB (IDB's backing store) corrupts on unclean shutdown — i.e. a force-stop mid-write.
//   3. Samsung is the worst-rated OEM on dontkillmyapp.com for aggressive background killing, and
//      Device Care's nightly auto-optimization force-stops apps, including Chrome.
//
// Net effect: overnight force-kill -> corrupt LevelDB -> Chrome wipes the DB -> app boots clean.
// CRITICAL: navigator.storage.persist() does NOT protect against this. Persistence prevents
// EVICTION (reclaiming space); it has no bearing on corruption recovery, because the browser
// isn't reclaiming anything — it's discarding a store it considers unreadable. Don't "fix" this
// by adding more persist() calls; that was the first wrong diagnosis and it cost a user's data.
//
// So: every write also lands in localStorage, which is a SEPARATE backing store. A LevelDB
// corruption event that destroys the IDB vault leaves the mirror intact, and get() transparently
// restores from it. This is not belt-and-braces paranoia — it is the only reason these users'
// history survives a Samsung optimization pass.
//
// Privacy note: the mirror holds exactly what IDB holds (same origin, same device, same profile
// incl. lock hashes). It introduces no new exposure surface — but it MUST be cleared by clear(),
// or "delete all my data" would leave a full readable copy behind. See clear() below.
let wasWiped=false;   // IDB store was destroyed under us (breadcrumb present, DB came up virgin)
let recovered=false;  // this session's profile was restored from the mirror, not from IDB

// Revision stamps (2026-09-24). Each set() takes a revision and records it in localStorage twice:
// under `mirror_<key>` once the mirror holds that revision, and under `idb_<key>` once IndexedDB has
// COMMITTED it. A mirror revision newer than the IndexedDB one means a write reached the mirror and
// never landed in the vault — the force-stop-mid-write case the "mirror first" comment in set()
// exists for, and the quota abort — and get() then prefers the mirror. Before this, get() read the
// mirror only when IndexedDB came back EMPTY, so in exactly those two cases the older vault copy won
// on the next launch and the newer mirror was overwritten by the next save: the edits were lost
// although the mirror held them. Absent stamps (older builds, the service worker, which has no
// localStorage) read as 0 on both sides, which is the old behaviour.
const REV_PREFIX='dashtan_rev_';
const revKey=(side,key)=>`${REV_PREFIX}${side}_${key}`;
function readRev(side,key){ const n=Number(lsGet(revKey(side,key))); return Number.isFinite(n)?n:0; }
let lastRev=0;
function nextRev(key){
  // Strictly increasing even when the clock is not (two saves in one millisecond, a clock set back).
  lastRev=Math.max(Date.now(), lastRev+1, readRev('mirror',key)+1, readRev('idb',key)+1);
  return lastRev;
}

function lsGet(k){ try{ return localStorage.getItem(k); }catch{ return null; } }
function lsSet(k,v){ try{ localStorage.setItem(k,v); return true; }catch{ return false; } }
function lsDel(k){ try{ localStorage.removeItem(k); }catch{} }

function mirrorRead(key){
  const raw=lsGet(MIRROR_PREFIX+key);
  if(raw==null) return null;
  try{ return JSON.parse(raw); }catch{ return null; } // corrupt/truncated mirror is treated as absent
}
// Keys deliberately NOT mirrored (2026-09-05). `attachments` is photos and PDFs of lab results held
// as base64 data URLs (+33% overhead) in ONE cumulative map — so while any single oversized
// attachment already fell outside MIRROR_MAX_BYTES, a map of several small ones did not, and got
// written whole into a ~5 MB origin quota that day-to-day cycle data depends on. Two lab photos
// could push the next `dashtan_mirror_profile` write into a QuotaExceededError that was caught and
// discarded, leaving the cycle history with no mirror at all.
//
// attachments.js's own comment already argues IndexedDB should be the sole durable home for these
// ("a smaller durability guarantee than day-to-day cycle data gets; an accepted tradeoff"). It is
// now actually true rather than true-only-for-the-large-ones — and, more importantly, the tradeoff
// lands on attachments instead of silently landing on her cycle history.
const MIRROR_EXCLUDED_KEYS=new Set(['attachments']);

function mirrorWrite(key,val){
  if(MIRROR_EXCLUDED_KEYS.has(key)){
    // Also remove a mirror an OLDER build already wrote. This is the line that actually rescues an
    // existing user whose quota is already full of base64 lab photos — excluding the key going
    // forward would leave her exactly as stuck as before.
    lsDel(MIRROR_PREFIX+key);
    return false;
  }
  let raw;
  try{ raw=JSON.stringify(val); }catch{ return false; } // non-serializable value: IDB still has it
  if(raw.length>MIRROR_MAX_BYTES) return false;
  if(lsSet(MIRROR_PREFIX+key,raw)) return true;
  // The write failed — almost always QuotaExceededError. Before giving up, evict the one mirror we
  // now know we never want (an attachments map left by an older build) and try once more. If that
  // frees enough, the user never learns anything happened, which is the right outcome.
  lsDel(MIRROR_PREFIX+'attachments');
  if(lsSet(MIRROR_PREFIX+key,raw)) return true;
  // Still failing. Say so — silently is how this becomes a data-loss report six months from now.
  mirrorDegraded=true;
  return false;
}

// Tracks in-flight set()/clear() writes so a SW-driven reload (main.jsx's controllerchange
// handler) can wait for a save that's mid-flight instead of tearing the page down underneath it.
// Incremented synchronously before the IDB request is issued, decremented in a finally once the
// request settles (success or error) — so it's accurate even if the write fails.
let pendingWrites=0;
async function waitForPendingWrites(timeoutMs=2000){
  const start=Date.now();
  while(pendingWrites>0 && Date.now()-start<timeoutMs){
    await new Promise(r=>setTimeout(r,20));
  }
}
// Cache the open-DB promise so we don't create a new IDB connection on every get/set/clear.
// The DB name + version are fixed for the lifetime of this module, so a single cached connection
// is correct. On rejection (open fails), dbPromise is nulled so a retry attempt would re-open
// rather than re-reject from a cached failure — though in practice, once memFallback is set,
// the if(memFallback!==null) guard short-circuits all future calls before reaching openDB().
let dbPromise=null;
function openDB(){
  if(dbPromise) return dbPromise;
  dbPromise=new Promise((res,rej)=>{
    let req; try{ req=indexedDB.open(DB_NAME,VER); }catch(e){ dbPromise=null; return rej(e); }
    req.onupgradeneeded=e=>{
      const db=e.target.result;
      // VER is hardcoded to 1 and never changes, so oldVersion===0 means we are creating the
      // store from scratch. For a user who has saved before (breadcrumb present), that can only
      // mean the backing store was destroyed underneath us — Chromium's corruption-recovery path.
      // e.dataLoss is Chrome's own signal for the same thing; check it when present, but don't
      // depend on it, since it isn't implemented everywhere.
      if(e.oldVersion===0 && lsGet(SEEN_KEY)) wasWiped=true;
      if(e.dataLoss && e.dataLoss!=='none') wasWiped=true;
      if(!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess=()=>res(req.result); req.onerror=()=>{ dbPromise=null; rej(req.error); };
  });
  return dbPromise;
}
// Predictive half of the same problem (2026-09-05). Checking lsSet's return value is REACTIVE — it
// tells you a write has already been lost. navigator.storage.estimate() lets the app notice it is
// approaching the limit while every write is still landing, which is the difference between "back
// up now, while you still can" and "your backstop died some time ago".
//
// Deliberately NOT called from mirrorWrite: that is a synchronous path on every save, and estimate()
// is async and not free. App.jsx calls this at boot instead — the pressure it measures builds over
// weeks, so a per-write check would buy nothing for real cost.
//
// Returns null when the API is absent (older Android WebViews) or throws. Null means "don't know",
// never "fine" — a caller must not read a null as a healthy signal.
const STORAGE_PRESSURE_RATIO=0.9;
async function storagePressure(){
  try{
    if(!navigator?.storage?.estimate) return null;
    const {usage,quota}=await navigator.storage.estimate();
    if(typeof usage!=='number'||typeof quota!=='number'||quota<=0) return null;
    return {usage,quota,ratio:usage/quota,tight:usage/quota>=STORAGE_PRESSURE_RATIO};
  }catch{ return null; }
}

const store={
  get usingFallback(){ return usingFallback; },
  // True when the localStorage mirror has stopped accepting writes. NOT the same as usingFallback —
  // see that flag's comment. IndexedDB is still working; the corruption backstop is not.
  get mirrorDegraded(){ return mirrorDegraded; },
  // True when IndexedDB came up empty for a user who had previously saved — i.e. the vault was
  // destroyed, not merely absent. Distinguishes "returning user was wiped" from "genuine new user".
  get wasWiped(){ return wasWiped; },
  // True when this session's data came from the localStorage mirror because IDB had lost it.
  get recovered(){ return recovered; },
  async get(key=KEY){
    if(memFallback!==null) return memFallback[key]??null;
    let val=null;
    try{
      const db=await openDB();
      val=await new Promise((res,rej)=>{
        const r=db.transaction(STORE,'readonly').objectStore(STORE).get(key);
        r.onsuccess=()=>res(r.result??null);r.onerror=()=>rej(r.error);});
    }
    catch{
      // IDB unusable entirely. Before dropping to the volatile in-memory object, try the mirror —
      // a read-only recovery is strictly better than presenting the user a blank app.
      memFallback={};markFallback();
      const m=mirrorRead(key);
      if(m!=null){ recovered=true; memFallback[key]=m; return m; }
      return null;
    }
    if(val!=null){
      // The vault has a value, but a newer revision reached only the mirror (see REV_PREFIX). Take
      // the mirror and write it back. Deliberately NOT `recovered`: that banner says the browser
      // wiped the vault, which is not what happened here.
      if(readRev('mirror',key)>readRev('idb',key)){
        const newer=mirrorRead(key);
        if(newer!=null){ try{ await store.set(newer,key); }catch{} return newer; }
      }
      return val;
    }
    // IDB opened fine but has nothing under this key. If we have a mirror, the vault was wiped
    // (or this key was lost) — restore from the mirror and write it straight back into IDB so the
    // recovery is durable rather than repeating on every launch.
    const m=mirrorRead(key);
    if(m!=null){
      recovered=true;
      try{ await store.set(m,key); }catch{}
      return m;
    }
    return null;
  },
  async set(val,key=KEY){
    // Mirror first and unconditionally: if the IDB write is the thing that gets interrupted by a
    // force-stop, we still want the mirror to hold this revision.
    const rev=nextRev(key);
    if(mirrorWrite(key,val)) lsSet(revKey('mirror',key),String(rev));
    lsSet(SEEN_KEY,'1'); // breadcrumb: proves this device has saved before (see openDB)
    if(memFallback!==null){memFallback[key]=val;return;}
    pendingWrites++;
    try{const db=await openDB();await new Promise((res,rej)=>{
      const tx=db.transaction(STORE,'readwrite');
      tx.objectStore(STORE).put(val,key);
      // Wait on the transaction's oncomplete, not the request's onsuccess — oncomplete only
      // fires once the transaction has actually committed, which is the guarantee callers
      // waiting via waitForPendingWrites() need before it's safe to reload.
      tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);
      // onabort is NOT redundant with onerror (2026-09-24, verified in Chromium): a full disk makes
      // the COMMIT fail with QuotaExceededError, which fires `abort` on the transaction and no
      // `error` at all. Without this the promise never settled — no fallback, no banner, and
      // pendingWrites stuck above zero — while every later save silently missed IndexedDB.
      tx.onabort=()=>rej(tx.error||new Error('IndexedDB transaction aborted'));});
      lsSet(revKey('idb',key),String(rev));}
    catch{memFallback={};memFallback[key]=val;markFallback();}
    finally{pendingWrites--;}
  },
  async clear(){
    // Clear the mirror and breadcrumb too. Without this, "delete all my data" would leave a
    // complete, readable copy of the profile in localStorage — which under this app's coercion
    // threat model is a serious failure, not an inconvenience. Do it first so that even if the
    // IDB clear below throws, the plaintext mirror is already gone.
    try{
      for(let i=localStorage.length-1;i>=0;i--){
        const k=localStorage.key(i);
        if(k&&(k.startsWith(MIRROR_PREFIX)||k.startsWith(REV_PREFIX))) lsDel(k);
      }
    }catch{}
    lsDel(SEEN_KEY);
    // mirrorDegraded is reset too: the mirror keys are gone, so whatever filled the quota is gone
    // with them, and a stale warning after a wipe is both wrong and (under this threat model) a
    // small tell that something was there.
    recovered=false; wasWiped=false; mirrorDegraded=false;
    // In the memory fallback the IndexedDB vault is NOT gone: a failed write (a full disk aborts the
    // commit) drops this session to memory while the last good copy still sits in IndexedDB. Until
    // 2026-11-14 this returned here, so a wipe in that state emptied memory only and the next launch
    // read the "deleted" profile back from IndexedDB. Clear it anyway; failing is fine.
    if(memFallback!==null) memFallback={};
    pendingWrites++;
    try{const db=await openDB();return await new Promise((res,rej)=>{
      const tx=db.transaction(STORE,'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);
      tx.onabort=()=>rej(tx.error||new Error('IndexedDB transaction aborted'));});}
    catch{memFallback={};markFallback();}
    finally{pendingWrites--;}
  },
  waitForPendingWrites
};

// Test-only reset hook — same posture as date-core.js's setToday()/_getRawToday(): the app never
// calls this. It exists for test/ui-smoke.test.js, which (2026-09-01) switched from esbuild-
// bundling+importing the whole app fresh per scenario to building ONCE and reusing that module
// across all ~44 scenarios (the per-scenario rebuild was what exhausted the default heap once the
// Wiki/Screening content made the bundle big — see that file's harness comment). Reusing the
// module means this file's in-memory-fallback state (memFallback/usingFallback/wasWiped/recovered/
// dbPromise/pendingWrites) is now a real singleton across scenarios instead of getting a fresh
// module instance each time. The harness's own seed only ever overwrites the 'profile' key, never
// notifications.js's separate 'notifFired' de-dupe key — so without this reset, a notification
// "fired" by scenario N's immediate-on-open check() would silently look already-fired to scenario
// N+1 (same in-process today-ISO date), a scenario-order-dependent leak nothing currently asserts
// on but exactly the class of silent cross-test contamination this codebase has been burned by
// before. Called once at the top of each scenario to restore the isolation a fresh module gave
// for free.
function _resetForTests(){
  memFallback=null; usingFallback=false; wasWiped=false; recovered=false;
  mirrorDegraded=false; dbPromise=null; pendingWrites=0; lastRev=0;
}

export { store, storagePressure, _resetForTests };
