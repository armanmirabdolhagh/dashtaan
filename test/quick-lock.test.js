// Regression coverage for the manual quick-conceal control (the 2026-09-04 implementation index task 24, added
// 2026-09-06). The risk: the phone physically changes hands (handed to someone, grabbed) and the
// existing 60s-hidden re-lock leaves the app visibly unlocked for up to a minute. This adds a
// small icon-only header button, gated on lock.enabled, that calls the exact same
// setUnlocked(false) path the 60s timer already uses — instant, no confirm(), and present
// identically under a real session and a decoy session (never hidden in one mode only, which
// would itself be a tell).
//
// Mounts the real <App/> in jsdom via an esbuild bundle — same technique as ui-smoke.test.js —
// but as its own standalone harness (not reusing ui-smoke's shared click-only scenario runner)
// because this needs to type a real PIN and wait on a real PBKDF2 hash, which that runner's step
// vocabulary doesn't support.
// ✅ NEGATIVE-CONTROLLED 2026-09-12. Mutation: wrapped the header button's handler in
// `if(!isDecoy){...}`, i.e. made quick-conceal a no-op under decoy. Result: vector 2 fails ("works
// identically under decoy"). That is the vector that matters most here — a conceal control which
// behaves differently in the two modes is itself the tell, so a test that only proved it works in
// the real session would have missed the point of the feature. Restored and re-run green.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { webcrypto } = require('node:crypto');

// First-visit auto-launch help tours (App.jsx) fire once per screen after unlock and cause React
// state updates on their own timers, unrelated to what this file tests — seed them as already
// seen so they don't interfere with the unlock/quick-lock assertions.
const TOURS_SEEN = { calendar: true, settings: true, profileSettings: true, insights: true, data: true, notifications: true };

after(closeEsbuildSockets);

// Mirrors src/lib.js's hashPin exactly (PBKDF2-SHA256, 600k iterations) so a real PIN can be
// entered through the actual UI and verified by the actual app code, not mocked out.
async function hashPin(pin, salt) {
  const enc = new TextEncoder();
  const keyMaterial = await webcrypto.subtle.importKey('raw', enc.encode(pin), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 600000, hash: 'SHA-256' }, keyMaterial, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}

let harnessPromise = null;
function loadHarness() {
  if (!harnessPromise) {
    harnessPromise = (async () => {
      const entry = `
        import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
        import App from '../src/App.jsx'; import {store,_resetForTests} from '../src/storage.js';
        global.IS_REACT_ACT_ENVIRONMENT=true;
        globalThis.__qlMount = async function(seedExtra){
          _resetForTests();
          const days={}; for(let c=0;c<3;c++)for(let i=0;i<5;i++){const m=4+c;days['2026-0'+m+'-0'+(i+1)]={flow:'medium',symptoms:[],_m:1};}
          const { days: extraDays, ...restExtra } = (seedExtra || {});
          const mergedDays = { ...days, ...(extraDays || {}) };
          await store.set({days:mergedDays,onboarded:true,theme:'dark',calSystem:'jalali',notifSettings:{},trackingGoal:'track',cycleStage:null,lock:null,deleted:{},lastExport:0,doctorVisits:[],reportInclude:{}, ...restExtra});
          const root=createRoot(document.getElementById('root'));
          await act(async()=>{root.render(React.createElement(App));});
          await act(async()=>{await new Promise(r=>setTimeout(r,50));});
          return root;
        };
        globalThis.__qlAct = act;
      `;
      const out = await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' } });
      await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    })();
  }
  return harnessPromise;
}

function setupDom() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  global.localStorage = dom.window.localStorage;
  global.localStorage.clear();
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  let confirmCalls = 0;
  const confirmSpy = () => { confirmCalls++; return true; };
  dom.window.confirm = confirmSpy;
  global.confirm = confirmSpy;
  return { getConfirmCalls: () => confirmCalls };
}

async function typePinAndSubmit(pin) {
  const act = globalThis.__qlAct;
  const input = document.querySelector('input[type="password"]');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, pin);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  const unlockBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'باز کردن');
  await act(async () => {
    unlockBtn.click();
    // real 600k-iteration PBKDF2 needs real wall-clock time to resolve, same as lock-screen.test.js
    await new Promise(r => setTimeout(r, 700));
  });
}

test('quick-lock: present after real unlock, and clicking it re-locks instantly with no confirm()', async () => {
  const { getConfirmCalls } = setupDom();
  await loadHarness();
  const salt = 'saltA';
  const hash = await hashPin('4321', salt);

  const root = await globalThis.__qlMount({ lock: { enabled: true, hash, salt }, seenTours: TOURS_SEEN });

  // App boots locked — LockScreen present, header not yet reachable.
  assert.ok(document.querySelector('[role="dialog"][aria-modal="true"]'), 'LockScreen should render on boot while unlocked=false');

  await typePinAndSubmit('4321');

  assert.equal(document.querySelector('[role="dialog"][aria-modal="true"]'), null, 'LockScreen should be gone after a correct PIN');
  const quickLockBtn = document.querySelector('.head-quicklock-btn');
  assert.ok(quickLockBtn, 'the quick-lock header button should be present once unlocked');
  assert.ok(quickLockBtn.getAttribute('aria-label'), 'quick-lock button must carry an aria-label');

  const act = globalThis.__qlAct;
  await act(async () => {
    quickLockBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });

  assert.ok(document.querySelector('[role="dialog"][aria-modal="true"]'), 'clicking quick-lock should immediately show LockScreen again');
  assert.equal(getConfirmCalls(), 0, 'quick-lock must never call confirm() — that would defeat an instant conceal');

  await act(async () => { root.unmount(); });
});

test('quick-lock: works identically under decoy — locks back to LockScreen, no leak of the real session', async () => {
  setupDom();
  await loadHarness();
  const salt = 'saltB';
  const hash = await hashPin('1111', salt);       // real PIN
  const decoySalt = 'saltB-decoy';
  const decoyHash = await hashPin('2222', decoySalt); // decoy PIN

  const root = await globalThis.__qlMount({
    lock: { enabled: true, hash, salt, decoyHash, decoySalt },
    days: { '2026-04-01': { flow: 'medium', symptoms: [], notes: 'private note only a real session should ever render', _m: 1 } },
    seenTours: TOURS_SEEN,
  });

  await typePinAndSubmit('2222'); // decoy PIN → isDecoy=true

  assert.equal(document.querySelector('[role="dialog"][aria-modal="true"]'), null, 'decoy PIN should also unlock past LockScreen');
  const quickLockBtn = document.querySelector('.head-quicklock-btn');
  assert.ok(quickLockBtn, 'quick-lock button must be present under decoy too — hiding it only in one mode would itself be a tell');

  const htmlBeforeLock = document.getElementById('root').innerHTML;
  assert.ok(!htmlBeforeLock.includes('private note only a real session'), 'decoy view should not already be leaking the stripped note');

  const act = globalThis.__qlAct;
  await act(async () => {
    quickLockBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });

  const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
  assert.ok(dialog, 'quick-lock under decoy should also immediately show the LockScreen');
  const htmlAfterLock = document.getElementById('root').innerHTML;
  assert.ok(!htmlAfterLock.includes('private note only a real session'), 'the re-shown lock screen must not leak any real-session content');

  await act(async () => { root.unmount(); });
});

test('quick-lock: absent when no PIN is set (nothing to conceal into)', async () => {
  setupDom();
  await loadHarness();
  const root = await globalThis.__qlMount({ lock: null, seenTours: TOURS_SEEN });
  assert.equal(document.querySelector('[role="dialog"][aria-modal="true"]'), null, 'no lock configured — app should render unlocked');
  assert.equal(document.querySelector('.head-quicklock-btn'), null, 'quick-lock button should not render when lock.enabled is falsy');
  const act = globalThis.__qlAct;
  await act(async () => { root.unmount(); });
});

// The 60-second re-lock through the mounted app (src/relock.js, 2026-11-12): hide, play with the clocks,
// show. Setting the wall clock back no longer keeps it open; under a minute on both clocks still does.
async function hideAndShow(wallShift, monoShift) {
  const act = globalThis.__qlAct;
  const realNow = Date.now, realPerf = performance.now.bind(performance);
  let hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  try {
    hidden = true;
    await act(async () => { document.dispatchEvent(new window.Event('visibilitychange')); });
    const w0 = realNow(), m0 = realPerf();
    Date.now = () => w0 + wallShift;
    Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => m0 + monoShift });
    hidden = false;
    await act(async () => { document.dispatchEvent(new window.Event('visibilitychange')); });
  } finally {
    Date.now = realNow;
    delete performance.now;
  }
}

test('re-lock: a phone clock set back an hour still re-locks after a real minute away', async () => {
  setupDom();
  await loadHarness();
  const hash = await hashPin('4321', 'saltR');
  const root = await globalThis.__qlMount({ lock: { enabled: true, hash, salt: 'saltR' }, seenTours: TOURS_SEEN });
  try {
    await typePinAndSubmit('4321');
    assert.equal(document.querySelector('[role="dialog"][aria-modal="true"]'), null, 'unlocked');
    await hideAndShow(-3_600_000, 61_000);
    assert.ok(document.querySelector('[role="dialog"][aria-modal="true"]'), 'the clock set back must not keep the app open');
  } finally {
    await globalThis.__qlAct(async () => { root.unmount(); });
  }
});

test('re-lock: back within a minute on both clocks stays open', async () => {
  setupDom();
  await loadHarness();
  const hash = await hashPin('4321', 'saltS');
  const root = await globalThis.__qlMount({ lock: { enabled: true, hash, salt: 'saltS' }, seenTours: TOURS_SEEN });
  try {
    await typePinAndSubmit('4321');
    await hideAndShow(20_000, 20_000);
    assert.equal(document.querySelector('[role="dialog"][aria-modal="true"]'), null, 'a short hide must not lock');
  } finally {
    await globalThis.__qlAct(async () => { root.unmount(); });
  }
});

// 2026-12-23 (fix list P4): an open article stayed mounted behind the lock screen, so the decoy PIN opened onto it.
// Negative control: make lockNow() only setUnlocked(false) and drop setWikiTarget(null) from onDecoy; this vector fails.
test('lock: an open article is gone after the decoy PIN, and after the real one', async () => {
  for (const pin of ['2222', '1111']) {
    setupDom();
    await loadHarness();
    const act = globalThis.__qlAct;
    const settle = ms => act(async () => { await new Promise(r => setTimeout(r, ms)); });
    const click = el => act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
    const root = await globalThis.__qlMount({
      lock: { enabled: true, salt: 'w', hash: await hashPin('1111', 'w'), decoySalt: 'wd', decoyHash: await hashPin('2222', 'wd') }, seenTours: TOURS_SEEN,
    });
    await typePinAndSubmit('1111');
    await click([...document.querySelectorAll('nav.nav button')].find(b => b.textContent.includes('تحلیل')));
    for (let i = 0; i < 60 && !document.querySelector('.wiki-entry-search'); i++) await settle(50);
    await click(document.querySelector('.wiki-entry-search'));
    for (let i = 0; i < 60 && !document.querySelector('.wiki-page'); i++) await settle(50);
    assert.ok(document.querySelector('.wiki-page'), 'fixture sanity: the article page is open');
    await click(document.querySelector('.head-quicklock-btn'));
    await settle(50);
    await typePinAndSubmit(pin);
    assert.equal(document.querySelector('.wiki-page'), null, `after ${pin}`);
    assert.equal(document.querySelector('input[type="password"]'), null, 'and the app is open');
    await act(async () => { root.unmount(); });
  }
});
