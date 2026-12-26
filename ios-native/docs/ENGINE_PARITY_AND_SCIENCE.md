# Clinical Engine Parity & Science (`ios-native/`)

This document summarizes the clinical algorithms implemented in Swift for `ios-native/` (`CycleEngine.swift`, `DrspAndMrsEngine.swift`, `ForecastAndProfile.swift`, and `BreastCheckTwinAndImporters.swift`).

The iOS engine is a **faithful, zero-drift Swift port** of the Android native Kotlin engine (`android-native/`), which is itself a direct port of the Dashtan PWA JavaScript engine (`src/engine.js`). All mathematical, clinical, and scoring invariants are preserved identically.

---

## 1. Lineage & Scientific Provenance

The scientific authority and constant provenance are detailed in the root documentation:
- Root Scientific Explainer: [`../../docs/ENGINE_SCIENCE_EXPLAINER.md`](../../docs/ENGINE_SCIENCE_EXPLAINER.md)
- Android Parity Reference: [`../../android-native/docs/ENGINE_PARITY_AND_SCIENCE.md`](../../android-native/docs/ENGINE_PARITY_AND_SCIENCE.md)

---

## 2. Core Clinical Invariants Preserved in Swift

### 2.1 Bleed Clustering & Episode Classification
1. **Contiguous Clustering & 1-Day Bridge**: Logged flow days (`spotting`, `light`, `medium`, `heavy`) within 1 day (`diff <= 1`) form raw runs. Adjacent clusters separated by a 1-day dry gap (`diff <= 2`) merge **only** when their flow intensity tier matches (`(maxRank <= 1) == (nextMaxRank <= 1)`), preventing premenstrual spotting from prematurely shifting Day 1 of menses.
2. **Premenstrual Spotting Split (`PREMENSTRUAL_SPOTTING_MIN_DAYS = 2`)**: Any run starting with `>= 2` days of `"spotting"` followed by true flow (`light`, `medium`, `heavy`) is split into a `"premenstrual-precursor"` spotting episode and the true `"period"` episode.
3. **Two-Pass Thermal-Shift Classification**:
   - Pass 1 classifies episodes using `POP_LUTEAL_DEFAULT = 12` (Mitake 2023 Sensiplan anchor).
   - Once `>= 3` ovulatory luteal observations (`7..20` days) exist, Pass 2 reclassifies episodes using Empirical Bayes shrunk `personalLutealClassification` (`LUTEAL_SHRINKAGE_K = 9.0 / 7.84`).
4. **Postpartum Lochia Reclassification**: Any bleed starting within `0..42` days after `postpartumSince` is reclassified to `classification = "spotting"`, `reason = "postpartum-lochia"`.

### 2.2 Sensiplan BBT Thermal Shift (`detectThermalShift`)
- Ignores BBT readings on days with disturbances (`disturbances.count > 0`) or hormonal contraception (`hormonalContraception == true`).
- Requires at least 6 valid readings in the cycle and 3–6 baseline readings within 12 days before `firstHigh`:
  - **Standard rule**: 3 consecutive readings above `coverline` within 5 days, with the 3rd reading `>= coverline + 0.2 °C` (`strength = "clear"` if 6 baseline days, `"weak"` if 3–5 baseline days).
  - **Exception 1 (`lowThirdValue`)**: 6 baseline days + 4 consecutive readings strictly above `coverline` within 6 days (`strength = "weak"`).
  - **Exception 2 (`transientDrop`)**: 6 baseline days + 4 readings within 6 days where `a > coverline`, exactly 1 dip `<= coverline` among `[b, c]`, and the 4th reading `e >= coverline + 0.2 °C` (2026-12-22; before, `e` could be the dip and any of the three could carry the +0.2) (`strength = "weak"`).
- **Mucus Corroboration**: Eggwhite mucus peak within `±3` days adjusts confidence score (`+3` up to `92` for clear, `+10` up to `86` for weak; `-8` floored at `60` when discordant).

### 2.3 Contraception & Transition Exclusions
- **Hormonal vs. Non-Hormonal**:
  - `contraception` is `true` **only** for ovulation-suppressing hormonal methods (`shortActing`, `larc`, `injectable`).
  - `contraceptionActive` is `true` for **any** active method including `copperIud`. Copper IUD users maintain full thermal shift, LH, and fertile window tracking.
  - Whitelist for missable doses: `shortActing` and `injectable`.
- **Phase Claim Guards**: Blocked during suspended predictions, unusually long cycles, late injectables, or recent pregnancy ends. On hormonal contraception, only `"menstrual"` is claimable. Overdue periods (`phase == "pms"` and `daysToNext < 0`) return `nil`.

### 2.4 C-PASS DRSP, MRS, PBAC, WALIDD, & Co-Occurrence
- **C-PASS DRSP**: Evaluates 20 items and 8 core PMDD items (`1..8`). Span adherence requires `ceil(5/7 * windowLen)` logged days in both pre- and post-menstrual windows.
- **PBAC & WALIDD**: Standard scoring tables for pads, tampons, clots, flooding, and dysmenorrhea pain impact.
- **5-Axis Clinical Co-Occurrence**: Evaluates exactly 5 pathology axes (`pain`, `bleedVolume`, `bleedPattern`, `vulvovaginal`, `ovulation`) requiring `>= 2` active axes.
- **Half-Up Rounding**: `CycleEngine.jsRound(x)` (`floor(x + 0.5)`) ensures exact numeric parity across JavaScript, Kotlin, and Swift without `.5` edge divergence.

---

## 3. Pure Function & Concurrency Contract

In Swift 6:
- The entire engine layer is pure, deterministic, and free of side effects.
- Input requests and output results are immutable `Sendable` structs.
- No locale formatting or translation occurs within the engine layer; only semantic enum keys and structured metrics are returned.
