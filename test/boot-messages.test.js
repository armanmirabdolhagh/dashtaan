// The Persian BOOT SUBSET (2026-11-16). In the app build, i18n.js's static import of messages.fa.js
// is served `src/messages.fa.boot.js` instead (vite.config.js, serveFaBootSubsetToTheApp) and the
// full bundle loads after first paint through main.jsx's `fa` loader. Every OTHER test bundles the
// real messages.fa.js, so none of them can see what a first-run user sees before that load lands.
// This file reproduces the app build's swap with an esbuild plugin and checks four things, each of
// which fails silently in the app:
//
//   1. the generated file matches its generator, and copies messages.fa.js verbatim;
//   2. i18n.js treats the subset as INCOMPLETE until the loader completes it, for every locale;
//   3. every onboarding branch renders with no raw key while ONLY the subset is loaded;
//   4. finishing onboarding holds the splash until the full bundle settles, then the app renders
//      with no raw key.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { createFakeIDB } = require('./fake-indexeddb.cjs');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const ROOT = path.resolve(__dirname, '..');
const BOOT_FILE = path.join(ROOT, 'src/messages.fa.boot.js');

// The same swap vite.config.js makes in the app build: this specifier, from i18n.js only.
const serveBootSubset = {
  name: 'serve-boot-subset',
  setup(build) {
    build.onResolve({ filter: /(^|[/\\])messages\.fa\.js$/ }, args =>
      (/[\\/]src[\\/]i18n\.js$/.test(args.importer) ? { path: BOOT_FILE } : undefined));
  },
};

async function importBundled(entry) {
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(ROOT, 'test'), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    plugins: [serveBootSubset],
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
}

let fullMessages = null;
async function full() {
  if (!fullMessages) fullMessages = (await import('../src/messages.fa.js')).MESSAGES_FA;
  return fullMessages;
}
async function boot() {
  return (await import('../src/messages.fa.boot.js')).MESSAGES_FA;
}

test('messages.fa.boot.js is exactly what scripts/build-sw-messages.cjs produces', () => {
  const fresh = execFileSync('node', ['scripts/build-sw-messages.cjs', '--check-boot'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  assert.equal(fs.readFileSync(BOOT_FILE, 'utf8'), fresh,
    'src/messages.fa.boot.js is out of date (or was hand-edited). Run:\n  node scripts/build-sw-messages.cjs');
});

test('the boot subset is a verbatim, marked, strictly smaller projection of messages.fa.js', async () => {
  const F = await full();
  const B = await boot();
  const keys = Object.keys(B);
  assert.ok(keys.length > 50, `only ${keys.length} keys — the generator has stopped reaching the onboarding branch`);
  assert.ok(keys.length < Object.keys(F).length / 4,
    `${keys.length} keys — the subset has grown toward the whole bundle and the first-paint saving is gone`);
  assert.deepEqual(keys.filter(k => B[k] !== F[k]), [], 'boot values must be copied verbatim');
  assert.equal(B[Symbol.for('dashtanFaBootSubset')], true,
    'without the marker i18n.js treats the subset as COMPLETE and never loads the rest');
  // Sampled across the reachability paths: Onboarding's own literals, a labelKey catalog it reaches
  // through profileControls.js, a picker from components.jsx, App's onboarding branch, ErrorBoundary.
  for (const k of ['onboarding.footer.nextButton', 'lifeStageOption.pregnant.label', 'intentOption.avoid.label',
                   'jalaliPicker.aria.month', 'app.banner.storageCleared', 'errorBoundary.screen.title']) {
    assert.ok(Object.hasOwn(B, k), `${k} missing from the boot subset`);
  }
});

test('i18n.js treats the subset as incomplete until the fa loader completes it', async () => {
  await importBundled(`
    import * as i18n from '../src/i18n.js';
    import { setLocale } from '../src/locale-core.js';
    globalThis.__bootI18n = { ...i18n, setLocale };
  `);
  const { t, isBundleLoaded, ensureBundle, registerBundleLoader, setLocale } = globalThis.__bootI18n;
  const F = await full();
  const B = await boot();
  const outside = Object.keys(F).find(k => !Object.hasOwn(B, k) && !/\{/.test(F[k]));
  setLocale('fa');
  assert.equal(isBundleLoaded('fa'), false, 'a boot subset must not count as loaded');
  assert.equal(t('onboarding.footer.nextButton'), F['onboarding.footer.nextButton']);
  assert.equal(t(outside), outside, 'precondition: a key outside the subset is not yet resolvable');

  // Asking for ANOTHER locale must complete Persian too: it is that locale's key-by-key fallback.
  let faLoads = 0;
  registerBundleLoader('fa', async () => { faLoads += 1; return F; });
  registerBundleLoader('en', async () => ({}));
  assert.equal(await ensureBundle('en'), true);
  assert.equal(faLoads, 1, 'ensureBundle(en) did not load the Persian fallback');
  assert.equal(isBundleLoaded('fa'), true);
  assert.equal(t(outside), F[outside]);
  assert.equal(await ensureBundle('fa'), true);
  assert.equal(faLoads, 1, 'a completed bundle must not be fetched again');
});

// ---- The real first run, on the subset alone ---------------------------------------------------

// The full bundle is HELD for this whole file: no walk may depend on it having landed. Released
// once, by the last test. ONE pending load, because i18n.js caches the in-flight promise and, once a
// load has completed, never treats Persian as partial again in this module graph.
let releaseFull;
const heldFull = new Promise(r => { releaseFull = r; });

let harness = null;
function loadHarness() {
  if (!harness) {
    harness = importBundled(`
      import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
      import App from '../src/App.jsx'; import {store,_resetForTests} from '../src/storage.js';
      import { registerBundleLoader } from '../src/i18n.js';
      global.IS_REACT_ACT_ENVIRONMENT=true;
      globalThis.__boot = { React, act, createRoot, App, store, _resetForTests, registerBundleLoader };
    `).then(() => globalThis.__boot.registerBundleLoader('fa', () => heldFull));
  }
  return harness;
}

async function freshDom() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  dom.window.confirm = () => { throw new Error('native confirm() called'); };
  global.confirm = dom.window.confirm;
  global.localStorage = dom.window.localStorage;
  global.localStorage.clear();
  globalThis.indexedDB = createFakeIDB().indexedDB;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  await loadHarness();
}

const tick = ms => globalThis.__boot.act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = el => globalThis.__boot.act(async () => {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 10));
});

let leakCandidates = null;
async function rawKeysOnScreen() {
  if (!leakCandidates) {
    const F = await full();
    const B = await boot();
    leakCandidates = Object.keys(F).filter(k => !Object.hasOwn(B, k));
  }
  const html = document.getElementById('root').innerHTML;
  return leakCandidates.filter(k => html.includes(k));
}

// Walks onboarding from a blank install, picking life stage `stageIndex` and then, on every later
// screen, the first or last unpressed option before «next». Returns the screens it passed.
// Nothing is stored first: a genuinely blank install, the case the boot subset exists for. (A
// stored profile — even one with onboarded:false, as after a wipe — makes App wait for the full
// bundle before it renders anything, which is correct but is not this path.) `inspect` runs while
// the app is still mounted; the root is unmounted even when an assertion fails, or the app's
// heartbeat interval keeps the test process alive.
async function walkOnboarding(stageIndex, pick, inspect) {
  const { React, act, createRoot, App, _resetForTests } = globalThis.__boot;
  _resetForTests();
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(App)); });
  try {
    await tick(50);
    const screens = await walkScreens(stageIndex, pick);
    if (inspect) await inspect(screens);
  } finally {
    await act(async () => { root.unmount(); });
  }
}

async function walkScreens(stageIndex, pick) {
  const screens = [];
  for (let step = 0; step < 30; step += 1) {
    const leaked = await rawKeysOnScreen();
    assert.deepEqual(leaked, [], `raw keys on onboarding screen ${step} (life stage #${stageIndex}, ${pick}):\n` +
      '  the boot subset is missing what this screen renders. Re-run node scripts/build-sw-messages.cjs; ' +
      'if that does not add them, the generator cannot reach the component that renders them.');
    if (document.querySelector('.boot')) break;   // finished: App holds the splash for the full bundle
    screens.push(document.querySelector('.card')?.textContent.slice(0, 40));
    const options = [...document.querySelectorAll('button[aria-pressed="false"]')];
    if (step === 0) {
      assert.ok(options[stageIndex], `life-stage option #${stageIndex} not found`);
      await click(options[stageIndex]);
    } else if (options.length) {
      await click(pick === 'first' ? options[0] : options[options.length - 1]);
    }
    // The date screens start EMPTY (JalaliPicker startEmpty, 2026-11-29) and «بعدی» waits for a
    // date, so pick one the way she would: the first offered value of the first empty field.
    const emptyField = [...document.querySelectorAll('select')].find(sel => sel.value === '');
    const firstValue = emptyField && [...emptyField.options].find(o => o.value && !o.disabled);
    if (firstValue) {
      await globalThis.__boot.act(async () => {
        emptyField.value = firstValue.value;
        emptyField.dispatchEvent(new window.Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 10));
      });
    }
    const next = document.querySelector('.btn-signal');
    if (next && !next.disabled) { await click(next); continue; }
    const skip = [...document.querySelectorAll('.btn-ghost')].find(b => !b.classList.contains('onboarding-back'));
    assert.ok(skip, `stuck on onboarding screen ${step} (life stage #${stageIndex}, ${pick}): nothing to advance with`);
    await click(skip);
    const after = document.querySelector('.btn-signal');
    if (after && !after.disabled) await click(after);
  }
  return screens;
}

test('every onboarding branch renders from the boot subset alone, with no raw key', async () => {
  await freshDom();
  const { LIFE_STAGE_OPTIONS } = await import('../src/profileControls.js');
  for (let i = 0; i < LIFE_STAGE_OPTIONS.length; i += 1) {
    for (const pick of ['first', 'last']) {
      await freshDom();
      await walkOnboarding(i, pick, screens => {
        assert.ok(screens.length >= 1, 'the walk never reached an onboarding screen');
        assert.ok(document.querySelector('.boot'),
          `life stage #${i} (${pick}) never finished onboarding in 30 screens`);
      });
    }
  }
});

test('finishing onboarding holds the splash until the full bundle lands, then renders with no raw key', async () => {
  await freshDom();
  await walkOnboarding(4, 'first', async () => {   // reproductive: the longest path
    await tick(100);
    assert.ok(document.querySelector('.boot'),
      'the app left the splash while only the boot subset was loaded — every onboarded screen would show raw keys');
    releaseFull(await full());
    await tick(100);
    assert.equal(document.querySelector('.boot'), null, 'the splash stayed up after the full bundle landed');
    assert.ok(document.querySelector('nav, .nav'), 'the main app did not render after onboarding');
    assert.deepEqual(await rawKeysOnScreen(), [], 'raw keys on the first screen after onboarding');
  });
});

test('the wiring points still exist — each is silent when removed', () => {
  const vite = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8');
  // A plugin that is never registered never runs its own self-checks, so presence is asserted here.
  assert.match(vite, /plugins: \[\s*serveFaBootSubsetToTheApp\(\),/,
    'vite.config.js no longer registers serveFaBootSubsetToTheApp: the full Persian bundle is back ' +
    'on the first-paint critical path, and nothing else reports it');
  assert.match(vite, /if \(served === 0\) \{\s*throw new Error\(/,
    'the plugin must fail the build when it never matches');
  assert.match(vite, /plugins: \[\s*serveFaBootSubsetToTheApp\(\),\s*guardFirstPaint\(\),/,
    'vite.config.js must register guardFirstPaint, which fails the build when the full bundle is ' +
    'statically reachable from the entry');
  assert.match(vite, /\['messages\.fa\.js', /, 'guardFirstPaint must list the full Persian bundle');
  const main = fs.readFileSync(path.join(ROOT, 'src/main.jsx'), 'utf8');
  assert.match(main, /registerBundleLoader\('fa', \(\) => import\('\.\/messages\.fa\.js'\)/,
    'main.jsx must register the full Persian loader, or Persian stays a boot subset for good');
  const app = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8');
  assert.match(app, /const ready=storeReady&&\(!onboarded\|\|faSettled\);/,
    'App.jsx must keep onboarded screens (and ready-gated effects) waiting for the full bundle');
});
