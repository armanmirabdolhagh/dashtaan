// Swipe direction follows the reading direction (2026-10-06, : "the yoga section scroll left
// and right in RTL language is reverse"). SwipeArea hardcoded "leftward drag = next" for every
// locale — the LTR habit. In RTL the next item sits on the left and is pulled in rightward.
// SwipeArea is shared by the yoga flow and the calendar months, so both are covered by this.
//
// Negative controls run: restoring `s.dx < 0 ? onNext : onPrev` fails the fa mount vector; swapping
// swipeStep's comparison fails both unit vectors and both mount vectors.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

test('swipeStep: RTL pulls next in from the left (rightward drag), LTR the reverse', async () => {
  const { swipeStep } = await import('../src/locale-core.js');
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'ar-SY']) {
    assert.equal(swipeStep(80, loc), 'next', `${loc}: rightward`);
    assert.equal(swipeStep(-80, loc), 'prev', `${loc}: leftward`);
  }
  for (const loc of ['en', 'es', 'fr', 'hy']) {
    assert.equal(swipeStep(-80, loc), 'next', `${loc}: leftward`);
    assert.equal(swipeStep(80, loc), 'prev', `${loc}: rightward`);
  }
  assert.equal(swipeStep(0, 'fa'), null);
});

let probe = null;
async function getProbe() {
  if (probe) return probe;
  const entry = `
    import React from 'react';
    import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { SwipeArea } from '../src/SwipeArea.jsx';
    import { setLocale } from '../src/locale-core.js';
    globalThis.__swipeProbe = { React, act, createRoot, SwipeArea, setLocale };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  probe = globalThis.__swipeProbe;
  return probe;
}

async function swipe(locale, fromX, toX) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const { React, act, createRoot, SwipeArea, setLocale } = await getProbe();
  setLocale(locale);
  const calls = [];
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(SwipeArea,
      { onNext: () => { calls.push('next'); return false; }, onPrev: () => { calls.push('prev'); return false; } },
      React.createElement('div', null, 'pose')));
  });
  const area = document.querySelector('.swipe-area');
  const touch = (type, x) => area.dispatchEvent(new dom.window.TouchEvent(type, {
    bubbles: true, touches: type === 'touchend' ? [] : [{ clientX: x, clientY: 100 }],
  }));
  await act(async () => { touch('touchstart', fromX); touch('touchmove', toX); touch('touchend', toX); });
  await act(async () => { root.unmount(); });
  setLocale('fa');
  return calls;
}

test('SwipeArea in Persian: dragging right goes to the next item, left to the previous', async () => {
  assert.deepEqual(await swipe('fa', 50, 200), ['next']);
  assert.deepEqual(await swipe('fa', 200, 50), ['prev']);
});

test('SwipeArea in English: dragging left goes to the next item, right to the previous', async () => {
  assert.deepEqual(await swipe('en', 200, 50), ['next']);
  assert.deepEqual(await swipe('en', 50, 200), ['prev']);
});
