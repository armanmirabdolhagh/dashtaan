// setAppLocale is ASYNC (it waits for the picked bundle), and two things went wrong in that window
// (found 2026-12-13, while carrying the first-run language into App.jsx):
//
//   1. ANOTHER SAVE REVERTED THE STORED LANGUAGE. saveAll({locale}) stored the new value and put it
//      in savedStateRef, but any re-render before the bundle arrived rebuilt savedStateRef from React
//      state — still the OLD locale — so the next saveAll for an unrelated field (the calendar, a
//      seen-tour flag) read `cur.locale` and wrote the old language back. The screen then switched,
//      storage did not, and the next launch opened in the language she had left.
//   2. TWO PICKS COULD LAND OUT OF ORDER. Picking a slow bundle and then a fast one applied the slow
//      one last: storage held the second pick, the screen showed the first.
//
// Both are driven through the real Settings picker with bundle loads the test releases by hand, and
// both assert the stored value AND what is on screen.
//
// Negative controls, run before committing (each reverted after):
//   - drop the line that re-applies localeTargetRef after the render-scope savedStateRef rebuild
//       -> "another save" fails (stored 'fa')
//   - drop the `localeTargetRef.current===next` check in setAppLocale's .then
//       -> "two picks" fails (screen in Arabic, storage in English)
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

let harness = null;
function loadHarness() {
  if (!harness) {
    harness = esbuild.build({
      stdin: {
        // Each locale's load is a promise the test settles: `gate(code)` holds the NEXT load of that
        // locale until `release(code)`. Ungated locales resolve at once.
        contents: `
          import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
          import App from '../src/App.jsx';
          import { store, _resetForTests } from '../src/storage.js';
          import { registerBundleLoader } from '../src/i18n.js';
          import { setLocale } from '../src/locale-core.js';
          import { MESSAGES_EN } from '../src/messages.en.js';
          import { MESSAGES_AR } from '../src/messages.ar.js';
          import { MESSAGES_FA } from '../src/messages.fa.js';
          const held = new Map();
          const gates = new Set();
          const loader = (code, messages) => () => {
            if (!gates.has(code)) return Promise.resolve(messages);
            gates.delete(code);
            return new Promise(res => held.set(code, () => res(messages)));
          };
          registerBundleLoader('en', loader('en', MESSAGES_EN));
          registerBundleLoader('ar', loader('ar', MESSAGES_AR));
          const gate = code => gates.add(code);
          const release = code => { const r = held.get(code); held.delete(code); if (r) r(); return !!r; };
          global.IS_REACT_ACT_ENVIRONMENT=true;
          globalThis.__race = { React, act, createRoot, App, store, _resetForTests, setLocale, gate, release, MESSAGES_FA };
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

const act = fn => globalThis.__race.act(fn);
const tick = ms => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = el => act(async () => {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 20));
});

// A returning Persian user, on Settings with the language list open.
async function mountOnSettings() {
  await loadHarness();
  const r = globalThis.__race;
  global.localStorage.clear();
  globalThis.indexedDB = createFakeIDB().indexedDB;
  r._resetForTests();
  r.setLocale('fa');
  await r.store.set({ onboarded: true, locale: 'fa', calSystem: 'jalali', days: {},
    profile: { lifeStage: 'reproductive', intents: [], completedAt: '2026-11-01' } });
  r._resetForTests();
  const root = r.createRoot(document.getElementById('root'));
  await act(async () => { root.render(r.React.createElement(r.App)); });
  await tick(150);
  const gear = [...document.querySelectorAll('button.iconbtn')].find(b => b.getAttribute('aria-label') === r.MESSAGES_FA['app.nav.settingsAria']);
  assert.ok(gear, 'no settings button in the header');
  await click(gear);
  const summary = document.querySelector('[data-setting="language"] .settings-disclosure-summary');
  assert.ok(summary, 'the language row is missing from Settings');
  await click(summary);
  return { unmount: () => act(async () => { root.unmount(); }) };
}

const langButton = code => {
  const span = document.querySelector(`.settings-lang-option .settings-lang-native[lang="${code}"]`);
  assert.ok(span, `no language option for ${code}`);
  return span.closest('button');
};
const navLabel = () => document.querySelector('nav.nav')?.getAttribute('aria-label');
const html = () => ({ lang: document.documentElement.getAttribute('lang'), dir: document.documentElement.getAttribute('dir') });

test('another save while the picked bundle is loading does not revert the stored language', async () => {
  const shell = await mountOnSettings();
  try {
    const r = globalThis.__race;
    r.gate('en');
    await click(langButton('en'));
    // Two unrelated saves land while English is still loading. TWO, because the first one's own
    // setState is the re-render that rebuilds savedStateRef from React state; the second save is
    // the one that reads it. (One save, or a save with no render before the next, never showed it.)
    await click(document.querySelector('.settings-cal-toggle button:nth-child(2)'));
    await click(document.querySelector('.settings-cal-toggle button:nth-child(1)'));
    assert.equal(r.release('en'), true, 'the English load was never held: the vector did not reach the race');
    await tick(100);
    const saved = await r.store.get();
    assert.equal(saved.calSystem, 'jalali', 'the unrelated saves were lost');
    assert.equal(saved.locale, 'en', 'an unrelated save wrote the previous language back over her pick');
    assert.equal(navLabel(), EN['app.nav.mainAria'], 'the screen did not switch to English');
    assert.deepEqual(html(), { lang: 'en', dir: 'ltr' });
  } finally { await shell.unmount(); }
});

test('two picks in a row end on the second, on screen and in storage, whatever order the bundles land in', async () => {
  const shell = await mountOnSettings();
  try {
    const r = globalThis.__race;
    // Arabic has not been loaded in this file yet, so its gate holds; English is cached by the test
    // above and lands at once.
    r.gate('ar');
    await click(langButton('ar'));
    await click(langButton('en'));
    await tick(50);
    assert.equal(r.release('ar'), true, 'the Arabic load was never held: the vector did not reach the race');
    await tick(100);
    const saved = await r.store.get();
    assert.equal(saved.locale, 'en', 'storage must hold her last pick');
    assert.equal(navLabel(), EN['app.nav.mainAria'], 'a superseded load switched the screen back to Arabic');
    assert.deepEqual(html(), { lang: 'en', dir: 'ltr' });
  } finally { await shell.unmount(); }
});
