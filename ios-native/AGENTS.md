# Dashtan iOS Native (`ios-native/`) — Project Guide & Router

Privacy-first, **100% on-device**, offline native iOS period and cycle tracker written in **Swift 6 + SwiftUI** (`com.dashtan.nativeapp`). Persian/RTL (`layoutDirection = .rightToLeft`), Jalali-first (with Gregorian and Umm al-Qura Hijri support), dark-mode-first. Built as a zero-drift native iOS counterpart to the Dashtan Android Native (`../android-native/`) and PWA (`../src/`), pairing a pure Swift clinical engine with native iOS ecosystem capabilities.

> **This file is a router and tripwire checklist.** Read the linked file in `docs/` before modifying any clinical, security, notification, or UI subsystem.

---

## 1. Which doc answers my question?

| Document | Read it when |
| :--- | :--- |
| [`docs/README.md`](docs/README.md) | **Start here.** Map of the entire `ios-native/docs/` tree and how it connects to the Android native and root PWA specifications. |
| [`../docs/PLATFORM_PARITY.md`](../docs/PLATFORM_PARITY.md) | **Before making or porting any change.** The cross-platform parity ledger across PWA, Android and iOS. |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Finding the Swift file, struct, or protocol that owns a feature; understanding the iOS ecosystem optimizations, SOLID protocols (`KeyValueStoreProtocol`, `NotificationGatewayProtocol`), 1-argument request structs, and SwiftUI tab/navigation architecture. |
| [`docs/ENGINE_PARITY_AND_SCIENCE.md`](docs/ENGINE_PARITY_AND_SCIENCE.md) | Touching `CycleEngine.swift`, `DrspAndMrsEngine.swift`, `ForecastAndProfile.swift`, `BreastCheckTwinAndImporters.swift`, or `HeadlessJsEngineBridge.swift`. Documents every clinical invariant, constant, sanitizer rule, and live `JavaScriptCore` parity check. |
| [`docs/SECURITY_COERCION_AND_STORAGE.md`](docs/SECURITY_COERCION_AND_STORAGE.md) | Touching `CoercionSafeStore.swift`, `VaultRepository.swift`, `NativeiOSCapabilities.swift`, PIN lock, Decoy mode (`displayVaultState`, `applyDecoyStrip`, `preserveDecoyHiddenNested`), Biometric Coercion Policy, Secure Enclave, `NSFileProtectionComplete`, CryptoKit AES-256-GCM backups, dual-store mirror recovery, or `wipeAll()`. |

---

## 2. Non-Negotiable Clinical & Security Tripwires

### A. Clinical Engine Tripwires (`CycleEngine.swift`, `DrspAndMrsEngine.swift`, `ForecastAndProfile.swift`)
- **Pure & Locale-Free Engine**: `CycleEngine.swift` and `DrspAndMrsEngine.swift` return **enum keys and structured Swift types**, never localized display strings.
- **Zero-Allocation UTC Midnight / Epoch-Day Math (`DateCore.swift`)**: `dISO` / `todayISO` reflect the device’s local calendar day, whereas `isoTime`, `addISO`, `diff`, and `forEachIsoInRange` use pure $O(1)$ Howard Hinnant civil-from-days integer math anchored to UTC midnight (`86_400_000` ms per day) with zero `Calendar` heap allocations so daylight-saving transitions never shift a cycle day.
- **JavaScript Half-Up Rounding (`CycleEngine.jsRound`)**: `Math.round(x)` in JS rounds `-0.5` toward `+Infinity` (`floor(x + 0.5)`). Always use `CycleEngine.jsRound(x)` for cycle length, luteal shrinkage, and trend deltas so Swift and JS/Kotlin never diverge on `.5` boundaries.
- **Hormonal vs. Non-Hormonal Contraception**:
  - `contraception` is `true` **only** for ovulation-suppressing hormonal methods (`shortActing`, `larc`, `injectable`).
  - `contraceptionActive` is `true` for **any** active method, including `copperIud`. Copper IUD users ovulate normally and must keep full thermal-shift, LH, fertile-window, and `pbacHeavyBleedContext = "copperIud"` functionality.
  - `hasMissableDose` is a strict **whitelist** (`shortActing`, `injectable`).
- **Phase Claim Guards (`ForecastAndProfile.claimablePhase`)**:
  - Delegated to by `CycleEngine.claimablePhase(a)`.
  - Returns `nil` when `phaseClaimBlocked(a)` is true (`predictionsSuspended`, `noPeriodNote != nil`, `unusuallyLongCycle`, `injectableLate != nil`, or `recentPregnancyEnd != nil`).
  - On hormonal contraception (`a.contraception == true`), only `"menstrual"` is claimable—**whether or not a missed dose or emergency contraception is active**.
  - When a period is overdue (`phase == "pms"` and `daysToNext < 0`), returns `nil`.
- **5-Axis Clinical Co-Occurrence (`clinicalCoOccurrence`)**:
  - Evaluates exactly 5 pathology axes (`pain`, `bleedVolume`, `bleedPattern`, `vulvovaginal`, `ovulation`) and requires `>= 2` active axes.
  - `painPatternNote.coOccurrenceEligible` is strictly `intensity || worsening || lingering` (excluding `unilateral`, `reliefFailed`, and `dailyLifeImpact` when standing alone).
  - Never includes the 3 perimenopause/life-stage signals (`perimenopauseEarlySignal`, `perimenopauseLateSignal`, `hotFlashNote`).
- **Standing Alert 7-Day Read Window & Daily Action Overlap Deduplication**:
  - `NotificationsAndWidgets.isNotifRead` keeps standing informational alerts (`contraception`, `highlyIrregular`, `lowAdherence`, `backupNudgeAlert`) read for `STANDING_REARM_DAYS = 7` when their title is unchanged, while safety alerts (`pregnancyDanger`, `pregnancySignalWithIud`, `injectableLate`) re-arm daily.
  - `BreastCheckTwinAndImporters.selectDailyActions` deduplicates candidate actions by `overlap` group so two same-meaning actions are never offered side by side.

### B. Coercion Threat Model & iOS Hardware Security Tripwires (`CoercionSafeStore.swift`, `VaultRepository.swift`, `NativeiOSCapabilities.swift`)
- **`needsProfileSetup(profile)`**: Must check `profile == nil`, **never** `profile?.completedAt == nil`. Under Decoy mode, `displayProfile` returns `DECOY_PROFILE` (`completedAt = nil`); checking `completedAt == nil` would pop the onboarding modal on every decoy unlock and expose the decoy state.
- **Full Decoy Masking (`displayVaultState`, `applyDecoyStrip`, & `preserveDecoyHiddenNested`)**:
  - `CoercionSafeStore.displayVaultState(rawState:isDecoy:forExport:)` masks `trackingGoal` (`"track"`), `perimenopauseFlag` (`false`), `contraceptionState` (`nil`), `contraceptionEvents` (`nil`), `pregnancyHistory` (`[]`), `screeningResults` (`[]`), `postpartum.history` (`[]`), `breastChecks` (`[]`), and `attachments` (`[:]`), and strips `sex`, `notes`, `drsp`, `pain.note`, and `DECOY_STRIPPED_SYMPTOM_IDS` from `days`.
  - Under decoy, `NotificationsAndWidgets.notifItemsForToday` suppresses `pregnancyDangerSign`, `pregnancySignalWithIud`, `injectableLate`, and `recentPregnancyEnd`.
  - `preserveDecoyHiddenNested` re-attaches hidden fields when a user edits a day in Decoy mode, with **one deliberate exception**: if `editedFromDisplay.pain == nil` (explicit clear of pain), `pain` and `pain.note` are cleared ("clear means clear").
- **Coercion-Safe Biometric Guard (`NativeBiometricPolicy.evaluateEligibility`)**:
  - Face ID / Touch ID (`LocalAuthentication`) is **strictly forbidden whenever a Decoy PIN is configured** (`state.decoyHash != nil`), because biometrics cannot distinguish between a voluntary unlock and a coerced unlock and would bypass the Decoy PIN.
- **App-Switcher Privacy Shield & Hardware File Protection**:
  - `DashtanApp` and `NativeAppPrivacyShield` cover the window with an opaque curtain whenever `ScenePhase != .active` and mark content `.privacySensitive()` so the iOS App Switcher never captures clinical data.
  - On-disk vault files use `NativeVaultPersistence.writeHardwareProtectedFile` with `.atomic`, `.completeFileProtection` (`NSFileProtectionComplete`), and `isExcludedFromBackup = true`.
- **PBKDF2 Iteration Count (`600_000`) & Constant-Time PIN Verification (`CoercionSafeStore.verifyPin`)**: Both PIN hashing and AES-256-GCM backup key derivation use PBKDF2-HMAC-SHA256 at `600_000` iterations via `CommonCrypto` (`CCKeyDerivationPBKDF`). `CoercionSafeStore.verifyPin(candidatePin, state)` compares hashes in constant time (`timingsafe_bcmp`) and returns a typed `PinVerifyOutcome`. Never lower `PBKDF2_ITERATIONS`.
- **Every-substrate `wipeAll()`**: Wiping user data must clear:
  1. Primary & mirror vault stores (`UserDefaults` / on-disk `dashtan_vault_primary` & `dashtan_vault_mirror`) and Keychain credentials while preserving `DisplayPreferences` (`theme`, `calSystem`, `locale`).
  2. Local notifications: Cancel all pending requests and delivered notifications from `UNUserNotificationCenter`.
  3. WidgetKit: Clear `NativeWidgetStore` and reload all timelines via `WidgetCenter.shared.reloadAllTimelines()`.
  4. HealthKit cache: Purge any cached BBT samples in memory.
  5. Attachment files of the doctor and lab archives (`NativeVaultPersistence.attachmentFiles.wipe()`): the bytes live outside the vault.

### C. Clean Code & SOLID Engineering Rules
- **Swift 6 Strict Concurrency**: All models, states, and engine outputs conform to `Sendable`. UI code is isolated to `@MainActor`.
- **CommandLineTools-Compatible SwiftUI State**: App state lives in the `@MainActor ObservableObject` `AppNavigationState` (`@StateObject` / `@ObservedObject`), not the `@Observable` macro, so builds succeed under both full Xcode and macOS CommandLineTools. **No `@State` either**: in the current SDKs it is a macro whose plugin (`SwiftUIMacros`) ships only with Xcode, so `swift test` under the Command Line Tools fails on it (it did, 2026-10-22). View-local state goes in a small `ObservableObject` held by `@StateObject` (see `DaySheetState` in `UI/NativeScreens.swift`). Keep view bodies small (`UI/NativeScreens.swift` splits panels into methods) for fast type-checking.
- **Every day-sheet tap saves at once** through `AppNavigationState.saveDay` (PWA `toggleDay`). Never buffer edits behind a save button: until 2026-10-22 a draft + «ذخیره و بستن» flow lost every edit when she swiped the sheet away. Free text (note) saves on submit, on its check button and when the sheet leaves; BBT saves as it is typed, but only a complete, plausible number: any other text puts back the value from before the edit (`BbtEntry.nextStored`, 2026-12-03; it used to leave a prefix such as 36 from «364»).
- **Decoy is left only through the PIN screen.** No settings control may turn `isDecoyMode` off (one did until 2026-10-22).
- **Words, catalogs, icons and content are generated** (`npm run native:regen` at the repo root; `../docs/PLATFORM_PARITY.md`). Never hand-edit `Dashtan/Resources/`; use `tr("key")` with a key that exists in `src/i18n/fa.json`.
- **Minimal Arguments (0–2 Parameters)**: Entry points with 3+ settings accept a single structured request/options struct (`AnalyzeRequest`, `MergeDaysRequest`, `BacktestOptions`, `BreastCheckScheduleRequest`, `NotificationEvaluationRequest`).

---

## 3. Build & Verification Commands

From the repo root, `npm run test:ios` (`scripts/ios-test.sh`) runs the command below;
`npm run test:ios -- --filter NameCopy` runs matching tests only, and `-- --app` also builds the app
for the iOS Simulator (xcodegen + xcodebuild). By hand, from `ios-native/`:

```bash
# Engine, golden-parity, codec, i18n and model suites
swift test -j 2 --disable-sandbox --scratch-path /tmp/dashtan-ios-build --cache-path /tmp/dashtan-ios-cache --config-path /tmp/dashtan-ios-config --security-path /tmp/dashtan-ios-sec
```

The app itself (needs `brew install xcodegen`; the generated `.xcodeproj` is git-ignored):

```bash
xcodegen generate          # writes Dashtan.xcodeproj from project.yml
open Dashtan.xcodeproj     # scheme "Dashtan": run on a simulator, or ⌘U for the test bundle
```

**Simulators.** Any recent iPhone simulator works for the scheme. The big-text and narrow-screen
UI tests want a small device (an iPhone SE) with the system text size at the largest accessibility
size. Use a dedicated test simulator rather than one holding your own data: the UI tests seed, lock
and wipe the app.

**UI tests** (`UITests/`, target `DashtanUITests`): decoy and PIN asserted on screen. Run them on a test
simulator, never a personal one. The full scheme takes close to an hour, most of it UI tests, so it runs
once per batch (below). Only Y7's Settings half waits
out the real 60 s re-lock; the other re-locks launch with `shortRelockArgs` (`-dashtanRelockAfterMs`). Tests whose
subject is not setting a PIN open on a seeded one (`launchLocked`), and those whose subject is not setting the
decoy PIN have the app set it at unlock (`launchWithBothPins`, `-dashtanSeedDecoyPin`); Y6 sets it in Settings.
Every hook is DEBUG-only: `scripts/check-release-hooks.sh` builds Release and fails if one is in the binary. Seeds and the pinned today come from the DEBUG-only hooks in
`Dashtan/Core/UITestLaunchHooks.swift`. **Y7 is the guard for "no sheet survives a lock"** (negative-controlled).
**`QuickLockCoverageTests` is the guard for "everything over the header has a quick-lock"**: it lists every
`.sheet` / `.fullScreenCover` / `.pwaDrawer` / `.popover` in `Dashtan/` and fails on one missing from its `openers`
table. A new presenter needs the lock (a `pwaDrawer` already has it; a plain sheet adds `.quickLockBar(lock, background:)`) and
an opener there, or a stated exemption.

```bash
xcodebuild -project Dashtan.xcodeproj -scheme Dashtan -destination 'platform=iOS Simulator,name=<your test simulator>' -only-testing:DashtanUITests test
```

**What to run, and when.** A full run is too long to repeat for every commit in a batch.
- **Per commit:** swift-testing (`npm run test:ios`, or `-only-testing:DashtanTests` in the scheme) **plus the UI
  tests for the screens the commit touches** (`-only-testing:DashtanUITests/<Class>[/<test>]`). Touching the lock,
  unlock or decoy path means BatchYTests and PinVaultLifecycleTests; a sheet or presenter means
  QuickLockCoverageTests too. Say in the commit message which UI tests ran.
- **Per batch, before merge:** the FULL scheme once (`xcodebuild … test`, no `-only-testing`). A batch is not done until it has run green; a failure it finds is fixed and re-run, not waived.

Every scheme log has TWO results, and both must be read:
- XCTest's `Executed N tests, with 0 failures` lines: the UI tests only;
- swift-testing's `✔ Test run with N tests in M suites passed`: the engine suites. They are `@Test`s, so XCTest's
  count never includes them. Reading only the XCTest lines makes it look as if they did not run.

A failing `@Test` fails the scheme (`** TEST FAILED **`). A run narrowed to `-only-testing:DashtanUITests` skips the
engine suites entirely: add `-only-testing:DashtanTests` or run `npm run test:ios`.
