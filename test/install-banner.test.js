// Regression coverage for InstallBanner — added 2026-08-24 alongside the i18n migration of this
// component. No dedicated test existed
// before this pass. Same mounting technique as share-message.test.js/drsp-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountInstallBanner(props) {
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
    import { InstallBanner } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, InstallBanner };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, InstallBanner } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(InstallBanner, props)); });
  return { root, act };
}

test('InstallBanner: android mode renders the install prompt and button', async () => {
  const { root, act } = await mountInstallBanner({ mode: 'android', onInstall: () => {}, onDismiss: () => {} });
  assert.ok(document.body.textContent.includes('دشتان رو روی گوشیت نصب کن'), 'android prompt text should render');
  const installBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'نصب');
  assert.ok(installBtn, 'install button should render');
  await act(async () => { root.unmount(); });
});

test('InstallBanner: ios mode renders both numbered steps with the bold icons intact', async () => {
  const { root, act } = await mountInstallBanner({ mode: 'ios', onInstall: () => {}, onDismiss: () => {} });
  assert.ok(document.body.textContent.includes('نصب روی صفحهٔ اصلی:'), 'ios intro should render');
  assert.ok(document.body.textContent.includes('۱. دکمهٔ'), 'step 1 lead-in should render');
  assert.ok(document.body.textContent.includes('۲. گزینهٔ'), 'step 2 lead-in should render');
  assert.ok(document.body.textContent.includes('Add to Home Screen'), 'the bold Add to Home Screen fragment should render');
  const bolds = [...document.querySelectorAll('b')].map(b => b.textContent);
  assert.ok(bolds.includes('□↑'), 'the share-icon glyph should render inside a <b>');
  await act(async () => { root.unmount(); });
});

test('InstallBanner: ios-safari fallback mode names Safari explicitly', async () => {
  const { root, act } = await mountInstallBanner({ mode: 'ios-safari', onInstall: () => {}, onDismiss: () => {} });
  assert.ok(document.body.textContent.includes('توی مرورگر'), 'fallback text should render');
  const bolds = [...document.querySelectorAll('b')].map(b => b.textContent);
  assert.ok(bolds.includes('Safari'), 'Safari should render bolded');
  await act(async () => { root.unmount(); });
});

test('InstallBanner: renders nothing when mode is falsy', async () => {
  const { root, act } = await mountInstallBanner({ mode: null, onInstall: () => {}, onDismiss: () => {} });
  assert.equal(document.getElementById('root').innerHTML, '', 'component should render null with no mode');
  await act(async () => { root.unmount(); });
});

test('InstallBanner: close button carries the aria-label and fires onDismiss', async () => {
  let dismissed = false;
  const { root, act } = await mountInstallBanner({ mode: 'android', onInstall: () => {}, onDismiss: () => { dismissed = true; } });
  const closeBtn = document.querySelector('.ib-close');
  assert.equal(closeBtn.getAttribute('aria-label'), 'بستن');
  await act(async () => { closeBtn.click(); });
  assert.ok(dismissed, 'onDismiss should fire on close click');
  await act(async () => { root.unmount(); });
});
