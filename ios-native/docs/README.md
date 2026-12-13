# Dashtan iOS Native Documentation — Start Here

This directory documents the native Swift + SwiftUI iOS application in `ios-native/`. Read [`../AGENTS.md`](../AGENTS.md) first for the top-level tripwires, then open the relevant guide below.

---

## Which file answers my question?

| I want to… | Open |
| :--- | :--- |
| Verify which PWA behaviour `ios-native/` matches | [`../../docs/PLATFORM_PARITY.md`](../../docs/PLATFORM_PARITY.md) |
| Understand the Swift package structure, how each PWA `../src/*.js` module maps to Swift, or how the SOLID protocols and 1-arg request structs are organized | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| Work on cycle predictions, Sensiplan BBT thermal shifts, bleed clustering, C-PASS DRSP, MRS, PBAC, WALIDD, breast self-check scheduling, or Digital Twin daily actions | [`ENGINE_PARITY_AND_SCIENCE.md`](ENGINE_PARITY_AND_SCIENCE.md) |
| Touch PIN authentication, Decoy mode (`applyDecoyStrip`, `preserveDecoyHiddenNested`), iOS Keychain, CryptoKit AES-256-GCM backups, dual-store revision mirror recovery, or `wipeAll()` | [`SECURITY_COERCION_AND_STORAGE.md`](SECURITY_COERCION_AND_STORAGE.md) |

---

## Relationship to Root PWA Documentation (`../../docs/`)

The clinical science and specs in the root repository (`../../docs/ENGINE_SCIENCE_EXPLAINER.md`, `../../docs/MENSTRUAL_SCIENCE_REFERENCES.md`, `../../docs/PROFILE_ONBOARDING_SPEC.md`) remain the shared scientific authority across all platforms (PWA, Android Native, iOS Native). The documents in `ios-native/docs/` focus on the Swift 6 implementation, native iOS capabilities (Keychain, UNUserNotificationCenter, WidgetKit, HealthKit), and cross-runtime parity guarantees.
