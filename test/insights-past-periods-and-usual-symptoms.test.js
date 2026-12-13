// 2026-11-24, two ideas from the competitor review, both placed by the maintainers inside Insights' cycle card:
//   1. «ثبت پریودهای قبلی» under the confidence explanation (from Lunavi's "log past periods to
//      improve"), shown only for the plain history reason with fewer than CONF_FEW_CYCLES cycles.
//   2. Her own usual premenstrual symptoms under the PMS phase explanation (the «؟» tooltip),
//      through notifications.js's usualPmsSymptomIds: the same gate as the PMS push.
// Real engine output for the Insights mounts; a hand-built `a` only where a branch cannot be
// reached cheaply (isHighlyIrregular), and then it starts from a real analyze() result.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const engine = loadEngine();
const TODAY = '2028-01-01';

// `cycles` complete 28-day calendar-only cycles (no BBT), the latest period starting 10 days ago.
function calendarCohort(cycles) {
  const days = {};
  let start = engine.addISO(TODAY, -(cycles * 28 + 10));
  for (let c = 0; c <= cycles; c++) {
    for (let i = 0; i < 4; i++) days[engine.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = engine.addISO(start, 28);
  }
  return days;
}

let probe = null;
async function loadProbe() {
  if (probe) return probe;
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
    import { PhaseChip } from '../src/deferredPanels.jsx';
    import { usualPmsSymptomIds, personalizedPhaseSymptom, USUAL_PMS_SYMPTOMS_MAX } from '../src/notifications.js';
    globalThis.__probe = { React, act, createRoot, Insights, PhaseChip, usualPmsSymptomIds, personalizedPhaseSymptom, USUAL_PMS_SYMPTOMS_MAX };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  probe = { ...globalThis.__probe, dom };
  return probe;
}

async function mount(element) {
  const { act, createRoot, dom } = await loadProbe();
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(element); });
  const click = async el => act(async () => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  const unmount = async () => act(async () => { root.unmount(); });
  return { click, unmount };
}

async function mountInsightsWithConfidenceOpen(a) {
  const { React, Insights } = await loadProbe();
  const switched = [];
  const m = await mount(React.createElement(Insights, {
    a, days: {}, today: TODAY, onTabSwitch: tab => switched.push(tab), calSystem: 'jalali', drspEnabled: false,
  }));
  const badge = document.querySelector('.conf-badge-btn');
  assert.ok(badge, 'the confidence badge must render');
  await m.click(badge);
  return { ...m, switched };
}

test('confidence card: under 4 cycles with the plain history reason, «ثبت پریودهای قبلی» opens the calendar', async () => {
  engine.setToday(TODAY);
  const a = engine.analyze(calendarCohort(2), 'track', 'regular');
  assert.ok(!a.contraception && !a.isOvulationConfirmed && !a.isHighlyIrregular, 'sanity: the plain history reason');
  const { click, unmount, switched } = await mountInsightsWithConfidenceOpen(a);
  const box = document.querySelector('.conf-past-periods');
  assert.ok(box, 'the past-periods hint must render for 2 cycles');
  assert.ok(box.textContent.includes('ثبت پریودهای قبلی'));
  await click(box.querySelector('button'));
  assert.deepEqual(switched, ['calendar']);
  await unmount();
});

test('confidence card: no past-periods hint once she has 4+ cycles', async () => {
  engine.setToday(TODAY);
  const a = engine.analyze(calendarCohort(6), 'track', 'regular');
  const { unmount } = await mountInsightsWithConfidenceOpen(a);
  assert.ok(document.querySelector('.conf-explain'), 'sanity: the explanation is open');
  assert.equal(document.querySelector('.conf-past-periods'), null);
  await unmount();
});

test('confidence card: no past-periods hint when the reason is irregular cycles or a hormonal method', async () => {
  engine.setToday(TODAY);
  const base = engine.analyze(calendarCohort(2), 'track', 'regular');
  for (const a of [{ ...base, isHighlyIrregular: true }, { ...base, contraception: 'pill' }, { ...base, isOvulationConfirmed: true }]) {
    const { unmount } = await mountInsightsWithConfidenceOpen(a);
    assert.ok(document.querySelector('.conf-explain'), 'sanity: the explanation is open');
    assert.equal(document.querySelector('.conf-past-periods'), null, 'a reason that is not missing history must not offer logging as the fix');
    await unmount();
  }
});

const pattern = (id, cycles, kind = 'premenstrual') => ({ id, pattern: kind, cycles, premMean: 0.8, baseMean: 0.1 });

test('usualPmsSymptomIds: premenstrual only, 3+ cycles, engine order, at most 3', async () => {
  const { usualPmsSymptomIds, USUAL_PMS_SYMPTOMS_MAX } = await loadProbe();
  assert.equal(USUAL_PMS_SYMPTOMS_MAX, 3);
  const a = { symptomPatterns: [pattern('bloating', 5), pattern('headache', 4), pattern('acne', 2), pattern('cramps', 3, 'midcycle'),
    pattern('fatigue', 3), pattern('breast_tender', 3)] };
  assert.deepEqual(usualPmsSymptomIds(a), ['bloating', 'headache', 'fatigue']);
  assert.deepEqual(usualPmsSymptomIds({}), []);
  assert.deepEqual(usualPmsSymptomIds(null), []);
});

test('usualPmsSymptomIds: nothing for a girl in the developmental window (same gate as the PMS push)', async () => {
  const { usualPmsSymptomIds, personalizedPhaseSymptom } = await loadProbe();
  const a = { developmentallyNormal: true, symptomPatterns: [pattern('cramps', 6)] };
  assert.deepEqual(usualPmsSymptomIds(a), []);
  assert.equal(personalizedPhaseSymptom(a), null, 'the shared gate still suppresses the push');
  assert.deepEqual(personalizedPhaseSymptom({ symptomPatterns: [pattern('cramps', 3)] }), { id: 'cramps', cycles: 3 }, 'refactor kept the push behaviour');
});

async function openPhaseChip(phase, usualSymptoms) {
  const { React, PhaseChip } = await loadProbe();
  const m = await mount(React.createElement(PhaseChip, { phase, usualSymptoms }));
  await m.click(document.querySelector('.phase-info-btn'));
  return m;
}

test('PhaseChip: the PMS explanation lists her usual symptoms', async () => {
  const { unmount } = await openPhaseChip('pms', ['نفخ', 'سردرد']);
  const line = document.querySelector('.phase-tooltip-usual');
  assert.ok(line, 'the usual-symptoms line must render under the PMS explanation');
  assert.ok(line.textContent.includes('نفخ، سردرد'), line.textContent);
  await unmount();
});

test('PhaseChip: no usual-symptoms line outside PMS or with nothing to name', async () => {
  for (const [phase, list] of [['luteal', ['نفخ']], ['menstrual', ['نفخ']], ['pms', []]]) {
    const { unmount } = await openPhaseChip(phase, list);
    assert.ok(document.querySelector('.phase-tooltip'), `sanity: the ${phase} explanation is open`);
    assert.equal(document.querySelector('.phase-tooltip-usual'), null, `${phase} / ${list.length}`);
    await unmount();
  }
});

test('Insights wires her usual premenstrual symptoms into the PMS explanation', async () => {
  engine.setToday(TODAY);
  const base = engine.analyze(calendarCohort(6), 'track', 'regular');
  const { React, Insights } = await loadProbe();
  for (const [a, expected] of [
    [{ ...base, phase: 'pms', daysToNext: 3, symptomPatterns: [pattern('bloating', 4)] }, true],
    [{ ...base, phase: 'pms', daysToNext: 3, developmentallyNormal: true, symptomPatterns: [pattern('bloating', 4)] }, false],
  ]) {
    const m = await mount(React.createElement(Insights, { a, days: {}, today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false }));
    const info = document.querySelector('.phase-info-btn');
    assert.ok(info, 'sanity: the PMS chip renders');
    await m.click(info);
    const line = document.querySelector('.phase-tooltip-usual');
    assert.equal(!!line, expected);
    if (expected) assert.ok(line.textContent.includes('نفخ'), line.textContent);
    await m.unmount();
  }
});
