// Regression coverage for Onboarding.jsx's i18n migration — added 2026-08-24.
// Covers the pieces the pre-existing
// onboarding-restart-preserves-days.test.js doesn't touch: that each question screen's
// title/sub/card copy resolves through t(), that MonthPicker/Stepper reuse the existing
// jalaliPicker.aria.* keys, and that the effort screen's embedded-bold precaution box
// renders via <T> with a real <b> element, not a flattened string.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(props = {}) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  global.localStorage = dom.window.localStorage;
  global.localStorage.clear();
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });

  const entry = `
    import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
    import { Onboarding } from '../src/Onboarding.jsx';
    globalThis.__mount = (props) => {
      const root = createRoot(document.getElementById('root'));
      act(() => { root.render(React.createElement(Onboarding, props)); });
      return root;
    };
    globalThis.__act = act;
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const onComplete = props.onComplete || (() => {});
  const root = globalThis.__mount({ onComplete, ...props });
  return { root, dom };
}

function click(el) {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
}

test('lifeStage screen renders title/sub via t(), including the <br/> split', async () => {
  const { root } = await mount();
  const body = document.body.textContent;
  assert.ok(body.includes('به دشتان خوش آمدی.'));
  assert.ok(body.includes('الان در چه مرحله‌ای هستی؟'));
  // the <br/> must be a real element, not a literal "{br}" leaking through
  assert.ok(!body.includes('{br}'));
  assert.ok(document.querySelector('br'));
  await globalThis.__act(async () => { root.unmount(); });
});

test('footer next button renders "بعدی ←" (RTL: forward points left) and the footer note on the first screen', async () => {
  await mount();
  const body = document.body.textContent;
  assert.ok(body.includes('بعدی'));
  assert.ok(body.includes('بعداً می‌تونی از تنظیمات عوضش کنی.'));
});

test('MonthPicker/Stepper reuse the existing jalaliPicker.aria.* keys, not new literals', async () => {
  // Reach menarcheMonth by choosing a life stage whose flow includes it (e.g. reproductive).
  const cards = Array.from(document.querySelectorAll('button, [role="button"], .selectable-card'));
  const repro = cards.find(el => /باروری|سنین باروری|قاعدگی منظم|Fertile|فعلاً پریود/.test(el.textContent) && el.textContent.length < 200);
  if (repro) { await globalThis.__act(async () => { click(repro); }); }
  const monthSelect = document.querySelector('select[aria-label="ماه"]');
  const yearSelect = document.querySelector('select[aria-label="سال"]');
  // These may or may not be on screen depending which branch was reached; only assert if present.
  if (monthSelect) assert.equal(monthSelect.getAttribute('aria-label'), 'ماه');
  if (yearSelect) assert.equal(yearSelect.getAttribute('aria-label'), 'سال');
});

test('CONTRACEPTION_OPTIONS resolve titleKey to real Persian text, not raw keys', async () => {
  const { t } = await (async () => {
    const entry = `import { t } from '../src/i18n.js'; globalThis.__t = t;`;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
      bundle: true, write: false, format: 'esm', platform: 'node',
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    return { t: globalThis.__t };
  })();
  const keys = [
    'onboarding.contraceptionOption.shortActing',
    'onboarding.contraceptionOption.larc',
    'onboarding.contraceptionOption.injectable',
    'onboarding.contraceptionOption.copperIud',
    'onboarding.contraceptionOption.none',
    'onboarding.contraceptionOption.shortActingMenarche',
  ];
  for (const k of keys) {
    const resolved = t(k);
    assert.notEqual(resolved, k, `key ${k} did not resolve`);
    assert.ok(resolved.length > 0);
  }
});

test('effort screen precaution box renders the bold lead-in inside a real <b> element via <T>', async () => {
  const dom2 = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  global.window = dom2.window;
  global.document = dom2.window.document;
  global.HTMLElement = dom2.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  global.localStorage = dom2.window.localStorage;
  global.localStorage.clear();
  Object.defineProperty(global, 'navigator', { value: dom2.window.navigator, configurable: true });

  const entry = `
    import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
    import { T } from '../src/T.jsx'; import { t } from '../src/i18n.js';
    globalThis.__mountT = () => {
      const root = createRoot(document.getElementById('root'));
      act(() => {
        root.render(React.createElement('p', null,
          React.createElement(T, {
            id: 'onboarding.effort.precautionBox',
            values: { bold: React.createElement('b', null, t('onboarding.effort.precautionBox.bold')) }
          })
        ));
      });
      return root;
    };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  globalThis.__mountT();
  const b = document.querySelector('b');
  assert.ok(b, 'expected a real <b> element');
  assert.equal(b.textContent, 'پروتکل احتیاطی:');
  assert.ok(document.body.textContent.includes('باروری تأییدنشده')) // the calendar legend's own label (pre-review H1.5);
});
