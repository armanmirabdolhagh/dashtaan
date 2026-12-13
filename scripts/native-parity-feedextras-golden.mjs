// Golden vectors for the notification centre's two "extra" cards, written by the PWA's own code.
//   node scripts/native-parity-feedextras-golden.mjs
// writes test/fixtures/native-parity/feedextras-golden.json:
//   proposals — profileControls.js profileProposals (the «پروفایل من» drift proposals) for every
//               rich-golden patient under several profiles, and for a grid of engine signals at the
//               305-day / 365-day / 2-cycle boundaries the patients never reach;
//   breast    — feed.js breastCheckFeedItem for every rich patient, reminder on/off, adolescent,
//               decoy, with the schedule breastCheck.js computes from her bleeding.
// App.jsx puts both between generateAlertItems' alerts and the daily feed (notifItemsForToday's
// extraItems). Every input is written into each case, so the native suites rebuild nothing from a
// seed rule.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';

process.env.TZ = 'UTC';
const ROOT = new URL('..', import.meta.url).pathname;
export const FEEDEXTRAS_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/feedextras-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

async function loadPwa() {
  const entry = `
    import * as E from './src/engine.js';
    import { breastCheckFeedItem } from './src/feed.js';
    import { profileProposals } from './src/profileControls.js';
    import { breastCheckSchedule } from './src/breastCheck/breastCheck.js';
    import { setLocale } from './src/format.js';
    globalThis.__extras = { E, breastCheckFeedItem, profileProposals, breastCheckSchedule, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.png': 'empty', '.webp': 'empty', '.svg': 'empty', '.mp3': 'empty', '.webm': 'empty' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__extras;
}

const card = it => it && { id: it.id, tone: it.tone, icon: it.icon, title: it.title, text: it.text, action: it.action, actionLabel: it.actionLabel };

/** Profiles the drift rules branch on; null is "predates the profile object". */
function profiles(today, addISO) {
  return [
    null,
    { lifeStage: 'reproductive', intents: [] },
    { lifeStage: 'reproductive', intents: ['undecided'] },
    { lifeStage: 'reproductive', intents: ['undecided', 'symptoms'] },
    { lifeStage: 'reproductive', intents: ['symptoms'] },
    { lifeStage: 'reproductive', intents: ['patterns'] },
    { lifeStage: 'pregnant', intents: [] },
    { lifeStage: 'postpartum', intents: ['undecided'] },
    { lifeStage: 'undisclosed', intents: [] },                                   // = DECOY_PROFILE
    { lifeStage: 'reproductive', intents: ['undecided'], lastReviewedAt: addISO(today, -29) },
    { lifeStage: 'reproductive', intents: ['undecided'], lastReviewedAt: addISO(today, -30) },
    { lifeStage: '', intents: ['undecided'] },
    // «بلوغ» (2026-11-30): anchored on the month of first period, else the later of completedAt /
    // lastReviewedAt; each pair sits either side of MENARCHE_REVIEW_DAYS (1095).
    { lifeStage: 'menarche', intents: [], menarcheApprox: addISO(today, -1130).slice(0, 7) },
    { lifeStage: 'menarche', intents: [], menarcheApprox: addISO(today, -700).slice(0, 7) },
    { lifeStage: 'menarche', intents: [], completedAt: addISO(today, -1096), lastReviewedAt: addISO(today, -1096) },
    { lifeStage: 'menarche', intents: [], completedAt: addISO(today, -1095), lastReviewedAt: addISO(today, -1095) },
    { lifeStage: 'menarche', intents: [], completedAt: addISO(today, -2000), lastReviewedAt: addISO(today, -400) },
    { lifeStage: 'reproductive', intents: [], menarcheApprox: addISO(today, -4000).slice(0, 7) },
  ];
}

export async function buildFeedExtrasGolden() {
  const { E, breastCheckFeedItem, profileProposals, breastCheckSchedule, setLocale } = await loadPwa();
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const P = profiles(today, E.addISO);

  const patients = [];
  const breast = [];
  rich.cases.forEach((c, n) => {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    // Three profiles per patient, rotating so every profile meets every kind of patient over the set.
    for (let k = 0; k < 3; k++) {
      const profile = P[(n * 3 + k) % P.length];
      patients.push({ seed: c.seed, profile, cards: profileProposals(profile, a, today, E.diff).map(card) });
    }
    const since = c.seed % 3 === 0 ? E.addISO(today, -((c.seed * 7) % 90)) : null;
    const schedule = breastCheckSchedule({ bleedEpisodes: a.bleedEpisodes, predictionsSuspended: a.predictionsSuspended, checks: [], since, today });
    for (const [enabled, isDecoy] of [[true, false], [false, false], [true, true]]) {
      breast.push({ seed: c.seed, since, enabled, isDecoy, adolescent: !!a.developmentallyNormal, state: schedule.state, mode: schedule.mode,
        card: card(breastCheckFeedItem(schedule, { enabled, adolescent: !!a.developmentallyNormal, isDecoy })) });
    }
  });

  // The thresholds, which no patient sits on: pregnantSince/postpartumSince N days back, priorCycles,
  // and which symptom-pattern verdicts the engine returned.
  const signals = [];
  const patterns = { none: [], premenstrual: [{ id: 'cramp', pattern: 'premenstrual' }], recurring: [{ id: 'cramp', pattern: 'recurring' }] };
  for (const profile of P) {
    for (const back of [null, 305, 306, 365, 366]) {
      for (const priorCycles of [1, 2]) {
        for (const pat of Object.keys(patterns)) {
          const a = {
            pregnantSince: back == null ? null : E.addISO(today, -back),
            postpartumSince: back == null ? null : E.addISO(today, -back),
            priorCycles, symptomPatterns: patterns[pat],
          };
          signals.push({ profile, a, cards: profileProposals(profile, a, today, E.diff).map(card) });
        }
      }
    }
  }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-feedextras-golden.mjs', today, locale: 'fa', patients, signals, breast }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(FEEDEXTRAS_GOLDEN_PATH, await buildFeedExtrasGolden());
  console.log(`wrote ${FEEDEXTRAS_GOLDEN_PATH}`);
}
