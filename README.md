<div align="center">

<img src="public/icon-any-512x512.png" alt="Dashtaan" width="112" height="112">

# Dashtaan · دشتان

**A private period and cycle tracker that never lets your data leave your phone.**

[![CI](https://github.com/armanmirabdolhagh/dashtaan/actions/workflows/ci.yml/badge.svg)](https://github.com/armanmirabdolhagh/dashtaan/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-PWA%20·%20Android%20·%20iOS-555)

[Website](https://dashtaan.com/en) · [Try the web app](https://dashtan.surge.sh) · [Privacy policy](PRIVACY.md) ([فارسی](PRIVACY.fa.md)) · [Documentation](docs/README.md) · [Report a security issue](SECURITY.md)

</div>

---

Dashtaan is a free, open-source cycle tracker built first for Persian-speaking women, many of them
on low-end Android phones, with irregular cycles or PCOS, and some tracking under coercion. That
last group sets the design: **there are no accounts, no analytics and no cloud sync. Everything
you log stays in your phone's storage.** Data leaving the device is the real danger for these
users, so it never does.

## Features

<p align="center">
  <img src="docs/screenshots/calendar-en.webp" alt="Calendar in English: cycle day 19, about 11 days until the next period, with period, predicted, PMS and fertile days marked" width="240">
  <img src="docs/screenshots/calendar-fa.webp" alt="The same calendar in Persian, right to left, on the Jalali calendar" width="240">
  <img src="docs/screenshots/calendar-ar-dark.webp" alt="The calendar in Arabic in dark mode" width="240">
</p>
<p align="center"><sub>English · Persian (right to left, Jalali calendar) · Arabic, dark mode. Demo data.</sub></p>

**Privacy and safety**
- On-device only. Cycle and health data is stored locally (IndexedDB plus a local mirror) and never uploaded.
- PIN lock, automatic re-lock, and a one-tap quick-conceal button.
- **Decoy mode**: a second PIN opens a plausible, harmless view of the app.
- Encrypted backups (AES-GCM, PBKDF2 at 600,000 iterations) that you keep yourself.
- Notification content is hidden on the lock screen by default.

**Tracking and predictions**
- Predictions anchored to confirmed ovulation (Sensiplan BBT rules) when you log temperature, and honest "pending" windows when you don't.
- Built for irregular cycles, adolescence, postpartum, perimenopause and contraception, not just the textbook 28-day cycle.
- Clinical tools: PBAC bleeding score, DRSP premenstrual tracking, Menopause Rating Scale, and self-assessment questionnaires.
- A printable summary to take to a doctor's visit.

**Made for its users**
- Persian first, right-to-left, with Arabic, Urdu, Pashto, English, Spanish, French and Armenian.
- Jalali, Gregorian and Hijri (Umm al-Qura) calendars.
- Works offline as an installable web app, with native Android and iOS apps.

> [!IMPORTANT]
> Dashtaan is **not a contraceptive** and must not be used to prevent pregnancy. It can confirm
> ovulation only after the fact, from a temperature rise that has already happened, so it cannot tell
> you in advance which days are safe.

## Install

- **Web app:** [dashtan.surge.sh](https://dashtan.surge.sh/). Open it once online, then add it to your home screen; it works offline from then on.
- **Android:** [Cafe Bazaar](https://cafebazaar.ir/app/app.dashtaan), [Myket](https://myket.ir/app/app.dashtaan), or the APK from
  [Releases](https://github.com/armanmirabdolhagh/dashtaan/releases/latest).
- **Android without a store:** add `https://github.com/armanmirabdolhagh/dashtaan` to [Obtainium](https://obtainium.imranr.dev/).
  It installs Dashtaan from this repository's releases and updates it when a new one is published.

Every APK is signed with the same key (certificate SHA-256
`4b5e8ba502374fc923c418cc18cfbd5d961ac72226b97cdcd95e948e6882cd23`), so the store and GitHub versions install over each
other without losing data. Each release lists its APK's SHA-256.

## The one server

The app talks to a single server: a small push relay (`push-relay/`) that wakes the phone so
reminders arrive on time. It receives a push subscription and nothing else: no cycle, health or
identity data. It is on by default and can be turned off in **Settings → Notifications**.
[PRIVACY.md](PRIVACY.md) describes it in full, and a test checks that policy against the code.

## Getting started

Requires Node.js 22.

```bash
git clone https://github.com/armanmirabdolhagh/dashtaan.git
cd dashtaan
npm install
npm run dev        # http://localhost:5173
```

Before you open a pull request, run the same checks as CI:

```bash
npm run lint       # oxlint; 0 errors required
npm test           # full suite; 0 failures required
npm run build      # production build
```

The native apps live in [`android-native/`](android-native) (Kotlin, Jetpack Compose) and
[`ios-native/`](ios-native) (Swift, SwiftUI). Each has its own build notes.

## Repository layout

| Path | Contents |
|---|---|
| `src/` | The web app (Vite, React 19, plain CSS). `engine.js` is the pure, framework-free cycle engine. |
| `test/` | Node test runner suites, including engine test vectors and UI smoke tests. |
| `android-native/` · `ios-native/` | Native apps that port the same engine and behaviour. |
| `push-relay/` | The content-free Cloudflare Worker that delivers wake-up pushes. |
| `scripts/` | Build, extraction, parity and analysis tools. |
| `docs/` | Architecture, security model, clinical evidence and translation guides. |

## Contributing

Contributions are welcome, especially translations, accessibility fixes, and clinical review by
qualified people. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: health-facing text and the
engine's constants have rules that are easy to break by accident.

Please report security and privacy problems privately, as described in [SECURITY.md](SECURITY.md).

## License

Dashtaan is free software under the [GNU Affero General Public License v3.0 or later](LICENSE).
If you distribute a modified version, or run one as a network service, you must publish your
source under the same license.

Fonts (Vazirmatn, Inter) are under the SIL Open Font License 1.1; the license texts ship beside
them ([Vazirmatn](public/vendor/fonts/OFL-Vazirmatn.txt), [Inter](public/vendor/fonts/OFL-Inter.txt)). The bundled ambient audio is public
domain; sources are listed in [docs/AMBIENT_AUDIO_SOURCES.md](docs/AMBIENT_AUDIO_SOURCES.md).
