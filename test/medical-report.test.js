// Regression coverage for MedicalReport — added 2026-08-23 alongside the i18n migration of this
// component. There was
// no dedicated test before this pass; a region without one gets one written as
// part of the pass. Same mounting technique as drsp-card.test.js / pbac-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountMedicalReport(props) {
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
    import { MedicalReport } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, MedicalReport };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, MedicalReport } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(MedicalReport, props)); });
  return { root, act };
}

const baseA = {
  cycleLength: 28, periodLength: 5, regularity: 'regular', cycleHistory: [],
  starts: ['2026-08-01'], personalLuteal: 12, isHighlyIrregular: false, developmentallyNormal: false,
};

test('MedicalReport: renders the header/title and stat labels without crashing on an empty log', async () => {
  const { root, act } = await mountMedicalReport({ a: baseA, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  assert.ok(document.querySelector('.med-report'), 'report container should mount');
  assert.ok(document.body.textContent.includes('گزارش بالینی سیکل قاعدگی'), 'report title should render');
  assert.ok(document.body.textContent.includes('میانگین طول سیکل'), 'stat label should render');
  assert.ok(document.body.textContent.includes('تفسیر بالینی و تشخیص نهایی بر عهده متخصص است'), 'non-diagnostic disclaimer should render');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: a logged flow/BBT/LH day renders localized values in the daily-log table', async () => {
  const days = { '2026-08-05': { flow: 'medium', bbt: 36.5, lh: 'positive' } };
  const { act, root } = await mountMedicalReport({ a: { ...baseA, starts: ['2026-08-01'] }, days, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const table = [...document.querySelectorAll('.med-table')][1]; // second table is the daily log
  assert.ok(table.textContent.includes('متوسط'), 'flow label should render via the shared flow.label.* key');
  assert.ok(table.textContent.includes('مثبت'), 'LH label should render via the shared lhPicker.result.* key');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: sex activity column only renders when reportInclude.sex is set', async () => {
  const days = { '2026-08-05': { flow: 'light', sex: { happened: true, protected: true } } };
  const { act: act1, root: root1 } = await mountMedicalReport({ a: baseA, days, calSystem: 'jalali', reportInclude: { sex: false }, drspEnabled: false });
  assert.ok(!document.body.textContent.includes('فعالیت جنسی'), 'sex column must be excluded from the report by default (privacy)');
  await act1(async () => { root1.unmount(); });

  const { act: act2, root: root2 } = await mountMedicalReport({ a: baseA, days, calSystem: 'jalali', reportInclude: { sex: true }, drspEnabled: false });
  assert.ok(document.body.textContent.includes('فعالیت جنسی'), 'sex column should appear once the user opts it in');
  assert.ok(document.body.textContent.includes('با محافظت'), 'protected-sex suffix should render');
  await act2(async () => { root2.unmount(); });
});

test('MedicalReport: the developmentally-normal vs. irregular clinical alert renders the correct label', async () => {
  const { act: act1, root: root1 } = await mountMedicalReport({
    a: { ...baseA, isHighlyIrregular: true, developmentallyNormal: true }, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false,
  });
  assert.ok(document.body.textContent.includes('ملاحظه بالینی'), 'developmentally-normal branch should show its own label');
  assert.ok(!document.body.textContent.includes('توجه بالینی'), 'the other branch label must not also render');
  await act1(async () => { root1.unmount(); });

  const { act: act2, root: root2 } = await mountMedicalReport({
    a: { ...baseA, isHighlyIrregular: true, developmentallyNormal: false }, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false,
  });
  assert.ok(document.body.textContent.includes('توجه بالینی'), 'irregular branch should show its own label');
  await act2(async () => { root2.unmount(); });
});

test('MedicalReport: a logged pain entry renders the pain protocol table with localized labels', async () => {
  const days = { '2026-08-05': { pain: { side: 'left', location: 'lower_back', severity: 2, duration: 'hours' } } };
  const { act, root } = await mountMedicalReport({ a: baseA, days, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  assert.ok(document.body.textContent.includes('پروتکل ثبت لگنی و درد شکمی شدید'), 'pain section heading should render');
  assert.ok(document.body.textContent.includes('سمت چپ'), 'pain side label should render');
  assert.ok(document.body.textContent.includes('کمر/پهلو'), 'pain location label should use the report-specific wording, not PainCard\'s');
  assert.ok(document.body.textContent.includes('متوسط'), 'pain severity level 2 should render');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: pain.relief / pain.impact reach the clinician table (added 2026-09-24)', async () => {
  const days = { '2026-08-05': { pain: { severity: 2, relief: 'not_helped', impact: 'stopped' } } };
  const { act, root } = await mountMedicalReport({ a: baseA, days, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const text = document.body.textContent;
  assert.ok(text.includes('اثر مسکن') && text.includes('اثر بر کارهای روزمره'), 'both column headers render');
  assert.ok(text.includes('اثر نکرد') && text.includes('نتوانستم انجامشان بدهم'), 'both values render as labels, not raw keys');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: pain.radiatesToLeg reaches the clinician table (added 2026-11-18)', async () => {
  const days = { '2026-11-05': { pain: { severity: 2, location: 'pelvic', radiatesToLeg: true } } };
  const { act, root } = await mountMedicalReport({ a: baseA, days, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  assert.ok(document.body.textContent.includes('به پا تیر می‌کشه'));
  await act(async () => { root.unmount(); });
});

// ---- 2026-09-29: report-correctness fixes ----

// The cycle-history table used to pair each start with the PREVIOUS cycle's length (a.cycleHistory's
// cycleLen = diff(prevStart, start)), so the running cycle showed a finished length.
// NEGATIVE CONTROL RUN: rendering from a.cycleHistory again puts «۲۸» on the first row.
test('MedicalReport: each history row shows its own cycle length; the running cycle reads «در جریان»', async () => {
  const a = { ...baseA, starts: ['2026-07-01', '2026-07-29', '2026-09-01'], lens: [5, 6, 4],
    cycleHistory: [{ start: '2026-07-29', periodLen: 6, cycleLen: 28 }, { start: '2026-09-01', periodLen: 4, cycleLen: 34 }] };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const rows = [...document.querySelectorAll('.med-table')][0].querySelectorAll('tbody tr');
  assert.equal(rows.length, 3);
  assert.ok(rows[0].textContent.includes('در جریان'), 'current cycle has no length yet');
  assert.ok(rows[1].textContent.includes('۳۴') && rows[1].textContent.includes('۶'), '29 Jul cycle: 34 days, its own 6-day bleed');
  assert.ok(rows[2].textContent.includes('۲۸') && rows[2].textContent.includes('۵'), '1 Jul cycle: 28 days, its own 5-day bleed');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: with no evaluable temperature data the ovulation and luteal tiles read «—» and the alert makes no BBT claim', async () => {
  const a = { ...baseA, isHighlyIrregular: true, lutealSamples: 0, ovulationEvaluation: { evaluated: 0, confirmed: 0 } };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const tiles = [...document.querySelectorAll('.med-stat-v')].map(n => n.textContent);
  assert.equal(tiles[4], '—', 'ovulation tile');
  assert.equal(tiles[5], '—', 'luteal tile must not print the population default as her value');
  const text = document.body.textContent;
  assert.ok(text.includes('قابل ارزیابی نیست'), 'no-BBT alert text');
  assert.ok(!text.includes('جهش حرارتی ثبت نشده است'), 'the BBT-based alert must not render without BBT');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: with evaluable cycles the ovulation tile divides by them, not by every cycle', async () => {
  const a = { ...baseA, isHighlyIrregular: true, reportLuteal: { avg: 11, samples: 2 }, ovulationEvaluation: { evaluated: 3, confirmed: 1 } };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const tiles = [...document.querySelectorAll('.med-stat-v')].map(n => n.textContent);
  assert.equal(tiles[4], '۱ / ۳');
  assert.equal(tiles[5], '۱۱ (از ۲ سیکل)');
  assert.ok(document.body.textContent.includes('جهش حرارتی ثبت نشده است'), 'BBT-based alert when BBT exists');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: the pain table labels the side column as a side, not as radiation', async () => {
  const days = { '2026-08-05': { pain: { side: 'left', severity: 2 } } };
  const { act, root } = await mountMedicalReport({ a: baseA, days, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const text = document.body.textContent;
  assert.ok(text.includes('سمت درد'));
  assert.ok(!text.includes('جهت انتشار'));
  await act(async () => { root.unmount(); });
});

// 2026-09-29: alert content for the transition and for adolescents.
// NEGATIVE CONTROL RUN: removing the pbacMenorrhagiaSignal suffix fails the adolescent test.
test('MedicalReport: a transition signal names the transition instead of the generic irregularity text', async () => {
  const a = { ...baseA, isHighlyIrregular: true, perimenopauseEarlySignal: true, ovulationEvaluation: { evaluated: 0, confirmed: 0 } };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const text = document.body.textContent;
  assert.ok(text.includes('گذار اولیهٔ یائسگی'));
  assert.ok(!text.includes('قابل ارزیابی نیست'));
  await act(async () => { root.unmount(); });
});

test('MedicalReport: the adolescent note flags heavy bleeding and a cycle outside 21-45 days', async () => {
  const a = { ...baseA, isHighlyIrregular: true, developmentallyNormal: true, pbacMenorrhagiaSignal: true,
    cycleHistory: [{ start: '2026-07-01', periodLen: 7, cycleLen: 31 }, { start: '2026-08-24', periodLen: 7, cycleLen: 54 }] };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const text = document.body.textContent;
  assert.ok(text.includes('ملاحظه بالینی'));
  assert.ok(text.includes('خونریزی سنگین (امتیاز PBAC'), 'heavy-bleeding sentence');
  assert.ok(text.includes('خارج از محدودهٔ معمول نوجوانی'), 'out-of-range sentence');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: the adolescent note stays as before with in-range cycles and no heavy bleeding', async () => {
  const a = { ...baseA, isHighlyIrregular: true, developmentallyNormal: true, pbacMenorrhagiaSignal: false,
    cycleHistory: [{ start: '2026-07-01', periodLen: 5, cycleLen: 31 }, { start: '2026-08-10', periodLen: 5, cycleLen: 40 }] };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const text = document.body.textContent;
  assert.ok(!text.includes('خونریزی سنگین (امتیاز PBAC') && !text.includes('خارج از محدودهٔ معمول نوجوانی'));
  await act(async () => { root.unmount(); });
});

// 2026-09-30: the luteal tile names its sample size; heavy bleeding leads the adolescent note.
test('MedicalReport: luteal tile shows how many cycles it rests on', async () => {
  const a = { ...baseA, reportLuteal: { avg: 12, samples: 2 } };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const tiles = [...document.querySelectorAll('.med-stat-v')].map(n => n.textContent);
  assert.ok(tiles[5].includes('۱۲') && tiles[5].includes('از ۲ سیکل'), tiles[5]);
  await act(async () => { root.unmount(); });
});

// NEGATIVE CONTROL RUN: moving the heavy-bleeding sentence back after developmentalText fails this.
test('MedicalReport: in the adolescent note the heavy-bleeding sentence comes before the reassurance', async () => {
  const a = { ...baseA, isHighlyIrregular: true, developmentallyNormal: true, pbacMenorrhagiaSignal: true };
  const { act, root } = await mountMedicalReport({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const text = document.querySelector('.med-alert').textContent;
  assert.ok(text.indexOf('خونریزی سنگین (امتیاز PBAC') < text.indexOf('قاعدگی به‌تازگی شروع شده'));
  await act(async () => { root.unmount(); });
});
