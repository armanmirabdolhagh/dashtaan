# Dashtan iOS Native (`com.dashtan.nativeapp`)

A standalone **100% native Swift 6 + SwiftUI** iOS application for **Dashtan** («دشتان»), an offline-first, coercion-safe menstrual and clinical health tracker designed for Persian/RTL (`fa-IR`) and 6 additional locales (`ar`, `en`, `ur`, `ps`, `es`, `fr`).

Targeting **iOS 17+** with Swift 6 strict concurrency, SwiftUI, zero third-party dependencies, 100% on-device operation, and zero network permission requirements.

---

## Key Architectural & iOS Ecosystem Highlights

1. **Dual-Verified Clinical Engine (`CycleEngine.swift` + Live `JavaScriptCore` Bridge)**:
   - Full pure-Swift, locale-free port of the clinical engine from `android-native` and the Dashtan PWA (`src/engine.js`, `src/date-core.js`, `src/format.js`, `src/locale-core.js`, `src/hijri.js`, `src/forecast.js`, `src/calendarMonth.js`, `src/cycle-accuracy.js`, `src/cycleHeadline.js`, `src/profileControls.js`, `src/breastCheck/breastCheck.js`, `src/daily-actions.js`, `src/digital-twin.js`, `src/importers.js`).
   - **Zero-Allocation Civil Date Math (`DateCore.swift`)**: Uses pure $O(1)$ Howard Hinnant civil-from-days integer arithmetic and UTF-8 byte formatting for `isoTime`, `addISO`, `diff`, and `forEachIsoInRange` (~50x faster than instantiating `Foundation.Calendar` per date step), plus `verifyAgainstFoundationCalendars` cross-checking against Apple's ICU `Calendar(identifier: .persian)` and `.islamicUmmAlQura`.
   - **Cached `JavaScriptCore` Parity Bridge (`HeadlessJsEngineBridge.swift`)**: Evaluates the real `src/date-core.js` and `src/engine.js` sources inside a cached `JSContext` and verifies runtime parity against `CycleEngine.analyze` in `< 0.5 ms`.
2. **Coercion-Safe Hardware Security & Storage (`CoercionSafeStore.swift`, `VaultRepository.swift`, `NativeiOSCapabilities.swift`)**:
   - Dual-PIN architecture (`RealUnlock` vs. `DecoyUnlock` verified in constant time via `CoercionSafeStore.verifyPin` over 600,000-iteration PBKDF2-HMAC-SHA256).
   - **Full Decoy Masking (`displayVaultState`)**: Masks `trackingGoal` (`"track"`), `perimenopauseFlag` (`false`), `contraceptionState`, `contraceptionEvents`, `pregnancyHistory`, `postpartum.history`, `breastChecks`, `pregnancyDangerSign`, and backup `attachments` (`[:]`) in addition to per-day sensitive fields (`sex`, `notes`, `drsp`, `pain.note`, `DECOY_STRIPPED_SYMPTOM_IDS`).
   - **Coercion-Safe Biometric Guard (`NativeBiometricPolicy`)**: Strictly forbids Face ID / Touch ID (`LocalAuthentication`) whenever a Decoy PIN is configured (`decoyHash != nil`), preventing an abuser from forcing biometric unlock to bypass the Decoy vault.
   - **Secure Enclave & Kernel File Protection (`NativeSecureEnclaveCrypto` & `writeHardwareProtectedFile`)**: Supports P-256 ECDH + `HKDF<SHA256>` + `AES-256-GCM` key wrapping (`CryptoKit.SecureEnclave`), iOS Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`), and atomic file persistence with `.completeFileProtection` (`NSFileProtectionComplete`) and `isExcludedFromBackup = true`.
   - **App-Switcher Privacy Shield (`NativeAppPrivacyShield` & `DashtanApp.swift`)**: Applies `.privacySensitive()` and covers the window with a discreet curtain whenever `ScenePhase != .active`, plus the PWA's re-lock: back from more than 60 s in the background with a PIN set, the app is locked again (`RelockPolicy`, wired in `ContentView`; until 2026-10-23 this line claimed a re-lock that did not exist).
3. **Native iOS Capabilities (`NotificationsAndWidgets.swift` & `NativeiOSCapabilities.swift`)**:
   - **Zero-Server Offline Local Reminders & `BGAppRefreshTask`**: Pure on-device `UNUserNotificationCenter` scheduling across all 12 notification triggers + `NativeBackgroundRefreshCoordinator` (`com.dashtan.nativeapp.dailyrefresh`), with 7-day standing alert read suppression (`isNotifRead`, `STANDING_REARM_DAYS = 7`) and lockscreen privacy redaction («دشتان — یک یادآوری تازه در برنامه داری»).
   - **WidgetKit & App Group Sync**: Low-footprint Lock Screen and Home Screen widgets supporting both Discreet mode (flow-neutral) and Detailed mode (gated by freshness).
   - **HealthKit & Native Pink Noise Synthesis**: Read-only BBT import (`NativeHealthKitBbtAdapter`) keeping the earliest daily reading, plus stereo `-21 dBFS` equal-power crossfaded pink noise synthesis (`NativeAudioAndHaptics`).
4. **Native SwiftUI RTL Dark-Mode UI (`DashtanApp.swift` & `ContentView.swift`)**:
   - Built from the ground up for Persian/RTL (`layoutDirection = .rightToLeft`), Jalali-first (Saturday-first calendar grid), and dark-mode-first aesthetic with modular, fast-compiling SwiftUI views (`DayAccordionCardView`, `FastLogBannerView`, `DayNotesEditorView`, `InsightsScreenView`, `DataScreenView`, `RestAndGamesScreenView`, `NotificationCenterScreenView`).

---

## Documentation Index

Start with [`AGENTS.md`](AGENTS.md) or browse [`docs/README.md`](docs/README.md):

- [`AGENTS.md`](AGENTS.md) — Engineering router, clinical & security tripwires, and Clean Code / SOLID rules.
- [`docs/README.md`](docs/README.md) — Map of the `ios-native/docs/` documentation suite.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Module map, file-by-file PWA counterparts, iOS ecosystem optimizations, SOLID protocols, and SwiftUI architecture.
- [`docs/ENGINE_PARITY_AND_SCIENCE.md`](docs/ENGINE_PARITY_AND_SCIENCE.md) — Clinical algorithms, Sensiplan BBT shift detection, C-PASS DRSP, MRS, PBAC, WALIDD, and parity invariants.
- [`docs/SECURITY_COERCION_AND_STORAGE.md`](docs/SECURITY_COERCION_AND_STORAGE.md) — Coercion threat model, Decoy mode invariants, Biometric Coercion Guard, Secure Enclave, `NSFileProtectionComplete`, and four-substrate wipe.
