# Dashtan Android Native Documentation — Start Here

This directory documents the native Kotlin + Jetpack Compose Android application in `android-native/`. Read [`../AGENTS.md`](../AGENTS.md) first for the top-level tripwires, then open the relevant guide below.

---

## Which file answers my question?

| I want to… | Open |
| :--- | :--- |
| Verify which PWA behaviour `android-native/` matches | [`../../docs/PLATFORM_PARITY.md`](../../docs/PLATFORM_PARITY.md) |
| Understand the Kotlin package structure, how each PWA `../src/*.js` module maps to Kotlin, or how the SOLID interfaces and 1-arg request dataclasses are organized | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| Work on cycle predictions, Sensiplan BBT thermal shifts, bleed clustering, C-PASS DRSP, MRS, PBAC, WALIDD, breast self-check scheduling, Digital Twin daily actions, or QuickJS parity tests | [`ENGINE_PARITY_AND_SCIENCE.md`](ENGINE_PARITY_AND_SCIENCE.md) |
| Touch PIN authentication, Decoy mode (`applyDecoyStrip`, `preserveDecoyHiddenNested`), AES-256-GCM backups, dual-store revision mirror recovery, or `wipeAll()` | [`SECURITY_COERCION_AND_STORAGE.md`](SECURITY_COERCION_AND_STORAGE.md) |
| Modify Android 8.0+ notification channels, lockscreen `.setPublicVersion()` redaction, the 12 notification triggers, offline `AlarmManager` scheduling, home-screen AppWidgets, or Health Connect BBT sync | [`NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md`](NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md) |

---

## Relationship to Root PWA Documentation (`../../docs/`)

The clinical science and specs in the root repository (`../../docs/ENGINE_SCIENCE_EXPLAINER.md`, `../../docs/MENSTRUAL_SCIENCE_REFERENCES.md`, `../../docs/PROFILE_ONBOARDING_SPEC.md`) remain the shared scientific authority for both platforms. The documents in `android-native/docs/` focus on the Kotlin implementation, native Android OS capabilities, and cross-runtime parity guarantees.
