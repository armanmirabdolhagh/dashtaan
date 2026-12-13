// Regression test for the 2026-07-28 DrspCard data-loss bug (see components.jsx's leading
// comment above DrspCard). The card used to keep ratings in local `draft` state and only call
// `onSave` from a "save and exit" button; because the card is conditionally rendered inside
// DayEditor's energy tab, switching tabs / closing the editor / the 60s re-lock all unmounted it
// with no flush, silently losing every unsaved rating. The fix mirrors the notes-field debounce
// -save precedent already in this file: `setRating` now calls `onSave` directly, synchronously,
// the same tap that changes the rating — there is no longer a separate save step to forget.
//
// This needs a real DOM (click handlers, actual render output), unlike the other drsp tests
// which only exercise plain data functions — so it mounts React with jsdom rather than bundling
// headlessly. Kept as its own file so a jsdom failure here doesn't implicate the headless tests.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

// See test-harness-leak-fixes.cjs's own header for the full story: this closes the two leaks
// (React's per-act() MessageChannel, esbuild's persistent-service sockets) that used to force
// --test-force-exit in package.json's "test" script.
after(closeEsbuildSockets);

async function mountDrspCard() {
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
    import { DrspCard } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, DrspCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return { dom, ...globalThis.__probe };
}

test('DrspCard: rating a segment calls onSave synchronously — no save button exists', async () => {
  const { dom, React, act, createRoot, DrspCard } = await mountDrspCard();
  const saves = [];
  const onSave = patch => saves.push(patch);

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(DrspCard, { drspData: undefined, onSave })); });

  assert.equal(document.querySelectorAll('button').length &&
    Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('ثبت و خروج')), false,
    '«ثبت و خروج» must no longer exist — auto-save removes the need for an explicit save step');

  const firstItemSegs = document.querySelectorAll('.drsp-item')[0].querySelectorAll('.drsp-seg-btn');
  assert.equal(saves.length, 0, 'no save should have fired yet, before any rating is tapped');

  await act(async () => { firstItemSegs[4].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.equal(saves.length, 1, 'onSave must fire on the same tap that sets the rating');
  assert.deepEqual(saves[0], { drsp: { '1': 5 } }, 'saved patch must carry the canonical n=1 key and the tapped value');

  await act(async () => { root.unmount(); });
  assert.equal(saves.length, 1, 'unmounting after the rating tap must not lose or duplicate the save — it already happened');
});

test('DrspCard: tapping the same segment again clears the rating and saves the clear immediately', async () => {
  const { dom, React, act, createRoot, DrspCard } = await mountDrspCard();
  const saves = [];
  const onSave = patch => saves.push(patch);

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(DrspCard, { drspData: undefined, onSave })); });

  const seg = document.querySelectorAll('.drsp-item')[1].querySelectorAll('.drsp-seg-btn')[2]; // value 3
  await act(async () => { seg.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  await act(async () => { seg.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });

  assert.equal(saves.length, 2, 'both the set and the clear must each trigger their own save');
  assert.deepEqual(saves[0], { drsp: { '4': 3 } });
  assert.deepEqual(saves[1], { drsp: undefined }, 'clearing the only rated item must save an empty drsp object as undefined, not {}');
});

test('DrspCard: unmounting immediately after mount (fast tab-switch, before any tap) never calls onSave', async () => {
  const { React, act, createRoot, DrspCard } = await mountDrspCard();
  const saves = [];
  const onSave = patch => saves.push(patch);

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(DrspCard, { drspData: undefined, onSave })); });
  await act(async () => { root.unmount(); });

  assert.equal(saves.length, 0, 'no rating was ever made, so there is nothing to save — must not fabricate a call');
});
