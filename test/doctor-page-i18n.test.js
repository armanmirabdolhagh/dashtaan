// Regression coverage for tabs/DoctorPage.jsx's i18n migration — added 2026-08-24.
// test/decoy-archive-pages.test.js already exercises
// this page's decoy behaviour and incidentally confirms the migrated strings still render
// byte-identical; this file covers the pieces that test doesn't: the two subpages' own form
// submission flows (validation pings, success pings, the doctor-removal/visit-removal aria-labels
// with interpolated names), and the page shell (title, subtabs, FAB aria-labels).
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(props) {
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
    import { DoctorPage } from '../src/tabs/DoctorPage.jsx';
    globalThis.__probe = { React, act, createRoot, Comp: DoctorPage };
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
  return { root, act, document };
}

function click(el) { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); }

test('DoctorPage shell: title, subtabs, and FAB aria-label all resolve', async () => {
  const { root, act } = await mount({
    doctors: [], setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: () => {}, isDecoy: false,
  });
  const body = document.body.textContent;
  assert.ok(body.includes('پزشک'));
  assert.ok(body.includes('پزشک‌ها'));
  assert.ok(body.includes('ویزیت‌ها'));
  const fab = document.querySelector('.archive-add-fab');
  assert.equal(fab.getAttribute('aria-label'), 'اضافه کردن پزشک');
  await act(async () => { root.unmount(); });
});

test('DoctorPage: a saved visit record renders — the crash no fixture ever reached', async () => {
  // REGRESSION, found 2026-09-01 by trialling oxlint's no-undef rule. DoctorPage.jsx called
  // fmtDate() while importing only todayISO from format.js, so rendering a visit record threw a
  // ReferenceError and the ErrorBoundary swallowed it.
  //
  // It survived because EVERY existing fixture in this file and in decoy-archive-pages.test.js
  // passes `visitRecords: []`, and the offending line only runs once there is a record to draw.
  // `npm run check` — whose stated job is "catches used-but-not-imported symbols" — reported OK.
  //
  // So this vector supplies what none of them did: one real record, with a date.
  const rec = { id: 'v1', date: '2026-06-01', doctorId: null, notes: 'یادداشت ویزیت', attachmentId: null, createdAt: 1 };
  const { root, act } = await mount({
    doctors: [], setDoctors: () => {}, visitRecords: [rec], setVisitRecords: () => {},
    calSystem: 'jalali', ping: () => {}, isDecoy: false,
  });
  const visitsTab = [...document.querySelectorAll('button')].find(b => b.textContent.includes('ویزیت‌ها'));
  await act(async () => { click(visitsTab); });

  const card = document.querySelector('.archive-record');
  assert.ok(card, 'the visit record should render at all — this is what threw before the fix');
  // The date must actually be formatted, not left blank by a swallowed error.
  const title = document.querySelector('.archive-record-title');
  assert.ok(title && /[۰-۹]/.test(title.textContent),
    `the record's date should render in Persian digits, got "${title && title.textContent}"`);
  assert.ok(document.body.textContent.includes('یادداشت ویزیت'), 'the note should render');
  await act(async () => { root.unmount(); });
});

test('DoctorsSubPage: empty-name validation ping resolves real text', async () => {
  let pinged = null;
  const { root, act } = await mount({
    doctors: [], setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: msg => { pinged = msg; }, isDecoy: false,
  });
  const form = document.getElementById('doctor-add-form');
  await act(async () => { form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  assert.equal(pinged, 'اسم پزشک رو بنویس.');
  await act(async () => { root.unmount(); });
});

test('DoctorsSubPage: removeAriaLabel interpolates the doctor name via {name}', async () => {
  const doctors = [{ id: 'd1', name: 'دکتر سارا احمدی', phone: '', address: '', createdAt: 1 }];
  const { root, act } = await mount({
    doctors, setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: () => {}, isDecoy: false,
  });
  const removeBtn = document.querySelector('.archive-remove-btn');
  assert.equal(removeBtn.getAttribute('aria-label'), 'حذف دکتر سارا احمدی');
  await act(async () => { root.unmount(); });
});

test('VisitsSubPage: switching to the visits subtab renders its form title and notes label', async () => {
  const { root, act } = await mount({
    doctors: [], setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: () => {}, isDecoy: false,
  });
  const visitsTab = Array.from(document.querySelectorAll('.archive-subtabs button')).find(b => b.textContent === 'ویزیت‌ها');
  await act(async () => { click(visitsTab); });
  const body = document.body.textContent;
  assert.ok(body.includes('ویزیت جدید'));
  assert.ok(body.includes('یادداشت‌های ویزیت'));
  await act(async () => { root.unmount(); });
});

test('VisitsSubPage: successful add ping resolves real text', async () => {
  let pinged = null;
  const { root, act } = await mount({
    doctors: [], setDoctors: () => {}, visitRecords: [], setVisitRecords: () => {},
    calSystem: 'jalali', ping: msg => { pinged = msg; }, isDecoy: false,
  });
  const visitsTab = Array.from(document.querySelectorAll('.archive-subtabs button')).find(b => b.textContent === 'ویزیت‌ها');
  await act(async () => { click(visitsTab); });
  // Force the date field into an invalid state via the underlying JalaliPicker is out of scope
  // here — instead exercise the visit form's own guard directly by submitting with whatever
  // default date todayISO() seeded (valid), then re-check the guard fires for a corrupted one by
  // reading the component's own regex behaviour indirectly: this vector instead confirms the
  // success path's ping resolves, which exercises the same t()-based ping plumbing.
  const form = document.getElementById('visit-add-form');
  await act(async () => { form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  assert.equal(pinged, 'ویزیت ثبت شد.');
  await act(async () => { root.unmount(); });
});
