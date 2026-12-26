// Guard: in the PEEK, a drag up on the day sheet's BODY opens the sheet; it
// must not scroll a 34vh strip. In FULL, only the head takes the swipe, so the body can scroll.
//
// Negative controls (each verified to fail when applied):
//   - moving the pointer handlers back onto .day-sheet-grab      -> the peek-body vector fails
//   - deleting the `full && !closest('.day-sheet-grab')` guard   -> the full-body vector fails
//   - deleting the peek `overflow-y:hidden` rule in index.css    -> the CSS vector fails

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let mods = null;
async function setup() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  if (!mods) {
    const entry = `
      import React, { act } from 'react';
      import { createRoot } from 'react-dom/client';
      import { DaySheet } from '../src/DaySheet.jsx';
      globalThis.__ds = { React, act, createRoot, DaySheet };
    `;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    mods = globalThis.__ds;
  }
  return { ...mods, root: mods.createRoot(document.getElementById('root')) };
}

async function render(full) {
  const m = await setup();
  const calls = { expand: 0, collapse: 0, close: 0 };
  await m.act(async () => {
    m.root.render(m.React.createElement(m.DaySheet, {
      title: 'day', ariaLabel: 'day', full,
      onExpand: () => { calls.expand++; }, onCollapse: () => { calls.collapse++; }, onClose: () => { calls.close++; },
    }, m.React.createElement('button', { type: 'button', className: 'row' }, 'row')));
  });
  return { ...m, calls };
}

async function drag(act, el, dy) {
  await act(async () => {
    el.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, clientY: 300 }));
    el.dispatchEvent(new window.MouseEvent('pointerup', { bubbles: true, clientY: 300 + dy }));
  });
}

test('peek: a drag up on the BODY opens the sheet', async () => {
  const { act, root, calls } = await render(false);
  await drag(act, document.querySelector('.day-sheet-body .row'), -80);
  assert.equal(calls.expand, 1);
  // A tap (no travel) does not.
  await drag(act, document.querySelector('.day-sheet-body .row'), 0);
  assert.equal(calls.expand, 1);
  await act(async () => { root.unmount(); });
});

test('full: a drag on the BODY does nothing (it scrolls); the head still collapses', async () => {
  const { act, root, calls } = await render(true);
  await drag(act, document.querySelector('.day-sheet-body .row'), 80);
  assert.deepEqual(calls, { expand: 0, collapse: 0, close: 0 });
  await drag(act, document.querySelector('.day-sheet-head'), 80);
  assert.equal(calls.collapse, 1);
  await act(async () => { root.unmount(); });
});

test('CSS: the peek body does not scroll and only pans horizontally', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
  assert.match(css, /\.day-sheet\.is-peek \.day-sheet-body\{overflow-y:hidden;touch-action:pan-x\}/);
});

// Guard (2026-12-25): opening a fold-away card (PBAC, BBT guide, ...) at the top edge of the
// scrolling body must not jump her to the card's end. Chrome's scroll anchoring did exactly that
// (PBAC at 360x640: scrollTop 790 -> 1845). jsdom does no layout, so this reads the CSS source:
// the BASE .day-sheet-body rule must switch anchoring off on the scroller itself.
// Negative control (verified): deleting `overflow-anchor:none` from that rule fails this vector.
test('CSS: the day sheet body opts out of scroll anchoring', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
  const base = css.match(/(?:^|\n)\.day-sheet-body\{[^}]*\}/);
  assert.ok(base, 'base .day-sheet-body rule not found');
  assert.match(base[0], /overflow-anchor:none/);
});
