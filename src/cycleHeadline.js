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
export function nextPeriodHeadline(a, today) {
  if (!a || !a.hasData || !periodDateApplies(a)) return { label: null, overdue: false, soft: false };

  // Within a day of, or past, the expected date while pending (forecast.js daysPastExpectedDate,
  // shared with forecastWindows' PMS skip since 2026-12-05; the condition itself is unchanged).
  const daysPast = daysPastExpectedDate(a, today);
  const soft = daysPast != null && daysPast >= -1;
  if (soft) {
    return {
      label: t(a.unusuallyLongCycle
        ? 'calendar.headline.cycleLongerThanUsual'
        : 'calendar.headline.mayStartSoon'),
      overdue: false,
      soft: true,
    };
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
