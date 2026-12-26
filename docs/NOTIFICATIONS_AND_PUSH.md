# Notifications, background delivery and the push relay

**Read this file when:** touching `src/sw.js`, `src/notifications.js`, `src/feed.js`,
`src/NotificationSettings.jsx`, `src/pushRelay.js` or `push-relay/` — and before changing any notification's cadence, gating or copy.

`../AGENTS.md` lists the rules in short; this file is the design and the reasoning behind them.

---

`main.jsx` registers `/sw.js`; `sw.js` does `skipWaiting()` + `clients.claim()` (aggressive — takes
over open tabs without a prompt). To stop a live tab running old JS against a new schema,
`main.jsx` reloads once when a new worker REPLACES the old one — never on a first install's claim (`src/swReload.js`) — and `App.jsx`'s load effect runs
`migrateBackup`/`SCHEMA_VERSION` against the *live* stored profile, stamping `schemaVersion` on save.

**The co-occurrence alert (`notifications.js`, added 2026-08-30, undocumented until 2026-09-02) is
the first notification in this app to STOP ON ITS OWN** (the bell's push below is another). `coOccurrenceAlertStep()` is pure and
exported precisely because everything interesting about it is *when it does not repeat*:
`CO_OCCURRENCE_SEND_DAYS=[0,3,7]` — three pings, then silence forever unless the situation changes.
The stored `key` is the AXIS SET (`axes.join('+')`), so two axes becoming three is a NEW episode and
re-arms it — "and now this as well" is different news, not a repeat she already dismissed. A
SHRINKING axis set is also a new key; accepted, with the honest cost that an axis dropping out can
re-ping her once. `ackCoOccurrence()` (called when she acknowledges the Insights card) ends the
episode early and is idempotent. A negative age (clock change, restored backup, timezone edge)
re-anchors rather than firing every day forever — that guard exists because the failure mode is an
unstoppable daily notification about a clinical pattern, which under this app's threat model is
worse than no notification.

🔴 **Suppressed outright for `a.developmentallyNormal` users (2026-09-06).** The push
now never fires while `developmentallyNormal` is true — `a.clinicalCoOccurrence` is still computed
and the Insights card built from it still renders for her if she goes looking; only the unprompted
lock-screen ping is gated (`coOccurrenceAlertStep`/its cadence state are untouched, simply never
called while suppressed). Two reasons, from the 2026-09-04 adolescent design and psychology reviews. First, two textbook-benign findings (moderate cramps + recurring vaginal itching) alone
already clear `CO_OCCURRENCE_MIN_AXES=2`, and an unprompted lock-screen alarm to a minor about
that is the "content detrimental to wellbeing" case the Children's Code names. Second, the psychology review's reason, which is sharper and applies to the
phase-symptom push below too — see that paragraph for the actual citation.

**`PHASE_SYMPTOM_MIN_CYCLES=3` (personalized phase alerts) is stricter than the diagnostic
standard, which is worth knowing before anyone "relaxes" it to match `symptomPatterns`' own
2-cycle floor.** DSM-5 requires prospective daily ratings over **at least two** consecutive
symptomatic cycles to confirm PMDD, and C-PASS operationalizes the same two-cycle bar — so 2 is the
recognized number and Dashtaan's 3 deliberately exceeds it. The original reason stands on its own
(a push notification is read once, on a lock screen, with no room for the "early pattern, still
forming" hedge an Insights card can carry), and the literature now gives it a second one: the
2-cycle bar exists for a *clinician-confirmed diagnosis*, and an unprompted lock-screen message is
a weaker context than that, not a stronger one.

🔴 **The personalized half is suppressed outright for `a.developmentallyNormal` users (2026-09-06) — this is the mechanism the 2026-09-04 adolescent psychology review
names directly: "some users reported that their mood or pain levels changed according to app
predictions, leading them to stop tracking... That last finding is a suggestion effect. Telling a
suggestible adolescent what she is about to feel can produce it," and states plainly "the
phase-symptom push does precisely what the study describes."** `personalizedPhaseSymptom()` now
returns `null` whenever `a.developmentallyNormal` is true, falling back to the pre-existing generic
period_alert/pms_alert body — the base bleed-timing alert itself is UNCHANGED and still fires for
these users, because §4.3 explicitly distinguishes the two: "Predictions of bleeding are useful...
Predictions of mood and symptoms are not the same thing." Gated inside `personalizedPhaseSymptom()`
itself, not at each call site, because it is the one choke point shared by this push AND `feed.js`'s
`personalizedPhaseSuffix` — the in-app Calendar-tab daily-feed card that deliberately mirrors this
push's text byte-for-byte — so gating once suppresses the forecast on both surfaces; gating only the
push would have left the identical suggestion-effect content sitting unprompted on her Calendar tab
every time she opened the app. `symptomPatterns` itself and any retrospective Insights-tab
rendering of it are untouched — push/feed-forecast suppression only, same posture as the
co-occurrence alert just above.

**The backup nudge is paced: day 0, 3 and 7 of an episode, then
weekly** (`backupNudgeStep`, `BACKUP_NUDGE_KEY`). The episode key is the export timestamp, so an
export ends the episode and the next stale period starts again at day 0. Guarded by
`test/backup-nudge-cadence.test.js`.

**The stale-app warning is paced and stops: days 5, 7, 14, 21 and 28
without opening the app, then never** (`STALE_APP_SEND_DAYS`, `staleAppWarningDue`; Android
`NotificationsAndWidgets.staleAppWarningDue`). It can stop because a phone that clears the app clears this worker too: a warning still
firing after a month means the data survived. Stateless: the days since her last open are the episode,
and a background check that misses a send day skips it. Guarded by `test/notifications.test.js` (60
simulated days) and `CycleEngineExtendedTest`.

**The stale-app warning is PWA-only.** Its whole reason, and its copy, is that
the phone may delete an unopened app's data. Browsers do that to a web app's storage; Android and iOS do not
do it to an installed app (Android's hibernation clears cache and permissions, iOS's offloading keeps
documents and data). On the native apps the message was false, and it was the one push whose only job was to
get her to open the app. Android and iOS no longer send it or show its toggle; `staleAppWarning` and
`lastOpenedAt` stay in the native settings and vault so a backup round-trips to the PWA, where it still works.
The notif golden drops it from `shown` with the toggle ON, so both native replays prove the ports stay silent;
the key-coverage ledgers mark its keys `pwaOnly`.

**Background notifications (added 2026-08-06):** notifications previously only fired while the app
was open (foreground `setInterval` heartbeat in `App.jsx`) — closing/backgrounding the tab silently
stopped them. `sw.js` now also runs the same check via Periodic Background Sync (`periodicsync`
event, tag `dashtan-notif-check`), entirely on-device, no server involved — Chrome/Edge Android
only, opportunistic timing, not a delivery guarantee; the foreground heartbeat stays as the
fallback everywhere else. `notifEngine.check`/`fire` (`notifications.js`) are now async; the
once-per-day de-dupe moved from `localStorage` (unreachable from a service worker) to IndexedDB via
`storage.js`'s `store`, shared by every call site (including the push-relay path below). Full
reasoning, the ruled-out alternatives (Notification Triggers API, and the `android/` Capacitor
project, since removed), and the exact field-mirroring between `App.jsx` and `sw.js`:


**No Capacitor wrapper.** The native apps (`android-native/`, `ios-native/`) each have their own
notifications and widgets. The widget rules apply to any widget a native app ships: a discreet
widget with no code path to a cycle string, a detailed one that is opt-in and blank under decoy, and
a wipe that reaches the widget's storage.

**Push relay (`push-relay/`, Cloudflare Workers):** the one exception to "no network calls"
anywhere in this app — **ON by default** (`notifSettings.pushRelay`), switchable off in
Settings → Notifications.

🔴 **What she is told must match the default.** For an app whose positioning is "no accounts, no
server, no network calls", describing the one networked feature as off while enabling it would be
the worst-shaped error available. The relay carries no cycle or health data. `PRIVACY.md`, the
in-app policy and this file all state that it is on by default, and `PRIVACY.md` promises that a
change to a default is announced before it ships.

**`test/privacy-policy.test.js` now compares the CLAIM against `App.jsx`'s real default** in both
bundles and in `PRIVACY.md`. **A claim can render perfectly and be false**: pinning copy proves it
reaches the screen, never that it is true. Flip the default and three vectors fail, which is the
signal that the user-facing promise must change in the same commit. Periodic Background
Sync above only covers Chrome/Edge Android; real Web Push additionally reaches Firefox and
installed-PWA iOS Safari (16.4+) and is server-triggered rather than opportunistic, but needs
*some* server to hold push-subscription tokens. The relay is deliberately "dumb": it holds only an
opaque, browser-issued subscription token per opted-in device, never cycle/health data, and its
cron sends every subscriber it knows about an identical, content-free wake-up ping — `sw.js`'s
`push` handler ignores whatever payload arrives and calls the exact same `runBackgroundNotifCheck()`
used by Periodic Background Sync, so the server never learns what (if anything) gets shown.

Built with `@pushforge/builder` (Workers-compatible; Node's `web-push` doesn't run on Workers — no
`https.request`/`crypto.createECDH`); its cron fires **3x/day** as of 2026-08-16 (`wrangler.toml`,
~09:15/15:00/20:30 Iran), not once — real test users reported afternoon/evening notification types
(`dailyLog`, gated on her daily-log hour, 20:00 by default; `dailyQuote`, gated on a seeded hour
in her window) never
arriving, because a single ~10am wake-up left both conditions permanently false with nothing to
re-check them later in the day.

Client side: `src/pushRelay.js` calls `pushManager.subscribe()` once per device and registers that
subscription with the relay, wired into `NotificationSettings.jsx`'s toggle and `App.wipeAll()`
(clearing the token from the relay too, not just the local preference — see that function's own
comment). `PRIVACY.md` and the in-app `PrivacyPolicy` (`components.jsx`) were both updated in the
same change, per `PRIVACY.md`'s own standing commitment to disclose this kind of change before it
ships, not after.

**Devices drop out of the relay (2026-10-06).** Our wake-up pushes usually show nothing, and
Safari enforces a quota on such pushes, so iPhone subscriptions get revoked; the relay then prunes
them on 404/410. Mitigations: `sw.js` re-registers a subscription the browser replaces
(`pushsubscriptionchange`), the app re-subscribes on every open and keeps the switch on when only
Cloudflare is unreachable, pushes live 5 h (`PUSH_TTL_SECONDS`), and each broadcast logs outcome
counts by push-service host and status to Workers Logs. None of this stops iOS revoking; that needs
native local notifications.

**There is one relay.** A second, independent relay on other hosts was tried and abandoned on cost
and free-tier availability; check current pricing before trying again.

## Her notification hours (2026-10-29)

`reminderHours(notifSettings)` (notifications.js) is the only reader of `reminderFrom` (default 9),
`reminderUntil` (default 22; 24 = no limit) and `dailyLogHour` (default 20). Outside `[from, until)`
`check()` returns before any push, whatever woke it: Periodic Background Sync and iOS background
refresh run at hours nobody chose, and three pushes (co-occurrence, habit nudge, stale-app) had no hour
gate before this. Dated alerts and the backup nudge wait for `from`; the daily-log reminder for
`dailyLog`, which is clamped below `until` so her end time can never silence it. Values the pickers
never offer read as the defaults, so old settings need no migration. The in-app cards follow the same
hours; quiet hours apply to pushes only. Android's two alarms sit at five past `from` and five past
`dailyLog`. Guarded by `test/reminder-hours.test.js` and the custom-hour cases in `notif-golden.json`
(both native suites replay them).

## Breast self-check reminder (2026-09-26)

`notifEngine.check()` item 11; the timing lives in `src/breastCheck/breastCheck.js`, the page in
`src/tabs/BreastCheckPage.jsx`. Four properties, each with a vector in `test/breast-check.test.js`:

- **Opt-in.** `notifSettings.breastCheck` defaults to false in all three App.jsx defaults literals;
  it is switched ON only from the breast-check page (where eligibility and wording are explained),
  which also stamps `breastCheckSince`, the anchor for the monthly rhythm. Notification settings
  shows an OFF switch for it only while it is on. Both go through `withBreastCheckReminder()`.
- **ONE ping per window, daytime only.** `breastCheckAlertStep()` keys the window
  (`cycle:<period start>` or `monthly:<window start>`) in the IDB key `breastCheckAlert`, same
  category as `coOccurrenceAlert` (sw.js reads and writes it; `store.clear()` wipes it). The in-app
  notification-center item (`feed.js`'s `breastCheckFeedItem`) stays for the whole window; the lock
  screen hears once. Hours 9–21 local.
- **The text names nothing, even with `hideContent` off** — "the monthly check you set up", in every
  locale. A reminder she chose must not announce what it is to whoever holds the phone.
- **Never for a developmentally-normal adolescent** (same posture as the co-occurrence push), and the
  in-app item is never built under decoy.
- **Tapping it opens the breast-check page** (`sw.js` notificationclick routes the `breast_check`
  tag to `?tab=breastcheck`), not the notification list: the text is deliberately vague, so the list
  would leave her hunting for what it meant. The PIN lock still applies first.
- **The switch survives a phone change** — `breastCheckReminder` is in the backup
  (`docs/EXPORT_SCHEMA.md`). Because a restored or new install may never have been asked for web
  notification permission, the page shows a note with an «اجازه دادن» button whenever the reminder
  is on and `Notification.permission !== 'granted'`; the in-app bell item works either way.

Timing input is the REAL archive in both the foreground heartbeat and `sw.js` (which now passes
`sanitizeBreastChecks(profile.breastChecks)` as check()'s ninth argument): it only decides WHEN the
reminder fires and its text is neutral, while a decoy-emptied list would re-send a reminder for a
check she already did.

## Reminders and the relay (2026-12-23, fix list E2, P13, P15)

- **The period reminder now works for a woman who logs only periods.** `reminderDaysToNext()` (`src/forecast.js`) names a day from a steady calendar:
  at least three cycles, regular or fairly regular, no hormonal method, no emergency pill in effect. The setting was already on by default, so
  existing users will start to get it. It counts from the expected date, so it is silent once she is late.
- **New cards:** `noPeriodAsk`, `emergencyPillLate`, `missedDoseNoBleed`.
- **Notification permission: explained first, asked only on her tap (web 2026-12-25; Android and iPhone 2026-12-26).** `NotifPermissionCard`
  (web), `NotifPermissionCard.kt` and `NotifPermissionCard.swift` show the `notifAsk.card.*` text on Calendar, once (`seenTours.notifPermission`,
  device-only, reset by a wipe), never under decoy, while locked or before setup is done, only while the phone or browser is undecided, and only
  if a reminder is on (`NotifPermissionPrompt.isDue`, the same gate on both ports). «روشن کن» opens the system dialog; «فعلاً نه» only marks it asked.
  - **Web:** the push-relay effect does nothing while the browser is undecided; «فعلاً نه» switches the relay off. The default stays ON (D1).
  - **Android** no longer opens the system dialog by itself after setup (it did from 2026-12-23, P15). Undecided = Android 13+ without
    POST_NOTIFICATIONS. Someone the 2026-12-23 prompt already asked has the same key set and is not asked again.
  - **iPhone** had never asked at setup (only when she switched a reminder on). Undecided = `.notDetermined`, refreshed on every open.
  - **Native «فعلاً نه» switches nothing off.** Instead Settings shows a reminder on only while the phone lets it through
    (`NotifPermissionPrompt.shownOn`), so no switch shows on while nothing can arrive, and her choices come back if she allows notifications
    later. Turning a switch on still asks. **Rejected:** turning every reminder off, because `dailyQuote` also gates the in-app quote card,
    which the web's «فعلاً نه» keeps.
  - Tests: `NotifPermissionPromptTest.kt`, `NotifPermissionPromptTests.swift` (negative-controlled).
- **Relay:** `/subscribe` is limited to 30 a minute per address (`SUBSCRIBE_LIMITER` in `push-relay/wrangler.toml`), and an unchanged record is
  not written again. The address is used only as the limiter's key and is never stored by the relay. **Needs a redeploy** (`push-relay/README.md`).

## The bell reaches her phone (2026-12-23, the maintainers)

Everything in the bell is announced on her phone unless she switched it off. Rules in `src/bellPush.js` (pure), ported to `BellPush.kt` and
`BellPush.swift`; `bell-push-golden.json` holds the three to the same answers.

- **One notification a day at most, in the cards' own words** (one card: its title and text; several: a list of their titles). 🔴 It goes through the same
  `hideContent` rule as every other notification, which is on by default: then it says only «یک یادآوری تازه برات داریم». Many of these cards are about a
  pregnancy test, a missed period or her method, so never send the words around that switch.
- **When:** the day a card appears, then days 3 and 7 while it is unread. An everyday tip (`tone: 'plain'`) once. A card that comes back within a week is
  not new.
- **Once ever** (`SEND_ONCE`, the maintainers, 2026-12-24): `preventWarning`, `predictionPending`, `missingData`, `lowAdherence` and the two blood-colour tips. They
  return with every cycle in the same words. They stay in the bell each time; only a wipe makes the phone send them again.
- **The tips follow the switches she already has** (`SWITCH_OF`, `PHASE_TIP_SWITCH`): period: the period-days tip and blood colour; fertility: the other
  phase tips, the basal-temperature reminder and `fertileUnconfirmed`; patterns: the tips after a logged cramp, insomnia, anxiety or mood swing. The PMS
  tip is not sent, because that switch already sends its own notification that day. The three switches have broader names for it.
- 🔴 **For `developmentallyNormal` users only `TIPS_FOR_GIRLS` is pushed** (blood colour, and the cramps tip after she logged cramps). The others tell her how
  she may feel, which `personalizedPhaseSymptom` never sends her either. An allowlist, so a new tip is excluded until someone decides.
- **The PMS push predicts no feeling** (2026-12-24): it says the days before her period have probably started and offers gentle exercise. A girl can switch
  it on, so do not add "you may feel…" to `notif.pmsAlert.body.generic`.
- **The health, method, cycle and profile cards have no switch of their own** (the maintainers: these are rare). With every reminder switch off all is silent
  (`REMINDER_SWITCHES`, `anyReminderOn`).
- Cards with a notification of their own (period, PMS, fertile window, daily log, backup, annual visit, daily quote, breast check) are left out.
- **Silent** under decoy, outside her hours, and (web) while the app is on screen.
- **State:** store key `bellPush` on web, `NotifCadence.bellCards` on the phones. Cards are kept as a hash, never a title, because the native
  notification plan opens without her PIN. A wipe empties both.
- **What it cannot do:** the web needs the push relay or the browser's background sync. The phones send from the 14-day plan, so nothing arrives if she
  has not opened the app for two weeks. On the phones a tap opens the app, not the bell itself.
- This replaces "in-app only" for `bleedAfterLongGap`, `noPeriodAsk`, `emergencyPillLate`, `missedDoseNoBleed` and the others. The co-occurrence push stays
  off for `developmentallyNormal` users: it is not a bell card.
