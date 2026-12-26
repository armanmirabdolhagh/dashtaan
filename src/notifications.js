// Notification engine — decides what to fire and when, wraps every notification behind the
// lock-screen content-exposure guard (`wrap`). Split out of components.jsx (2026-07-05) per
// AGENTS.md Principle 4 — this was one of the two heaviest non-component chunks living inside
// the ~2,430-line components.jsx (the other being generateDailyFeed, see feed.js). Pure logic +
// one side effect (showing/relaying the notification, de-duped via storage.js's IndexedDB-backed
// `store` — see fire()'s own comment); no JSX. Runs on both the main thread (App.jsx's hourly
// heartbeat) and inside the service worker (sw.js's periodic-sync background check).
import { diff, todayISO, toLocaleDigits } from './format.js';
import { getLocale, getDirection } from './locale-core.js';
import { t } from './i18n.js';
import { tName } from './nameCopy.js';
import { doctorVisitReminderDaysLeft, hasLoggedDay } from './engine.js';
import { dailyQuotes } from './content-core.js';
import { store } from './storage.js';
import { ACTION_CATALOG } from './daily-actions.js';
import { fertileAlertTextKey, fertilityClaimApplies, pmsClaimApplies, reminderDaysToNext } from './forecast.js';
import { bellPushStep, bellPushText, cardsToAnnounce } from './bellPush.js';
import { breastCheckSchedule, breastCheckAlertStep, sanitizeBreastChecks, BREAST_CHECK_ALERT_KEY, BREAST_CHECK_ALERT_HOURS } from './breastCheck/breastCheck.js';

// Deterministic per-day hash — same quote and same "random" hour all day (so re-running check()
// on the hourly heartbeat doesn't reroll), but different from day to day. No extra storage needed
// beyond fire()'s existing once-per-day guard.
function seededDailyHash(seedStr) {
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  return h;
}

// --- Her notification hours (2026-10-29, competitor review item 5) ---------------------------
// Three numbers in notifSettings, all optional: a setting she never touched reads as the default,
// so App.jsx and sw.js need no new default literal. Nothing fires outside [from, until), whatever
// wakes the check (the hourly heartbeat, Periodic Background Sync at any hour, a relay ping).
// The window never crosses midnight; 24 means no evening limit. The pickers only offer these
// values, and anything else stored (an older build, a hand-edited backup) reads as the default.
const REMINDER_FROM_OPTIONS = [6, 7, 8, 9, 10, 11, 12];
const REMINDER_UNTIL_OPTIONS = [20, 21, 22, 23, 24];
const DAILY_LOG_HOUR_OPTIONS = [17, 18, 19, 20, 21, 22, 23];
const REMINDER_HOUR_DEFAULTS = { from: 9, until: 22, dailyLog: 20 };

// {from, until, dailyLog}. dailyLog is pulled inside the window, or a reminder she set for 23:00
// with notifications ending at 22:00 would never fire at all.
function reminderHours(settings) {
  const pick = (value, options, fallback) => (options.includes(value) ? value : fallback);
  const from = pick(settings?.reminderFrom, REMINDER_FROM_OPTIONS, REMINDER_HOUR_DEFAULTS.from);
  const until = pick(settings?.reminderUntil, REMINDER_UNTIL_OPTIONS, REMINDER_HOUR_DEFAULTS.until);
  const dailyLog = Math.min(pick(settings?.dailyLogHour, DAILY_LOG_HOUR_OPTIONS, REMINDER_HOUR_DEFAULTS.dailyLog), until - 1);
  return { from, until, dailyLog };
}

// The daily quote's seeded hour, inside her window: `from` plus up to eleven hours, as before
// (09:00–20:00 at the defaults), never at or after `until`.
function dailyQuoteHour(seed, hours) {
  return hours.from + (seed % Math.max(1, Math.min(12, hours.until - hours.from)));
}

// «۲۰:۰۰» in her digits; 24 reads as 00:00.
function formatReminderHour(hour) {
  return toLocaleDigits(String(hour % 24).padStart(2, '0') + ':00');
}

// --- Personalized phase-entry alerts (added 2026-09-02, the maintainers' idea) -----------------------
// "Once a user has enough data, when we send a reminder that a new phase is starting, also tell
// her which symptoms she usually gets and what she can do about them." period_alert and pms_alert
// below already ARE that reminder (they already fire once on the day-1-of-phase trigger, gated by
// the existing settings.period/settings.pms toggles) — this does not add a new notification, it
// swaps in symptom-aware text for the existing two when the data supports it.
//
// ovulation_alert is deliberately NOT personalized. ovulation_pain is excluded from symptomPatterns
// (SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER), and the 'midcycle' verdict added 2026-11-23 is not an
// ovulation signal: its window is counted back from the next real period, its thresholds were chosen
// on synthetic users only, and its copy is unreviewed. Personalizing the alert from it would mean
// claiming more than the signal supports, which this codebase's provenance discipline (see
// the constants provenance record) treats as a real problem, not a shortcut. Left generic on
// purpose, not an oversight.
//
// PHASE_SYMPTOM_MIN_CYCLES=3 is a deliberately HIGHER bar than symptomPatterns' own >=2-cycle floor
// (engine.js) — the maintainers' explicit number. A push notification is read once, on a lock screen, with
// no room to hedge the way an Insights card can ("early pattern, still forming") — the extra cycle
// of evidence is the hedge.
const PHASE_SYMPTOM_MIN_CYCLES = 3;

// Every symptom id that can actually land in symptomPatterns' 'premenstrual' bucket (the union of
// symptoms.jsx's SYMPTOMS_PERIOD/SYMPTOMS_PMS catalogs, minus ids the classifier itself excludes),
// paired with its display-name key (already shipped, used by symptoms.jsx's chips) and a new short
// self-care tip key. A plain object with LITERAL string values on purpose, not `t('symptom.tip.'+id)`
// built at the call site — a dynamically-built key is invisible to test/i18n.test.js's static
// scanner (see messages.fa.js's own comment on symptoms.jsx's labelKey/descKey pattern for the
// precedent this follows).
const PHASE_SYMPTOM_COPY = {
  cramps:        { labelKey: 'symptom.label.cramps',        tipKey: 'symptom.tip.cramps' },
  bloating:      { labelKey: 'symptom.label.bloating',      tipKey: 'symptom.tip.bloating' },
  fatigue:       { labelKey: 'symptom.label.fatigue',       tipKey: 'symptom.tip.fatigue' },
  headache:      { labelKey: 'symptom.label.headache',      tipKey: 'symptom.tip.headache' },
  backache:      { labelKey: 'symptom.label.backache',      tipKey: 'symptom.tip.backache' },
  nausea:        { labelKey: 'symptom.label.nausea',        tipKey: 'symptom.tip.nausea' },
  breast_tender: { labelKey: 'symptom.label.breast_tender', tipKey: 'symptom.tip.breast_tender' },
  dyschezia:     { labelKey: 'symptom.label.dyschezia',     tipKey: 'symptom.tip.dyschezia' },
  dysuria:       { labelKey: 'symptom.label.dysuria',       tipKey: 'symptom.tip.dysuria' },
  mood_swings:   { labelKey: 'symptom.label.mood_swings',   tipKey: 'symptom.tip.mood_swings' },
  irritability:  { labelKey: 'symptom.label.irritability',  tipKey: 'symptom.tip.irritability' },
  anxiety:       { labelKey: 'symptom.label.anxiety',       tipKey: 'symptom.tip.anxiety' },
  depression:    { labelKey: 'symptom.label.depression',    tipKey: 'symptom.tip.depression' },
  food_craving:  { labelKey: 'symptom.label.food_craving',  tipKey: 'symptom.tip.food_craving' },
  insomnia:      { labelKey: 'symptom.label.insomnia',      tipKey: 'symptom.tip.insomnia' },
  acne:          { labelKey: 'symptom.label.acne',          tipKey: 'symptom.tip.acne' },
};

// Pure — the strongest guide-covered 'premenstrual' pattern with enough cycles behind it, or null.
// symptomPatterns is already sorted premenstrual-first, by cycles desc then premMean desc
// (engine.js), so the first match after filtering IS the top one; no re-sorting here. Exported for
// direct testing (see test/notifications.test.js) and reused by feed.js's in-app mirror of these
// same two alerts, same cross-import precedent as backupNudgeBody/seededDailyHash below.
//
// 🔴 Suppressed outright for `a.developmentallyNormal` users (added 2026-09-06, index task 26.4/item 4). This is the ONE choke point both consumers (this file's push and feed.js's
// `personalizedPhaseSuffix` in-app mirror) call through, so gating it here suppresses the forecast
// everywhere it would otherwise render — lock-screen push AND the Calendar tab's daily feed card,
// which the code deliberately keeps byte-identical to the push (see feed.js's own comment). The
// psychological citation is specific and load-bearing, not a generic "be gentle with teens" call:
// §4.3 quotes a study finding that "some users reported that their mood or pain levels changed
// according to app predictions, leading them to stop tracking" and names this exactly — "the
// phase-symptom push does precisely what the study describes" — a genuine suggestion effect, not
// mere annoyance. The base period_alert/pms_alert bleed-timing prediction is NOT touched: §4.3
// explicitly distinguishes "predictions of bleeding are useful" from "predictions of mood and
// symptoms are not the same thing" — only the personalized mood/symptom forecast half is gated, so
// a developmentally-normal user still gets a plain "your period starts tomorrow" alert, just never
// "...and you'll probably feel X". `symptomPatterns` itself (the engine signal) and any retrospective
// Insights-tab rendering of it are UNTOUCHED — this is a push/feed-forecast suppression only, same
// "detect but don't forecast/alarm via push, still visible if she goes looking" posture as the
// co-occurrence alert's own Insights-card-stays/push-stops split just below in check().
// The premenstrual patterns strong enough to name to her, strongest first (engine order). ONE gate
// for every place that names them, so the adolescent suppression above cannot be missed by a new
// consumer: the push, feed.js's in-app mirror and the PMS phase tooltip all come through here.
function namablePmsPatterns(a, minCycles) {
  if (!a || !Array.isArray(a.symptomPatterns) || a.developmentallyNormal) return [];
  return a.symptomPatterns.filter(p => p.pattern === 'premenstrual' && p.cycles >= minCycles);
}

function personalizedPhaseSymptom(a, minCycles = PHASE_SYMPTOM_MIN_CYCLES) {
  const match = namablePmsPatterns(a, minCycles).find(p => PHASE_SYMPTOM_COPY[p.id]);
  return match ? { id: match.id, cycles: match.cycles } : null;
}

// Her usual premenstrual symptoms for the PMS phase tooltip in Insights (2026-11-24, // placement: the explanation she opens herself, never a push). Up to USUAL_PMS_SYMPTOMS_MAX ids,
// same bar as the push (PHASE_SYMPTOM_MIN_CYCLES), but not limited to the guide-covered ids in
// PHASE_SYMPTOM_COPY: it names symptoms, it does not attach a tip to them.
const USUAL_PMS_SYMPTOMS_MAX = 3;
function usualPmsSymptomIds(a) {
  return namablePmsPatterns(a, PHASE_SYMPTOM_MIN_CYCLES).slice(0, USUAL_PMS_SYMPTOMS_MAX).map(p => p.id);
}

// {title, body} for a phase-entry alert — personalized when the data supports it, the pre-existing
// generic wording (moved verbatim into `genericBodyKey`) otherwise. Key strings are passed in as
// literal arguments AT EACH CALL SITE (not templated from a shared `kind` variable) specifically so
// they stay visible to the static i18n scanner — see PHASE_SYMPTOM_COPY's own comment for the same
// concern.
function phaseAlertCopy(titleKey, genericBodyKey, personalizedBodyKey, a) {
  const match = personalizedPhaseSymptom(a);
  if (match) {
    const copy = PHASE_SYMPTOM_COPY[match.id];
    return {
      title: t(titleKey),
      body: t(personalizedBodyKey, { symptom: t(copy.labelKey), tip: t(copy.tipKey) }),
    };
  }
  return { title: t(titleKey), body: t(genericBodyKey) };
}

// Backup-nudge body text — single source of truth, shared by notifEngine.check's own push below
// AND feed.js's in-app card (which deliberately mirrors this push's condition and wording exactly
// — see that file's own comment on backupNudgeAlert). BUG FIX (2026-08-10, test-user report): this
// used to be a literal "بیش از ۶۰ روز گذشته" (more than 60 days) string regardless of the ACTUAL
// staleDays already computed at the call site — so a user 90 or 200 days stale still only ever saw
// "60". staleDays is null specifically for "never exported a backup at all" (a different, clearer
// message than an inflated day count), otherwise it's the real elapsed day count via toLocaleDigits, same
// convention DataTab.jsx's own backup-age line already used correctly.
function backupNudgeBody(staleDays) {
  return staleDays === null
    ? t('feed.alert.backupNudgeAlert.text.never')
    : t('feed.alert.backupNudgeAlert.text.stale', { days: staleDays, count: staleDays });
}

// Stale-app data-loss warning (added 2026-08-22, real-user report: a Samsung phone wiped every bit
// of data after ~7 days of not opening the app — no force-stop, no corruption, just inactivity. See
// App.jsx's storagePersistDenied comment for the storage-eviction mechanism this is responding to.
// persist() denial-visibility helps for someone who IS opening the app periodically; it does
// nothing for someone who has already stopped. This is the other half: get her to open it again
// BEFORE the eviction window closes, not just warn her after the fact.
const STALE_APP_WARNING_DAYS = 5;
// CADENCE: day 5 and 7 of not opening the app, then weekly, and nothing after
// day 30. Until then it fired on EVERY background check from day 5 with no end, a year later still.
// Why it can stop: if the phone does clear the app, it clears this worker too, so a warning still
// firing after a month means the data survived; and a woman who stopped tracking on purpose (a
// pregnancy, menopause, a break) should not be pinged daily forever by an app some users need to
// keep unremarkable. Stateless on purpose, like the backup nudge's day count: the days since her last
// open ARE the episode, and opening the app starts a new one. A background check that misses a send
// day skips that ping rather than catching up.
const STALE_APP_SEND_DAYS = [STALE_APP_WARNING_DAYS, 7, 14, 21, 28];
function staleAppWarningDue(staleDays) {
  return STALE_APP_SEND_DAYS.includes(staleDays);
}
// ⚠️ Known limitation, stated rather than hidden: this alert can ONLY reach her through the same
// background-wake paths every other notification here uses — Periodic Background Sync (browser-
// opportunistic, Chrome/Edge Android only, tied to the very site-engagement signal that's dropping
// during the inactivity this alert exists to catch) or the opt-in push relay (server-triggered,
// not engagement-gated — the one channel actually reliable for this specific job, but off by
// default). Enabling this notification type by default does not guarantee it fires; it only
// guarantees it TRIES on every path this app already has. Documented, not solved here — solving it
// for real would mean defaulting the push relay on for this purpose specifically, a privacy-
// posture change bigger than this fix, left for a separate decision.
//
// COPY REWRITTEN 2026-08-23 ("the copy is very bad"). The first version was one sentence
// carrying the day count, the mechanism AND the instruction, and three things were wrong with it:
//   • It ended with «همین الان یک بار برنامه رو باز کن» — an instruction to do the thing that
//     tapping the notification ALREADY does. The one action available on this surface is a tap, so
//     telling her to go find the app is both redundant and more work than the real fix.
//   • The day count sat in the body while the title said the vaguer «چند روزه». The count belongs
//     in the title (that is the fact), the mechanism in the body (that is the explanation) — the
//     old split said the same thing twice and explained once.
//   • «بعضی گوشی‌ها … خودشون پاک می‌کنن» names a scary outcome with no agent and no remedy. It now
//     names the phone as the actor, and immediately says what makes it stop.
// Deliberately still DIRECT about data loss — this is a technical warning, not clinical copy, and
// softening it past the point where she understands the risk would defeat the notification.
// Unreviewed Persian, same native-speaker bar as everything on AGENTS.md's clinical-copy list.
function staleAppWarningTitle(staleDays) {
  return t('notif.staleAppWarning.title', { days: staleDays, count: staleDays });
}
function staleAppWarningBody() {
  return t('notif.staleAppWarning.body');
}

const notifEngine = {
  // Once-per-day de-dupe lives in IndexedDB (via storage.js's `store`, its own 'notifFired' key)
  // instead of localStorage. Two independent call sites now run check(): the foreground hourly
  // heartbeat (App.jsx, main thread — unchanged) and, as of 2026-08-06, a background
  // Periodic-Background-Sync check (sw.js, service-worker thread — see sw.js's own comment for
  // why that was added: notifications previously only ever fired once the app was reopened,
  // since setInterval only runs while the page is alive). localStorage isn't reachable from a
  // service worker at all, and giving each thread its own de-dupe store would risk a duplicate
  // notification on any day both paths happen to run. fire() itself branches on where it's
  // executing: inside the service worker it shows the notification directly via
  // self.registration.showNotification; on the main thread it still hands off to the active SW
  // via postMessage, exactly as before.
  fire: async (id, title, body) => {
    const todayIso = todayISO();
    const fired = (await store.get('notifFired')) || {};
    if (fired[id] === todayIso) return; // already shown today, from either thread

    const locale = getLocale();
    const payload = {
      title,
      options: {
        body,
        icon: '/icon-192x192.png',
        badge: '/badge-96x96.png',
        tag: id,
        dir: getDirection(locale),
        lang: locale
      }
    };

    let shown = false;
    if (!shown && typeof self !== 'undefined' && self.registration && self.registration.showNotification) {
      // Running inside the service worker itself (background periodic-sync check).
      await self.registration.showNotification(payload.title, payload.options);
      shown = true;
    } else if (!shown && typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller) {
      // Running on the main thread (foreground heartbeat) — hand off to the active SW, as before.
      navigator.serviceWorker.controller.postMessage({ type: 'LOCAL_PUSH', payload });
      shown = true;
    }
    if (shown) await store.set({ ...fired, [id]: todayIso }, 'notifFired');
  },

  check: async (a, days, settings, doctorVisits, lastExport, lastOpenedAt, habitNudgeCandidateId = null, twinGraceModeActive = false, breastChecks = [], profileName = '', bell = null) => {
    // Permission gate — main thread only. `Notification.permission` is reliable when read from a
    // normal tab, but is NOT reliably exposed inside a service worker's global scope across
    // engines: Firefox in particular doesn't expose `Notification` in SW scope at all
    // (`'Notification' in self` is false there), even though `self.registration.showNotification()`
    // itself works fine in a Firefox service worker. Gating unconditionally on this check silently
    // blocked every background notification on exactly the browsers the push relay exists to reach
    // (see sw.js's own comment on why it was built) — found 2026-08-08 after 6 test devices got a
    // confirmed-delivered push (server-side sent:6, errors:0) but showed nothing.
    // A service worker cannot receive a push event at all without notification permission already
    // having been granted on the main thread at subscribe time (see pushRelay.js), so re-checking
    // permission from inside the SW is both unreliable AND redundant — skip it there and let
    // fire()'s own `self.registration.showNotification` call be the real signal. `typeof window
    // === 'undefined'` is the standard, reliable way to detect "running inside a worker" (a normal
    // tab always has `window`; a service worker never does).
    const inServiceWorker = typeof window === 'undefined';
    if (!inServiceWorker && (!('Notification' in self) || Notification.permission !== 'granted')) return;
    const todayIso = todayISO();
    const now = new Date();
    // Her hours (2026-10-29): outside [from, until) nothing at all fires, so a background wake-up
    // at 03:00 cannot light the screen. Until then the co-occurrence, habit and stale-app pushes had
    // no hour gate. A push held overnight is re-evaluated by the first check after `from`.
    const hours = reminderHours(settings);
    const hour = now.getHours();
    if (hour < hours.from || hour >= hours.until) return;
    // Date-anchored alerts (period, PMS, fertile window, annual visit) wait for the morning (users'
    // report 2026-10-05): her `from` hour, 09:00 unless she changed it. The push relay's first daily
    // wake-up is ~09:15 Iran (push-relay/wrangler.toml); a later wake-up still delivers one the
    // morning run missed (fire() de-dupes per day).
    const isMorningOrLater = hour >= hours.from;

    // Lock-screen content-exposure guard: when settings.hideContent is on (the default, including
    // for existing users via the merge-default in App.jsx), every notification below shows a
    // generic title/body instead of the specific one, so a phone's lock-screen preview can't
    // reveal period/PMS/fertility/quote content to anyone who glances at the screen. This applies
    // retroactively to the pre-existing period/PMS/ovulation/dailyLog/doctorVisit notifications,
    // not just the new dailyQuote one — see AGENTS.md for why.
    const wrap = (specificTitle, specificBody) => settings.hideContent
      ? { title: t('notif.hideContent.title'), body: t('notif.hideContent.body') }
      : { title: specificTitle, body: specificBody };

    // 1. Daily Log Reminder (fires if nothing is logged by her dailyLog hour, 20:00 by default). Was `flow != null` alone —
    // see hasLoggedDay()'s own comment (engine.js) for the bug that caused: a symptothermal user
    // logging BBT/mucus daily but no flow (correctly, since it's not a period day) got told every
    // evening that she'd "logged nothing" (2026-08-18).
    const loggedToday = hasLoggedDay(days[todayIso]);
    if (settings.dailyLog && !loggedToday && hour >= hours.dailyLog) {
      const { title, body } = wrap(t('feed.alert.dailyLogAlert.title'),
        tName('feed.alert.dailyLogAlert.text.named', 'feed.alert.dailyLogAlert.text', profileName));
      await notifEngine.fire('daily_log', title, body);
    }

    // 2. Period Prediction Alert (Fires 1 day before predicted start)
    // Guarded on !a.predictionsSuspended (added 2026-08-01, retroactive fix): a.daysToNext is still
    // computed off pre-pregnancy/pre-postpartum cycleLength during that window, so without this
    // guard it can coincidentally land on 1 and push "your period starts tomorrow" to someone who
    // is currently pregnant or in postpartum recovery. Same fix applied to alerts 3 and 4 below.
    // !a.predictionPending added 2026-08-18: feed.js's periodAlert/pmsAlert (the in-app mirror of
    // these same two pushes) have always excluded predictionPending, but the pushes here never did
    // — a drift between two independently hand-duplicated conditions, same shape as the daily_log
    // bug fixed the same day. LOAD-BEARING since 2026-10-14: the engine's pending floor moved from
    // today+2 to today, so daysToNext CAN now be 1 while pending (the day before the calendar
    // estimate). Without this guard a "period tomorrow" push would fire off an unconfirmed guess.
    // !a.noPeriodNote (2026-10-02): no period/PMS/fertile push once her period has been absent ~3
    // months — the dates are calendar artefacts by then (feed.js carries the same gate).
    // periodDateApplies (2026-10-04): no "period tomorrow" on the contraceptive injection.
    // reminderDaysToNext (2026-12-23, E2) replaces the bare !predictionPending: a steady calendar names a day too, so a
    // woman who logs only her periods gets the reminder she switched on. An unsteady one still gets no date.
    const toNext = reminderDaysToNext(a, todayIso);
    if (isMorningOrLater && settings.period && !a.predictionsSuspended && !a.noPeriodNote && toNext === 1) {
      // Her name goes on the generic wording only; the personalized one already carries her pattern.
      const { title: specificTitle, body: specificBody } = personalizedPhaseSymptom(a)
        ? phaseAlertCopy('notif.periodAlert.title', 'notif.periodAlert.body.generic', 'notif.periodAlert.body.personalized', a)
        : { title: t('notif.periodAlert.title'),
            body: tName('notif.periodAlert.body.generic.named', 'notif.periodAlert.body.generic', profileName) };
      const { title, body } = wrap(specificTitle, specificBody);
      await notifEngine.fire('period_alert', title, body);
    }
    // 2b. Same gates, on the predicted day itself (users' report 2026-10-05: the heads-up the day
    // before was the only ping). Its own fire() key so the two never de-dupe each other.
    if (isMorningOrLater && settings.period && !a.predictionsSuspended && !a.noPeriodNote && toNext === 0) {
      const { title, body } = wrap(t('notif.periodAlert.title'),
        tName('notif.periodAlert.body.today.named', 'notif.periodAlert.body.today', profileName));
      await notifEngine.fire('period_today', title, body);
    }

    // 3. PMS Window Alert (Fires precisely on Day 1 of the calculated PMS window)
    // !a.predictionPending added 2026-08-18 (see period_alert's comment just above for the full
    // reasoning) -- REACHABLE here, unlike period_alert: a.pmsDays is clamp(3,7,...), always >= 2,
    // and daysToNext is >= 2 (never exactly 1) for the whole time predictionPending is true, so
    // daysToNext could legitimately equal pmsDays while ovulation is still unconfirmed. Without this
    // guard the push could announce "you've entered PMS" off a soft calendar-only guess, the exact
    // case feed.js's pmsAlert already excludes.
    // pmsClaimApplies (2026-10-03): no "PMS starts" push on a hormonal method or in an unusually long
    // cycle either (forecast.js; the in-app card uses claimablePhase).
    if (isMorningOrLater && settings.pms && pmsClaimApplies(a) && toNext === a.pmsDays) {
      const { title: specificTitle, body: specificBody } = phaseAlertCopy(
        'notif.pmsAlert.title', 'notif.pmsAlert.body.generic', 'notif.pmsAlert.body.personalized', a);
      const { title, body } = wrap(specificTitle, specificBody);
      await notifEngine.fire('pms_alert', title, body);
    }

    // 4. Ovulation/Fertility Alert (Fires on the first day of the fertile window)
    // Not on an intact hormonal method (2026-09-25): the body says the chance of pregnancy is at its
    // highest, which is false for her. Same gate as feed.js's card — see fertilityClaimApplies.
    if (isMorningOrLater && settings.ovulation && !a.predictionsSuspended && !a.noPeriodNote && fertilityClaimApplies(a) && !a.injectableLate
        && diff(todayIso, a.fertileStart) === 0) {
      // A short cycle's window can open on a period day (2026-12-05): the body says so that day.
      const fertileBody = t(fertileAlertTextKey(a, todayIso));
      const { title, body } = wrap(t('notif.fertilityAlert.title'), fertileBody);
      await notifEngine.fire('ovulation_alert', title, body);
    }

    // 5. Annual doctor-visit reminder. Same pure rule as the Today banner (doctorVisitDue) —
    // only fires once a visit has actually been logged, and only when the most recent one is
    // past the ~annual buffer. fire()'s once-per-day de-dupe (see fire()'s own comment) keeps it
    // from repeating.
    // Since 2026-10-05 it follows doctorVisitReminderDaysLeft's schedule (30/7/5/3 days ahead and
    // the day itself) instead of pinging daily once the visit was overdue.
    const visitDaysLeft = isMorningOrLater && settings.doctorVisit ? doctorVisitReminderDaysLeft(doctorVisits, todayIso) : null;
    if (visitDaysLeft !== null) {
      const specificBody = visitDaysLeft === 0
        ? t('notif.doctorVisit.body.today')
        : t('notif.doctorVisit.body.soon', { days: visitDaysLeft, count: visitDaysLeft });
      const { title, body } = wrap(t('notif.doctorVisit.title'), specificBody);
      await notifEngine.fire('doctor_visit', title, body);
    }

    // 6. Backup nudge — after her `from` hour, when the user has data but hasn't exported a backup in ≥60
    // days (or has never exported one). `lastExport` is a ms timestamp or null. Opt-out, default
    // on — data loss on this target demographic (Android WebView cleaner / phone reset) is real,
    // and the users least likely to remember manual backups need the nudge most.
    // CADENCE: day 0, 3 and 7 of an episode, then weekly — see
    // backupNudgeStep. Until then it fired EVERY day with no end for anyone who never exported
    // (reproduced: 90 fires in 90 simulated days), a daily lock-screen ping from an app some users
    // need to keep unremarkable. The in-app alert card is unaffected; only the push is paced.
    if (settings.backupNudge && hour >= hours.from) {
      const hasData = a.hasData || Object.keys(days).length > 0;
      const dayMs = 86400000;
      const staleDays = lastExport ? Math.floor((Date.now() - lastExport) / dayMs) : null;
      const needsNudge = hasData && (staleDays === null || staleDays >= 60);
      if (needsNudge) {
        const state = (await store.get(BACKUP_NUDGE_KEY)) || null;
        const next = backupNudgeStep(state, lastExport, todayIso);
        if (next.write) await store.set(next.state, BACKUP_NUDGE_KEY);
        if (next.fire) {
          const { title, body } = wrap(t('feed.alert.backupNudgeAlert.title'), backupNudgeBody(staleDays));
          await notifEngine.fire('backup_nudge', title, body);
        }
      }
    }

    // 7. Daily quote ("fortune cookie") — opt-in, off by default. One quote per day, picked
    // deterministically from `todayIso` (so it doesn't change if check() reruns on the hourly
    // heartbeat), shown at a deterministic-but-varying hour between 09:00–20:00 (also seeded from
    // the date) so it doesn't fire at the same clock time every day. Always goes through `wrap`
    // like every other notification above — with hideContent on (the default) the lock screen
    // shows the same generic "دشتان" text as any other reminder, not the quote itself.
    if (settings.dailyQuote) {
      const seed = seededDailyHash(todayIso);
      const quotes = dailyQuotes();
      const quote = quotes[seed % quotes.length];
      if (hour >= dailyQuoteHour(seed, hours)) {
        const { title, body } = wrap(t('notif.dailyQuote.title'), quote);
        await notifEngine.fire('daily_quote', title, body);
      }
    }

    // 8. Stale-app data-loss warning — opt-out, default ON (unlike backupNudge and dailyQuote):
    // this isn't a convenience reminder, it's trying to prevent the specific failure mode that
    // prompted it. `lastOpenedAt` absent/0 means the field predates this feature or genuinely
    // hasn't been stamped yet — deliberately NOT treated as "infinitely stale" (that would fire a
    // false alarm for every existing user's first background check after this ships); it only
    // fires once a REAL timestamp is on record and it's actually >= STALE_APP_WARNING_DAYS old.
    // Gated on hasData (like backupNudge) — no point warning someone who has nothing to lose yet.
    //
    // FOREGROUND SUPPRESSION (added 2026-08-23, the second half of the "it always shows on
    // Android" fix): this is the ONE notification in this file whose precondition is falsified by
    // the very act of checking it from the main thread. If `check()` is running outside the
    // service worker, the app is open — she is looking at it — so "you haven't opened Dashtan in
    // N days" is false by construction, whatever the stored timestamp says. The stale timestamp
    // that made it fire was App.jsx's missing setState (fixed there, see that comment), but even
    // with a correct timestamp there is an unavoidable race on open: the stamping effect's
    // setState hasn't reached `notifRef` yet when the heartbeat's immediate `check()` runs, so the
    // first call of every session still reads the pre-open value. Gating on the thread removes the
    // whole class rather than racing it. Every other notification here is legitimately foreground-
    // relevant; this one is not.
    if (settings.staleAppWarning && lastOpenedAt && inServiceWorker) {
      const hasData = a.hasData || Object.keys(days).length > 0;
      const staleDays = Math.floor((Date.now() - lastOpenedAt) / 86400000);
      if (hasData && staleAppWarningDue(staleDays)) {
        const { title, body } = wrap(staleAppWarningTitle(staleDays), staleAppWarningBody());
        await notifEngine.fire('stale_app_warning', title, body);
      }
    }

    // 9. Clinical co-occurrence (added 2026-08-30). The one notification in this file that reports
    // a CLINICAL observation rather than a date, a reminder or a housekeeping warning — so it is
    // the one with the strongest reason to be careful, and it is opt-out-able on its own toggle.
    //
    // It says only that several independent patterns recurred together. No condition, no
    // probability — see engine.js's clinicalCoOccurrence comment for why that boundary is a
    // correctness requirement and not just a tone preference.
    //
    // WHY IT REPEATS AT ALL, AND WHY IT STOPS. A single ping is easy to miss and this is the
    // highest-value thing the app can tell her; a daily ping is worse than useless, because
    // "several patterns recurred, see a doctor" repeated every morning to someone who cannot get
    // an appointment this week is habituating — by day five it is wallpaper, and it has taught her
    // to dismiss the one alert that mattered. So: day 0, day 3, day 7, then silence. The Insights
    // card stays; the nagging does not.
    //
    // AND WHY IT NEEDS AN EXPLICIT ACK. "Until it resolves" is NOT OBSERVABLE here: symptoms stop
    // being logged, they are never logged as absent, so a user who drifts off daily logging is
    // indistinguishable from one whose patterns cleared. Without an ack the alert would run
    // forever for exactly the people least engaged with the app. Acknowledging the Insights card
    // is what stops it (App.jsx's onAckCoOccurrence) — the card is where the content lives, this
    // is only the ping that sends her to it.
    //
    // 🔴 Suppressed outright for `a.developmentallyNormal` users (added 2026-09-06, index task 26.4/item 4: "an unprompted lock-screen message
    // telling a 14-year-old that several things are wrong is the 'content detrimental to wellbeing'
    // case the Children's Code names." Pass 3 of that doc found two textbook-benign findings —
    // moderate cramps plus recurring vaginal itching — already clear CO_OCCURRENCE_MIN_AXES=2 for
    // this cohort, which is exactly the false-alarm failure mode `clinicalCoOccurrence`'s own
    // engine.js comment warns about generally. This is a PUSH suppression only: `a.clinicalCoOccurrence`
    // is still computed and the Insights card built from it still renders for a developmentally-
    // normal user who goes looking — only the unprompted lock-screen ping is gated, same
    // "card stays, nagging does not" split this notification already applies to everyone via
    // CO_OCCURRENCE_SEND_DAYS above. `coOccurrenceAlertStep`/its cadence state are deliberately left
    // untouched here (not called at all while suppressed) rather than gated inside — if she later
    // ages out of `developmentallyNormal` (the 3-year-post-menarche window per task 27, or
    // `cycleStage` no longer 'new') with the pattern still present, it is treated as a fresh episode
    // and pings once, which is correct: she has never actually seen this alert before.
    if (settings.coOccurrence && a.clinicalCoOccurrence && !a.developmentallyNormal) {
      const state = (await store.get(CO_OCCURRENCE_KEY)) || null;
      const next = coOccurrenceAlertStep(state, a.clinicalCoOccurrence, todayIso);
      if (next.write) await store.set(next.state, CO_OCCURRENCE_KEY);
      if (next.fire) {
        const { title, body } = wrap(t('notif.coOccurrence.title'),
          t('notif.coOccurrence.body', { count: a.clinicalCoOccurrence.count }));
        await notifEngine.fire('co_occurrence', title, body);
      }
    }

    // 10. Habit nudge (added 2026-09-21, Digital Twin plan Section 6). A gentle, self-terminating
    // invitation back to a micro-habit she used to do and has recently stopped (App.jsx computes
    // habitNudgeCandidateId from digital-twin.js's pickHabitNudgeCandidate, which already requires
    // >=3 consecutive misses AND at least one prior completion — see that function's own comment;
    // this file trusts that gate rather than re-deriving it).
    //
    // NO-GUILT COPY IS THE BASELINE FOR EVERY USER, NOT ONLY GRACE MODE (the maintainers' explicit
    // instruction on the implementation plan doc). notif.habitNudge.body is phrased as an open
    // invitation ("X is there whenever you want it") and must NEVER be reworded to reference
    // non-completion ("you haven't done X", "you're behind on X") — that framing contradicts the
    // zero-guilt design everywhere in this app, not only when Grace Mode happens to be on.
    //
    // Grace Mode goes further on top of that baseline: while twinGraceModeActive is true this
    // notification is suppressed OUTRIGHT, not merely softened — Grace Mode's whole point is "ask
    // nothing of her right now," and a habit invitation is still an ask.
    //
    // developmentallyNormal parity is deliberately NOT applied here. The plan's own boundary: a
    // notification referencing a LEARNED MOOD/SYMPTOM TIMING PATTERN needs personalizedPhaseSymptom's
    // suppression gate (same suggestion-effect risk); a plain habit reminder with no mood/pattern
    // claim attached does not. This notification names a habit, never a predicted feeling — it does
    // not qualify. If Section 3's anticipated-symptom signal is ever surfaced as a push (it
    // currently only affects in-app card ordering), THAT specific addition would need the gate, not
    // this one.
    if (settings.habitNudge && habitNudgeCandidateId && !twinGraceModeActive) {
      const catalogEntry = ACTION_CATALOG.find(act => act.id === habitNudgeCandidateId);
      if (catalogEntry) {
        const state = (await store.get(HABIT_NUDGE_KEY)) || null;
        const next = habitNudgeStep(state, habitNudgeCandidateId, todayIso);
        if (next.write) await store.set(next.state, HABIT_NUDGE_KEY);
        if (next.fire) {
          const { title, body } = wrap(t('notif.habitNudge.title'),
            tName('notif.habitNudge.body.named', 'notif.habitNudge.body', profileName, { habit: t(catalogEntry.titleKey) }));
          await notifEngine.fire('habit_nudge', title, body);
        }
      }
    }

    // 11. Breast self-check reminder (added 2026-09-26). OPT-IN: `breastCheck` is false until she
    // switches it on from the breast-check page, which also stamps `breastCheckSince`, the anchor
    // the monthly rhythm counts from when there is no cycle to follow. breastCheck.js owns the
    // timing; this block only decides whether to ping.
    //
    // ONE ping per window, then silence (breastCheckAlertStep). The in-app item stays for the whole
    // window; the lock screen hears about it once, in daytime hours only.
    //
    // THE TEXT NAMES NOTHING, even with hideContent off: notif.breastCheck.* says "the monthly check
    // you set up" and never the body part, in every locale (test/breast-check.test.js holds that).
    // A reminder she chose should not be able to announce what it is about to whoever holds the phone.
    //
    // Suppressed outright for a developmentally-normal user, same posture as the co-occurrence push:
    // the page never offers her the switch, and a switch flipped before the profile changed must not
    // keep pinging a teenager to search her body for lumps.
    if (settings.breastCheck && !a.developmentallyNormal) {
      if (hour >= BREAST_CHECK_ALERT_HOURS[0] && hour < BREAST_CHECK_ALERT_HOURS[1]) {
        const schedule = breastCheckSchedule({
          bleedEpisodes: a.bleedEpisodes, predictionsSuspended: a.predictionsSuspended,
          checks: sanitizeBreastChecks(breastChecks), since: settings.breastCheckSince || null, today: todayIso,
        });
        const state = (await store.get(BREAST_CHECK_ALERT_KEY)) || null;
        const next = breastCheckAlertStep(state, schedule);
        if (next.write) await store.set(next.state, BREAST_CHECK_ALERT_KEY);
        if (next.fire) {
          const { title, body } = wrap(t('notif.breastCheck.title'), t('notif.breastCheck.body'));
          await notifEngine.fire('breast_check', title, body);
        }
      }
    }

    // 12. The bell's other cards (2026-12-23, the maintainers; rules and reasons in bellPush.js). `bell` is { cards, read }: the
    // cards of the notification centre and what she has read there; null under decoy. Only while she is not looking
    // at the app: with it open, the bell's own dot says the same thing.
    const lookingAtTheApp = () => !inServiceWorker && document.visibilityState === 'visible';
    if (bell && a.hasData && !lookingAtTheApp()) {
      const next = bellPushStep(await store.get(BELL_PUSH_KEY), { cards: cardsToAnnounce(bell.cards, a, settings), read: bell.read, today: todayIso });
      await store.set(next.state, BELL_PUSH_KEY);
      if (next.due.length) {
        const text = bellPushText(next.due);
        const { title, body } = wrap(text.title, text.body);
        await notifEngine.fire('bell_cards', title, body);
      }
    }
  }
};

// Same kind of store key as the ones below: device bookkeeping, emptied by a wipe.
const BELL_PUSH_KEY = 'bellPush';

// Namespaced store key, deliberately NOT a saveAll field. This is notification bookkeeping, the
// same category as `notifFired` above, and it lives outside the React profile for the same two
// reasons: sw.js must be able to read AND write it with no main thread involved, and it carries
// nothing a backup should restore onto a different device. store.clear() empties the whole object
// store, so App.wipeAll() already removes it — there is no separate wipe path to remember.
const CO_OCCURRENCE_KEY = 'coOccurrenceAlert';
const CO_OCCURRENCE_SEND_DAYS = [0, 3, 7];

// Pure cadence decision, exported so it can be tested without a service worker, a clock or IDB.
// Returns {fire, write, state}. Kept separate from check() on purpose: everything interesting
// about this notification is in WHEN it does and does not repeat, and that logic is untestable
// while it is tangled up with Notification.permission and store I/O.
//
// `key` is the axis set, so a genuinely NEW pattern appearing later (two axes becoming three) is a
// new episode and re-arms the alert even if the previous one was acknowledged. That is intended:
// "and now this as well" is different news, not a repeat of news she already dismissed. A SHRINKING
// axis set is also a new key — accepted, and the honest reading is that the situation changed, but
// note it means an axis dropping out can re-ping her once.
function coOccurrenceAlertStep(state, coOccurrence, todayIso) {
  const key = coOccurrence.axes.join('+');
  if (!state || state.key !== key) {
    // New (or changed) episode: arm it and send the first ping today.
    return { fire: true, write: true, state: { key, firstSeen: todayIso, acked: false } };
  }
  if (state.acked) return { fire: false, write: false, state };
  const age = diff(state.firstSeen, todayIso);
  // A negative age means the stored date is in the future — a clock change, a restored backup, or
  // a timezone edge. Re-anchor rather than firing on every subsequent day forever.
  if (age < 0) return { fire: false, write: true, state: { ...state, firstSeen: todayIso } };
  return { fire: CO_OCCURRENCE_SEND_DAYS.includes(age), write: false, state };
}

// Backup-nudge cadence bookkeeping — same category and reasoning as CO_OCCURRENCE_KEY
// (sw.js-readable/writable, not a saveAll field, wiped by store.clear()).
const BACKUP_NUDGE_KEY = 'backupNudgeAlert';
// a deliberate product decision 2026-09-25: the co-occurrence shape for the first week, then a weekly
// reminder for as long as the data stays unbacked-up. Unlike co-occurrence it never goes fully
// silent: an unexported history is a standing risk of losing everything, not news she has heard.
const BACKUP_NUDGE_SEND_DAYS = [0, 3, 7];
const BACKUP_NUDGE_REPEAT_EVERY_DAYS = 7;

// Pure cadence decision, same shape as coOccurrenceAlertStep. The episode key is the export
// timestamp ('never' when there is none): exporting changes it, so when the new backup goes stale
// 60 days later that is a fresh episode starting again at day 0 — not a continuation of the old one.
function backupNudgeStep(state, lastExport, todayIso) {
  const key = lastExport ? String(lastExport) : 'never';
  if (!state || state.key !== key) {
    return { fire: true, write: true, state: { key, firstSeen: todayIso } };
  }
  const age = diff(state.firstSeen, todayIso);
  if (age < 0) return { fire: false, write: true, state: { ...state, firstSeen: todayIso } };
  const lastBurstDay = BACKUP_NUDGE_SEND_DAYS[BACKUP_NUDGE_SEND_DAYS.length - 1];
  const fire = BACKUP_NUDGE_SEND_DAYS.includes(age)
    || (age > lastBurstDay && (age - lastBurstDay) % BACKUP_NUDGE_REPEAT_EVERY_DAYS === 0);
  return { fire, write: false, state };
}

// Namespaced store key for habit-nudge cadence bookkeeping, same category/reasoning as
// CO_OCCURRENCE_KEY above (sw.js-readable/writable, not a saveAll field, wiped by store.clear()).
const HABIT_NUDGE_KEY = 'habitNudgeAlert';
// A small number of pings, then silence — the plan's own instruction, reusing the co-occurrence
// alert's cadence shape rather than inventing new cadence logic. Shorter tail than co-occurrence's
// [0,3,7] (a missed habit is lower-stakes than a clinical finding) but the same asymmetric idea:
// say it once, remind twice more if she hasn't come back to it, then go quiet until something
// actually changes.
const HABIT_NUDGE_SEND_DAYS = [0, 5, 10];

// Pure cadence decision, exported so it can be tested without a service worker, a clock or IDB —
// same shape as coOccurrenceAlertStep. `candidateId` is the re-arm key: a DIFFERENT habit becoming
// the candidate (the old one recovered, a new one decayed) is a new episode and re-arms the
// cadence from day 0, exactly "re-arm only on a genuine change" as specified in the plan. No
// explicit ack path is needed here (unlike co-occurrence) — the candidate naturally stops being
// the candidate once she re-engages with it (its weight recovers back toward 1.0) or once
// HABIT_NUDGE_SEND_DAYS is exhausted, whichever comes first.
function habitNudgeStep(state, candidateId, todayIso) {
  if (!state || state.id !== candidateId) {
    return { fire: true, write: true, state: { id: candidateId, firstSeen: todayIso } };
  }
  const age = diff(state.firstSeen, todayIso);
  if (age < 0) return { fire: false, write: true, state: { ...state, firstSeen: todayIso } };
  return { fire: HABIT_NUDGE_SEND_DAYS.includes(age), write: false, state };
}

// Called by App.jsx when she acknowledges the Insights card. Idempotent, and deliberately does not
// require the caller to know the axis key — it acks whatever episode is currently on record.
async function ackCoOccurrence() {
  const state = await store.get(CO_OCCURRENCE_KEY);
  if (!state) return;
  await store.set({ ...state, acked: true }, CO_OCCURRENCE_KEY);
}

export { notifEngine, seededDailyHash, reminderHours, dailyQuoteHour, formatReminderHour,
  REMINDER_FROM_OPTIONS, REMINDER_UNTIL_OPTIONS, DAILY_LOG_HOUR_OPTIONS, REMINDER_HOUR_DEFAULTS, backupNudgeBody, staleAppWarningTitle, staleAppWarningBody, STALE_APP_WARNING_DAYS, STALE_APP_SEND_DAYS, staleAppWarningDue,
  coOccurrenceAlertStep, ackCoOccurrence, CO_OCCURRENCE_KEY, CO_OCCURRENCE_SEND_DAYS,
  habitNudgeStep, HABIT_NUDGE_KEY, HABIT_NUDGE_SEND_DAYS,
  backupNudgeStep, BACKUP_NUDGE_KEY, BACKUP_NUDGE_SEND_DAYS, BACKUP_NUDGE_REPEAT_EVERY_DAYS,
  personalizedPhaseSymptom, phaseAlertCopy, PHASE_SYMPTOM_MIN_CYCLES, PHASE_SYMPTOM_COPY,
  usualPmsSymptomIds, USUAL_PMS_SYMPTOMS_MAX };
