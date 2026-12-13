// Golden vectors for the native breast self-check page, written by the PWA's own breastCheck.js.
//   node scripts/native-parity-breastcheck-golden.mjs
// writes test/fixtures/native-parity/breastcheck-golden.json. For every rich-golden patient it runs
// analyze(), gives her a deterministic check history and reminder anchor, and records what the page
// shows: breastCheckSchedule() (mode, state, dates), the status card's words (statusCopy, Persian,
// Jalali), and whether the reminder switch is offered and the adolescent framing applies. Every input
// is written into each case, so the native suites rebuild nothing from a seed rule. The schedule is
// what decides when she is told to check; the status copy is clinical copy under review.
import { readFileSync, writeFileSync } from 'node:fs';
import * as E from '../src/engine.js';
import { setLocale } from '../src/format.js';
import { breastCheckSchedule, breastCheckReminderOffered, breastCheckAdolescent, sanitizeBreastChecks } from '../src/breastCheck/breastCheck.js';
import { statusCopy } from '../src/breastCheck/statusCopy.js';
import { profileFor } from './native-parity-insights-golden.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
export const BREASTCHECK_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/breastcheck-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

/** 0–3 past checks, some 'changed', spread over the last ~70 days; a same-day pair for some seeds. */
function checksFor(seed, today) {
  const out = [];
  for (let k = 0; k < seed % 4; k++) {
    const changed = (seed + k) % 3 === 0;
    out.push({ id: `b${seed}-${k}`, date: E.addISO(today, -((seed * 11 + k * 23) % 70)), result: changed ? 'changed' : 'usual',
      signs: changed ? ['lump'] : [], side: changed ? 'left' : null, note: '', followedUp: false, createdAt: k });
  }
  return sanitizeBreastChecks(out);
}

export function buildBreastCheckGolden() {
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const cases = rich.cases.map(c => {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    const checks = checksFor(c.seed, today);
    const since = c.seed % 3 === 0 ? E.addISO(today, -((c.seed * 7) % 90)) : null;
    const schedule = breastCheckSchedule({ bleedEpisodes: a.bleedEpisodes, predictionsSuspended: a.predictionsSuspended, checks, since, today });
    const profile = profileFor(c, today, E.addISO);
    return {
      seed: c.seed, checks, since, profile,
      schedule, status: statusCopy(schedule, 'jalali'),
      reminderOffered: breastCheckReminderOffered(profile, a), adolescent: breastCheckAdolescent(profile, a),
    };
  });
  // No period to anchor on (or predictions suspended): the monthly rhythm and the 'anytime' state,
  // which the patients above barely reach. No analyze() here: these are the schedule's own inputs.
  const monthly = [];
  for (let k = 0; k < 16; k++) {
    const checks = k % 2 ? [{ id: `m${k}`, date: E.addISO(today, -((k * 9) % 45)), result: 'usual', createdAt: 0 }] : [];
    const since = k % 4 < 2 ? null : E.addISO(today, -((k * 13) % 60));
    const predictionsSuspended = k % 8 >= 6;
    const schedule = breastCheckSchedule({ bleedEpisodes: [], predictionsSuspended, checks: sanitizeBreastChecks(checks), since, today });
    monthly.push({ seed: `monthly-${k}`, checks: sanitizeBreastChecks(checks), since, predictionsSuspended, schedule, status: statusCopy(schedule, 'jalali') });
  }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-breastcheck-golden.mjs', today, locale: 'fa', cases, monthly }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(BREASTCHECK_GOLDEN_PATH, buildBreastCheckGolden());
  console.log(`wrote ${BREASTCHECK_GOLDEN_PATH}`);
}
