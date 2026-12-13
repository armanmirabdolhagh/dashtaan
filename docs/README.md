# Dashtaan documentation

Start with the [project README](../README.md). This folder holds the design and evidence behind the
code. Internal working records (review logs, copy-review trackers, decision records, research notes)
are kept in the maintainers' private repository; where a comment names one, read it as history
rather than a file to open.

## Architecture

| Doc | What it covers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module-by-module map of `src/`, the tab model, the design system and palette. |
| [PROFILE_ONBOARDING_SPEC.md](PROFILE_ONBOARDING_SPEC.md) | Onboarding, «پروفایل من», the fast log, and every life-stage and intent gate. |
| [NOTIFICATIONS_AND_PUSH.md](NOTIFICATIONS_AND_PUSH.md) | Service worker, notification scheduling, and the content-free push relay. |
| [EXPORT_SCHEMA.md](EXPORT_SCHEMA.md) | Backup, export and import formats, sanitising and migration. |

## Security and privacy

| Doc | What it covers |
|---|---|
| [SECURITY_AND_STORAGE.md](SECURITY_AND_STORAGE.md) | Threat model, PIN lock, decoy mode, encrypted backups, wipe, storage durability. |
| [../PRIVACY.md](../PRIVACY.md) · [../PRIVACY.fa.md](../PRIVACY.fa.md) | The privacy policy in English and the Persian original, both checked against the code by tests. |

## Cycle engine and clinical evidence

| Doc | What it covers |
|---|---|
| [ENGINE_SCIENCE_EXPLAINER.md](ENGINE_SCIENCE_EXPLAINER.md) | Why the engine works the way it does, mechanism by mechanism, with what is and isn't validated. |
| [MENSTRUAL_SCIENCE_REFERENCES.md](MENSTRUAL_SCIENCE_REFERENCES.md) | The clinical literature the app relies on. |
| [DRSP_ITEM_LEVEL_SPEC.md](DRSP_ITEM_LEVEL_SPEC.md) | Item-level DRSP (premenstrual symptom) tracking. |

## Assets

| Doc | What it covers |
|---|---|
| [AMBIENT_AUDIO_SOURCES.md](AMBIENT_AUDIO_SOURCES.md) | Origin and public-domain status of the bundled audio. |

## Native apps

| Doc | What it covers |
|---|---|
| [PLATFORM_PARITY.md](PLATFORM_PARITY.md) | Feature ledger across PWA, Android and iOS. |
| [VISUAL_PARITY.md](VISUAL_PARITY.md) | Side-by-side screenshot comparison tooling. |

## Working with an AI coding agent

| Doc | What it covers |
|---|---|
| [../AGENTS.md](../AGENTS.md) | The short guide for coding agents and contributors: the rules that fail silently if broken. Useful for human contributors too. |
