// Golden vectors for the native ports (android-native/, ios-native/).
// Runs the REAL src/engine.js analyze() over seeded synthetic patients and writes inputs + outputs
// to test/fixtures/native-parity/analyze-golden.json. CycleEngineGoldenTest.kt and
// GoldenParityTests.swift replay the same inputs through the Kotlin/Swift ports and must match.
// Regenerate after ANY engine.js change:  node scripts/native-parity-golden.mjs
// Patient generator mirrors scripts/clinical-fuzz.mjs (bleeding, BBT, spotting, contraception,
// pregnancy, postpartum, loss), restricted to fields both ports model.
import { writeFileSync, mkdirSync } from 'node:fs';
import * as E from '../src/engine.js';

const N = 300;
const UNUSED_EPISODE_CASES = 12;
const TODAY = '2026-10-03';
const OUT = new URL('../test/fixtures/native-parity/analyze-golden.json', import.meta.url);
// Fields compared on every platform. Add a field here and to both native comparers together.
export const COMPARED_FIELDS = [
  'hasData', 'cycleLength', 'periodLength', 'starts', 'nextStart', 'daysToNext', 'cycleDay', 'phase',
  'predictionPending', 'predictionEarliest', 'predictionLatest', 'fertileStart', 'fertileEnd',
  'confidence', 'regularity', 'isHighlyIrregular', 'contraception', 'contraceptionActive',
  'predictionsSuspended', 'possiblePregnancy', 'unusuallyLongCycle',
];

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const SITUATIONS = ['none', 'none', 'none', 'pill', 'pillStopped', 'injectableOnTime', 'injectableLate', 'larc', 'copperIud',
  'pregnant', 'postpartum', 'postpartumBf', 'loss'];
const FLOWS = ['light', 'medium', 'heavy'];

function makePatient(seed) {
  const r = rng(seed), pick = xs => xs[Math.floor(r() * xs.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const mean = pick([20, 24, 28, 28, 30, 35, 42]), spread = pick([0, 1, 3, 8, 15]);
  const nCycles = int(1, 10), periodLen = int(2, 9), logBbt = r() < 0.4, spotting = r() < 0.3;
  const situation = pick(SITUATIONS);
  const days = {};
  let start = E.addISO(TODAY, -int(0, 40));
  const starts = [start];
  for (let i = 0; i < nCycles; i++) { start = E.addISO(start, -Math.max(12, mean + int(-spread, spread))); starts.unshift(start); }
  for (let c = 0; c < starts.length; c++) {
    const s = starts[c], next = starts[c + 1] || TODAY, len = E.diff(s, next) || 28;
    for (let i = 0; i < periodLen; i++) { const d = E.addISO(s, i); if (d <= TODAY) days[d] = { flow: i === 0 ? 'medium' : pick(FLOWS) }; }
    if (logBbt) {
      const ov = Math.max(periodLen + 1, len - 14 + int(-2, 2)), shift = r() < 0.75;
      for (let i = 0; i < len; i++) { const d = E.addISO(s, i); if (d > TODAY) break;
        days[d] = { ...days[d], bbt: +(36.3 + (shift && i > ov ? 0.35 : 0) + (r() - 0.5) * 0.12).toFixed(2) }; }
    }
    if (spotting && len > periodLen + 6) { const d = E.addISO(s, int(periodLen + 2, len - 3)); if (d <= TODAY) days[d] = { ...days[d], flow: 'spotting' }; }
  }
  const input = { trackingGoal: pick(['track', 'track', 'conceive', 'prevent']), postpartum: null, pregnantSince: null,
    contraceptionState: null, pregnancyHistory: [] };
  if (situation === 'pill') input.contraceptionState = { method: 'shortActing', since: starts[0] };
  if (situation === 'pillStopped') input.contraceptionState = { method: 'shortActing', since: '2022-01-01', stoppedAt: starts[Math.floor(starts.length / 2)] };
  if (situation === 'injectableOnTime') input.contraceptionState = { method: 'injectable', since: E.addISO(TODAY, -int(5, 80)) };
  if (situation === 'injectableLate') input.contraceptionState = { method: 'injectable', since: E.addISO(TODAY, -int(100, 160)) };
  if (situation === 'larc') input.contraceptionState = { method: 'larc', since: starts[0] };
  if (situation === 'copperIud') input.contraceptionState = { method: 'copperIud', since: starts[0] };
  const clearFlow = (from, to) => { for (const d of Object.keys(days)) if (d >= from && d <= to && days[d].flow) { const { flow: _flow, ...rest } = days[d]; if (Object.keys(rest).length) days[d] = rest; else delete days[d]; } };
  if (situation === 'pregnant') { input.pregnantSince = E.addISO(TODAY, -int(14, 70)); clearFlow(input.pregnantSince, TODAY); }
  if (situation.startsWith('postpartum')) {
    input.postpartum = { since: E.addISO(TODAY, -int(10, 120)), breastfeeding: situation === 'postpartumBf', history: [] };
    clearFlow(E.addISO(input.postpartum.since, -270), E.addISO(input.postpartum.since, -1));
  }
  if (situation === 'loss') {
    const s = E.addISO(TODAY, -int(60, 120)), end = E.addISO(s, int(30, 50));
    input.pregnancyHistory = [{ since: s, endedOn: end }]; clearFlow(s, E.addISO(end, -6));
  }
  return { seed, situation, days, input };
}

// A field JS leaves UNDEFINED (e.g. the no-data stub has no `confidence`) is omitted, and the native
// comparers skip it: a typed port must hold some default there, and that default is not a claim.
const pickFields = a => Object.fromEntries(COMPARED_FIELDS.filter(k => a[k] !== undefined).map(k => [k, a[k]]));

export function buildGolden() {
  const prev = E._getRawToday();
  E.setToday(TODAY);
  try {
    const cases = [];
    for (let seed = 1; seed <= N; seed++) {
      const p = makePatient(seed);
      const c = p.input.contraceptionState ? { ...p.input.contraceptionState, history: [] } : null;
      const a = E.analyze(p.days, p.input.trackingGoal, null, false, p.input.postpartum, p.input.pregnantSince, c, {}, null, p.input.pregnancyHistory);
      cases.push({ seed, situation: p.situation, days: p.days, input: { ...p.input, contraceptionState: c }, expected: pickFields(a) });
    }
    // 2026-11-29: a method started and stopped on the same day (a mis-tap) must be ignored, so the
    // ports drop the same cycles JS does. Appended after the random cases so those stay byte-identical.
    for (let seed = N + 1; seed <= N + UNUSED_EPISODE_CASES; seed++) {
      const p = makePatient(seed);
      const flowDays = Object.keys(p.days).filter(d => p.days[d].flow && p.days[d].flow !== 'spotting').sort();
      const periodStarts = flowDays.filter(d => !p.days[E.addISO(d, -1)]?.flow);
      if (periodStarts.length < 2) continue;
      const on = periodStarts[Math.floor(periodStarts.length / 2)];
      const c = { method: 'injectable', since: on, stoppedAt: on, history: [] };
      const input = { ...p.input, postpartum: null, pregnantSince: null, pregnancyHistory: [], contraceptionState: c };
      const a = E.analyze(p.days, input.trackingGoal, null, false, null, null, c, {}, null, []);
      cases.push({ seed, situation: 'injectableUnused', days: p.days, input, expected: pickFields(a) });
    }
    // The same rule for an episode in HISTORY, beside a real one, so a port that filters nothing and a
    // port that filters everything both fail. Needs the harnesses to pass `history` through.
    for (let seed = N + UNUSED_EPISODE_CASES + 1; seed <= N + 2 * UNUSED_EPISODE_CASES; seed++) {
      const p = makePatient(seed);
      const flowDays = Object.keys(p.days).filter(d => p.days[d].flow && p.days[d].flow !== 'spotting').sort();
      const periodStarts = flowDays.filter(d => !p.days[E.addISO(d, -1)]?.flow);
      if (periodStarts.length < 4) continue;
      const unusedOn = periodStarts[Math.floor(periodStarts.length / 2)];
      const realStop = periodStarts[1];
      const c = { method: null, since: null, stoppedAt: null, history: [
        { method: 'shortActing', since: E.addISO(realStop, -200), stoppedAt: realStop },
        { method: 'injectable', since: unusedOn, stoppedAt: unusedOn },
      ] };
      const input = { ...p.input, postpartum: null, pregnantSince: null, pregnancyHistory: [], contraceptionState: c };
      const a = E.analyze(p.days, input.trackingGoal, null, false, null, null, c, {}, null, []);
      cases.push({ seed, situation: 'historyUnused', days: p.days, input, expected: pickFields(a) });
    }
    // 2026-12-05: a logged sign (first non-dry mucus / positive LH) may only move the fertile START
    // earlier than the calendar rule. Regular 28-day history, today = cycle day 14; the sign is late
    // (day 13, after dry days) or early (day 7), in track and prevent. The harnesses pass lh + mucus.
    let signSeed = N + 2 * UNUSED_EPISODE_CASES + 1;
    for (const goal of ['track', 'prevent']) {
      for (const sign of ['lateMucus', 'lateLh', 'earlyMucus']) {
        const last = E.addISO(TODAY, -13), days = {};
        for (let c = 0; c < 5; c++) { const s = E.addISO(last, -28 * c); for (let i = 0; i < 5; i++) days[E.addISO(s, i)] = { flow: 'medium' }; }
        const cd = n => E.addISO(last, n - 1);
        if (sign === 'lateMucus') { for (let n = 6; n <= 12; n++) days[cd(n)] = { mucus: 'dry' }; days[cd(13)] = { mucus: 'sticky' }; }
        if (sign === 'lateLh') days[cd(13)] = { lh: 'positive' };
        if (sign === 'earlyMucus') days[cd(7)] = { mucus: 'sticky' };
        const input = { trackingGoal: goal, postpartum: null, pregnantSince: null, contraceptionState: null, pregnancyHistory: [] };
        const a = E.analyze(days, goal, null, false, null, null, null, {}, null, []);
        cases.push({ seed: signSeed++, situation: `fertileStart.${sign}`, days, input, expected: pickFields(a) });
      }
    }
    return JSON.stringify({ today: TODAY, fields: COMPARED_FIELDS, cases }) + '\n';
  } finally {
    E.setToday(prev);
  }
}

export const GOLDEN_PATH = OUT;

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(new URL('.', OUT), { recursive: true });
  writeFileSync(OUT, buildGolden());
  console.log(`wrote ${N} cases to ${OUT.pathname}`);
}
