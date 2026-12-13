// Regression coverage for LockScreen — added 2026-08-24 alongside the i18n migration of this
// component. PIN entry, security-adjacent
// wording — moved verbatim. No dedicated test existed before this pass (LockScreen was only
// exercised incidentally elsewhere). Same mounting technique as bbt-chart.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountLockScreen(props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { LockScreen } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, LockScreen };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, LockScreen } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(LockScreen, props)); });
  return { root, act };
}

// A real, wrong PIN never matches lock.hash for any salt — used to trigger the error branch
// without needing to compute a real PBKDF2 hash in the test.
const LOCK = { hash: 'unreachable-hash-value', salt: 'salt' };

test('LockScreen: renders the dialog title, subtitle, aria-label and unlock button', async () => {
  const { root, act } = await mountLockScreen({ lock: LOCK, onUnlock: () => {} });
  const dialog = document.querySelector('[role="dialog"]');
  assert.equal(dialog.getAttribute('aria-label'), 'قفل برنامه');
  assert.ok(document.body.textContent.includes('دشتان قفل است'), 'title should render');
  assert.ok(document.body.textContent.includes('برای ورود، رمز عبور را وارد کنید'), 'subtitle should render');
  const unlockBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'باز کردن برنامه');
  assert.ok(unlockBtn, 'unlock button should render');
  // axe 2026-11-15: the PIN field had no accessible name. It is named by the visible subtitle.
  const pinField = document.querySelector('input[type="password"]');
  assert.equal(document.getElementById(pinField.getAttribute('aria-labelledby'))?.textContent, 'برای ورود، رمز عبور را وارد کنید');
  await act(async () => { root.unmount(); });
});

test('LockScreen: submitting a wrong PIN shows the error text and clears the field', async () => {
  const { root, act } = await mountLockScreen({ lock: LOCK, onUnlock: () => {} });
  const input = document.querySelector('input[type="password"]');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '1234');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  const unlockBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'باز کردن برنامه');
  // hashPin runs a real 600k-iteration PBKDF2 (src/lib.js) — give it real wall-clock time to
  // resolve and trigger the re-render, not just a microtask-queue turn.
  await act(async () => {
    unlockBtn.click();
    await new Promise(r => setTimeout(r, 500));
  });
  assert.ok(document.body.textContent.includes('رمز عبور نادرست است'), 'error text should render on a wrong PIN');
  await act(async () => { root.unmount(); });
});

test('LockScreen: Persian and Arabic-Indic digits are converted, so a PIN typed in either unlocks', async () => {
  // Same fix as LockSettings (2026-09-24): `\D` dropped ۱۲۳۴ entirely. Negative control: the
  // pre-fix onChange leaves the field empty here.
  const { root, act } = await mountLockScreen({ lock: LOCK, onUnlock: () => {} });
  const input = document.querySelector('input[type="password"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, '۱۲٣٤');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  assert.equal(input.value, '1234');
  await act(async () => { root.unmount(); });
});
