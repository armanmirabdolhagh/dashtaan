// Decision D2 (2026-09-07) — PBAC keeps its trigger; what changed is that a score can no longer
// close the question on its own.
//
// WHAT THE DECISION WAS, because the test only makes sense against it. D2 was posed as "demote
// pbacMenorrhagiaSignal and promote the `hmb` screener" (the 2026-09-04 engine modernisation review). That
// swap is NOT what shipped, for two reasons the research doc did not weigh: PBAC is prospective
// data the woman is already producing and the engine can read every cycle, while the screener is
// six retrospective yes/no items she has to go and find; and `tabs/Screening.jsx` deliberately
// persists NOTHING, so no engine signal could ever be routed through it. Swapping them would have
// shrunk who gets reached.
//
// What DID ship is the half of NG88 the app was missing. NICE defines heavy menstrual bleeding by
// quality-of-life impact, having moved away from the 80 mL volume threshold that PBAC's >=100 is a
// proxy for — so the below-threshold branch, standing alone, told a woman whose periods stop her
// working that she was fine. These vectors pin the three pieces of that, each of which renders
// perfectly while being wrong if it regresses:
//   1. the QoL sentence appears under BOTH branches, not only the reassuring one;
//   2. the Screening link is gated on the tab actually being enabled (App.jsx bounces a disabled
//      optional tab straight back to Calendar, so an ungated button is the dead-deep-link failure
//      AGENTS.md already names);
//   3. the doctor-facing evidence line admits the score was produced without the pictorial chart.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const { loadEngine } = require('./extract-engine.js');
const engine = loadEngine();

// Two completed cycles (Insights returns early below periodsCount>=2), the second carrying PBAC
// counts. `heavy` decides which side of PBAC_MENORRHAGIA_THRESHOLD the episode lands on: 6 soaked
// pads = 120 (over), 1 soaked pad = 20 (under). Both must render the same QoL sentence.
function daysWithPbac(heavy) {
  const days = {};
  for (let i = 0; i < 5; i++) days[engine.addISO('2026-03-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 5; i++) days[engine.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  days['2026-04-01'] = { ...days['2026-04-01'], pbac: { pads: { soaked: heavy ? 6 : 1 } } };
  return days;
}

let probe = null;
async function renderInsights({ heavy, enabledTabs }) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  if (!probe) {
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
    probe = globalThis.__probe;
  }
  const { React, act, createRoot, Insights } = probe;

  engine.setToday('2026-04-13');
  const a = engine.analyze(daysWithPbac(heavy), 'track', null);
  const switched = [];
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(Insights, {
      a, days: {}, today: '2026-04-13',
      onTabSwitch: tab => switched.push(tab), calSystem: 'jalali', drspEnabled: false,
      enabledTabs,
    }));
  });
  return { a, root, act, dom, switched, text: document.body.textContent };
}

// The distinguishing clause of insights.pbac.qualityOfLife. Deliberately NOT a substring shared
// with insights.pbac.menorrhagiaSignal or .normalSignal — both of those also mention «منوراژی» and
// «آستانه», so a lazier assertion would pass with the new paragraph missing entirely.
const QOL_CLAUSE = 'فقط بر اساس حجم نیست';

test('D2/1a: the quality-of-life sentence renders when the score is OVER the threshold', async () => {
  const { a, root, act, text } = await renderInsights({ heavy: true, enabledTabs: ['games'] });
  assert.equal(a.pbacMenorrhagiaSignal, true, 'fixture must actually trip the menorrhagia signal');
  assert.ok(text.includes(QOL_CLAUSE), 'NG88 quality-of-life sentence missing on the over-threshold card');
  await act(async () => { root.unmount(); });
});

test('D2/1b: it renders BELOW the threshold too — this is the case the decision exists for', async () => {
  // The whole point. `insights.pbac.normalSignal` is factually correct and, alone, reads as "you
  // are fine" to a woman NG88 would classify as having heavy menstrual bleeding. If a future edit
  // moves the sentence inside the menorrhagiaSignal branch, everything still renders and this is
  // the only thing that fails.
  const { a, root, act, text } = await renderInsights({ heavy: false, enabledTabs: ['games'] });
  assert.equal(a.pbacMenorrhagiaSignal, false, 'fixture must be BELOW the threshold');
  assert.ok(text.includes('پایین‌تر از آستانهٔ مرجع'), 'the factual below-threshold line should still be there');
  assert.ok(text.includes(QOL_CLAUSE), 'the below-threshold card closed the question with no QoL sentence');
  await act(async () => { root.unmount(); });
});

test('D2/2: the screener link appears only when the Screening tab is actually enabled', async () => {
  // 'screening' is in the two-slot OPTIONAL pool. App.jsx's guard effect sends any optional tab
  // that is not in enabledTabs straight back to Calendar, so an ungated button would animate,
  // navigate, and land her somewhere else — the deep-link-outlives-its-destination failure.
  const off = await renderInsights({ heavy: true, enabledTabs: ['games'] });
  assert.ok(!off.text.includes('پرسش‌نامهٔ خونریزی سنگین'),
    'the link rendered for a user who has no Screening tab to land on');
  await off.act(async () => { off.root.unmount(); });

  const on = await renderInsights({ heavy: true, enabledTabs: ['screening'] });
  assert.ok(on.text.includes('پرسش‌نامهٔ خونریزی سنگین'), 'the link should render when the tab is enabled');
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('پرسش‌نامهٔ خونریزی سنگین'));
  await on.act(async () => { btn.dispatchEvent(new on.dom.window.MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(on.switched, ['screening'], 'the link must navigate to the Screening tab');
  await on.act(async () => { on.root.unmount(); });
});

test('D2/3: the doctor question admits the score was scored without the pictorial chart', async () => {
  // Naming "Higham/PBAC" and ">80 mL" to a clinician implies the pictorial chart was used. It was
  // not. A doctor over-reading a number is the one failure a doctor-facing artifact must not have.
  const { buildDoctorQuestions } = await (async () => {
    const entry = `
      import { buildDoctorQuestions } from '../src/components.jsx';
      globalThis.__dq = { buildDoctorQuestions };
    `;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    return globalThis.__dq;
  })();

  const qs = buildDoctorQuestions({
    days: {}, cycleHistory: [], intervals: [],
    bleedEpisodes: [{ classification: 'period', pbacTotal: 140, pbacPossibleMenorrhagia: true }],
    isHighlyIrregular: false, developmentallyNormal: false, minCycle: 27, maxCycle: 29,
    ovulationPatternNote: null, hotFlashNote: null, spottingPatternNote: null,
    vaginalSymptomNote: null, painPatternNote: null, avgLuteal: null, drspItems: [],
    perimenopauseEarlySignal: false, perimenopauseLateSignal: false, ovulatoryCycles: 0,
    contraception: false, pbacMenorrhagiaNearMenarche: false,
  });
  const pbacQ = qs.find(q => q.ev && q.ev.includes('۱۴۰'));
  assert.ok(pbacQ, 'the PBAC doctor question should be present for a 140-point episode');
  assert.ok(pbacQ.ev.includes('بدون تصاویر مرجع'),
    'the evidence line lets a clinician read this as a chart-scored measurement: ' + pbacQ.ev);
  // And it must not have thrown the useful part away in the process — the score and the
  // instrument's own threshold are still what makes the line worth showing a doctor.
  assert.ok(pbacQ.ev.includes('۱۴۰') && pbacQ.ev.includes('Higham'),
    'the caveat replaced the evidence instead of qualifying it');
});

// Priority 2d (added 2026-09-30): heavy flow from the flow level alone. Asked when there is no PBAC
// heavy-bleeding question, and NOT asked alongside one — one finding, one question.
test('heavyFlowNote: asks the heavy-bleeding question without PBAC, and stays silent when PBAC already asked', async () => {
  const entry = `
    import { buildDoctorQuestions } from '../src/components.jsx';
    globalThis.__dq2 = { buildDoctorQuestions };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { buildDoctorQuestions } = globalThis.__dq2;
  const base = {
    days: {}, cycleHistory: [], intervals: [],
    isHighlyIrregular: false, developmentallyNormal: false, minCycle: 27, maxCycle: 29,
    ovulationPatternNote: null, hotFlashNote: null, spottingPatternNote: null,
    vaginalSymptomNote: null, painPatternNote: null, avgLuteal: null, drspItems: [],
    perimenopauseEarlySignal: false, perimenopauseLateSignal: false, ovulatoryCycles: 0,
    contraception: false, pbacMenorrhagiaNearMenarche: false,
    heavyFlowNote: { periods: 2, evaluated: 3 },
  };
  const withoutPbac = buildDoctorQuestions({ ...base, bleedEpisodes: [{ classification: 'period' }] });
  const q = withoutPbac.find(x => x.q.includes('فریتین'));
  assert.ok(q, 'the heavy-flow question must be asked when there is no PBAC question');
  assert.ok(q.ev.includes('نه اندازه‌گیریِ حجمِ خون'), 'the evidence must say it is her rating, not a volume: ' + q.ev);
  const withPbac = buildDoctorQuestions({ ...base, bleedEpisodes: [{ classification: 'period', pbacTotal: 140, pbacPossibleMenorrhagia: true }] });
  assert.ok(!withPbac.some(x => x.q.includes('فریتین') && x.ev.includes('نه اندازه‌گیریِ حجمِ خون')),
    'with a PBAC heavy-bleeding question already present, the flow-level one must not repeat it');
});
