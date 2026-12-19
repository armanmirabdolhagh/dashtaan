// Forecast windows — the projected period / fertile / PMS days the calendar paints.
//
// WHY ITS OWN MODULE (2026-09-14). This projection lived inline in tabs/Calendar.jsx and was
// therefore reachable only by mounting the calendar. DayEditor's tab order now needs the SAME
// answer for the day being edited (orderDayTabs' `forecast` option), and a second copy of
// "ovulation is cycleLength-14" would be two things that drift — the exact incoherence
// profileControls.js's own header argues against. So the projection moved here verbatim: one
// definition, consumed by the grid that paints it and by the tab order that reacts to it.
//
// Pure, no React, no JSX — same posture as engine.js and profileControls.js, so node:test can
// require() it directly. It is deliberately NOT in engine.js: analyze() produces the cycle
// estimates, this only projects them forward for display, and engine.js is already very large.
//
// 2026-09-24: THE GRID NOW PAINTS THE ENGINE'S DATES, not a projection of its own. Until then it
// drew the next period at lastStart + cycleLength and the fertile window as 5 days before to 1
// after "start − 14", which ignored everything analyze() works out: a BBT-confirmed shift, the
// pending window, an overdue period. On the same screen the headline counted down to nextStart
// while the grid painted the period days earlier, and for a late-ovulating user tracking to
// prevent pregnancy the grid left days unpainted that the engine counts as fertile. Now:
//   · cycle 1 starts at a.nextStart — the date the headline, countdown and notifications use;
//     later cycles follow at a.cycleLength;
//   · the CURRENT cycle's fertile window is exactly a.fertileStart..a.fertileEnd;
//   · FUTURE cycles use a.calendarFertileOffsets, the engine's own calendar-only arithmetic, so
//     there is no second copy of its constants here to drift (the 5-day lookback above had).
import { addISO, diff } from './format.js';

// How many future cycles to project. The grid needs enough to fill any month the user pages to.
const FORECAST_CYCLES = 4;
// A window longer than this is malformed input, not a fertile window; stop rather than paint months.
// 120, not 60: an OPEN window (below) can legitimately run to a long PCOS cycle's predicted start.
const MAX_WINDOW_DAYS = 120;
// How long after her own signs an ESTIMATE window stays fertile (2026-10-08, see currentFertileWindow).
// Mucus: the Billings/Sensiplan peak rule — the fertile phase runs through the 3rd day after Peak Day.
// LH: ovulation follows the surge by roughly 24–36 h and the egg survives up to ~24 h, so the last
// positive test + 2 days covers it. Both only ever close the window for a user who is NOT avoiding a
// pregnancy; a conservative window ignores them. the constants provenance record has the verdicts.
const MUCUS_PEAK_FERTILE_DAYS_AFTER = 3;
const LH_SURGE_FERTILE_DAYS_AFTER = 2;

function addRange(set, fromIso, toIso) {
  for (let iso = fromIso, n = 0; iso <= toIso && n < MAX_WINDOW_DAYS; iso = addISO(iso, 1), n++) set.add(iso);
}

// The later of two ISO dates; a missing one loses.
function laterIso(x, y) {
  if (!x) return y;
  if (!y) return x;
  return x > y ? x : y;
}

// The last day her own logged signs, or the calendar estimate, make LIKELY fertile while ovulation is
// unconfirmed: the latest of the calendar window's end, Peak Day + 3 and the last LH surge + 2. Never
// before the window opened. The engine's rolling `fertileEnd` (tomorrow) is deliberately NOT a
// candidate: once her mucus has dried past the peak rule, tomorrow is not likely fertile.
function estimatedFertileEnd(a) {
  const calendarEnd = a.lastStart && a.calendarFertileOffsets ? addISO(a.lastStart, a.calendarFertileOffsets.to) : null;
  const mucusEnd = a.mucusPeakDate ? addISO(a.mucusPeakDate, MUCUS_PEAK_FERTILE_DAYS_AFTER) : null;
  const surgeEnd = a.lhSurgeDate ? addISO(a.lhSurgeDate, LH_SURGE_FERTILE_DAYS_AFTER) : null;
  return [calendarEnd, mucusEnd, surgeEnd].reduce(laterIso, a.fertileStart);
}

/**
 * The CURRENT cycle's fertile window as every surface should show it, or null:
 *   { start, end, estimateEnd, open, mode, basis, unconfirmed, unconfirmedFrom }
 *
 * `start..estimateEnd` are the days she is LIKELY fertile. `start..end` are the days not yet known to
 * be infertile. `unconfirmedFrom..end` is the part the calendar and the Insights gauge draw dashed
 * (`unconfirmed` says whether there is one). `basis` is what the window rests on: 'temperature'
 * (a confirmed shift), 'signs' (mucus/LH seen, no shift) or 'calendar' (nothing logged — cycle
 * length only). The dashed part only ever exists in conservative mode:
 *   'signs'    → the tail after her likely days (estimateEnd+1..end);
 *   'calendar' → the whole window (2026-10-08, second pass): an estimate from cycle length alone is
 *                not confirmed by anything, and drawn solid it looked MORE certain than the window of
 *                a user who logs mucus. Since 2026-12-05 (worklist item 2b) the engine's calendar
 *                window in this mode IS the classic rule, shortest−19 … longest−11 over her last six
 *                filtered intervals (engine.js calendarFertileOffsets), so this reads it as given.
 *
 * `open` (2026-09-25) is the engine's 'pending' state — fertile signs seen (mucus/LH), ovulation not
 * yet confirmed by temperature. There analyze() reports fertileEnd as TOMORROW and moves it forward
 * a day at a time, which is right for its own phase logic but reads, on a calendar, as a window
 * that closes tomorrow.
 *
 * 2026-10-08: what an open window shows depends on `a.fertileWindowMode` (engine.js,
 * fertileWindowModeFor). Until then every pending window was held open to the day before the
 * predicted period — right for a user avoiding pregnancy (symptothermal rule: no later day is known
 * to be infertile until a shift confirms it), wrong for everyone else: a «شناخت بدن» user who logged
 * mucus once saw 20 "fertile" days running into her PMS week, and the fertile card told her on day
 * 28 that the chance of pregnancy was at its highest.
 *   'conservative' keeps the 2026-09-25 behaviour, and now also says which part is only unconfirmed.
 *   'estimate' closes the window at estimatedFertileEnd(): her own signs, else the calendar.
 * A missing or unknown mode is treated as conservative — the wider window is the safe failure.
 * Display-only: the engine's fertileStart/fertileEnd/phase are unchanged.
 */
export function currentFertileWindow(a) {
  if (!a || !a.hasData || a.predictionsSuspended || !a.fertileStart || !a.fertileEnd) return null;
  const open = a.ovulationStatus === 'pending';
  const mode = a.fertileWindowMode === 'estimate' ? 'estimate' : 'conservative';
  const lastBeforePeriod = a.nextStart ? addISO(a.nextStart, -1) : null;
  if (!open) {
    const basis = a.ovulationStatus === 'early' ? 'calendar' : 'temperature';
    // Not on an intact hormonal method (ovulationStatus 'contraception'): there is no natural cycle
    // to confirm, and the note's "log your morning temperature" would be wrong advice there.
    const unconfirmedFrom = (basis === 'calendar' && mode === 'conservative') ? a.fertileStart : null;
    // 2026-11-15, a deliberate product decision: a user avoiding pregnancy who takes her temperature this cycle is
    // relying on the shift to tell her when the fertile days are over. Until it confirms ovulation the
    // calendar's end of the window is a guess, and the backtest showed the days around a late
    // ovulation painted as not fertile. So the window stays open to the day before the predicted
    // period, the same rule a 'pending' window already follows. Without temperatures there is no shift
    // to wait for, and the calendar window is unchanged.
    const holdForShift = basis === 'calendar' && mode === 'conservative' && (a.bbtLoggedThisCycle || 0) > 0;
    const end = holdForShift ? laterIso(a.fertileEnd, lastBeforePeriod) : a.fertileEnd;
    // heldForShift tells the copy which reason to give: she logged temperatures, not signs.
    return { start: a.fertileStart, end, estimateEnd: a.fertileEnd, open: false, mode,
      basis, unconfirmed: unconfirmedFrom != null, unconfirmedFrom, heldForShift: holdForShift };
  }
  const capped = iso => (lastBeforePeriod && iso > lastBeforePeriod ? lastBeforePeriod : iso);
  const estimateEnd = laterIso(a.fertileStart, capped(estimatedFertileEnd(a)));
  const end = mode === 'estimate'
    ? estimateEnd
    : laterIso(laterIso(estimateEnd, a.fertileEnd), lastBeforePeriod);
  const unconfirmedFrom = end > estimateEnd ? addISO(estimateEnd, 1) : null;
  return { start: a.fertileStart, end, estimateEnd, open: true, mode,
    basis: 'signs', unconfirmed: unconfirmedFrom != null, unconfirmedFrom, heldForShift: false };
}

/**
 * Whether the fertile-window copy ("the chance of pregnancy is at its highest") is TRUE for her.
 * Not on an intact hormonal method; a missed dose or emergency contraception re-opens the risk —
 * the same two exceptions the engine makes when it caps confidence. The calendar tint does NOT use
 * this (2026-09-25: hiding the window is the unsafe direction when a method fails);
 * only the copy that asserts a high chance of pregnancy does.
 */
/**
 * True on the day the fertile window OPENS while she is bleeding (2026-12-05, after worklist item 2a
 * removed the day-8 floor): in a short cycle the window can start on a period day. The card and the push
 * then use `feed.alert.fertileAlert.textOnPeriod`. Only the first day — that text says «از امروز». "Bleeding"
 * is the engine's own `phase === 'menstrual'`, which also covers a period running past her average.
 */
export function fertileStartsOnPeriod(a, today) {
  return !!a && !!a.fertileStart && a.fertileStart === today && a.phase === 'menstrual';
}

/**
 * True when her window is long only because her cycles vary and nothing she logged narrows it (2026-12-05,
 * the maintainers, the open copy line of worklist item 2b): conservative mode, a 'calendar' basis (no mucus/LH/shift),
 * and `regularity === 'irregular'`. The card and push then say why the window is so long and that a
 * temperature shift would close it sooner (`feed.alert.fertileAlert.textIrregular`).
 */
export function fertileWindowCalendarOnlyIrregular(a) {
  if (!a || a.fertileWindowMode !== 'conservative' || a.regularity !== 'irregular') return false;
  const fw = currentFertileWindow(a);
  return !!fw && fw.basis === 'calendar';
}

/**
 * The fertile card's text and the "fertile window started" push body: one choice for both surfaces.
 * The bleeding-day text wins on the window's first day; then the irregular calendar-only text — in its
 * keep-logging form when she already logs temperature this cycle (`heldForShift`), since "if you log your
 * morning temperature" is wrong advice to a woman who does; else the usual.
 */
export function fertileAlertTextKey(a, today) {
  if (fertileStartsOnPeriod(a, today)) return 'feed.alert.fertileAlert.textOnPeriod';
  if (fertileWindowCalendarOnlyIrregular(a)) {
    return currentFertileWindow(a).heldForShift
      ? 'feed.alert.fertileAlert.textIrregularLogging'
      : 'feed.alert.fertileAlert.textIrregular';
  }
  return 'feed.alert.fertileAlert.text';
}

export function fertilityClaimApplies(a) {
  return !a.contraception || !!a.missedDoseActive || !!a.emergencyContraceptionActive;
}

/**
 * The cycle phase the app may tell her she is in, or null when that claim would be false.
 * null: predictions suspended (pregnant/postpartum), no period for ~3 months (noPeriodNote), or a
 * cycle already longer than any she has logged (unusuallyLongCycle) — in all three the engine's
 * `phase` is a calendar artefact ("PMS" on day 55 or day 216). On an intact hormonal method there
 * is no ovulation, so no follicular/ovulatory/luteal/PMS phase; a withdrawal bleed still reads as
 * 'menstrual'. A missed dose or emergency contraception does not change that: it re-opens the
 * pregnancy risk (fertilityClaimApplies), not a natural cycle she could be told she is in.
 * Gynecologist case review, cases 16-18 (2026-10-03).
 */
export function claimablePhase(a) {
  if (phaseClaimBlocked(a)) return null;
  if (a.contraception) return a.phase === 'menstrual' ? 'menstrual' : null;
  // An overdue period is not PMS (2026-10-05, clinical fuzz): the engine's phase chain reads
  // daysToNext<=pmsDays, which stays true once daysToNext goes negative, and the alert then said
  // «-۳ روز تا پریود». Being late is its own state; no phase claim is the honest one.
  if (a.phase === 'pms' && a.daysToNext < 0) return null;
  return a.phase || null;
}

/**
 * Whether the app may tell her, or her doctor, that her cycles were MEASURED as irregular.
 * False when the only reason behind `a.isHighlyIrregular` is 'onboarding-prior': her own "irregular"
 * onboarding answer, with fewer than three intervals logged. That reason still widens her prediction windows
 * (engine.js, where it belongs), but nothing was measured, and the doctor brief used to ask about a
 * hormone workup for cycles that "fluctuate a lot" beside one 29-day cycle. A missing reasons
 * array (an older or hand-built analysis) counts as measured, as it did before (2026-12-16).
 */
export function measuredIrregularity(a) {
  if (!a || !a.isHighlyIrregular) return false;
  const reasons = a.irregularityReasons;
  return !(Array.isArray(reasons) && reasons.length > 0 && reasons.every(r => r === 'onboarding-prior'));
}

/** Whether a "PMS starts" claim (the push, which fires on a date, not on `phase`) can be true. */
export function pmsClaimApplies(a) {
  return !phaseClaimBlocked(a) && !a.contraception;
}

function phaseClaimBlocked(a) {
  // recentPregnancyEnd (2026-10-04, case 22): weeks after a pregnancy ends there is no PMS to be in.
  return !a || !!a.predictionsSuspended || !!a.noPeriodNote || !!a.unusuallyLongCycle || !!a.injectableLate || !!a.recentPregnancyEnd;
}

/**
 * Whether the app may give her a next-period DATE. Not on the contraceptive injection, active or
 * late: bleeding on it does not follow a cycle, so «حدود ۲۰ روز دیگه تا پریود بعدی» built from a
 * 90-day mean is invented (2026-10-04, survey case 25). Pregnancy and postpartum are gated separately
 * (predictionsSuspended) wherever a date is shown.
 */
export function periodDateApplies(a) {
  return !(a && a.contraceptionMethod === 'injectable' && (a.contraceptionActive || a.injectableLate));
}

/** Whether `iso` falls inside the current fertile window, unconfirmed tail included — see above. */
export function inCurrentFertileWindow(a, iso) {
  const w = currentFertileWindow(a);
  return !!(w && iso >= w.start && iso <= w.end);
}

/**
 * Where `iso` sits in the current window: 'likely' (start..estimateEnd), 'unconfirmed' (the tail of
 * a conservative window past her likely days) or null. The fertile cards key on this, not on the
 * whole window: "the chance of pregnancy is at its highest" is a claim about the likely days only
 * (2026-10-08). A calendar-basis window is dashed but every day of it is 'likely' — it IS the
 * estimate; what is unconfirmed is the estimate itself, which the calendar note says.
 */
export function fertileDayKind(a, iso) {
  const w = currentFertileWindow(a);
  if (!w || iso < w.start || iso > w.end) return null;
  return iso <= w.estimateEnd ? 'likely' : 'unconfirmed';
}

/**
 * Days past the EXPECTED date (lastStart + cycleLength) while the prediction is pending, or null when
 * it is not pending (or there is nothing to measure from). Negative before the expected date.
 * One definition for two readers (2026-12-05, worklist item 6): cycleHeadline.js's soft state
 * (`>= -1`) and forecastWindows' cycle-0 PMS skip (`>= 1`). While pending, the engine floors
 * `nextStart` at today, so past this date every "N days before nextStart" band slides backwards
 * over lived days, one day per night.
 */
export function daysPastExpectedDate(a, today) {
  if (!a || !a.predictionPending || !a.lastStart || !Number.isFinite(a.cycleLength) || !today) return null;
  return diff(addISO(a.lastStart, a.cycleLength), today);
}

/**
 * Projected windows as ISO-date Sets: { predictedPeriod, fertile, fertileUnconfirmed, pms }.
 * `fertile` holds every day not known to be infertile; `fertileUnconfirmed` is the subset that is
 * only there because ovulation is unconfirmed (drawn dashed), so `fertile` minus it is the likely days.
 *
 * Returns three EMPTY sets when there is no data or predictions are suspended (pregnant /
 * postpartum). That is not a failure case: Calendar.jsx's own comment records why projecting
 * a.lastStart/a.cycleLength forward through pregnancy would paint confident-looking dots off
 * stale pre-pregnancy history. Empty sets render as plain un-tinted days, which is honest.
 */
/**
 * Whether the calendar may draw a PMS band. On a WORKING hormonal method there is no
 * natural luteal phase, so the band is wrong, and pmsClaimApplies() already keeps the word PMS off every
 * surface: the calendar was the one place still contradicting the text. The band returns the moment the
 * method may have failed (a missed dose or emergency contraception). Hiding it has no safety downside,
 * unlike the fertile tint, which stays on every method (2026-09-25, ENGINE_SCIENCE_EXPLAINER §14) except a
 * late injection (fertileTintApplies, 2026-12-10).
 */
export function pmsBandApplies(a) {
  return !(a.contraception && !a.missedDoseActive && !a.emergencyContraceptionActive);
}

/**
 * Whether the calendar may draw a fertile window at all (2026-12-10, pre-review C3). Not while
 * the contraceptive injection is late (a.injectableLate): after a depot shot the return of ovulation is
 * unpredictable, so any window, however drawn, implies the days outside it are safe. The late-injection
 * alert ("every day is a risk") is the signal there. Supersedes the 2026-12-06 "the tint stays" for this
 * one case only; every other hormonal-method tint stays (2026-09-25, ENGINE_SCIENCE_EXPLAINER §14).
 */
export function fertileTintApplies(a) {
  return !(a && a.injectableLate);
}

/** The current window as the CALENDAR may show it: currentFertileWindow(), or null when no tint applies. */
export function calendarFertileWindow(a) {
  return fertileTintApplies(a) ? currentFertileWindow(a) : null;
}

export function forecastWindows(a) {
  const predictedPeriod = new Set(), fertile = new Set(), fertileUnconfirmed = new Set(), pms = new Set();
  if (!a || !a.hasData || a.predictionsSuspended) return { predictedPeriod, fertile, fertileUnconfirmed, pms };
  const tint = fertileTintApplies(a);
  const current = tint ? currentFertileWindow(a) : null;
  if (current) addRange(fertile, current.start, current.end);
  if (current && current.unconfirmed) addRange(fertileUnconfirmed, current.unconfirmedFrom, current.end);
  const { from, to } = a.calendarFertileOffsets;
  // No cycle-0 PMS band once the expected date has passed without a period (2026-12-05): nextStart is
  // floored at today then, so the band would sit on the days she has just lived, sliding back one day
  // per night — and claimablePhase() already refuses to call it PMS. Today is recovered from the
  // engine's own output (daysToNext = diff(today, nextStart)), so this reads no clock. Future cycles
  // are unchanged. Not done instead: capping the fertile window at the band — in a long cycle, late
  // ovulation is the usual cause.
  const today = Number.isFinite(a.daysToNext) ? addISO(a.nextStart, -a.daysToNext) : null;
  const pastExpected = (daysPastExpectedDate(a, today) ?? 0) >= 1;
  const pmsBand = pmsBandApplies(a);
  for (let cycle = 0; cycle < FORECAST_CYCLES; cycle++) {
    const start = addISO(a.nextStart, a.cycleLength * cycle);
    for (let i = 0; i < a.periodLength; i++) predictedPeriod.add(addISO(start, i));
    if (pmsBand && !(cycle === 0 && pastExpected)) for (let i = 0; i < a.pmsDays; i++) pms.add(addISO(start, -(i + 1)));
    // The window INSIDE the cycle this start opens; the last projected start has no cycle after it.
    if (tint && cycle < FORECAST_CYCLES - 1) addRange(fertile, addISO(start, from), addISO(start, to));
  }
  return { predictedPeriod, fertile, fertileUnconfirmed, pms };
}

/**
 * What one day is, for surfaces that react to a single date rather than paint a grid.
 *
 * `bleeding` is true for REAL logged flow as well as a predicted period day. The calendar already
 * draws both (its stateOf() puts logged flow ahead of the prediction), and a day she has actually
 * bled on is at least as strong a reason to put «خونریزی» in front of her as a day the app merely
 * thinks she will.
 */
export function dayForecast(a, iso, entry) {
  const { predictedPeriod, fertile, pms } = forecastWindows(a);
  return {
    bleeding: entry?.flow != null || predictedPeriod.has(iso),
    fertile: fertile.has(iso),
    pms: pms.has(iso),
  };
}
