// Regression coverage for ShareMessage — added 2026-08-23 alongside the i18n migration of this
// component. No dedicated test existed
// before this pass. Same mounting technique as drsp-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountShareMessage(phase) {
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
    import { ShareMessage } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, ShareMessage };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, ShareMessage } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(ShareMessage, { phase: phase || 'menstrual' })); });
  return { root, act };
}

test('ShareMessage: renders the card chrome and both audience pills', async () => {
  const { root, act } = await mountShareMessage('menstrual');
  assert.ok(document.body.textContent.includes('به اشتراک گذاشتن'), 'card title should render');
  assert.ok(document.body.textContent.includes('پارتنر'), 'partner pill should render');
  assert.ok(document.body.textContent.includes('دوستان'), 'friend pill should render');
  // The send button is icon-only since the 2026-10-11 redesign, so its name is the aria-label.
  const send = document.querySelector('button.share-send');
  assert.ok(send, 'send button should render');
  assert.equal(send.getAttribute('aria-label'), 'ارسال', 'icon-only send button must be named');
  assert.ok(document.body.textContent.includes('کپی متن'), 'copy button should render');
  await act(async () => { root.unmount(); });
});

test('ShareMessage: switching audience swaps the previewed message', async () => {
  const { root, act } = await mountShareMessage('menstrual');
  const preview = () => document.querySelector('.share-msgbox').textContent;
  const partnerText = preview();
  const friendPill = [...document.querySelectorAll('button')].find(b => b.textContent === 'دوستان');
  await act(async () => { friendPill.click(); });
  assert.notEqual(preview(), partnerText, 'preview text should change when switching audience');
  await act(async () => { root.unmount(); });
});

test('ShareMessage: renders nothing for a phase with no configured message', async () => {
  const { root, act } = await mountShareMessage('__no_such_phase__');
  assert.equal(document.getElementById('root').innerHTML, '', 'component should render null for an unknown phase');
  await act(async () => { root.unmount(); });
});
