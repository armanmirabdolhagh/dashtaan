// Fixes from a clinical fuzz review. Each block pins one
// change and carries a vector for the opposite state, so the pair controls itself.
//   P  an overdue period is not PMS: no PMS alert, no phase claim, no negative day count
//   C  engine `cycles`: one row per period with its own cycle, nothing dropped, the same exclusions
//   I  Insights' last-three-cycles summary averages real completed cycles (not a null as 0)
//   Y  the year summary counts every period she logged that year
//   T  the report's luteal tile and its shift tile rest on the same cycles (predictions untouched)
// Found by scripts/clinical-fuzz.mjs; run it after any change to the engine, feed or report.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { loadEngine } = require('./extract-engine.js');

after(closeEsbuildSockets);

let M;
test('load modules (headless)', async () => {
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { MedicalReport } from '../src/components.jsx';
    import { Insights } from '../src/tabs/Insights.jsx';
    import { generateYearMedicalBrief } from '../src/deferredPanels.jsx';
    import { generateAlertItems, generateDailyFeed } from '../src/feed.js';
    import { claimablePhase } from '../src/forecast.js';
    globalThis.__M = { React, act, createRoot, MedicalReport, Insights, generateYearMedicalBrief, generateAlertItems, generateDailyFeed, claimablePhase };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__M;
});

function setupDom() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
}
async function render(Component, props, inspect, clickLabel = null) {
  setupDom();
  const root = M.createRoot(document.getElementById('root'));
  await M.act(async () => { root.render(M.React.createElement(Component, props)); });
  const btn = clickLabel && [...document.querySelectorAll('button')].find(b => b.textContent.includes(clickLabel));
  if (btn) await M.act(async () => { btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  const result = inspect(document);
  await M.act(async () => { root.unmount(); });
  return result;
}

const e = loadEngine();
const TODAY = '2026-10-03';
e.setToday(TODAY);
const flowDays = (start, n, flow = 'medium') => Object.fromEntries(Array.from({ length: n }, (_, i) => [e.addISO(start, i), { flow }]));
function regularHistory(lastStart, intervals, len = 5) {
  const days = {};
  let start = lastStart;
  for (let i = intervals.length - 1; i >= 0; i--) start = e.addISO(start, -intervals[i]);
  for (const step of [...intervals, 0]) { Object.assign(days, flowDays(start, len)); start = e.addISO(start, step); }
  return days;
}
const analyze = (days, opts = {}) => e.analyze(days, 'track', null, false, null, null, null, {}, null, opts.pregnancyHistory || []);
const alertIds = a => M.generateAlertItems(a, {}, TODAY, false, 'jalali', Date.now()).map(x => x.id);

// ── P: an overdue period is not PMS ────────────────────────────────────────────────────────────
const pmsA = { phase: 'pms', cycleDay: 26, periodLength: 5, trackingGoal: 'track', predictionPending: false, pmsDays: 5 };
test('P: three days overdue there is no PMS claim, alert or negative day count', () => {
  const late = { ...pmsA, cycleDay: 31, daysToNext: -3 };
  assert.equal(M.claimablePhase(late), null);
  assert.ok(!alertIds(late).includes('pmsAlert'));
  const text = M.generateAlertItems(late, {}, TODAY, false, 'jalali', Date.now()).map(x => x.text).join(' ');
  assert.ok(!/-[۰-۹]/.test(text), text);
});
test('P control: four days before the period, and on the due day, PMS is still claimed', () => {
  assert.equal(M.claimablePhase({ ...pmsA, daysToNext: 4 }), 'pms');
  assert.ok(alertIds({ ...pmsA, daysToNext: 4 }).includes('pmsAlert'));
  assert.equal(M.claimablePhase({ ...pmsA, daysToNext: 0 }), 'pms', 'boundary: due today is not overdue');
});

// ── C: engine cycles ───────────────────────────────────────────────────────────────────────────
test('C: two periods give two rows, the first with its own 28-day cycle, the second running', () => {
  const a = analyze({ ...flowDays('2026-09-05', 4), ...flowDays('2026-10-03', 1) });
  assert.deepEqual(a.cycles.map(c => [c.start, c.cycleLen, c.periodLen]), [['2026-09-05', 28, 4], ['2026-10-03', null, 1]]);
  assert.equal(a.cycles[1].bleedOngoing, true);
  assert.equal(a.cycles[0].bleedOngoing, false);
  assert.equal(a.cycleHistory.length, 1, 'control: cycleHistory keeps its interval shape (first period dropped)');
});
const lossDays = { ...regularHistory('2026-06-10', [28, 27, 28, 29]), ...flowDays('2026-08-20', 9, 'heavy') };
const loss = analyze(lossDays, { pregnancyHistory: [{ since: '2026-07-12', endedOn: '2026-08-28' }] });
test('C: the pregnancy is not a cycle and the bleed that ended it is not a period', () => {
  const byStart = Object.fromEntries(loss.cycles.map(c => [c.start, c]));
  assert.equal(byStart['2026-06-10'].cycleLen, null);
  assert.equal(byStart['2026-08-20'].periodLen, null);
  assert.deepEqual(loss.cycles.map(c => c.cycleLen).filter(Boolean), [28, 27, 28, 29]);
});

// ── I: Insights' last-three summary ────────────────────────────────────────────────────────────
const summary3 = a => render(M.Insights, { a, days: lossDays, today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false },
  doc => (doc.body.textContent.match(/خلاصهٔ ۳ سیکل اخیر([۰-۹]+)روز · سیکل/) || [])[1], 'تحلیل کامل سیکل');
test('I: after a pregnancy loss the last-three average is her real cycles (27,28,29 -> 28), not 19', async () => {
  assert.equal(await summary3(loss), '۲۸');
});
test('I control: with the old row shape (a null averaged as 0) the same history reads far lower', async () => {
  const asOld = { ...loss, cycles: loss.cycleHistory.map(c => ({ ...c, cycleLen: c.cycleLen ?? 0 })) };
  assert.notEqual(await summary3(asOld), '۲۸');
});

// ── Y: the year summary ────────────────────────────────────────────────────────────────────────
const yearOf = () => 1405;
test('Y: two periods in the year are two periods, and the first is the first', () => {
  const days = { ...flowDays('2026-09-05', 4), ...flowDays('2026-10-03', 1) };
  const brief = M.generateYearMedicalBrief(analyze(days), days, 1405, yearOf, 'gregorian', TODAY);
  assert.ok(brief.summary.includes('۲ پریود'), brief.summary);
  assert.ok(brief.summary.includes('میانگین طول پریود ۴ روز'), 'the running period (1 day so far) is not averaged in: ' + brief.summary);
});
test('Y control: one period in the year is one period', () => {
  const days = flowDays('2026-10-03', 1);
  const brief = M.generateYearMedicalBrief(analyze(days), days, 1405, yearOf, 'gregorian', TODAY);
  assert.ok(!brief || brief.summary.includes('۱ پریود'), brief && brief.summary);
});

// ── T: report temperature tiles ────────────────────────────────────────────────────────────────
// Three 28-day cycles with a clear shift. Cycle 2's temperatures start on its day 12: enough for the
// shift detector, not enough for "a cycle with enough temperatures" (80% of the non-bleeding days).
function bbtCycles(sparseSecond) {
  const days = regularHistory('2026-09-29', [28, 28, 28]);
  const starts = ['2026-07-07', '2026-08-04', '2026-09-01'];
  starts.forEach((s, c) => {
    for (let d = (c === 1 && sparseSecond) ? 11 : 0; d < 28; d++) {
      const iso = e.addISO(s, d);
      days[iso] = { ...days[iso], bbt: d > 17 ? 36.75 : 36.3 + (d % 3) * 0.03 };
    }
  });
  return days;
}
test('T: a shift in a cycle without enough temperatures is not in the report luteal tile; predictions keep it', () => {
  const a = analyze(bbtCycles(true));
  assert.equal(a.lutealSamples, 3, 'prediction side unchanged');
  assert.deepEqual(a.ovulationEvaluation, { evaluated: 2, confirmed: 2 });
  assert.equal(a.reportLuteal.samples, 2, 'report luteal rests on the same two cycles as the shift tile');
});
test('T control: with full temperatures in every cycle both tiles rest on three cycles', () => {
  const a = analyze(bbtCycles(false));
  assert.deepEqual(a.ovulationEvaluation, { evaluated: 3, confirmed: 3 });
  assert.equal(a.reportLuteal.samples, 3);
});
test('T: the report tile prints reportLuteal, not the prediction-side sample count', async () => {
  const a = analyze(bbtCycles(true));
  const tile = await render(M.MedicalReport, { a, days: bbtCycles(true), calSystem: 'jalali', reportInclude: {}, drspEnabled: false },
    doc => [...doc.querySelectorAll('.med-stat-v')].map(n => n.textContent)[5]);
  assert.ok(tile.includes('از ۲ سیکل'), tile);
});

// ── O (2026-10-06): Insights shows an ovulation day only where the gates allow one ──
// It used to read the «مبنای محاسبات» list, which bypassed the tile's gates. That list was removed
// with the full-analysis redesign (2026-10-16); the summary tile is now the one place the day shows.
const regular = analyze(regularHistory('2026-09-10', [28, 28, 28, 28]));
const basisOvRow = a => render(M.Insights, { a, days: regularHistory('2026-09-10', [28, 28, 28, 28]), today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false },
  doc => {
    const tile = [...doc.querySelectorAll('.cycle-tile')].find(el => el.textContent.includes('روز تخمک‌گذاری'));
    return (tile && (tile.querySelector('.cycle-tile-val').textContent.match(/([۰-۹]+)/) || [])[1]) || null;
  });
test('O: postpartum, on the pill, on a late injection, or inside her period Insights names no ovulation day', async () => {
  const ov = e.addISO(regular.lastStart, 13);
  assert.equal(await basisOvRow({ ...regular, ovulation: ov, predictionsSuspended: true }), null);
  assert.equal(await basisOvRow({ ...regular, ovulation: ov, contraception: true }), null);
  assert.equal(await basisOvRow({ ...regular, ovulation: ov, injectableLate: { daysSince: 108 } }), null);
  assert.equal(await basisOvRow({ ...regular, ovulation: e.addISO(regular.lastStart, 3), periodLength: 6 }), null);
});
test('O control: a plain user sees the same day on the summary tile', async () => {
  assert.equal(await basisOvRow({ ...regular, ovulation: e.addISO(regular.lastStart, 13) }), '۱۴');
});
