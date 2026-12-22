import { summarizeCycleAccuracy } from './cycle-accuracy.js';
import { daysPastExpectedDate, periodDateApplies } from './forecast.js';
import { diff } from './format.js';
import { t } from './i18n.js';

// nextPeriodHeadline — the sub-line under «روزِ N سیکل» on the Calendar tab.
//
// Its own module, and pure, so every branch is unit-testable without mounting Calendar (which
// pulls components.jsx and the whole DayEditor tree). See test/next-period-headline.test.js.
//
// THREE rules govern this line, in order of how easy they are to get wrong:
//
// 1. "Late" is only meaningful once ovulation is CONFIRMED. Without a thermal shift there is no
//    luteal clock to be late against, and an anovulatory cycle running long is not "overdue" —
//    this app's audience skews PCOS/irregular. So `overdue` is gated on !predictionPending.
//
// 2. While predictionPending, the engine floors the countdown at TODAY (today+2 until 2026-10-14),
//    so it never goes negative. Near the projected date a hard "N days to go" would read as a firm
//    promise the engine is not making. Past the calendar's own projected
//    date (lastStart + cycleLength, the anchor the coloured forecast cells use) it switches to a
//    soft phrase instead.
//
// 3. ESCALATION, added 2026-08-18. Rule 2's soft state had no lower bound: once past the projected
//    date it stayed true indefinitely, so a calendar-only user 60+ days out kept reading the same
//    "may start any day now" line forever — while `unusuallyLongCycle` was ALREADY true in the
//    engine and already feeding the low-confidence branch. The app knew and didn't say. The
//    escalated line still must not claim "late" (rule 1) and must not diagnose, so it states only
//    what is observably true: this cycle has run longer than her own usual. It is keyed on the
//    engine's flag, never on elapsed days, so the UI cannot invent a judgement the engine declined
//    to make.
//
// Pregnancy/postpartum never reach here: Calendar swaps the whole block for a status card when
// predictionsSuspended is set.
//
// LOCALIZED 2026-08-23 — this module was the pilot for the message layer (src/i18n.js), chosen
// because it is pure and already had full branch coverage, so «the 7 existing tests pass
// unchanged» is real evidence the layer is behaviour-neutral rather than an assurance.
// The one non-mechanical part: the pending countdown used to be built as
// `(pending ? 'حدود ' : '') + n + ' روز دیگه'`. Gluing an adverb onto the front of a sentence
// only works in the language it was written for, so it is now two complete keys,
// `daysUntil`/`daysUntilApprox`. Note also that day counts are passed as NUMBERS — i18n.js
// converts numeric values to the active locale's digits, so the explicit toLocaleDigits() calls
// that used to be here are gone on purpose, not by omission.
// 5. «ممکنه همین روزها شروع بشه» HAS LIMITS (2026-12-21, prereview K2 Finding A). Rule 3 bounded the
//    soft state only through unusuallyLongCycle, which needs three logged starts and is off on any
//    hormonal method, so the line could run for 200 days, and say "any day now" beside the feed's
//    "a long time without a period, see a doctor". Three display rules, no new copy:
//    - Not on a working hormonal IUD/implant ('larc') or pill/patch/ring ('shortActing'): bleeding
//      there is set by the method (rare/absent on LARC, withdrawal bleeds on the pack), so a
//      countdown from her pre-method cycles predicts nothing. Injectable already never reaches here
//      (periodDateApplies). The first headline line, «روزِ N سیکل», stays.
//    - Not beside noPeriodNote / perimenopausePregnancyNote / possiblePregnancy: those notes say
//      something more specific and the two must not contradict each other.
//    - Otherwise only up to her longest logged cycle + LONG_CYCLE_BUFFER_DAYS (5, engine.js; the
//      SAME anchor and buffer unusuallyLongCycle uses: a.cycleIntervals is the IQR-filtered list
//      whose max is engine's longCycleAnchor), or a.cycleLength + 5 with no completed cycle.
//      Past that there is no second line unless unusuallyLongCycle escalates, as before.
//    Ported to ForecastAndProfile.kt / .swift (mayStartSoonApplies), with tests on all three.
const MAY_START_SOON_BUFFER_DAYS = 5;   // = engine.js LONG_CYCLE_BUFFER_DAYS
const HORMONAL_HEADLINE_METHODS = ['larc', 'shortActing'];
export function mayStartSoonApplies(a, today) {
  if (a.contraceptionActive && HORMONAL_HEADLINE_METHODS.includes(a.contraceptionMethod)) return false;
  if (a.noPeriodNote || a.perimenopausePregnancyNote || a.possiblePregnancy) return false;
  const intervals = Array.isArray(a.cycleIntervals) ? a.cycleIntervals.filter(Number.isFinite) : [];
  const anchor = intervals.length ? Math.max(...intervals) : a.cycleLength;
  if (!a.lastStart || !Number.isFinite(anchor)) return false;
  const cycleDay = diff(a.lastStart, today) + 1;   // engine.js cycleDay
  return cycleDay <= anchor + MAY_START_SOON_BUFFER_DAYS;
}

export function nextPeriodHeadline(a, today) {
  if (!a || !a.hasData || !periodDateApplies(a)) return { label: null, overdue: false, soft: false };

  // Within a day of, or past, the expected date while pending (forecast.js daysPastExpectedDate,
  // shared with forecastWindows' PMS skip since 2026-12-05; the condition itself is unchanged).
  const daysPast = daysPastExpectedDate(a, today);
  const soft = daysPast != null && daysPast >= -1;
  if (soft) {
    if (a.unusuallyLongCycle) return { label: t('calendar.headline.cycleLongerThanUsual'), overdue: false, soft: true };
    // No second line at all is still SOFT: nothing below may restate a date this branch withholds.
    return { label: mayStartSoonApplies(a, today) ? t('calendar.headline.mayStartSoon') : null, overdue: false, soft: true };
  }
  if (!a.predictionPending && a.daysToNext < 0) {
    return { label: t('calendar.headline.daysOverdue', { count: Math.abs(a.daysToNext) }), overdue: true, soft: false };
  }
  // On the due day the label is a complete sentence, so it is SOFT: no «تا پریود بعدی» suffix
  // («امروز تا پریود بعدی» was the old reading) and no PMS «N days until next» line restating it.
  if (a.daysToNext === 0) return { label: t('calendar.headline.dueToday'), overdue: false, soft: true };

  // 4. THE ACCURACY FLOOR, added 2026-09-21. Insights promises in words that once its mean error
  //    passes ACCURACY_STOP_PREDICTING_DAYS the app stops offering a date and shows the range her
  //    cycles have actually had. Nothing outside Insights read `canPredict`, so this line went on
  //    printing «حدود N روز دیگه» regardless: the promise was made on the tab she rarely opens and
  //    broken on the one she lives in, for exactly the PCOS and perimenopause users whose copy it
  //    is. Keeping a promise only where it is written down is not keeping it.
  //
  //    GATED ON predictionPending, and that is the whole subtlety of this branch.
  //    summarizeCycleAccuracy scores one estimator: "predict her mean interval". That IS the
  //    prediction here (nextStart = lastStart + cycleLength). With a confirmed thermal shift the
  //    engine predicts from shift.firstHigh + personalLuteal instead — a different estimator, with
  //    its own +/-1-day window — and her interval spread says nothing about ITS error. Applying the
  //    floor there would suppress a good anchored date because her cycle lengths vary, which is
  //    backwards. Insights' own row is split on the same condition, for the same reason.
  //
  //    The range is the ENGINE'S OWN window (predictionEarliest..predictionLatest), not min/max of
  //    her intervals: it is the interval the engine already stands behind, so the two surfaces
  //    cannot drift apart, and no second piece of prediction math enters the UI. `soft: true` is
  //    load-bearing, not cosmetic — Calendar renders the soft slot as a complete sentence with no
  //    «تا پریود بعدی» suffix, and suppresses the PMS "N days until next" line that would otherwise
  //    restate the exact date this branch exists to withhold.
  if (a.predictionPending && a.predictionEarliest && a.predictionLatest) {
    const from = diff(today, a.predictionEarliest);
    const to = diff(today, a.predictionLatest);
    const accuracy = summarizeCycleAccuracy(a.cycleIntervals);
    if (accuracy.enoughData && !accuracy.canPredict && from >= 0 && to > from) {
      // A window that opens today reads «تا N روز دیگه», never «بین ۰ تا N».
      const label = from === 0
        ? t('calendar.headline.withinDays', { count: to })
        : t('calendar.headline.daysUntilRange', { from, to, count: to });
      return { label, overdue: false, soft: true };
    }
  }

  return {
    label: t(a.predictionPending ? 'calendar.headline.daysUntilApprox' : 'calendar.headline.daysUntil',
      { count: a.daysToNext }),
    overdue: false,
    soft: false,
  };
}
