// Priority 2b's menarche-proximity variant (added 2026-09-06, index task 12). Heavy bleeding presenting
// AT OR NEAR MENARCHE is the strongest calendar-observable predictor of an underlying bleeding
// disorder in adolescents; these vectors pin that buildDoctorQuestions actually surfaces the
// stronger, differently-worded question — naming the specific ask a bleeding-disorder screen
// requires — rather than the generic PBAC/menorrhagia question everyone else sees, and that it
// falls back to the generic wording correctly whenever pbacMenorrhagiaNearMenarche isn't true.
//
// components.jsx has no jsdom/React-render dependency for buildDoctorQuestions (it's a plain data
// function), so it's bundled headlessly with esbuild — same approach as doctor-questions-imb.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

// Substrings unique to each variant's question copy.
const GENERIC = 'طبق چک‌لیست PBAC';
const NEAR_MENARCHE = 'اختلال انعقادی زمینه‌ای آزمایش خون';

async function loadComponents() {
  const entry = `
    import { buildDoctorQuestions } from '../src/components.jsx';
    globalThis.__M = { buildDoctorQuestions };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  const mod = 'data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64');
  await import(mod);
  return globalThis.__M;
}

let M;
test('load components.jsx (headless)', async () => {
  M = await loadComponents();
  assert.equal(typeof M.buildDoctorQuestions, 'function');
});

function questionsFor(days, menarcheApprox) {
  const a = api.analyze(days, 'track', null, false, null, null, null, null, menarcheApprox);
  const intervals = (a.cycleHistory || []).map(c => c.cycleLen).filter(Boolean);
  return M.buildDoctorQuestions({
    days, cycleHistory: a.cycleHistory, intervals, bleedEpisodes: a.bleedEpisodes,
    isHighlyIrregular: a.isHighlyIrregular, developmentallyNormal: a.developmentallyNormal,
    minCycle: a.minCycle, maxCycle: a.maxCycle,
    ovulationPatternNote: a.ovulationPatternNote, hotFlashNote: a.hotFlashNote,
    spottingPatternNote: a.spottingPatternNote, vaginalSymptomNote: a.vaginalSymptomNote,
    painPatternNote: a.painPatternNote, avgLuteal: a.avgLuteal, drspItems: a.drspItems,
    perimenopauseEarlySignal: a.perimenopauseEarlySignal,
    perimenopauseLateSignal: a.perimenopauseLateSignal,
    ovulatoryCycles: a.ovulatoryCycles, contraception: a.contraception,
    pbacMenorrhagiaNearMenarche: a.pbacMenorrhagiaNearMenarche,
  });
}

const heavyEpisode = (iso) => ({ [iso]: { flow: 'heavy', pbac: { pads: { soaked: 6 } } } }); // 120pts, alone over threshold

test('DQ-MHMB-1: heavy bleeding within 2 years of menarche fires the near-menarche variant, not the generic one', () => {
  api.setToday('2026-01-15');
  const days = heavyEpisode('2025-12-30'); // 729 days after menarcheApprox anchor
  const qs = questionsFor(days, '2024-01');
  const a = api.analyze(days, 'track', null, false, null, null, null, null, '2024-01');
  assert.equal(a.pbacMenorrhagiaNearMenarche, true, 'sanity: fixture actually trips the near-menarche flag');
  assert.equal(qs.some(q => q.q.includes(NEAR_MENARCHE)), true);
  assert.equal(qs.some(q => q.q.includes(GENERIC)), false, 'the two variants are mutually exclusive on one candidate');
});

test('DQ-MHMB-2: heavy bleeding years after menarche fires the generic question, not the near-menarche variant', () => {
  api.setToday('2026-06-17');
  const days = heavyEpisode('2026-06-01');
  const qs = questionsFor(days, '2018-01'); // long post-menarche
  const a = api.analyze(days, 'track', null, false, null, null, null, null, '2018-01');
  assert.equal(a.pbacMenorrhagiaNearMenarche, false, 'sanity: fixture is a real signal but not near menarche');
  assert.equal(qs.some(q => q.q.includes(GENERIC)), true);
  assert.equal(qs.some(q => q.q.includes(NEAR_MENARCHE)), false);
});

test('DQ-MHMB-3: heavy bleeding with menarcheApprox unknown (null) fires the generic question — current, unchanged behaviour for the overwhelming majority of users', () => {
  api.setToday('2026-06-17');
  const days = heavyEpisode('2026-06-01');
  const qs = questionsFor(days, null);
  assert.equal(qs.some(q => q.q.includes(GENERIC)), true);
  assert.equal(qs.some(q => q.q.includes(NEAR_MENARCHE)), false);
});

test('DQ-MHMB-4: no heavy bleeding at all -> neither PBAC variant fires, regardless of menarche proximity', () => {
  api.setToday('2026-01-15');
  const days = { '2025-12-30': { flow: 'medium' } }; // no pbac data, well under any threshold
  const qs = questionsFor(days, '2024-01');
  assert.equal(qs.some(q => q.q.includes(GENERIC)), false);
  assert.equal(qs.some(q => q.q.includes(NEAR_MENARCHE)), false);
});
