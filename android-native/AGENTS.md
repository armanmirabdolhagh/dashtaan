# Dashtan Android Native (`android-native/`) — Project Guide & Router

Privacy-first, **100% on-device**, offline native Android period and cycle tracker written in **Kotlin + Jetpack Compose** (`com.dashtan.nativeapp`). Persian/RTL (`LayoutDirection.Rtl`), Jalali-first (with Gregorian and Umm al-Qura Hijri support), dark-mode-first. Built as a zero-drift native counterpart to the Dashtan PWA (`../src/`), with a pure Kotlin clinical engine. **Parity with the PWA is NOT automatic**: it is checked only by `CycleEngineGoldenTest.kt`, which replays `../test/fixtures/native-parity/analyze-golden.json` (written by `node ../scripts/native-parity-golden.mjs` from the real `src/engine.js`). When the PWA engine changes, `npm test`'s `native-parity-golden` vector fails until the file is regenerated; this suite then lists what the port must catch up on. (Until 2026-10-21 this line claimed an embedded QuickJS bridge; none existed and the test target did not compile.)

> **This file is a router and tripwire checklist.** Read the linked file in `docs/` before modifying any clinical, security, notification, or UI subsystem.

---

## 1. Which doc answers my question?

| Document | Read it when |
| :--- | :--- |
| [`docs/README.md`](docs/README.md) | **Start here.** Map of the entire `android-native/docs/` tree and how it connects to the root PWA `../docs/` specifications. |
| [`../docs/PLATFORM_PARITY.md`](../docs/PLATFORM_PARITY.md) | **Before making or porting any change.** The cross-platform parity ledger across PWA, Android and iOS. |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Finding the Kotlin package, class, or function that owns a feature; understanding the SOLID interfaces (`KeyValueStore`, `NotificationGateway`), 1-argument request dataclasses, and Jetpack Compose tab/navigation model. |
| [`docs/ENGINE_PARITY_AND_SCIENCE.md`](docs/ENGINE_PARITY_AND_SCIENCE.md) | Touching `CycleEngine.kt`, `DrspAndMrsEngine.kt`, `ForecastAndProfile.kt`, `BreastCheckTwinAndImporters.kt`, or `HeadlessJsEngineBridge.kt`. Documents every clinical invariant, constant, sanitizer rule, and QuickJS parity test. |
| [`docs/SECURITY_COERCION_AND_STORAGE.md`](docs/SECURITY_COERCION_AND_STORAGE.md) | Touching `CoercionSafeStore.kt`, `VaultRepository.kt`, PIN lock, Decoy mode (`applyDecoyStrip`, `preserveDecoyHiddenNested`), AES-256-GCM backups, dual-store mirror recovery, or `wipeAll()`. |
| [`docs/NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md`](docs/NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md) | Touching `NotificationsAndWidgets.kt`, `NativeAndroidCapabilities.kt`, `AndroidManifest.xml`, Android 8.0+ `NotificationChannel`s, lockscreen `.setPublicVersion()` redaction, offline `AlarmManager` scheduling, or the three home-screen `AppWidgetProvider`s (`QuickLogWidgetProvider`, `CycleWidgetProvider`, `MascotWidgetProvider`). |

---

## 2. Non-Negotiable Clinical & Security Tripwires

### A. Clinical Engine Tripwires (`CycleEngine.kt`, `DrspAndMrsEngine.kt`, `ForecastAndProfile.kt`)
- **Pure & Locale-Free Engine**: `CycleEngine.kt` and `DrspAndMrsEngine.kt` return **enum keys and structured data classes**, never localized display strings.
- **UTC Noon / Epoch-Day Math (`DateCore.kt`)**: `dISO` / `todayISO` reflect the device’s local calendar day, whereas `isoTime`, `addISO`, and `diff` anchor to UTC midnight (`86_400_000L` ms per day) so daylight-saving transitions never shift a cycle day.
- **JavaScript Half-Up Rounding (`CycleEngine.jsRound`)**: `Math.round(x)` in JS rounds `-0.5` toward `+Infinity` (`floor(x + 0.5)`). Always use `CycleEngine.jsRound(x)` for cycle length, luteal shrinkage, and trend deltas so Kotlin and JS never diverge on `.5` boundaries.
- **Hormonal vs. Non-Hormonal Contraception**:
  - `contraception` is `true` **only** for ovulation-suppressing hormonal methods (`shortActing`, `larc`, `injectable`).
  - `contraceptionActive` is `true` for **any** active method, including `copperIud`. Copper IUD users ovulate normally and must keep full thermal-shift, LH, fertile-window, and `pbacHeavyBleedContext = "copperIud"` functionality.
  - `hasMissableDose` is a strict **whitelist** (`shortActing`, `injectable`).
- **Phase Claim Guards (`ForecastAndProfile.claimablePhase`)**:
  - Delegated to by `CycleEngine.claimablePhase(a)`.
  - Returns `null` when `phaseClaimBlocked(a)` is true (`predictionsSuspended`, `noPeriodNote != null`, `unusuallyLongCycle`, `injectableLate != null`, or `recentPregnancyEnd != null`).
  - On hormonal contraception (`a.contraception == true`), only `"menstrual"` is claimable—**whether or not a missed dose or emergency contraception is active** (`test/case-review-regressions-1.test.js`).
  - When a period is overdue (`phase == "pms"` and `daysToNext < 0`), returns `null` (`test/fuzz-review-regressions.test.js`).
- **5-Axis Clinical Co-Occurrence (`clinicalCoOccurrence`)**:
  - Evaluates exactly 5 pathology axes (`pain`, `bleedVolume`, `bleedPattern`, `vulvovaginal`, `ovulation`) and requires `>= 2` active axes.
  - `painPatternNote.coOccurrenceEligible` is strictly `intensity || worsening || lingering` (excluding `unilateral`, `reliefFailed`, and `dailyLifeImpact` when standing alone).
  - Never includes the 3 perimenopause/life-stage signals (`perimenopauseEarlySignal`, `perimenopauseLateSignal`, `hotFlashNote`).
- **Superseded Tombstone Cleanup (`CycleEngine.mergeDays`)**:
  - When a re-logged day entry has `modifiedAt > deleted[iso]`, the winning day entry is kept **and** `mergedDel.remove(iso)` removes the stale tombstone so a subsequent sync cannot resurrect it.

- **Standing Alert 7-Day Read Window & Daily Action Overlap Deduplication**:
  - `NotificationsAndWidgets.isNotifRead` keeps standing informational alerts (`contraception`, `highlyIrregular`, `lowAdherence`, `backupNudgeAlert`) read for `STANDING_REARM_DAYS = 7` when their title is unchanged, while safety alerts (`pregnancyDanger`, `pregnancySignalWithIud`, `injectableLate`) re-arm daily (`bbe24c6`).
  - `BreastCheckTwinAndImporters.selectDailyActions` deduplicates candidate actions by `overlap` group so two same-meaning actions are never offered side by side (`7bde10a`).

### B. Coercion Threat Model & Storage Tripwires (`CoercionSafeStore.kt`, `VaultRepository.kt`)
- **`needsProfileSetup(profile)`**: Must check `profile == null`, **never** `profile?.completedAt == null`. Under Decoy mode, `displayProfile` returns `DECOY_PROFILE` (`completedAt = null`); checking `completedAt == null` would pop the onboarding modal on every decoy unlock and expose the decoy state.
- **Full Decoy Masking (`displayVaultState`, `applyDecoyStrip`, & `preserveDecoyHiddenNested`)**:
  - `CoercionSafeStore.displayVaultState(rawState, isDecoy, forExport)` masks `trackingGoal` (`"track"`), `perimenopauseFlag` (`false`), `contraceptionState` (`null`), `contraceptionEvents` (`null`), `pregnancyHistory` (`emptyList()`), `screeningResults` (`emptyList()`), `postpartum.history` (`emptyList()`), `breastChecks` (`emptyList()`), and `attachments` (`emptyMap()`), and strips `sex`, `notes`, `drsp`, `pain.note`, and `DECOY_STRIPPED_SYMPTOM_IDS` from `days` (`1aad419`, `0434cfa`).
  - Under decoy, `NotificationsAndWidgets.notifItemsForToday` suppresses `pregnancyDangerSign`, `pregnancySignalWithIud`, `injectableLate`, and `recentPregnancyEnd` (`1aad419`).
  - `preserveDecoyHiddenNested` re-attaches hidden fields when a user edits a day in Decoy mode, with **one deliberate exception**: if `editedFromDisplay.pain == null` (explicit clear of pain), `pain` and `pain.note` are cleared ("clear means clear").
- **PBKDF2 Iteration Count (`600_000`) & Constant-Time PIN Verification (`CoercionSafeStore.verifyPin`)**: Both PIN hashing and AES-256-GCM backup key derivation use `PBKDF2WithHmacSHA256` at `600_000` iterations via `CoercionSafeStore.derivePbkdf2KeyBytes`. `CoercionSafeStore.verifyPin(candidatePin, state)` compares hashes with constant-time `MessageDigest.isEqual` and returns a typed `PinVerifyOutcome` (`RealUnlock`, `DecoyUnlock`, `InvalidPin`, `NoPinConfigured`). Never lower `PBKDF2_ITERATIONS`.
- **Encryption at rest** (`docs/SECURITY_COERCION_AND_STORAGE.md` §4): the vault, attachments and push de-dupe are sealed with an Android Keystore key (`VaultCipher`). A Keystore alias that exists but will not read must THROW, never be replaced. Unreadable copies go to `vault/unreadable/`, never overwritten. `NativeVaultCipher.testOverride` is for Robolectric only.
- **With a PIN, the PIN is the key** (`docs/SECURITY_COERCION_AND_STORAGE.md` §7, `PinVault`): a save while LOCKED writes only the shell; locking closes the data key BEFORE the plan is written; enable writes the header first, disable removes it last; decoy opens only `DecoyCopy`; the background check reads only the plan while the data is closed. Never compute a future day with `DateCore.setToday` (global): use `withToday`.
- **Re-lock uses `SystemClock.elapsedRealtime()`**, never the wall clock (`RelockPolicy`).
- **Daily checks are one-shot alarms that re-arm themselves** (`onCheckAlarm` arms the next pair first). Never a repeating alarm.
- **The launcher icon is two activity-aliases, exactly one enabled** (`LauncherIcon`). The row is absent under decoy and the choice survives a wipe.
- **Every-substrate `wipeAll()`**: Wiping user data must clear:
  1. In-memory and on-disk primary & mirror vault stores (`VaultRepository.clear()` and `NativeVaultPersistence.wipe(context)`) while preserving `DisplayPreferences` (`theme`, `calSystem`, `locale`) via `CoercionSafeStore.wipeAll(vaultState)` so the UI theme/language never shifts in front of a coercer.
  2. Active Android status-bar notifications and fired history (`NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(context)`).
  3. Home-screen widget `SharedPreferences` and pending tap queue (`NativeWidgetStore.wipe(context)` using synchronous `.commit()`).
  4. Attachment files of the doctor and lab archives (`NativeAttachmentStore.files(context).wipe()`): the bytes live outside the vault.

### C. Clean Code & SOLID Engineering Rules
- **DRY Primitives & $O(W)$ Window Iteration**: Use `DateCore.isValidIsoDate`, `DateCore.isValidIsoMonth`, `DateCore.computeSeededHash32`, `DateCore.forEachIsoInRange`, `CycleEngine.computePremenstrualWindow`, and `CoercionSafeStore.derivePbkdf2KeyBytes` rather than re-declaring regexes, hash loops, full-map `for ((iso, entry) in days)` scans, or PBKDF2 factories.
- **UI & APK Efficiency Guards**:
  - Hoist `ForecastAndProfile.currentFertileWindow(analysis)` outside the 30-cell `CalendarScreen` loop (`ForecastAndProfile.fertileDayKind(cellISO, fertileWindow)`).
  - **Every day-sheet tap saves at once** through `saveDay` (PWA `toggleDay`). Never buffer edits behind a save button: until 2026-10-22 `DaySheetContent` did, and every edit was lost when she swiped the sheet away. Only free text (BBT, note) buffers, flushed on Done, focus loss and dispose.
  - **Decoy is left only through the PIN screen.** No settings control may turn `isDecoyMode` off (one did until 2026-10-22).
  - **Words, catalogs, icons and content are generated** (`npm run native:regen` at the repo root; `../docs/PLATFORM_PARITY.md`). Never hand-edit `assets/` or `res/drawable/dicon_*`; use `tr("key")` with a key in `src/i18n/fa.json` (`NativeKeysExistTest` enforces it).
- **Minimal Arguments (0–2 Parameters)**: Entry points with 3+ settings accept a single structured request/options data class (`AnalyzeRequest`, `MergeDaysRequest`, `BacktestOptions`, `BreastCheckScheduleRequest`, `NotificationEvaluationRequest`).
- **Fail Fast & Typed Outcomes**: Validate preconditions at the top of functions with `require(...)` and return sealed outcomes (`NotificationDispatchOutcome`) rather than swallowing exceptions silently.
- **SOLID Dependency Inversion**: Depend on `VaultRepository.KeyValueStore<V>` and `NotificationsAndWidgets.NotificationGateway` so storage and notification logic can be tested with `InMemoryKeyValueStore` and `InMemoryNotificationGateway` in pure JUnit tests without an Android emulator.

---

## 3. Build & Verification Commands

Run from `android-native/` (needs `local.properties` with `sdk.dir`):

```bash
# Run the JUnit 4 clinical, coercion-safety, notification and golden-parity test suite
./gradlew testDebugUnitTest

# Assemble the debug APK
./gradlew assembleDebug
```
