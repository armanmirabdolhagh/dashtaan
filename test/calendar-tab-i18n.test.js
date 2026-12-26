// Regression coverage for tabs/Calendar.jsx's i18n migration — added 2026-08-24.
// No dedicated render test existed for this tab
// before this pass (only incidental coverage via ui-smoke's tab click-through). Covers the
// no-data empty state, the main cycle-day headline (<T> with an embedded <span>), the
// pregnant/postpartum/decoy headline branches, phaseRemaining's day-count interpolation, and the
// calendar shell (nav aria-labels, legend).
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
    import { Calendar } from '../src/tabs/Calendar.jsx';
    globalThis.__probe = { React, act, createRoot, Comp: Calendar };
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
  a: { hasData: false }, days: {}, today: '2026-08-24', calSystem: 'jalali', profile: null,
  vy: 1405, vm: 5, setV: () => {}, sel: null, setSel: () => {}, onLog: () => {}, onSymptom: () => {},
  ping: () => {}, trackingGoal: 'track', enabledSymptoms: [], drspEnabled: false, contraception: null,
  onContraceptionSet: () => {}, onContraceptionStop: () => {}, onEmergencyContraceptionLog: () => {},
  onMissedDoseToggle: () => {}, isDecoy: false, openTab: null, onTabOpened: () => {},
  onRequestDayTab: () => {}, onOpenProfile: () => {},
};

test('Calendar: no-data empty state renders real text with a real <br/>, and the CTA button', async () => {
  const { root, act } = await mount(baseProps);
  const body = document.body.textContent;
  assert.ok(body.includes('هنوز چیزی ثبت نشده.'));
  assert.ok(body.includes('روز اول پریودت رو ثبت کن'));
  assert.ok(document.querySelector('br'));
  assert.ok(body.includes('امروز پریودم؛ ثبت کن'));
  await act(async () => { root.unmount(); });
});

test('Calendar: main headline interpolates cycleDay inside a real <span class="num">', async () => {
  const a = {
    hasData: true, predictionsSuspended: false, pregnantActive: false, postpartumActive: false,
    lastStart: '2026-08-01', nextStart: '2026-08-29', cycleLength: 28, periodLength: 5, pmsDays: 4,
    calendarFertileOffsets: { from: 8, to: 15 }, // analyze() returns these; the grid paints from them
    cycleDay: 12, daysToNext: 16, phase: 'follicular', fertileStart: '2026-08-30', fertileEnd: '2026-09-05',
  };
  const { root, act } = await mount({ ...baseProps, a });
  const headline = document.querySelector('.cycle-headline');
  assert.ok(headline);
  assert.ok(headline.querySelector('span.num'));
  assert.ok(headline.textContent.includes('روز'));
  assert.ok(headline.textContent.includes('سیکل'));
  assert.ok(headline.textContent.includes('۱۲'));
  await act(async () => { root.unmount(); });
});

test('Calendar: pregnantActive headline shows the eyebrow and full paragraph', async () => {
  const a = { hasData: true, pregnantActive: true, postpartumActive: false, predictionsSuspended: true };
  const { root, act } = await mount({ ...baseProps, a });
  const body = document.body.textContent;
  assert.ok(body.includes('بارداری'));
  assert.ok(body.includes('پیش‌بینی سیکل فعلاً متوقفه'));
  await act(async () => { root.unmount(); });
});

test('Calendar: postpartumActive headline branches on lamLikelyEffective', async () => {
  const aActive = { hasData: true, pregnantActive: false, postpartumActive: true, predictionsSuspended: true, lamLikelyEffective: true };
  const { root: root1, act: act1 } = await mount({ ...baseProps, a: aActive });
  assert.ok(document.body.textContent.includes('الان برقراره'));
  await act1(async () => { root1.unmount(); });

  const aInactive = { hasData: true, pregnantActive: false, postpartumActive: true, predictionsSuspended: true, lamLikelyEffective: false };
  const { root: root2, act: act2 } = await mount({ ...baseProps, a: aInactive });
  assert.ok(document.body.textContent.includes('الان برقرار نیست'));
  await act2(async () => { root2.unmount(); });
});

// Until 2026-12-23 decoy showed one generic sentence here, only while pregnant or after birth, which gave it away
// (fix list P3; test/decoy-and-lock-regressions.test.js).
test('Calendar: under decoy the pregnant/postpartum copy never shows', async () => {
  const a = { hasData: true, pregnantActive: true, postpartumActive: false, predictionsSuspended: true };
  const { root, act } = await mount({ ...baseProps, a, isDecoy: true });
  assert.ok(!document.body.textContent.includes('چون توی تنظیمات گفتی بارداری'));
  await act(async () => { root.unmount(); });
});

test('Calendar: phaseRemaining interpolates the day count for the menstrual/follicular branches', async () => {
  const aMenstrual = {
    hasData: true, predictionsSuspended: false, pregnantActive: false, postpartumActive: false,
    lastStart: '2026-08-20', nextStart: '2026-09-17', cycleLength: 28, periodLength: 5, pmsDays: 4,
    calendarFertileOffsets: { from: 8, to: 15 },
    cycleDay: 2, daysToNext: 26, phase: 'menstrual',
  };
  const { root, act } = await mount({ ...baseProps, a: aMenstrual });
  assert.ok(document.body.textContent.includes('روز دیگه از پریودت مونده'));
  await act(async () => { root.unmount(); });
});

// 2026-11-29: in PMS the "time left in this phase" line WAS the days-to-next-period figure the
// sub-headline shows one line up, plus «این علائم» about symptoms she may never have logged.
// Removed; this pins the absence while the sub-headline (the same number) still renders.
test('Calendar: PMS phase shows the days-to-next sub-headline and NO phase-remaining line', async () => {
  const aPms = {
    hasData: true, predictionsSuspended: false, pregnantActive: false, postpartumActive: false,
    lastStart: '2026-07-31', nextStart: '2026-08-28', cycleLength: 28, periodLength: 5, pmsDays: 4,
    calendarFertileOffsets: { from: 8, to: 15 },
    cycleDay: 25, daysToNext: 4, phase: 'pms', pmsStart: '2026-08-24',
  };
  const { root, act } = await mount({ ...baseProps, a: aPms });
  assert.ok(document.querySelector('.cycle-headline-sub'), 'the days-to-next sub-headline still renders');
  assert.equal(document.querySelector('.cycle-headline-phase-remaining'), null);
  // Scoped to the headline: the micro-insight card below picks its line by the day of the month, and on some
  // days (the 4th) its PMS line begins «این علائم موقتی…», which is not the removed line (2026-12-04).
  assert.ok(!document.querySelector('.cycle-headline-block').textContent.includes('این علائم'));
  await act(async () => { root.unmount(); });
});

test('Calendar: nav aria-labels and legend labels all resolve', async () => {
  const a = {
    hasData: true, predictionsSuspended: false, pregnantActive: false, postpartumActive: false,
    lastStart: '2026-08-01', nextStart: '2026-08-29', cycleLength: 28, periodLength: 5, pmsDays: 4,
    calendarFertileOffsets: { from: 8, to: 15 }, // analyze() returns these; the grid paints from them
    cycleDay: 12, daysToNext: 16, phase: 'follicular', fertileStart: '2026-08-30', fertileEnd: '2026-09-05',
  };
  const { root, act } = await mount({ ...baseProps, a });
  assert.equal(document.querySelector('[aria-label="ماه قبل"]').getAttribute('aria-label'), 'ماه قبل');
  assert.equal(document.querySelector('[aria-label="ماه بعد"]').getAttribute('aria-label'), 'ماه بعد');
  const body = document.body.textContent;
  assert.ok(body.includes('پیش‌بینی'));
  assert.ok([...document.querySelectorAll('.cal-legend .cal-leg')].some(e => e.textContent === 'باروری'));
  await act(async () => { root.unmount(); });
});

test('Calendar: a range that crosses a week edge is cut open there, on both rows, and only there', async () => {
  // 2026-08-30 is a Sunday and 09-05 a Saturday, so the window fills one row to its end and one day of the next.
  const a = {
    hasData: true, predictionsSuspended: false, pregnantActive: false, postpartumActive: false,
    lastStart: '2026-08-22', nextStart: '2026-09-19', cycleLength: 28, periodLength: 5, pmsDays: 4,
    calendarFertileOffsets: { from: 8, to: 14 }, cycleDay: 3, daysToNext: 26, phase: 'menstrual',
    fertileStart: '2026-08-30', fertileEnd: '2026-09-05', ovulationStatus: 'early', fertileWindowMode: 'estimate',
  };
  const { root, act } = await mount({ ...baseProps, vm: 6, a });
  const pills = [...document.querySelectorAll('.range-pill-fertile, .range-pill-fertile-open')]
    .map(p => ({ start: p.classList.contains('cut-start'), end: p.classList.contains('cut-end') }));
  assert.equal(pills.length, 2, 'the single day in the second row is drawn as part of the range');
  assert.deepEqual(pills.map(p => [p.start, p.end]), [[false, true], [true, false]]);
  await act(async () => { root.unmount(); });
});
