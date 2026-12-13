// Golden vectors for the Calendar mascot's rules (src/narengi.js), for the native ports.
//   node scripts/native-parity-narengi-golden.mjs
// writes test/fixtures/native-parity/narengi-golden.json: which state she is in for a day she logged
// (every hard-day trigger, period vs spotting, first day, bright, the welcome-back gap and its lookback
// bound, every hour), which variant and look a date picks with and without decoy, the occasion look,
// every tap step of every look a day can open on, and the log reaction. Every input is written into
// each case, so the native suites rebuild nothing from a seed rule. Android: NarengiGoldenTest.kt.
// The drawings and the look tables are generated separately (scripts/native-narengi.mjs).
import { readFileSync, writeFileSync } from 'node:fs';
import * as N from '../src/narengi.js';
import { DAILY_LOOKS, OCCASIONS } from '../src/character/looks.js';
import { addISO } from '../src/date-core.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const NARENGI_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/narengi-golden.json`;

const TODAY = '2026-11-23';
const DAY_HOURS = [6, 10, 11, 14, 17, 18, 21];

// One logged-day entry per thing that does (or deliberately does not) make a day hard or bright.
const ENTRIES = {
  empty: {},
  periodMedium: { flow: 'medium' },
  periodLight: { flow: 'light' },
  periodHeavy: { flow: 'heavy' },
  spotting: { flow: 'spotting' },
  spottingCramps: { flow: 'spotting', symptoms: ['cramps'] },
  painSeverity1: { pain: { severity: 1 } },
  painLocationOnly: { pain: { location: 'pelvic' } },
  energy1: { energy: 1 },
  energy2: { energy: 2 },
  energy3: { energy: 3 },
  energy4: { energy: 4 },
  energy5: { energy: 5 },
  energy5Cramps: { energy: 5, symptoms: ['cramps'] },
  illness: { disturbances: ['illness'] },
  poorSleep: { disturbances: ['poor_sleep'] },
  stress: { disturbances: ['stress'] },
  travel: { disturbances: ['travel'] },
  acne: { symptoms: ['acne'] },
  craving: { symptoms: ['food_craving'] },
  ppCramps: { postSymptoms: ['pp_cramps'] },
  ppMood: { postSymptoms: ['pp_mood'] },
  pmsIrritability: { pmsSymptoms: ['irritability'] },
  levelOnlyHeadache: { sympLevels: { headache: 1 } },
  levelOnlyAcne: { sympLevels: { acne: 3 } },
  mucusOnly: { mucus: 'creamy' },
  bbtOnly: { bbt: 36.5 },
};
const COMFORT_SYMPTOMS = ['cramps', 'headache', 'backache', 'fatigue', 'nausea', 'stomach', 'pelvic_heavy', 'digestive',
  'bloating', 'breast_tender', 'dizziness', 'brainfog', 'leg_weakness', 'ovulation_pain', 'hot_flash', 'dyschezia', 'dysuria',
  'dyspareunia', 'insomnia', 'anxiety', 'depression', 'irritability', 'mood_swings'];
for (const id of COMFORT_SYMPTOMS) ENTRIES[`symptom_${id}`] = { symptoms: [id] };

/** A history: today's entry plus earlier logged days (offsets back from today). */
const history = (entry, earlier = []) => {
  const days = Object.fromEntries(earlier.map(back => [addISO(TODAY, -back), { flow: 'medium' }]));
  if (entry) days[TODAY] = entry;
  return days;
};

function stateCases() {
  const cases = [];
  const add = (name, days, today, hour) => cases.push({ name, today, hour, days, state: N.narengiState({ days, today, hour }) });
  for (let hour = 0; hour < 24; hour++) add(`empty@${hour}`, {}, TODAY, hour);
  for (const [k, entry] of Object.entries(ENTRIES)) {
    add(`${k}/first@14`, history(entry), TODAY, 14);
    add(`${k}/returning@14`, history(entry, [1, 2]), TODAY, 14);
    add(`${k}/night@23`, history(entry, [1]), TODAY, 23);
  }
  for (const gap of [1, 3, 4, 5, 30, 399, 400, 401]) {
    for (const hour of DAY_HOURS) add(`gap${gap}@${hour}`, history(null, [gap]), TODAY, hour);
    add(`gap${gap}+logged@14`, history({ energy: 3 }, [gap]), TODAY, 14);
  }
  // A later day logged (after today) is not "before today": it never counts as a past log.
  add('futureOnly@14', { [addISO(TODAY, 2)]: { flow: 'medium' } }, TODAY, 14);
  add('futureOnly+logged@14', { [addISO(TODAY, 2)]: { flow: 'medium' }, [TODAY]: { energy: 3 } }, TODAY, 14);
  return cases;
}

const DATES = Array.from({ length: 40 }, (_, k) => addISO('2026-01-01', k * 9 + (k % 4)));

function variantCases() {
  const cases = [];
  for (const state of N.NARENGI_STATES) {
    for (const dateIso of DATES) {
      for (const decoy of [false, true]) {
        const variant = N.narengiVariant({ state, dateIso, decoy });
        cases.push({ state, dateIso, decoy, variant, look: N.narengiLook({ state, variant }) });
      }
    }
  }
  return cases;
}

// Every Yalda in the range of the app's users, the days around it, and some ordinary days.
const OCCASION_DATES = ['2025-12-20', '2025-12-21', '2025-12-22', '2026-12-20', '2026-12-21', '2026-12-22',
  '2027-12-21', '2027-12-22', '2028-12-20', '2028-12-21', '2029-12-21', '2030-12-21', '2026-03-21', '2026-11-23'];

function occasionCases() {
  return OCCASION_DATES.flatMap(dateIso => N.NARENGI_STATES.map(state => ({
    dateIso, state, occasion: N.narengiOccasion(dateIso), look: N.narengiOccasionLook({ state, dateIso }),
  })));
}

function tapCases() {
  const cases = [];
  const occasionLooks = Object.values(OCCASIONS).flatMap(o => [o.day, o.evening]);
  for (const state of N.NARENGI_STATES) {
    const looks = [...new Set([...DAILY_LOOKS[state], ...occasionLooks])];
    for (const look of looks) {
      for (let tapInRun = 1; tapInRun <= 5; tapInRun++) {
        cases.push({ state, look, tapInRun, step: N.narengiTapStep({ state, look, tapInRun }) });
      }
    }
  }
  return cases;
}

function reactionCases() {
  return N.NARENGI_STATES.flatMap(state => [[false, false], [false, true], [true, true], [true, false]]
    .map(([wasLogged, isLogged]) => ({ state, wasLogged, isLogged, reaction: N.logReaction({ wasLogged, isLogged, state }) })));
}

export function buildNarengiGolden() {
  const golden = {
    note: 'GENERATED by scripts/native-parity-narengi-golden.mjs from src/narengi.js — do not edit.',
    states: stateCases(), variants: variantCases(), occasions: occasionCases(), taps: tapCases(), reactions: reactionCases(),
  };
  return JSON.stringify(golden, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = buildNarengiGolden();
  let old = '';
  try { old = readFileSync(NARENGI_GOLDEN_PATH, 'utf8'); } catch { /* first run */ }
  writeFileSync(NARENGI_GOLDEN_PATH, text);
  console.log(old === text ? 'narengi-golden.json unchanged' : 'wrote narengi-golden.json');
}
