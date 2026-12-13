// Fixes from a gynecologist case review. Each block pins
// one change, and each has a vector that asserts the opposite state, so the pair controls itself.
//   B1 report luteal tile = avgLuteal (the brief's value), not the [9,17]-clamped personalLuteal
//   B2 the "log your temperature every morning" feed card only for conceive/prevent
//   B3 no phase tip / PMS / period / fertile alerts once a.noPeriodNote is set; Insights hides the
//      phase chip and the ovulation day
//   B4 Insights: unmeasured luteal reads «—», an unconfirmed ovulation day reads «حدود روز …»
//   B5 sex-adjacent spotting is not ALSO counted as unexplained while the postcoital question shows
//   B6 the report's no-period alert
//   R1 PBAC and MRS tables in the report      R2 DRSP summary by default, grid only on drspDetail
//   R3 BBT-only days of the charted cycle leave the daily log
//   T1 the vaginal-symptom card's visit-prep line
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { before: beforeAllPin, after: afterAllPin } = require('node:test');
const { pinLocalHour } = require('./pin-local-hour.cjs');
// Morning, so date-anchored alerts are past their earliest hour whatever time the suite runs.
let restoreHour;
beforeAllPin(() => { restoreHour = pinLocalHour(10); });
afterAllPin(() => restoreHour());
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
    import { MedicalReport, buildDoctorQuestions } from '../src/components.jsx';
    import { Insights } from '../src/tabs/Insights.jsx';
    import { generateDailyFeed, generateAlertItems } from '../src/feed.js';
    import { notifEngine } from '../src/notifications.js';
    globalThis.__M = { React, act, createRoot, MedicalReport, buildDoctorQuestions, Insights, generateDailyFeed, generateAlertItems, notifEngine };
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

// Renders, runs `inspect` against the live DOM, unmounts, returns what inspect returned.
async function render(Component, props, inspect) {
  setupDom();
  const root = M.createRoot(document.getElementById('root'));
  await M.act(async () => { root.render(M.React.createElement(Component, props)); });
  const result = inspect(document);
  await M.act(async () => { root.unmount(); });
  return result;
}

const baseA = {
  cycleLength: 28, periodLength: 5, regularity: 'regular', cycleHistory: [],
  starts: ['2026-08-01'], personalLuteal: 12, isHighlyIrregular: false, developmentallyNormal: false,
};
const report = (a, extra = {}) => ({ a: { ...baseA, ...a }, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false, ...extra });
const tiles = doc => [...doc.querySelectorAll('.med-stat-v')].map(n => n.textContent);
const text = doc => doc.body.textContent;

// ── B1 ─────────────────────────────────────────────────────────────────────────────────────────
// NEGATIVE CONTROL RUN: putting a.personalLuteal back in the tile fails this vector.
// Since 2026-10-05 the tile reads reportLuteal: the same unclamped classification value as
// avgLuteal, over only the cycles the shift tile counts (test/fuzz-review-regressions.test.js).
test('B1: the report luteal tile prints the classification value (8), not the clamped personalLuteal (9)', async () => {
  const t = await render(M.MedicalReport, report({ reportLuteal: { avg: 8, samples: 6 }, lutealSamples: 6, avgLuteal: 8, personalLuteal: 9, ovulationEvaluation: { evaluated: 7, confirmed: 7 } }), tiles);
  assert.ok(t[5].startsWith('۸'), t[5]);
});

// ── B6 ─────────────────────────────────────────────────────────────────────────────────────────
const NO_PERIOD_ALERT = 'از آخرین پریود ثبت‌شده';
test('B6: a.noPeriodNote puts the no-period alert, with her day count, in the report', async () => {
  const body = await render(M.MedicalReport, report({ noPeriodNote: { daysSince: 118, threshold: 90 } }), text);
  assert.ok(body.includes(NO_PERIOD_ALERT) && body.includes('۱۱۸'), 'alert with the day count');
});
test('B6 control: no note, no alert', async () => {
  const body = await render(M.MedicalReport, report({}), text);
  assert.ok(!body.includes(NO_PERIOD_ALERT));
});

// ── R1 ─────────────────────────────────────────────────────────────────────────────────────────
test('R1: periods with PBAC counts print a PBAC table, newest first, marking the ones at or over 100', async () => {
  const bleedEpisodes = [
    { classification: 'period', start: '2026-06-01', pbacTotal: 88 },
    { classification: 'spotting', start: '2026-06-15', pbacTotal: 4 },
    { classification: 'period', start: '2026-07-01', pbacTotal: 181 },
  ];
  const rows = await render(M.MedicalReport, report({ bleedEpisodes }), doc =>
    [...doc.querySelectorAll('.med-table-pbac tbody tr')].map(r => [...r.querySelectorAll('td')].map(c => c.textContent)));
  assert.equal(rows.length, 2, 'periods only — the spotting episode is not a period');
  assert.deepEqual(rows.map(r => [r[1], r[2]]), [['۱۸۱', 'بله'], ['۸۸', 'خیر']]);
});
test('R1 control: no PBAC counts, no PBAC table', async () => {
  const n = await render(M.MedicalReport, report({ bleedEpisodes: [{ classification: 'period', start: '2026-07-01', pbacTotal: null }] }),
    doc => doc.querySelectorAll('.med-table-pbac').length);
  assert.equal(n, 0);
});
test('R1: MRS assessments print as subscale sums and total, newest first', async () => {
  const mrsAssessments = [
    { id: 'm1', date: '2026-06-22', items: { 1: 2, 2: 1, 3: 2, 4: 1, 5: 2, 6: 1, 7: 1, 8: 1, 9: 0, 10: 1, 11: 1 } },
    { id: 'm2', date: '2026-08-23', items: { 1: 3, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 2, 8: 1, 9: 1, 10: 1, 11: 1 } },
  ];
  const rows = await render(M.MedicalReport, report({}, { mrsAssessments }), doc =>
    [...doc.querySelectorAll('.med-table-mrs tbody tr')].map(r => [...r.querySelectorAll('td')].map(c => c.textContent)));
  assert.equal(rows.length, 2);
  assert.equal(rows[0][4], '۱۸', 'newest assessment first, total 18');
  assert.equal(rows[1][4], '۱۳');
});
test('R1 control: no MRS assessments, no MRS table', async () => {
  const n = await render(M.MedicalReport, report({}, { mrsAssessments: [] }), doc => doc.querySelectorAll('.med-table-mrs').length);
  assert.equal(n, 0);
});

// ── R2 ─────────────────────────────────────────────────────────────────────────────────────────
const span = verdict => ({ verdict, dims: { severity: true, clearance: verdict === 'pass' }, premMean: 4.5, postMean: 1.5, premRatedDays: 7, postRatedDays: 7 });
const drspItems = [{ n: 5, spans: [span('pass'), span('pass'), span('fail')] }];
const GRID_HEADING = 'گزارش DRSP — پرسش‌نامه ثبت روزانه شدت علائم';
test('R2: `drsp` alone prints the C-PASS summary and not the multi-page grid', async () => {
  const out = await render(M.MedicalReport, report({ drspItems }, { drspEnabled: true, reportInclude: { drsp: true } }), doc => ({
    summary: doc.querySelectorAll('.med-table-drsp-summary').length, body: text(doc),
  }));
  assert.equal(out.summary, 1);
  assert.ok(out.body.includes('هر چهار معیار C-PASS در ۲ سیکل از ۳ سیکل'), 'the pattern result line');
  assert.ok(!out.body.includes(GRID_HEADING), 'the daily grid needs its own opt-in');
});
test('R2 control: `drspDetail` brings the grid back', async () => {
  const body = await render(M.MedicalReport, report({ drspItems }, { drspEnabled: true, reportInclude: { drsp: true, drspDetail: true } }), text);
  assert.ok(body.includes(GRID_HEADING));
});
test('R2: nothing evaluated yet (also the decoy view) prints no summary table at all', async () => {
  const n = await render(M.MedicalReport, report({ drspItems: [{ n: 5, spans: [] }] }, { drspEnabled: true, reportInclude: { drsp: true } }),
    doc => doc.querySelectorAll('.med-table-drsp-summary').length);
  assert.equal(n, 0);
});

// ── R3 ─────────────────────────────────────────────────────────────────────────────────────────
test('R3: a temperature-only day of the charted cycle leaves the daily log, and a note says so', async () => {
  const days = { '2026-08-01': { flow: 'medium' }, '2026-08-10': { bbt: 36.4 }, '2026-08-11': { bbt: 36.45, lh: 'peak' } };
  const out = await render(M.MedicalReport, report({}, { days }), doc => ({ body: text(doc), rows: doc.querySelectorAll('.med-table')[1].querySelectorAll('tbody tr').length }));
  assert.equal(out.rows, 2, 'the flow day and the LH day stay; the temperature-only day goes');
  assert.ok(out.body.includes('فقط دمای پایه'), 'the omission note');
});
test('R3 control: with no temperatures there is no chart, nothing is omitted and no note prints', async () => {
  const days = { '2026-08-01': { flow: 'medium' }, '2026-08-11': { lh: 'peak' } };
  const body = await render(M.MedicalReport, report({}, { days }), text);
  assert.ok(!body.includes('فقط دمای پایه'));
});

// ── B5 ─────────────────────────────────────────────────────────────────────────────────────────
const UNEXPLAINED = 'چند نوبت لکه‌بینی خارج از زمان پریود';
const POSTCOITAL = 'بعد از رابطهٔ جنسی چند بار خونریزی';
const spotEps = [
  { classification: 'spotting', reason: 'spotting-only', start: '2026-04-14' },
  { classification: 'spotting', reason: 'spotting-only', start: '2026-05-12' },
];
const qBase = { days: {}, cycleHistory: [], intervals: [], bleedEpisodes: spotEps, ovulatoryCycles: 3,
  postcoitalBleedNote: { episodes: 2, lastOn: '2026-05-12', adjacentStarts: ['2026-04-14', '2026-05-12'] } };
const qs = extra => M.buildDoctorQuestions({ ...qBase, ...extra }).map(x => x.q).join('\n');
// NEGATIVE CONTROL RUN: removing the postcoitalShown filter makes the first vector fail.
test('B5: while the bleeding-after-sex question shows, the same episodes are not ALSO "unexplained"', () => {
  const out = qs({ includeSex: true });
  assert.ok(out.includes(POSTCOITAL));
  assert.ok(!out.includes(UNEXPLAINED), 'one finding, one question');
});
test('B5 control: with the sex switch off they still count as unexplained, so the doctor hears about them', () => {
  const out = qs({ includeSex: false });
  assert.ok(!out.includes(POSTCOITAL));
  assert.ok(out.includes(UNEXPLAINED));
});
test('B5: the engine lists every sex-adjacent episode, including one the 14-day rule folds away', () => {
  const e = loadEngine();
  e.setToday('2026-06-20');
  const days = {};
  let start = '2026-01-05';
  for (let c = 0; c < 6; c++) {
    for (let i = 0; i < 5; i++) days[e.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    if (c === 3) {
      days[e.addISO(start, 14)] = { sex: { happened: true, protected: false } }; days[e.addISO(start, 15)] = { flow: 'spotting' };
      days[e.addISO(start, 18)] = { sex: { happened: true, protected: false } }; days[e.addISO(start, 19)] = { flow: 'spotting' };
    }
    if (c === 4) { days[e.addISO(start, 14)] = { sex: { happened: true, protected: true } }; days[e.addISO(start, 15)] = { flow: 'spotting' }; }
    start = e.addISO(start, 28);
  }
  const note = e.analyze(days, 'track', 'regular').postcoitalBleedNote;
  assert.equal(note.episodes, 2, 'the gap rule still counts two separate episodes');
  assert.deepEqual(note.adjacentStarts, ['2026-04-14', '2026-04-18', '2026-05-12']);
});

// ── B2 / B3: feed and pushes ───────────────────────────────────────────────────────────────────
const pendingA = { predictionPending: true, predictionEarliest: '2026-10-12', cycleDay: 20, periodLength: 5, predictionsSuspended: false, contraception: null };
const alertIds = a => M.generateAlertItems(a, {}, '2026-10-02', false, 'jalali', Date.now()).map(x => x.id);
test('B2: the "log your temperature every morning" card is not shown to a track user', () => {
  assert.ok(!alertIds({ ...pendingA, trackingGoal: 'track' }).includes('predictionPending'));
});
test('B2 control: it is shown when she is trying to conceive (and when preventing)', () => {
  assert.ok(alertIds({ ...pendingA, trackingGoal: 'conceive' }).includes('predictionPending'));
  assert.ok(alertIds({ ...pendingA, trackingGoal: 'prevent' }).includes('predictionPending'));
});
test('B3: after ~3 months without a period, no temperature card even for conceive', () => {
  assert.ok(!alertIds({ ...pendingA, trackingGoal: 'conceive', noPeriodNote: { daysSince: 118, threshold: 90 } }).includes('predictionPending'));
});
test('B3: no PMS alert and no phase tip once noPeriodNote is set; both return without it', () => {
  const pmsA = { predictionsSuspended: false, predictionPending: false, daysToNext: 4, phase: 'pms', pmsDays: 5 };
  assert.ok(alertIds(pmsA).includes('pmsAlert'), 'control: the PMS alert normally shows');
  assert.ok(!alertIds({ ...pmsA, noPeriodNote: { daysSince: 118 } }).includes('pmsAlert'));
  const feedIds = a => M.generateDailyFeed(a, {}, '2026-10-02', {}).map(x => x.id);
  assert.ok(feedIds({ phase: 'pms', cycleDay: 26, periodLength: 5, trackingGoal: 'track' }).includes('phase'), 'control: phase tip normally shows');
  assert.ok(!feedIds({ phase: 'pms', cycleDay: 119, periodLength: 5, trackingGoal: 'track', noPeriodNote: { daysSince: 118 } }).includes('phase'));
});
test('B3: the PMS push stays silent under noPeriodNote and fires without it', async () => {
  // check() runs here as it does in plain Node (period-pms-alert-guards.test.js); the jsdom globals
  // the render tests above left behind would send it down its browser path instead.
  delete global.window; delete global.document;
  const fired = [];
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async id => { fired.push(id); };
  try {
    const settings = { period: true, pms: true, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false, dailyQuote: false, hideContent: false };
    const a = { predictionsSuspended: false, predictionPending: false, daysToNext: 5, pmsDays: 5, fertileStart: '2099-01-01' };
    await M.notifEngine.check({ ...a, noPeriodNote: { daysSince: 118 } }, {}, settings, [], null);
    assert.ok(!fired.includes('pms_alert'));
    await M.notifEngine.check(a, {}, settings, [], null);
    assert.ok(fired.includes('pms_alert'), 'control');
  } finally { M.notifEngine.fire = real; }
});

// ── B3 / B4 / T1: Insights ─────────────────────────────────────────────────────────────────────
const e = loadEngine();
e.setToday('2026-06-01');
function regularDays(extraFor) {
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 6; c++) {
    for (let i = 0; i < 5; i++) days[e.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    if (extraFor) extraFor(days, start, c);
    start = e.addISO(start, 28);
  }
  return days;
}
const baseAnalysis = e.analyze(regularDays(), 'track', 'regular');
const insights = (overrides, inspect) => render(M.Insights, {
  a: { ...baseAnalysis, ...overrides }, days: {}, today: '2026-06-01', onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
}, inspect);
const tileValues = doc => [...doc.querySelectorAll('.cycle-tile-val')].map(n => n.textContent);

test('B4: nothing measured -> the luteal tile reads «—» and the ovulation day reads «حدود روز …»', async () => {
  const v = await insights({ lutealSamples: 0, isOvulationConfirmed: false }, tileValues);
  assert.equal(v[3], '—', 'no population default shown as her value');
  assert.ok(v[2].startsWith('حدود روز'), v[2]);
});
test('B4 control: a measured luteal phase and a confirmed ovulation read plainly', async () => {
  const v = await insights({ lutealSamples: 5, avgLuteal: 13, isOvulationConfirmed: true }, tileValues);
  assert.ok(v[3].includes('۱۳'), v[3]);
  assert.ok(!v[2].startsWith('حدود'), v[2]);
});
test('B3: under noPeriodNote Insights shows no phase chip and no ovulation day', async () => {
  const out = await insights({ noPeriodNote: { daysSince: 118 }, phase: 'pms' }, doc => ({ chips: doc.querySelectorAll('.phase-chip').length, v: tileValues(doc) }));
  assert.equal(out.chips, 0);
  assert.equal(out.v[2], 'نامشخص');
});
test('B3 control: without the note the phase chip renders', async () => {
  const chips = await insights({ phase: 'pms' }, doc => doc.querySelectorAll('.phase-chip').length);
  assert.equal(chips, 1);
});
test('T1: the vaginal-symptom card carries the visit-prep line', async () => {
  const body = await insights({ vaginalSymptomNote: { pattern: 'premenstrual', count: 4 } }, text);
  assert.ok(body.includes('۴۸ ساعت قبل از ویزیت'));
});

// ── R4: the daily log covers two cycles and the pain table three; each omission is stated ──────
const fourStarts = ['2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01'];
test('R4: the daily log keeps the last two cycles and says so', async () => {
  const days = { '2026-06-05': { flow: 'medium' }, '2026-07-05': { flow: 'medium' }, '2026-08-05': { flow: 'light' } };
  const out = await render(M.MedicalReport, report({ starts: fourStarts }, { days }), doc => ({
    rows: doc.querySelectorAll('.med-table')[1].querySelectorAll('tbody tr').length, body: text(doc),
  }));
  assert.equal(out.rows, 2, 'June is outside the last two cycles');
  assert.ok(out.body.includes('دو سیکل اخیر'));
});
test('R4 control: nothing older than two cycles, no window note', async () => {
  const days = { '2026-07-05': { flow: 'medium' }, '2026-08-05': { flow: 'light' } };
  const body = await render(M.MedicalReport, report({ starts: fourStarts }, { days }), text);
  assert.ok(!body.includes('دو سیکل اخیر'));
});
test('R4: the pain table keeps the last three cycles and says so; without older pain, no note', async () => {
  const pain = { location: 'pelvic', severity: 2 };
  const days = { '2026-05-03': { pain }, '2026-06-03': { pain }, '2026-08-03': { pain } };
  const out = await render(M.MedicalReport, report({ starts: fourStarts }, { days }), doc => ({ body: text(doc), rows: [...doc.querySelectorAll('.med-table')].pop().querySelectorAll('tbody tr').length }));
  assert.equal(out.rows, 2);
  assert.ok(out.body.includes('سه سیکل اخیر'));
  const body2 = await render(M.MedicalReport, report({ starts: fourStarts }, { days: { '2026-08-03': { pain } } }), text);
  assert.ok(!body2.includes('سه سیکل اخیر'));
});
