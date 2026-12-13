// Fixes from a simulated case review of survey cases 15-20.
// Each block pins one change and carries a vector for the opposite state, so the pair controls itself.
//   P  claimablePhase: no "you are in phase X" claim when predictions are suspended, after ~3 months
//      without a period, in an unusually long cycle, or (except 'menstrual') on a hormonal method
//   O  Insights: no ovulation day on a hormonal method
//   R  report: bleeding after birth is labelled, not «در جریان»; 28/5 defaults print as «—»
//   H  the hot-flash doctor question no longer says "hormonal changes"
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
    import { claimablePhase } from '../src/forecast.js';
    globalThis.__M = { React, act, createRoot, MedicalReport, buildDoctorQuestions, Insights, generateDailyFeed, generateAlertItems, notifEngine, claimablePhase };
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

async function render(Component, props, inspect) {
  setupDom();
  const root = M.createRoot(document.getElementById('root'));
  await M.act(async () => { root.render(M.React.createElement(Component, props)); });
  const result = inspect(document);
  await M.act(async () => { root.unmount(); });
  return result;
}

// ── P: one gate for every phase claim ──────────────────────────────────────────────────────────
const pms = { phase: 'pms', predictionsSuspended: false, noPeriodNote: null, unusuallyLongCycle: false, contraception: false };
test('P: claimablePhase passes the engine phase through when nothing makes it false', () => {
  assert.equal(M.claimablePhase(pms), 'pms');
});
test('P: claimablePhase is null postpartum/pregnant, without a period ~3 months, and in an unusually long cycle', () => {
  assert.equal(M.claimablePhase({ ...pms, predictionsSuspended: true }), null);
  assert.equal(M.claimablePhase({ ...pms, noPeriodNote: { daysSince: 118 } }), null);
  assert.equal(M.claimablePhase({ ...pms, unusuallyLongCycle: true }), null);
});
test('P: on a hormonal method only a bleed reads as a phase, missed dose or not', () => {
  assert.equal(M.claimablePhase({ ...pms, contraception: true }), null);
  assert.equal(M.claimablePhase({ ...pms, contraception: true, missedDoseActive: true, emergencyContraceptionActive: true }), null);
  assert.equal(M.claimablePhase({ ...pms, contraception: true, phase: 'menstrual' }), 'menstrual');
});

const feedIds = a => M.generateDailyFeed(a, {}, '2026-10-03', {}).map(x => x.id);
const feedA = { ...pms, cycleDay: 26, periodLength: 5, trackingGoal: 'track' };
test('P: no phase tip on the pill, in an unusually long cycle, or postpartum', () => {
  assert.ok(feedIds(feedA).includes('phase'), 'control: the tip shows in an ordinary PMS window');
  assert.ok(!feedIds({ ...feedA, contraception: true }).includes('phase'));
  assert.ok(!feedIds({ ...feedA, cycleDay: 55, unusuallyLongCycle: true }).includes('phase'));
  assert.ok(!feedIds({ ...feedA, cycleDay: 216, predictionsSuspended: true }).includes('phase'));
});

const alertIds = a => M.generateAlertItems(a, {}, '2026-10-03', false, 'jalali', Date.now()).map(x => x.id);
const alertA = { ...pms, predictionPending: false, daysToNext: 4, pmsDays: 5 };
test('P: no in-app PMS alert on the pill or in an unusually long cycle', () => {
  assert.ok(alertIds(alertA).includes('pmsAlert'), 'control');
  assert.ok(!alertIds({ ...alertA, contraception: true }).includes('pmsAlert'));
  assert.ok(!alertIds({ ...alertA, unusuallyLongCycle: true }).includes('pmsAlert'));
});
test('P: the PMS push stays silent on the pill and fires without it', async () => {
  delete global.window; delete global.document;
  const fired = [];
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async id => { fired.push(id); };
  try {
    const settings = { period: true, pms: true, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false, dailyQuote: false, hideContent: false };
    const a = { ...pms, predictionPending: false, daysToNext: 5, pmsDays: 5, fertileStart: '2099-01-01' };
    await M.notifEngine.check({ ...a, contraception: true }, {}, settings, [], null);
    assert.ok(!fired.includes('pms_alert'));
    await M.notifEngine.check(a, {}, settings, [], null);
    assert.ok(fired.includes('pms_alert'), 'control');
  } finally { M.notifEngine.fire = real; }
});

// ── P / O: Insights ────────────────────────────────────────────────────────────────────────────
const e = loadEngine();
e.setToday('2026-06-01');
function regularDays() {
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 6; c++) {
    for (let i = 0; i < 5; i++) days[e.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = e.addISO(start, 28);
  }
  return days;
}
const baseAnalysis = e.analyze(regularDays(), 'track', 'regular');
const insights = (overrides, inspect) => render(M.Insights, {
  a: { ...baseAnalysis, ...overrides }, days: {}, today: '2026-06-01', onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
}, inspect);
const ovDayTile = doc => [...doc.querySelectorAll('.cycle-tile-val')].map(n => n.textContent)[2];
test('P: Insights shows no phase chip on the pill outside a bleed', async () => {
  assert.equal(await insights({ phase: 'pms' }, doc => doc.querySelectorAll('.phase-chip').length), 1, 'control');
  assert.equal(await insights({ phase: 'pms', contraception: true }, doc => doc.querySelectorAll('.phase-chip').length), 0);
});
test('O: no ovulation day on a hormonal method; it reads as a day without one', async () => {
  assert.notEqual(await insights({}, ovDayTile), 'نامشخص', 'control: the day shows without a method');
  assert.equal(await insights({ contraception: true }, ovDayTile), 'نامشخص');
});

// ── R: the report ──────────────────────────────────────────────────────────────────────────────
const baseA = {
  cycleLength: 28, periodLength: 5, regularity: 'unknown', cycleHistory: [], personalLuteal: 12,
  isHighlyIrregular: false, developmentallyNormal: false, starts: ['2026-03-02'], lens: [24],
};
const report = a => ({ a: { ...baseA, ...a }, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
const tiles = doc => [...doc.querySelectorAll('.med-stat-v')].map(n => n.textContent);
const historyCell = doc => doc.querySelector('.med-table tbody tr td:nth-child(2)').textContent;
test('R: default averages print as «—»; measured ones print as numbers', async () => {
  const unmeasured = await render(M.MedicalReport, report({ cycleLengthMeasured: false, periodLengthMeasured: false }), tiles);
  assert.deepEqual(unmeasured.slice(0, 2), ['—', '—']);
  const measured = await render(M.MedicalReport, report({ cycleLengthMeasured: true, periodLengthMeasured: true }), tiles);
  assert.deepEqual(measured.slice(0, 2), ['۲۸', '۵'], 'control');
});
test('R: a postpartum-lochia row is labelled as bleeding after birth, not «در جریان»', async () => {
  const lochia = [{ start: '2026-03-02', end: '2026-03-25', classification: 'spotting', reason: 'postpartum-lochia' }];
  assert.equal(await render(M.MedicalReport, report({ bleedEpisodes: lochia }), historyCell), 'خونریزی پس از زایمان');
  assert.equal(await render(M.MedicalReport, report({ bleedEpisodes: [] }), historyCell), 'در جریان', 'control');
});
test('R: the engine keeps lochia labelled when it is all she has logged, and says its averages are defaults', () => {
  e.setToday('2026-10-03');
  const days = {};
  for (let i = 0; i < 24; i++) days[e.addISO('2026-03-02', i)] = { flow: i < 5 ? 'medium' : i < 14 ? 'light' : 'spotting' };
  const pp = e.analyze(days, 'track', null, false, { since: '2026-03-02', breastfeeding: true, history: [] });
  assert.equal(pp.bleedEpisodes[0].reason, 'postpartum-lochia');
  assert.equal(pp.cycleLengthMeasured, false);
  assert.equal(pp.periodLengthMeasured, false);
  const plain = e.analyze(days, 'track', null);
  assert.equal(plain.bleedEpisodes[0].classification, 'period', 'control: without postpartum it is her only period');
  e.setToday('2026-06-01');
});
test('R: an ordinary history reports measured averages', () => {
  assert.equal(baseAnalysis.cycleLengthMeasured, true);
  assert.equal(baseAnalysis.periodLengthMeasured, true);
});

// ── H: hot-flash question ──────────────────────────────────────────────────────────────────────
test('H: the hot-flash question asks about the cause without pointing at hormones', () => {
  const qs = M.buildDoctorQuestions({ days: {}, cycleHistory: [], intervals: [], bleedEpisodes: [], ovulatoryCycles: 0, hotFlashNote: { pattern: 'nonCyclic' } }).map(x => x.q);
  const q = qs.find(x => x.includes('گرگرفتگی'));
  assert.ok(q, qs.join('\n'));
  assert.ok(!q.includes('هورمون'), q);
  assert.ok(q.includes('علت'), q);
});
