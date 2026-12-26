// Golden vectors for a bleed after a year or more without one (2026-12-22):
//   node scripts/native-parity-longgap-golden.mjs
// writes test/fixtures/native-parity/longgap-golden.json: hand-built patients, each with engine.js
// `bleedAfterLongGap`, what forecast.js / cycleHeadline.js hold back because of it, and the card feed.js shows.
// Targeted rather than drawn from the rich cohort, which has no year-long gap at all.
// Replayed by LongGapGoldenTest.kt and LongGapGoldenTests.swift.
import { writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import * as E from '../src/engine.js';
import { calendarFertileWindow, claimablePhase, forecastWindows, periodDateApplies, pmsClaimApplies } from '../src/forecast.js';
import { nextPeriodHeadline } from '../src/cycleHeadline.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const LONGGAP_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/longgap-golden.json`;

const LAST_BLEED = '2025-01-10';
const PERIOD_DAYS = 4;

function addBleed(days, start, length = PERIOD_DAYS) {
  for (let i = 0; i < length; i++) days[E.addISO(start, i)] = { flow: 'light' };
}

/** Four regular periods, the last ending on LAST_BLEED; a log every `logEvery` days; a bleed `gap` days later. */
function history({ gap = 365, logEvery = 14, bleedLength = PERIOD_DAYS, secondBleedAfter = null } = {}) {
  const days = {};
  for (const back of [84, 56, 28, 0]) addBleed(days, E.addISO(LAST_BLEED, -back - PERIOD_DAYS + 1));
  const bleedStart = E.addISO(LAST_BLEED, gap);
  if (logEvery) for (let d = E.addISO(LAST_BLEED, logEvery); d < bleedStart; d = E.addISO(d, logEvery)) days[d] = { energy: 3 };
  addBleed(days, bleedStart, bleedLength);
  if (secondBleedAfter) addBleed(days, E.addISO(bleedStart, secondBleedAfter));
  return { days, bleedStart };
}

const method = (id, since, stoppedAt = null) => ({ contraceptionState: { method: id, since, stoppedAt, history: [] } });
const pastMethod = (id, since, stoppedAt) => ({ contraceptionState: { method: null, since: null, stoppedAt: null, history: [{ method: id, since, stoppedAt }] } });
const PATIENTS = [
  { name: 'exactly a year, logged throughout' },
  { name: 'one day short of a year', build: { gap: 364 } },
  { name: '575 days, perimenopause on', build: { gap: 575 }, input: { perimenopauseFlag: true } },
  { name: 'one light day', build: { bleedLength: 1 } },
  { name: 'avoiding a pregnancy, day 11', input: { trackingGoal: 'prevent' }, dayAfter: 10 },
  { name: 'teenager', input: { cycleStage: 'new', menarcheApprox: '2024-06' } },
  { name: 'stopped logging', build: { logEvery: 0 } },
  { name: 'stopped logging, conceive, day 11', build: { logEvery: 0 }, input: { trackingGoal: 'conceive' }, dayAfter: 10 },
  { name: 'day 90', dayAfter: 90 },
  { name: 'day 91', dayAfter: 91 },
  { name: 'a second bleed four weeks later', build: { secondBleedAfter: 28 }, dayAfter: 30 },
  { name: 'pregnant now', input: { pregnantSince: '2025-11-01' } },
  { name: 'after birth', input: { postpartum: { since: '2025-10-01', breastfeeding: false, history: [] } } },
  { name: 'breastfeeding for a year', input: { postpartum: { since: '2024-12-20', breastfeeding: true, history: [] } } },
  { name: 'last bleed was after a birth', input: { postpartum: { since: null, breastfeeding: false, history: [{ since: '2024-12-01' }] } } },
  { name: 'a pregnancy ended inside the gap', input: { pregnancyHistory: [{ since: '2025-02-01', endedOn: '2025-04-01' }] } },
  { name: 'pill in use', input: method('shortActing', '2025-12-01') },
  { name: 'hormonal IUD stopped inside the gap', input: method('larc', '2024-06-01', '2025-08-01') },
  { name: 'injection, a past episode', input: pastMethod('injectable', '2024-06-01', '2025-08-01') },
  { name: 'pill stopped before the gap', input: method('shortActing', '2023-01-01', '2024-06-01') },
  { name: 'copper IUD', input: method('copperIud', '2024-06-01') },
];

async function loadFeed() {
  const out = await esbuild.build({
    stdin: { contents: `import { generateAlertItems } from './src/feed.js'; globalThis.__longGapFeed = generateAlertItems;`, resolveDir: ROOT, loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__longGapFeed;
}

export async function buildLongGapGolden() {
  const generateAlertItems = await loadFeed();
  const prev = E._getRawToday();
  try {
    const cases = PATIENTS.map(({ name, build, input = {}, dayAfter = 1 }) => {
      const { days: raw, bleedStart } = history(build);
      const days = E.sanitizeDays(raw);
      const today = E.addISO(bleedStart, dayAfter);
      E.setToday(today);
      const a = E.analyze(days, input.trackingGoal ?? 'track', input.cycleStage ?? null, input.perimenopauseFlag ?? false,
        input.postpartum ?? null, input.pregnantSince ?? null, input.contraceptionState ?? null, null,
        input.menarcheApprox ?? null, input.pregnancyHistory ?? null);
      const windows = forecastWindows(a);
      const cards = generateAlertItems(a, days, today, false);
      const card = cards.find(c => c.id === 'bleedAfterLongGap');
      return {
        name, today, days, input,
        note: a.bleedAfterLongGap,
        periodDateApplies: periodDateApplies(a),
        claimablePhase: claimablePhase(a),
        pmsClaimApplies: pmsClaimApplies(a),
        headline: nextPeriodHeadline(a, today).label,
        predictedPeriodDays: windows.predictedPeriod.size,
        pmsDays: windows.pms.size,
        fertileDays: windows.fertile.size,
        hasFertileWindow: calendarFertileWindow(a) != null,
        card: card ? { tone: card.tone, title: card.title, text: card.text } : null,
        predictedDateCard: cards.some(c => c.id === 'predictionPending'),
      };
    });
    return JSON.stringify({ generatedBy: 'scripts/native-parity-longgap-golden.mjs', cases }, null, 1) + '\n';
  } finally {
    E.setToday(prev);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(LONGGAP_GOLDEN_PATH, await buildLongGapGolden());
  console.log(`wrote ${LONGGAP_GOLDEN_PATH}`);
}
