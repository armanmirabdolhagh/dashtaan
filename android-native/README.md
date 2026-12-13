# Dashtan Android Native (`app.dashtaan`; Kotlin package `com.dashtan.nativeapp`)

A standalone **100% native Kotlin + Jetpack Compose** Android application for **Dashtan** («دشتان»), an offline-first, coercion-safe menstrual and clinical health tracker designed for Persian/RTL (`fa-IR`) and 6 additional locales (`ar`, `en`, `ur`, `ps`, `es`, `fr`).

---

## Key Architectural Highlights

1. **Dual-Verified Clinical Engine (`CycleEngine.kt` + `HeadlessJsEngineBridge.kt`)**:
   - Full pure-Kotlin port of `src/date-core.js`, `src/format.js`, `src/locale-core.js`, `src/hijri.js`, `src/engine.js`, `src/forecast.js`, `src/calendarMonth.js`, `src/cycle-accuracy.js`, `src/cycleHeadline.js`, `src/profileControls.js`, `src/breastCheck/breastCheck.js`, `src/daily-actions.js`, `src/digital-twin.js`, `src/importers.js`, and `src/healthConnect.js`, with $O(W)$ bounded window lookups (`DateCore.forEachIsoInRange`).
   - Drift against `src/engine.js` is measured by `CycleEngineGoldenTest.kt`, which replays `../test/fixtures/native-parity/analyze-golden.json` (written by `node ../scripts/native-parity-golden.mjs` from the real `src/engine.js`). `HeadlessJsEngineBridge.kt` only compares two Kotlin results; it runs no JavaScript.
2. **Coercion-Safe Security & Storage (`CoercionSafeStore.kt`, `VaultRepository.kt`, & `NativeVaultPersistence`)**:
   - Dual PIN architecture (`RealUnlock` vs. `DecoyUnlock` verified in constant time via `CoercionSafeStore.verifyPin` over 600,000-iteration PBKDF2-HMAC-SHA256).
   - Decoy mode strips sensitive fields (`sex`, `notes`, `drsp`, `pain.note`, and sensitive symptom IDs) while keeping cycle dates intact so the app never looks suspiciously empty.
   - Dual-store revision-stamped Vault + Mirror recovery (`saveVaultState` / `loadVaultState` and `NativeVaultPersistence` across `dashtan_vault_primary` & `dashtan_vault_mirror`) and AES-256-GCM encrypted backups.
3. **Native Android OS Capabilities (`NotificationsAndWidgets.kt` & `NativeAndroidCapabilities.kt`)**:
   - **Zero-Server Offline Background Reminders**: Uses local `AlarmManager` + `DashtanNotificationReceiver` (`goAsync()` background evaluation of all 12 notification triggers) instead of a network Web Push wake-up relay—requiring **zero `INTERNET` permission**.
   - **Lockscreen Redaction**: Uses Android 8.0+ `NotificationChannel`s (`VISIBILITY_SECRET` / `VISIBILITY_PRIVATE`) and `.setPublicVersion(...)` so the lockscreen always displays a neutral message («دشتان — یک یادآوری تازه در برنامه داری») even when detailed notifications are enabled inside the unlocked shade.
   - **Two-Provider Home-Screen AppWidgets**: Separate `QuickLogWidgetProvider` (Discreet Widget with zero code path reading cycle text) and `CycleWidgetProvider` (Detailed Widget gated on `detailFreshFor(context, today)`), with pending tap draining (`takePending` + `selectApplicablePendingLogs`) and live snapshot syncing in `MainActivity.kt`.
4. **Native Jetpack Compose RTL Dark-Mode UI (`MainActivity.kt` & `ComposeScreens.kt`)**:
   - Saturday-first Jalali month grid with `leadDays`/`trailDays` and hoisted `currentFertileWindow`, buffered `DaySheetContent` edits, `FastLogPanel` governed by `rankLogControls`, Insights & C-PASS DRSP/MRS clinical summaries, Narengi 10-state companion card, and multi-step `BackHandler` navigation.

---

## Documentation Index

Start with [`AGENTS.md`](AGENTS.md) or browse [`docs/README.md`](docs/README.md):

- [`AGENTS.md`](AGENTS.md) — Engineering router, clinical/security tripwires, and Clean Code / SOLID rules.
- [`docs/README.md`](docs/README.md) — Map of the `android-native/docs/` documentation suite.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Package layout, module-by-module mapping from `../src/`, SOLID interfaces, and Jetpack Compose UI structure.
- [`docs/ENGINE_PARITY_AND_SCIENCE.md`](docs/ENGINE_PARITY_AND_SCIENCE.md) — Clinical algorithms, Sensiplan BBT shift detection, C-PASS DRSP, MRS, PBAC, WALIDD, and golden-vector parity against the PWA.
- [`docs/SECURITY_COERCION_AND_STORAGE.md`](docs/SECURITY_COERCION_AND_STORAGE.md) — Coercion threat model, Decoy mode invariants, PBKDF2/AES-GCM cryptography, and dual-store mirror recovery.
- [`docs/NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md`](docs/NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md) — Native Android channels, lockscreen privacy, offline `AlarmManager` scheduling, AppWidgets, and Health Connect BBT integration.
