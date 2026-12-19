// The WIDE engine golden: every analyze() output field, for patients who log everything.
// scripts/native-parity-golden.mjs checks the core prediction fields on simple bleeding/BBT
// histories; this one feeds symptoms with timing, pain, LH, mucus, discharge, sex, PBAC, DRSP,
// disturbances, emergency contraception, missed doses, life stage and intents, and records the
// COMPLETE result. The native suites (CycleEngineRichGoldenTest.kt, RichGoldenParityTests.swift)
// encode their own result to JSON and compare every key.
// Days go through the PWA's sanitizeDays first, exactly as a restored backup does, so the native
// side can build its typed day entries with its own port of the same sanitizer.
// Regenerate after ANY engine.js change:  node scripts/native-parity-rich-golden.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import esbuild from 'esbuild';
import * as E from '../src/engine.js';
import { summarizeCycleAccuracy } from '../src/cycle-accuracy.js';

const N = 120;
const TODAY = '2026-10-03';
const OUT = new URL('../test/fixtures/native-parity/analyze-rich-golden.json', import.meta.url);

function rng(seed) { let s = (seed * 7919) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const SYM_PERIOD = ['cramps', 'backache', 'headache', 'fatigue', 'nausea', 'dyschezia', 'dysuria', 'pelvic_heavy'];
const SYM_PMS = ['bloating', 'irritability', 'mood_swings', 'breast_tender', 'anxiety', 'food_craving', 'insomnia', 'acne'];
const SYM_ANY = ['hot_flash', 'vaginal_itching', 'vaginal_dryness', 'vaginal_burning', 'dyspareunia', 'urge_leakage', 'brainfog', 'ovulation_pain'];
const STAGES = [null, null, 'new', 'perimenopause'];

function makePatient(seed) {
  const r = rng(seed), pick = xs => xs[Math.floor(r() * xs.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1)), chance = p => r() < p;
  const mean = pick([22, 26, 28, 30, 33, 38, 45]), spread = pick([0, 2, 5, 12]);
  const nCycles = int(2, 9), periodLen = int(3, 8);
  const habits = { bbt: chance(0.5), lh: chance(0.35), mucus: chance(0.4), pain: chance(0.5), pbac: chance(0.35), drsp: chance(0.25),
    pms: chance(0.5), any: chance(0.4), discharge: chance(0.25), sex: chance(0.4), energy: chance(0.4) };
  const days = {};
  const put = (d, patch) => { if (d <= TODAY) days[d] = { ...(days[d] || {}), ...patch }; };
  let start = E.addISO(TODAY, -int(0, 35));
  const starts = [start];
  for (let i = 0; i < nCycles; i++) { start = E.addISO(start, -Math.max(14, mean + int(-spread, spread))); starts.unshift(start); }
  for (let c = 0; c < starts.length; c++) {
    const s = starts[c], next = starts[c + 1] || E.addISO(TODAY, 1), len = Math.max(14, E.diff(s, next));
    const ov = Math.max(periodLen + 2, len - 14 + int(-2, 2)), shifts = chance(0.8);
    for (let i = 0; i < len; i++) {
      const d = E.addISO(s, i);
      if (d > TODAY) break;
      if (i < periodLen) {
        put(d, { flow: i === 0 ? 'medium' : pick(['light', 'medium', 'heavy', 'heavy']) });
        if (habits.pain && i < 3 && chance(0.7)) put(d, { symptoms: [pick(SYM_PERIOD), pick(SYM_PERIOD)],
          pain: { severity: int(1, 3), side: pick(['left', 'right', 'center', 'unsure']), location: pick(['lower_abdomen', 'pelvic', 'lower_back']),
            duration: pick(['brief', 'hours', 'all_day']), relief: pick(['not_taken', 'helped', 'not_helped']), impact: pick(['none', 'limited', 'stopped']) } });
        if (habits.pbac && chance(0.8)) put(d, { pbac: { pads: { light: int(0, 3), moderate: int(0, 3), soaked: int(0, 2) }, clots: { small: int(0, 2), large: int(0, 1) }, flooding: int(0, 1) } });
      }
      if (habits.bbt && i >= 2 && chance(0.85)) put(d, { bbt: +(36.25 + (shifts && i > ov ? 0.38 : 0) + (r() - 0.5) * 0.14).toFixed(2) });
      if (habits.lh && Math.abs(i - ov) <= 3) put(d, { lh: i === ov - 1 ? 'peak' : i === ov - 2 ? 'positive' : 'negative' });
      if (habits.mucus && i >= periodLen && i < len - 2 && chance(0.6)) put(d, { mucus: Math.abs(i - ov) <= 1 ? 'eggwhite' : i < ov ? pick(['dry', 'moist', 'sticky', 'creamy']) : pick(['dry', 'sticky']) });
      if (habits.pms && i >= len - 6 && chance(0.6)) put(d, { pmsSymptoms: [pick(SYM_PMS)], sympLevels: { [pick(SYM_PMS)]: int(1, 3) } });
      if (habits.any && chance(0.06)) put(d, { symptoms: [...(days[d]?.symptoms || []), pick(SYM_ANY)] });
      if (habits.discharge && chance(0.05)) put(d, { discharge: { consistency: pick(['thick_curd_white', 'thin_gray', 'frothy_yellow_green', 'normal']), odor: pick(['fishy', 'yeasty_sweet', 'none']) } });
      if (habits.sex && chance(0.08)) put(d, { sex: { happened: true, protected: chance(0.6) } });
      if (habits.energy && chance(0.3)) put(d, { energy: int(1, 5) });
      if (habits.drsp && i >= len - 9 && chance(0.8)) put(d, { drsp: Object.fromEntries(Array.from({ length: 6 }, () => [int(1, 24), int(1, 6)])) });
      if (chance(0.03)) put(d, { disturbances: [pick(['illness', 'alcohol', 'poor_sleep', 'travel', 'stress'])] });
    }
    if (chance(0.15)) put(E.addISO(s, int(periodLen + 3, Math.max(periodLen + 3, len - 4))), { flow: 'spotting' });
  }
  const input = {
    trackingGoal: pick(['track', 'track', 'conceive', 'prevent']), cycleStage: pick(STAGES), perimenopauseFlag: chance(0.1),
    postpartum: null, pregnantSince: null, contraceptionState: null, contraceptionEvents: {}, menarcheApprox: null, pregnancyHistory: [],
    intents: chance(0.5) ? [pick(['symptoms', 'patterns', 'bleeding', 'clinical', 'conceive', 'avoid'])] : null,
  };
  if (input.cycleStage === 'new') input.menarcheApprox = E.addISO(TODAY, -int(200, 1500)).slice(0, 7);
  const situation = pick(['none', 'none', 'none', 'pill', 'copperIud', 'larc', 'injectable', 'ec', 'missedDose', 'pregnant', 'postpartum', 'loss']);
  if (situation === 'pill') input.contraceptionState = { method: 'shortActing', since: starts[1], history: [] };
  if (situation === 'missedDose') { input.contraceptionState = { method: 'shortActing', since: starts[0], history: [] }; input.contraceptionEvents = { missedDose: { loggedOn: E.addISO(TODAY, -int(0, 6)) } }; }
  if (situation === 'copperIud') input.contraceptionState = { method: 'copperIud', since: starts[0], history: [] };
  if (situation === 'larc') input.contraceptionState = { method: 'larc', since: starts[0], history: [] };
  if (situation === 'injectable') input.contraceptionState = { method: 'injectable', since: E.addISO(TODAY, -int(10, 150)), history: [] };
  if (situation === 'ec') input.contraceptionEvents = { emergencyContraception: { takenOn: E.addISO(TODAY, -int(0, 10)), type: pick(['lng', 'upa']) } };
  const clearFlow = (from, to) => { for (const d of Object.keys(days)) if (d >= from && d <= to && days[d].flow) { const { flow: _flow, ...rest } = days[d]; if (Object.keys(rest).length) days[d] = rest; else delete days[d]; } };
  if (situation === 'pregnant') { input.pregnantSince = E.addISO(TODAY, -int(14, 90)); clearFlow(input.pregnantSince, TODAY); }
  if (situation === 'postpartum') { input.postpartum = { since: E.addISO(TODAY, -int(10, 200)), breastfeeding: chance(0.5), history: [] }; clearFlow(E.addISO(input.postpartum.since, -270), E.addISO(input.postpartum.since, -1)); }
  if (situation === 'loss') { const s = E.addISO(TODAY, -int(60, 120)), end = E.addISO(s, int(30, 50)); input.pregnancyHistory = [{ since: s, endedOn: end }]; clearFlow(s, E.addISO(end, -6)); }
  return { seed, situation, days: E.sanitizeDays(days), input };
}

// Hand-built patients the seeded generator never produces (2026-12-16). Appended after the seeds
// so every downstream golden (report, brief, feed, insights) carries them and the native ports are
// compared on them too.
//  1001: «نامنظم» at onboarding and one 29-day interval: flagged by 'onboarding-prior' alone, so no
//        surface may claim a MEASURED irregularity (STAGES above never draws 'irregular').
//  1002: three confirmed shifts with 5-day high phases: ovulatoryCycles 3, lutealSamples 0.
const BASE_INPUT = { trackingGoal: 'track', cycleStage: null, perimenopauseFlag: false, postpartum: null, pregnantSince: null,
  contraceptionState: null, contraceptionEvents: {}, menarcheApprox: null, pregnancyHistory: [], intents: null };
function handBuiltPatients() {
  const prior = {};
  for (const s of ['2026-08-15', '2026-09-13']) for (let i = 0; i < 5; i++) prior[E.addISO(s, i)] = { flow: 'medium' };
  const shortHigh = {};
  let start = E.addISO(TODAY, -5 - 72);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < 24; i++) {
      const d = E.addISO(start, i);
      if (d > TODAY) break;
      shortHigh[d] = { ...(i < 5 ? { flow: i < 2 ? 'medium' : 'light' } : {}), bbt: +((i < 19 ? 36.30 : 36.75) + (i % 2) * 0.05).toFixed(2) };
    }
    start = E.addISO(start, 24);
  }
  for (let i = 0; i < 5; i++) shortHigh[E.addISO(start, i)] = { ...(shortHigh[E.addISO(start, i)] || {}), flow: i < 2 ? 'medium' : 'light' };
  return [
    { seed: 1001, situation: 'onboardingPrior', days: E.sanitizeDays(prior), input: { ...BASE_INPUT, cycleStage: 'irregular' } },
    { seed: 1002, situation: 'veryShortHighPhase', days: E.sanitizeDays(shortHigh), input: { ...BASE_INPUT } },
  ];
}

// The Cycle-analysis page's own helpers (src/tabs/CycleAnalysis.jsx) — bundled, since that file is JSX.
async function loadAnalysisHelpers() {
  const root = new URL('..', import.meta.url).pathname;
  const out = await esbuild.build({ stdin: { contents: "import { periodIntensityByDay, energyByCycleDay, topSymptoms } from './src/tabs/CycleAnalysis.jsx'; globalThis.__ca = { periodIntensityByDay, energyByCycleDay, topSymptoms };", resolveDir: root, loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(root)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.opus': 'dataurl', '.m4a': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__ca;
}

export async function buildRichGolden() {
  const CA = await loadAnalysisHelpers();
  const prev = E._getRawToday();
  E.setToday(TODAY);
  try {
    const cases = [];
    for (const p of [...Array.from({ length: N }, (_, k) => makePatient(k + 1)), ...handBuiltPatients()]) {
      const seed = p.seed;
      const i = p.input;
      const a = E.analyze(p.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
        i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
      // JSON drops undefined keys; those are "no claim" and the native comparers skip absent keys.
      // `derived`: what the Cycle-analysis page computes from the same result (intensity per period
      // day, energy per cycle day, top symptoms) and the accuracy summary its card reads.
      const derived = a.hasData ? { intensity: CA.periodIntensityByDay(a, p.days), energy: CA.energyByCycleDay(a, p.days),
        topSymptoms: CA.topSymptoms(p.days), accuracy: summarizeCycleAccuracy(a.cycleIntervals) } : null;
      cases.push({ seed, situation: p.situation, days: p.days, input: i, expected: JSON.parse(JSON.stringify(a)), derived: JSON.parse(JSON.stringify(derived)) });
    }
    return JSON.stringify({ today: TODAY, cases }) + '\n';
  } finally {
    E.setToday(prev);
  }
}

export const RICH_GOLDEN_PATH = OUT;

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(new URL('.', OUT), { recursive: true });
  const golden = await buildRichGolden();
  writeFileSync(OUT, golden);
  console.log(`wrote ${JSON.parse(golden).cases.length} rich cases (${N} seeded + hand-built) to ${OUT.pathname}`);
}
