# Clinical Engine Parity & Science (`android-native/`)

This document summarizes the clinical algorithms in `CycleEngine.kt`, `DrspAndMrsEngine.kt`, `ForecastAndProfile.kt`, and `BreastCheckTwinAndImporters.kt`, and how parity with `../src/engine.js` is maintained.

---

## 1. Core Clinical Invariants Preserved from `src/engine.js`

### 1.1 Bleed Clustering & Episode Classification
1. **Contiguous Clustering & 1-Day Bridge**: Logged flow days (`spotting`, `light`, `medium`, `heavy`) within 1 day (`diff <= 1`) form `rawRuns`. Adjacent clusters separated by a 1-day dry gap (`diff <= 2`) merge **only** when their flow intensity tier matches (`(maxRank <= 1) == (nextMaxRank <= 1)`), preventing premenstrual spotting from shifting true menses onset (`Day 1`) earlier.
2. **Leading Spotting Split (`PREMENSTRUAL_SPOTTING_MIN_DAYS = 2`)**: Any run starting with `>= 2` days of `"spotting"` followed by real flow (`light`, `medium`, `heavy`) is split into a `"premenstrual-precursor"` spotting episode and the true `"period"` episode.
3. **Two-Pass Thermal-Shift Classification**:
   - Pass 1 classifies episodes using `POP_LUTEAL_DEFAULT = 12` (Mitake 2023 Sensiplan `firstHigh` anchor).
   - Once `>= 3` ovulatory luteal observations (`7..20` days) exist, Pass 2 reclassifies episodes using Empirical Bayes shrunk `personalLutealClassification` (`LUTEAL_SHRINKAGE_K = 9.0 / 7.84`).
4. **Postpartum Lochia Reclassification**: Any bleed starting within `0..42` days after `postpartumSince` is reclassified to `classification = "spotting"`, `reason = "postpartum-lochia"`. Even if lochia is the only bleed logged, `realRunsFrom` preserves `reason = "postpartum-lochia"` and reports `cycleLengthMeasured = false`, `periodLengthMeasured = false` (`test/case-review-regressions-1.test.js`).

### 1.2 Sensiplan BBT Thermal Shift (`detectThermalShift`)
- Ignores BBT readings on days with `disturbances.isNotEmpty()` or `hormonalContraception == true`.
- Requires at least 6 valid readings in the cycle and a baseline of 3–6 readings within 12 days before `firstHigh`:
  - **Standard rule**: 3 consecutive readings above `coverline` within 5 days, with the 3rd reading `>= coverline + 0.2 °C` (`strength = "clear"` if 6 baseline days, `"weak"` if 3–5 baseline days).
  - **Exception 1 (`lowThirdValue`)**: 6 baseline days + 4 consecutive readings strictly above `coverline` within 6 days (`strength = "weak"`).
  - **Exception 2 (`transientDrop`)**: 6 baseline days + 4 readings within 6 days where `a > coverline`, exactly 1 dip `<= coverline` among `[b, c]`, and the 4th reading `e >= coverline + 0.2 °C` (2026-12-22; before, `e` could be the dip and any of the three could carry the +0.2) (`strength = "weak"`).
- **Mucus Corroboration Confidence Adjustment**:
  - When an `eggwhite` peak occurs within `±3` days of `shift.ovulationDate`, `mucusCorroboratesShift = true` boosts confidence (`+3` up to `92` for `"clear"`, `+10` up to `86` for `"weak"`).
  - When outside `±3` days, `mucusCorroboratesShift = false` applies `-8` (floored at `60`).

### 1.3 Contraception, Pregnancy, & Transition Exclusions
- **Hormonal Recalibration Windows**: Stopping `shortActing` (`2` cycles / `60` days), `larc` (`2` cycles / `90` days), or `injectable` (`3` cycles / `300` days) excludes transition intervals from cycle statistics; withdrawal bleeds within `7` days of stopping a hormonal method (`WITHDRAWAL_BLEED_DAYS = 7`) are excluded from `periodLength` and `cycleHistory` (`periodLen = null`).
- **Injectable Auto-Lapse & Late Warning**: `injectable` (DMPA) warns at `> 105` days (`INJECTABLE_LATE_THRESHOLD_DAYS = 105`, `injectableLate = { daysSince }`), activates missed-dose fertility guard between days `106..111`, and auto-lapses at `112` days (`INJECTABLE_LAPSE_DAYS = 112`).
- **Pregnancy End Bleeds**: Any bleed starting within `21` days of `episode.endedOn` (`PREGNANCY_END_BLEED_WINDOW = 21`) is recorded in `pregnancyEndBleedStarts` and excluded from `cycleLength` and `periodLength` averages; `recentPregnancyEnd` suppresses `unusuallyLongCycle` and PMS claims for `42` days (`PREGNANCY_END_CARD_DAYS = 42`).

### 1.4 C-PASS DRSP, MRS, PBAC, WALIDD, & 5-Axis Co-Occurrence
- **C-PASS DRSP (`DrspAndMrsEngine.evaluateDrsp`)**:
  - Scores the 20 C-PASS items (`1..19, 21`) and 8 core PMDD mood items (`DRSP_CORE_NS = {1..8}`).
  - Span adherence requires `ceil(5/7 * windowLen)` days with `>= 1` core item rated in both the premenstrual window (`premA..premB`, clamped to `max(prev.end + 1, prev.start + 10)`) and post-menstrual window (`onset + 3 .. onset + 9`).
  - Individual items with fewer than required ratings receive `verdict = "insufficient"`; rated items evaluate all 4 C-PASS dimensions (`severity: premMax >= 4`, `duration: count(>=4) >= 2`, `change: (premMean - postMean) / (userMaxRatingEver - 1) * 100 >= 30%`, `clearance: postMax <= 3`).
- **PBAC & WALIDD**:
  - `pbacDayScore`: pads (`1, 5, 20`), tampons (`1, 5, 10`), clots (`1, 5`), flooding (`5`). Episode total `>= 100` triggers `pbacPossibleMenorrhagia`.
  - `waliddFor`: sums Working ability (`0..3`), Location sites (`0..2`, mapping `lower_abdomen` & `pelvic` to `lowerAbdomen` and `lower_back` to `lumbar`), Intensity (`1..3`), and Days of pain (`1..3` over `[start - 1 .. end]`).
- **$O(W)$ Bounded Window Scanning (`DateCore.forEachIsoInRange`)**:
  - `evaluateDrsp`, `vaginalSymptomNoteFor`, `painPatternNoteFor`, and `CycleEngine.analyze` (`symptomPatterns`) step across each cycle window via `DateCore.forEachIsoInRange(winStart, winEnd)` and query `days[iso]` in $O(1)$ rather than iterating over the entire `days` map for each historical episode.

---

## 2. Drift Verification

> The real check is `CycleEngineGoldenTest.kt`, which replays `../test/fixtures/native-parity/analyze-golden.json` (written by `node ../scripts/native-parity-golden.mjs` from the real `src/engine.js`). The paragraph below described a QuickJS harness that never ran: the dependency did not resolve and nothing imported it, so the whole test target failed to compile. `compareCoreClinicalOutputs` compares a Kotlin result with another Kotlin result.

`HeadlessJsEngineBridge` builds a standalone IIFE bundle from `../src/date-core.js` and `../src/engine.js` (`buildStandaloneJsBundle` / `loadBundleFromRepo`) and exposes `compareCoreClinicalOutputs(actual, expected)` so JUnit tests can assert field-by-field equality between the Kotlin engine and reference test vectors. In `app/build.gradle.kts`, `app.cash.zipline:quickjs-android` is scoped to `testImplementation` so release APKs remain free of native QuickJS `.so` libraries.
