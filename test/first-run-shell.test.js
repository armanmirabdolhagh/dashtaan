// src/Root.jsx (2026-11-17): on a CLEAN first run onboarding is drawn before App.jsx has loaded, and
// App.jsx is mounted only once she has finished, to save what she answered. Everyone else waits on
// the splash for App.jsx. Each vector here guards a failure that would otherwise be silent:
//
//   - a returning, wiped or degraded user shown the first-run screen (her data, or App's banner about
//     it, hidden behind a fresh onboarding);
//   - the answers lost, or saved twice, in the hand-over to App.jsx;
//   - the install prompt the browser fires once per page load dying with the first-run screen;
//   - a failed App.jsx download leaving her on the splash for good.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { createFakeIDB } = require('./fake-indexeddb.cjs');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let harness = null;
function loadHarness() {
  if (!harness) {
    harness = esbuild.build({
      stdin: {
        contents: `
          import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
          import { Root, isCleanFirstRun } from '../src/Root.jsx';
          import App from '../src/App.jsx';
          import { ErrorBoundary } from '../src/ErrorBoundary.jsx';
          import { store, _resetForTests } from '../src/storage.js';
          import { hasParkedOnboarding } from '../src/onboardingSession.js';
          global.IS_REACT_ACT_ENVIRONMENT=true;
          globalThis.__shell = { React, act, createRoot, Root, isCleanFirstRun, App, ErrorBoundary, store, _resetForTests, hasParkedOnboarding };
        `,
        resolveDir: path.join(__dirname), loader: 'jsx',
      },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    }).then(out => import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')));
  }
  return harness;
}

// ONE window for the whole file: installPrompt.jsx listens on it at import time, exactly as it does
// on the page, so the bundle has to be imported after it exists and it must not be swapped out.
const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.requestAnimationFrame = cb => setTimeout(cb, 0);
dom.window.confirm = () => { throw new Error('native confirm() called'); };
global.confirm = dom.window.confirm;
global.localStorage = dom.window.localStorage;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });

async function fresh(seed) {
  await loadHarness();
  global.localStorage.clear();
  globalThis.indexedDB = createFakeIDB().indexedDB;
  globalThis.__shell._resetForTests();
  if (seed) await seed(globalThis.__shell.store);
  globalThis.__shell._resetForTests();   // the next store.get() opens the database afresh, as a page load does
}

const tick = ms => globalThis.__shell.act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = el => globalThis.__shell.act(async () => {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 10));
});

// Mounts <ErrorBoundary><Root/></ErrorBoundary> as main.jsx does, with App.jsx's load under the
// test's control. Returns release()/fail() for that load, and unmount() — always call it.
async function mountRoot() {
  const { React, act, createRoot, Root, App, ErrorBoundary } = globalThis.__shell;
  let release; let fail;
  const pending = new Promise((res, rej) => { release = () => res({ default: App }); fail = rej; });
  let calls = 0;
  const loadApp = () => { calls += 1; return calls === 1 ? pending : Promise.reject(new Error('still offline')); };
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(ErrorBoundary, null, React.createElement(Root, { loadApp })));
  });
  await tick(30);
  return {
    release: async () => { release(); await tick(80); },
    fail: async () => { fail(new Error('offline')); },
    calls: () => calls,
    unmount: () => act(async () => { root.unmount(); }),
  };
}

const onOnboarding = () => !!document.querySelector('.btn-signal') && !document.querySelector('.boot');
const onSplash = () => !!document.querySelector('.boot');
const onMainApp = () => !!document.querySelector('nav, .nav');

// Walks the shortest onboarding path (the first life stage, the first option on each later screen)
// to its «شروع کنیم».
async function finishOnboarding() {
  for (let step = 0; step < 30 && onOnboarding(); step += 1) {
    const options = [...document.querySelectorAll('button[aria-pressed="false"]')];
    if (options.length) await click(options[0]);
    const next = document.querySelector('.btn-signal');
    if (next && !next.disabled) { await click(next); continue; }
    const skip = [...document.querySelectorAll('.btn-ghost')].find(b => !b.classList.contains('onboarding-back'));
    assert.ok(skip, `stuck on onboarding screen ${step}`);
    await click(skip);
  }
}

test('isCleanFirstRun: only nothing-stored on healthy storage counts', async () => {
  await loadHarness();
  const { isCleanFirstRun } = globalThis.__shell;
  const healthy = { usingFallback: false, wasWiped: false, recovered: false };
  assert.equal(isCleanFirstRun(null, healthy), true);
  assert.equal(isCleanFirstRun(undefined, healthy), true);
  assert.equal(isCleanFirstRun({ onboarded: false }, healthy), false, 'a stored record (after a wipe of her data) is App.jsx\'s');
  assert.equal(isCleanFirstRun(null, { ...healthy, usingFallback: true }), false, 'the in-memory fallback carries App\'s banner');
  assert.equal(isCleanFirstRun(null, { ...healthy, wasWiped: true }), false, 'a destroyed vault carries App\'s banner');
  assert.equal(isCleanFirstRun(null, { ...healthy, recovered: true }), false);
});

test('a blank install sees onboarding before App.jsx has loaded, and App.jsx saves it once she finishes', async () => {
  await fresh();
  const shell = await mountRoot();
  try {
    assert.ok(onOnboarding(), 'onboarding must be drawn while App.jsx is still loading');
    await finishOnboarding();
    assert.ok(onSplash(), 'finishing before App.jsx arrives shows the splash, not question one again');
    assert.equal(globalThis.__shell.hasParkedOnboarding(), true);
    assert.equal(await globalThis.__shell.store.get(), null, 'Root.jsx must never write storage itself');

    await shell.release();
    await tick(150);
    assert.equal(globalThis.__shell.hasParkedOnboarding(), false, 'App.jsx did not take the parked result');
    const saved = await globalThis.__shell.store.get();
    assert.ok(saved && saved.onboarded !== false && saved.profile, 'App.jsx did not save what she answered');
    assert.ok(saved.profile.completedAt, 'the profile App.jsx saved is not the onboarding result');
    assert.ok(onMainApp(), 'the main app did not render after the hand-over');
  } finally {
    await shell.unmount();
  }
});

test('the install prompt caught on the first-run screen still installs from the app afterwards', async () => {
  await fresh();
  const shell = await mountRoot();
  try {
    let prompted = 0;
    const bip = new window.Event('beforeinstallprompt', { cancelable: true });
    bip.prompt = () => { prompted += 1; };
    bip.userChoice = Promise.resolve({ outcome: 'accepted' });
    await globalThis.__shell.act(async () => { window.dispatchEvent(bip); });
    assert.equal(bip.defaultPrevented, true, 'the browser\'s own mini-infobar must be suppressed');
    assert.ok(document.querySelector('.install-banner'), 'the first-run screen did not offer the install');

    await finishOnboarding();
    await shell.release();
    await tick(150);
    const button = document.querySelector('.install-banner .ib-install');
    assert.ok(button, 'the app lost the install prompt that fired on the first-run screen');
    await click(button);
    assert.equal(prompted, 1);
  } finally {
    await shell.unmount();
  }
});

test('a returning user never sees the first-run screen', async () => {
  await fresh(store => store.set({ onboarded: true, days: {}, profile: { lifeStage: 'reproductive', intents: [], completedAt: '2026-11-01' } }));
  const shell = await mountRoot();
  try {
    assert.ok(onSplash(), 'a stored profile must wait on the splash for App.jsx');
    assert.ok(!document.querySelector('.btn-signal'), 'onboarding was drawn for a returning user');
    await shell.release();
    await tick(150);
    assert.ok(onMainApp());
  } finally {
    await shell.unmount();
  }
});

test('storage that cannot open goes to App.jsx, whose onboarding warns that nothing will be kept', async () => {
  // The in-memory fallback: nothing stored, but saving will not survive the tab — App.jsx's banner
  // says so, and the clean first-run screen has no banner. (The fake IndexedDB cannot stage the
  // other two cases, a destroyed vault and a mirror recovery; isCleanFirstRun's table covers them.)
  await fresh();
  globalThis.indexedDB = { open() { throw new Error('IndexedDB blocked'); } };
  const shell = await mountRoot();
  try {
    assert.ok(onSplash(), 'degraded storage must not get the clean first-run screen');
    await shell.release();
    await tick(150);
    assert.ok(onOnboarding(), 'App.jsx should be onboarding her');
    assert.ok(document.querySelector('.storage-banner'), 'App.jsx\'s storage warning is missing');
  } finally {
    await shell.unmount();
  }
});

test('if App.jsx cannot be downloaded, she gets the error screen, not an endless splash', async () => {
  await fresh(store => store.set({ onboarded: true, days: {}, profile: { lifeStage: 'reproductive', intents: [], completedAt: '2026-11-01' } }));
  const shell = await mountRoot();
  const quiet = console.error;
  console.error = () => {};   // React logs the boundary's caught error
  try {
    await shell.fail();
    await tick(5000);         // two retries, 1.5 s and 3 s apart
    assert.equal(shell.calls(), 3, 'App.jsx should be retried twice before giving up');
    assert.ok(!onSplash(), 'still on the splash after every retry failed');
    assert.ok(document.body.textContent.length > 0 && !document.querySelector('.btn-signal'));
  } finally {
    console.error = quiet;
    await shell.unmount();
  }
});

test('main.jsx renders Root with App.jsx loaded dynamically, and the build guard lists what must stay off first paint', () => {
  const fs = require('node:fs');
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.jsx'), 'utf8');
  assert.doesNotMatch(main, /^import[^;]*from '\.\/App\.jsx'/m,
    'a static import of App.jsx in main.jsx puts the whole app back in front of the first screen');
  assert.match(main, /import\('\.\/App\.jsx'\)/, 'main.jsx must load App.jsx dynamically');
  assert.match(main, /<Root loadApp=\{loadApp\}\/>/, 'main.jsx must render Root, not App');
  const vite = fs.readFileSync(path.join(__dirname, '..', 'vite.config.js'), 'utf8');
  for (const file of ['App.jsx', 'components.jsx', 'engine.js', 'icons.jsx', 'content.fa.js']) {
    assert.match(vite, new RegExp(`\\['${file.replace('.', '\\.')}', `),
      `guardFirstPaint no longer lists ${file}: nothing would notice it creeping back onto the first paint`);
  }
});
