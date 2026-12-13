// Golden vectors for the native «پیشنهادهای امروز» card, written by the PWA's own digital-twin.js.
//   node scripts/native-parity-habits-golden.mjs
// writes test/fixtures/native-parity/habits-golden.json. For every rich-golden patient it runs
// analyze(), gives her a deterministic twin state (priorities, a completion history with hours, rest
// mode, the advanced pool) and records getTodayActions() at a morning and an evening hour: the ids
// DailyHabit.jsx shows, in order. Every input is written into each case, so the native suites
// rebuild nothing from a seed rule. The selection is what the card offers her and what it learns from.
import { readFileSync, writeFileSync } from 'node:fs';
import * as E from '../src/engine.js';
import { getTodayActions } from '../src/digital-twin.js';
import { sanitizeTwinState } from '../src/twin-storage.js';
import { ACTION_CATALOG } from '../src/daily-actions.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const HABITS_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/habits-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;
const CATEGORIES = ['movement', 'nutrition', 'sleep', 'stress', 'hydration', 'cycle'];
const HOURS = [8, 21];

/** A deterministic twin state: up to two priorities, 0–9 days of history, sometimes rest mode. */
function twinFor(seed, today) {
  const priorities = {};
  if (seed % 3 !== 0) priorities[CATEGORIES[seed % CATEGORIES.length]] = 1 + (seed % 3);
  if (seed % 5 === 1) priorities[CATEGORIES[(seed + 2) % CATEGORIES.length]] = 2;
  const actionHistory = [];
  for (let d = 9; d >= 1; d--) {
    if ((seed + d) % 4 === 0) continue;
    const actions = [0, 1, 2].map(k => {
      const id = ACTION_CATALOG[(seed * 7 + d * 3 + k * 11) % ACTION_CATALOG.length].id;
      const completed = (seed + d + k) % 3 !== 0;
      return completed ? { id, completed, hour: (seed + d * 5 + k) % 24 } : { id, completed };
    });
    actionHistory.push({ date: E.addISO(today, -d), actions });
  }
  return { priorities, actionHistory, graceModeActive: seed % 5 === 0, advancedPoolEnabled: seed % 4 === 0 };
}

export function buildHabitsGolden() {
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  const cases = rich.cases.map(c => {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    // What DailyHabit.jsx hands getTodayActions: the state as getTwinState() reads it back.
    const twin = sanitizeTwinState(twinFor(c.seed, today));
    const actions = Object.fromEntries(HOURS.map(hour =>
      [hour, getTodayActions({ twinState: twin, analyzeResult: a, days: c.days, today, hour }).map(x => x.id)]));
    return { seed: c.seed, twin, actions };
  });
  return JSON.stringify({ generatedBy: 'scripts/native-parity-habits-golden.mjs', today, hours: HOURS, cases }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(HABITS_GOLDEN_PATH, buildHabitsGolden());
  console.log(`wrote ${HABITS_GOLDEN_PATH}`);
}
