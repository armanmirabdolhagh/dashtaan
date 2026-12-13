// Render test for the mucusCorroboratesShift confidence-explainer branches added 2026-09-06
// (index task 13 — the Sensiplan mucus/BBT
// double-check). Same mounting technique as insights-trend-render.test.js: a real analyze()
// output with only `mucusCorroboratesShift` overridden, since Insights reads far more of the
// analysis object than these two branches touch.
//
// This is a RENDER test, not a data test, for the same reason insights-trend-render.test.js is
// one: the confidence explainer is revealed behind a click (`.conf-badge-btn` toggling
// `confOpen`), and the specific failure mode worth catching — the right branch computed but never
// reaching the screen, or the wrong sentence rendering beside the wrong verdict — only shows up by
// reading the actual rendered text after that click.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const { loadEngine } = require('./extract-engine.js');
const engine = loadEngine();

// A confirmed CLEAR thermal shift with real cycle history, so `a.isOvulationConfirmed` is
// genuinely true and the confidence explainer's isOvulationConfirmed branch is reachable at all.
// Insights' own top-of-function early return requires `a.periodsCount>=2`, so this needs a PRIOR
// completed cycle in addition to the one carrying the shift — a single-cycle fixture (as used in
// analyze.test.js's V216-V221, which test analyze() directly and never mount Insights) silently
// hits that early return here and the confidence badge never renders at all.
function confirmedShiftDays() {
  const days = {};
  const priorStart = '2026-03-01';
  for (let i = 0; i < 5; i++) days[engine.addISO(priorStart, i)] = { flow: i < 2 ? 'medium' : 'light' };
  const base = '2026-04-01';
  for (let i = 0; i < 5; i++) days[engine.addISO(base, i)] = { flow: i < 2 ? 'medium' : 'light' };
  const temps = [36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95]; // detect-thermal-shift V1
  temps.forEach((tv, i) => { const iso = engine.addISO(base, i); days[iso] = { ...(days[iso] || {}), bbt: tv }; });
  return days;
}

engine.setToday('2026-04-13');
const baseAnalysis = engine.analyze(confirmedShiftDays(), 'track', null);

async function renderConfidenceExplainer(mucusCorroboratesShift) {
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
    import { Insights } from '../src/tabs/Insights.jsx';
    globalThis.__probe = { React, act, createRoot, Insights };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Insights } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(Insights, {
      a: { ...baseAnalysis, mucusCorroboratesShift },
      days: {}, today: '2026-04-13',
      onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
    }));
  });
  await act(async () => {
    const btn = document.querySelector('.conf-badge-btn');
    if (btn) btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });

  const text = document.body.textContent;
  await act(async () => { root.unmount(); });   // see AGENTS.md: an unmounted root leaks timers
  return text;
}

test('confidence explainer: mucusCorroboratesShift=true renders the corroboration sentence, not the plain confirmed-shift one', async () => {
  const text = await renderConfidenceExplainer(true);
  assert.ok(text.includes('ترشحات دهانهٔ رحمی که ثبت کرده‌ای هم با این جهش دمایی هم‌خوانی دارد'),
    'the corroboration sentence must render');
  assert.ok(!text.includes('یک جهش حرارتی واضح رو در این چرخه نشون داده که تخمک‌گذاری رو تأیید می‌کنه'),
    'the plain isOvulationConfirmed sentence must not also render — only one branch should fire');
});

test('confidence explainer: mucusCorroboratesShift=false renders the disagreement sentence, non-alarmingly', async () => {
  const text = await renderConfidenceExplainer(false);
  assert.ok(text.includes('اوج ترشحاتی که ثبت کرده‌ای با این تاریخ هم‌خوانی نداره'),
    'the disagreement sentence must render');
  assert.ok(text.includes('این لزوماً به معنی مشکلی نیست'),
    'the hedge must be present — disagreement is reported honestly, never as an alarm');
  assert.ok(!text.includes('ترشحات دهانهٔ رحمی که ثبت کرده‌ای هم با این جهش دمایی هم‌خوانی دارد'),
    'the corroboration sentence must not also render');
});

test('confidence explainer: mucusCorroboratesShift=null (no mucus logged) falls back to the plain confirmed-shift sentence, unchanged', async () => {
  const text = await renderConfidenceExplainer(null);
  assert.ok(text.includes('یک جهش حرارتی واضح رو در این چرخه نشون داده که تخمک‌گذاری رو تأیید می‌کنه'),
    'a user who never logs mucus must see the exact pre-existing sentence — byte-identical, no mucus mention');
  assert.ok(!text.includes('ترشحات دهانهٔ رحمی که ثبت کرده‌ای'));
  assert.ok(!text.includes('اوج ترشحاتی که ثبت کرده‌ای'));
});
