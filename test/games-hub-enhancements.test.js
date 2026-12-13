// Verification tests for the Games Hub activities' layout: Grounding's arrow navigation,
// MemoryMatch's 4×6 board, Simon's four squares and score, and YogaFlow's step dots & timer.
// (The Pond test left with the Pond, 2026-10-12.)
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

async function mountComponent(path, exportName, props = {}) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react';
    import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { ${exportName} } from '${path}';
    globalThis.__probe = { React, act, createRoot, Component: ${exportName} };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Component } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Component, props)); });
  return { root, act, dom };
}

test('Grounding: the count, the sense name and arrows; previous is disabled on the first sense', async () => {
  const { root, act } = await mountComponent('../src/games/Grounding.jsx', 'Grounding');
  assert.equal(document.querySelector('.ground-num').textContent, '۵');
  assert.equal(document.querySelector('.ground-sense').textContent, 'دیدن');
  const prev = document.querySelector('.ground-arrow.prev');
  const next = document.querySelector('.ground-arrow.next');
  assert.equal(prev.disabled, true);

  await act(async () => { next.click(); });
  assert.equal(document.querySelector('.ground-num').textContent, '۴');
  assert.equal(document.querySelector('.ground-sense').textContent, 'لمس کردن');
  assert.equal(prev.disabled, false);

  await act(async () => { prev.click(); });
  assert.equal(document.querySelector('.ground-num').textContent, '۵', 'previous steps back');

  await act(async () => { root.unmount(); });
});

test('MemoryMatch: renders moves badge, record pill, and the 24-card board', async () => {
  const { root, act } = await mountComponent('../src/games/MemoryMatch.jsx', 'MemoryMatch', { best: 18, onBest: () => {} });
  assert.ok(document.querySelector('.memory-stat-pill'));
  assert.ok(document.querySelector('.memory-record-pill'));
  assert.ok(document.querySelector('.memory-record-pill').textContent.includes('۱۸'));

  // 12 pairs on a 4×6 board since the 2026-10-12 redesign
  assert.equal(document.querySelectorAll('.memory-card').length, 24);

  await act(async () => { root.unmount(); });
});

test('SimonGame: renders 4 square pads and the score, and displays best score', async () => {
  const { root, act } = await mountComponent('../src/games/SimonGame.jsx', 'SimonGame', { best: 4, onBest: () => {} });
  assert.equal(document.querySelector('.simon-center-hub'), null);
  assert.equal(document.querySelector('.simon-console'), null);
  const pads = document.querySelectorAll('.simon-btn');
  assert.equal(pads.length, 4);

  // Best badge renders
  assert.ok(document.querySelector('.simon-best').textContent.includes('۴'));

  await act(async () => { root.unmount(); });
});

test('YogaFlow: renders visual step dots and toggleable timer', async () => {
  const { root, act } = await mountComponent('../src/games/YogaFlow.jsx', 'YogaFlow');
  const dots = document.querySelectorAll('.yoga-step-dot');
  assert.equal(dots.length, 5);
  assert.ok(dots[0].classList.contains('active'));

  const timerBtn = document.querySelector('.yoga-timer-btn');
  assert.ok(timerBtn);
  assert.equal(timerBtn.classList.contains('is-running'), false);

  // Toggle timer on
  await act(async () => { timerBtn.click(); });
  assert.equal(timerBtn.classList.contains('is-running'), true);

  await act(async () => { root.unmount(); });
});
