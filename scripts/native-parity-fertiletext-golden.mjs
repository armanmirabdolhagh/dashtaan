// Golden vectors for the fertile card's text and the "fertile window started" push body (2026-12-05):
//   node scripts/native-parity-fertiletext-golden.mjs
// writes test/fixtures/native-parity/fertiletext-golden.json: hand-built patients, each with the key
// forecast.js `fertileAlertTextKey` picks for her today (the usual text, the bleeding-day text, the irregular
// calendar-only text, or its keep-logging form). Targeted rather than drawn from the rich cohort because no
// seeded patient reaches every branch: the feed and push goldens check the wiring, this checks the choice.
// Each case also carries `card`: forecast.js `phaseCardKey`, the card under the calendar that day (2026-12-24).
// Replayed by FertileTextGoldenTest.kt and FertileTextGoldenTests.swift.
import { writeFileSync } from 'node:fs';
import * as E from '../src/engine.js';
import { fertileAlertTextKey, phaseCardKey } from '../src/forecast.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const FERTILETEXT_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/fertiletext-golden.json`;

const CUR = '2026-08-30';
const IRREGULAR = [26, 34, 29, 24, 36, 31];
const REGULAR = [28, 28, 29, 28, 27, 28];
const SHORT_IRREGULAR = [18, 26, 20, 30, 19, 27];

/** Periods of four medium days, the last starting on CUR, the gaps between starts given by `ints`. */
function fromIntervals(ints, extra = {}) {
  const days = {}; const starts = [CUR]; let s = CUR;
  for (let k = ints.length - 1; k >= 0; k--) { s = E.addISO(s, -ints[k]); starts.unshift(s); }
  for (const st of starts) for (let i = 0; i < 4; i++) days[E.addISO(st, i)] = { flow: 'medium' };
  for (const [iso, v] of Object.entries(extra)) days[iso] = { ...(days[iso] || {}), ...v };
  return days;
}
const bbt = (from, n, temp = 36.4) => Object.fromEntries(Array.from({ length: n }, (_, i) => [E.addISO(CUR, from + i), { bbt: temp }]));

const PATIENTS = [
  { name: 'irregular, prevent, nothing logged', ints: IRREGULAR, goal: 'prevent', cycleDays: [5, 10] },
  { name: 'irregular, prevent, temperature logged', ints: IRREGULAR, goal: 'prevent', extra: bbt(4, 5), cycleDays: [5, 10] },
  { name: 'irregular, prevent, mucus logged', ints: IRREGULAR, goal: 'prevent', extra: { [E.addISO(CUR, 7)]: { mucus: 'eggwhite' } }, cycleDays: [9] },
  { name: 'irregular, track', ints: IRREGULAR, goal: 'track', cycleDays: [12] },
  { name: 'regular, prevent', ints: REGULAR, goal: 'prevent', cycleDays: [9] },
  { name: 'regular, track', ints: REGULAR, goal: 'track', cycleDays: [2, 6, 13, 26] },
  { name: 'regular, track, temperatures confirm ovulation', ints: REGULAR, goal: 'track', extra: { ...bbt(4, 10), ...bbt(14, 8, 36.8) }, cycleDays: [13, 20, 26] },
  { name: 'first years of periods, track', ints: REGULAR, goal: 'track', input: { cycleStage: 'new' }, cycleDays: [13] },
  { name: 'first years of periods, prevent', ints: REGULAR, goal: 'prevent', input: { cycleStage: 'new' }, cycleDays: [13] },
  { name: 'pill, track', ints: REGULAR, goal: 'track', input: { contraceptionState: { method: 'shortActing', since: '2026-01-01' } }, cycleDays: [13] },
  { name: 'short irregular, prevent', ints: SHORT_IRREGULAR, goal: 'prevent', cycleDays: [1, 6] },
  { name: 'short irregular, prevent, temperature logged', ints: SHORT_IRREGULAR, goal: 'prevent', extra: bbt(0, 3), cycleDays: [1, 6] },
];

export async function buildFertileTextGolden() {
  const prev = E._getRawToday();
  const cases = [];
  try {
    for (const p of PATIENTS) {
      const allDays = E.sanitizeDays(fromIntervals(p.ints, p.extra));
      const input = { trackingGoal: p.goal, ...p.input };
      for (const cd of p.cycleDays) {
        const today = E.addISO(CUR, cd - 1);
        E.setToday(today);
        // Nothing logged after the day asked about.
        const days = Object.fromEntries(Object.entries(allDays).filter(([iso]) => iso <= today));
        const a = E.analyze(days, p.goal, input.cycleStage ?? null, false, null, null, input.contraceptionState ?? null);
        cases.push({ name: `${p.name}, cycle day ${cd}`, today, days, input, key: fertileAlertTextKey(a, today), card: phaseCardKey(a, today) });
      }
    }
  } finally {
    E.setToday(prev);
  }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-fertiletext-golden.mjs', cases }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(FERTILETEXT_GOLDEN_PATH, await buildFertileTextGolden());
  console.log(`wrote ${FERTILETEXT_GOLDEN_PATH}`);
}
