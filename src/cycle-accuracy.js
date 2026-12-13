/**
 * cycle-accuracy.js — how wrong this app's own cycle predictions have been, for HER.
 *
 * Pure: no React, no DOM, no imports, no side effects. Everything is DERIVED from the interval
 * history the engine already has. Nothing is persisted, so this adds no field to the twin key, no
 * backup payload entry, and nothing for the decoy gate to strip.
 *
 * WHY THIS EXISTS (2026-09-21). engine.js already ADAPTS to her: split conformal sets the
 * prediction window's half-width from the empirical quantile of her own residuals
 * (CONFORMAL_TARGET_COVERAGE, CONFORMAL_MIN_RESIDUALS). What it never did was TELL her. A model
 * that quietly corrects itself and a model that says "last time I was two days early" are the same
 * arithmetic and a completely different product: only the second one can be checked, and only a
 * claim that can be checked earns trust. the maintainers' original brief asked for the second.
 *
 * LEAVE-ONE-OUT, deliberately. engine.js computes its conformal residuals in-sample
 * (|v - mean(all)|, including v itself). That is correct for a coverage quantile. It is too
 * flattering for a number shown to HER, because each interval helps set the mean it is then scored
 * against. Here each interval is scored against the mean of the OTHERS, which is what "how wrong
 * would I have been before seeing this cycle" actually means. The figure is therefore slightly
 * LARGER than the engine's internal residuals — erring toward claiming less accuracy than we have,
 * which is the only safe direction for a self-reported accuracy claim.
 *
 * NOT a hit rate against the engine's own window. See the change-playbook: the engine chooses that
 * window's width, so its hit rate improves when the window widens and no prediction gets better.
 * Every figure here is a FIXED-width measure (median absolute error, and a rate against a fixed
 * ±ACCURACY_TIGHT_DAYS band), which cannot be gamed by widening.
 */

// Matches notifications.js's PHASE_SYMPTOM_MIN_CYCLES deliberately: one bar for "enough of her own
// history to say something about her", not two different numbers a reader has to reconcile.
// test/cycle-accuracy.test.js fails if the two ever drift apart.
export const ACCURACY_MIN_CYCLES = 3;

// Above this mean absolute error, the app stops offering a date at all. a deliberate product decision, 2026-09-21:
// past roughly a week, a predicted day is worse than no day, because she plans around it and it is
// wrong. She is shown the range she has actually had instead. See
// the constants provenance record — this is an owner decision, not a literature value.
export const ACCURACY_STOP_PREDICTING_DAYS = 7;

// The band the "how often was it close" rate is measured against. Fixed on purpose.
export const ACCURACY_TIGHT_DAYS = 2;

/**
 * @param {number[]} intervals - past cycle lengths in days, any order, oldest-to-newest by habit.
 * @returns {{cycles:number, enoughData:boolean, medianAbsError:number|null,
 *            meanAbsError:number|null, withinTight:number, tightRate:number|null,
 *            canPredict:boolean}}
 *
 * TOTAL: never throws, always returns a valid shape. Junk in -> enoughData:false, canPredict:false.
 * canPredict FAILS CLOSED: anything we cannot measure is treated as "cannot predict well", because
 * the cost of wrongly showing a date is that she plans around it.
 */
export function summarizeCycleAccuracy(intervals) {
  const clean = Array.isArray(intervals)
    ? intervals.filter(v => typeof v === 'number' && Number.isFinite(v) && v > 0)
    : [];
  const empty = {
    cycles: clean.length, enoughData: false, medianAbsError: null,
    meanAbsError: null, withinTight: 0, tightRate: null, canPredict: false,
  };
  // Leave-one-out needs at least 2 to have an "other" to average, and MIN_CYCLES to say anything.
  if (clean.length < Math.max(2, ACCURACY_MIN_CYCLES)) return empty;

  const total = clean.reduce((a, b) => a + b, 0);
  const errors = clean.map(v => Math.abs(v - (total - v) / (clean.length - 1)));

  const sorted = [...errors].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianAbsError = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const meanAbsError = errors.reduce((a, b) => a + b, 0) / errors.length;
  const withinTight = errors.filter(e => e <= ACCURACY_TIGHT_DAYS).length;

  return {
    cycles: clean.length,
    enoughData: true,
    medianAbsError: Math.round(medianAbsError * 10) / 10,
    meanAbsError: Math.round(meanAbsError * 10) / 10,
    withinTight,
    tightRate: withinTight / errors.length,
    canPredict: meanAbsError <= ACCURACY_STOP_PREDICTING_DAYS,
  };
}
