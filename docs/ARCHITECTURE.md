# Dashtaan — Architecture Map
> **Scope:** the module-by-module map of `src/`. For *why* engine logic is shaped the way it is,
> see `ENGINE_SCIENCE_EXPLAINER.md`; for project conventions and the tripwires, `../AGENTS.md`.
> Relative links here are written from `docs/`.
>
> **Coverage:** every module in `src/` is either
> listed below or covered by a family entry (per-locale bundles). Imports and exports were read from
> the code that day, not carried over from earlier versions of this file. **No line counts:** they
> were wrong by 2–7× here before this pass. `wc -l` / `wc -c` measure them. Keep this file current
> when a module is added, removed or changes role; a module missing from it sends a reader back to
> exploring the code, which is what this file exists to prevent.

---

## 1. Dependency layers (acyclic)

Each layer imports only from layers above it. `grep -n "^import" src/<file>` is the authority on its edges.

```
LEAVES — no app imports
  date-core.js · locale-core.js · lib.js · storage.js · hijri.js · drsp.jsx · icons.jsx
  cycle-accuracy.js · daily-actions.js · pushRelay.js · swReload.js
  swJsonLoader.js · screening/screeningMeta.js · wiki/wikiMeta.js · wiki/wiki.groups.js
  games/softNoise.js · games/dotsLogic.js

PURE LOGIC — no React; node can load these directly (keep it that way: tests depend on it)
  engine.js            ← date-core only
  i18n.js              ← locale-core + messages.fa / messages.en (other bundles lazy-registered)
  format.js            ← date-core, locale-core, i18n, hijri
  forecast.js          ← format
  content-core.js      ← i18n, locale-core, content.fa / content.ar (others lazy-registered)
  profileControls.js   ← engine, format, i18n
  breastCheck/breastCheck.js ← date-core, engine
  notifications.js     ← engine, format, i18n, locale-core, storage, forecast, content-core,
                          daily-actions, breastCheck
  feed.js              ← engine, format, i18n, forecast, content, notifications
  digital-twin.js      ← date-core, forecast, notifications, daily-actions
  narengi.js · cycleHeadline.js · calendarMonth.js
  attachments.js / twin-storage.js / backupProfile.js  (storage-backed, still React-free)

SHARED UI
  content.jsx          ← content-core (re-exports all of it; owns only the JSX-bearing DISTURBANCES)
  symptoms.jsx         ← engine, drsp
  T.jsx · settingsRows.jsx · SwipeArea.jsx
  components.jsx       ← engine, format, i18n, symptoms, icons, lib, content, notifications,
                          feed, forecast, drsp, profileControls, T          (EAGER)
  deferredPanels.jsx   ← components + the same family + LockSettings      (LAZY TABS ONLY, §2)

PAGES AND SUB-PAGES
  FastLog · Onboarding · ProfileSettings (renders PostpartumSettings + SymptomSettings inline)
  MrsSettings · NotifCenter · NotificationSettings · LockSettings · ReportPreview
  SpotlightTour · HelpGuideModal · DailyHabit · NarengiMascot · ErrorBoundary
  games/*  →  games/GamesHub
  tabs/*   — Calendar is EAGER; every other tab is React.lazy in App.jsx

ROOT
  App.jsx   ← all of the above (Calendar eagerly; the rest of tabs/* + NotifCenter lazily)
  main.jsx  ← Root, ErrorBoundary, storage, i18n, swReload, index.css; registers the lazy
              message loaders (fa included); App.jsx + content.jsx are a DYNAMIC import, and the
              content loaders are registered when they arrive
  Root.jsx  ← storage, Onboarding (→ onboardingFlow, pickers), installPrompt, BootSplash,
              onboardingSession — the whole first paint of a first visit
  sw.js     ← engine, format, i18n, notifications, storage, content-core, breastCheck, pushRelay,
              swJsonLoader, messages.sw.fa; the other locales' messages and quote pools as `?url`
              JSON assets
```

**Rules:**
- **`engine.js` imports `date-core.js` and nothing else** — no React, no other app module. Any
  harness that copies `engine.js` to a temp dir must copy `date-core.js` beside it
  (`test/param-guard.test.js`, `scripts/param-sweep.cjs`). `pad/dISO/isoTime/addISO/diff/todayISO`
  have ONE definition, in `date-core.js`; `engine.js` and `format.js` re-export them. Pinned by
  `test/date-core-single-source.test.js`.
- **Plain data goes in `.js`, not `.jsx`.** node cannot load `.jsx`, so a pure-node test of
  `digital-twin.js` → `notifications.js` → content dies on the extension. That is why
  `content-core.js` was split out of `content.jsx` — read its header before adding to
  either.
- **`deferredPanels.jsx` must stay unreachable from an eager module** — §2 has the rule and the three
  indirect edges that broke it before.
- **There is no `src/tabs/Today.jsx`.** The Today tab was removed; day logging is `DayEditor`.

---

## 2. Module Reference

### `src/engine.js` — the cycle engine (pure JS, no React)
Core cycle engine and all data utilities. No side effects. Large: grep to the function, then read a
range. It returns enum KEYS, never display strings (`test/engine-locale-free.test.js`).

**Key exports** (the full list: `grep -n "^export" src/engine.js`):
| Export | What it does |
|--------|-------------|
| `analyze(days, trackingGoal='track', cycleStage=null, perimenopauseFlag=false, postpartum=null, pregnantSince=null, contraceptionState=null, contraceptionEvents=null, menarcheApprox=null, pregnancyHistory=null, intents=null)` | The main engine: predictions, bleed classification, symptom patterns, confidence, warnings. each parameter's design is in its own comment in `engine.js`; the science behind it is in `ENGINE_SCIENCE_EXPLAINER.md`. **`App.jsx` and `sw.js` both call it and must pass the same arguments** — diff the two call sites. `perimenopauseFlag` only routes `hotFlashNote`. `postpartum={since,breastfeeding}` drives lochia reclassification, an interval exclusion, prediction suppression (`postpartumActive`), a confidence cap and the LAM status. |
| `detectThermalShift(days, start, end)` | Sensiplan 3-over-6 BBT rule → `{firstHigh, shiftConfirmedOn, ovulationDate, strength, coverline}` or `null`. `firstHigh` is the first elevated reading (Sensiplan 1.hM); `shiftConfirmedOn` is the reading that confirms the shift, 2–3 days later depending on branch. `personalLuteal` and the predictions anchor to `firstHigh`, the anchor the 11.8-day population default was measured against. |
| `shrunkPersonalLuteal(obs)` · `MIN_LUTEAL_OBS_FOR_PERSONALIZATION` · `LUTEAL_SHRINKAGE_K` | Personal luteal length needs ≥3 confirmed-shift observations (below that, `POP_LUTEAL_DEFAULT` = `Math.round(11.8)`); above it, `median(obs)` is shrunk toward the default by weight `n/(n+k)`, with `k` derived from the within/between-woman SD ratio. |
| `lutealSD(lutealObs, cycleLength)` | Empirical-Bayes shrinkage toward a population SD prior. |
| `conformalQuantile` · `CONFORMAL_TARGET_COVERAGE` · `CONFORMAL_MIN_RESIDUALS` | Split-conformal prediction-window width from her own residuals. |
| `SCHEMA_VERSION` (= 4) · `migrateBackup(j)` | Schema version and backup migration. `docs/EXPORT_SCHEMA.md` is the contract. |
| `sanitizeEntry(e)` · `sanitizeDays` · `sanitizeDeleted` · and one `sanitize*` per persisted field | Whitelist validation on load, save and import. `sanitizeEntry` keeps only known day fields and drops unknown values rather than clamping them. |
| `mergeDays(remoteDays, localDays, remoteDel, localDel, opts)` | Per-day merge with tombstones; merge-import passes `preferLocalOnConflict` so an old backup cannot clobber current data (`docs/SECURITY_AND_STORAGE.md`). |
| `PINNED_TAB_IDS` · `OPTIONAL_TAB_IDS` · `MAX_OPTIONAL_TABS` · `DEFAULT_ENABLED_TABS` | The tab registry (§2 "Tab registry"). |
| `DEFAULT_GAMES` | Default `games` store shape (below). |
| `doctorVisitDue(visits, today)` · `doctorVisitReminderDaysLeft` | Annual-visit reminder from `doctorVisits`. |
| `canonSym` · `symAliases` · `SYMPTOM_CANON` · `SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER` | Symptom id normalisation. |
| `PBAC_WEIGHTS` · `PBAC_MENORRHAGIA_THRESHOLD` · `pbacDayScore` | Higham 1990's published values — a citation, not a tunable. |
| `MRS_ITEMS` · `MRS_DOMAINS` · `mrsScoreFor` | Menopause Rating Scale; `mrsScoreFor` is the one scorer `MrsSettings.jsx` and Insights share. |
| `hasMissableDose` · `HORMONAL_CONTRACEPTION_METHODS` · `suppressesOvulation` | Contraception predicates (whitelists — see `../AGENTS.md`). |
| `cycleRowsFromStarts(starts, lens)` | One row per start with its own cycle length; use it for any "start · length" table, never `cycleHistory`. |
| `backtest` | The harness `npm run backtest` drives. |
| `addISO` · `diff` · `todayISO` · `pad` · `dISO` · `isoTime` · `setToday` | Re-exported from `date-core.js`. |
| `_FLOW_SET` · `_LH_SET` · `_MUCUS_SET` · `_DISTURB_SET` | Valid value sets used by `sanitizeEntry`. |

**`analyze()` key output fields:**
```
phase, cycleDay, cycleLength, periodLength, regularity ('unknown'|'regular'|'fairlyRegular'|'irregular'),
regularityStd, daysToNext, hasData, periodsCount, starts[], cycleHistory[]
unconfirmedSkippedCycles[] {start, end, length, multiple} — intervals near 2x/3x her median, out of the statistics until she answers; CycleAnalysis asks
bleedEpisodes[] — classification reasons below. Each also carries pbacTotal/pbacPossibleMenorrhagia and `walidd` (not rendered): {score, w, l, i, d, missing} for a period episode with pain logged, else null
nextStart, predictionEarliest, predictionLatest, predictionPending
pmsStart, pmsDays, fertileStart, fertileEnd
calendarFertileOffsets {from,to} — the calendar-only window as day offsets from a cycle start; forecast.js paints future cycles from it
fertileWindowMode 'conservative'|'estimate', mucusPeakDate, lhSurgeDate — read only by forecast.js's currentFertileWindow
personalLuteal, personalLutealRaw, lutealSamples, avgLuteal, ovulation, isOvulationConfirmed, ovulatoryCycles, priorCycles
ovulationEvaluation {evaluated, confirmed} — completed cycles with enough BBT, and how many confirmed a shift (the report's ovulation tile)
reportLuteal {avg, samples} — the report's luteal tile, over the same cycles as ovulationEvaluation; lutealSamples/avgLuteal stay the prediction-side figures
cycles[] {start, periodLen, cycleLen, bleedOngoing, ovulationEvidence} — one row per start with ITS OWN cycle, nothing dropped; read this for any per-period display. `ovulationEvidence` (not rendered): subset of ['bbt','lh','mucus'] present in that cycle, [] for none, null when cycleLen is null
cycleIntervals — the IQR-filtered interval history, the same basis the conformal residuals use; cycle-accuracy.js reports it to her
isHighlyIrregular, developmentallyNormal, lowAdherence, missingDataWarning
possiblePregnancy, daysSinceShift, bbtLoggedThisCycle
symptomPatterns, ovulationPatternNote, hotFlashNote, spottingPatternNote, cycleTrend
painPatternNote, clinicalCoOccurrence, pregnancySignalWithIud. Verdicts:
  ENGINE_SCIENCE_EXPLAINER.md §16
  clinicalCoOccurrence counts independent AXES, not notes, and deliberately excludes the three
  life-stage signals.
confidence, trackingGoal
postpartumActive, postpartumSince, lamLikelyEffective — see the `postpartum` param comment
breastfeeding — the raw flag she reported; deliberately NOT ANDed with postpartumActive
pregnantActive, pregnantSince, predictionsSuspended (= postpartumActive||pregnantActive — the ONE
  field notifications.js/feed.js/Calendar.jsx gate on), unusuallyLongCycle
noPeriodAskNote {daysSince} | null — no period for months and little logged meanwhile: it asks (2026-12-23)
emergencyPillLateNote {daysLate} | null · missedDoseNoBleedNote {daysSince} | null · betweenPeriodsBleedNote {episodes} | null
bleedAfterLongGap {startedOn, gapDays, loggedThroughout} | null — a bleed a year or more after the last (2026-12-22). With
  loggedThroughout, forecast.js longGapHoldsPrediction withholds the next-period date, the calendar days built on it and the phase
contraception (HORMONAL methods only), contraceptionMethod, contraceptionActive (any method set),
  contraceptionSince, contraceptionStoppedAt, justStoppedContraception
emergencyContraceptionActive, emergencyContraceptionTakenOn, emergencyContraceptionType,
  missedDoseActive, missedDoseLoggedOn — short-lived dated events, independent of the method state;
  missedDoseActive needs hasMissableDose(method)
```
Never show `a.phase` to her directly: read `claimablePhase(a)` from `forecast.js` (`../AGENTS.md`).

**`bleedEpisodes` classification reasons:** `spotting-only | manual | ovulation-anchored |
luteal-anchored | premenstrual-precursor | postpartum-lochia | fertile-signal | personal-baseline |
personal-baseline-coldstart | flow`. `premenstrual-precursor` fires from two call sites (the
shift-anchored `luteal-anchored` branch and the no-BBT `personal-baseline` fallback; see
`followedByRealFlowSoon`). `spottingPatternNote` (`null | 'recurring-premenstrual-spotting'`) tallies
those episodes across cycles (Heitmann 2014, ≥2 qualifying cycles). `postpartum-lochia` is a
POST-PASS over the already-classified episodes, not a branch inside `classifyRuns`, and is reachable
only when `postpartum` is set: bleeding within 42 days of `postpartum.since` becomes spotting.

**`DEFAULT_GAMES` shape (the `games` store key):**
```
{ ticTacToe:{difficulty, wins, losses, draws},
  dots:{wins, losses, draws},   // dots-and-boxes against Dashtaan
  memory:{best, pairs}, // fewest moves to clear (lower=better); null = never finished. A record
                        // survives only if `pairs` matches MEMORY_PAIRS
  simon:{best},         // longest sequence repeated back
  ambient:{lastTrack, volume, favorites},  // favorites: hearted track ids, sanitised to the catalogue
  breathing:{pattern, lastUsedAt} }
```

---

### Date, locale and text

- **`src/date-core.js`** — the single source for ISO ("YYYY-MM-DD") day arithmetic, plus the
  `setToday()`/`_getRawToday()` test hook so the engine and the UI can never disagree about "today".
  Exports `pad`, `dISO`, `isoTime`, `addISO`, `diff`, `todayISO`, `setToday`, `_getRawToday`,
  `datesInYear`. No imports.
- **`src/locale-core.js`** — leaf module: `LOCALES`, `setLocale`/`getLocale`, `baseLanguage`,
  `DIGIT_SETS`, `toLocaleDigits` (the ONE digit converter) / `toLatinDigits`, `RTL_LOCALES`,
  `isRtl`/`getDirection`, `arrowKeyStep`/`swipeStep` (direction-aware navigation). Split out of
  `format.js` so `format.js` and `i18n.js` don't import each other
  (`test/locale-core-single-source.test.js`).
- **`src/format.js`** — Jalali↔Gregorian conversion and date display; re-exports the `date-core` and
  `locale-core` names, so its many importers never changed. `jalali` (g2j/j2g/daysIn, ICU-validated),
  `hijri`, `monthNames(calSystem)` / `weekdayNames(calSystem)` (bundle keys for Jalali; `Intl` with the
  calendar forced for Gregorian/Hijri), `fmtDate`, `fmtDayHeading`, `fmtDayNum`.
- **`src/hijri.js`** — umm al-Qura via ICU. Returns `null` rather than a wrong date when the build
  lacks the calendar; gate any option on `isAvailable()`.
- **`src/calendarMonth.js`** — which month the grid shows in each calendar
  (`monthView`) and where prev/next go (`stepMonth`). `test/calendar-month.test.js`.
- **`src/i18n.js`** — `t()`/`tParts()`, `{name}` placeholders, plurals via `Intl.PluralRules` +
  per-category keys, `registerBundleLoader`/`ensureBundle`/`availableLocales`. Pure and React-free so
  `sw.js` and `notifications.js` share it. Every bundle except Persian is registered in `main.jsx`
  and loaded on demand. Persian is the synchronous fallback, but in the APP build its static import
  is served `src/messages.fa.boot.js` (the first-run screen's keys only; vite.config.js,
  `serveFaBootSubsetToTheApp`) and the full bundle loads right after first paint through main.jsx's
  `fa` loader; App.jsx's `ready` waits for it whenever she is onboarded. Tests and the worker get the
  full file or the worker subset, never the boot one (`test/boot-messages.test.js`).
- **`src/T.jsx`** — `<T>` for a JSX element inside a translated sentence. Exists only for that.
- **Message bundles: `src/messages.<locale>.js`** for fa, ar, ur, ps, en, es, fr, hy (Armenian reached Android and iPhone 2026-12-26).
  `src/messages.sw.fa.js` (the service worker's Persian subset) and `src/messages.fa.boot.js` (the
  first-run subset) are both GENERATED by `node scripts/build-sw-messages.cjs` — re-run it after ANY
  edit to `messages.fa.js` (`test/sw-messages-subset.test.js`, `test/boot-messages.test.js`). The worker fetches the other locales as JSON from
  `src/messages/`.
- **`src/content-core.js`** — phase labels and explanations, micro-insights, symptom context, the
  guides and self-checks, share messages and the daily quotes, resolved per locale from
  `content.<locale>.js` through `ensureContent`. Plain JS so node can load it (see its header).
  **`src/content.jsx`** re-exports all of it and owns only `DISTURBANCES` (the one export with JSX
  icons). Add plain data to `content-core.js`, never back into `content.jsx`. The prose documents
  (guides, self-checks, quotes) stay per-locale DATA modules on purpose: they are documents, not nameable strings, and their
  per-const clinical-review comments are the approval record.
- **`src/quotes/quotes.<locale>.json`** — the daily-quote pools the worker loads, generated by
  `scripts/build-sw-quotes.cjs`. Attributed lines are pinned by `test/daily-quotes-attribution.test.js`.

### Storage, backup and security

- **`src/storage.js`** — IndexedDB vault **+ a localStorage mirror**. `store.get(key?='profile')`,
  `store.set(val, key?)`, `store.clear()`, `store.waitForPendingWrites()`, the getters
  `usingFallback` (in-memory fallback after an IndexedDB failure), `wasWiped`, `recovered`, and
  `storagePressure()`. DB `dashtan` / store `vault`, `VER` pinned at 1, so `onupgradeneeded` with
  `oldVersion===0` while the `dashtan_seen` breadcrumb exists IS the wipe detector. Every `set()`
  also writes the mirror (except `MIRROR_EXCLUDED_KEYS`, i.e. attachments) with revision stamps, so
  a newer mirror wins over a stale IndexedDB value. The mirror exists because Chromium deletes a
  corrupted IndexedDB store at open and `navigator.storage.persist()` does not prevent that.
  **`clear()` must purge the mirror and breadcrumb** (`test/storage-mirror.test.js`). Full design and
  case history: `docs/SECURITY_AND_STORAGE.md`.
- **`src/attachments.js`** — file attachments for tests and visit records, in OPFS where available
  (`opfsAvailable`), else IndexedDB; `MAX_ATTACHMENT_BYTES`; `wipeAttachmentFiles()` is one of the
  three non-IndexedDB stores `wipeAll()` must reach.
- **`src/twin-storage.js`** — the `'twin'` key (habit history, priorities, rest mode):
  `getTwinState`/`setTwinState`/`sanitizeTwinState`/`migrateTwinState`. In both backup payloads; the
  decoy gate is `applyTwinDecoy` in `digital-twin.js`. `docs/SECURITY_AND_STORAGE.md` § `'twin'`.
- **`src/backupProfile.js`** — which profile/archive fields a restore applies and how they are
  sanitised, shared by every import path in `DataTab.jsx`. Pure so it can be unit-tested
  (`test/backup-profile.test.js`).
- **`src/lib.js`** — `hashPin(pin, salt)` (PBKDF2-SHA256 @600k), `randSalt()`, `useFocusTrap`,
  `haptic`, `scrollIntoViewSafe` (jsdom has no `scrollIntoView`), `isComfortablyVisible`,
  `TOAST_ERROR`.
- **`src/LockSettings.jsx`** — PIN and decoy-PIN setup, rendered inline in the Settings tab.
  Hooks stay ABOVE the decoy guard (Rules-of-Hooks crash history).
- Backup encryption (`encryptBackup`/`decryptBackup`/`deriveKeyPBKDF2`, AES-GCM, PBKDF2 @600k) lives
  in `deferredPanels.jsx`; `PassphraseDialog` is the only passphrase entry path.

### Cycle presentation (pure)

- **`src/forecast.js`** — the projected period / fertile / PMS windows (`forecastWindows`,
  `dayForecast`), and the claim gates: `claimablePhase`, `fertilityClaimApplies`, `pmsClaimApplies`,
  `periodDateApplies`, `currentFertileWindow`, `fertileDayKind`, `inCurrentFertileWindow`. It paints
  the ENGINE's dates: cycle 1 from `nextStart`, the current fertile window from `fertileStart`..
  `fertileEnd` (held open to the day before `nextStart` while ovulation is pending, for a user
  avoiding pregnancy; dashed where unconfirmed), future windows from `calendarFertileOffsets`. The
  calendar grid and the day editor's tab order read this one definition
  (`PROFILE_ONBOARDING_SPEC.md` §9).
- **`src/cycleHeadline.js`** — the next-period headline text, shared by Calendar and the widget.
- **`src/cycle-accuracy.js`** — how wrong this app's predictions have been for HER, from
  `a.cycleIntervals`; nothing persisted. Shown on Insights.
- **`src/drsp.jsx`** — the item-level DRSP instrument (items, scale, domains, per-item summaries,
  `drspDoctorTier`). Spec: `docs/DRSP_ITEM_LEVEL_SPEC.md`. No React despite the extension.
- **`src/symptoms.jsx`** — `ENERGY_LEVELS`, `MUCUS_TYPES`, `SYMPTOMS` and the legacy
  `SYMPTOMS_PERIOD/PMS/POSTPERIOD` (label lookup only), `DEFAULT_ENABLED_SYMPTOMS`,
  `poolSymptoms(e)`, `countSymptomUsage`/`sortByUsage`. Entries carry `labelKey`/`descKey`, never
  literal labels (`test/symptom-catalog.test.js`).
- **`src/profileControls.js`** — pure; all onboarding and profile branching: `questionsFor`,
  `nextQuestionId`, `buildProfileWrites`, `profileProposals`/`PROFILE_PROPOSAL_ACTIONS`,
  `orderDayTabs`, `rankLogControls`, `LIFE_STAGE_OPTIONS`/`INTENT_OPTIONS`, `needsProfileSetup`.
  The onboarding-flow part (question list, the two option lists, `buildProfileWrites`,
  `seedDaysFromOnboarding`, `intentWantsDrsp`, `drspPromptWindowOpen`) is DEFINED in
  `src/onboardingFlow.js` and re-exported from here; it must not import engine.js,
  because the first visit draws onboarding before the engine loads.
  (The per-day decoy classification, `DECOY_FIELD_REVIEW`, lives in `test/decoy-strip.test.js`.) The busiest file in the app's history; design in
  `docs/PROFILE_ONBOARDING_SPEC.md`.
- **`src/importers.js`** — foreign-app parsers (My Calendar). Each returns `{days, report}`.
  `flowTierFromSeverity` maps `+/++/+++` → light/medium/heavy; `'spotting'` only from a literal
  `"spotting"` key. The `IMPORTERS` registry drives DataTab's picker — add apps there, not in the UI.

### Notifications, the service worker and native

Design, cadence and gating in full: `docs/NOTIFICATIONS_AND_PUSH.md`.

- **`src/notifications.js`** — pure apart from storage; runs on the main thread AND in `sw.js`.
  `notifEngine.check(...)` decides what fires; `notifEngine.fire(id, title, body)` shows or relays
  it, **de-duped once per day in IndexedDB** (`storage.js`'s `notifFired` key — a service worker
  cannot reach localStorage); `notifEngine.wrap()` swaps in a generic title/body when
  `hideContent` is on (the default). Every notification goes through `wrap()`. Also the
  self-terminating co-occurrence alert (`coOccurrenceAlertStep`, `CO_OCCURRENCE_SEND_DAYS`), the
  habit and backup nudges, the stale-app warning and `personalizedPhaseSymptom` (null for a
  `developmentallyNormal` user).
- **`src/feed.js`** — what the notification centre shows today. `generateDailyFeed(a, days, today,
  settings)` (phase tips, nudges, the `dailyQuote`-gated quote), `generateAlertItems(a, days, today,
  visitDue, calSystem, lastExport)` (the safety and warning cards: they show regardless of the
  matching push toggle, which only controls the push), `notifItemsForToday(…, settings, lastExport,
  extraItems)` (alerts first, then feed; stable per-day keys), `breastCheckFeedItem`. Items carry a
  string `icon` key that `NotifCenter` maps to a component. **The alert copy is reviewed clinical
  copy — re-review before rewording.**
- **`src/sw.js`** — `vite-plugin-pwa` `injectManifest` worker. `skipWaiting()` + `clients.claim()`.
  Listens for `message`, `push`, `periodicsync`, `pushsubscriptionchange`, `notificationclick` and
  `activate`. In the background it re-applies the stored locale, runs `analyze()` with the same
  arguments as `App.jsx`, and calls `notifEngine.check`. Fetches non-Persian messages and quote pools
  as JSON through **`src/swJsonLoader.js`**, which writes its own cache (see its header for why the
  earlier cache-first loader always hit the network). Lazily caches the ambient audio; does not
  precache it.
- **`src/swReload.js`** — decides when a `controllerchange` reloads the page: on an update (after
  pending IndexedDB writes commit, once), never on the first-ever visit, where a reload is a
  visible tell and can drop what she typed.
- **`src/pushRelay.js`** — subscribe/unsubscribe with the content-free push relay (`push-relay/`).
  On by default; `PRIVACY.md` and `test/privacy-policy.test.js` hold the promise.

### Wellness, habits and the mascot

- **`src/digital-twin.js`** — pure. What survives of the "Digital Twin" feature: the habit engine
  (`computeHabitWeights` → `daily-actions.js`'s `selectDailyActions` → `computeHourAffinity`),
  `getTodayActions`, `pickHabitNudgeCandidate`, `applyTwinDecoy`, `computeOvarianHorizon`. Its header
  lists what was removed and why (static functions of cycle phase that nothing she logged reached).
- **`src/daily-actions.js`** — the micro-action catalogue and selection, with fail-closed safety
  classes (`SAFETY_CLASSES`, `isActionWithheld`): e.g. herbal and supplement suggestions are
  withheld while she is breastfeeding.
- **`src/DailyHabit.jsx`** — `DailyHabitCard`, today's micro-habits on the Calendar.
- Rest mode ("Grace Mode") had its only switch, `src/RestModeToggle.jsx`, removed
  as unused. `twin-storage.js` now reads `graceModeActive` as always false, on Android too.
- **`src/narengi.js`** + **`src/NarengiMascot.jsx`** — the Calendar header character. `narengi.js` is pure (state from the clock and
  `displayDays` only; never a predicted phase; no negative state; hidden variants under decoy; the
  tap sequence `narengiTapStep`). Which drawing is which: **`src/character/looks.js`**, THE list
  (daily looks per state, and what each becomes on taps 3-4). The drawings are generated from
  `design/character/` by `scripts/build-character-art.mjs` into `src/character/art/` (one lazy chunk
  each, loaded by `character/artCache.js`; daily `char.*` precached, tap-only `char-tap.*` not) and
  drawn by `CharacterFigure.jsx`, which also has `StillCharacter`: one look, no state and no motion,
  for decorative places outside the Calendar (the Insights empty state). She blinks on looks with a
  blink frame (`BLINK_LOOKS`), and on an occasion (`OCCASIONS`, Yalda) wears a look chosen by the
  date alone (`narengiOccasionLook`; the Jalali converter is the leaf `jalali-core.js`, re-exported
  by `format.js`). Decorative, `aria-hidden`; colours and motion in `index.css`.

### Shared components

#### `src/components.jsx` — shared sub-components (EAGER)
All shared sub-components plus a few engine-adjacent pure helpers. Imported eagerly by
`Calendar.jsx` and `FastLog.jsx`, so everything here ships in the first-paint chunk. Re-exports the
`content.jsx`/`notifications.js`/`feed.js` names it used to own, so consumer imports never changed.
Large: grep to the component.

**Pure functions still here:** `pickChartCycle(a, days)` (it stays because `MedicalReport` calls it
and `App.jsx` imports `MedicalReport` eagerly), `buildDoctorQuestions`, `microInsight`.

**Components:** `LockScreen`, `useInstallPrompt`/`InstallBanner`, `JalaliPicker`, `FlowDroplet`,
`FlowPicker`, `GranularSymptomGrid` (progressive disclosure + level drawer), `SymptomContextCard`,
`SelectableCard`, `ContraceptionControl`, `LhPicker`, `PbacCard`, `VisitPrepCard`, the
pregnancy/postpartum warning cards, and **`DayEditor`** — the full logging form, opened from
Calendar. Its sections are a vertical list of rows (icon + label; the open row's panel sits under
it), ordered per day by `profileControls.js`'s `orderDayTabs`, and all start CLOSED —
only an `openTab` request opens one on arrival. Contraception
and emergency contraception live on the **sex** tab beside `SexControl`, never the clinical tab, and
`defaultTab` is never `'sex'` (`../AGENTS.md`). The contraception control writes the persisted
`{method,since,stoppedAt}` state through `onContraceptionSet`/`onContraceptionStop`, not `onLog`;
the missed-dose toggle and the EC section write through `onMissedDoseToggle`/
`onEmergencyContraceptionLog`. `SexControl`'s unprotected-sex nudge is a plain in-tab scroll to the
EC control (`scrollIntoViewSafe`). `BirthControlComparisonGuide` never gives Dashtaan itself a row
(the safety boundary in the Natural Cycles comparison §2; its `dashtanDisclaimer` renders
unconditionally). `BBTField` takes two decimals (a one-decimal thermometer has almost no margin below
the ~0.2 °C shift). Also `MucusPicker`, `PainCard` (side/location/severity/duration/note),
`ShareMessage` (an always-visible section at the bottom of Calendar), `MicroInsight`, `BBTChart`
(stays — `MedicalReport` renders it), **`MedicalReport`** (print-only PDF, always mounted in a hidden
div; it calls `detectThermalShift` per period over the full history), `PrivacyPolicy`.

**Self-checks and guides:** `DischargeSelfCheck`, `PainSelfCheck`, `BleedSelfCheck` (collapsed
tier lists, shared `SelfCheckTiers`), `BBTGuideCard`, and the `GuideCard` shell behind
`FeverTSSGuide`, `PainReliefGuide`, `EmergencyContraceptionGuide`, `BirthControlComparisonGuide`.
`SafetyNoteCard` is the one that is NOT collapsed: it sits inside `PrivacyPolicy`, where someone
reading under duress is exactly its reader.

#### `src/deferredPanels.jsx` — UI only the lazy tabs render
Every tab except Calendar is `React.lazy`'d, but **a module is only as lazy as its most eager
importer**: this code used to live in `components.jsx` and shipped in the first-paint chunk.

**Contents:** `PhaseChip`, `IrregularCycleGuide`,
`generateYearMedicalBrief`, `encryptBackup`, `decryptBackup`, `deriveKeyPBKDF2`,
`generateMedicalBrief`, `LockSettings` (re-exported), `VisitBrief`, `InstallSettingsRow`.

**The rule:** nothing here may be reachable from `App.jsx`, `Calendar.jsx`, `FastLog.jsx`,
`Onboarding.jsx` or `ProfileSettings.jsx`. One edge from any of those undoes the split for the whole
file. Three candidates were pulled back out, and the reachability was INDIRECT each time, so reading
import lists is not enough:

| Symbol | Looks lazy-only because | Actually eager via |
|---|---|---|
| `PbacScoreBar` | only `Insights.jsx` imports it | rendered by `PbacCard` ← `FastLog.jsx` |
| `BBTChart` | only `Insights.jsx` imports it | rendered by `MedicalReport` ← `App.jsx` |
| `pickChartCycle` | only `Insights.jsx` imports it | called by `MedicalReport` ← `App.jsx` |

`GuideCard` and `buildDoctorQuestions` are imported back from `components.jsx` on purpose: that edge
points deferred → eager, which is safe.

#### Small shared pieces
- **`src/settingsRows.jsx`** — `DisclosureRow` (⌄, opens in place) and `PageLinkRow` (‹, goes to a
  page), shared by Settings and «پروفایل من». The glyph is the contract: never mix them up.
- **`src/SwipeArea.jsx`** — the one horizontal-swipe implementation (calendar months, yoga poses).
  Its header records three failed attempts; read it before touching gesture code.
- **`src/icons.jsx`** — every `Ico*` SVG (currentColor, thin stroke). Add new glyphs here. `I`,
  `IcoCheck` and `IcoPhone` are defined in `src/icon-base.jsx` (first-paint icons) and re-exported.
- **First-paint modules** — `src/pickers.jsx` (`JalaliPicker`, `SelectableCard`),
  `src/installPrompt.jsx` (`useInstallPrompt`, `InstallBanner`; `beforeinstallprompt` is captured
  at module scope and shared by every hook), `src/icon-base.jsx`, `src/onboardingFlow.js`,
  `src/BootSplash.jsx`. All re-exported where they used to live. `vite.config.js`'s
  `guardFirstPaint` fails the build if App.jsx, components.jsx, engine.js, icons.jsx, content.fa.js
  or the full messages.fa.js becomes statically reachable from the entry.
- **`src/ErrorBoundary.jsx`** — wraps `<App/>`; catches render/lifecycle errors only (not event
  handlers, async code or the service worker). Localised fallback with a reload button, because a
  blank screen can look like tampering to someone under coercion.

### Root

#### `src/main.jsx`
Registers the lazy message loaders (Persian's full bundle included), then renders
`StrictMode → ErrorBoundary → Root` with `loadApp` = a dynamic import of App.jsx and content.jsx,
which registers the content loaders for ar, ur, ps, en, es and fr on arrival. Registers `/sw.js` on `load` and wires `controllerchange` to
`swReload.js`'s `createControllerChangeHandler` (reload once on an update, after
`store.waitForPendingWrites()`; never on a first install).

#### `src/Root.jsx` — what main.jsx renders
Starts loading App.jsx at once and reads the store. A CLEAN first run (nothing stored, storage
healthy, not wiped, not recovered) gets onboarding immediately, with the install banner; App.jsx is
mounted only after she finishes, and saves the result `onboardingSession.js` parked for it (Root
never writes storage). Everyone else gets `BootSplash` until App.jsx arrives. A failed App.jsx
download is retried twice, then thrown to the ErrorBoundary. `test/first-run-shell.test.js`.

#### `src/App.jsx` — root; all app state
Large: grep to the function. Exports the decoy transforms used across the app and in tests:
`applyDecoyStrip` (per-day: strips `sex`, `notes`, `drsp`, `pain.note` and the
`DECOY_STRIPPED_SYMPTOM_IDS`), `preserveDecoyHiddenNested`, `DECOY_PROFILE`/`applyProfileDecoy`,
`applyArchiveDecoy`.

**Navigation.** Three PINNED tabs (`calendar` (default) `| insights | data`) plus a two-slot
OPTIONAL pool (`games | wiki | screening`), see "Tab registry" below. Header icons open two more real
tabs with no nav button: bell → `notifications` (`NotifCenter`), gear → `settings`
(`tabs/Settings.jsx`); the bottom nav stays visible under both. The Data tab's rows open the
`doctor`, `tests` and `breastcheck` tabs. Main tabs push history through `goTab`; full-screen
sub-pages push through `openSubPage(setter)` and close with `window.history.back()`, and the one
`popstate` handler closes the topmost sub-page first (`subPagesRef`). Calendar is imported eagerly;
every other tab and `NotifCenter` are `React.lazy`.

**Persisted state.** `days` (raw, including the fields decoy hides) and `deleted` (tombstones);
display prefs `theme`, `calSystem`, `locale` (the only fields that survive `wipeAll`); `profile`,
`trackingGoal`, `cycleStage`, `perimenopauseFlag`, `drspEnabled`; postpartum, pregnancy and
contraception state and their histories (`postpartumSince`, `postpartumBreastfeeding`,
`postpartumHistory`, `pregnantSince`, `pregnancyHistory`, `contraception`, `contraceptionHistory`,
`emergencyContraception`, `missedContraceptionDose`); archives with no `analyze()` consumer
(`doctorVisits`, `tests`, `doctors`, `visitRecords`, `mrsAssessments`, `breastChecks`); settings
(`notifSettings`, `reportInclude`, `enabledSymptoms`, `enabledTabs`, `games`, `notifRead`,
`seenTours`, `profileName`); security (`lock`); and bookkeeping (`lastExport`, `lastOpenedAt`,
`defaultDoctorsSeeded`). **The authoritative list is `saveAll`'s destructure** — every field is wired
in five places (`../AGENTS.md`, enforced by `test/save-all-wiring.test.js`), and
`docs/EXPORT_SCHEMA.md` says which of them are in a backup. `days[iso]` fields (e.g. `pbac`, `drsp`,
`discharge`) are not separate state; `EXPORT_SCHEMA.md`'s day-entry table has them.

**Ephemeral state.** `tab`, `sel`, `toast`, the calendar cursor (`vy`, `vm`, `vNative`),
`unlocked`, `isDecoy`, the storage-health flags (`storageDegraded`, `storageRecovered`,
`storageWiped`, `storageAtRisk`, `storagePersistDenied`), and the sub-page flags `showPrivacy`,
`showReport`, `showMrsSettings`, `showProfileSettings`, `showHelpGuide`, `showSpotlightTour`.

**Key refs.** `savedStateRef` (mirror of all persisted state, written every render AND inside
`saveAll`, which has `[]` deps — this is what stops stale-closure data loss); `decoyRef` (destructive
actions read `decoyRef.current`, not a captured `isDecoy`); `hiddenAt` (60 s re-lock); `notifRef`
(fresh values for the hourly notification interval).

**Key derived values.** `displayDays = applyDecoyStrip(isDecoy, days)`; `displayProfile`;
`a = analyze(displayDays, …)` with the full argument list (keep it identical to `sw.js`'s call);
`notifItems = notifItemsForToday(…)`, which also drives the bell's unread badge.

**Key effects.** Load: `store.get` → migrate if the schema is stale → sanitise → set. `saveAll`
stamps `schemaVersion`. `notifEngine.check` on load and hourly. `visibilitychange` → re-lock after
60 s hidden. `popstate` → back-button navigation as above.

**`wipeAll()`** — the delete-all handler, passed to `DataTab` as `onWipe`. It lives here because it
must reset `savedStateRef` (a storage-only clear let the next `saveAll()` re-persist everything).
Order matters: ref first, then state, then `await store.waitForPendingWrites()` before
`store.clear()`. It also calls `wipeAttachmentFiles()` and unsubscribes the push relay, wipes `lock` (a wiped
app still asking for a PIN is a tell), keeps only `theme`/`calSystem`/`locale`, and ends on
`setOnboarded(false)` so the result is indistinguishable from a fresh install.

**`toggleDay(iso, patch)`** — null patch = delete + tombstone; flow defaults to `'medium'` only when
the caller passes flow or an entry already exists (a clinical-only write doesn't create a bleed day).
Reads `savedStateRef`. **`setSymptomLevel(iso, sid, level)`** — the canonical write; strips the legacy
`pmsSymptoms/postSymptoms/pp_*` aliases. **`markNotifRead(item)`** — snapshots the item into
`notifRead` via `sanitizeNotifRead` (kept 7 days).

### Pages and sub-pages

- **`src/FastLog.jsx`** — the fast log: `FastLogPanel` only, rendered at the top of the day sheet
  on today. Its empty state is ABSENCE: with nothing
  to offer neither renders. Links to a full form switch the day editor below in the same sheet.
- **`src/DaySheet.jsx`** — the bottom sheet `DayEditor` opens in. Black (#000) with
  re-declared dark tokens in both themes. Two
  states: PEEK (a date tap; ~34vh, no backdrop, month still tappable) and FULL (a section tap, deep
  link, the handle or a swipe up on the head; ~70vh over a blurred 74% backdrop, ~85vh while a
  section is open, via `:has()`). `full` lives in App state (`daySheetFull`), not
  persisted. In the peek the whole sheet takes the vertical swipe and the body does not scroll (a drag up opens it); in full only the head does. The handle's pill is
  invisible (the frames draw none) but the strip is still the expand button, and the day-editor
  panels use the glyph pickers in `components.jsx` (`.glyph-row`/`.glyph-btn`, `SheetHint` lines).
- **`src/Onboarding.jsx`** — the profile-driven onboarding (`profileControls.js`'s question flow);
  also exports `MonthPicker`.
- **`src/ProfileSettings.jsx`** — «پروفایل من», every onboarding answer as an editable row
  (`PROFILE_ONBOARDING_SPEC.md` §9). Renders **`PostpartumSettings.jsx`** (postpartum date,
  breastfeeding, the «در حال حاضر باردارم» toggle; shows `a.lamLikelyEffective`) and
  **`SymptomSettings.jsx`** (the symptom-visibility grid) inline in `DisclosureRow`s, and links to
  `MrsSettings`. Opened as a sub-page from Settings and from profile proposals.
- **`src/MrsSettings.jsx`** — the Menopause Rating Scale form and history. No scoring of its own:
  `mrsScoreFor()` in `engine.js` is shared with Insights. `mrsAssessments` is not an `analyze()`
  input. Sub-page, reached from «پروفایل من».
- **`src/NotifCenter.jsx`** — the `notifications` tab: `notifItemsForToday` as speech-bubble cards;
  a check marks one read (persisted `notifRead`, with the content snapshotted so it still reads the
  same under «دیده‌شده‌ها»). Some items carry an `action` that opens a settings page.
- **`src/NotificationSettings.jsx`** — the notification toggles, rendered inline in the Settings tab.
- **`src/ReportPreview.jsx`** — a preview of the doctor report before export (the
  printed `MedicalReport` is otherwise invisible until printed). Sub-page (`showReport`). It does not
  touch printing.
- **`src/SpotlightTour.jsx`** + **`src/HelpGuideModal.jsx`** — the `?`-button guided tour;
  `HELP_SCREENS` is the per-screen registry and `findTargetElement()` resolves each step's selector
  chain. It opens by itself only once, the Calendar tour right after onboarding (`../AGENTS.md`).

### Tabs (`src/tabs/`)

`tabs/` files import shared modules with `../`.

#### `tabs/Calendar.jsx` — default tab (eager)
Month grid driven by `calendarMonth.js` (Jalali cursor `vy`/`vm` + `vNative` for Gregorian/Hijri),
swiped through `SwipeArea`. Also hosts the headline (`cycleHeadline.js`), `NarengiMascot`,
`DailyHabitCard`, the first-run empty-state CTA, `MicroInsight` and, at the
bottom, `ShareMessage`. **Painted zones come from `forecast.js`** and are left empty when
`a.predictionsSuspended` (postpartum/pregnancy), which also swaps the headline for a plain status
card. **Cell classes:** `today, period, spotting, predicted, fertile, pms-predicted, has-symptoms, sel,
future`; future cells are dimmed and `disabled` (forecasts still tint). **Spotting is its own state**
: `stateOf` returns `'spotting'` before `'period'`, so a `flow:'spotting'` day is a
`--signal-soft` fill with `--signal-on-soft` digits (runs: `.range-pill-spotting`), keeps the fertile overlay
(inset, like PMS/predicted) and is never `pms-predicted`. The legend's extra line shows «لکه‌بینی»
(`calendar.legend.spotting`, `.leg-spotting`) only while the month has a spotting day, beside the dashed
`fertileOpen` item. Cell React key is the `iso`
string, not the day of month. `DayEditor` shows when `sel != null`, inside `DaySheet` (with
`FastLogPanel` above it when `sel === today`); closing the sheet sets `sel` to null.

#### `tabs/Insights.jsx`
Requires ≥2 periods (else an empty state with a "go to calendar" CTA). Renders the cycle summary
and confidence, the pattern notes, the MRS trend (`mrsScoreFor`), period history, and
«گزارش‌های سالانه» (per-year `VisitBrief`). The red «تحلیل کامل سیکل» button under the summary tiles
opens `tabs/CycleAnalysis.jsx` IN PLACE of the summary: trend and accuracy notes
(`summarizeCycleAccuracy`), 3-cycle tiles, cycle-length bars, shortest/average/longest tiles, the
period-intensity area, energy bars, most-logged symptom chips, then `BBTChart`, symptom patterns,
the DRSP summary (`summarizeDrspItems`) and cluster notes. App owns its open flag
(`showFullAnalysis`, in `subPagesRef`) so the phone back button closes it, and `goTab` closes it with
`replaceState` so a tab tap leaves no dead history entry; a standalone mount falls back to local state. Section order
changes often: read the component, not this line. «شدت قاعدگی» is the mean of logged flow tiers, not the maximum day.

#### `tabs/DataTab.jsx`
Backup and restore (plaintext JSON behind a confirmation; encrypted backup with `PassphraseDialog`),
import (merge/replace, foreign apps via `IMPORTERS`, Health Connect), the PDF report and its
`reportInclude` opt-ins and the report preview (`onOpenReportPreview`), rows that open the
`doctor`, `tests` and `breastcheck` tabs, and the data wipe. `targetRow` opens a given row on
arrival (`pendingDataRow`, set from a `?row=` deep link).
**`applyImport(j, mode)`:** `migrateBackup` → `sanitizeDays` → `_m` stamp → merge through `mergeDays`;
the encrypted restore also runs `migrateBackup` + `sanitizeDeleted` — do not omit either. **The wipe
delegates to `App.wipeAll()` via `onWipe`; DataTab must not touch storage itself.** Also exports
`backupPassphraseProblem` (export-only strength check, `../AGENTS.md`). Restores the twin key only on
a replace import outside decoy.

#### `tabs/DoctorPage.jsx` and `tabs/TestsPage.jsx`
Real tabs (`doctor`, `tests`) reached from the Data tab. DoctorPage has two subtabs: a doctor
address book (`DoctorsSubPage`; for Persian it can be pre-seeded from **`src/defaultDoctors.js`**, which is empty in this
repository; a build's own list is labelled «پیشنهادی» — "suggested", never "safe"; read that file's header)
and a per-visit journal (`VisitsSubPage`, separate from `doctorVisits`, which only drives the
annual-visit reminder). TestsPage is one list of test results. Both keep their add-form always
visible and submit it from the toolbar "+" through the HTML `form="…"` attribute; attachments go
through `attachments.js`, keyed by `attachmentId`. `tests` has no engine consumer.

#### `tabs/BreastCheckPage.jsx` + `src/breastCheck/`
The breast self-check, a real tab (`breastcheck`) reached from the Data tab and the notification
centre. `breastCheck/breastCheck.js` is pure (schedule, reminder cadence, the life-stage
eligibility allowlist, record sanitiser) and is shared by `App.jsx`, `notifications.js` and `sw.js`;
`statusCopy.js` turns a schedule into words; `illustrations.jsx` holds three schematic SVGs (never
rendered under decoy); `breastGuide.<locale>.js` is the guide, loaded for her locale only. Persisted
archive: `breastChecks`. Notifications: `NOTIFICATIONS_AND_PUSH.md`; decoy and storage:
`SECURITY_AND_STORAGE.md`.

#### `tabs/Settings.jsx` — the `settings` tab
Card-grouped rows: language (a `DisclosureRow` listing `availableLocales()`), calendar system
(Hijri only when `hijri.isAvailable()`), theme, the enabled optional tabs, «پروفایل من» (opens
`ProfileSettings`, where the tracking goal and every other profile answer live), notifications
(`NotificationSettings` inline), the PIN lock (`LockSettings` inline), install
(`InstallSettingsRow`), restart onboarding, and the privacy policy.

#### `tabs/Games.jsx` + `src/games/` — the Rest tab («استراحت»)
`Games.jsx` mounts `GamesHub` with `{games, onUpdate}`; `onUpdate` re-validates every partial update
through `sanitizeGames`. Non-clinical. Assets: five yoga-pose WebPs and the ambient recordings in
`games/assets/`. `GAMES_HUB_SPEC.md` is cited by files here but was never committed; `gamesContent.jsx`
+ `GamesHub.jsx` are the only spec.

| File | Notes |
|------|-------|
| `gamesContent.jsx` + `gamesContent.<locale>.js` | `breathPatterns`, `yogaPoses`, `groundingSteps` (with each sense's name), `ambientTracks` (with a tagline), `careOrgs`, per locale. Persian's `CARE_ORGS` are Iranian organisations, every other locale's the international set, each in a group (women / children / animals / nature); Instagram handles and donation pages live once in `ORG_LINKS`, each read off the organisation's own site (`test/care-orgs.test.js`). **The yoga poses are not yet clinician-reviewed.** |
| `softNoise.js` | Pure stereo pink-noise generator for the noise track (`test/soft-noise.test.js`). |
| `AmbientPlayer.jsx` | `useAmbientSound` (the engine — owned by `GamesHub`, so sound outlives the Listen page) and `ListenPlayer` (the page: favourites first in skip order). Rain, waves and piano are public-domain recordings (Opus first, MP3 fallback), fetched lazily and cached by `sw.js`; noise comes from `softNoise.js`. One decoded track in memory; the AudioContext is suspended when idle. Falls back to a synth before a recording's first fetch. Sources, build script and runtime budget: `docs/AMBIENT_AUDIO_SOURCES.md`. Track ids stay in sync across `ambientTracks`, `FILE_TRACKS` and `sanitizeGames`' whitelist (`test/ambient-tracks.test.js`). |
| `BreathingGuide.jsx` | Six-petal flower; each petal's CSS transition lasts the phase, so the motion is the timer. Stops itself after five rounds. |
| `YogaFlow.jsx` / `Grounding.jsx` | One-step-at-a-time walkthroughs; YogaFlow swipes through `SwipeArea`, Grounding steps with ‹ ›. No persisted progress. |
| `DotsGame.jsx` + `dotsLogic.js` | Dots and boxes against Dashtaan, 8×10 dots (≈44px gaps on a 360px phone). Rules and Dashtaan's greedy move choice are pure (`test/dots-game.test.js`). |
| `TicTacToe.jsx` · `MemoryMatch.jsx` · `SimonGame.jsx` | Minimax with a `normal` random move; a 12-pair grid that persists fewest moves; sequence memory with its OWN AudioContext, closed on unmount. |
| `CarePage.jsx` | The Care page: one list of organisations — animals, women, nature, children, no headings — each with a «کمک مالی» donation link and, where verified, an Instagram link — all outbound (`noopener noreferrer`), nothing fetched. |
| `GamesHub.jsx` | Eight-tile hub (Breath, Stretch, Feel, Listen, Win, Remember, Cards, Care), the × close, the Win page's dots/tic-tac-toe switch, and the ambient engine. |

#### `tabs/Screening.jsx` + `src/screening/`
Sixteen self-assessment tools. `screening.<locale>.js` is **GENERATED** from the website by
`scripts/extract-screening.cjs` and carries a DO-NOT-EDIT header; app-side additions go in
`screeningMeta.js` (title/description overrides, `TIMEFRAME` anchors, `deriveClinicalCode`,
`estimateMinutes`). Roughly 11 of the 16 are externally validated instruments (PHQ-9, GAD-7, ISI,
PSST, Whooley+GAD-2, HMB, 4Ds, 3IQ, FINDRISC, IOF, MRS) and 5 are app-authored checklists.
`deriveClinicalCode` badges only tools whose own title carries a real instrument name (overrides:
`endo`→4Ds, `findrisc`→FINDRISC). `TIMEFRAME` anchors only the genuinely recall-window instruments;
`isi`'s is 2 weeks, `perinatal`'s 1 month.

**Two safety properties that must not be refactored away:**
- **`phq9` declares `selfHarmIndex: 8`.** A positive answer interrupts the auto-advance, shows a
  support note that needs a manual «continue», and repeats it at the result so a reassuring total
  cannot bury it (`selfHarmOpen` / `selfHarmPositive`).
- **`perinatal` uses Whooley + GAD-2 rather than EPDS for licensing reasons.** Swapping in EPDS is a
  licensing decision, not a clinical upgrade.

#### `tabs/Wiki.jsx` + `src/wiki/`
The website's health encyclopedia. `wiki.<locale>.js` is generated (`scripts/extract-wiki.cjs`;
English via `scripts/build_wiki_en.cjs`), `wiki.groups.js` carries the site's grouping and order,
`wikiMeta.js` reading-time helpers, `wikiIllustrations.jsx` the article SVGs (`getWikiIllustration`).
Same DO-NOT-EDIT discipline as `screening/`.
Search is `wiki/wikiSearch.js` (pure; ZWNJ as a space, word-start matching, synonym groups from
`wiki/wiki.synonyms.fa.js`); `WikiSearch.kt` and `WikiSearch.swift` are its ports, held to the same
results by `test/fixtures/native-parity/wiki-search-golden.json` (generated by
`scripts/native-content.mjs` from `test/fixtures/wiki-search-queries.json`). `wiki/wikiAudience.js`
is the adolescent ALLOWLIST (`lifeStage: 'menarche'` sees only `TEEN_VISIBLE_ARTICLES`; every article
must be in one of its two lists). Illustrations are keyed by question index, so a new question goes
after illustrated ones (`test/wiki-illustration-anchors.test.js`).

**The wiki outside its tab.** The tab stays off by default; `WikiPage.jsx` renders
`<Wiki embedded>` as a history-backed `.notif-page`, opened by `App.jsx` `openWiki(target)` with
`{articleId}`, `{check}` or `{search}`. Openers (`wikiOpeners`) are all null under decoy. Entry
points: the article link on the notification centre's long-cycle card (`lateArticle` in `feed.js`;
until 2026-12-23 it stood on a «past your usual date» card on Calendar, which is gone: `LatenessNote` now shows
only at the top of the pregnancy-test article, and in an unusually long cycle the headline opens the bell), the
missed-dose link in `ContraceptionControl`, the «سؤال داری؟» box on Insights (only while the tab is
off), and the danger-sign check launcher on the three warning cards. The check is `DangerCheck.jsx`
over `dangerCheck.js`, which also owns the cards' sign lists. "For you" blocks at the top of an
opened article come from `personalNotesFor()`.

**Keeping the synonym list alive.** Dashtaan records nothing about what women search for, so new
words can only come from public questions. Every 3–6 months: collect fresh forum questions with the
same audit prompt; re-run the question mapping against the app; every question marked "answered, but
her words are missing from the app" becomes a synonym phrase in an existing group (or a new group
whose FIRST word appears in the encyclopedia — `test/wiki-search.test.js` enforces that), plus one
real search in `test/fixtures/wiki-search-queries.json`; then `node scripts/native-content.mjs`.

#### Tab registry

See §7.

### `src/index.css` — plain Vite CSS (no Tailwind, no CSS modules)
All styling, keyed off two variable blocks (`:root` / `[data-theme="dark"]`). Components use
`className`s and never hardcode colours inline except a few one-off SVG chart strokes. §4a has the
palette. **Gotcha:** hover-only rules must be wrapped in `@media (hover:hover)`, or touch devices stay
stuck in `:hover` after a tap.

---

## 3. Data Flow

```
User action → App: toggleDay() / setSymptomLevel() / saveAll({...})
  → state → saveAll() → store.set() → IndexedDB + localStorage mirror
  → displayDays = applyDecoyStrip(isDecoy, days)   (strips sex, notes, drsp, pain.note under decoy)
  → a = analyze(displayDays, …all eleven arguments; sw.js passes the same)
  → props to tabs {a, displayDays, …}. Games tab gets {games, onUpdate} only (no a/days).
```
**Load:** `store.get` → migrate if schema stale → sanitize → state. **Import:** `applyImport` →
`migrateBackup` → sanitize → `mergeDays` (merge) or replace; foreign apps go through `importers.js`
first. Format contract: `EXPORT_SCHEMA.md`.
**Notifications (two channels):**
- OS notifications: on load + hourly in the page, and in `sw.js` on `periodicsync`/`push` while the
  app is closed: `notifEngine.check` → `wrap` (generic if `hideContent`) → `fire` (once-per-day
  de-dupe in IndexedDB, shared by both threads) → `showNotification` (or the native plugin on
  Android). The push relay only wakes the worker; it carries no content.
- In-app: `notifItemsForToday` → header bell badge + `NotifCenter` feed; read state in `notifRead`.

---

## 4. Key design constraints (must never be violated)
| Constraint | Why |
|------------|-----|
| No accounts; her data never leaves the device | Coercion threat model. On-device only (IndexedDB + localStorage mirror). The one network call is the content-free push relay, on by default (`../PRIVACY.md`). |
| `engine.js` stays pure | Unit-testable standalone. |
| `analyze()` runs on `displayDays` | Decoy mode: engine can't derive stripped fields. |
| `PHASE_EXPLANATIONS` stays `{title,text}` JSX | XSS protection — no HTML + dangerouslySetInnerHTML. |
| Clinical copy needs native-speaker + clinician review | Any edit re-opens review. `SAFETY_NOTE` additionally needs specialist (not clinician) review if a hotline/resource is ever added. |
| Hooks before early returns | Rules of Hooks (LockSettings history). |
| Date fixes go in `date-core.js` ONLY | Single source; `engine.js`/`format.js` re-export. Copy it beside any throwaway `engine.js` copy. |
| Touch targets ≥44px; logical CSS props; `flex-start/end` over physical `left/right` | Low-end old-WebView audience. |
| The design system is the visual principle | See §4a. |

### 4a. Color palette (`src/index.css`, current)
Source of truth: the design draft. Defined once in `:root`:
`--tangerine #CC4429`, `--cobalt #1A69C9`, `--violet #9717EC` (sampled from the design's CSS export), neutrals `--paper #FFFFFF` / `--smoke #F5F5F5` / `--almond #EDDCC6` /
`--ink #141414`.
- **`--signal` is a FILL colour. For text, use `--signal-text`**. The brand
  tangerine is not readable as small text against the page background in either theme — measured
  4.35:1 in light on `#F5F5F5` and 3.88:1 in dark on `#141414`, both under the 4.5:1 AA bar for
  normal-size text. No single value satisfies both themes, so `--signal-text` is per-theme:
  `#C74228` light, `#F55231` dark. The dark value clears the NAV surface `#242424` (4.53:1), not
  merely the page background — `#E04B2D` cleared the page and still failed the nav at 3.85:1, which
  is the same "tuned for one surface, reused on another" trap `--text-dim` fell into (it was
  `#707070`, fine on white at 4.95:1 but only 3.69:1 on `--almond`; now `#626262`). **Check a new
  colour against every surface it lands on, not just the page background.**
- **Semantic mapping:** `--signal` (period) = tangerine; `--signal-soft` + `--signal-on-soft` (spotting on the
  Calendar) = its wash and the text measured on it; `--pms-color` = cobalt;
  `--follicular`/`--ovulation`/`--fertile-line` = violet. `--*-soft` washes are theme-aware (light
  washes in light mode, darkened in dark mode). Use the tokens, never a literal hex, in components.
  Generic `--violet-soft`/`--violet-line` alias the same values as
  `--ovulation-soft`/`--ovulation-line` for non-phase uses of violet (e.g. Onboarding's privacy box).
- `--cta`/`--cta-text`: primary action pill (ink/white in light, smoke/ink in dark). `.btn-signal`
  consumes these, not `--signal`.
- All `--shadow-*` are `none`; language is flat + outlined. A few neutral box-shadows remain
  (drawer, toast, nav float) deliberately.
- **Touch-target technique — invisible `::before` hit-area expansion.** Several controls need a
  visually small circle (matching the design draft) but must still meet the 44px minimum. Rather
  than growing the visible shape, the pattern (`.phase-info-btn`, `.cal-nav .iconbtn`,
  `.ncard-check`) is `position:relative` on the visible element + a
  `::before{content:'';position:absolute;inset:-Npx}` sized so the hit area reaches ~44px, leaving
  the drawn circle untouched. Use this instead of making something visually bigger than the draft
  intends.
- **Known deliberate deviations from the draft:** no contiguous calendar range pills yet (needs
  run-position classes in `Calendar.jsx`); the wordmark is synthetic-bold Vazirmatn 700 (no
  Koulen-style Persian display face bundled); the nav keeps small text labels for accessibility
  (the draft is icon-only).
- Radii: cards ~24px, buttons/nav/chips full pills (999px). Calendar cells are borderless circles
  (period = filled tangerine, PMS = cobalt outline, predicted = dashed tangerine, today = ring).
- The old "ink-on-almond" pinned-text override is gone — `--*-soft` washes flip with the theme, so
  text on them uses normal theme variables.

---

## 5. Security model

`SECURITY_AND_STORAGE.md` is the spec: PIN, decoy, encrypted backup, wipe and storage durability.

---

## 6. Verification
```bash
npm run lint       # oxlint: no-undef, import/named, Rules of Hooks
npm test           # 0 failures is the bar
npm run build      # Vite production build (strict import paths)
npm run dev        # localhost:5173
npm run backtest   # prediction-accuracy backtest over the synthetic cohorts; pass an exported
                   # backup by absolute path, from outside the repo, to score real history
```

---

## 7. The tab model

**Three pinned tabs plus a two-slot optional pool.** `PINNED_TAB_IDS=['calendar','insights','data']`
always render; `OPTIONAL_TAB_IDS=['games','screening']` compete for `MAX_OPTIONAL_TABS=2` slots, and
`DEFAULT_ENABLED_TABS=['games','screening']`. Calendar is the default. `enabledTabs` is persisted and
its sanitizer is total: unknown ids are dropped, so a backup from a build with a different tab set
cannot enable a tab this build does not have.

Two more `tab` values have no bottom-nav button and are reached from header icons: the bell opens
`notifications` (`NotifCenter`; items with an `action`/`actionLabel` open a settings page directly)
and the gear opens `settings` (`Settings.jsx`). Both are real tabs, not overlays, so the header and
bottom nav stay visible. There is no Today tab: day logging is `DayEditor`, reached from Calendar.

- **`src/tabs/Screening.jsx`**: 16 self-assessment tools, about 11 of them externally validated
  instruments (PHQ-9, GAD-7, ISI, PSST, Whooley+GAD-2, HMB, 4Ds, 3IQ, FINDRISC, IOF, MRS) and 5
  app-authored checklists. `screeningMeta.js`'s `deriveClinicalCode` badges only tools whose own title
  carries a real instrument name. **`phq9` carries `selfHarmIndex: 8`**: a positive answer there
  stops the auto-advance, shows a support note that needs a manual tap to continue, and repeats at
  the result so a reassuring total cannot bury it. Do not turn it into a scored item. `perinatal`
  uses Whooley+GAD-2 rather than EPDS for licensing reasons. Content is generated from the website
  (`scripts/extract-screening.cjs`) with DO-NOT-EDIT headers; app-side additions go in
  `screeningMeta.js`.
- **The wiki is not a tab.** It opens only as `WikiPage.jsx`, from the Insights search box and
  in-app links. Every opener is null under decoy, and an adolescent sees only `wikiAudience.js`'s
  allowlist. Content is generated by `scripts/extract-wiki.cjs`.

**No automatic diagnostic inference.** An earlier Bayesian expert system was removed because its
priors came from already-symptomatic cohorts and its pelvic-pain node had no "nothing wrong" state:
it could never conclude "you're fine". Its job is split between the Screening tab (instruments she
chooses to take) and `clinicalCoOccurrence` (which reports co-occurrence and computes no
probability). Any proposal for automatic inference over the logs must answer the missing
null-hypothesis problem first.

**Help tour.** The header `?` opens a per-screen spotlight tour (`src/SpotlightTour.jsx`,
`HELP_SCREENS` in `src/HelpGuideModal.jsx`, one selector fallback chain per step resolved by
`findTargetElement()`). A step highlighting the wrong thing almost always means a stale selector.
The Calendar tour opens by itself once, right after onboarding (`firstTourPending`), gated on
not-decoy, unlocked, tab=calendar and `!seenTours.calendar`; nothing else opens unprompted.
