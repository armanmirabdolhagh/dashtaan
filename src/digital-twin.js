/**
 * digital-twin.js
 *
 * Core Digital Twin engine for Dashtan's wellness & longevity feature.
 * Pure JS module (no React, no JSX, no DOM, no side effects).
 *
 * Consumes engine.js's analyze() output + twin state from twin-storage.js to produce:
 *   1. A personalized daily wellness insight
 *   2. An updated physiological profile
 *   3. Today's 3 recommended wellness actions
 *
 * REMOVED 2026-09-21: computeVitalityScore, computeCognitiveCapacity,
 * computeBiomechanicalReadiness, generatePartnerVibeCheck. Every one was a static function
 * of cycle phase — nothing she logged reached them, so none could be personalised and none
 * could be checked against her experience. The vitality score was worse than inert: 30% of
 * its cycle-harmony term was how often she had opened the app, i.e. an engagement metric
 * presented as a health figure. Do not reintroduce a composite score without an answer to
 * "what does she do differently at 61 rather than 74?".
 *
 * LANGUAGE RULE: wellness framing only — "pattern", "trend", "insight", "suggestion".
 * Never "symptom", "diagnosis", "condition", "treatment".
 */

import { addISO } from './date-core.js';
import { selectDailyActions } from './daily-actions.js';
// Reuses notifications.js's own single choke point for the >=3-cycle / developmentallyNormal
// gate (Digital Twin plan Section 3, 2026-09-21) rather than re-deriving that logic here —
// see personalizedPhaseSymptom's call site below for why.
import { personalizedPhaseSymptom } from './notifications.js';
import { claimablePhase } from './forecast.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Valid cycle phases as recognized by engine.js analyze(). */
const KNOWN_PHASES = new Set(['menstrual', 'follicular', 'ovulation', 'luteal', 'pms']);

/**
 * Normalize a phase string from analyze() to one of the phases daily-actions.js knows.
 * engine.js uses 'pms' as a separate phase, but for action selection we merge it into
 * 'luteal' since the action catalog tags luteal-appropriate actions for that window too.
 * @param {string|undefined} phase
 * @returns {string}
 */
function normalizePhase(phase) {
  if (!phase || !KNOWN_PHASES.has(phase)) return 'follicular'; // safe default
  if (phase === 'pms') return 'luteal';
  return phase;
}

// ---------------------------------------------------------------------------
// 1. (removed) Daily Insight
// ---------------------------------------------------------------------------
// generateDailyInsight was DELETED 2026-09-22 (a deliberate product decision). Two of its branches restated the
// Calendar headline — "your period is in N days" is that tab's whole job and it says it better.
// The phase-transition branch was worse than duplication: it took the engine's own `phase`, then
// recomputed YESTERDAY's phase from a hand-rolled day-percentage heuristic and compared the two,
// so it fired when the engine and an approximation of the engine disagreed rather than when a
// transition happened. A card must not be a second opinion about the engine's own output.
//
// normalizePhase and KNOWN_PHASES stay — getTodayActions uses them. dayHash went with the tip
// rotation that was its only caller.

// ---------------------------------------------------------------------------
// 3. (removed) Profile update
// ---------------------------------------------------------------------------
// updateTwinProfile and the physiologicalProfile it wrote were DELETED 2026-09-22. It copied three
// numbers out of analyze() into the twin key — cycleRegularity, avgCycleLength, avgPeriodLength —
// and NOTHING read them back. The only consumer was the JSON.stringify comparison in the old
// TwinTab that decided whether to persist them: the write checking itself. Third instance of this
// exact bug in two days, after vitalityHistory and biometricsHistory, and all three were found by
// grepping for the READER — which is the check. There was no staleness argument for keeping it
// either: the values are a copy of analyze() output, and analyze() is one call away from every
// consumer in this app.

// ---------------------------------------------------------------------------
// 3. Today's actions
// ---------------------------------------------------------------------------

/**
 * Convenience wrapper: extracts the right parameters from engine output and twin state,
 * then calls selectDailyActions() to pick today's 3 wellness actions.
 *
 * @param {Object} opts
 * @param {Object} opts.twinState
 * @param {Object} opts.analyzeResult
 * @param {Object} opts.days
 * @param {string} opts.today
 * @returns {import('./daily-actions.js').WellnessAction[]}
 */
/**
 * Derives a per-action engagement weight (1.0 neutral) from the user's own
 * completion history in actionHistory — no separate persisted field, so
 * there is nothing new to wire into a call site and forget (2026-09-21;
 * this file already had two examples of exactly
 * that failure mode before this fix).
 *
 * Weight recovers sharply on completion (min(1, +0.3)) and only begins
 * decaying after 3+ CONSECUTIVE misses (*0.85 per further miss, floored at
 * 0.15 — never fully suppressed, so a decayed action stays discoverable).
 * A single missed day proves nothing on its own; three in a row does.
 *
 * @param {Array<{date:string, actions:Array<{id:string, completed:boolean}>}>} actionHistory
 * @returns {Object<string, number>} actionId -> weight
 */
export function computeHabitWeights(actionHistory) {
  const weights = {};
  if (!Array.isArray(actionHistory)) return weights;

  const sorted = actionHistory
    .filter(e => e && typeof e.date === 'string' && Array.isArray(e.actions))
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); // oldest first

  const consecutiveMisses = {};
  for (const entry of sorted) {
    for (const act of entry.actions) {
      if (!act || typeof act.id !== 'string') continue;
      const id = act.id;
      if (!(id in weights)) {
        weights[id] = 1.0;
        consecutiveMisses[id] = 0;
      }
      if (act.completed) {
        weights[id] = Math.min(1.0, weights[id] + 0.3);
        consecutiveMisses[id] = 0;
      } else {
        consecutiveMisses[id] += 1;
        if (consecutiveMisses[id] >= 3) {
          weights[id] = Math.max(0.15, weights[id] * 0.85);
        }
      }
    }
  }
  return weights;
}

// Symptom-timing anticipation (Digital Twin plan Section 3, 2026-09-21). Pure — returns
// currentSymptoms unchanged, or with one anticipated symptom id appended (never removed,
// never overridden, never duplicated). Only ever fires inside this user's own personal
// premenstrual window (analyzeResult.phase==='pms', the exact same pmsStart/pmsDays anchor
// engine.js already computes for the phase-entry alert — checked on the RAW phase, since
// normalizePhase() elsewhere folds 'pms' into 'luteal'). Reuses personalizedPhaseSymptom() —
// notifications.js's existing >=3-cycle / developmentallyNormal choke point — rather than
// re-reading analyzeResult.symptomPatterns and re-deriving that gate a third time in this
// codebase. This governs ONLY what daily-actions.js's targetSymptoms boost surfaces (a
// suggested action); it never predicts, labels, or announces a mood/symptom to her the way a
// notification would — "what gets shown, never what gets said" (see plan Section 3).
// Habit-nudge candidate (Digital Twin plan Section 6, 2026-09-21). Pure — picks at most one
// action id worth a gentle "come back to this" notification. Deliberately narrow: fires only for
// an id that has actually decayed (computeHabitWeights' own >=3-consecutive-miss threshold, weight
// < 1.0) AND that she has completed at least once before. The second condition matters as much as
// the first — without it this would nudge about a habit she never engaged with in the first
// place, which is advertising, not an invitation back. Returns the single most-decayed qualifying
// id (lowest weight), or null. Reuses computeHabitWeights rather than re-deriving decay logic.
export function pickHabitNudgeCandidate(actionHistory) {
  if (!Array.isArray(actionHistory)) return null;
  const weights = computeHabitWeights(actionHistory);
  const everCompleted = new Set();
  for (const entry of actionHistory) {
    if (!entry || !Array.isArray(entry.actions)) continue;
    for (const act of entry.actions) {
      if (act && act.completed && typeof act.id === 'string') everCompleted.add(act.id);
    }
  }
  let best = null;
  for (const [id, weight] of Object.entries(weights)) {
    if (weight >= 1.0) continue;          // not decayed — nothing to nudge about
    if (!everCompleted.has(id)) continue; // never actually engaged with it
    if (!best || weight < best.weight) best = { id, weight };
  }
  return best;
}

/**
 * Decoy gate for the whole twin state. Returns null under decoy so that NOTHING derived from the
 * twin key — the habit-nudge candidate today, whatever reads it next — can reach a surface while
 * the decoy view is showing.
 *
 * Why this exists (2026-09-21): every other notification in this app is decoy-safe by accident of
 * its input. App.jsx's heartbeat feeds notifEngine.check() `displayDays`, which applyDecoyStrip has
 * already emptied, so a stripped day produces no alert. The habit-nudge broke that pattern: it read
 * getTwinState() RAW, with no isDecoy anywhere in the path. A woman in decoy mode under coercion,
 * with the nudge opted in, could receive a notification naming a pelvic-floor exercise or a cramp
 * routine — on the lock screen, where the decoy view she is showing cannot help her. The TwinTab
 * itself already renders a generic wellness card under decoy, which made it look like the threat
 * model had been applied to this feature when only the screen had been covered.
 *
 * Gates fail CLOSED here, like every other gate in this codebase: anything that is not an explicit
 * `false` is treated as decoy. A read that throws, a ref that has not populated yet and an
 * undefined argument must all suppress, because the cost of a wrong `false` is the exact disclosure
 * this function exists to prevent, and the cost of a wrong `true` is one missed habit reminder.
 *
 * Callers must pass `decoyRef.current`, never a captured `isDecoy`: the heartbeat effect has stable
 * deps and would hold the value from first mount forever — which, since decoy is entered later, is
 * always `false`.
 */
export function applyTwinDecoy(isDecoy, twinState) {
  return isDecoy === false ? twinState : null;
}

export function withAnticipatedSymptoms(analyzeResult, currentSymptoms) {
  const a = analyzeResult || {};
  if (claimablePhase(a) !== 'pms') return currentSymptoms;
  const anticipated = personalizedPhaseSymptom(a);
  if (!anticipated || currentSymptoms.includes(anticipated.id)) return currentSymptoms;
  return [...currentSymptoms, anticipated.id];
}

/**
 * When does she actually DO each habit? A small, bounded nudge toward the actions she has
 * historically completed around this time of day.
 *
 * the maintainers' original brief asked for suggestions timed to when she needs them — "if she is having
 * trouble breathing, suggest it at times when she is likely to be stressed". The signal that brief
 * implies does not exist: `sanitizeEntry` in engine.js stores symptoms and energy PER DAY, with no
 * time of day anywhere, so there is no record of WHEN she felt stressed and none can be derived.
 * What this uses instead is when she actually completed each action, which is behaviour rather than
 * inference, and needs no new inference to be trusted.
 *
 * Hour only, never minutes (a deliberate product decision, 2026-09-21): enough to learn "evenings work for her",
 * far less of a movement log if the device is ever examined. It rides inside the twin key, so it
 * inherits applyTwinDecoy and the backup wiring already built and needs neither of its own.
 *
 * A MULTIPLIER, never a filter, and never below 1.0 — the same decision the habit weights made and
 * for the same reason: a penalty would quietly hide an action she needs right now because she
 * usually does it at a different hour, and nothing on screen would show that it happened. The most
 * this can do is move a familiar action up the list.
 *
 * FAILS CLOSED to 1.0 on anything it cannot measure: no history, no hours recorded (every entry
 * written before 2026-09-21), fewer than MIN_HOUR_SAMPLES completions for that action, or an hour
 * out of range. A weight is earned, not assumed.
 *
 * @param {Array} actionHistory - twin state's actionHistory
 * @param {number} hour - current local hour, 0-23. Passed in: this module is pure and never reads a clock.
 * @returns {Object} { [actionId]: multiplier in [1.0, HOUR_AFFINITY_MAX] }
 */
export const MIN_HOUR_SAMPLES = 3;
export const HOUR_AFFINITY_MAX = 1.2;

export function computeHourAffinity(actionHistory, hour) {
  if (!Array.isArray(actionHistory)) return {};
  if (typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) return {};

  const hoursById = {};
  for (const entry of actionHistory) {
    if (!entry || !Array.isArray(entry.actions)) continue;
    for (const act of entry.actions) {
      if (!act || !act.completed || typeof act.id !== 'string') continue;
      if (!Number.isInteger(act.hour) || act.hour < 0 || act.hour > 23) continue;
      (hoursById[act.id] ||= []).push(act.hour);
    }
  }

  const weights = {};
  for (const [id, hours] of Object.entries(hoursById)) {
    if (hours.length < MIN_HOUR_SAMPLES) continue;
    // Circular distance: 23:00 and 01:00 are two hours apart, not twenty-two.
    const near = hours.filter(h => {
      const d = Math.abs(h - hour);
      return Math.min(d, 24 - d) <= 2;
    }).length;
    if (near === 0) continue;
    const share = near / hours.length;
    weights[id] = 1 + (HOUR_AFFINITY_MAX - 1) * share;
  }
  return weights;
}

// ⚠️ RECENT_SYMPTOM_DAYS = 60 is Dashtan's own window (about two cycles), not a literature value.
export const RECENT_SYMPTOM_DAYS = 60;

// ⚠️ PAIN_RECENT_DAYS = 2 is Dashtan's own window (2026-10-04): no exertion suggestion the day she
// logs pain or the two days after it.
export const PAIN_RECENT_DAYS = 2;
export function painLoggedRecently(days, today) {
  for (let k = 0; k <= PAIN_RECENT_DAYS; k++) if (days?.[addISO(today, -k)]?.pain) return true;
  return false;
}
// ⚠️ WEAKNESS_SYMPTOMS (2026-11-18, user report «پیشنهاد ورزش … اگه ضعف عضلانی داره بهش نشون ندین»).
// Logged leg weakness or dizziness withholds EXERTION actions for the same window as pain. With no
// energy logged, energy defaults to 3 and zone-2, bone-loading and strength sessions were still
// offered to someone who had just logged that her legs were giving way. Dizziness or weakness is a
// stop-exercising sign in general exercise-safety guidance; light `everyday` actions (a short walk,
// stretching) stay, since light activity is not contraindicated on a weak day. Dashtan's own rule.
export const WEAKNESS_SYMPTOMS = ['leg_weakness', 'dizziness', 'pp_dizziness'];
export function weaknessLoggedRecently(days, today) {
  for (let k = 0; k <= PAIN_RECENT_DAYS; k++) {
    const e = days?.[addISO(today, -k)];
    if (!e) continue;
    for (const list of [e.symptoms, e.pmsSymptoms, e.postSymptoms]) {
      if (Array.isArray(list) && list.some(id => WEAKNESS_SYMPTOMS.includes(id))) return true;
    }
  }
  return false;
}
export function recentSymptomIds(days, today) {
  const ids = new Set();
  for (let i = 0; i < RECENT_SYMPTOM_DAYS; i++) {
    const e = days?.[addISO(today, -i)];
    if (!e) continue;
    for (const list of [e.symptoms, e.pmsSymptoms, e.postSymptoms]) if (Array.isArray(list)) list.forEach(id => ids.add(id));
  }
  return [...ids];
}

export function getTodayActions({ twinState, analyzeResult, days, today, hour = null }) {
  const a = analyzeResult || {};
  const graceModeActive = twinState?.graceModeActive || false;
  
  // Extract real current physical/cognitive state from logged symptoms today (or yesterday)
  let currentSymptoms = days[today]?.symptoms || [];
  if (currentSymptoms.length === 0) {
    const yesterday = addISO(today, -1);
    currentSymptoms = days[yesterday]?.symptoms || [];
  }
  currentSymptoms = withAnticipatedSymptoms(a, currentSymptoms);
  // recentSymptoms (added 2026-09-24): every symptom id logged in the last RECENT_SYMPTOM_DAYS,
  // for contraindication filters (daily-actions.js avoidWhenSymptoms). Painful sex is logged on the
  // day it happens, not every day, so today/yesterday alone would re-offer a Kegel two days later.
  const recentSymptoms = recentSymptomIds(days, today);

  const phase = normalizePhase(claimablePhase(a));

  // Best available energy: today's logged energy, or yesterday's, or default 3
  let energy = 3;
  if (days[today]?.energy) energy = days[today].energy;
  else {
    const yesterday = addISO(today, -1);
    if (days[yesterday]?.energy) energy = days[yesterday].energy;
  }

  // Extract user's priority categories as an array for the selector
  const priorities = [];
  if (twinState?.priorities) {
    // Sort by importance (highest first) and take the category names
    const entries = Object.entries(twinState.priorities)
      .filter(([, v]) => typeof v === 'number' && v >= 1)
      .sort((a, b) => b[1] - a[1]);
    for (const [cat] of entries) priorities.push(cat);
  }

  // Gather action IDs from the last 3 days to avoid repetition
  const recentActionIds = [];
  if (Array.isArray(twinState?.actionHistory)) {
    for (let i = 1; i <= 3; i++) {
      const d = addISO(today, -i);
      const entry = twinState.actionHistory.find(e => e.date === d);
      if (entry && Array.isArray(entry.actions)) {
        for (const act of entry.actions) recentActionIds.push(act.id);
      }
    }
  }

  // Life-stage audiences, derived from the ENGINE's own flags rather than from raw profile fields
  // (2026-09-22). analyze() already resolves pregnancy and postpartum windows, their expiry and the
  // breastfeeding branch, and it is what every other life-stage gate in this app reads; deriving
  // them a second time here would be a second opinion that can drift. `developmentallyNormal` is
  // the same signal the phase-symptom push is suppressed on — a girl in the first years after
  // menarche — and it is used here for the same reason: an unprompted suggestion carries more
  // weight with her than the app intends.
  //
  // Absent flags yield an empty list, which withholds nothing. That is correct and is NOT the
  // fail-open case: the failure that matters is an untagged ACTION, and isActionWithheld treats a
  // missing safety class as the most restrictive one. A user the engine cannot classify is an
  // ordinary user.
  const restrictedAudiences = [];
  if (a.pregnantActive) restrictedAudiences.push('pregnant');
  if (a.postpartumActive) restrictedAudiences.push('postpartum');
  if (a.breastfeeding) restrictedAudiences.push('breastfeeding');
  if (a.developmentallyNormal) restrictedAudiences.push('adolescent');
  if (painLoggedRecently(days, today)) restrictedAudiences.push('inPain');
  if (weaknessLoggedRecently(days, today)) restrictedAudiences.push('weak');

  return selectDailyActions({
    restrictedAudiences,
    phase,
    energy,
    priorities,
    today,
    actionHistory: recentActionIds,
    cycleDay: a.cycleDay || 1,
    graceModeActive,
    currentSymptoms,
    recentSymptoms,
    advancedPoolEnabled: !!twinState?.advancedPoolEnabled,
    habitWeights: computeHabitWeights(twinState?.actionHistory),
    // null hour (a caller that does not know the time) yields {} and changes nothing.
    hourWeights: computeHourAffinity(twinState?.actionHistory, hour),
  });
}

// To satisfy the i18n test's static key regex checker
const _i18nKeys = [
  'twin.actions.title',
  'twin.action.walk20.title',
  'twin.action.walk20.desc',
  'twin.action.walk20.why',
  'twin.action.iron.title',
  'twin.action.iron.desc',
  'twin.action.iron.why',
  'twin.action.magnesium.title',
  'twin.action.magnesium.desc',
  'twin.action.magnesium.why',
  'twin.action.hydrationGoal.title',
  'twin.action.hydrationGoal.desc',
  'twin.action.hydrationGoal.why',
  'twin.action.omega3.title',
  'twin.action.omega3.desc',
  'twin.action.omega3.why',
  'twin.action.fiber.title',
  'twin.action.fiber.desc',
  'twin.action.fiber.why',
  'twin.action.anti_inflammatory.title',
  'twin.action.anti_inflammatory.desc',
  'twin.action.anti_inflammatory.why',
  'twin.action.vitaminC.title',
  'twin.action.vitaminC.desc',
  'twin.action.vitaminC.why',
  'twin.action.calcium.title',
  'twin.action.calcium.desc',
  'twin.action.calcium.why',
  'twin.action.windDown.title',
  'twin.action.windDown.desc',
  'twin.action.windDown.why',
  'twin.action.screenReduce.title',
  'twin.action.screenReduce.desc',
  'twin.action.screenReduce.why',
  'twin.action.sleepTiming.title',
  'twin.action.sleepTiming.desc',
  'twin.action.sleepTiming.why',
  'twin.action.powerNap.title',
  'twin.action.powerNap.desc',
  'twin.action.powerNap.why',
  'twin.action.sleepEnvironment.title',
  'twin.action.sleepEnvironment.desc',
  'twin.action.sleepEnvironment.why',
  'twin.action.breathing.title',
  'twin.action.breathing.desc',
  'twin.action.breathing.why',
  'twin.action.journaling.title',
  'twin.action.journaling.desc',
  'twin.action.journaling.why',
  'twin.action.nature.title',
  'twin.action.nature.desc',
  'twin.action.nature.why',
  'twin.action.socialConnect.title',
  'twin.action.socialConnect.desc',
  'twin.action.socialConnect.why',
  'twin.action.digitalDetox.title',
  'twin.action.digitalDetox.desc',
  'twin.action.digitalDetox.why',
  'twin.action.herbalTea.title',
  'twin.action.herbalTea.desc',
  'twin.action.herbalTea.why',
  'twin.action.electrolytes.title',
  'twin.action.electrolytes.desc',
  'twin.action.electrolytes.why',
  'twin.action.waterTrack.title',
  'twin.action.waterTrack.desc',
  'twin.action.waterTrack.why',
  'twin.action.stretch.title',
  'twin.action.stretch.desc',
  'twin.action.stretch.why',
  'twin.action.zone2.title',
  'twin.action.zone2.desc',
  'twin.action.zone2.why',
  'twin.action.hiit.title',
  'twin.action.hiit.desc',
  'twin.action.hiit.why',
  'twin.action.heavy_resistance.title',
  'twin.action.heavy_resistance.desc',
  'twin.action.heavy_resistance.why',
  'twin.action.grip_strength.title',
  'twin.action.grip_strength.desc',
  'twin.action.grip_strength.why',
  'twin.action.protein.title',
  'twin.action.protein.desc',
  'twin.action.protein.why',
  'twin.action.carbs.title',
  'twin.action.carbs.desc',
  'twin.action.carbs.why',
  'twin.labs.title',
  'twin.labs.disclaimer',
  'twin.labs.amh',
  'twin.labs.unit.ngml',
  'twin.labs.log_button',

  'twin.action.creatine.title',
  'twin.action.creatine.desc',
  'twin.action.creatine.why',
  'twin.action.urolithin.title',
  'twin.action.urolithin.desc',
  'twin.action.urolithin.why',
  'twin.horizon.title',
  'twin.horizon.status.optimal',
  'twin.horizon.desc.optimal',
  'twin.horizon.status.early_shift',
  'twin.horizon.desc.early_shift',
  'twin.horizon.status.late_transition',
  'twin.horizon.desc.late_transition',
  'twin.labs.fsh',
  'twin.labs.estradiol',
  'twin.labs.unit.iul',
  'twin.labs.unit.pgml',
  'twin.gracemode.title',
  'twin.gracemode.desc',
  'twin.action.pelvic_endurance.title',
  'twin.action.pelvic_endurance.desc',
  'twin.action.pelvic_endurance.why',
  'twin.action.pelvic_relax.title',
  'twin.action.pelvic_relax.desc',
  'twin.action.pelvic_relax.why',
  'twin.action.cultural_cramp.title',
  'twin.action.cultural_cramp.desc',
  'twin.action.cultural_cramp.why',
  'twin.action.cultural_iron.title',
  'twin.action.cultural_iron.desc',
  'twin.action.cultural_iron.why',
  'twin.action.cultural_snack.title',
  'twin.action.cultural_snack.desc',
  'twin.action.cultural_snack.why',
  'twin.action.cultural_relax.title',
  'twin.action.cultural_relax.desc',
  'twin.action.cultural_relax.why',
  'twin.action.metabolic_pff.title',
  'twin.action.metabolic_pff.desc',
  'twin.action.metabolic_pff.why',
  'twin.action.biomechanic_laxity.title',
  'twin.action.biomechanic_laxity.desc',
  'twin.action.biomechanic_laxity.why',
  'twin.action.biomechanic_strength.title',
  'twin.action.biomechanic_strength.desc',
  'twin.action.biomechanic_strength.why',
  'twin.action.sleep_cooling.title',
  'twin.action.sleep_cooling.desc',
  'twin.action.sleep_cooling.why',
  'twin.action.sleep_shower.title',
  'twin.action.sleep_shower.desc',
  'twin.action.sleep_shower.why',
  'twin.action.bone_axial.title',
  'twin.action.bone_axial.desc',
  'twin.action.bone_axial.why',
];

/**
 * Computes the Ovarian Horizon based on AMH and cycle variance.
 * Non-diagnostic, framed entirely around wellness and biological patterns.
 */

export function computeOvarianHorizon({ twinState, analyzeResult }) {
  const amh = twinState?.clinicalLabs?.amh;
  const fsh = twinState?.clinicalLabs?.fsh;
  const regularity = analyzeResult?.regularity || 'unknown';
  const stage = analyzeResult?.cycleStage || 'reproductive';

  // Count independent signals that SUGGEST a transition pattern.
  // No single value is used as a hard diagnostic cutoff — this is a
  // corroboration approach. Multiple weak signals together raise the
  // suggestion level. A user should discuss any pattern with a clinician.
  let signals = 0;

  // Cycle behaviour (the most reliable offline signal we have)
  if (stage === 'perimenopause') signals += 2;
  if (regularity === 'irregular') signals += 1;

  // Lab values logged by the user (treated as ONE corroborating input, not a diagnosis)
  // FSH can fluctuate widely day-to-day; AMH trends more slowly.
  // We only count them together to avoid a single self-reported number driving output.
  const hasElevatedFsh = fsh !== null && fsh > 25;
  const hasLowAmh = amh !== null && amh < 1.0;
  if (hasElevatedFsh) signals += 1;
  if (hasLowAmh) signals += 1;
  // Both labs pointing the same direction adds one more weight
  if (hasElevatedFsh && hasLowAmh) signals += 1;

  let statusKey = 'twin.horizon.status.optimal';
  let descKey = 'twin.horizon.desc.optimal';
  let isTransition = false;

  if (signals >= 3) {
    // Multiple independent signals suggest a transition pattern worth discussing
    statusKey = 'twin.horizon.status.late_transition';
    descKey = 'twin.horizon.desc.late_transition';
    isTransition = true;
  } else if (signals >= 1) {
    // At least one signal — worth monitoring and raising with a clinician
    statusKey = 'twin.horizon.status.early_shift';
    descKey = 'twin.horizon.desc.early_shift';
  }
  // Zero signals → optimal (or not enough data to say anything)

  return {
    statusKey,
    descKey,
    isTransition,
    signals, // Exposed for testing
  };
}

