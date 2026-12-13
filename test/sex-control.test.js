// Regression coverage for SexControl — added 2026-08-24 alongside the i18n migration of this
// component. No dedicated test existed
// before this pass. Same mounting technique as self-check-guides.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountSexControl(props) {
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
    import { SexControl } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, SexControl };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, SexControl } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(SexControl, props)); });
  return { root, act };
}

test('SexControl: renders the toggle; protection segment is hidden until sex is logged', async () => {
  const { root, act } = await mountSexControl({ iso: '2026-08-24', data: {}, onLog: () => {} });
  assert.ok(document.body.textContent.includes('رابطه‌ی جنسی داشتم'), 'toggle button should render');
  assert.equal(document.body.textContent.includes('با محافظت'), false, 'protection segment absent until logged');
  await act(async () => { root.unmount(); });
});

test('SexControl: after logging sex, the protected/unprotected segment appears and writes on tap', async () => {
  let logged = null;
  const { root, act } = await mountSexControl({
    iso: '2026-08-24', data: {}, onLog: (iso, patch) => { logged = patch; },
  });
  const toggleBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'رابطه‌ی جنسی داشتم');
  await act(async () => { toggleBtn.click(); });
  assert.deepEqual(logged, { sex: { happened: true, protected: null } });
  await act(async () => { root.unmount(); });

  const { root: root2, act: act2 } = await mountSexControl({
    iso: '2026-08-24', data: { sex: { happened: true, protected: null } }, onLog: (iso, patch) => { logged = patch; },
  });
  assert.ok(document.body.textContent.includes('با محافظت'), 'protected option should render once logged');
  assert.ok(document.body.textContent.includes('بدون محافظت'), 'unprotected option should render once logged');
  const unprotBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'بدون محافظت');
  await act2(async () => { unprotBtn.click(); });
  assert.deepEqual(logged, { sex: { happened: true, protected: false } });
  await act2(async () => { root2.unmount(); });
});

test('SexControl: the emergency-contraception nudge only appears after unprotected sex, and fires onScrollToEc', async () => {
  let scrolled = false;
  const { root, act } = await mountSexControl({
    iso: '2026-08-24',
    data: { sex: { happened: true, protected: false } },
    onLog: () => {},
    onScrollToEc: () => { scrolled = true; },
  });
  const nudgeBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'قرص اورژانسی مصرف کردی؟ ثبتش کن');
  assert.ok(nudgeBtn, 'EC nudge should render after unprotected sex');
  await act(async () => { nudgeBtn.click(); });
  assert.ok(scrolled, 'onScrollToEc should fire on tap');
  await act(async () => { root.unmount(); });
});

test('SexControl: the EC nudge is absent without onScrollToEc, even after unprotected sex', async () => {
  const { root, act } = await mountSexControl({
    iso: '2026-08-24', data: { sex: { happened: true, protected: false } }, onLog: () => {},
  });
  const nudgeBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'قرص اورژانسی مصرف کردی؟ ثبتش کن');
  assert.equal(nudgeBtn, undefined, 'nudge should not render when the callback is not supplied');
  await act(async () => { root.unmount(); });
});
