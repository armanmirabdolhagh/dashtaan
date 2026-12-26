# Platform parity — PWA ↔ android-native ↔ ios-native

How the two native apps are kept in step with the web app. Both native ports link here.

## The rule that explains everything else

`android-native/` (Kotlin + Compose) and `ios-native/` (Swift + SwiftUI) are **hand ports of the
logic**. The alternatives, the PWA inside native shells or native interfaces running `engine.js`
in-process, were considered and turned down, accepting that every feature is built three times.

The **data** is not hand-ported: words, catalogs, icons and content are generated from `src/` by
node scripts, and `npm test` checks the generated files. Logic (engine, sanitizers, decoy, backup
codec, screen rules) is ported by hand and checked by golden vectors written from the real PWA code.

A change to shared behaviour lands on all three platforms. Where a port cannot follow yet, the gap
is listed in the open-gaps section below, and `test/ios-key-coverage.cjs` /
`test/android-key-coverage.cjs` record every message key a port does not show, with the reason.

## What catches drift

`npm run native:regen` runs every generator below; `test/native-regen-complete.test.js` fails if a
`scripts/native-parity-*golden.mjs` is left out of it. `test/native-parity-golden.test.js` fails
`npm test` whenever a generated file no longer matches what its script would write now.

| Layer | Generator (`scripts/`) | Written to | Native check |
|---|---|---|---|
| `analyze()` core fields | `native-parity-golden.mjs` | `test/fixtures/native-parity/analyze-golden.json` | `CycleEngineGoldenTest.kt`, `GoldenParityTests.swift` |
| `analyze()` every field on rich patients, plus the analysis page's derived series | `native-parity-rich-golden.mjs` | `analyze-rich-golden.json` | `CycleEngineRichGoldenTest.kt`, `RichGoldenParityTests.swift` |
| PWA backup format: decrypt, export, merge/replace import, decoy refusal | `native-parity-backup-golden.mjs` | `pwa-codec-golden.json` | `PwaBackupCodecGoldenTest.kt`, `PwaBackupCodecTests.swift` |
| Screening results for every tool the PWA offers × locales, text from the real `Result` (small tools answered every possible way in Persian, so every branch is reached) | `native-parity-screening-golden.mjs` | `screening-golden.json` | `NativeContentModelsTest.kt`, `NativeContentModelsTests.swift` |
| UI words: the seven `src/i18n` bundles and `t()` behaviour | `native-i18n.mjs` | Android `assets/i18n/`, iOS `Resources/i18n/`, `i18n-golden.json` | `I18nGoldenTest.kt`, `I18nGoldenTests.swift`; Android's `NativeKeysExistTest` fails on a `tr("…")` key missing from `fa.json` |
| Catalogs: symptoms (groups, aliases, DRSP map), flow, mucus, energy, LH, disturbances, discharge, day rows, DRSP items and scale, methods | `native-catalogs.mjs` | `catalogs.json` in both apps | catalog tests in both `NativeContentModels` suites |
| Icons: the PWA's SVG glyphs | `native-icons.mjs` (+ `svg-to-vector-drawable.mjs`) | iOS `Icons.xcassets`; Android `res/drawable/dicon_*.xml` and `DashtanIcons.kt` | staleness and orphan check in `npm test` |
| Wiki and screening content per locale; the day sheet's guides and self-checks (`dayGuides.<l>.json`); the screening picker (`screeningMeta.js` groups and each card's title, badge, minutes, timeframe: `screeningList.<l>.json`); the daily-quote pool and the safety note (`quotes.<l>.json`, `safety.<l>.json`) | `native-content.mjs` | `content/` in both apps | wiki and screening model tests; quote pool through the push golden |
| Onboarding: questions asked, each step, derived goal, `buildProfileWrites`, seeded first period | `native-parity-onboarding-golden.mjs` | `onboarding-golden.json` | `OnboardingFlowGoldenTest.kt`, `OnboardingFlowGoldenTests.swift` |
| Insights tab: every string the rendered `<Insights>` shows — chips, phase card, tiles, each note card and when it appears (the MRS card from a per-seed archive), history, disclaimer | `native-parity-insights-golden.mjs` | `insights-golden.json` | `InsightsModelGoldenTest.kt`, `InsightsModelGoldenTests.swift` |
| Insights behind a tap: the confidence explanation (each line, and «ثبت پریودهای قبلی» with the tab it opens) and the phase «؟» explanation with her usual premenstrual symptoms, from `<Insights>` MOUNTED and tapped open; four hand-built PMS cases pin the adolescent gate and the 3-symptom cap | `native-parity-insights-extras-golden.mjs` | `insights-extras-golden.json` | `InsightsExtrasGoldenTest.kt`, `InsightsExtrasGoldenTests.swift` |
| Notification centre: every `feed.js` card (id, tone, icon, title, text, action) at two clocks, daily quote on for odd seeds | `native-parity-feed-golden.mjs` | `feed-golden.json` | `FeedModelGoldenTest.kt`, `FeedModelGoldenTests.swift` |
| Calendar data: umm al-Qura Hijri table (ICU's), Gregorian/Hijri month and weekday names per locale; the month grid's walk and titles | `native-calendar.mjs` | `calendar.json` in both apps, `calendar-golden.json` | `CalendarMonthGoldenTest.kt`, `CalendarMonthGoldenTests.swift` |
| Breast self-check: `breastCheckSchedule` (mode, state, dates), the status card's words, the reminder and adolescent gates; the guide per locale | `native-parity-breastcheck-golden.mjs`; guide via `native-content.mjs` | `breastcheck-golden.json`; `content/breastGuide.<l>.json` | `BreastCheckModelTest.kt`, `BreastCheckModelTests.swift` |
| Doctor report and visit prep: the rendered `<MedicalReport>` as blocks (four option sets: nothing sensitive, sex column, DRSP summary, DRSP daily grid, the DRSP legend, each DRSP chart's threshold label and shaded windows, and the DRSP grid's column phases and cell marks) and `generateMedicalBrief`'s facts and questions | `native-parity-report-golden.mjs` | `report-golden.json` | `ReportGoldenTest.kt`, `ReportGoldenTests.swift` |
| Calendar «پیشنهادهای امروز»: `getTodayActions` (the three actions, in order) for every rich patient with a twin state, at two hours; the action catalog | `native-parity-habits-golden.mjs`; catalog via `native-catalogs.mjs` | `habits-golden.json`; `dailyActions` in `catalogs.json` | `HabitModelTest.kt`, `HabitModelTests.swift` |
| «تحلیل کامل سیکل»: the rendered `<CycleAnalysis>` per rich patient as ordered blocks (notes, sections, the guide's trigger), every text and spoken label; the cluster notes and the irregular-cycle guide | `native-parity-analysis-golden.mjs`; guide via `native-content.mjs` | `analysis-golden.json`; `content/irregularGuide.<l>.json`, `symptomClusterNotes` in `catalogs.json` | `AnalysisModelTest.kt`, `AnalysisModelTests.swift` |
| Insights «گزارش‌های سالانه»: the years (Insights.jsx `yearOf`) and per year `generateYearMedicalBrief`'s summary, facts and questions, in all three calendars | `native-parity-yearbrief-golden.mjs` | `yearbrief-golden.json` | `YearReportModelTest.kt`, `YearReportModelTests.swift` |
| Wiki outside its tab: engine.js `latenessContext` / `opkStartDay` per rich patient, the rendered Persian `LatenessNote`, `readsAsAdolescent`, and dangerCheck.js's outcome rule (no sign, each, every pair, all, unknown); the sign table and the warning cards' lists as data | `native-parity-personal-golden.mjs`; table via `native-content.mjs` | `personal-golden.json`; `content/dangerCheck.json` | `PersonalAnswersGoldenTest.kt`, `PersonalAnswersGoldenTests.swift` |
| The fertile card's text and push body: forecast.js `fertileAlertTextKey` for hand-built patients reaching every branch (usual, bleeding-day, irregular calendar-only, keep-logging), and `phaseCardKey`, the card under the calendar that day | `native-parity-fertiletext-golden.mjs` | `fertiletext-golden.json` | `FertileTextGoldenTest.kt`, `FertileTextGoldenTests.swift` |
| A bleed after a year or more without one (2026-12-22): `bleedAfterLongGap`, the date, phase and calendar days it holds back, and the card, for hand-built patients reaching every guard | `native-parity-longgap-golden.mjs` | `longgap-golden.json` | `LongGapGoldenTest.kt`, `LongGapGoldenTests.swift` |
| Notification-centre extras (App.jsx `extraNotifItems`): `profileProposals` per rich patient under rotating profiles and on a grid at the 305-day / 365-day / 2-cycle / quiet-period boundaries; `breastCheckFeedItem` per patient, reminder on/off, decoy | `native-parity-feedextras-golden.mjs` | `feedextras-golden.json` | `FeedExtrasGoldenTest.kt`, `FeedExtrasGoldenTests.swift` |
| The bell's push: which cards are announced, and on which days (`bellPush.js`) | `native-parity-bell-push-golden.mjs` | `bell-push-golden.json` | `BellPushTest.kt`, `BellPushTests.swift` |
| Today's fast log: `rankLogControls` cut to `fastLogCap`, `topSymptomIds`, the setup footer and its goal, per rich patient under a deterministic profile (decoy and no-profile cases included) | `native-parity-fastlog-golden.mjs` | `fastlog-golden.json` | `FastLogGoldenTest.kt`, `FastLogGoldenTests.swift` |
| Wiki illustrations: which question shows which illustration (probed from `getWikiIllustration`) and each one's spoken label per locale; the images themselves are drawn in Chromium from the PWA's components, per label language and theme | `native-wiki-illustrations.mjs` (needs Playwright's Chromium; not in `native:regen`) | `content/wikiIllustrations.json`; Android `assets/wiki/`, iOS `Resources/wiki/` | the manifest and every image's presence in `npm test`; both `NativeContentModels` suites |
| Lock-screen pushes: every push `notifications.js` `check()` sends (id, title, body) as `sw.js` runs it — four clocks, default and all-on settings, hideContent, seven locales, multi-day cadence runs | `native-parity-notif-golden.mjs` | `notif-golden.json` | `NotifModelGoldenTest.kt`, `NotifModelGoldenTests.swift` |
| Rest tab content per locale (breathing, yoga, grounding, tracks, Care) + pose images + ambient recordings | `native-games.mjs` | `content/games.<l>.json`, Android `res/raw` + `drawable-nodpi`, iOS `Resources/games` | staleness check in `npm test`; `GamesModel` tests |
| Narengi's drawings, from `src/character/looks.js`, its drawings and the `.narengi-*` rules. Both apps: every theme × look the PWA ships (daily, occasion, blink, tap sequence), plus `Core/NarengiLooks.swift` / `core/NarengiLooks.kt`: looks.js's tables and narengi.js's timing constants | `native-narengi.mjs` | iOS `Narengi.xcassets`, `NarengiAssets.swift` and `Core/NarengiLooks.swift`; Android `res/drawable/narengi_*.xml`, `NarengiAssets.kt` and `core/NarengiLooks.kt` | staleness and orphan check in `npm test` |
| Narengi's rules (`src/narengi.js`): the state for every hard-day trigger, gap and hour; variant and look with and without decoy; the occasion look; every tap step; the log reaction | `native-parity-narengi-golden.mjs` | `narengi-golden.json` | `NarengiGoldenTest.kt`; `NarengiGoldenTests.swift` |
| **Coverage, not rendering:** every message key `src/` uses is named somewhere in each port (a literal, a key template, a helper's prefix, or a generated asset whose field the code reads), or that port's ledger says why not (`pwaOnly` / `notShown` / `computed` / `gap`). Catches what a still golden cannot reach: text behind a tap, text for a field its fixture predates, data nobody reads | none: `test/native-key-coverage.test.js` reads all three trees | `test/android-key-coverage.cjs` (no `gap` left), `test/ios-key-coverage.cjs` (the open `gap` entries are the iOS to-do list, SAFETY / CLINICAL marked) | the test itself, in `npm test` |
| The BBT field's store/warn rule (`src/bbtEntry.js`): stored or not, and which warning, for each typed value | hand-picked inputs, answers written from the PWA function; `test/bbt-entry.test.js` fails if the function no longer gives them | `bbt-entry-cases.json` | `BbtEntryTest.kt`, `BbtEntryTests.swift` |
| The BBT field's save rule (`src/bbtEntry.js` `bbtFieldState`): for each final text, saved or not, the value, and the warning; a text it does not save keeps the value from before the edit | hand-picked inputs, answers written from the PWA function; `test/bbt-field.test.js` | `bbt-field-cases.json` | `BbtFieldCasesTest.kt`; `BbtEntryTests.swift` |
| Correcting the running contraception episode's start (`src/contraceptionDates.js`): its bounds, refusals, and moving the previous episode's end back | named cases, answers written from the PWA functions; `test/contraception-since.test.js` checks them | `contraception-since-cases.json` | `ContraceptionDatesTest.kt`, `ContraceptionDatesTests.swift` |

After a red staleness test: run `npm run native:regen`, commit the files, then run
`./gradlew testDebugUnitTest` in `android-native/` and `swift test` in `ios-native/` (on the Mac),
and port what they report.

**Still unguarded:** WHEN the OS wakes each app for the push check (Android's alarms, iOS's background refresh), the calendar screen, the settings and
profile screens, and any logic that lives only inside a `.jsx` component and was never lifted into
a golden. The key-coverage test narrows that last one: it proves Android NAMES every key the PWA
shows, not that it shows it in the right place or under the right conditions.

## Open gaps

- **Devices.** The iOS app has run only on the simulator. The PIN-wrapped vault, Keychain, file
  protection, background refresh, HealthKit permissions and the home-screen widgets all need a real
  device to confirm. Neither native app has printed the PDF report.
- **Message coverage.** Neither `test/ios-key-coverage.cjs` nor `test/android-key-coverage.cjs` has
  an open `gap` entry left. A new PWA key that a native app doesn't render must be added there as a
  `gap` (SAFETY or CLINICAL first) until it is ported.
- **Android notification channel names** come from `notif.channel.*` keys (native only); iOS has
  no channels.

Update this file in the same commit as any port, and remove a gap when it closes.

