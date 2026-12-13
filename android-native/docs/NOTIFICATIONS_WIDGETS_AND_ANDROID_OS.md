# Native Android Notifications, Widgets, & OS Capabilities (`android-native/`)

Moving from the PWA/Capacitor wrapper to native Kotlin unlocks OS-level capabilities in `NotificationsAndWidgets.kt` and `NativeAndroidCapabilities.kt` while strengthening privacy and battery efficiency.

---

## 1. Zero-Server Offline Notification Scheduling (`DashtanNotificationScheduler` & `DashtanNotificationReceiver`)

- **Why the PWA Needed a Server**: Web browsers cannot wake a closed PWA at a chosen local time without a Web Push event, forcing the PWA to use a Cloudflare Worker push relay (`../src/pushRelay.js`).
- **How Native Kotlin Solves It Offline**:
  - `DashtanNotificationScheduler` schedules two local `AlarmManager` daily checks at five past her start hour (dated/clinical alerts) and five past her daily-log hour (`09:05` and `20:05` by default; `alarmHours`), and re-schedules them when she changes either hour. Outside her window (`reminderHours`) nothing fires, whichever check runs.
  - **Each check is a one-shot `setAndAllowWhileIdle` alarm for the next local hour:05, re-armed by itself**. The receiver's `onCheckAlarm` arms the next pair BEFORE it runs the check, so a check that throws cannot end the chain, and the app re-arms on every start. Until then they were `setInexactRepeating(INTERVAL_DAY)`: Android may deliver an inexact *repeating* alarm up to 75% of its interval late (about 18 hours), and a check landing outside her hours sends nothing that day. A one-shot allow-while-idle alarm runs in Doze, and from Android 12 its window is capped at one hour. Exact alarms were rejected: `SCHEDULE_EXACT_ALARM` is denied by default on Android 14 and is a permission she would see. Guard: `NotificationSchedulerTest` (also fails on any `setRepeating`/`setInexactRepeating` in app source).
  - **With the PIN as the key to her data, the check sends from a plan** (`NotificationPlan`). While her real data is closed (locked, or decoy), `BackgroundNotificationCheck.runFromPlan` reads only `vault/plan.json`: the next 14 days of entries, each exactly what this check would compute at that day and hour from the vault as it was (same `analyze()`, same `evaluateAllNotifications`, the cadence carried entry to entry; "today" set per thread with `DateCore.withToday`, never the global pin). The plan is written when she locks or leaves the app with her data open. The cadence the sent entries reached returns to the vault at the next real unlock. Limits: a day logged only from the widget is unknown to the plan; after 14 days without opening the app it runs out.
  - `DashtanNotificationReceiver` listens for `BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`, `TIMEZONE_CHANGED`, and `TIME_CHANGED` to re-register alarms automatically.
  - When `ACTION_EVALUATE_NOTIFICATIONS` fires, `DashtanNotificationReceiver` calls `goAsync()` and runs evaluation on a background thread: it loads the persisted `VaultState` via `NativeVaultPersistence.loadVaultState(context)`, runs `CycleEngine.analyze()`, evaluates all 12 triggers via `NotificationsAndWidgets.evaluateAllNotifications(...)` (filtering out `NativeNotificationDispatcher.firedTodayIds(context, today)`), and posts each resulting payload through `NativeNotificationDispatcher.dispatchNotification(context, payload, today)`.
  - Because evaluation runs 100% locally on-device, `android-native/app/src/main/AndroidManifest.xml` does **not** even request `<uses-permission android:name="android.permission.INTERNET" />`.

---

## 2. Coercion-Safe Notification Channels & Lockscreen Redaction (`NativeNotificationDispatcher`)

1. **Three Dedicated Android 8.0+ Channels**:
   - `dashtan_discreet_reminders` (`VISIBILITY_SECRET`, badge off) — used whenever `settings.hideContent == true` (default).
   - `dashtan_cycle_alerts` (`VISIBILITY_PRIVATE`) — period, PMS, ovulation/fertile window, and breast self-check alerts when `hideContent == false`.
   - `dashtan_clinical_nudges` (`VISIBILITY_PRIVATE`) — co-occurrence, doctor visit, backup nudge, and habit nudge alerts when `hideContent == false`.
2. **Automatic Lockscreen Redaction (`.setPublicVersion()`) & Single-Allocation Dispatch**:
   - Every notification built by `NativeNotificationDispatcher.dispatchNotification` attaches a neutral public notification («دشتان — یک یادآوری تازه در برنامه داری»), while `showNotification` delegates directly to `dispatchNotification` so `PendingIntent` and `Notification` objects are constructed once.
   - Even if a user turns `hideContent = false` to read personalized tips in her unlocked notification shade, **her locked screen never reveals cycle or clinical text**.
3. **Immediate Shade Purge on Decoy or Wipe**:
   - `NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(context)` calls `NotificationManagerCompat.from(context).cancelAll()` and clears fired-notification history synchronously (`.commit()`). It is invoked automatically on Decoy PIN unlock, Decoy preview entry, and `wipeAll()`.
4. **The once-a-day de-dupe is sealed**. Its ids name the alert, so it is one value (`firedSealed`) sealed with the vault key (`../docs/SECURITY_COERCION_AND_STORAGE.md` §4), holding today's ids only. Until then every push left a readable `fired_<id>=<date>` line in plain preferences, a log of which alerts she had received. Legacy lines are dropped on the next push; on the upgrade day a push already sent may be sent once more.

---

## 3. The pushes (`NotificationsAndWidgets.evaluateAllNotifications`): the PWA's, minus the stale-app warning

**The source of truth is the golden, not this table.** `scripts/native-parity-notif-golden.mjs`
runs the PWA's real `notifEngine.check()` (as `sw.js` does) and writes every push it sends — id, title,
body — for the rich-golden patients at four clocks, every locale, hideContent on and off, the PWA's
default settings, and multi-day runs that carry the cadence state. `NotifModelGoldenTest.kt` (and the
Swift twin) must reproduce each one word for word. The words are the PWA's `notif.*`/`feed.alert.*`
keys through `I18n.t`; there is no Persian literal left in the push path.

What the table cannot show and the code must keep (each was wrong once):

| Rule | Where |
| :--- | :--- |
| The cadence of co-occurrence `[0,3,7]`, backup `[0,3,7]` then weekly, habit `[0,5,10]` and one breast-check ping per window is **persisted** (`VaultState.notifCadence`), written whether or not the day's push was a de-duped repeat. Before, every run started from `null`, so these fired every day forever. | `evaluateAllNotifications` → `nextCadence`; `BackgroundNotificationCheck` saves it |
| The screen never rolls the cadence back: `updateVaultState` carries the stored `notifCadence` forward (the background check is its only writer). A wipe goes through `replaceVaultNoSave`, not there. | `MainActivity.updateVaultState` |
| `lastOpenedAtMillis` is stamped on every open and on return after an hour (App.jsx). Before, it was set once at install, so the stale-app warning fired daily from day five. | `NotificationsAndWidgets.openStamp`, MainActivity `ON_START` |
| The stale-app warning (`stale_app_warning`) is **not sent on Android**: its data-loss reason is a browser's. `lastOpenedAtMillis` is still stamped so a backup carries it to the PWA. | `NotificationSettings.staleAppWarning` |
| The background check calls `analyze()` with every argument the open app passes (postpartum, pregnancy, contraception, history). | `BackgroundNotificationCheck.run` |
| It loads the bundles and applies her locale itself: a receiver may run in a process with no activity. | same |
| Settings are hers (`VaultState.notifSettings`, App.jsx defaults: `pms` and `ovulation` OFF), edited in Settings → «تنظیم اعلان‌ها». | `NotifSettingsModel` |

Under `isDecoy == true`, `evaluateAllNotifications` returns nothing; the background check, like `sw.js`,
reads the raw vault (decoy is a state of the open app).

---

## 4. Home-Screen AppWidgets (`QuickLogWidgetProvider`, `CycleWidgetProvider`, `MascotWidgetProvider`)

**All three widgets**: the button says «ثبت امروز» and only for 3 s after a tap «در صف» (there is no "logged today" state: it marked bleeding days); text in her app language (`widget.log.*` bundle keys, the snapshot's `locale`, the layout direction set per widget) and in Vazirmatn. **The cycle widget** draws the cycle day and the Insights bar (`InsightsModel.phaseTrack`, `WidgetTrackBitmap`, at the widget's own width), only in a fresh detailed snapshot.

**Copy and the launcher**: the cycle widget's second line is ONE key per case (`widget.cycle.nextIn` / `nextInApprox` / `late`, via `NotificationsAndWidgets.widgetNextPeriodLine`); the Calendar count glued after «پریود بعدی:» read «Next period: 3 days» on a period three days late. iOS still uses the glued `widget.cycle.nextPeriodLine`. The day line and that line SHRINK (auto-size) rather than lose their number at two cells wide, and the bar takes the leftover height. What the LAUNCHER reads (app name, disguised name, picker descriptions) follows the PHONE's language (`values-ar/ur/ps/en/es/fr`), the button her APP language. The picker draws the real neutral layout (`previewLayout`, Android 12+), and the corner is the launcher's own radius (`values-v31/dimens.xml`).

**The mascot widget** (`MascotWidgetProvider`, model `core/NarengiWidget.kt`) draws the Calendar mascot from the CLOCK AND THE DATE only: `Narengi.clockState` (night, morning, nudge, evening), never a state her data reaches, and not the store's `loggedToday` (true only on days a flow is logged). A log tap gets a 2-second reaction; the tap sequence (blink, sit, deadpan) follows `Narengi.tapStep` through the non-exported `WidgetLogReceiver`; one inexact alarm per clock boundary, no polling. Decided December 2026.

1. **Architectural Separation by Construction**:
   - `QuickLogWidgetProvider` (`res/layout/widget_quicklog.xml`) renders only «دشتان» and «ثبت امروز». It contains **zero code path** that reads `line1`, `line2`, or `detail` from `NativeWidgetStore`.
   - **Both titles follow the launcher icon** (`bindTitle` → `LauncherIcon.currentLabel`): the disguised name while the disguised icon is on; the Settings switch redraws placed widgets. The launcher's widget LIST still shows the app's name (static `android:label`).
   - `CycleWidgetProvider` (`res/layout/widget_cycle.xml`) renders `line1` and `line2` only when `NativeWidgetStore.detailFreshFor(context, today)` is true (`detail == true` and `snapshot.today == todayIso()`). Past midnight or under decoy mode (`detail = false`, empty strings), it falls back to the neutral title.
2. **Three Pending Tap Queue Guards (`selectApplicablePendingLogs`) & Snapshot Sync**:
   - Tapping the widget button enqueues `"$todayIso|period"` in `NativeWidgetStore` and shows `widget.log.queued` («در صف — با باز کردن برنامه ثبت می‌شود») for `LOG_CONFIRM_MS`, then the neutral word again.
   - When `MainActivity` unlocks into the real vault (`!isLocked && !isDecoyMode`), `LaunchedEffect` drains `NativeWidgetStore.takePending(context)` through `selectApplicablePendingLogs`, which enforces:
     1. Never apply while `isDecoy == true`.
     2. Never overwrite an existing entry in `days`.
     3. Never apply a tap older than `MAX_PENDING_AGE_DAYS = 3` days.
   - Whenever `analysis`, `displayDays`, `isDecoyMode`, or `vaultState.widgetDetail` changes in `MainActivity`, `LaunchedEffect` writes a fresh `WidgetSnapshot` via `NativeWidgetStore.writeSnapshot(context, snap)`.

---

## 5. Health Connect BBT Integration (`PermissionsRationaleActivity`)

- Declares read-only `android.permission.health.READ_BASAL_BODY_TEMPERATURE` (never general body temperature or write permissions).
- `BreastCheckTwinAndImporters.mapHealthConnectRecordsToDays` keeps the **earliest** timestamped reading per ISO day (`candidateTime < existing.time`) within `30.0..45.0 °C`.
- `PermissionsRationaleActivity` (and its Android 14+ `ViewPermissionUsageActivity` alias) passes `EXTRA_OPEN_PRIVACY_POLICY = true` to `MainActivity`, and `MainActivity.onCreate` inspects that extra to route directly into the privacy/wiki view (`initialOpenPrivacyPolicy = true`).
