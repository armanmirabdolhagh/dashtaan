// Regression tests for the 2026-08-22 IA review fix: DoctorPage.jsx/TestsPage.jsx/MrsSettings.jsx
// had ZERO decoy-mode awareness before this date — `doctors`/`visitRecords`/`tests`/
// `mrsAssessments` were passed raw, and TestsPage's own TEST_CATEGORIES includes `pregnancy`/`sti`.
// a deliberate product decision: hide the HISTORY, not the whole section — these pages and their add-forms
// stay usable under decoy, only what's already on file disappears from view.
//
// Two things each test has to prove, because a naive fix (decoy-stripping the array these
// components receive as a single prop) would satisfy the first while silently breaking the second:
//   1. The rendered history list is empty / the empty-state string shows, under isDecoy.
//   2. Adding a new record while isDecoy is true does NOT discard her real pre-existing history —
//      the write path (`[...doctors, rec]` etc.) must still be built from the REAL array, not the
//      decoy-emptied one, or the very first add under decoy would permanently wipe everything she
//      had on file. This is the actual regression risk of this fix, not a hypothetical.
//
// Mounts DoctorPage/TestsPage/MrsSettings directly (same technique as bleed-classification-header/
// drsp-card.test.js) rather than driving the full app through a real PIN/decoy unlock — decoy here
// is a plain boolean prop on these three components, so there's no need to hash a real PIN or seed
// LockScreen state to exercise it.
// ✅ NEGATIVE-CONTROLLED 2026-09-12, by mutation rather than by assertion. These vectors carried no
// record of ever having been proven able to fail; the audit that flagged that found 60 of this
// branch's 75 new test files in the same state. Mutation run: `visibleDoctors = isDecoy ? [] :
// doctors` -> `visibleDoctors = doctors` in DoctorPage.jsx. Result: vector 1 fails ("the real
// doctor list is hidden"), the rest pass. Restored and re-run green. So the guard is real — it was
// only the evidence that was missing.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(componentPath, exportName, props) {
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
    import { ${exportName} } from '${componentPath}';
    globalThis.__probe = { React, act, createRoot, Comp: ${exportName} };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Comp } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Comp, props)); });
  const html = document.getElementById('root').innerHTML;
  await act(async () => { root.unmount(); });
  return html;
}

// --- DoctorPage ----------------------------------------------------------------------------------

test('DoctorPage under decoy: the real doctor list is hidden, empty-state string shows instead', async () => {
  const doctors = [{ id: 'd1', name: 'دکتر واقعی', phone: '', address: '', createdAt: 1 }];
  const html = await mount('../src/tabs/DoctorPage.jsx', 'DoctorPage', {
    doctors, setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: () => {}, isDecoy: true,
  });
  assert.ok(!html.includes('دکتر واقعی'), 'real doctor name must not render under decoy');
  assert.ok(html.includes('هنوز پزشکی ثبت نکردی'), 'empty-state string should show instead');
});

test('DoctorPage NOT under decoy: the real doctor list renders normally', async () => {
  const doctors = [{ id: 'd1', name: 'دکتر واقعی', phone: '', address: '', createdAt: 1 }];
  const html = await mount('../src/tabs/DoctorPage.jsx', 'DoctorPage', {
    doctors, setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: () => {}, isDecoy: false,
  });
  assert.ok(html.includes('دکتر واقعی'), 'sanity: the page must actually render doctors when not under decoy');
});

test('DoctorPage under decoy: adding a doctor does NOT discard her real pre-existing history', async () => {
  // This is the actual regression risk of this fix, not a hypothetical: DoctorsSubPage's addDoctor
  // builds the next array as `[...doctors, rec]`. If `doctors` itself had been decoy-emptied (the
  // naive fix), the very first add under decoy would permanently replace her real list with just
  // the one new entry the moment setDoctors fires — this test proves that never happens.
  const doctors = [{ id: 'd1', name: 'دکتر واقعی', phone: '', address: '', createdAt: 1 }];
  let savedNext = null;
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { DoctorPage } from '../src/tabs/DoctorPage.jsx';
    globalThis.__probe = { React, act, createRoot, DoctorPage };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, DoctorPage } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(DoctorPage, {
      doctors, setDoctors: next => { savedNext = next; }, visitRecords: [], setVisitRecords: () => {},
      calSystem: 'jalali', ping: () => {}, isDecoy: true,
    }));
  });
  const nameInput = document.querySelector('#doctor-add-form input.field-text');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(nameInput, 'دکتر جعلی');
    nameInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  const form = document.getElementById('doctor-add-form');
  await act(async () => { form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  await act(async () => { root.unmount(); });
  assert.ok(savedNext, 'sanity: addDoctor must have actually fired');
  assert.ok(savedNext.some(d => d.name === 'دکتر واقعی'), 'real pre-existing doctor must survive an add under decoy');
  assert.ok(savedNext.some(d => d.name === 'دکتر جعلی'), 'the new entry must also be present');
  assert.equal(savedNext.length, 2, 'exactly the real entry plus the new one — no data lost, no data duplicated');
});

// --- TestsPage -------------------------------------------------------------------------------------

test('TestsPage under decoy: the real test history is hidden, empty-state string shows instead', async () => {
  const tests = [{ id: 't1', date: '2026-06-01', category: 'pregnancy', label: 'تست بارداری واقعی', attachmentId: null, createdAt: 1 }];
  const html = await mount('../src/tabs/TestsPage.jsx', 'TestsPage', {
    tests, setTests: () => {}, calSystem: 'jalali', ping: () => {}, isDecoy: true,
  });
  assert.ok(!html.includes('تست بارداری واقعی'), 'a real pregnancy-test label must not render under decoy');
  assert.ok(html.includes('هنوز آزمایشی ثبت نکردی'), 'empty-state string should show instead');
});

test('TestsPage NOT under decoy: the real test history renders normally', async () => {
  const tests = [{ id: 't1', date: '2026-06-01', category: 'pregnancy', label: 'تست بارداری واقعی', attachmentId: null, createdAt: 1 }];
  const html = await mount('../src/tabs/TestsPage.jsx', 'TestsPage', {
    tests, setTests: () => {}, calSystem: 'jalali', ping: () => {}, isDecoy: false,
  });
  assert.ok(html.includes('تست بارداری واقعی'), 'sanity: the page must actually render tests when not under decoy');
});

// --- MrsSettings -----------------------------------------------------------------------------------

test('MrsSettings under decoy: the real assessment history is hidden from the rendered list', async () => {
  const mrsAssessments = [{ id: 'm1', date: '2026-06-01', items: { 1: 4 }, createdAt: 1 }];
  const html = await mount('../src/MrsSettings.jsx', 'MrsSettings', {
    mrsAssessments, saveAll: () => {}, calSystem: 'jalali', onClose: () => {}, isDecoy: true,
  });
  assert.ok(!html.includes('سابقهٔ ارزیابی‌ها'), 'the history section heading must not render when the list is empty under decoy');
});

test('MrsSettings NOT under decoy: the real assessment history renders normally', async () => {
  const mrsAssessments = [{ id: 'm1', date: '2026-06-01', items: { 1: 4 }, createdAt: 1 }];
  const html = await mount('../src/MrsSettings.jsx', 'MrsSettings', {
    mrsAssessments, saveAll: () => {}, calSystem: 'jalali', onClose: () => {}, isDecoy: false,
  });
  assert.ok(html.includes('سابقهٔ ارزیابی‌ها'), 'sanity: the page must actually render history when not under decoy');
});

// --- applyArchiveDecoy wiring into App.jsx's export payload (unit-level, see decoy-strip.test.js
// for the pure-function tests) is covered there; this file only covers the three components whose
// write path made a naive decoy-strip risky.
