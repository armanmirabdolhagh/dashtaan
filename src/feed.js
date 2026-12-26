// Daily feed generator — pure derivation of "what should today's feed card say" from analyze()
// output + logged days. Split out of components.jsx (2026-07-05) per AGENTS.md Principle 4 —
// this was one of the two heaviest non-component chunks living inside the ~2,430-line
// components.jsx (the other being notifEngine, see notifications.js). No JSX, no side effects —
// the DailyFeed *rendering* component stays in components.jsx since it's a real React component;
// this file only computes the feed item list.
import { addISO, diff, fmtDate } from './format.js';
import { dailyQuotes } from './content-core.js';
import { seededDailyHash, backupNudgeBody, personalizedPhaseSymptom, PHASE_SYMPTOM_COPY, reminderHours, dailyQuoteHour } from './notifications.js';
import { hasLoggedDay } from './engine.js';
import { claimablePhase, currentFertileWindow, fertileAlertTextKey, fertileDayKind, fertilityPromptApplies, longGapHoldsPrediction, measuredIrregularity, reminderDaysToNext } from './forecast.js';

// The irregular-cycle alert names what is actually out of range (2026-10-04, survey cases 23-24):
// a.cycleLengthBand is 'short' or 'long' only when the cycles are steady, otherwise variability.
const BAND_ALERT_KEYS = {
  short: { title: 'feed.alert.frequentCycles.title', text: 'feed.alert.frequentCycles.text' },
  long: { title: 'feed.alert.infrequentCycles.title', text: 'feed.alert.infrequentCycles.text' },
  variable: { title: 'feed.alert.highlyIrregular.title', text: 'feed.alert.highlyIrregular.text' },
};
import { t } from './i18n.js';

// Migrated 2026-08-24 (§4B seventh row) — every title/text/actionLabel below is resolved via t()
// at call time, not a labelKey/subKey catalog: unlike drsp.jsx/profileControls.js's static arrays,
// these functions build fresh objects on every call, so calling t() directly here is simpler and
// there is no risk of a consumer reading a stale un-keyed field (there is no field to read before
// resolution — NotifCenter.jsx receives already-resolved strings, unchanged). Values interpolated
// as raw JS numbers (a.daysToNext, a.daysSinceShift, a.bbtLoggedThisCycle) are passed straight
// through — t()'s renderValue() auto-localizes number-typed values, so wrapping them in
// toLocaleDigits() first would double-convert nothing but also isn't harmless: it turns a number
// into a string and defeats the auto-localization path, per the standing numbers-passed-as-numbers
// rule. `fmtJ(a.predictionEarliest)` stays pre-formatted (a full Jalali date string, not a bare
// digit run) and is passed as a string value, same documented escape hatch bbtChart.jsx's
// `{cover}` uses. Moved verbatim throughout; NOT-YET-NATIVE-SPEAKER-REVIEWED except where a
// comment already says otherwise (blood-color education, clinically reviewed 2026-07-04; the
// alert items below, clinically reviewed 2026-07-04/05 — see each section's own note, unchanged
// by this pass).

function generateDailyFeed(a, days, today, settings) {
  const feed = [];
  const yesterday = addISO(today, -1);
  const yData = days[yesterday] || {};
  const ySymptoms = [...(yData.symptoms || []), ...(yData.pmsSymptoms || []), ...(yData.postSymptoms || [])];

  // 1. Core Metabolic & Phase Insight (Restored from your original code)
  const PHASE_TIP_KEYS = {
    menstrual: ['feed.phaseTip.menstrual.0', 'feed.phaseTip.menstrual.1', 'feed.phaseTip.menstrual.2'],
    follicular: ['feed.phaseTip.follicular.0', 'feed.phaseTip.follicular.1', 'feed.phaseTip.follicular.2'],
    luteal: ['feed.phaseTip.luteal.0', 'feed.phaseTip.luteal.1', 'feed.phaseTip.luteal.2'],
    pms: ['feed.phaseTip.pms.0', 'feed.phaseTip.pms.1', 'feed.phaseTip.pms.2'],
  };

  const phaseTitleKeys = {
    menstrual: 'feed.phaseTitle.menstrual',
    follicular: 'feed.phaseTitle.follicular',
    luteal: 'feed.phaseTitle.luteal',
    pms: 'feed.phaseTitle.pms',
  };

  // Rotate through the tips based on the day of the month
  // Only for a phase she can be told she is in (claimablePhase, forecast.js): no "PMS" tip on day
  // 119 without a period (case 7, 2026-10-02), on day 55 with an IUD, postpartum, or on the pill
  // (cases 16-18, 2026-10-03).
  const phase = claimablePhase(a);
  const tipKeys = PHASE_TIP_KEYS[phase] || [];
  const tipIdx = Math.floor(new Date().getDate() % Math.max(1, tipKeys.length));

  if (tipKeys.length > 0) {
    feed.push({
      id: 'phase',
      icon: 'insight',
      title: t(phaseTitleKeys[phase]),
      text: t(tipKeys[tipIdx])
    });
  }

  // 2. Reactive Behavioral Nudges (Based on yesterday's logs)
  if (ySymptoms.includes('insomnia')) {
    feed.push({ id: 'insomnia_nudge', icon: 'moon', title: t('feed.nudge.insomnia.title'), text: t('feed.nudge.insomnia.text') });
  }
  if (ySymptoms.includes('anxiety') || ySymptoms.includes('mood_swings')) {
    feed.push({ id: 'cognitive_load', icon: 'note', title: t('feed.nudge.cognitiveLoad.title'), text: t('feed.nudge.cognitiveLoad.text') });
  }
  // Cramps only: the studies behind heat and exercise are about period pain, not back pain (W1, 2026-12-23).
  if (ySymptoms.includes('cramps')) {
    feed.push({ id: 'physical_friction', icon: 'sun', title: t('feed.nudge.physicalFriction.title'), text: t('feed.nudge.physicalFriction.text') });
  }

  // 3. Proactive Tracking Nudge
  // Not while pregnant or postpartum: her goal can still read 'conceive' (2026-10-04, case 21).
  // Not on a hormonal method either (2026-11-29): the contraception alert beside it says BBT is not
  // reliable on one, and the fast log no longer asks for it (rankLogControls).
  if (a.trackingGoal !== 'track' && !a.predictionsSuspended && !a.contraception && !days[today]?.bbt && a.cycleDay > a.periodLength) {
    feed.push({ id: 'bbt_action', icon: 'bell', title: t('feed.nudge.bbtAction.title'), text: t('feed.nudge.bbtAction.text') });
  }

  // 4. Blood-color education — educational insight only, NOT a new tracked field
  // (see AGENTS.md). Stateless: re-derived fresh every render from
  // today's bleedEpisodes entry, fires only on the episode's start day so it doesn't repeat
  // across a multi-day period. Persian copy reviewed and approved by a clinician 2026-07-04 — do
  // not revert to pre-review wording, or edit it, without a new review. This comment is the
  // record (the working doc used for the review was deleted after it was done, by design).
  const todaysEpisode = (a.bleedEpisodes || []).find(e => today >= e.start && today <= e.end);
  if (todaysEpisode && today === todaysEpisode.start) {
    if (todaysEpisode.classification === 'period') {
      feed.push({ id: 'blood_color_period', icon: 'insight', title: t('feed.bloodColor.period.title'), text: t('feed.bloodColor.period.text') });
    } else {
      feed.push({ id: 'blood_color_spotting', icon: 'insight', title: t('feed.bloodColor.spotting.title'), text: t('feed.bloodColor.spotting.text') });
    }
  }

  // 5. Daily quote in-app fallback (2026-07-18) — the push version (notifEngine.check's
  // 'daily_quote' branch) had no in-app equivalent at all: if the push failed to send (permission
  // denied, service worker not controlling yet, etc.) the quote just never appeared anywhere.
  // Unlike the fertile-window/daily-log/backup-nudge items added to generateAlertItems below
  // (which show unconditionally in-app, matching the existing period/pms/doctorVisit precedent —
  // those are informational facts, not discretionary), the quote is genuinely optional decorative
  // content that's off by default, so it stays gated on the same settings.dailyQuote toggle here.
  // Same deterministic seeded pick + target-hour gate as the push version, so the in-app card and
  // the push (when it does succeed) always agree on which quote and roughly when it appears.
  if (settings && settings.dailyQuote) {
    const seed = seededDailyHash(today);
    const quotes = dailyQuotes();
    const quote = quotes[seed % quotes.length];
    if (new Date().getHours() >= dailyQuoteHour(seed, reminderHours(settings))) { // mirrors notifEngine.check
      feed.push({ id: 'daily_quote', icon: 'note', title: t('feed.dailyQuote.title'), text: quote });
    }
  }

  // NOTE: an eggwhite-mucus-triggered "cervical fluid" DailyFeed item used to live here. In a later
  // revision, that data-driven framing was replaced with a static,
  // always-available "discharge self-check" reference card (DischargeSelfCheck, below) rendered
  // directly under MucusPicker in DayEditor/Today.jsx instead.
  // Deliberately NOT reintroducing it here: the corrected design is "no trigger logic at all",
  // since reacting to which mucus type was picked would misleadingly imply the app is evaluating
  // the user's actual discharge (it has no color data to evaluate).

  return feed;
}

// Alert items for the notification center — the exact same conditions and Persian copy that used
// to render as inline alert banners at the top of the Today tab (moved 2026-07-11 per the Figma
// notification-feed screen; user decision: move EVERYTHING, including safety warnings — the
// notification page + unread bell badge is now the delivery channel for all of these).
// Pure derivation: re-computed fresh from analyze() output each render, no state. Tones map to
// the design system's notification-card styles: 'signal' = filled tangerine (warnings/urgent),
// 'info' = filled cobalt (informational), 'plain' = outlined (educational feed).
// ⚠️ Clinical copy below was clinician-reviewed in its Today.jsx banner form (2026-07-04/05) and
// moved verbatim — do not reword without a clinician re-review (see AGENTS.md Conventions). That
// review status is unchanged by this pass's key-ification — moving copy into a t() call is not an
// edit; any future wording EDIT re-opens review, same as before.
//
// 2026-07-18: three items added (fertileAlert, dailyLogAlert, backupNudgeAlert) that mirror
// notifEngine.check's ovulation/daily_log/backup_nudge push notifications, which previously had
// NO in-app equivalent at all — if the push failed to send (permission denied, service worker not
// yet controlling, browser blocking it, etc.) those three categories vanished completely, visible
// nowhere. Like periodAlert/pmsAlert/doctorVisit above, they're shown UNCONDITIONALLY here
// regardless of the corresponding notifSettings toggle — the toggle only controls whether a push
// is *sent*; the in-app page is the passive, always-available source of truth for these facts.
// In-app trailing sentence for periodAlert/pmsAlert below — the same personalizedPhaseSymptom()
// gate and symptom.tip.* content as notifications.js's push versions of these two alerts (added
// 2026-09-02), so the card and the push (when it fires) never disagree. Returns '' when there is
// not yet enough data, so callers can always append it unconditionally.
function personalizedPhaseSuffix(suffixKey, a) {
  const match = personalizedPhaseSymptom(a);
  if (!match) return '';
  const copy = PHASE_SYMPTOM_COPY[match.id];
  return t(suffixKey, { symptom: t(copy.labelKey), tip: t(copy.tipKey) });
}

// ONE card for a cycle that has run long, never two (2026-12-23, the maintainers): a woman three months without a period got
// «مدتیه پریودی ثبت نشده» and «این سیکل غیرمعمول طولانی شده» together, with nearly the same advice. The most specific
// reason wins, in this order. Every one keeps the danger-sign sentence, the IUD sentence and the pregnancy button, so
// folding the general card into another loses none of them. Its push names nothing (bellPush.js): "your periods have
// stopped" on a lock screen is both alarming and a disclosure. missedDoseNoBleed is separate: it is about a method.
//   noPeriodLong / noPeriodAsk — three months (six if irregular); the second asks, because she logged little meanwhile.
//   emergencyPillLate — over a week late after an emergency pill.
//   periPregnancyTest — perimenopause with fewer than three periods logged.
//   unusuallyLongCycle — the calendar-only counterpart of possiblePregnancy, for a woman with no temperatures.
function longCycleReason(a) {
  if (a.noPeriodNote) {
    const days = a.noPeriodNote.daysSince;
    return { id: 'noPeriodLong', tone: 'warn', title: t('feed.alert.noPeriodLong.title'), text: t('feed.alert.noPeriodLong.text', { days, count: days }) };
  }
  if (a.noPeriodAskNote) return { id: 'noPeriodAsk', title: t('feed.alert.noPeriodAsk.title'), text: t('feed.alert.noPeriodAsk.text') };
  if (a.emergencyPillLateNote) return { id: 'emergencyPillLate', title: t('feed.alert.emergencyPillLate.title'), text: t('feed.alert.emergencyPillLate.text') };
  if (a.perimenopausePregnancyNote) return { id: 'periPregnancyTest', title: t('feed.alert.periPregnancyTest.title'), text: t('feed.alert.periPregnancyTest.text') };
  if (a.unusuallyLongCycle) return { id: 'unusuallyLongCycle', title: t('feed.alert.unusuallyLongCycle.title'), text: t('feed.alert.unusuallyLongCycle.text') };
  return null;
}
function longCycleCardFor(a) {
  const reason = longCycleReason(a);
  if (!reason) return null;
  const iudSentence = a.pregnancySignalWithIud ? [t('feed.alert.iudPregnancy.suffix')] : [];
  return {
    icon: 'insight', tone: a.pregnancySignalWithIud ? 'warn' : 'info', ...reason,
    text: [reason.text, ...iudSentence, t('feed.alert.possiblePregnancy.warningSuffix')].join(' '),
    lateArticle: true, // NotifCenter adds the link that stood on Calendar's late card until 2026-12-23
    action: 'openPregnancySettings', actionLabel: t('feed.alert.unusuallyLongCycle.actionLabel'),
  };
}

// `hours`: reminderHours(notifSettings), so the daily-log and backup cards appear when her pushes
// would. Quiet hours do not apply here: an in-app card is only seen by someone already in the app.
function generateAlertItems(a, days, today, visitDue, calSystem, lastExport, hours = reminderHours(null)) {
  const items = [];
  const fmtJ = iso => fmtDate(iso, calSystem);
  // !a.predictionsSuspended guard added 2026-08-01 (retroactive fix, same reasoning as
  // notifications.js's period_alert/pms_alert/ovulation_alert): daysToNext/phase are still computed
  // off stale pre-pregnancy/pre-postpartum data during that window, so without this these in-app
  // items could show a confident-looking period/PMS/fertile-window date to a currently pregnant or
  // postpartum-recovering user.
  // !a.noPeriodNote (2026-10-02): same reasoning as the phase tip in generateDailyFeed.
  const toNext = reminderDaysToNext(a, today); // the pushes' own rule (notifications.js; 2026-12-23, E2)
  const showPeriodAlert = !a.predictionsSuspended && !a.noPeriodNote && toNext != null && toNext >= 0 && toNext <= 3;
  // claimablePhase (2026-10-03) also covers predictionsSuspended/noPeriodNote; kept explicit above.
  const showPmsAlert = toNext != null && !showPeriodAlert && claimablePhase(a) === 'pms';

  // Pregnancy danger signs she logged (engine.js pregnancyDangerSignFor; 2026-10-04, survey case 21).
  // First in the list. The spotting level reuses the card's own reviewed "tell your doctor" line.
  if (a.pregnancyDangerSign) {
    const urgent = a.pregnancyDangerSign.level === 'urgent';
    items.push({ id: 'pregnancyDanger', tone: urgent ? 'warn' : 'info', icon: 'insight', title: t('pregnancyWarning.card.title'),
      text: urgent ? t('feed.alert.pregnancyDanger.text') : t('pregnancyWarning.card.note') });
  }
  // Late contraceptive injection (engine.js injectableLateFor; 2026-10-04, survey case 25).
  if (a.injectableLate) {
    items.push({ id: 'injectableLate', tone: 'warn', icon: 'insight', title: t('feed.alert.injectableLate.title'), text: t('feed.alert.injectableLate.text') });
  }
  if (a.missingDataWarning && a.trackingGoal === 'prevent' && !a.isOvulationConfirmed) {
    items.push({ id: 'missingData', tone: 'signal', icon: 'insight', title: t('feed.alert.missingData.title'), text: t('feed.alert.missingData.text') });
  }
  if (showPeriodAlert) {
    items.push({ id: 'periodAlert', tone: 'signal', icon: 'bell',
      title: toNext === 0 ? t('feed.alert.periodAlert.title.today')
        : toNext === 1 ? t('feed.alert.periodAlert.title.tomorrow')
        : t('feed.alert.periodAlert.title.inDays', { days: toNext, count: toNext }),
      text: t('feed.alert.periodAlert.text') + personalizedPhaseSuffix('feed.alert.periodAlert.text.personalizedSuffix', a) });
  }
  if (showPmsAlert) {
    items.push({ id: 'pmsAlert', tone: 'info', icon: 'bell', title: t('feed.alert.pmsAlert.title'),
      text: t('feed.alert.pmsAlert.text', { days: toNext, count: toNext }) + personalizedPhaseSuffix('feed.alert.pmsAlert.text.personalizedSuffix', a) });
  }
  if (a.trackingGoal === 'prevent') {
    items.push({ id: 'preventWarning', tone: 'signal', icon: 'insight', title: t('feed.alert.preventWarning.title'),
      text: t('feed.alert.preventWarning.text') + (a.isHighlyIrregular ? t('feed.alert.preventWarning.text.irregularSuffix') : t('feed.alert.preventWarning.text.suffix')) });
  }
  if (a.possiblePregnancy) {
    // action/actionLabel added 2026-08-01 (option 2 of the pregnancy-gap fixes): this notification
    // used to be a dead-end informational nudge with no way to act on it. If a test confirms
    // pregnancy, she can now go straight from the notification to marking it in settings, which
    // immediately suspends predictions instead of continuing to project off pre-pregnancy data.
    // a.pregnancySignalWithIud escalates BOTH pregnancy alerts (see engine.js's own comment): with
    // an IUD in place this moves from "worth a test sometime" to "worth checking soon". The `warn`
    // tone is deliberate and is the only tone change in this function driven by contraception.
    items.push({ id: 'possiblePregnancy', tone: a.pregnancySignalWithIud ? 'warn' : 'info', icon: 'insight', title: t('feed.alert.possiblePregnancy.title'), text: t('feed.alert.possiblePregnancy.text', { days: a.daysSinceShift, count: a.daysSinceShift }) + (a.pregnancySignalWithIud ? ' ' + t('feed.alert.iudPregnancy.suffix') : '') + ' ' + t('feed.alert.possiblePregnancy.warningSuffix'), action: 'openPregnancySettings', actionLabel: t('feed.alert.possiblePregnancy.actionLabel') });
  }
  const longCycleCard = longCycleCardFor(a);
  if (longCycleCard) items.push(longCycleCard);
  // A pregnancy-test prompt the other notes cannot give (2026-12-23, E9). Its push names nothing (bellPush.js).
  if (a.missedDoseNoBleedNote) {
    items.push({ id: 'missedDoseNoBleed', tone: 'info', icon: 'insight', title: t('feed.alert.missedDoseNoBleed.title'),
      text: t('feed.alert.missedDoseNoBleed.text') + ' ' + t('feed.alert.possiblePregnancy.warningSuffix'),
      action: 'openPregnancySettings', actionLabel: t('feed.alert.unusuallyLongCycle.actionLabel') });
  }
  // A bleed after a year or more without one (engine.js's bleedAfterLongGapFor, 2026-12-22). Its push
  // names nothing, like noPeriodLong's. When she did not log through the gap the card asks before it advises.
  if (a.bleedAfterLongGap) {
    items.push({ id: 'bleedAfterLongGap', tone: 'info', icon: 'insight', title: t('feed.alert.bleedAfterLongGap.title'),
      text: a.bleedAfterLongGap.loggedThroughout ? t('feed.alert.bleedAfterLongGap.text') : t('feed.alert.bleedAfterLongGap.textAsk') });
  }
  if (a.lowAdherence && a.trackingGoal !== 'track') {
    items.push({ id: 'lowAdherence', tone: 'info', icon: 'insight', title: t('feed.alert.lowAdherence.title'), text: t('feed.alert.lowAdherence.text', { days: a.bbtLoggedThisCycle, count: a.bbtLoggedThisCycle }) });
  }
  if (a.contraception) {
    items.push({ id: 'contraception', tone: 'signal', icon: 'insight', title: t('feed.alert.contraception.title'), text: t('feed.alert.contraception.text') });
  }
  // Its text tells her to take her temperature every morning. 2026-10-02: only for the goals that
  // use it (conceive/prevent — the same gate as the bbt_action nudge and lowAdherence), and never
  // once her period has been absent ~3 months, where it promised a period "from about <date>".
  if (!a.contraception && !a.predictionsSuspended && !a.noPeriodNote && !longGapHoldsPrediction(a) && (a.trackingGoal || 'track') !== 'track'
      && a.predictionPending && a.cycleDay > a.periodLength) {
    items.push({ id: 'predictionPending', tone: 'signal', icon: 'insight', title: t('feed.alert.predictionPending.title'), text: t('feed.alert.predictionPending.text', { date: fmtJ(a.predictionEarliest) }) });
  }
  // measuredIrregularity: her onboarding answer alone is not "your cycle pattern is very irregular"
  // (2026-12-16). The prevent warning above keeps the raw flag on purpose — there her own report is
  // reason enough to warn, and that warning only errs toward caution.
  if (measuredIrregularity(a)) {
    if (a.developmentallyNormal) {
      items.push({ id: 'highlyIrregular', tone: 'info', icon: 'insight', title: t('feed.alert.highlyIrregular.developmental.title'), text: t('feed.alert.highlyIrregular.developmental.text') });
    } else {
      // Short or long but steady cycles are frequent / infrequent, not variable (2026-10-04, cases 23-24).
      const keys = BAND_ALERT_KEYS[a.cycleLengthBand] || BAND_ALERT_KEYS.variable;
      items.push({ id: 'highlyIrregular', tone: 'signal', icon: 'insight', title: t(keys.title), text: t(keys.text) });
    }
  }
  if (visitDue) {
    // The visit reminder now carries the report with it (2026-09-21). It used to say "it's
    // probably time for a check-up" and offer nothing — the one document written for that exact
    // appointment sat three taps away behind a Data-tab row, and the reminder never mentioned it.
    //
    // No sw.js change was needed for the push half: since 2026-09-20 every notification that is
    // not the backup nudge lands on the notifications tab, which is where THIS card renders. The
    // chain was already complete; the card simply had no button on it.
    //
    // Gated on `a.hasData`: offering a cycle report to someone who has logged no cycles produces
    // a page of dashes and reads as the app being broken. The reminder itself still fires — the
    // check-up advice does not depend on having data.
    const item = { id: 'doctorVisit', tone: 'info', icon: 'insight', title: t('feed.alert.doctorVisit.title'), text: t('feed.alert.doctorVisit.text') };
    if (a.hasData) {
      item.action = 'openReport';
      item.actionLabel = t('feed.alert.doctorVisit.actionLabel');
    }
    items.push(item);
  }
  // Fertile-window alert — same clinically-reviewed body text as notifEngine.check's
  // 'ovulation_alert' push, but shown for the WHOLE window rather than only its first day,
  // matching how showPmsAlert already persists for the whole PMS phase.
  //
  // ⚠️ Until 2026-09-25 this was gated on `a.phase === 'ovulation'`, which the engine can never
  // return in practice: without a confirmed shift the phase is 'follicular', and a shift is only
  // confirmed on the 3rd high temperature (about ovulation + 3), two days after the confirmed
  // window has already closed (fertileEnd = ovulation + 1). Measured on BBT+mucus, mucus-only,
  // LH-only and nothing-logged cycles: not one day reached 'ovulation'. So this alert never showed.
  // It now reads the WINDOW (currentFertileWindow, the same one the calendar paints — held open
  // while her logged signs say fertile and no shift has confirmed it) and leaves `phase` alone:
  // the 'ovulation' phase copy says the egg HAS been released, which is not known in these days.
  //
  // Two gates the old condition never needed, because it never fired (now forecast.js fertilityPromptApplies):
  //  · hormonal contraception — "the chance of pregnancy is at its highest" is false for her,
  //    unless a missed dose or emergency contraception re-opened the risk (fertilityClaimApplies);
  //  · a developmentally-normal adolescent with goal «شناخت بدن» — an unprompted fertility claim,
  //    on a calendar estimate that is least reliable in exactly this cohort. Her own goal choice
  //    (prevent/conceive) lifts it.
  // !a.injectableLate (2026-10-04, case 25): the late-injection alert carries the pregnancy risk; a
  // calendar fertile window built on a depot method's bleeding pattern is not a real window.
  //
  // 2026-10-08: the card says "the chance of pregnancy is higher than on the rest of the cycle's days",
  // which is a claim about the LIKELY days only. On the dashed tail of a conservative window (ovulation
  // unconfirmed, she is avoiding pregnancy — forecast.js currentFertileWindow) that claim is false on
  // day 28, so the tail gets its own card: the days are still treated as high-risk because nothing has
  // confirmed ovulation, and a morning temperature is what confirms it. Same gates for both cards.
  const fertileKind = (!a.predictionsSuspended && !a.noPeriodNote && fertilityPromptApplies(a)) ? fertileDayKind(a, today) : null;
  if (fertileKind === 'likely') {
    // On a short cycle's period day the window can open while she bleeds (2026-12-05): say so that day.
    const text = t(fertileAlertTextKey(a, today));
    items.push({ id: 'fertileAlert', tone: 'info', icon: 'bell', title: t('feed.alert.fertileAlert.title'), text });
  } else if (fertileKind === 'unconfirmed') {
    // A window held open for a temperature shift (2026-11-15) has no logged signs behind it, so the
    // card must not say she logged them.
    const signsLogged = currentFertileWindow(a)?.basis === 'signs';
    items.push({ id: 'fertileUnconfirmed', tone: 'info', icon: 'bell', title: t('feed.alert.fertileUnconfirmed.title'),
      text: signsLogged ? t('feed.alert.fertileUnconfirmed.text') : t('feed.alert.fertileUnconfirmed.textNoSigns') });
  }
  // Daily-log reminder — mirrors notifEngine.check's 'daily_log' push condition exactly
  // (not logged yet today + past her dailyLog hour), so the in-app copy agrees with what the push would say.
  // hasLoggedDay(), not a bare flow!=null check — see that function's own comment (engine.js) for
  // the bug this fixes: a symptothermal user logging BBT/mucus daily but no flow was told every
  // evening she'd logged nothing (2026-08-18).
  const loggedToday = hasLoggedDay(days[today]);
  if (!loggedToday && new Date().getHours() >= hours.dailyLog) {
    items.push({ id: 'dailyLogAlert', tone: 'info', icon: 'note', title: t('feed.alert.dailyLogAlert.title'), text: t('feed.alert.dailyLogAlert.text') });
  }
  // Backup nudge — mirrors notifEngine.check's 'backup_nudge' push condition exactly
  // (has data, past her `from` hour, and either never exported or ≥60 days since the last export). Body
  // text comes from the shared backupNudgeBody() helper (notifications.js, localized via t()).
  {
    const hasAnyData = a.hasData || Object.keys(days).length > 0;
    const dayMs = 86400000;
    const staleDays = lastExport ? Math.floor((Date.now() - lastExport) / dayMs) : null;
    if (hasAnyData && new Date().getHours() >= hours.from && (staleDays === null || staleDays >= 60)) {
      items.push({
        id: 'backupNudgeAlert',
        tone: 'info',
        icon: 'bell',
        title: t('feed.alert.backupNudgeAlert.title'),
        text: backupNudgeBody(staleDays),
        action: 'openBackup',
        actionLabel: t('feed.alert.backupNudgeAlert.actionLabel')
      });
    }
  }
  return items;
}

// Everything the notification center shows for *today*, in priority order: alert items first
// (urgent/warning), then the educational daily feed (tone 'plain' → outlined cards). Each item
// gets a stable per-day key so read state persists across re-derivations within the same day.
// Mirrors the old Today-tab gate: nothing is generated before the first period is logged.
// `settings`/`lastExport` (2026-07-18) are only needed for the dailyQuote gate and the
// backup-nudge staleness check respectively — see the comments above each call site.
// `extraItems` — items built by callers from state feed.js does not own, placed between the alerts
// and the educational feed. Today that is App.jsx's profile proposals (2026-08-16,
// PROFILE_ONBOARDING_SPEC.md §10) and the breast self-check item below (2026-09-26). Passed IN
// rather than imported so feed.js keeps no dependency on profileControls.js, and callers that have
// neither (src/sw.js's background check reads the raw stored blob) simply omit it.
function notifItemsForToday(a, days, today, visitDue, calSystem, settings, lastExport, extraItems = []) {
  if (!a.hasData) return [];
  const alerts = generateAlertItems(a, days, today, visitDue, calSystem, lastExport, reminderHours(settings));
  const feed = generateDailyFeed(a, days, today, settings).map(f => ({ ...f, tone: 'plain' }));
  return [...alerts, ...extraItems, ...feed].map(it => ({ ...it, key: `${today}:${it.id}` }));
}

// Breast self-check item (2026-09-26) — the in-app half of the reminder. The push fires ONCE per
// window (breastCheckAlertStep); this item stays in the notification center every day of the window
// until she records a check, because a list she opens herself is not nagging.
// Built only when she switched the reminder on, never for a developmentally-normal adolescent (the
// same suppression as the push), and never under decoy: it is an unprompted surface.
function breastCheckFeedItem(schedule, { enabled, adolescent, isDecoy }) {
  if (!enabled || adolescent || isDecoy || !schedule || schedule.state !== 'due') return null;
  return {
    id: 'breastCheck',
    tone: 'info',
    icon: 'bell',
    title: t('feed.alert.breastCheck.title'),
    text: schedule.mode === 'cycle' ? t('feed.alert.breastCheck.textCycle') : t('feed.alert.breastCheck.textMonthly'),
    action: 'openBreastCheck',
    actionLabel: t('feed.alert.breastCheck.actionLabel'),
  };
}

// Standing alerts (2026-10-14). Read state is keyed per DAY, so an alert whose condition lasts for
// months came back as a new, unread card every morning: a pill user ticked «تشخیص تخمک‌گذاری متوقف
// شده» daily, and someone who had stopped temping ticked the same low-adherence card for weeks. These
// are informational, so once she has read one, the same card (same id AND same title, so a
// different irregularity band still counts as new) stays read for STANDING_REARM_DAYS. Deliberately
// NOT on the list: preventWarning, missingData, injectableLate, possiblePregnancy and every
// pregnancy item — safety reminders keep their daily cadence.
// The last two (2026-12-23) can stay true for weeks or months: a conservative window now covers every day not known
// to be infertile, and missedDoseNoBleed lasts until she bleeds. The long-cycle cards carry danger signs: daily.
const STANDING_NOTIF_IDS = Object.freeze(['contraception', 'highlyIrregular', 'lowAdherence', 'backupNudgeAlert',
  'fertileUnconfirmed', 'missedDoseNoBleed']);
const STANDING_REARM_DAYS = 7;
function isNotifRead(item, notifRead) {
  const read = notifRead || {};
  if (read[item.key]) return true;
  if (!STANDING_NOTIF_IDS.includes(item.id)) return false;
  const day = item.key.slice(0, 10);
  return Object.entries(read).some(([k, e]) => k.endsWith(':' + item.id) && e && e.title === item.title
    && diff(k.slice(0, 10), day) >= 0 && diff(k.slice(0, 10), day) < STANDING_REARM_DAYS);
}

export { generateDailyFeed, generateAlertItems, notifItemsForToday, breastCheckFeedItem, isNotifRead, STANDING_NOTIF_IDS, STANDING_REARM_DAYS };
