// Guard: every bottom-sheet dialog closes on Escape, not only by tapping its backdrop.
//
// The drawer overlays close on a backdrop CLICK (a pointer-only gesture). Keyboard users (a
// Bluetooth keyboard on a phone, a desktop PWA, switch access) need the equivalent: Escape, with
// focus kept inside the sheet while it is open. `useFocusTrap(active, onEscape)` in lib.js gives
// both, and the other sheets (QuickLogSheet, PassphraseDialog, the import confirm) already used it.
// These three did not (found 2026-09-25 by oxlint's jsx-a11y click-events-have-key-events rule,
// then checked by hand: the rule flags every backdrop; only these three lacked the Escape path).
//
// jsdom does no layout, so `offsetParent` is always null and useFocusTrap's initial-focus step
// finds nothing to focus. The Escape path does not depend on layout, which is what is asserted.
//
// Negative controls (each verified to fail when applied):
//   - removing `ref={trap}` from PrivacyPolicy's .drawer          -> the PrivacyPolicy vector fails
//   - removing `ref={trap}` from VisitBrief's .drawer             -> the VisitBrief vector fails
//   - passing `false` as the grid editor trap's `active` argument -> the grid vector fails
//   - deleting useFocusTrap's `if(e.defaultPrevented) return;`     -> the nested-sheet vector fails

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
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
      import { PrivacyPolicy, GranularSymptomGrid } from '../src/components.jsx';
      import { VisitBrief } from '../src/deferredPanels.jsx';
      import { DaySheet } from '../src/DaySheet.jsx';
      import { SYMPTOMS_PERIOD } from '../src/symptoms.jsx';
      import { t } from '../src/i18n.js';
      globalThis.__de = { React, act, createRoot, PrivacyPolicy, GranularSymptomGrid, VisitBrief, DaySheet, SYMPTOMS_PERIOD, t };
    `;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    mods = globalThis.__de;
  }
  const root = mods.createRoot(document.getElementById('root'));
  return { ...mods, root };
}

async function pressEscapeOn(act, el) {
  await act(async () => {
    el.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
}

test('PrivacyPolicy closes on Escape', async () => {
  const { React, act, root, PrivacyPolicy } = await setup();
  let closed = 0;
  await act(async () => { root.render(React.createElement(PrivacyPolicy, { onClose: () => { closed++; } })); });
  const drawer = document.querySelector('.drawer-overlay .drawer');
  assert.ok(drawer, 'the privacy sheet rendered');
  await pressEscapeOn(act, drawer);
  assert.equal(closed, 1, 'Escape must close the privacy sheet');
  await act(async () => { root.unmount(); });
});

test('VisitBrief closes on Escape', async () => {
  const { React, act, root, VisitBrief } = await setup();
  let closed = 0;
  const brief = { facts: [], questions: [], text: '' };
  await act(async () => { root.render(React.createElement(VisitBrief, { brief, onClose: () => { closed++; } })); });
  const drawer = document.querySelector('.drawer-overlay .drawer');
  assert.ok(drawer, 'the visit-brief sheet rendered');
  await pressEscapeOn(act, drawer);
  assert.equal(closed, 1, 'Escape must close the visit-brief sheet');
  await act(async () => { root.unmount(); });
});

test('the symptom-level editor in GranularSymptomGrid closes on Escape', async () => {
  const { React, act, root, GranularSymptomGrid, SYMPTOMS_PERIOD, t } = await setup();
  const item = SYMPTOMS_PERIOD.find(s => s.id === 'cramps');
  assert.ok(item, 'fixture: cramps is in the period catalog');
  await act(async () => {
    root.render(React.createElement(GranularSymptomGrid, {
      items: SYMPTOMS_PERIOD, selected: ['cramps'], levels: { cramps: 2 }, onChange: () => {}, isPms: false,
    }));
  });
  const label = t(item.labelKey);
  const chip = [...document.querySelectorAll('button')].find(b => b.textContent.includes(label));
  assert.ok(chip, 'the logged symptom chip rendered');
  await act(async () => { chip.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  const drawer = document.querySelector('.drawer-overlay .drawer');
  assert.ok(drawer, 'tapping a logged chip opens the level editor');
  await pressEscapeOn(act, drawer);
  assert.equal(Boolean(document.querySelector('.drawer-overlay')), false, 'Escape must close the level editor');
  await act(async () => { root.unmount(); });
});

// 2026-10-11: the day editor now lives in DaySheet, and the level editor opens INSIDE it — a trap
// nested in a trap. One Escape on the inner sheet bubbled on to the outer trap and closed both, so
// she lost the whole day editor while dismissing a small level picker. The inner trap handles the
// key and calls preventDefault; the outer one must leave an already-handled key alone.
test('Escape in a sheet opened inside the day sheet closes only the inner sheet', async () => {
  const { React, act, root, GranularSymptomGrid, DaySheet, SYMPTOMS_PERIOD, t } = await setup();
  const item = SYMPTOMS_PERIOD.find(s => s.id === 'cramps');
  let outerClosed = 0;
  await act(async () => {
    root.render(React.createElement(DaySheet, { title: 'day', ariaLabel: 'day', full: true, onExpand() {}, onCollapse() {}, onClose: () => { outerClosed++; } },
      React.createElement(GranularSymptomGrid, {
        items: SYMPTOMS_PERIOD, selected: ['cramps'], levels: { cramps: 2 }, onChange: () => {}, isPms: false,
      })));
  });
  const chip = [...document.querySelectorAll('.day-sheet button')].find(b => b.textContent.includes(t(item.labelKey)));
  await act(async () => { chip.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  const overlay = document.querySelector('.day-sheet .drawer-overlay');
  assert.ok(overlay, 'fixture: the level editor opened inside the day sheet');
  const inner = overlay.querySelector('.drawer');
  await act(async () => {
    inner.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(document.querySelectorAll('.drawer-overlay').length, 0, 'the level editor closed');
  assert.ok(document.querySelector('.day-sheet'), 'the day sheet is still there');
  assert.equal(outerClosed, 0, 'and the day sheet stayed open');
  // The other half, so this cannot pass on a day sheet that ignores Escape altogether.
  await act(async () => {
    document.querySelector('.day-sheet').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(outerClosed, 1, 'a second Escape closes the day sheet');
  await act(async () => { root.unmount(); });
});
