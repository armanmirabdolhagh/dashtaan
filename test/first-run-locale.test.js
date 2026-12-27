// The interface language on a clean first run (2026-12-13): detected from the phone, switchable on
// the first question, and handed to App.jsx through the parked onboarding result. Each vector
// asserts the DOM — the words and <html dir> she actually sees — and where the choice has a stored
// result too, both (AGENTS.md: storage can be right while the screen is wrong).
//
// Negative controls, run before committing (each made the named vector fail, then was reverted):
//   - detectLocale keeping the region subtag (no split)            -> "detectLocale" fails
//   - Root calling showLocale('fa') instead of the detected locale  -> "detected locale" fails
//   - FirstRunOnboarding's lang/dir effect removed                 -> "picking a language" fails (dir)
//   - Root's onDone dropping `locale` from the parked writes       -> "survives into App" fails (the
//                                                                     parked-contract assertion)
//   - App.jsx's useState(getLocale) back to useState('fa')         -> "survives into App" fails in
//     BOTH cases: (en) on the recorded <html dir> sequence (an RTL frame on mount), (ar) on the
//     recorded <html lang> sequence ('fa' on mount; its dir is RTL either way, so only lang shows
//     it). Before setAppLocale's own race was fixed (localeTargetRef; test/locale-save-race.test.js)
//     this mutation also made the stored locale come back 'fa'; it no longer does.
//   - Root detecting regardless of isCleanFirstRun                  -> "a stored locale wins" fails
//   - showLocale switching even when the bundle failed to load      -> "a bundle that cannot load" fails
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { createFakeIDB } = require('./fake-indexeddb.cjs');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const EN = require('../src/messages/en.json');
const AR = require('../src/messages/ar.json');

let harness = null;
function loadHarness() {
  if (!harness) {
    harness = esbuild.build({
      stdin: {
        // Loaders registered the way main.jsx registers them, minus the dynamic import(). Spanish
        // gets NO loader: it stands in for a shipped locale whose chunk cannot be fetched offline.
        contents: `
          import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
          import { Root } from '../src/Root.jsx';
          import App from '../src/App.jsx';
          import { ErrorBoundary } from '../src/ErrorBoundary.jsx';
          import { store, _resetForTests } from '../src/storage.js';
          import { registerBundleLoader } from '../src/i18n.js';
          import { setLocale, getLocale } from '../src/locale-core.js';
          import { detectLocale, browserLanguages } from '../src/localeDetect.js';
          import { parkCompletedOnboarding, takeParkedOnboarding } from '../src/onboardingSession.js';
          import { MESSAGES_EN } from '../src/messages.en.js';
          import { MESSAGES_AR } from '../src/messages.ar.js';
          registerBundleLoader('en', () => Promise.resolve(MESSAGES_EN));
          registerBundleLoader('ar', () => Promise.resolve(MESSAGES_AR));
          global.IS_REACT_ACT_ENVIRONMENT=true;
          globalThis.__fl = { React, act, createRoot, Root, App, ErrorBoundary, store, _resetForTests, setLocale, getLocale, detectLocale, browserLanguages, parkCompletedOnboarding, takeParkedOnboarding };
        `,
        resolveDir: path.join(__dirname), loader: 'jsx',
      },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    }).then(out => import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')));
  }
  return harness;
}

const dom = new JSDOM('<!doctype html><html lang="fa" dir="rtl"><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.requestAnimationFrame = cb => setTimeout(cb, 0);
dom.window.confirm = () => { throw new Error('native confirm() called'); };
global.confirm = dom.window.confirm;
global.localStorage = dom.window.localStorage;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });

// What the phone says she reads.
const setPhoneLanguages = langs => Object.defineProperty(dom.window.navigator, 'languages', { value: langs, configurable: true });

async function fresh(seed) {
  await loadHarness();
  const fl = globalThis.__fl;
  global.localStorage.clear();
  globalThis.indexedDB = createFakeIDB().indexedDB;
  fl._resetForTests();
  fl.setLocale('fa');   // a page load starts at the module default
  document.documentElement.setAttribute('lang', 'fa');
  document.documentElement.setAttribute('dir', 'rtl');
  if (seed) await seed(fl.store);
  fl._resetForTests();
}

const tick = ms => globalThis.__fl.act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = el => globalThis.__fl.act(async () => {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 10));
});
const choose = (select, value) => globalThis.__fl.act(async () => {
  select.value = value;
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  await new Promise(r => setTimeout(r, 20));
});

async function mountRoot() {
  const { React, act, createRoot, Root, App, ErrorBoundary } = globalThis.__fl;
  let release;
  const pending = new Promise(res => { release = () => res({ default: App }); });
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(ErrorBoundary, null, React.createElement(Root, { loadApp: () => pending })));
  });
  await tick(40);
  return {
    release: async () => { release(); await tick(150); },
    unmount: () => act(async () => { root.unmount(); }),
  };
}

const onOnboarding = () => !!document.querySelector('.btn-signal') && !document.querySelector('.boot');
const langSelect = () => document.querySelector('select.onboarding-lang-select');
const html = () => ({ lang: document.documentElement.getAttribute('lang'), dir: document.documentElement.getAttribute('dir') });
const bodyText = () => document.body.textContent;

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

test('detectLocale: base language against the shipped bundles, in the phone\'s order, Persian otherwise', async () => {
  await loadHarness();
  const { detectLocale, browserLanguages } = globalThis.__fl;
  const shipped = ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];
  assert.equal(detectLocale(['ar-SY'], shipped), 'ar', 'a region subtag must match its base language');
  assert.equal(detectLocale(['en-GB', 'fa-IR'], shipped), 'en');
  assert.equal(detectLocale(['hy-AM', 'ru-RU'], shipped), 'hy');
  assert.equal(detectLocale(['FR_ca'], shipped), 'fr', 'case and underscore forms seen in older WebViews');
  assert.equal(detectLocale(['de-DE', 'es-MX'], shipped), 'es', 'an unshipped first choice must not end the walk');
  assert.equal(detectLocale(['de-DE', 'zh'], shipped), 'fa', 'nothing shipped → Persian');
  assert.equal(detectLocale([], shipped), 'fa');
  assert.equal(detectLocale(undefined, shipped), 'fa');
  assert.equal(detectLocale(['en'], ['fa', 'ar']), 'fa', 'a language this build cannot offer is never picked');
  assert.deepEqual(browserLanguages({ languages: [], language: 'ps-AF' }), ['ps-AF'], 'navigator.language when languages is empty');
  assert.deepEqual(browserLanguages(null), []);
});

test('a clean first run opens in the detected locale: its words, its lang, its direction', async () => {
  await fresh();
  setPhoneLanguages(['en-US', 'fa']);
  const shell = await mountRoot();
  try {
    assert.ok(onOnboarding(), 'onboarding was not drawn');
    assert.ok(bodyText().includes(EN['onboarding.lifeStage.sub']), 'the first question is not in English');
    assert.deepEqual(html(), { lang: 'en', dir: 'ltr' });
    assert.equal(langSelect().value, 'en', 'the switch must show the language on screen');
  } finally { await shell.unmount(); }

  await fresh();
  setPhoneLanguages(['ar-SY']);
  const second = await mountRoot();
  try {
    assert.ok(bodyText().includes(AR['onboarding.lifeStage.sub']), 'ar-SY must open in Arabic');
    assert.deepEqual(html(), { lang: 'ar', dir: 'rtl' });
  } finally { await second.unmount(); }

  await fresh();
  setPhoneLanguages(['de-DE']);
  const third = await mountRoot();
  try {
    assert.equal(langSelect().value, 'fa', 'an unshipped language falls back to Persian');
    assert.deepEqual(html(), { lang: 'fa', dir: 'rtl' });
  } finally { await third.unmount(); }
});

test('picking a language on the first screen re-renders it at once: words AND direction', async () => {
  await fresh();
  setPhoneLanguages(['fa-IR']);
  const shell = await mountRoot();
  try {
    const select = langSelect();
    assert.ok(select, 'the first question has no language switch');
    const names = [...select.options].map(o => o.textContent);
    for (const endonym of ['فارسی', 'العربية', 'English']) assert.ok(names.includes(endonym), `missing endonym ${endonym}`);
    assert.ok(!bodyText().includes(EN['onboarding.lifeStage.sub']));
    // In Persian the label is «Language», in English: the one who needs the switch cannot read «زبان» (2026-12-26).
    const langLabel = () => document.querySelector('.onboarding-lang-label').textContent;
    assert.equal(langLabel(), 'Language');

    await choose(select, 'en');
    assert.ok(bodyText().includes(EN['onboarding.lifeStage.sub']), 'the screen did not switch to English');
    assert.deepEqual(html(), { lang: 'en', dir: 'ltr' }, '<html dir> must flip with the language');
    assert.equal(langSelect().value, 'en');

    await choose(langSelect(), 'ar');
    assert.ok(bodyText().includes(AR['onboarding.lifeStage.sub']), 'the screen did not switch to Arabic');
    assert.deepEqual(html(), { lang: 'ar', dir: 'rtl' });
    assert.equal(langLabel(), AR['settings.language.label'], 'in any other language the label is that language\'s own word');
    assert.ok(!document.body.innerHTML.includes('onboarding.'), 'a raw message key reached the screen');

    // Only the first question carries it.
    await click(document.querySelector('button[aria-pressed="false"]'));
    assert.ok(!langSelect(), 'the switch must not follow her past the first question');
  } finally { await shell.unmount(); }
});

test('a bundle that cannot load leaves the screen as it was, and detection falls back to Persian', async () => {
  await fresh();
  setPhoneLanguages(['es-ES']);
  const shell = await mountRoot();
  try {
    assert.ok(onOnboarding());
    assert.deepEqual(html(), { lang: 'fa', dir: 'rtl' }, 'an unloadable detected locale must not set LTR over Persian text');
    assert.equal(langSelect().value, 'fa');
    await choose(langSelect(), 'es');
    assert.deepEqual(html(), { lang: 'fa', dir: 'rtl' }, 'a failed pick must leave the screen alone');
    assert.equal(globalThis.__fl.getLocale(), 'fa');
  } finally { await shell.unmount(); }
});

// One LTR and one RTL locale, so a wrong direction on either side of the script divide is visible.
// Every lang and dir <html> takes during the hand-over is recorded, not just the last one: App.jsx's
// lang/dir effect runs on mount, and if its React locale started anywhere but the module locale it
// would paint the splash and the first frame of the app in that locale instead. `lang` is what the
// ar case needs: a stray 'fa' has the same direction as 'ar', so a dir check alone cannot see it.
// Recorded from each mutation's OLD value plus the final one, so values set within one batch are
// not lost to a callback that only sees the latest.
for (const [code, dir, messages, cal] of [['en', 'ltr', EN, 'gregorian'], ['ar', 'rtl', AR, 'hijri']]) {
  test(`the choice survives into App after onboarding: stored, and on screen (${code})`, async () => {
    await fresh();
    setPhoneLanguages(['fa-IR']);
    const shell = await mountRoot();
    try {
      await choose(langSelect(), code);
      await finishOnboarding();
      // The contract with App.jsx, checked directly: the parked result carries the language.
      const parked = globalThis.__fl.takeParkedOnboarding();
      assert.equal(parked && parked.writes && parked.writes.locale, code, 'Root must park the chosen locale in writes');
      // The language brings its calendar (calendarDefault.js, 2026-12-26).
      assert.equal(parked.writes.calSystem, cal, `Root must park ${code}'s calendar in writes`);
      globalThis.__fl.parkCompletedOnboarding(parked);
      const records = [];
      const observer = new window.MutationObserver(list => records.push(...list));
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dir', 'lang'], attributeOldValue: true });
      await shell.release();
      await tick(150);
      records.push(...observer.takeRecords());
      observer.disconnect();
      const seen = attr => [...records.filter(r => r.attributeName === attr).map(r => r.oldValue),
        document.documentElement.getAttribute(attr)];
      const dirs = seen('dir');
      const langs = seen('lang');
      assert.ok(dirs.every(d => d === dir),
        `<html dir> left ${dir} during the hand-over to App: ${dirs.join(' → ')}`);
      assert.ok(langs.every(l => l === code),
        `<html lang> left ${code} during the hand-over to App: ${langs.join(' → ')}`);
      const saved = await globalThis.__fl.store.get();
      assert.equal(saved && saved.locale, code, 'App.jsx did not persist the language picked on the first screen');
      assert.equal(saved.calSystem, cal, `App.jsx did not persist ${code}'s calendar`);
      const nav = document.querySelector('nav.nav');
      assert.ok(nav, 'the main app did not render');
      assert.equal(nav.getAttribute('aria-label'), messages['app.nav.mainAria'], `the main app is not in ${code}`);
      assert.deepEqual(html(), { lang: code, dir });
    } finally { await shell.unmount(); }
  });
}

test('a stored locale wins over the phone\'s: no detection for a returning or wiped user', async () => {
  // A wiped vault keeps its locale (wipeAll) and goes to App.jsx's onboarding, not Root's.
  await fresh(store => store.set({ onboarded: false, locale: 'ar', days: {} }));
  setPhoneLanguages(['en-US']);
  const shell = await mountRoot();
  try {
    assert.ok(!onOnboarding(), 'a stored record must not get the clean first-run screen');
    assert.equal(globalThis.__fl.getLocale(), 'fa', 'Root must not apply detection when something is stored');
    await shell.release();
    await tick(150);
    assert.ok(onOnboarding(), 'App.jsx should be onboarding her');
    assert.ok(bodyText().includes(AR['onboarding.lifeStage.sub']), 'the stored Arabic must win over the phone\'s English');
    assert.deepEqual(html(), { lang: 'ar', dir: 'rtl' });
    // App.jsx's own onboarding offers the same switch, through setAppLocale.
    await choose(langSelect(), 'en');
    await tick(50);
    assert.ok(bodyText().includes(EN['onboarding.lifeStage.sub']));
    assert.deepEqual(html(), { lang: 'en', dir: 'ltr' });
  } finally { await shell.unmount(); }
});

