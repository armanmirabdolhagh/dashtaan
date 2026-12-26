// Regression coverage for tabs/DataTab.jsx's i18n migration — added 2026-08-24.
// DataTab had no dedicated test before this pass —
// it was only exercised incidentally by ui-smoke's tab-click-through. Same esbuild+jsdom mounting
// technique as test/games-i18n.test.js / test/drsp-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

function baseProps(overrides = {}) {
  return {
    a: { loggedCount: 0, hasData: false, periodsCount: 0, cycleLength: 28, regularity: 'unknown', contraceptionActive: false, contraceptionMethod: null, trackingGoal: 'track' },
    days: {}, rawDays: {}, isDecoy: false,
    setGoal: () => {}, lock: { enabled: false }, setLock: () => {},
    deleted: {}, onImport: () => {}, lastExport: null, setExport: () => {},
    doctorVisits: [], setVisits: () => {}, today: '2026-08-24', calSystem: 'jalali',
    reportInclude: {}, setReportInclude: () => {}, drspEnabled: false, onWipe: () => {}, ping: () => {},
    contraception: null, contraceptionHistory: [], emergencyContraception: null, missedContraceptionDose: null,
    postpartumSince: null, postpartumBreastfeeding: false, postpartumHistory: [], pregnantSince: null,
    profile: null, profileName: '', setProfileName: () => {},
    tests: [], doctors: [], visitRecords: [], mrsAssessments: [],
    onOpenTestsPage: () => {}, onOpenDoctorPage: () => {},
    ...overrides,
  };
}

async function mountDataTab(props) {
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
    import { DataTab } from '../src/tabs/DataTab.jsx';
    import { ConfirmHost } from '../src/ConfirmDialog.jsx';
    globalThis.__probe = { React, act, createRoot, DataTab, ConfirmHost };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, DataTab, ConfirmHost } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  // ConfirmHost beside it, as App mounts it: the tab's questions go through the app's own dialog.
  await act(async () => { root.render(React.createElement(React.Fragment, null, React.createElement(DataTab, props), React.createElement(ConfirmHost))); });
  return { root, act };
}

function clickRowHead(titleSubstring) {
  const head = [...document.querySelectorAll('.data-row-head')].find(b => b.textContent.includes(titleSubstring));
  head.click();
}

test('DataTab: default (clean-slate) render shows empty doctor/test subtitles', async () => {
  const { root, act } = await mountDataTab(baseProps());
  assert.ok(document.body.textContent.includes('مشخصات پزشک و یادداشت ویزیت‌ها'));
  assert.ok(document.body.textContent.includes('نتیجهٔ تست بارداری یا آزمایش هورمونی'));
  await act(async () => { clickRowHead('فایل پشتیبان'); });
  assert.ok(document.body.textContent.includes('هنوز پشتیبان نگرفتی'));
  await act(async () => { root.unmount(); });
});

test('DataTab: doctor/test rows show localized counts once data exists', async () => {
  const { root, act } = await mountDataTab(baseProps({
    doctors: [{ id: 1 }], visitRecords: [{ id: 1 }, { id: 2 }], tests: [{ id: 1 }],
  }));
  assert.ok(document.body.textContent.includes('پزشک، ۲ ویزیت ثبت‌شده'));
  assert.ok(document.body.textContent.includes('۱ آزمایش ثبت‌شده'));
  await act(async () => { root.unmount(); });
});

test('DataTab: «فقط روی این دستگاه» is no longer here — it moved to Settings (2026-10-11)', async () => {
  const { root, act } = await mountDataTab(baseProps({
    a: { loggedCount: 42, hasData: true, periodsCount: 3, cycleLength: 29, regularity: 'regular', contraceptionActive: false, contraceptionMethod: null, trackingGoal: 'track' },
  }));
  assert.equal(document.body.textContent.includes('فقط روی این دستگاه'), false);
  assert.equal(document.body.textContent.includes('۴۲ روز ثبت‌شده'), false);
  await act(async () => { root.unmount(); });
});

test('DataTab: «آماده‌سازی برای ویزیت» is one report link plus the suggested questions, in place', async () => {
  const { root, act } = await mountDataTab(baseProps());
  const heads = [...document.querySelectorAll('.data-row-head')].map(b => b.textContent);
  assert.equal(heads.some(h => h.includes('خلاصه برای ویزیت')), false, 'the brief is no longer its own row');
  await act(async () => { clickRowHead('آماده شدن برای ویزیت'); });
  const body = document.querySelector('[data-row-id="visitprep"] .data-row-body');
  assert.equal(body.querySelector('.visitprep-link').textContent, 'دیدن و گرفتن گزارش');
  assert.ok(body.querySelector('.visitprep-q-title').textContent.includes('سؤال‌های پیشنهادی'));
  // No logged period yet: the empty line, not a list and not a dead button.
  assert.ok(body.textContent.includes('وقتی اولین پریودت رو ثبت کنی'));
  assert.equal(body.querySelectorAll('button').length, 1, 'only the report link is a button');
  assert.equal(body.querySelectorAll('input[type="checkbox"]').length, 0, 'report options live on the preview page now');
  await act(async () => { root.unmount(); });
});

test('DataTab: expanding the wipe row shows the confirm button and disclaimer, and the app dialog gates onWipe', async () => {
  let wiped = 0;
  const { root, act } = await mountDataTab({ ...baseProps(), onWipe: () => { wiped++; } });
  const wipeHead = [...document.querySelectorAll('.data-row-head')].find(b => b.textContent.includes('پاک کردن'));
  await act(async () => { wipeHead.click(); });
  assert.ok(document.body.textContent.includes('همهٔ داده‌هام رو پاک کن'));
  assert.ok(document.body.textContent.includes('برگشتی هم نداره'));

  const wipeBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('همهٔ داده‌هام رو پاک کن'));
  await act(async () => { wipeBtn.click(); });
  assert.ok(document.getElementById('confirm-dialog-text').textContent.includes('رمز قفل'));
  await act(async () => { document.querySelector('.confirm-dialog-no').click(); });
  assert.equal(document.querySelector('[role=alertdialog]'), null);
  assert.equal(wiped, 0, 'no wipe on «انصراف»');
  await act(async () => { wipeBtn.click(); });
  await act(async () => { document.querySelector('.confirm-dialog-yes').click(); });
  assert.equal(wiped, 1, 'and one wipe on «بله»');
  await act(async () => { root.unmount(); });
});
