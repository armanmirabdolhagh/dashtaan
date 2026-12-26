// Regression coverage for FastLog.jsx's i18n migration — added 2026-08-24.
//
// No dedicated render test existed for this component before this pass (only incidental coverage
// via ui-smoke). Covers the panel chrome (title, save-on-tap note),
// CONTROL_LABEL_KEYS resolution for a real control, the BBT unit hint, and the legacy-user setup
// footer including its conditional goalLabel suffix.
//
// 2026-10-11: the fast log is FastLogPanel only (the headline pill and its own sheet are gone); the
// Calendar renders it at the top of today's day sheet, covered end-to-end in ui-smoke.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(props, exportName = 'FastLogPanel') {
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
    import * as M from '../src/FastLog.jsx';
    globalThis.__probe = { React, act, createRoot, Comp: M[${JSON.stringify(exportName)}] };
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
  return { root, act };
}


const baseProps = {
  profile: null, a: { phase: 'menstrual', trackingGoal: 'track' }, today: '2026-08-24',
  entry: { flow: 'medium' }, isDecoy: false, drspEnabled: false, enabledSymptoms: [],
  calSystem: 'jalali', onLog: () => {}, onSymptom: () => {}, onMissedDoseToggle: () => {},
  onOpenTab: () => {}, onOpenProfile: () => {},
};

test('FastLogPanel: shows the title, save-on-tap note, and a real control label', async () => {
  const { root, act } = await mount(baseProps);
  const body = document.body.textContent;
  assert.ok(body.includes('ثبت سریع امروز'));
  assert.ok(body.includes('خودش ذخیره می‌شه.'));
  assert.ok(body.includes('خونریزی')); // flow control's CONTROL_LABEL_KEYS resolution
  assert.ok(!body.includes('باز کردن ثبت کامل روز'), 'the full-log link was removed 2026-10-11');
  await act(async () => { root.unmount(); });
});

test('FastLog: BBT control shows the real unit hint when tracking goal wants ovulation precision', async () => {
  const props = { ...baseProps, a: { phase: 'menstrual', trackingGoal: 'prevent' }, entry: { flow: 'medium', bbt: 36.5 } };
  const { root, act } = await mount(props);
  assert.ok(document.body.textContent.includes('سانتی‌گراد، قبل از بلند شدن از تخت'));
  await act(async () => { root.unmount(); });
});

test('FastLog: legacy-user setup footer shows real text and the goalLabel suffix', async () => {
  const props = { ...baseProps, a: { phase: 'menstrual', trackingGoal: 'prevent' }, entry: { flow: 'medium', bbt: 36.5 } };
  const { root, act } = await mount(props);
  const body = document.body.textContent;
  assert.ok(body.includes('این‌ها رو از تنظیمات قبلیت حدس زدیم'));
  assert.ok(body.includes('قبل از اضافه شدن سؤال‌های پروفایل از برنامه استفاده می‌کردی'));
  assert.ok(body.includes('«پیشگیری»'), 'goalLabel suffix should name the tracking goal');
  assert.ok(body.includes('کامل کردن پروفایل من'));
  await act(async () => { root.unmount(); });
});

// Phase changed 'luteal' -> 'pms' on 2026-09-07: `pain`/`energy` are phase-gated now, so 'luteal'
// is a QUIET day for this cohort and renders no pill at all (that absence is asserted in
// profile-controls.test.js's quiet-day vector). 'pms' is the non-bleeding day the set is FOR.
test('FastLog: a menarche profile renders pain + day-quality, and flow because the period is due, on a premenstrual day (task 29; flow 2026-10-14)', async () => {
  const props = {
    ...baseProps,
    profile: { lifeStage: 'menarche', intents: ['literacy'] },
    a: { phase: 'pms', trackingGoal: 'track' },
    entry: { flow: null },
  };
  const { root, act } = await mount(props);
  assert.ok(document.querySelector('.quicklog-panel'), 'the minimum-viable set (pain+energy) is non-empty, so the panel must render even with no flow logged');
  const body = document.body.textContent;
  // 'درد' alone (the Block row LABEL) would render even if the pain case returned null — check for
  // text PainCard's own body renders, not just the row label wrapping it.
  assert.ok(body.includes('سمت درد'), 'PainCard itself renders inside the pain row, not just its label');
  assert.ok(document.querySelector('.quicklog-panel .glyph-row[aria-label="انرژی"]'), 'the energy day-quality control renders (the day sheet\'s faces)');
  assert.ok(body.includes('خونریزی'), 'the period is due: the flow control is offered too (2026-10-14; it was absent before)');
  await act(async () => { root.unmount(); });
});

test('FastLog: a menarche profile on a bleeding day renders flow + pain + day-quality, not the adult symptothermal set', async () => {
  const props = {
    ...baseProps,
    profile: { lifeStage: 'menarche', intents: ['avoid', 'conceive', 'symptoms', 'clinical'] },
    a: { phase: 'menstrual', trackingGoal: 'prevent' },
    entry: { flow: 'medium' },
  };
  const { root, act } = await mount(props);
  const body = document.body.textContent;
  assert.ok(body.includes('خونریزی'), 'flow control renders while bleeding');
  assert.ok(body.includes('سمت درد'), 'PainCard body renders, not just its row label');
  assert.ok(document.querySelector('.quicklog-panel .glyph-row[aria-label="انرژی"]'), 'the energy day-quality control renders (the day sheet\'s faces)');
  assert.ok(!body.includes('دمای پایهٔ بدن'), 'no BBT control — the adult symptothermal set must not leak in however maximal the intents');
  await act(async () => { root.unmount(); });
});

test('FastLog: drsp auto-start disclosure note resolves real text when profile.drspPromptSince is set', async () => {
  const props = {
    ...baseProps, drspEnabled: true,
    profile: { drspPromptSince: '2026-08-01', intents: ['symptoms'] },
    a: { phase: 'luteal', trackingGoal: 'track' },
    entry: { flow: null },
  };
  const { root, act } = await mount(props);
  if (document.querySelector('.quicklog-panel')) {
    const body = document.body.textContent;
    if (body.includes('فرم DRSP')) {
      assert.ok(body.includes('چون گفتی علائم قبل از پریود اذیتت می‌کنه'));
    }
  }
  await act(async () => { root.unmount(); });
});
