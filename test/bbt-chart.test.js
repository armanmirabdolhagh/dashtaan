// Regression coverage for BBTChart — added 2026-08-24 alongside the i18n migration of this
// component. No dedicated test existed
// before this pass. Same mounting technique as pain-card.test.js/drsp-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountBBTChart(props) {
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
    import { BBTChart } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, BBTChart };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, BBTChart } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(BBTChart, props)); });
  return { root, act };
}

function addISO(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

test('BBTChart: renders the empty-state text with fewer than 3 readings', async () => {
  const base = '2026-05-01';
  const days = { [base]: { bbt: 36.3 }, [addISO(base, 1)]: { bbt: 36.35 } };
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 10) });
  assert.ok(document.body.textContent.includes('برای کشیدن نمودار، حداقل ۳ روز از این سیکل دمای پایه‌ت رو ثبت کن.'));
  await act(async () => { root.unmount(); });
});

test('BBTChart: with no confirmed shift, renders the day axis labels and the pending aria summary', async () => {
  const base = '2026-05-01';
  const temps = [36.3, 36.35, 36.32, 36.28, 36.31];
  const days = {};
  temps.forEach((v, i) => { days[addISO(base, i)] = { bbt: v }; });
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 15) });
  const svg = document.querySelector('svg');
  assert.ok(svg.getAttribute('aria-label').includes('نمودار دمای پایهٔ بدن:'), 'aria summary prefix should render');
  assert.ok(svg.getAttribute('aria-label').includes('هنوز جهش دما تأیید نشده.'), 'pending-shift sentence should render');
  assert.ok(document.body.textContent.includes('روز ۱'), 'day-1 axis label should render');
  await act(async () => { root.unmount(); });
});

test('BBTChart: with a confirmed shift, renders the coverline label and the confirmed aria summary', async () => {
  const base = '2026-05-01';
  const temps = [36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95];
  const days = {};
  temps.forEach((v, i) => { days[addISO(base, i)] = { bbt: v }; });
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 15) });
  const svg = document.querySelector('svg');
  assert.ok(svg.getAttribute('aria-label').includes('جهش دما در روز'), 'confirmed-shift sentence should render');
  assert.ok(svg.getAttribute('aria-label').includes('درجه.'), 'the coverline temperature should render');
  assert.ok(document.body.textContent.includes('خط پوشش'), 'coverline label should render');
  await act(async () => { root.unmount(); });
});

// ---------------------------------------------------------------------------
// Baseline band + mucus lane (added 2026-09-20)
// ---------------------------------------------------------------------------

// Shared fixture: V1's temps, which confirm a shift by the STANDARD rule off a full 6-reading
// baseline (2026-05-01..06). Anything asserting the band's position depends on that.
const CONFIRMED_TEMPS = [36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95];
const confirmedDays = (base, extra = {}) => {
  const days = {};
  CONFIRMED_TEMPS.forEach((v, i) => { days[addISO(base, i)] = { bbt: v }; });
  for (const [offset, entry] of Object.entries(extra)) {
    days[addISO(base, Number(offset))] = { ...days[addISO(base, Number(offset))], ...entry };
  }
  return days;
};

test('BBTChart: a confirmed shift draws the baseline band, labelled with how many readings fed the coverline', async () => {
  const base = '2026-05-01';
  const { root, act } = await mountBBTChart({ days: confirmedDays(base), start: base, end: addISO(base, 15) });
  // «پایهٔ ۶ روزه» — the count comes from detectThermalShift's baselineDates, localized by t().
  assert.ok(document.body.textContent.includes('پایهٔ ۶ روزه'),
    'the baseline band label should name the 6 readings the coverline was taken from');
  await act(async () => { root.unmount(); });
});

test('BBTChart: no confirmed shift means NO baseline band — there is no coverline to explain', async () => {
  const base = '2026-05-01';
  const days = {};
  [36.3, 36.35, 36.32, 36.28, 36.31].forEach((v, i) => { days[addISO(base, i)] = { bbt: v }; });
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 15) });
  assert.ok(!/پایهٔ [۰-۹]+ روزه/.test(document.body.textContent),
    'the band label must be absent when detectThermalShift returned null');
  await act(async () => { root.unmount(); });
});

test('BBTChart: mucus observations render a lane, counted in the aria summary', async () => {
  const base = '2026-05-01';
  const days = confirmedDays(base, { 2: { mucus: 'sticky' }, 4: { mucus: 'creamy' }, 6: { mucus: 'eggwhite' } });
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 15) });
  const svg = document.querySelector('svg');
  assert.ok(document.body.textContent.includes('ترشحات'), 'the lane label should render');
  assert.ok(svg.getAttribute('aria-label').includes('ردیف ترشحات: ۳'),
    'the aria summary should count the mucus observations');
  assert.ok(svg.getAttribute('aria-label').includes('اوج ترشحات در روز ۷'),
    'peak (eggwhite) mucus lands on cycle day 7 and should be named in the summary');
  await act(async () => { root.unmount(); });
});

test('BBTChart: no mucus logged means NO lane, and the chart keeps its original height', async () => {
  const base = '2026-05-01';
  const { root, act } = await mountBBTChart({ days: confirmedDays(base), start: base, end: addISO(base, 15) });
  const svg = document.querySelector('svg');
  assert.equal(svg.getAttribute('viewBox'), '0 0 340 190',
    'without mucus the viewBox must be unchanged — the lane is additive, not a relayout');
  assert.ok(!svg.getAttribute('aria-label').includes('ردیف ترشحات'), 'no mucus sentence without mucus');
  await act(async () => { root.unmount(); });
});

// The lane is deliberately NOT gated on that day having a temperature: Sensiplan is symptothermal,
// and a day she observed mucus but skipped the thermometer is still an observation. Gating it on
// bbt would hide exactly the days a user who forgot to measure most wants back.
test('BBTChart: a mucus observation on a day with NO temperature still renders', async () => {
  const base = '2026-05-01';
  const days = confirmedDays(base);
  days[addISO(base, 11)] = { mucus: 'eggwhite' }; // no bbt on this day at all
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 15) });
  const svg = document.querySelector('svg');
  assert.ok(svg.getAttribute('aria-label').includes('ردیف ترشحات: ۱'),
    'the temperature-less mucus day must be counted');
  assert.ok(svg.getAttribute('aria-label').includes('اوج ترشحات در روز ۱۲'), 'and placed on its own cycle day');
  await act(async () => { root.unmount(); });
});

// `mono` is what MedicalReport passes, and that report is printed. CSS variables do not survive
// printing from a mono context, so the lane must resolve to real colours there — the same rule
// every other mark in this chart already follows.
test('BBTChart: under mono, nothing in the chart resolves through a CSS variable', async () => {
  const base = '2026-05-01';
  const days = confirmedDays(base, { 4: { mucus: 'creamy' }, 6: { mucus: 'eggwhite' } });
  const { root, act } = await mountBBTChart({ days, start: base, end: addISO(base, 15), mono: true });
  assert.ok(!document.querySelector('svg').outerHTML.includes('var(--'),
    'a print-bound chart must not depend on CSS variables');
  await act(async () => { root.unmount(); });
});
