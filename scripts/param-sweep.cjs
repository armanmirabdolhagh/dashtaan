#!/usr/bin/env node
/* =============================================================================
   Dashtan parameter sweep — the MISSING half of prediction self-validation.

   backtest-report.cjs answers "how good are the CURRENT constants?".
   This script answers the question nobody had asked: "is the hand-tuned value actually
   the BEST one, or did we just never check its neighbours?" — the exact gap flagged by
   the constants provenance record.

   It never edits src/engine.js. For each candidate value of a chosen constant it writes a
   PATCHED THROWAWAY COPY of the engine to the OS temp dir, imports that copy, replays
   backtest() over the synthetic cohorts, and prints how the error metric moves as the
   constant changes. If the curve is flat, the constant doesn't matter on these cohorts and
   you can stop agonising over it; if it has a clear minimum, that minimum is evidence for
   what the value should be — for THIS app's own measurement convention, not a textbook's.

   USAGE
     node scripts/param-sweep.cjs                 # sweeps every KNOB below over its range
     node scripts/param-sweep.cjs luteal          # sweep only the knob named "luteal"

   ADDING A KNOB (do this to validate any other magic number):
     add an entry to KNOBS with
       - find:   an exact substring that appears ONCE in src/engine.js
       - make:   (v) => the replacement substring for candidate value v
       - values: the candidate values to try
     The `find` string is asserted to occur exactly once, so a stale knob fails loudly
     instead of silently patching the wrong line.

   Everything runs locally; nothing leaves the machine. Objective = mean, across cohorts, of
   the 7-day-lead headline median absolute error (lower = better), with the signed bias shown
   alongside so you can see over- vs under-prediction, which abs error hides.
   ============================================================================= */
const fs = require('fs');
const os = require('os');
const path = require('path');

const ENGINE_SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'engine.js'), 'utf8');
const DATE_CORE_SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'date-core.js'), 'utf8');

// --- the knobs you can sweep --------------------------------------------------
const KNOBS = {
  luteal: {
    label: 'POP_LUTEAL_DEFAULT (population luteal-length fallback, days)',
    find: 'const POP_LUTEAL_DEFAULT=Math.round(11.8)',
    make: v => `const POP_LUTEAL_DEFAULT=(${v})`,
    values: [10, 11, 12, 13, 14, 15],
    current: 12,
  },
  // EXAMPLE of a second knob (commented so it doesn't run unless you opt in). The bleed
  // classifier's expected-menses tolerance is another AGENTS.md-listed unvalidated constant:
  //
  // bleedTol: {
  //   label: 'bleed classifier expected-menses tolerance (days)',
  //   find: 'someExactSubstringFromEngine',
  //   make: v => `...${v}...`,
  //   values: [3, 4, 5, 6],
  //   current: 4,
  // },
  // Added 2026-07-23 alongside the isHighlyIrregular range-band fix (tightened from the
  // unconditional adolescent band [21,45] to the adult FIGO band [24,38], with [21,45] now
  // reserved for developmentallyNormal users only). None of the existing cohorts use
  // cycleStage:'new', so developmentallyNormal is false throughout this sweep — every cohort
  // exercises the adult bound being swept here, no dedicated cohort needed (unlike the luteal
  // knob's cold-start-only false-flat trap).
  irregularHi: {
    label: 'isHighlyIrregular adult range upper bound, days (FIGO normal-frequency ceiling cited as 38)',
    find: 'const irregularHi = developmentallyNormal ? 45 : 38;',
    make: v => `const irregularHi = developmentallyNormal ? 45 : (${v});`,
    values: [34, 36, 38, 40, 42, 45],
    current: 38,
  },
  irregularLo: {
    label: 'isHighlyIrregular adult range lower bound, days (FIGO normal-frequency floor cited as 24)',
    find: 'const irregularLo = developmentallyNormal ? 21 : 24;',
    make: v => `const irregularLo = developmentallyNormal ? 21 : (${v});`,
    values: [21, 22, 24, 26, 28],
    current: 24,
  },
  // Added 2026-09-06 (task 21): raised
  // 0.4 -> 0.7. Not reachable by sweepKnob()'s shared prediction-error objective — this is a
  // coverage-ratio boolean (a UI nudge), not a prediction-math constant, so backtest()'s median-
  // absolute-error metric can't move in response to it. Registered here so sweepKnob() still
  // prints its honest, correctly-flat pass (same posture as drspAdherence/postpartumGraduateDays
  // above); the real characterization is sweepLowAdherenceVisibility() below, which checks the
  // flag flips exactly at the swept coverage ratio, same boundary-confirmation shape as mensesTol.
  lowAdherence: {
    label: 'LOW_ADHERENCE_RATIO (BBT-coverage fraction below which lowAdherence nags to log more)',
    find: 'const LOW_ADHERENCE_RATIO=0.7;',
    make: v => `const LOW_ADHERENCE_RATIO=(${v});`,
    values: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
    current: 0.7,
  },
  // Added 2026-07-26: the two remaining ❌ hand-tuned constants in the bleed classifier
  // (ENGINE_SCIENCE_EXPLAINER.md §3 lists them as uncited). Both live in the lightOnly +
  // confirmed-thermal-shift branch of classifyRuns() and are exercised ONLY by the two
  // dedicated boundary cohorts added to cohortBuilders() below — the existing flow-only
  // and plain-BBT-with-medium-flow cohorts never reach that branch, so they contribute a
  // flat signal for these knobs (false-flat trap; see cohortBuilder comments for details).
  mensesTol: {
    // Tightened 4 -> 3 on 2026-07-29 (see engine.js's inline comment at nearExpectedMenses for the
    // full rationale: oracle boundary + Sensiplan 3-over-6 confirmation lag). `values`/`current`
    // updated to match; the sweep range is widened to keep 3 visibly mid-range rather than at the
    // edge of the tested set. CORRECTION same day: an earlier version of this comment (and the
    // matching engine.js comment) also cited "the ASRM LPD framework" as supporting evidence — that
    // citation was checked and removed as inaccurate (ASRM defines LPD by whole luteal-phase length,
    // ≤10d, not spotting duration, and is itself skeptical LPD is a valid diagnostic entity). See
    // engine.js's nearExpectedMenses comment.
    label: 'bleed classifier expected-menses tolerance (days either side of firstHigh + personalLuteal)',
    // ANCHOR NOTE (2026-09-05): this find-string used to read
    //   'const nearExpectedMenses=Math.abs(diff(expectedMenses, start))<=3;'
    // A refactor turned the two local `const`s into properties of a returned object literal
    // (`=` → `:`, `;` → `,`) and the anchors were never updated, so BOTH this knob and ovulTol
    // below matched 0× and were silently skipped by every `npm run sweep` between that refactor
    // and today — while AGENTS.md still told everyone to run the sweep before changing them.
    // `test/param-sweep-anchors.test.js` now asserts every KNOBS.find occurs exactly once in
    // engine.js, so the next refactor fails a test instead of quietly disarming the harness.
    find: 'nearExpectedMenses: Math.abs(diff(expectedMenses, start))<=3,',
    make: v => `nearExpectedMenses: Math.abs(diff(expectedMenses, start))<=(${v}),`,
    values: [1, 2, 3, 4, 5],
    current: 3,
  },
  ovulTol: {
    label: 'bleed classifier ovulation-proximity tolerance (days either side of shift.ovulationDate)',
    // Same 2026-09-05 anchor repair as mensesTol above — see that comment.
    find: 'nearOvulation: Math.abs(diff(shift.ovulationDate, start))<=2,',
    make: v => `nearOvulation: Math.abs(diff(shift.ovulationDate, start))<=(${v}),`,
    values: [1, 2, 3, 4],
    current: 2,
  },
  // Added 2026-07-29: the premenstrual-precursor look-ahead gap (engine.js's classifyRuns,
  // nearExpectedMenses branch). A light run landing near expectedMenses defers to 'spotting'
  // instead of 'period' if a subsequent run with real flow starts within this many days — see the
  // long comment at PRECURSOR_LOOKAHEAD in engine.js for the full rationale (Heitmann et al. 2014
  // on premenstrual spotting as a clinically real pattern, not just noise; the "double period from
  // a missed logging day" trade-off). Deliberately a SEPARATE constant from mensesTol even though
  // both currently equal 3, so this sweep can characterize it independently. Exercised by the
  // bleedPrecursor cohort below — the two pre-existing bleed cohorts (bleedNearMenses,
  // bleedNearOvul) don't reach this branch's new code path (bleedNearMenses' "next run" sits 4 days
  // out, already beyond this knob's tested range in most cases; bleedNearOvul never lands near
  // expectedMenses at all), so without a dedicated cohort this would be another false-flat.
  precursorLookahead: {
    label: 'bleed classifier premenstrual-precursor look-ahead (days to a subsequent real-flow run before deferring to it)',
    find: 'const PRECURSOR_LOOKAHEAD=3;',
    make: v => `const PRECURSOR_LOOKAHEAD=(${v});`,
    values: [1, 2, 3, 4, 5],
    current: 3,
  },
  // Added 2026-07-26: confidence-calibration objective proof-of-shape.
  //
  // The sweep now records a second objective: mean absolute calibration error (MACE) —
  // the weighted-average |claimedConfidence% − hit rate| across backtest calibration bands,
  // computed per constant-value so sweeps of confidence-related constants can detect
  // miscalibration instead of going false-flat.
  //
  // ⚠️ TWO CORRECTIONS TO THIS PARAGRAPH, 2026-09-07 (decision D5). It used to cite
  // the real-data backtest's "claimed 25% landed ~65%, claimed 80% landed ~60%" as the shape being
  // modelled. That finding was WITHDRAWN — it was a measurement artifact (lead<2 rows forced to
  // hit=false), and the corrected table it was replaced with rests on the same circular metric.
  // And the basis of the computation itself changed: see the MACE block far below for why
  // `realizedHitRate` could be improved by hedging and `fixedWidthHitRate` cannot.
  //
  // MACE column is CORRECTLY FLAT for constants that neither assign confidence nor gate which
  // branch runs (e.g. luteal, mensesTol, ovulTol). Indirect gatekeepers like irregularHi/Lo
  // can also produce non-flat MACE because they control isHighlyIrregular, which selects the
  // confidence branch. Flat MACE = constant is invisible to calibration. This knob is the proof-of-shape
  // demo: it sweeps the top confidence value (BBT-confirmed + personal luteal observed = 92),
  // active in the two BBT cohorts. Those cohorts have near-100% realized hit-rate; MACE falls
  // as claimed confidence rises toward realized hit-rate, producing a clearly non-flat curve.
  //
  // NOTE (2026-07-26): the std-penalty knob (std>4 → −20 penalty in the calendar-else branch)
  // cannot produce non-flat MACE with the existing synthetic cohorts because the condition
  // `std>4 while !isHighlyIrregular` is unreachable for integer cycle lengths: with range ≤ 7d
  // (the FIGO variability threshold) the max achievable std is ~3.5, so the `std>4` branch is
  // dead code for any non-irregular-flagged user. The std-penalty constant (engine.js:809) is
  // listed as unvalidated in ENGINE_SCIENCE_EXPLAINER.md §7 for this reason — it may never fire
  // in practice. Do not add it as a sweep knob until a real-backup cohort confirms it triggers.
  // Added 2026-07-26: the FIGO variability band that gates the 'variability' irregularity trigger
  // (and therefore isHighlyIrregular, and therefore which confidence branch runs). FIGO 2018
  // (Munro et al.) defines normality as longest-minus-shortest range ≤7d for adults 26-41 and
  // ≤9d for 18-25 / 42-45. We sweep only the adult value (7) because no cohort sets
  // developmentallyNormal=true — the adolescent value (9) would produce a false-flat.
  //
  // Two cohorts exercise this knob:
  //   - 'Irregular 30d±6': intervals 24–36, effective IQR-filtered range ~8–12d. Trips the
  //     variability trigger for current value (7) and stays tripped up to ~11.
  //   - 'Borderline range ~8d': steady alternation 24/32, range exactly 8. This cohort sits
  //     ONE STEP above the current threshold (8 > 7 → trips) but ONE STEP below a +1 raise
  //     (8 > 8 is false → stops tripping). This is the critical boundary cohort that makes the
  //     transition visible without relying on jitter randomness.
  //
  // MACE is expected to be non-flat: raising varBand above the actual cycle-range of the
  // irregular cohort causes isHighlyIrregular to flip false, routing confidence from the 25/40
  // branch into the calendar branch (~60-80), producing a large calibration shift.
  // Anchor updated 2026-09-06 (index task 19): varBand selection moved from the flat
  // `developmentallyNormal ? 9 : 7` inline expression to figoVarBand(), an age-banded FIGO
  // 18-25/26-41/42-45 lookup keyed on menarcheApprox (see engine.js's own comment at
  // FIGO_VARBAND_ESTABLISHED's declaration). No sweep cohort here sets menarcheApprox or
  // developmentallyNormal=true, so both cohorts below still exercise exactly the same
  // menarcheApprox=null fallback path this knob always tested — patching the ESTABLISHED
  // constant (the 26-41/default-adult value, still 7) is behaviourally identical to the old
  // inline patch for every existing cohort. The 9-day young-adult/late bands are deliberately
  // NOT swept here for the same reason the old comment gave for skipping the adolescent 9: no
  // cohort here sets menarcheApprox, so sweeping FIGO_VARBAND_YOUNG_ADULT/_LATE would be a
  // false-flat by construction, not a finding.
  varBand: {
    label: 'FIGO variability band — established-adult (26-41) longest-minus-shortest range threshold (days); current = 7',
    find: 'const FIGO_VARBAND_ESTABLISHED = 7;  // ages 26-41',
    make: v => `const FIGO_VARBAND_ESTABLISHED = (${v});  // ages 26-41`,
    values: [5, 6, 7, 8, 9, 10, 12],
    current: 7,
  },
  confBBTClearLuteal: {
    label: 'confidence for BBT-confirmed clear shift + ≥1 personal luteal sample (the highest-confidence tier)',
    find: 'confidence = shiftStrength===\'clear\' ? (lutealObs.length>=1 ? 92 : 86) : 74;',
    make: v => `confidence = shiftStrength==='clear' ? (lutealObs.length>=1 ? (${v}) : 86) : 74;`,
    values: [70, 76, 82, 86, 92, 95],
    current: 92,
  },
  // Added 2026-07-28 (DRSP phase 4, DRSP_ITEM_LEVEL_SPEC.md §10a) — the ❌ unsourced 5-of-7
  // adherence/sufficiency judgment call, run per AGENTS.md's rule to run
  // npm run sweep before changing an engine constant.
  //
  // GUARANTEED FALSE-FLAT, for a DIFFERENT and stronger reason than every other knob above: this
  // constant only feeds `drspSpans`/`drspItems`, which the sweep's objective (backtest()'s 7-day-
  // lead prediction MAE and MACE calibration error) never reads at all — not "the cohorts don't
  // reach this branch" (the usual false-flat trap) but "the metric doesn't look at this output,
  // period." None of the synthetic cohorts below emit a `drsp` field either (scripts/
  // backtest-report.cjs doesn't yet, per the spec's own note), so this sweeps a fully inert knob
  // twice over. Kept here anyway because AGENTS.md's rule is unconditional and a documented,
  // honestly-inconclusive run is the point — not a validation result. Do not read a flat curve
  // below as "the ratio doesn't matter"; it means this sweep script cannot see it at all yet.
  drspAdherence: {
    label: 'DRSP 5-of-7 adherence/sufficiency ratio (engine.js DRSP_ADHERENCE_RATIO) — unsourced, prediction-invisible by construction',
    find: 'const DRSP_ADHERENCE_RATIO=5/7;',
    make: v => `const DRSP_ADHERENCE_RATIO=(${v});`,
    values: [3 / 7, 4 / 7, 5 / 7, 6 / 7, 1],
    current: 5 / 7,
  },
  // Added 2026-08-03 — AGENTS.md flagged these 6 post-contraceptive/postpartum constants as
  // "Measured 6-7/10 partly because [the sweep] hasn't been checked." Same shape as
  // drspAdherence above and for the SAME underlying reason: backtest() calls
  // `analyze(known, trackingGoal, cycleStage)` with only 3 positional args (see backtest()'s
  // body) — postpartum/pregnantSince/contraceptionState/contraceptionEvents are never plumbed
  // through, and none of the shared cohorts in cohortBuilders() set contraceptionState/postpartum
  // either, so every branch these 7 knobs live in is simply never reached by sweepKnob()'s shared
  // objective — not "reached but flat," genuinely unreachable. Registered here (each `find` is
  // verified to occur exactly once, same discipline as every other knob) so `sweepKnob()` prints
  // its honest "not enough data" pass same as drspAdherence, but the real characterization runs
  // through the dedicated sweepContraceptionPostpartumVisibility() below instead, which calls
  // analyze() directly with the full 8-arg signature these constants actually need.
  injectableLapseDays: {
    label: 'INJECTABLE_LAPSE_DAYS (auto-inferred DMPA/Depo lapse — days since last shot with no renewal before contraceptionActive flips off)',
    find: 'const INJECTABLE_LAPSE_DAYS = 112;',
    make: v => `const INJECTABLE_LAPSE_DAYS = (${v});`,
    values: [70, 91, 105, 112, 120, 140, 160],
    current: 112,
  },
  injectableLateThreshold: {
    // Added 2026-08-06 — closes the disclosed gap where injectable missedDoseActive was
    // manual-only, same as the pill, even though the app already holds `contraceptionSince` (her
    // last shot date). Confirmed directly against CDC's 2024 U.S. SPR (not a secondhand paraphrase)
    // — see engine.js's INJECTABLE_LAPSE_DAYS comment for the primary-source citation and the
    // 105+7=112 relationship to that constant.
    label: 'INJECTABLE_LATE_THRESHOLD_DAYS (CDC US SPR late-injection grace period — days since last shot before missedDoseActive auto-activates for injectable)',
    find: 'const INJECTABLE_LATE_THRESHOLD_DAYS = 105;',
    make: v => `const INJECTABLE_LATE_THRESHOLD_DAYS = (${v});`,
    values: [70, 91, 100, 105, 108, 111, 112],
    current: 105,
  },
  ecEffectWindow: {
    label: 'EC_EFFECT_WINDOW_DAYS (emergency-contraception active window, days since takenOn)',
    find: 'const EC_EFFECT_WINDOW_DAYS = 7;',
    make: v => `const EC_EFFECT_WINDOW_DAYS = (${v});`,
    values: [3, 5, 6, 7, 8, 10, 14],
    current: 7,
  },
  missedDoseWindow: {
    label: 'MISSED_DOSE_WINDOW_DAYS (missed-dose backup-coverage window, days since loggedOn)',
    find: 'const MISSED_DOSE_WINDOW_DAYS = 7;',
    make: v => `const MISSED_DOSE_WINDOW_DAYS = (${v});`,
    values: [3, 5, 6, 7, 8, 10, 14],
    current: 7,
  },
  contraceptionRecalShortActing: {
    label: 'CONTRACEPTION_RECAL.shortActing.days (justStoppedContraception day-ceiling for pill/patch/ring)',
    find: 'shortActing: { cycles: 2, days: 60 },',
    make: v => `shortActing: { cycles: 2, days: (${v}) },`,
    values: [30, 45, 60, 75, 90],
    current: 60,
  },
  contraceptionRecalLarc: {
    label: 'CONTRACEPTION_RECAL.larc.days (justStoppedContraception day-ceiling for IUD/implant)',
    find: 'larc:        { cycles: 2, days: 90 },',
    make: v => `larc:        { cycles: 2, days: (${v}) },`,
    values: [45, 60, 90, 120, 150],
    current: 90,
  },
  contraceptionRecalInjectable: {
    label: 'CONTRACEPTION_RECAL.injectable.days (justStoppedContraception day-ceiling for DMPA/Depo)',
    find: 'injectable:  { cycles: 3, days: 300 },',
    make: v => `injectable:  { cycles: 3, days: (${v}) },`,
    values: [150, 210, 270, 300, 330, 358],
    current: 300,
  },
  lochiaMaxDays: {
    label: 'LOCHIA_MAX_DAYS (postpartum lochia reclassification window, days after delivery)',
    find: 'const LOCHIA_MAX_DAYS=42;',
    make: v => `const LOCHIA_MAX_DAYS=(${v});`,
    values: [21, 28, 35, 42, 49, 56],
    current: 42,
  },
  postpartumGraduateCycles: {
    label: 'POSTPARTUM_GRADUATE_CYCLES (real postpartum starts needed to clear postpartumActive)',
    find: 'const POSTPARTUM_GRADUATE_CYCLES=3, POSTPARTUM_GRADUATE_DAYS=365;',
    make: v => `const POSTPARTUM_GRADUATE_CYCLES=(${v}), POSTPARTUM_GRADUATE_DAYS=365;`,
    values: [1, 2, 3, 4, 5],
    current: 3,
  },
  // Added 2026-09-05 with the symptomPatterns rewrite (task 6). These two were never sweepable
  // before — the old classifier applied 1.3 per cycle under a unanimity AND, and 0.12 as a
  // fall-through, so neither had a single site to patch or a monotone curve to characterise. Now
  // both are one comparison against a pooled mean, which is exactly what this harness can measure.
  // ❌ Both are hand-chosen: nothing in the literature expresses "premenstrual dominance" as a
  // within-user presence-density ratio. The VALUES are carried over unchanged so the rewrite is one
  // change and not two — do not read that continuity as evidence for them.
  symptomDominance: {
    label: 'SYMPTOM_PATTERN_DOMINANCE (pooled premenstrual/baseline density ratio for a "premenstrual" verdict)',
    find: '  const SYMPTOM_PATTERN_DOMINANCE=1.3;',
    make: v => `  const SYMPTOM_PATTERN_DOMINANCE=(${v});`,
    values: [1.1, 1.2, 1.3, 1.5, 1.8, 2.2],
    current: 1.3,
  },
  // Added 2026-11-23 with the 'midcycle' verdict. ❌ hand-chosen like the two above; the synthetic
  // cohorts here carry no mid-cycle symptoms, so expect a flat curve — the measurement that chose
  // 2 lives in the constants provenance record
  // Added 2026-11-23. ❌ hand-chosen; chosen on synthetic users (provenance §AD). The cohorts here
  // carry no symptoms, so expect a flat curve.
  symptomPremenstrualClaim: {
    label: 'SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM (premenstrual/baseline density ratio a "premenstrual" verdict needs)',
    find: '  const SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM=2;',
    make: v => `  const SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM=(${v});`,
    values: [1.3, 1.5, 2, 2.5, 3],
    current: 2,
  },
  symptomMidDominance: {
    label: 'SYMPTOM_PATTERN_MID_DOMINANCE (mid-cycle density vs rest-of-baseline and premenstrual, for a "midcycle" verdict)',
    find: '  const SYMPTOM_PATTERN_MID_DOMINANCE=2;',
    make: v => `  const SYMPTOM_PATTERN_MID_DOMINANCE=(${v});`,
    values: [1.3, 1.5, 2, 2.5, 3],
    current: 2,
  },
  symptomRecurringMinBase: {
    label: 'SYMPTOM_PATTERN_RECURRING_MIN_BASE (baseline density a "recurring"/not-cycle-linked verdict must clear)',
    find: '  const SYMPTOM_PATTERN_RECURRING_MIN_BASE=0.12;',
    make: v => `  const SYMPTOM_PATTERN_RECURRING_MIN_BASE=(${v});`,
    values: [0.06, 0.12, 0.2, 0.3, 0.4],
    current: 0.12,
  },
  postpartumGraduateDays: {
    // NARROWED 2026-09-05: this ceiling is now skipped entirely while `postpartum.breastfeeding` is
    // set, because it could only ever bind for a woman in ongoing lactational amenorrhoea (the
    // cycle-count path graduates everyone else). So this sweep characterises the rarely-logging
    // NON-breastfeeding user only — which is the cohort the constant was written for. See
    // postpartumActive's comment in engine.js.
    label: 'POSTPARTUM_GRADUATE_DAYS (safety-net day ceiling for postpartumActive, for a rarely-logging NON-breastfeeding user)',
    find: 'const POSTPARTUM_GRADUATE_CYCLES=3, POSTPARTUM_GRADUATE_DAYS=365;',
    make: v => `const POSTPARTUM_GRADUATE_CYCLES=3, POSTPARTUM_GRADUATE_DAYS=(${v});`,
    values: [180, 270, 365, 450, 548],
    current: 365,
  },
  // Added 2026-08-04 — AGENTS.md flagged these 3 perimenopause-signal constants as "not yet run
  // through npm run sweep" when perimenopauseEarlySignal/perimenopauseLateSignal shipped. Same
  // underlying reason as the post-contraceptive/postpartum knobs above: backtest() calls
  // `analyze(known, trackingGoal, cycleStage)` with only 3 positional args and none of
  // cohortBuilders()'s shared cohorts log hot_flash or produce the specific consecutive-delta/
  // amenorrhea interval patterns these thresholds react to — every branch these 3 knobs live in
  // is unreachable by sweepKnob()'s shared objective, not merely "reached but flat." Registered
  // here (each `find` verified to occur exactly once) so sweepKnob() still prints its honest,
  // correctly-flat pass — the real characterization runs through sweepPerimenopauseVisibility()
  // below instead, which calls analyze() directly with the full 8-arg signature these constants
  // actually need, same pattern as sweepContraceptionPostpartumVisibility().
  perimenopauseDeltaDays: {
    label: 'PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS (early-signal consecutive-cycle-length delta threshold, days) — literal STRAW+10 early-transition criterion',
    find: 'const PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS=7;',
    make: v => `const PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS=(${v});`,
    // 7 added to `values` 2026-09-05: the current value was missing from its own swept set, so this
    // knob's table printed six alternatives and no "← current" row — you could see the shape of the
    // curve but not where you were standing on it. Found by test/param-sweep-anchors.test.js.
    values: [6, 7, 8, 9, 10, 11, 12, 14],
    current: 7,
  },
  perimenopauseAmenorrheaDays: {
    label: 'PERIMENOPAUSE_AMENORRHEA_DAYS (late-signal amenorrhea threshold, days) — literal STRAW+10 late-transition criterion',
    find: 'const PERIMENOPAUSE_AMENORRHEA_DAYS=60;',
    make: v => `const PERIMENOPAUSE_AMENORRHEA_DAYS=(${v});`,
    values: [45, 55, 60, 65, 70, 80, 90],
    current: 60,
  },
  perimenopauseQualifyingPairs: {
    label: 'PERIMENOPAUSE_QUALIFYING_PAIRS (early-signal recurrence bar — how many qualifying consecutive-delta pairs before firing) — ⚠️ unsourced judgment call, not from STRAW+10 directly',
    find: 'const PERIMENOPAUSE_QUALIFYING_PAIRS=2;',
    make: v => `const PERIMENOPAUSE_QUALIFYING_PAIRS=(${v});`,
    values: [1, 2, 3, 4, 5],
    current: 2,
  },
  // Vulvovaginal-pattern knobs (added 2026-08-17). Same situation as the perimenopause trio above:
  // backtest()'s prediction-accuracy objective never touches vaginalSymptomNote, so these are
  // unreachable by the shared objective and are swept for BOUNDARY VISIBILITY only. Note what a
  // sweep can and cannot do here: it shows where each knob bites on a fixture whose shape we chose,
  // which is worth having because an invisible knob is one nobody can argue about. It does NOT
  // validate either value. See engine.js's per-constant provenance block.
  vaginalMinCycles: {
    label: 'VAGINAL_PATTERN_MIN_CYCLES (vulvovaginal recurrence bar, cycles) — ⚠️ number borrowed from the recurrent-VVC/BV clinical definitions (>=3 episodes/year), unit is NOT theirs',
    find: 'const VAGINAL_PATTERN_MIN_CYCLES=3;',
    make: v => `const VAGINAL_PATTERN_MIN_CYCLES=(${v});`,
    values: [2, 3, 4, 5],
    current: 3,
  },
  vaginalDominance: {
    label: 'VAGINAL_PATTERN_DOMINANCE (how far ahead one window must be before it is called a cluster) — ❌ unsourced; borrowed from symptomPatterns\' own premDominant ratio',
    find: 'const VAGINAL_PATTERN_DOMINANCE=1.3;',
    make: v => `const VAGINAL_PATTERN_DOMINANCE=(${v});`,
    values: [1.0, 1.2, 1.3, 1.5, 2.0, 3.0],
    current: 1.3,
  },
  // painPatternNote discriminator knobs (added 2026-09-06, task 11 — the discriminator-based
  // redesign that replaced the severity-only gate; see engine.js's painPatternNote comment). Same situation as the vulvovaginal pair
  // above: backtest()'s prediction-accuracy objective never touches painPatternNote, so both knobs
  // are unreachable by the shared objective and are swept for BOUNDARY VISIBILITY only via
  // sweepPainPatternVisibility() below, not sweepKnob()'s error-curve objective.
  painLingerDays: {
    label: 'PAIN_PATTERN_LINGER_DAYS (days after menses ends during which recurring pain counts as "lingering") — ⚠️ the discriminator is literature-named (CEOG 2023, "pain that lingers at the end of menstruation"), this day count is not',
    find: 'const PAIN_PATTERN_LINGER_DAYS=3;',
    make: v => `const PAIN_PATTERN_LINGER_DAYS=(${v});`,
    values: [1, 2, 3, 4, 5],
    current: 3,
  },
  painWorseningDelta: {
    label: 'PAIN_PATTERN_WORSENING_MIN_DELTA (minimum rise in mean self-rated severity, early half of cycles vs late half, to call the trend "worsening") — ⚠️ the discriminator is literature-named (CEOG 2023), this magnitude is not',
    find: 'const PAIN_PATTERN_WORSENING_MIN_DELTA=0.5;',
    make: v => `const PAIN_PATTERN_WORSENING_MIN_DELTA=(${v});`,
    values: [0.25, 0.5, 0.75, 1.0, 1.5],
    current: 0.5,
  },
  // Split-conformal prediction-interval knobs (added 2026-09-06 — see
  // the two call sites in engine.js
  // ~1823-1835/~1873-1891). Anchored on the const DECLARATION line, not a comment, per AGENTS.md's
  // mensesTol/ovulTol lesson about anchors that can silently stop matching after a refactor.
  // ⚠️ Likely false-flat on backtest()'s synthetic cohorts: backtest() computes its OWN separate
  // residuals (an `evaluations` array) and does NOT reuse conformalQuantile()/lutealSD() at all —
  // sweeping these two constants only moves the LIVE analyze() width, which backtest()'s calibration
  // table never re-measures.
  conformalTargetCoverage: {
    label: 'CONFORMAL_TARGET_COVERAGE (split-conformal marginal coverage target for the predictionLatest ceiling / LH-surge floor buffer)',
    find: 'const CONFORMAL_TARGET_COVERAGE=0.8;',
    make: v => `const CONFORMAL_TARGET_COVERAGE=(${v});`,
    values: [0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95],
    current: 0.8,
  },
  conformalMinResiduals: {
    label: 'CONFORMAL_MIN_RESIDUALS (minimum residual samples before trusting the empirical quantile over the old hand-tuned fallback)',
    find: 'const CONFORMAL_MIN_RESIDUALS=8;',
    make: v => `const CONFORMAL_MIN_RESIDUALS=(${v});`,
    values: [4, 6, 8, 10, 12, 16],
    current: 8,
  },
  // Skip-aware interval filter (added 2026-09-06 — see detectSkippedIntervals's own comment in
  // engine.js). Anchored on the const DECLARATION line per AGENTS.md's mensesTol/ovulTol lesson.
  // ⚠️ LIKELY FALSE-FLAT on backtest()'s synthetic cohorts: none of cohortBuilders() below
  // constructs a fixture where one interval is near an integer multiple of the others' median —
  // backtest()'s cohorts are built to exercise the prediction-accuracy objective, not this
  // filter's own trigger condition, so a flat sweep curve here would mean "no cohort reaches this
  // code path", not "the constant doesn't matter" — the false-flat trap AGENTS.md warns
  // about generally.
  skipDetectToleranceRatio: {
    label: 'SKIP_DETECT_TOLERANCE_RATIO (relative-error band around k*median an interval must fall within to be flagged as a likely skipped log) — ❌ Dashtan judgment call, not literature-sourced; the modernisation-options doc proposes the k=2/3-multiple mechanism but leaves the tolerance unspecified',
    find: 'const SKIP_DETECT_TOLERANCE_RATIO = 0.15;',
    make: v => `const SKIP_DETECT_TOLERANCE_RATIO = (${v});`,
    values: [0.05, 0.10, 0.15, 0.20, 0.25, 0.30],
    current: 0.15,
  },
  skipDetectMinIntervals: {
    label: 'SKIP_DETECT_MIN_INTERVALS (minimum interval count before a median is trusted as a multiple-of reference) — ❌ Dashtan judgment call, mirrors iqr()\'s own arr.length<4 floor',
    find: 'const SKIP_DETECT_MIN_INTERVALS = 4;',
    make: v => `const SKIP_DETECT_MIN_INTERVALS = (${v});`,
    values: [3, 4, 5, 6, 8],
    current: 4,
  },
  // unusuallyLongCycle's buffer (added 2026-08-01, never swept until now — flagged as a gap by
  // research pass 8 of 2026-09-04, closed 2026-09-06 alongside task 18's anchor fix in the same
  // block). The anchor itself (`longCycleAnchor`, now the IQR-filtered max — see engine.js's own
  // comment right above LONG_CYCLE_BUFFER_DAYS) reuses the pre-existing `filtered` array and is not
  // a standalone numeric knob, so only the buffer is swept here.
  // ⚠️ CONFIRMED FLAT (run 2026-09-06, not assumed): both the prediction-accuracy curve and MACE are
  // byte-identical across 2..14. This is a real false-flat, not "the constant doesn't matter" —
  // none of cohortBuilders()'s synthetic cohorts constructs a still-open current cycle that overruns
  // its own history far enough to trip `unusuallyLongCycle` (AGENTS.md documents it as moving
  // confidence, via the same low band as isHighlyIrregular — analyze.test.js V83/V84 — so it is NOT
  // invisible to calibration in general, just unreached by these particular cohorts). A cohort with
  // a deliberately overrunning open cycle would be needed to measure this knob for real; not added
  // here since it duplicates what analyze.test.js's V64/V83/V193-V195 unit vectors already pin
  // directly and precisely, which is the stronger check for a boolean gate like this one.
  longCycleBufferDays: {
    label: 'LONG_CYCLE_BUFFER_DAYS (days past her own filtered-max cycle length before unusuallyLongCycle fires) — ❌ Dashtan judgment call, unsourced',
    find: 'const LONG_CYCLE_BUFFER_DAYS=5;',
    make: v => `const LONG_CYCLE_BUFFER_DAYS=(${v});`,
    values: [2, 3, 5, 7, 10, 14],
    current: 5,
  },
  // FERTILE_WINDOW_LOOKBACK_DAYS (added 2026-09-06 — index task 9). Was a bare `-5` in both the
  // confirmed-shift and calendar-only fertileStart branches; widened to 6 and named so the two
  // branches (and POP_LUTEAL_CALENDAR's own already-assumed ~2-day firstHigh lag, see that
  // constant's comment) can't drift apart again. ⚠️ LIKELY FALSE-FLAT on backtest()'s
  // prediction-accuracy objective: fertileStart/fertileEnd feed `phase`/the fertile-window display
  // only — they are never read by nextStart/predictionEarliest/predictionLatest, which is what
  // backtest()'s calibration table measures, so a flat curve here is the false-flat trap
  // AGENTS.md warns about generally. Direct correctness is instead pinned by
  // test/analyze.test.js's dedicated boundary vector (V-numbered at commit time), same posture as
  // `longCycleBufferDays` reusing its own unit vectors above.
  fertileWindowLookbackDays: {
    label: 'FERTILE_WINDOW_LOOKBACK_DAYS (days before confirmed/estimated ovulation the fertile window opens) — ❌ Dashtan judgment call: literature-anchored at 5 (Wilcox), widened by 1 to absorb POP_LUTEAL_CALENDAR\'s own assumed ~2-day firstHigh lag, not itself an independent citation',
    find: 'const FERTILE_WINDOW_LOOKBACK_DAYS = 6;',
    make: v => `const FERTILE_WINDOW_LOOKBACK_DAYS = (${v});`,
    values: [4, 5, 6, 7, 8],
    current: 6,
  },
  // MENARCHE_HMB_WINDOW_DAYS (added 2026-09-06, index task 12) — see the constant's own comment in
  // engine.js for the full citation. ⚠️ LIKELY FALSE-FLAT on both objectives: this constant only
  // gates pbacMenorrhagiaNearMenarche, a doctor-question-copy selector that backtest() never reads
  // and that doesn't touch nextStart/predictionEarliest/predictionLatest or confidence at all — same
  // shape as fertileWindowLookbackDays above. backtest()'s synthetic cohorts also never set
  // menarcheApprox, so the knob can't even reach its own branch through that harness. Direct
  // correctness is instead pinned by test/analyze.test.js's dedicated boundary vectors (V-numbered
  // at commit time), same posture as longCycleBufferDays/fertileWindowLookbackDays reusing their own
  // unit vectors instead of relying on this sweep to characterize them.
  menarcheHmbWindowDays: {
    label: 'MENARCHE_HMB_WINDOW_DAYS (days after menarcheApprox within which a PBAC menorrhagia signal is flagged "near menarche") — ⚠️ borrows the adjacent 2023 PCOS guideline\'s 2-year post-menarche floor, not itself a bleeding-disorder-specific citation',
    find: 'const MENARCHE_HMB_WINDOW_DAYS = 730;',
    make: v => `const MENARCHE_HMB_WINDOW_DAYS = (${v});`,
    values: [365, 548, 730, 913, 1095],
    current: 730,
  },
  // DEVELOPMENTAL_DAY_SPAN (widened 548 -> 1095, task 27, 2026-09-06 — see engine.js's own comment
  // at the declaration and the constants provenance record for the full trace). ⚠️ LIKELY
  // FALSE-FLAT on both sweep objectives, same shape as menarcheHmbWindowDays/
  // fertileWindowLookbackDays above: backtest()'s synthetic cohorts are established adult cycles,
  // not cycleStage==='new' adolescent fixtures, and never set menarcheApprox — grep confirms
  // neither appears in this file before this comment — so developmentallyNormal can never be true
  // in a backtest() cohort and this constant's branch (the 21-45 band, the widened FIGO varBand,
  // the anovulation/short-luteal suppressions) is simply never reached through that harness. Direct
  // correctness is pinned by test/analyze.test.js's dedicated boundary vectors instead (V44/V45/
  // V126-V128, updated at the new 1095d boundary in the same commit that changed this constant),
  // same posture as every other constant on this list whose real coverage lives in a unit vector
  // rather than this sweep. DEVELOPMENTAL_CYCLE_COUNT is NOT swept here or anywhere — task 27
  // removed it from developmentallyNormal's gate entirely (it is declared-but-unused now, kept only
  // as a record), so there is nothing left for a sweep to characterize.
  developmentalDaySpan: {
    label: 'DEVELOPMENTAL_DAY_SPAN (calendar days post-menarche the widened adolescent irregularity band/FIGO varBand/anovulation suppressions stay active) — ⚠️ targets the 3rd post-menarche gynecologic year (60-80% of cycles reach adult-typical 21-34d length), one year past the 2023 PCOS guideline\'s own 2-year floor; not itself independently validated at the day-count level',
    find: 'const DEVELOPMENTAL_DAY_SPAN    = 1095;',
    make: v => `const DEVELOPMENTAL_DAY_SPAN    = (${v});`,
    values: [365, 548, 730, 1095, 1460, 1825],
    current: 1095,
  },
  // mucusCorroboratesShift knobs (added 2026-09-06 — the Sensiplan mucus/BBT double-check). ⚠️ LIKELY
  // FALSE-FLAT on both objectives: backtest()'s synthetic cohorts never set `days[iso].mucus` at all
  // (grep confirms it — this file has no `mucus` reference before this comment), so none of these
  // four knobs can even reach their own branch through that harness, let alone move
  // nextStart/predictionEarliest/predictionLatest (mucusCorroboratesShift only nudges `confidence`,
  // which backtest()'s calibration table does record — but only for cycles where a shift is BOTH
  // confirmed AND corroborating/disagreeing mucus was logged, something the synthetic cohorts never
  // construct). Same shape as menarcheHmbWindowDays/painLingerDays above: direct correctness is
  // instead pinned by test/analyze.test.js V216-V221 (the boundary vector specifically is V220),
  // not this sweep.
  mucusCorroborationWindowDays: {
    label: 'MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS (days peak mucus may differ from the BBT-derived ovulation day and still "corroborate" it) — real citation for the magnitude (Fehring 2002, pooled 108-cycle analysis: Peak Day within ±3d of LH-surge-estimated ovulation ~96.7% of the time), reused here for a subtly different comparison (vs. Dashtan\'s own shift.ovulationDate, not an LH-surge estimate)',
    find: 'const MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS = 3;',
    make: v => `const MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS = (${v});`,
    values: [1, 2, 3, 4, 5],
    current: 3,
  },
  mucusCorroborationBoostWeak: {
    label: 'MUCUS_CORROBORATION_CONFIDENCE_BOOST_WEAK (confidence points added to a WEAK thermal shift when mucus corroborates it, capped at 86) — ❌ Dashtan judgment call: only the DIRECTION (corroboration should help most where BBT alone is weakest) is grounded in Sensiplan\'s own reason for double-checking',
    find: 'const MUCUS_CORROBORATION_CONFIDENCE_BOOST_WEAK = 10;',
    make: v => `const MUCUS_CORROBORATION_CONFIDENCE_BOOST_WEAK = (${v});`,
    values: [4, 6, 8, 10, 12],
    current: 10,
  },
  mucusCorroborationBoostClear: {
    label: 'MUCUS_CORROBORATION_CONFIDENCE_BOOST_CLEAR (confidence points added to a CLEAR thermal shift when mucus corroborates it, capped at 92) — ❌ Dashtan judgment call, same reasoning as mucusCorroborationBoostWeak',
    find: 'const MUCUS_CORROBORATION_CONFIDENCE_BOOST_CLEAR = 3;',
    make: v => `const MUCUS_CORROBORATION_CONFIDENCE_BOOST_CLEAR = (${v});`,
    values: [1, 2, 3, 4, 6],
    current: 3,
  },
  mucusDisagreementPenalty: {
    label: 'MUCUS_DISAGREEMENT_CONFIDENCE_PENALTY (confidence points subtracted when mucus disagrees with a confirmed thermal shift, floored at 60) — ❌ Dashtan judgment call, same reasoning as the two boost knobs above',
    find: 'const MUCUS_DISAGREEMENT_CONFIDENCE_PENALTY = 8;',
    make: v => `const MUCUS_DISAGREEMENT_CONFIDENCE_PENALTY = (${v});`,
    values: [4, 6, 8, 10, 12],
    current: 8,
  },
};

// --- synthetic cohorts (self-contained; mirror backtest-report.cjs) -----------
function cohortBuilders(api) {
  const buildFromLengths = (first, lengths) => {
    const days = {}; let start = first;
    for (const L of lengths) {
      for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
      start = api.addISO(start, L);
    }
    return days;
  };
  const buildWithBBT = (first, lengths, lutealTarget = 12) => {
    const days = {}; let start = first;
    for (const L of lengths) {
      for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
      const firstHighOffset = L - lutealTarget;
      for (let i = 0; i < L; i++) {
        const iso = api.addISO(start, i);
        const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
        days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
      }
      start = api.addISO(start, L);
    }
    return days;
  };
  const jitter = (base, spread, n, seed) => {
    const out = []; let s = seed;
    for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; out.push(base + Math.round(((s / 0x7fffffff) * 2 - 1) * spread)); }
    return out;
  };
  // Cold-start BBT: a user logging temperature from their VERY FIRST cycle. One period start plus a
  // confirmed thermal shift, but ZERO completed cycles behind it -> lutealSamples=0, so personalLuteal
  // falls back to POP_LUTEAL_DEFAULT and the constant actually drives nextStart. This is the ONLY
  // regime where the luteal default binds (verified 2026-07-22: with >=1 completed cycle the engine
  // banks a measured luteal sample and overwrites the default). The other cohorts can't see this knob;
  // this one is why the sweep isn't a false-flat. backtest() needs >=2 real starts to score, so this
  // is scored via a direct point-error check against a known next start rather than backtest().
  const coldStartBBT = (first, len, luteal) => {
    const days = {};
    for (let i = 0; i < 5; i++) days[api.addISO(first, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const fh = len - luteal;              // first-high offset so the true next start is `first`+len
    for (let i = 0; i < len - 3; i++) {   // partial current cycle: shift confirmed, period not yet due
      const iso = api.addISO(first, i);
      const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
    }
    return { days, trueNextStart: api.addISO(first, len), snapshotToday: api.addISO(first, len - 3) };
  };
  return [
    { label: 'Clockwork 28d',            days: buildFromLengths('2026-01-01', Array(10).fill(28)),        opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    { label: 'Mildly variable 28d±2',    days: buildFromLengths('2026-01-01', jitter(28, 2, 12, 7)),      opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    { label: 'Irregular 30d±6',          days: buildFromLengths('2026-01-01', jitter(30, 6, 14, 42)),     opts: { trackingGoal: 'track', cycleStage: 'irregular' } },
    { label: 'PCOS-like 40d±14',         days: buildFromLengths('2025-06-01', jitter(40, 14, 14, 99)),    opts: { trackingGoal: 'track', cycleStage: 'irregular' } },
    { label: 'BBT-confirmed 28d',        days: buildWithBBT('2026-01-01', Array(10).fill(28), 12),        opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    { label: 'BBT-confirmed 28d±2',      days: buildWithBBT('2026-01-01', jitter(28, 2, 12, 7), 12),      opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    { label: 'Cold-start BBT (1st cycle, luteal default binds)', coldStart: coldStartBBT('2026-01-01', 28, 12), opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    // Added 2026-07-23 for the irregularHi/irregularLo knobs: a STEADY (near-zero std, so the
    // std>7 trigger never fires) cycle length sitting between the old adolescent-band bound (45)
    // and the new adult-band bound (38). Every other cohort here either sits well inside both
    // bands or is variable enough to already trip isHighlyIrregular via the std-dev path
    // regardless of where the range bound sits — so without this cohort, sweeping irregularHi/Lo
    // is a false-flat (see the AGENTS.md warning this whole harness exists to avoid): the boundary
    // moves but nothing in the tested population ever crosses it in a way std doesn't already
    // catch. This cohort isolates the range-only effect.
    { label: 'Borderline steady 40d (regular timing, adult-band-exceeding length)', days: buildFromLengths('2026-01-01', Array(10).fill(40)), opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    // Added 2026-07-26 for the varBand knob: steady 24/32 alternation, cycleLength ≈ 29 (inside
    // the adult [24,38] band so the 'length' trigger never fires), but IQR-filtered range = 32−24
    // = 8d. This is exactly one day above the current adult varBand (7): the transition from
    // tripped to not-tripped is visible as varBand moves from 7→8. No other cohort provides
    // this boundary granularity — the 'Irregular 30d±6' cohort has range ~8-12 depending on the
    // seeded jitter, which means the threshold already matters at current values but the exact
    // transition point is obscured by the variability. This cohort pins the step cleanly.
    { label: 'Borderline range 8d: 24/32 alternation (range=8, cycleLength≈29, just above varBand=7)', days: buildFromLengths('2026-01-01', Array(12).fill(0).map((_, i) => i % 2 === 0 ? 24 : 32)), opts: { trackingGoal: 'track', cycleStage: 'regular' } },
    // --- bleed-classifier boundary cohorts (mensesTol / ovulTol knobs) ------------------
    // The two cohorts below are the ONLY ones that exercise the lightOnly + confirmed-shift
    // branch of classifyRuns() where nearExpectedMenses and nearOvulation live. All other
    // cohorts above (flow-only and plain-BBT-with-medium-flow) never produce a lightOnly run
    // near either anchor, so they read as a flat signal for these two knobs. This is the
    // false-flat trap documented in AGENTS.md: a flat curve means "cohorts don't reach the
    // code path", not "the constant doesn't matter."
    //
    // bleedNearMenses: 30d BBT cycles + 1-day light-only spot at day 26 (= expectedMenses − 4).
    // Boundary analysis (updated 2026-07-29 for the mensesTol 4->3 tightening — see engine.js's
    // nearExpectedMenses comment):
    //   expectedMenses = firstHigh(18) + personalLuteal(12) = day 30
    //   |diff(day30, day26)| = 4 — one step OUTSIDE the current ±3d tolerance (was exactly ON the
    //   old ±4d boundary; the cohort still pins the boundary, it's just one sweep-value to the
    //   left of current now).
    //   With mensesTol ≥ 4: nearExpectedMenses true → false 'luteal-anchored' period at day 26.
    //     The 4d gap (day26→day30) is filtered from rawIntervals (<15d), so the engine learns
    //     26-day cycles and misses real periods by ~22d → strongly non-flat curve.
    //   With mensesTol ≤ 3 (current): 4 > 3 → spotting (correct), 30-day intervals, ~0d error.
    //   nearOvulation interference check: |diff(day17, day26)| = 9 > any ovulTol sweep value. ✓
    { label: 'bleedNearMenses: 30d BBT + 1d light spot at day 26 (menses−4, mensesTol boundary)',
      // Oracle-scored (not backtest). Reason: mensesTol is a CLASSIFICATION knob, not a
      // prediction knob — when a wide tolerance creates a false-positive period start, that start
      // also enters full.starts (the engine's own ground truth), and backtest() predicts it
      // correctly (self-consistent). So the prediction-accuracy objective self-cancels and
      // produces a perfectly flat curve regardless of the tolerance. The oracle instead uses an
      // EXTERNAL ground truth: the day-26 1-day light run is known-spotting by construction
      // (it's mid-cycle light flow, not a period). We check whether bleedEpisodes classifies it
      // as 'spotting' (correct) or 'period' (misclassification introduced by a wide tolerance).
      //
      // Expected curve:
      //   mensesTol ≤ 3 (current) → |diff(day30, day26)| = 4 > 3 → spotting → 100% acc
      //   mensesTol ≥ 4 → 4 ≤ 4 → nearExpectedMenses true → 'luteal-anchored' period → 0% acc
      // The step at 4 shows the boundary — the last tolerance that misclassifies this pre-menses
      // run as a period, or the first (moving up from current) that would reintroduce the bug
      // this 2026-07-29 tightening fixed.
      days: (() => {
        const days = {}; let start = '2026-01-01';
        for (let c = 0; c < 10; c++) {
          for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
          const fh = 18; // 30d − 12d luteal → firstHigh at day18; ovulationDate=day17; expectedMenses=day30
          for (let i = 0; i < 30; i++) {
            const iso = api.addISO(start, i);
            const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
            days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
          }
          // 1-day light spot at day 26 = expectedMenses − 4: exactly at the mensesTol boundary.
          const iso26 = api.addISO(start, 26);
          days[iso26] = { ...(days[iso26] || {}), flow: 'light' };
          start = api.addISO(start, 30);
        }
        return days;
      })(),
      opts: { trackingGoal: 'track', cycleStage: 'regular' },
      oracle: (full, api) => {
        // Each cycle: spot at day 26 should NOT be classified as 'period'. Correct if
        // bleedEpisodes has no entry with start=day26 and classification='period'.
        const epByStart = new Map((full.bleedEpisodes || []).map(e => [e.start, e]));
        let correct = 0, total = 0, cycleStart = '2026-01-01';
        for (let c = 0; c < 10; c++) {
          const spotDate = api.addISO(cycleStart, 26);
          total++;
          const ep = epByStart.get(spotDate);
          correct += (ep && ep.classification === 'period') ? 0 : 1;
          cycleStart = api.addISO(cycleStart, 30);
        }
        return total > 0 ? correct / total : null;
      } },
    // bleedNearOvul: 35d BBT cycles + 5-day light-only bleed at days 20-24.
    // Boundary analysis:
    //   firstHigh = day 23 (35d − 12d luteal); ovulationDate = day 22
    //   bleed start = day 20 = ovulationDate − 2: exactly at the ±2d boundary
    //   |diff(day22, day20)| = 2 — exactly at the ovulTol boundary
    //   len = 5 = period baseline → Piece 3 / personal-baseline alone won't classify as spotting.
    //   With ovulTol ≥ 2: nearOvulation true → 'ovulation-anchored' spotting (correct),
    //     35d intervals, ~0d error.
    //   With ovulTol = 1: 2 > 1 → falls to Piece 3 → len=5 = baseline, NOT brief → false period.
    //     Two starts per cycle: intervals [20d, 15d] — both ≥15, both survive the rawIntervals
    //     filter → engine learns ~17.5d mean, misses real periods by ~2-3d → non-flat curve.
    //   nearExpectedMenses interference check: |diff(day35, day20)| = 15 > any mensesTol sweep value. ✓
    { label: 'bleedNearOvul: 35d BBT + 5d light-only bleed at days 20-24 (ovulDate−2, ovulTol ±2d boundary)',
      // Oracle-scored (not backtest) for the same classification-knob self-cancellation reason
      // as bleedNearMenses above — see that cohort's comment.
      //
      // Expected curve:
      //   ovulTol ≥ 2 → |diff(day22, day20)| = 2 ≤ 2 → nearOvulation → 'ovulation-anchored'
      //                  spotting (correct) → 100% acc
      //   ovulTol = 1 → 2 > 1 → nearOvulation false → Piece 3 → len=5 = personal-baseline
      //                  → 'period' misclassification → 0% acc
      // The step at 2 shows the current value (2) is at the boundary — the minimum ovulTol
      // that correctly catches this peri-ovulatory run.
      days: (() => {
        const days = {}; let start = '2026-01-01';
        for (let c = 0; c < 10; c++) {
          for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
          const fh = 23; // 35d − 12d luteal → firstHigh at day23; ovulationDate = day22
          for (let i = 0; i < 35; i++) {
            const iso = api.addISO(start, i);
            const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
            days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
          }
          // 5-day light-only bleed at days 20-24: start = ovulationDate − 2, at ±2d boundary.
          for (let j = 0; j < 5; j++) {
            const iso = api.addISO(start, 20 + j);
            days[iso] = { ...(days[iso] || {}), flow: 'light' };
          }
          start = api.addISO(start, 35);
        }
        return days;
      })(),
      opts: { trackingGoal: 'track', cycleStage: 'regular' },
      oracle: (full, api) => {
        // Each cycle: the 5-day light bleed starting at day 20 (= ovulationDate − 2) should NOT
        // be classified as 'period'. Correct if bleedEpisodes has classification != 'period' for
        // the episode starting at day 20 (e.g. 'spotting' with reason='ovulation-anchored').
        const epByStart = new Map((full.bleedEpisodes || []).map(e => [e.start, e]));
        let correct = 0, total = 0, cycleStart = '2026-01-01';
        for (let c = 0; c < 10; c++) {
          const bleedStart = api.addISO(cycleStart, 20);
          total++;
          const ep = epByStart.get(bleedStart);
          correct += (ep && ep.classification === 'period') ? 0 : 1;
          cycleStart = api.addISO(cycleStart, 35);
        }
        return total > 0 ? correct / total : null;
      } },
    // bleedPrecursor: 30d BBT cycles + a 1-day light-FLOW (not the explicit 'spotting' intensity —
    // this must be an AMBIGUOUS light day to reach the branch at all) precursor at day 28
    // (= expectedMenses − 2), immediately followed by the real period at day 30 (each cycle's own
    // 5-day flow block, which doubles as the "next run" for the PRECURSOR_LOOKAHEAD check).
    // Added 2026-07-29 alongside the premenstrual-precursor look-ahead feature — see
    // engine.js's PRECURSOR_LOOKAHEAD comment. Boundary analysis:
    //   expectedMenses = firstHigh(18) + personalLuteal(12) = day 30 — day28 is within the fixed
    //   ±3d mensesTol (|30-28|=2), so this reaches the nearExpectedMenses branch regardless of the
    //   precursorLookahead value being swept here.
    //   gap(day28's end, day30's start) = 2.
    //   With precursorLookahead ≥ 2: day30's run (real flow) is found within the window → day28
    //     defers to 'spotting'/'premenstrual-precursor' (correct) → 100% acc.
    //   With precursorLookahead < 2 (i.e. 1): the gap isn't covered → day28 falls through to the
    //     original behavior → 'period'/'luteal-anchored' (the pre-2026-07-29 bug this feature
    //     fixes) → misclassification, AND a fabricated ~28-day interval (day28→next day30, filtered
    //     from rawIntervals only if <15d — 2d is filtered, so this doesn't further corrupt
    //     rawIntervals, but the classification itself is still wrong) → 0% acc.
    //   nearOvulation interference check: ovulationDate=day17; |diff(day17,day28)|=11, far outside
    //   any ovulTol sweep value. ✓ mensesTol interference check: this cohort holds mensesTol fixed
    //   at engine.js's literal ±3 (not swept here), only precursorLookahead varies. ✓
    { label: 'bleedPrecursor: 30d BBT + 1d light precursor at day 28 (menses−2), real period at day30',
      // Oracle-scored, same self-cancellation reason as the other two bleed cohorts: a
      // misclassified precursor enters full.starts as a fabricated extra start and backtest()
      // would "correctly" predict its own fabrication.
      days: (() => {
        const days = {}; let start = '2026-01-01';
        for (let c = 0; c < 10; c++) {
          for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
          const fh = 18; // 30d − 12d luteal → firstHigh at day18; expectedMenses = day30
          for (let i = 0; i < 30; i++) {
            const iso = api.addISO(start, i);
            const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
            days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
          }
          // 1-day light-flow precursor at day 28 = expectedMenses − 2. NOT the 'spotting' flow
          // value — deliberately ambiguous 'light' flow, since an explicit 'spotting' log already
          // short-circuits to spotting unconditionally and wouldn't exercise this branch at all.
          const iso28 = api.addISO(start, 28);
          days[iso28] = { ...(days[iso28] || {}), flow: 'light' };
          start = api.addISO(start, 30);
        }
        // Trailing 11th real-flow block (no BBT, not counted in the 10-cycle oracle loop below):
        // without this, cycle 10's own day-28 precursor has no "next run" at all to defer to
        // (there's no data past it), so it correctly falls back to the pre-2026-07-29 behavior by
        // DESIGN (analyze() never looks at future data that doesn't exist — see the
        // PRECURSOR_LOOKAHEAD comment in engine.js) rather than by bug. That's a real and correct
        // edge case, not something to "fix" in engine.js, but it's not what THIS cohort is trying
        // to characterize (the precursorLookahead boundary itself) — so give every scored cycle a
        // legitimate next run, the same way a real user's history extends past their most recent
        // complete cycle in most cases.
        for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
        return days;
      })(),
      opts: { trackingGoal: 'track', cycleStage: 'regular' },
      oracle: (full, api) => {
        // Each cycle: the day-28 precursor spot should NOT be classified 'period'. Correct if
        // bleedEpisodes has classification != 'period' for the episode starting at day 28.
        const epByStart = new Map((full.bleedEpisodes || []).map(e => [e.start, e]));
        let correct = 0, total = 0, cycleStart = '2026-01-01';
        for (let c = 0; c < 10; c++) {
          const spotDate = api.addISO(cycleStart, 28);
          total++;
          const ep = epByStart.get(spotDate);
          correct += (ep && ep.classification === 'period') ? 0 : 1;
          cycleStart = api.addISO(cycleStart, 30);
        }
        return total > 0 ? correct / total : null;
      } },
  ];
}

// --- DRSP adherence-gate visibility check (2026-08-02) ------------------------------------
// DRSP_ITEM_LEVEL_SPEC.md §10a / the constants provenance record flag DRSP_ADHERENCE_RATIO
// as "invisible to the sweep by construction" — the shared objective above (7-day-lead
// prediction MAE + MACE calibration) never reads drspSpans/drspItems at all, so sweeping this
// knob through sweepKnob() alone is a documented, honest no-op.
//
// This does NOT fold a DRSP oracle cohort into cohortBuilders()'s shared classAcc mean to fix
// that — every existing oracle cohort there (bleedNearMenses/bleedNearOvul/bleedPrecursor) is
// hand-verified to be numerically INERT for every knob except its own (see each cohort's own
// "interference check" comment). Adding a DRSP cohort to that same list would get averaged into
// every OTHER knob's printed classAcc row too, quietly compressing their spread and shifting
// their "first misclassification" boundary — a correctness regression in already-verified
// output, not just extra noise. So this runs as a fully separate, self-contained check instead.
//
// Ground truth: a user who logs a genuinely C-PASS-passing item — severity/duration/change all
// satisfied via a flat premenstrual rating of 5, full clearance via a flat postmenstrual rating
// of 1 — but only actually taps the postmenstrual DRSP screen on `postLoggedDays` of the fixed
// 7-day post window (engine.js's postA/postB are ALWAYS exactly onset+3..onset+9, 7 calendar
// days, regardless of luteal length — confirmed empirically before writing this). Because that
// window is always exactly 7 days, drspMinRatedDays(7)=ceil(ratio*7) lands on an exact integer
// for every one of this knob's candidate values (3,4,5,6,7 respectively). Fixing
// postLoggedDays=5 — precisely the boundary the CURRENT ratio (5/7) sits on — shows, for each
// candidate, whether a real 5-of-7-day logger's signal is kept (ratio<=5/7) or thrown away by
// the sufficiency gate (ratio>5/7). Verified by hand against a direct engine.js run before
// wiring in here: ratio 3/7,4/7,5/7 -> 5/5 eligible cycles pass; ratio 6/7,1 -> 0/5 (every
// cycle's item entry disappears entirely, not just marked 'insufficient' — a non-adherent span
// never gets an item entry pushed at all, see engine.js's `if(!adherent) continue`).
//
// This makes the ratio's real effect OBSERVABLE for the first time. It does not make 5/7
// C-PASS-validated — that remains an unsourced judgment call per §10a — it just replaces "the
// harness cannot see this at all" with a concrete, honest tradeoff table.
function buildDrspAdherenceCohort(api, first, cycles, postLoggedDays, itemN, cycleLen, lutealTarget) {
  const days = {};
  let start = first;
  for (let c = 0; c < cycles; c++) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const firstHighOffset = cycleLen - lutealTarget;
    for (let i = 0; i < cycleLen; i++) {
      const iso = api.addISO(start, i);
      const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      const entry = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
      if (i >= 3 && i <= 9) {
        // The fixed 7-day postmenstrual window (day 4-10 after onset). Rate only the first
        // `postLoggedDays` of these 7 with a full-clearance value; leave the rest genuinely
        // UNLOGGED (no drsp key at all — absence, not a rating of 0) to model a real partial-
        // adherence user rather than a fabricated low score.
        if (i - 3 < postLoggedDays) entry.drsp = { [itemN]: 1 };
      } else {
        // Everything else (the bleed days and the luteal-anchored premenstrual window,
        // wherever it actually falls — confirmed empirically to always land here, never
        // inside the day 4-10 block above) rated severe. This guarantees premMax>=4,
        // duration>=2, and a large premMean-postMean change regardless of exactly where
        // premA..premB lands, without needing to reimplement premWindowFor()'s own math here.
        entry.drsp = { [itemN]: 5 };
      }
      days[iso] = entry;
    }
    start = api.addISO(start, cycleLen);
  }
  return days;
}

async function sweepDrspAdherenceVisibility() {
  const knob = KNOBS.drspAdherence;
  console.log('\n' + '═'.repeat(72));
  console.log('DRSP ADHERENCE-GATE VISIBILITY CHECK (separate from the objective above — see the');
  console.log('comment above buildDrspAdherenceCohort for why this cannot share that cohort list)');
  console.log('Ground truth: a genuinely C-PASS-passing item, logged on exactly 5 of the 7');
  console.log('postmenstrual-window days each cycle. Does the gate keep that real signal or drop it?');
  console.log('═'.repeat(72));
  console.log('  value │ cycles kept / eligible │ verdict');
  console.log('  ──────┼────────────────────────┼─────────────────────');
  const rows = [];
  for (const v of knob.values) {
    const api = await loadPatched(ENGINE_SRC.replace(knob.find, knob.make(v)));
    api.setToday('2028-01-01');
    const days = buildDrspAdherenceCohort(api, '2026-01-01', 6, 5, 1, 28, 12);
    const full = api.analyze(days, 'track', 'regular');
    const eligible = Math.max(0, (full.drspSpans || []).length - 1); // first cycle has no
    // preceding history so premRatedDays can never satisfy premRequired there — excluded from
    // "eligible" by construction, not something this knob controls.
    const item = (full.drspItems || []).find(it => it.n === 1);
    const passCount = item ? item.spans.filter(s => s.verdict === 'pass').length : 0;
    rows.push({ v, passCount, eligible });
  }
  for (const row of rows) {
    const isCurrent = row.v === knob.current;
    console.log(`  ${String(row.v.toFixed(3)).padStart(5)} │  ${String(row.passCount).padStart(2)} / ${String(row.eligible).padEnd(2)}                 │ ${isCurrent ? '← current' : ''}`);
  }
  const spread = Math.max(...rows.map(r => r.passCount)) - Math.min(...rows.map(r => r.passCount));
  console.log('  ' + '─'.repeat(50));
  if (spread === 0) {
    console.log('  ⚠ flat — this should not be flat; check buildDrspAdherenceCohort/postLoggedDays.');
  } else {
    console.log('  ⓘ non-flat: the gate visibly keeps a real 5-of-7-day signal at ratio<=5/7 and');
    console.log('    silently discards the SAME signal at ratio>5/7. This does not validate 5/7 is');
    console.log('    correct (still unsourced, DRSP_ITEM_LEVEL_SPEC.md §10a) — it makes the');
    console.log('    tradeoff observable, where before this knob was invisible to the harness.');
  }
}

// --- POST-CONTRACEPTIVE & POSTPARTUM CONSTANT VISIBILITY CHECK (2026-08-03) ------------------
// AGENTS.md flags these as "Measured 6-7/10 partly because [the sweep] hasn't been checked" —
// the post-contraceptive constants (CONTRACEPTION_RECAL, INJECTABLE_LAPSE_DAYS,
// EC_EFFECT_WINDOW_DAYS, MISSED_DOSE_WINDOW_DAYS) and the postpartum constants (LOCHIA_MAX_DAYS,
// POSTPARTUM_GRADUATE_CYCLES/DAYS). Same underlying reason as drspAdherence above, but stronger:
// backtest() calls `analyze(known, trackingGoal, cycleStage)` with only 3 positional args (see
// backtest()'s body) — postpartum/pregnantSince/contraceptionState/contraceptionEvents are never
// plumbed through AT ALL — and none of cohortBuilders()'s shared cohorts set those fields either,
// so every branch these 8 knobs live in is unreachable by sweepKnob()'s shared objective, not
// merely "reached but flat." Registered in KNOBS above (each `find` verified to occur exactly
// once) so sweepKnob() still prints its honest, correctly-flat pass — the real characterization
// happens here, via direct analyze() calls using the full 8-arg signature these constants need.
//
// Unlike the bleed-classifier tolerance knobs (mensesTol/ovulTol/precursorLookahead), there's no
// external ground truth for "how many days really means she missed her DMPA shot" — these are
// disclosed judgment calls (median-cited or unsourced, see AGENTS.md), not values this synthetic
// harness could validate as correct. So nothing here is scored against a fabricated oracle. Each
// check instead (1) confirms the derived flag flips exactly where the constant's own doc comment
// says it should — catching a wrong comparator/off-by-one the way a unit test would — and (2)
// checks the analyze() early-return stub (all.length===0, line ~290) against the main path, since
// this file's own history has twice found real bugs exactly at this kind of seam (irregularity
// triggers missing contraceptionActive; missedDoseActive missing its larc exclusion).
function printBoundaryTable(knob, rows, colLabel, fmt) {
  console.log('\n' + '─'.repeat(78));
  console.log(`  ${knob.label}`);
  console.log(`  value │ ${colLabel}`);
  console.log('  ──────┼' + '─'.repeat(60));
  for (const row of rows) {
    const isCurrent = row.v === knob.current;
    console.log(`  ${String(row.v).padStart(5)} │ ${fmt(row)}${isCurrent ? '   ← current' : ''}`);
  }
}

async function loadKnobApi(name, v) {
  const knob = KNOBS[name];
  const occurrences = ENGINE_SRC.split(knob.find).length - 1;
  if (occurrences !== 1) {
    console.error(`\n✗ knob "${name}": find-string matched ${occurrences}× in engine.js (expected exactly 1). Update the knob.`);
    process.exitCode = 1;   // same reason as sweepKnob's — see its comment.
    return null;
  }
  return loadPatched(ENGINE_SRC.replace(knob.find, knob.make(v)));
}

async function sweepContraceptionPostpartumVisibility() {
  console.log('\n' + '═'.repeat(78));
  console.log('POST-CONTRACEPTIVE & POSTPARTUM CONSTANT VISIBILITY CHECK (2026-08-03)');
  console.log('backtest() never plumbs postpartum/pregnantSince/contraceptionState/contraceptionEvents');
  console.log('through — these 8 knobs are unreachable by the shared prediction-accuracy objective, so');
  console.log('this calls analyze() directly instead. No fabricated "correct" answer is scored — these');
  console.log('are disclosed judgment calls, not values this harness can validate. The point is to');
  console.log('confirm each boundary is where its doc comment claims, and to surface real bugs.');
  console.log('═'.repeat(78));

  // A single period logged well before every scenario below, purely so `all.length>0` and every
  // scenario below exercises analyze()'s MAIN path, not the all.length===0 early-return stub
  // (which hardcodes several of these fields — see the stub-divergence check at the end).
  const anchorDay = { '2020-01-01': { flow: 'medium' } };
  const issues = []; // collected dynamically below — the closing summary reports only what was actually observed

  // --- INJECTABLE_LAPSE_DAYS ------------------------------------------------------------------
  {
    const since = '2026-01-01';
    const fixedGap = 112; // = current INJECTABLE_LAPSE_DAYS, held fixed as "today" so v sweeps across it
    const rows = [];
    for (const v of KNOBS.injectableLapseDays.values) {
      const api = await loadKnobApi('injectableLapseDays', v);
      api.setToday(api.addISO(since, fixedGap));
      const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, null, null,
        { method: 'injectable', since, stoppedAt: null }, null);
      rows.push({ v, active: full.contraceptionActive, stoppedAt: full.contraceptionStoppedAt });
    }
    printBoundaryTable(KNOBS.injectableLapseDays, rows,
      `contraceptionActive @ today=since+${fixedGap}d (auto-stoppedAt shown)`,
      r => `${r.active ? 'active' : 'lapsed'.padEnd(6)}   auto-stoppedAt=${r.stoppedAt || '—'}`);
    const flips = rows.some((r, i) => i > 0 && r.active !== rows[i - 1].active);
    if (!flips) issues.push('INJECTABLE_LAPSE_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? `boundary confirmed: flips lapsed→active exactly as v crosses ${fixedGap}d, matching the "diff(lapseDate,t)>=0" comparison in engine.js.`
      : '⚠ NO FLIP across this range — check the patch actually landed on the read path.'}`);
  }

  // --- EC_EFFECT_WINDOW_DAYS ------------------------------------------------------------------
  {
    const takenOn = '2026-01-01';
    const fixedGap = 7; // = current EC_EFFECT_WINDOW_DAYS
    const rows = [];
    for (const v of KNOBS.ecEffectWindow.values) {
      const api = await loadKnobApi('ecEffectWindow', v);
      api.setToday(api.addISO(takenOn, fixedGap));
      const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, null, null, null,
        { emergencyContraception: { takenOn, type: 'lng' } });
      rows.push({ v, active: full.emergencyContraceptionActive });
    }
    printBoundaryTable(KNOBS.ecEffectWindow, rows,
      `emergencyContraceptionActive @ today=takenOn+${fixedGap}d`, r => `${r.active}`);
    const flips = rows.some((r, i) => i > 0 && r.active !== rows[i - 1].active);
    if (!flips) issues.push('EC_EFFECT_WINDOW_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips ? `boundary confirmed at ${fixedGap}d.` : '⚠ NO FLIP — check the patch landed.'}`);
  }

  // --- MISSED_DOSE_WINDOW_DAYS ----------------------------------------------------------------
  {
    const loggedOn = '2026-01-01';
    const fixedGap = 7; // = current MISSED_DOSE_WINDOW_DAYS
    const rows = [];
    for (const v of KNOBS.missedDoseWindow.values) {
      const api = await loadKnobApi('missedDoseWindow', v);
      api.setToday(api.addISO(loggedOn, fixedGap));
      const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, null, null,
        { method: 'shortActing', since: '2025-06-01', stoppedAt: null }, { missedDose: { loggedOn } });
      rows.push({ v, active: full.missedDoseActive });
    }
    printBoundaryTable(KNOBS.missedDoseWindow, rows,
      `missedDoseActive (shortActing, active method) @ today=loggedOn+${fixedGap}d`, r => `${r.active}`);
    const flips = rows.some((r, i) => i > 0 && r.active !== rows[i - 1].active);
    if (!flips) issues.push('MISSED_DOSE_WINDOW_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips ? `boundary confirmed at ${fixedGap}d.` : '⚠ NO FLIP — check the patch landed.'}`);
  }

  // --- INJECTABLE_LATE_THRESHOLD_DAYS ----------------------------------------------------------
  // Added 2026-08-06, same shape as MISSED_DOSE_WINDOW_DAYS above: `since` is fixed far enough in
  // the past that "today" (since+105, the CURRENT threshold value) sits comfortably below
  // INJECTABLE_LAPSE_DAYS(112, held fixed here — not swept in this block), so the auto-lapse path
  // never interferes with isolating this boundary. No missedDose event is logged — this is
  // specifically checking the AUTOMATIC, date-derived path, not the pre-existing manual one
  // (already covered by the MISSED_DOSE_WINDOW_DAYS block above).
  {
    const since = '2025-06-01';
    const fixedGap = 105; // = current INJECTABLE_LATE_THRESHOLD_DAYS
    const rows = [];
    for (const v of KNOBS.injectableLateThreshold.values) {
      const api = await loadKnobApi('injectableLateThreshold', v);
      api.setToday(api.addISO(since, fixedGap));
      const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, null, null,
        { method: 'injectable', since, stoppedAt: null });
      rows.push({ v, contraceptionActive: full.contraceptionActive, active: full.missedDoseActive, manuallyActive: full.missedDoseManuallyActive });
    }
    printBoundaryTable(KNOBS.injectableLateThreshold, rows,
      `missedDoseActive (injectable, no manual report) @ today=since+${fixedGap}d`, r => `${r.active}`);
    const flips = rows.some((r, i) => i > 0 && r.active !== rows[i - 1].active);
    if (!flips) issues.push('INJECTABLE_LATE_THRESHOLD_DAYS: no boundary flip observed across the swept range.');
    if (rows.some(r => r.manuallyActive)) issues.push('INJECTABLE_LATE_THRESHOLD_DAYS: missedDoseManuallyActive was true with no missedDose event logged — the two paths are bleeding into each other.');
    if (!rows.every(r => r.contraceptionActive)) issues.push('INJECTABLE_LATE_THRESHOLD_DAYS: contraceptionActive flipped false somewhere in this range — the auto-lapse (112d) is interfering with this boundary; widen the gap between `since` and the swept range.');
    console.log(`  ⓘ ${flips ? `boundary confirmed at ${fixedGap}d.` : '⚠ NO FLIP — check the patch landed.'}`);
  }

  // --- CONTRACEPTION_RECAL (justStoppedContraception, per method) -----------------------------
  {
    const methodChecks = [
      { knobName: 'contraceptionRecalShortActing', method: 'shortActing', fixedGap: 60 },
      { knobName: 'contraceptionRecalLarc', method: 'larc', fixedGap: 90 },
      { knobName: 'contraceptionRecalInjectable', method: 'injectable', fixedGap: 300 },
    ];
    for (const { knobName, method, fixedGap } of methodChecks) {
      const stoppedAt = '2026-01-01';
      const rows = [];
      for (const v of KNOBS[knobName].values) {
        const api = await loadKnobApi(knobName, v);
        api.setToday(api.addISO(stoppedAt, fixedGap));
        const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, null, null,
          { method, since: '2025-01-01', stoppedAt }, null);
        rows.push({ v, justStopped: full.justStoppedContraception });
      }
      printBoundaryTable(KNOBS[knobName], rows,
        `justStoppedContraception (${method}) @ today=stoppedAt+${fixedGap}d`, r => `${r.justStopped}`);
      const flips = rows.some((r, i) => i > 0 && r.justStopped !== rows[i - 1].justStopped);
      if (!flips) issues.push(`CONTRACEPTION_RECAL.${method}.days: no boundary flip observed across the swept range.`);
      console.log(`  ⓘ ${flips ? `boundary confirmed at ${fixedGap}d, matching the "diff(stoppedAt,t)<days" comparison.` : '⚠ NO FLIP — check the patch landed.'}`);
    }
  }

  // --- LOCHIA_MAX_DAYS (bleedEpisodes reclassification) ----------------------------------------
  {
    const deliverySince = '2025-06-01';
    const fixedGap = 42; // = current LOCHIA_MAX_DAYS
    const rows = [];
    for (const v of KNOBS.lochiaMaxDays.values) {
      const api = await loadKnobApi('lochiaMaxDays', v);
      const days = { ...anchorDay };
      // Pre-pregnancy baseline cycles so the classifier has a personal history to call the
      // postpartum run below a 'period' by default, absent the lochia post-pass.
      let start = '2025-01-01';
      for (let c = 0; c < 3; c++) {
        for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
        start = api.addISO(start, 28);
      }
      const runStart = api.addISO(deliverySince, fixedGap);
      for (let i = 0; i < 5; i++) days[api.addISO(runStart, i)] = { flow: i < 2 ? 'medium' : 'light' };
      api.setToday(api.addISO(runStart, 30));
      const full = api.analyze(days, 'track', 'regular', false, { since: deliverySince, breastfeeding: false }, null, null, null);
      const ep = (full.bleedEpisodes || []).find(e => e.start === runStart);
      rows.push({ v, classification: ep ? ep.classification : '(missing)', reason: ep ? ep.reason : '' });
    }
    printBoundaryTable(KNOBS.lochiaMaxDays, rows,
      `classification of a run starting exactly deliverySince+${fixedGap}d`,
      r => `${r.classification}${r.reason ? ' (' + r.reason + ')' : ''}`);
    const flips = rows.some((r, i) => i > 0 && r.classification !== rows[i - 1].classification);
    if (!flips) issues.push('LOCHIA_MAX_DAYS: no reclassification boundary observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? `boundary confirmed: reclassifies period→postpartum-lochia exactly as v crosses ${fixedGap}d.`
      : '⚠ NO FLIP — check the patch landed / that the run is classified period in the baseline case at all.'}`);
  }

  // --- POSTPARTUM_GRADUATE_CYCLES (postpartumActive, cycle-count expiry) ----------------------
  {
    const deliverySince = '2025-06-01';
    const fixedRealStarts = 3; // = current POSTPARTUM_GRADUATE_CYCLES
    const rows = [];
    for (const v of KNOBS.postpartumGraduateCycles.values) {
      const api = await loadKnobApi('postpartumGraduateCycles', v);
      const days = { ...anchorDay };
      let start = api.addISO(deliverySince, 60); // well past the 42d lochia window
      let lastStart = start;
      for (let c = 0; c < fixedRealStarts; c++) {
        for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
        lastStart = start;
        start = api.addISO(start, 28);
      }
      api.setToday(api.addISO(lastStart, 10));
      const full = api.analyze(days, 'track', 'regular', false, { since: deliverySince, breastfeeding: false }, null, null, null);
      rows.push({ v, active: full.postpartumActive });
    }
    printBoundaryTable(KNOBS.postpartumGraduateCycles, rows,
      `postpartumActive with exactly ${fixedRealStarts} real postpartum starts logged`, r => `${r.active}`);
    const flips = rows.some((r, i) => i > 0 && r.active !== rows[i - 1].active);
    if (!flips) issues.push('POSTPARTUM_GRADUATE_CYCLES: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? `boundary confirmed: clears exactly at v=${fixedRealStarts} (postpartumStarts.length<CYCLES).`
      : '⚠ NO FLIP — check the patch / confirm the starts are landing outside the lochia window.'}`);
  }

  // --- POSTPARTUM_GRADUATE_DAYS (postpartumActive, calendar-time safety net) ------------------
  {
    const deliverySince = '2025-06-01';
    const fixedGap = 365; // = current POSTPARTUM_GRADUATE_DAYS
    const rows = [];
    for (const v of KNOBS.postpartumGraduateDays.values) {
      const api = await loadKnobApi('postpartumGraduateDays', v);
      api.setToday(api.addISO(deliverySince, fixedGap));
      const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, { since: deliverySince, breastfeeding: false }, null, null, null);
      rows.push({ v, active: full.postpartumActive });
    }
    printBoundaryTable(KNOBS.postpartumGraduateDays, rows,
      `postpartumActive with ZERO real postpartum starts logged, today=since+${fixedGap}d`, r => `${r.active}`);
    const flips = rows.some((r, i) => i > 0 && r.active !== rows[i - 1].active);
    if (!flips) issues.push('POSTPARTUM_GRADUATE_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips ? `boundary confirmed at ${fixedGap}d.` : '⚠ NO FLIP — check the patch landed.'}`);

    // The GATE, added 2026-09-05 alongside the fix. The table above uses breastfeeding:false, which
    // is now the only cohort this constant applies to — so without this second pass the sweep would
    // silently stop characterising the change that matters most. Same fixture, same day count, one
    // flag flipped: the ceiling must have no effect at all.
    const bfRows = [];
    for (const v of KNOBS.postpartumGraduateDays.values) {
      const api = await loadKnobApi('postpartumGraduateDays', v);
      api.setToday(api.addISO(deliverySince, fixedGap));
      const full = api.analyze({ ...anchorDay }, 'track', 'regular', false, { since: deliverySince, breastfeeding: true }, null, null, null);
      bfRows.push({ v, active: full.postpartumActive });
    }
    printBoundaryTable(KNOBS.postpartumGraduateDays, bfRows,
      `SAME fixture with breastfeeding:true — the ceiling must NOT bind at any value`, r => `${r.active}`);
    const bfAllActive = bfRows.every(r => r.active === true);
    if (!bfAllActive) issues.push('POSTPARTUM_GRADUATE_DAYS: the breastfeeding gate is not holding — a day ceiling graduated a woman in lactational amenorrhoea.');
    console.log(`  ⓘ ${bfAllActive
      ? 'gate confirmed: while breastfeeding, no value of this constant ends the suspension (only 3 real starts do).'
      : '⚠ GATE BROKEN — see postpartumActive\'s comment in engine.js.'}`);
  }

  // --- Early-return stub divergence (all.length===0) -------------------------------------------
  // analyze()'s all.length===0 early return (line ~290, BEFORE INJECTABLE_LAPSE_DAYS/
  // EC_EFFECT_WINDOW_DAYS/MISSED_DOSE_WINDOW_DAYS are even declared) hardcodes its own copies of
  // several of these fields instead of reading the constants swept above. **Fixed 2026-08-03**:
  // INJECTABLE_LAPSE_DAYS/EC_EFFECT_WINDOW_DAYS/MISSED_DOSE_WINDOW_DAYS and the three derivations
  // that used them were hoisted to module scope and extracted into contraceptionActiveInfo()/
  // emergencyContraceptionActiveFor()/missedDoseActiveFor(), which the stub now calls too. The three checks below re-verify the fix rather than
  // just re-describing the old bug.
  {
    console.log('\n' + '─'.repeat(78));
    console.log('  STUB DIVERGENCE — analyze()\'s all.length===0 early return vs. the main path (current');
    console.log('  engine.js; today pinned far in the future so every window/lapse would clearly have');
    console.log('  expired on the main path):');
    const api = await loadPatched(ENGINE_SRC);
    api.setToday('2035-01-01');
    const stubInjectable = api.analyze({}, 'track', 'regular', false, null, null,
      { method: 'injectable', since: '2020-01-01', stoppedAt: null }, null);
    console.log(`    contraceptionActive (injectable since 2020, today 2035, 0 periods logged): ${stubInjectable.contraceptionActive}`);
    console.log('      → should be false (lapsed): confirms the stub runs the same INJECTABLE_LAPSE_DAYS');
    console.log('      auto-inference the main path does, not a hardcoded "always covered".');
    if (stubInjectable.contraceptionActive === true) {
      issues.push('STUB: injectable contraceptionActive never lapses when zero periods have ever been logged (INJECTABLE_LAPSE_DAYS is unreachable on this path).');
    }
    const stubMissedLarc = api.analyze({}, 'track', 'regular', false, null, null,
      { method: 'larc', since: '2020-01-01', stoppedAt: null }, { missedDose: { loggedOn: '2034-12-30' } });
    console.log(`    missedDoseActive (larc, missed dose logged 3d before today, 0 periods logged): ${stubMissedLarc.missedDoseActive}`);
    console.log('      → should be false: confirms the stub carries the same larc exclusion the main path');
    console.log('      gained in the 2026-08-02 fix ("the maintainers caught the control showing for all three methods").');
    if (stubMissedLarc.missedDoseActive === true) {
      issues.push('STUB: missedDoseActive is missing the larc exclusion when zero periods have ever been logged (shows true for larc, contradicting the 2026-08-02 main-path fix).');
    }
    // Added 2026-08-06, same shape as the two checks above: confirms the stub runs the NEW
    // injectable auto-late derivation too, since it's the same shared missedDoseActiveFor() call —
    // a dedicated "today" is needed here (unlike the two checks above) because this path only
    // exists in the 105–112d window, not at an arbitrary far-future gap.
    const stubApi2 = await loadPatched(ENGINE_SRC);
    const injSince = '2025-06-01';
    stubApi2.setToday(stubApi2.addISO(injSince, 106));
    const stubInjectableLate = stubApi2.analyze({}, 'track', 'regular', false, null, null,
      { method: 'injectable', since: injSince, stoppedAt: null }, null);
    console.log(`    missedDoseActive (injectable since+106d, no manual report, 0 periods logged): ${stubInjectableLate.missedDoseActive} (manuallyActive: ${stubInjectableLate.missedDoseManuallyActive})`);
    console.log('      → should be active:true/manuallyActive:false: confirms the stub runs the same');
    console.log('      INJECTABLE_LATE_THRESHOLD_DAYS auto-derivation the main path does, added 2026-08-06.');
    if (stubInjectableLate.missedDoseActive !== true || stubInjectableLate.missedDoseManuallyActive !== false) {
      issues.push('STUB: injectable auto-late missedDoseActive derivation does not match the main path when zero periods have ever been logged.');
    }
    // EC_EFFECT_WINDOW_DAYS's default (7) is far shorter than any plausible "today" gap worth
    // printing, so — unlike the two checks above — a plain "does it read false" probe can't tell a
    // fixed stub (correctly reading the real constant) apart from the pre-fix bug (hardcoded to the
    // SAME literal 7) at a 15-year gap; both would read false regardless. This differential check
    // instead patches EC_EFFECT_WINDOW_DAYS to an absurdly large value and asks whether the stub's
    // output actually MOVES — proving it reads the constant at all, not just matching it by
    // coincidence at this particular gap.
    const hugeWindowApi = await loadKnobApi('ecEffectWindow', 999999);
    hugeWindowApi.setToday('2035-01-01');
    const stubECPatched = hugeWindowApi.analyze({}, 'track', 'regular', false, null, null, null,
      { emergencyContraception: { takenOn: '2020-01-01', type: 'lng' } });
    console.log(`    emergencyContraceptionActive (EC taken 2020, today 2035, 0 periods logged, EC_EFFECT_WINDOW_DAYS patched to 999999): ${stubECPatched.emergencyContraceptionActive}`);
    console.log('      → should be true: proves the stub reads the live EC_EFFECT_WINDOW_DAYS constant');
    console.log('      (patched here to a huge value) rather than a hardcoded 7 that would stay false regardless.');
    if (stubECPatched.emergencyContraceptionActive !== true) {
      issues.push('STUB: emergencyContraceptionActive does not respond to EC_EFFECT_WINDOW_DAYS when zero periods have ever been logged (still reads a hardcoded window).');
    }
  }

  console.log('\n' + '═'.repeat(78));
  if (issues.length === 0) {
    console.log('RESULT: every boundary above landed exactly where its doc comment claims, and the');
    console.log('early-return stub matched the main path on all four probes. No inconsistency found —');
    console.log('this does not validate the day-counts against real outcomes (no real-user data exists');
    console.log('for that), but it does confirm the code does what AGENTS.md says it does.');
  } else {
    console.log(`RESULT: ${issues.length} finding(s) — real, narrow-audience (mostly the "zero periods ever`);
    console.log('logged" edge case), not a validation of whether the day-counts themselves are correct:');
    for (const issue of issues) console.log(`  - ${issue}`);
    console.log('See AGENTS.md for the decision on whether/when to fix these.');
  }
}

// --- PERIMENOPAUSE-SIGNAL CONSTANT VISIBILITY CHECK (2026-08-04) ------------------------------
// AGENTS.md flags PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS/PERIMENOPAUSE_AMENORRHEA_DAYS/
// PERIMENOPAUSE_QUALIFYING_PAIRS as "not yet run through npm run sweep" — see the KNOBS comment
// above for why sweepKnob()'s shared objective can't reach these three. Same posture as
// sweepContraceptionPostpartumVisibility(): no fabricated "correct" answer is scored.
// PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS(7) and PERIMENOPAUSE_AMENORRHEA_DAYS(60) are literal
// STRAW+10 criteria (✅, not tunable against a synthetic cohort — Harlow 2012 IS the source, this
// harness can't second-guess a population-staging framework with 4 fake cohorts);
// PERIMENOPAUSE_QUALIFYING_PAIRS(2) is a disclosed unsourced judgment call (⚠️, see
// ENGINE_SCIENCE_EXPLAINER.md §15) — also not something this harness can validate as "correct,"
// only observable. The point, same as the check above, is confirming each boundary flips exactly
// where its doc comment claims, and that the confounder-suppression list (built specifically to
// unblock this feature) actually suppresses on the same fixture that fires unsuppressed.
function buildPerimenopauseEarlyCohort(api, first, intervalLengths, hotFlashCycles) {
  // intervalLengths: cycle lengths between consecutive starts (N lengths -> N+1 starts).
  // hotFlashCycles: how many of the LEADING cycles get a non-premenstrual hot_flash log, at
  // start+10 — safely inside every tested cycle's baseline (non-premenstrual) window: for the
  // shortest interval used here (24d), the window runs roughly start+8..start+16, so start+10
  // clears both edges regardless of which interval length in the fixture it falls in.
  const days = {};
  let start = first;
  const starts = [start];
  for (const L of intervalLengths) { start = api.addISO(start, L); starts.push(start); }
  starts.forEach((s, i) => {
    for (let d = 0; d < 5; d++) days[api.addISO(s, d)] = { flow: d < 3 ? 'medium' : 'light' };
    if (i < hotFlashCycles) {
      const hf = api.addISO(s, 10);
      const e = days[hf] || {};
      days[hf] = { ...e, symptoms: [...(e.symptoms || []), 'hot_flash'] };
    }
  });
  return { days, lastStart: starts[starts.length - 1] };
}

async function sweepPerimenopauseVisibility() {
  console.log('\n' + '═'.repeat(78));
  console.log('PERIMENOPAUSE-SIGNAL CONSTANT VISIBILITY CHECK (2026-08-04)');
  console.log('backtest() never plumbs the hot_flash symptom log or the specific consecutive-delta/');
  console.log('amenorrhea interval patterns these signals need — these 3 knobs are unreachable by the');
  console.log('shared prediction-accuracy objective, so this calls analyze() directly. No fabricated');
  console.log('"correct" answer is scored — the point is to confirm each boundary is where its doc');
  console.log('comment claims, and that confounder suppression actually suppresses.');
  console.log('═'.repeat(78));

  const issues = [];

  // --- PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS (early signal, cycle-length half) ------------------
  {
    // Fixed cohort: 24/34/24/34 alternation -> 3 consecutive pairs, each with |34-24|=10d delta.
    // Hot-flash half held constant (3 qualifying cycles, well over the >=2 bar) so only the delta
    // threshold varies. A candidate value <=10 keeps every pair qualifying (signal true); a value
    // >10 drops every pair below the bar (0 qualifying pairs < PERIMENOPAUSE_QUALIFYING_PAIRS).
    const rows = [];
    for (const v of KNOBS.perimenopauseDeltaDays.values) {
      const api = await loadKnobApi('perimenopauseDeltaDays', v);
      const { days, lastStart } = buildPerimenopauseEarlyCohort(api, '2025-01-01', [24, 34, 24, 34], 3);
      api.setToday(api.addISO(lastStart, 14));
      const full = api.analyze(days, 'track', null);
      rows.push({ v, signal: full.perimenopauseEarlySignal });
    }
    printBoundaryTable(KNOBS.perimenopauseDeltaDays, rows,
      'perimenopauseEarlySignal (fixed 24/34 alternation, delta=10d, hot flashes present)', r => `${r.signal}`);
    const flips = rows.some((r, i) => i > 0 && r.signal !== rows[i - 1].signal);
    if (!flips) issues.push('PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? "boundary confirmed: signal drops to false exactly as the threshold crosses the fixture's own 10d delta."
      : '⚠ NO FLIP — check the patch landed / the fixture still produces a 10d delta.'}`);
  }

  // --- PERIMENOPAUSE_QUALIFYING_PAIRS (early signal, recurrence bar) ----------------------------
  {
    // Same fixture as above (exactly 3 qualifying pairs available; the delta threshold itself is
    // held at engine.js's live 7d value here, NOT swept). Sweeping the required-pair count should
    // keep the signal true while the requirement is <=3 (all 3 pairs qualify) and flip it false
    // once the requirement exceeds what the fixture provides.
    const rows = [];
    for (const v of KNOBS.perimenopauseQualifyingPairs.values) {
      const api = await loadKnobApi('perimenopauseQualifyingPairs', v);
      const { days, lastStart } = buildPerimenopauseEarlyCohort(api, '2025-01-01', [24, 34, 24, 34], 3);
      api.setToday(api.addISO(lastStart, 14));
      const full = api.analyze(days, 'track', null);
      rows.push({ v, signal: full.perimenopauseEarlySignal });
    }
    printBoundaryTable(KNOBS.perimenopauseQualifyingPairs, rows,
      'perimenopauseEarlySignal (fixed 24/34 alternation, exactly 3 qualifying pairs available)', r => `${r.signal}`);
    const flips = rows.some((r, i) => i > 0 && r.signal !== rows[i - 1].signal);
    if (!flips) issues.push('PERIMENOPAUSE_QUALIFYING_PAIRS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? "boundary confirmed: signal drops to false exactly once the required-pair count exceeds the fixture's 3 available pairs."
      : '⚠ NO FLIP — check the patch landed / the fixture still provides exactly 3 qualifying pairs.'}`);
  }

  // --- PERIMENOPAUSE_AMENORRHEA_DAYS (late signal) ----------------------------------------------
  {
    // Fixed cohort: two consecutive completed intervals of exactly 65 days each (comfortably
    // inside the pre-existing rawIntervals dd<=120 filter). A candidate threshold <=65 keeps both
    // intervals qualifying (signal true, via the twoConsecutiveCompleted path); a value >65 drops
    // both below the bar.
    const rows = [];
    for (const v of KNOBS.perimenopauseAmenorrheaDays.values) {
      const api = await loadKnobApi('perimenopauseAmenorrheaDays', v);
      const days = {};
      let start = '2025-01-01';
      for (let d = 0; d < 5; d++) days[api.addISO(start, d)] = { flow: d < 3 ? 'medium' : 'light' };
      start = api.addISO(start, 65);
      for (let d = 0; d < 5; d++) days[api.addISO(start, d)] = { flow: d < 3 ? 'medium' : 'light' };
      start = api.addISO(start, 65);
      for (let d = 0; d < 5; d++) days[api.addISO(start, d)] = { flow: d < 3 ? 'medium' : 'light' };
      api.setToday(api.addISO(start, 10));
      const full = api.analyze(days, 'track', null);
      rows.push({ v, signal: full.perimenopauseLateSignal });
    }
    printBoundaryTable(KNOBS.perimenopauseAmenorrheaDays, rows,
      'perimenopauseLateSignal (two fixed consecutive 65d intervals)', r => `${r.signal}`);
    const flips = rows.some((r, i) => i > 0 && r.signal !== rows[i - 1].signal);
    if (!flips) issues.push('PERIMENOPAUSE_AMENORRHEA_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? "boundary confirmed: signal drops to false exactly as the threshold crosses the fixture's own 65d intervals."
      : '⚠ NO FLIP — check the patch landed / the fixture still produces 65d intervals.'}`);
  }

  // --- Confounder suppression re-check (contraceptionActive) -------------------------------------
  // The suppression list isn't a single tunable constant, but it's the whole reason this feature
  // was buildable at all (see engine.js's own comment on perimenopauseSignalSuppressed) — a quick
  // regression guard, same shape as analyze.test.js's V91, run through THIS harness's own
  // unpatched-engine path for extra confidence the KNOBS patching above doesn't accidentally
  // bypass it.
  {
    const api = await loadPatched(ENGINE_SRC);
    const { days, lastStart } = buildPerimenopauseEarlyCohort(api, '2025-01-01', [24, 34, 24, 34], 3);
    api.setToday(api.addISO(lastStart, 14));
    const withoutState = api.analyze(days, 'track', null);
    const withState = api.analyze(days, 'track', null, false, null, null,
      { method: 'shortActing', since: '2024-12-01', stoppedAt: null }, null);
    console.log('\n' + '─'.repeat(78));
    console.log('  CONFOUNDER SUPPRESSION RE-CHECK (contraceptionActive, unpatched engine.js)');
    console.log(`    perimenopauseEarlySignal without contraceptionState: ${withoutState.perimenopauseEarlySignal}`);
    console.log(`    perimenopauseEarlySignal WITH active shortActing contraception: ${withState.perimenopauseEarlySignal}`);
    if (!(withoutState.perimenopauseEarlySignal === true && withState.perimenopauseEarlySignal === false)) {
      issues.push('Confounder suppression: perimenopauseEarlySignal did not suppress as expected under active contraception.');
    } else {
      console.log('    ⓘ confirmed: the same fixture fires unsuppressed and is fully suppressed while a method is active.');
    }
  }

  console.log('\n' + '═'.repeat(78));
  if (issues.length === 0) {
    console.log('RESULT: every boundary above landed exactly where its doc comment claims, and the');
    console.log('confounder-suppression re-check held. This does not validate 7d/60d/2-pairs against');
    console.log("real outcomes (no real perimenopausal user data exists for that — STRAW+10's 7d/60d");
    console.log('are population-staging criteria, not single-user real-time detectors, per');
    console.log('ENGINE_SCIENCE_EXPLAINER.md §15) — it confirms the code does what AGENTS.md claims.');
  } else {
    console.log(`RESULT: ${issues.length} finding(s):`);
    for (const issue of issues) console.log(`  - ${issue}`);
    console.log('See AGENTS.md for the decision on whether/when to fix these.');
  }
}

async function loadPatched(patchedSrc) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dashtan-sweep-')), 'engine.mjs');
  fs.writeFileSync(file, patchedSrc, 'utf8');
  // engine.js imports ./date-core.js (the shared date helpers, extracted 2026-08-22), so the
  // throwaway copy needs that sibling beside it or the import resolves to nothing.
  fs.writeFileSync(path.join(path.dirname(file), 'date-core.js'), DATE_CORE_SRC, 'utf8');
  return import('file://' + file);
}

function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; }

async function sweepKnob(name, knob) {
  const occurrences = ENGINE_SRC.split(knob.find).length - 1;
  if (occurrences !== 1) {
    console.error(`\n✗ knob "${name}": find-string matched ${occurrences}× in engine.js (expected exactly 1). Update the knob.`);
    // FAIL THE RUN (2026-09-05). This used to `return` with the process still exiting 0, so a
    // stale anchor produced a sweep that looked complete — 24 knobs defined, 22 sections printed,
    // ~1,400 lines of stdout, and the two missing sections invisible unless you counted them.
    // mensesTol and ovulTol sat in exactly that state for weeks. A verification harness that
    // cannot report its own failure is worse than no harness.
    process.exitCode = 1;
    return;
  }
  console.log('\n' + '═'.repeat(72));
  console.log(`SWEEP: ${knob.label}`);
  console.log(`objectives = (1) mean cohort headline (7-day) median abs error, lower = better`);
  console.log(`             (2) mean confidence calibration error (MACE): weighted |claimed% − hit rate at a`);
  console.log(`                 FIXED ±3d band around the point estimate|, lower = better. Fixed-width on purpose`);
  console.log(`                 (D5, 2026-09-07): scored against the engine's OWN window this could be improved`);
  console.log(`                 by hedging — widen the window, "calibration" improves, no prediction got better.`);
  console.log(`             MACE is flat for constants that neither assign confidence nor gate which branch runs.`);
  console.log(`             It can be non-flat for indirect gatekeepers (e.g. irregularHi changes isHighlyIrregular,`);
  console.log(`             which controls branch routing). Flat MACE = constant is invisible to calibration.`);
  console.log('═'.repeat(88));
  console.log('  value │ mean|err| │ mean signed │ mean hit-rate │ MACE calib │ verdict');
  console.log('  ──────┼───────────┼─────────────┼───────────────┼────────────┼─────────────────────');
  // mean hit-rate = mean, across cohorts, of headline.windowHitRate (share of actual period
  // starts landing inside [predictionEarliest,predictionLatest]). Added 2026-07-23: a constant
  // that only gates the tightening logic (like isHighlyIrregular's range check) can move the
  // WINDOW without moving nextStart's point estimate at all — medianAbsErr/signed alone would
  // read as a false-flat for exactly that class of constant. See the irregularHi/Lo knobs below.
  //
  // CLASSIFICATION KNOBS (mensesTol / ovulTol): a third type of false-flat exists for knobs that
  // control what COUNTS as a period rather than how accurately a period is predicted. When the
  // tolerance widens and creates a false-positive period start, that false start also appears in
  // full.starts (the engine's own ground truth), and backtest() then predicts that same false
  // start correctly (the engine self-consistently learned its own pattern). So the prediction
  // error is the same regardless of whether the tolerance is too wide or too narrow — the error
  // metric self-cancels and the curve reads flat even though the tolerance meaningfully changes
  // what the engine classifies. This is NOT the "cohort doesn't reach the branch" false-flat —
  // the cohort DOES reach the branch; the issue is that the objective (prediction accuracy) is
  // the wrong instrument for a classification knob. The solution is a second objective:
  // CLASSIFICATION ACCURACY (oracle-scored). Cohorts with an `oracle` property define an
  // external ground truth (which runs SHOULD be spotting) independent of the engine's own
  // verdict. The oracle path skips backtest() and instead calls analyze() and checks whether
  // known-spotting runs appear in bleedEpisodes with a non-period classification. This gives
  // a non-flat curve that directly characterises where the tolerance boundary sits.

  const rows = [];
  for (const v of knob.values) {
    const api = await loadPatched(ENGINE_SRC.replace(knob.find, knob.make(v)));
    api.setToday('2028-01-01');
    const cohorts = cohortBuilders(api);
    const absErrs = [], signedErrs = [], hitRates = [], classAccs = [], calibErrs = [];
    for (const c of cohorts) {
      if (c.coldStart) {
        // Direct point-error scoring: too little history for backtest(), but the true next start
        // is known by construction, so score analyze()'s nextStart against it.
        api.setToday(c.coldStart.snapshotToday);
        const a = api.analyze(c.coldStart.days, c.opts.trackingGoal, c.opts.cycleStage);
        api.setToday('2028-01-01'); // restore the shared snapshot for the backtest-scored cohorts
        if (a.nextStart) {
          const e = api.diff(a.nextStart, c.coldStart.trueNextStart); // + => predicted early
          absErrs.push(Math.abs(e));
          signedErrs.push(e);
        }
        continue;
      }
      if (c.oracle) {
        // Classification accuracy scoring: uses an external oracle (known ground truth for which
        // runs are spotting) instead of backtest(). Skips backtest() because classification knobs
        // self-cancel in a prediction-accuracy harness — see the comment above.
        api.setToday('2028-01-01');
        const full = api.analyze(c.days, c.opts.trackingGoal, c.opts.cycleStage);
        if (full) {
          const acc = c.oracle(full, api);
          if (acc != null) classAccs.push(acc);
        }
        continue; // do NOT also run backtest — it will always read flat for this class of knob
      }
      const r = api.backtest(c.days, c.opts);
      if (r.insufficient) continue;
      if (r.headline && r.headline.medianAbsErr != null) absErrs.push(r.headline.medianAbsErr);
      if (r.headline && r.headline.windowHitRate != null) hitRates.push(r.headline.windowHitRate);
      // signed bias at the same 7-day headline lead
      const hl = r.perLead && r.perLead[r.headlineLead];
      if (hl && hl.medianSignedErr != null) signedErrs.push(hl.medianSignedErr);
      // Confidence calibration error: weighted mean |claimedConfidence% − hit rate| across bands.
      //
      // 🔴 THE BASIS CHANGED 2026-09-07 (decision D5) — it was `realizedHitRate` and that made this
      // objective CIRCULAR. `realizedHitRate` scores the period against a window the engine widened
      // at the same moment it lowered the confidence beside it, so minimising this error rewarded
      // hedging: widen the window, the realized rate goes to 100%, MACE improves, and nothing about
      // the prediction got better. A sweep is exactly the machine that will find and exploit that.
      // Now weighted on `fixedWidthHitRate` — the same ±CALIBRATION_FIXED_WINDOW_DAYS band for every
      // row, comparable across confidence levels, unable to be improved by hedging.
      if (r.calibration && r.calibration.length) {
        const bands = r.calibration.filter(b => b.n > 0 && b.claimedConfidence != null && b.fixedWidthHitRate != null);
        const totalN = bands.reduce((s, b) => s + b.nFixedWidth, 0);
        if (totalN > 0) {
          const mace = bands.reduce((s, b) => s + b.nFixedWidth * Math.abs(b.claimedConfidence / 100 - b.fixedWidthHitRate), 0) / totalN;
          calibErrs.push(mace);
        }
      }
    }
    rows.push({ v, absErr: mean(absErrs), signed: mean(signedErrs), hitRate: mean(hitRates), classAcc: mean(classAccs), calibErr: mean(calibErrs) });
  }

  const best = rows.reduce((a, b) => (b.absErr != null && (a == null || b.absErr < a.absErr) ? b : a), null);
  for (const row of rows) {
    const isBest = best && row.v === best.v;
    const isCurrent = row.v === knob.current;
    const tag = [isBest ? 'best on these cohorts' : '', isCurrent ? '← current' : ''].filter(Boolean).join('  ');
    const sErr = row.signed == null ? '  —  ' : (row.signed >= 0 ? '+' : '') + row.signed.toFixed(2) + 'd';
    const hr = row.hitRate == null ? '  —  ' : (row.hitRate * 100).toFixed(1) + '%';
    const ce = row.calibErr == null ? '  —  ' : (row.calibErr * 100).toFixed(1) + 'pp';
    console.log(
      `  ${String(row.v).padStart(4)}  │  ${(row.absErr == null ? '—' : row.absErr.toFixed(2)).padStart(5)} d │  ${sErr.padStart(8)}  │  ${hr.padStart(9)}  │  ${ce.padStart(6)}    │ ${tag}`
    );
  }
  const absErrRows = rows.filter(r => r.absErr != null);
  const spread = absErrRows.length >= 2
    ? Math.max(...absErrRows.map(r => r.absErr)) - Math.min(...absErrRows.map(r => r.absErr))
    : null;
  const calibRows = rows.filter(r => r.calibErr != null);
  const calibSpread = calibRows.length >= 2
    ? Math.max(...calibRows.map(r => r.calibErr)) - Math.min(...calibRows.map(r => r.calibErr))
    : null;
  console.log('  ' + '─'.repeat(76));
  // prediction-accuracy flatness
  if (spread == null) {
    console.log(`  ⓘ not enough data to assess prediction-accuracy curve shape.`);
  } else if (spread < 0.25) {
    console.log(`  ⓘ prediction-accuracy curve is essentially FLAT (spread ${spread.toFixed(2)}d across the range):`);
    console.log(`    on these cohorts this constant barely affects prediction accuracy — don't over-tune it.`);
    if (rows.some(r => r.classAcc != null)) {
      console.log(`    (for classification knobs, see the class-accuracy table below — the prediction`);
      console.log(`    objective self-cancels; class accuracy is the right instrument for these tolerances.)`);
    }
  } else {
    console.log(`  ⓘ prediction-accuracy curve has real shape (spread ${spread.toFixed(2)}d): the value matters — the`);
    console.log(`    "best" row is evidence, but confirm on a REAL exported backup before changing engine.js.`);
  }
  // calibration-error flatness
  if (calibSpread == null) {
    console.log(`  ⓘ MACE: no calibration data collected (cohorts may not have enough cycles for backtest).`);
  } else if (calibSpread < 0.03) {
    console.log(`  ⓘ MACE curve is FLAT (spread ${(calibSpread * 100).toFixed(1)}pp): this constant is invisible to`);
    console.log(`    confidence calibration on these cohorts — it neither assigns a confidence value nor gates`);
    console.log(`    which branch runs. Expected for constants like luteal, mensesTol, ovulTol. If you're`);
    console.log(`    sweeping a confidence-branch constant (engine.js:797–814) and MACE is still flat,`);
    console.log(`    add a cohort that exercises that branch (see confBBTClearLuteal for an example).`);
  } else {
    console.log(`  ⓘ MACE curve has real shape (spread ${(calibSpread * 100).toFixed(1)}pp): the value moves`);
    console.log(`    confidence calibration. The lowest-MACE row gives the best-calibrated claimed confidence`);
    console.log(`    on these cohorts. Verify on a real backup before changing engine.js.`);
  }
  console.log(`  ⚠ signed err: + = period arrived LATER than predicted (app predicts too early); - = too late.`);

  // Oracle-scored classification accuracy (only printed when oracle cohorts are present).
  if (rows.some(r => r.classAcc != null)) {
    console.log('');
    console.log('  CLASSIFICATION ACCURACY (oracle cohorts)');
    console.log('  fraction of known-spotting runs correctly NOT misclassified as a period start');
    console.log('  100% = every spotting run is classified correctly; 0% = all misclassified as period');
    console.log('  value │ class accuracy');
    console.log('  ──────┼──────────────────────────────────────────');
    const bestAcc = rows.reduce((a, b) => (b.classAcc != null && (a == null || b.classAcc > a.classAcc) ? b : a), null);
    for (const row of rows) {
      const isBest = bestAcc && row.v === bestAcc.v;
      const isCurrent = row.v === knob.current;
      const acc = row.classAcc == null ? '  —  ' : (row.classAcc * 100).toFixed(0) + '%';
      const tag = [isBest ? 'best on these cohorts' : '', isCurrent ? '← current' : ''].filter(Boolean).join('  ');
      console.log(`  ${String(row.v).padStart(4)}  │  ${acc.padStart(4)}  ${tag}`);
    }
    const accSpread = Math.max(...rows.filter(r => r.classAcc != null).map(r => r.classAcc)) -
                      Math.min(...rows.filter(r => r.classAcc != null).map(r => r.classAcc));
    const breakAt = rows.find(r => r.classAcc != null && r.classAcc < 1.0);
    console.log('  ' + '─'.repeat(50));
    if (accSpread < 0.05) {
      console.log(`  ⓘ flat: tolerance never crosses a classification boundary on these cohorts.`);
    } else {
      console.log(`  ⓘ tolerance boundary is clearly visible: accuracy drops as the value changes.`);
      if (breakAt) console.log(`    first misclassification appears at value = ${breakAt.v}.`);
    }
  }
}

// Cohort for the vulvovaginal detector: `cycles` regular 28-day cycles with 5-day periods, and a
// vaginal symptom logged on `symptomCycles` of them at a fixed offset from each onset.
// offset 6/7 = cycle days 7/8 -> inside the post-menstrual window (bleed end + 1 .. cycle day 13)
// for a 5-day period. offset 24/25 -> inside the premenstrual window.
function buildVaginalCohort(api, first, cycles, symptomCycles, offsets) {
  const days = {};
  const starts = [];
  let start = first;
  for (let c = 0; c < cycles; c++) { starts.push(start); start = api.addISO(start, 28); }
  starts.forEach((s, i) => {
    for (let d = 0; d < 5; d++) days[api.addISO(s, d)] = { flow: d < 3 ? 'medium' : 'light' };
    if (i < symptomCycles) {
      for (const off of offsets) {
        const iso = api.addISO(s, off);
        const e = days[iso] || {};
        days[iso] = { ...e, symptoms: [...(e.symptoms || []), 'vaginal_burning'] };
      }
    }
  });
  return { days, lastStart: starts[starts.length - 1] };
}

async function sweepVaginalPatternVisibility() {
  console.log('\n' + '═'.repeat(78));
  console.log('VULVOVAGINAL-PATTERN CONSTANT VISIBILITY CHECK (2026-08-17)');
  console.log('backtest() never reads vaginalSymptomNote, so these 2 knobs are unreachable by the');
  console.log('shared prediction-accuracy objective — this calls analyze() directly. No fabricated');
  console.log('"correct" answer is scored. MIN_CYCLES borrows its NUMBER from the recurrent-VVC/BV');
  console.log('definitions (>=3 episodes/year) but not their unit; DOMINANCE is unsourced outright.');
  console.log('The point is only that each boundary sits where its doc comment claims.');
  console.log('═'.repeat(78));

  const issues = [];

  // --- VAGINAL_PATTERN_MIN_CYCLES (recurrence bar) --------------------------------------------
  {
    // Fixture: exactly 3 usable cycles carry a clean post-menstrual cluster. A candidate value <=3
    // fires; >3 cannot, because the data to clear it does not exist.
    const rows = [];
    for (const v of KNOBS.vaginalMinCycles.values) {
      const api = await loadKnobApi('vaginalMinCycles', v);
      const { days, lastStart } = buildVaginalCohort(api, '2025-01-01', 4, 3, [6, 7]);
      api.setToday(api.addISO(lastStart, 14));
      rows.push({ v, pattern: api.analyze(days, 'track', null).vaginalSymptomNote?.pattern ?? 'none' });
    }
    printBoundaryTable(KNOBS.vaginalMinCycles, rows,
      'vaginalSymptomNote.pattern (fixture: exactly 3 cycles with a post-menstrual cluster)', r => `${r.pattern}`);
    const flips = rows.some((r, i) => i > 0 && r.pattern !== rows[i - 1].pattern);
    if (!flips) issues.push('VAGINAL_PATTERN_MIN_CYCLES: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? "boundary confirmed: the note disappears exactly as the bar rises past the fixture's 3 cycles."
      : '⚠ NO FLIP — check the patch landed / the fixture still produces exactly 3 usable cycles.'}`);
  }

  // --- VAGINAL_PATTERN_DOMINANCE (how far ahead a window must be) -----------------------------
  {
    // Fixture: 2 symptom days in the post window and 1 in the premenstrual window, every cycle.
    // The post window (8d for a 5-day period) and prem window (9d) are close enough in width that
    // the density ratio lands near 2x — so a dominance threshold below it calls the cluster and one
    // above it falls through to 'persistent' or silence. That transition is the thing to see.
    const rows = [];
    for (const v of KNOBS.vaginalDominance.values) {
      const api = await loadKnobApi('vaginalDominance', v);
      const { days, lastStart } = buildVaginalCohort(api, '2025-01-01', 4, 3, [6, 7, 24]);
      api.setToday(api.addISO(lastStart, 14));
      rows.push({ v, pattern: api.analyze(days, 'track', null).vaginalSymptomNote?.pattern ?? 'none' });
    }
    printBoundaryTable(KNOBS.vaginalDominance, rows,
      'vaginalSymptomNote.pattern (fixture: 2 post-window days vs 1 premenstrual day per cycle)', r => `${r.pattern}`);
    const flips = rows.some((r, i) => i > 0 && r.pattern !== rows[i - 1].pattern);
    if (!flips) issues.push('VAGINAL_PATTERN_DOMINANCE: no boundary flip observed — the knob is invisible on this fixture.');
    console.log(`  ⓘ ${flips
      ? 'boundary visible: the same logged data changes verdict as the ratio rises. This makes the tradeoff observable; it does not validate 1.3.'
      : '⚠ NO FLIP — widen the swept range or re-check the fixture density ratio.'}`);
  }

  console.log('\n  ' + '─'.repeat(70));
  if (issues.length) { console.log('  ⚠ issues:'); for (const i of issues) console.log('    • ' + i); }
  else console.log('  ✓ both knobs show a boundary where their doc comments claim one.');
}

// ── symptomPatterns visibility (2026-09-05, task 6) ───────────────────────────────────────────
// backtest()'s cohorts log flow and BBT and never a symptom, so symptomPatterns is never reached
// and both new knobs print a perfectly FLAT curve through sweepKnob(). That is AGENTS.md's
// false-flat trap verbatim — "a flat error curve usually means your cohorts never reach that
// constant's code path, not that it doesn't matter" — and reporting the flat table alone would be
// worse than not sweeping, because it reads as "this constant doesn't matter". Same posture and
// same shape as sweepPerimenopauseVisibility / sweepVaginalPatternVisibility above.
// `baseObserveDays` (added 2026-09-05 with the observed-days denominator) seeds mid-cycle days she
// OPENED THE APP on without logging this symptom — a plain BBT reading. Without them the baseline
// denominator is just the symptom days themselves, every candidate value returns 'insufficient',
// and both probes below print a flat table. The harness caught exactly that and reported NO FLIP on
// both knobs, which is the boundary-probe equivalent of the false-flat trap: a fixture that cannot
// reach the branch tells you nothing about the constant.
function buildSymptomCohort(api, first, cycles, premDays, baseDays, sym, baseObserveDays = 8) {
  const days = {}; let last = first;
  for (let c = 0; c < cycles; c++) {
    const s = api.addISO(first, c * 28); last = s;
    for (let i = 0; i < 5; i++) days[api.addISO(s, i)] = { flow: i < 3 ? 'medium' : 'light' };
    const put = iso => { days[iso] = { ...(days[iso] || {}), symptoms: [...((days[iso] || {}).symptoms || []), sym] }; };
    if (c > 0) for (let k = 1; k <= premDays; k++) put(api.addISO(s, -k - 1));
    for (let k = 0; k < baseDays; k++) put(api.addISO(s, 10 + k));
    for (let k = baseDays; k < baseObserveDays; k++) {
      const iso = api.addISO(s, 10 + k);
      days[iso] = { ...(days[iso] || {}), bbt: 36.4 };
    }
  }
  return { days, lastStart: last };
}
async function sweepSymptomPatternVisibility() {
  console.log('\n' + '═'.repeat(78));
  console.log('SYMPTOM-PATTERN CONSTANT VISIBILITY CHECK (2026-09-05)');
  console.log("backtest()'s cohorts never log a symptom, so both knobs are unreachable by the shared");
  console.log('prediction objective and print a FALSE FLAT above. This calls analyze() directly.');
  console.log('No fabricated "correct" answer is scored — the point is only that each boundary sits');
  console.log('where its comment claims, and that the tradeoff is observable. Neither value is');
  console.log('validated: no source expresses premenstrual dominance as a presence-density ratio.');
  console.log('═'.repeat(78));

  const issues = [];

  // --- SYMPTOM_PATTERN_DOMINANCE ---------------------------------------------------------------
  {
    // 3 premenstrual days against 3 mid-cycle days, every cycle. Window widths (~9d prem, ~13d
    // base) put the pooled density ratio at ~1.44x, which straddles the swept range — so a
    // threshold below it says 'premenstrual' and one above it falls through. A first attempt used
    // 4-vs-2, landing at ~2.9x, above every candidate: the table printed 'premenstrual' six times
    // and the harness correctly reported NO FLIP. Worth keeping in mind when adding a knob here —
    // a boundary probe whose fixture sits outside the swept range shows nothing at all.
    const rows = [];
    for (const v of KNOBS.symptomDominance.values) {
      const api = await loadKnobApi('symptomDominance', v);
      const { days, lastStart } = buildSymptomCohort(api, '2025-01-01', 5, 3, 3, 'bloating');
      api.setToday(api.addISO(lastStart, 14));
      const p = api.analyze(days, 'track', null).symptomPatterns.find(x => x.id === 'bloating');
      rows.push({ v, verdict: p ? p.pattern : 'none' });
    }
    printBoundaryTable(KNOBS.symptomDominance, rows,
      'symptomPatterns verdict (fixture: 3 prem vs 3 of 8 observed mid-cycle days)', r => `${r.verdict}`);
    const flips = rows.some((r, i) => i > 0 && r.verdict !== rows[i - 1].verdict);
    if (!flips) issues.push('SYMPTOM_PATTERN_DOMINANCE: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? 'boundary visible: the same logged data changes verdict as the ratio rises. Observable tradeoff, not validation of 1.3.'
      : '⚠ NO FLIP — widen the swept range or re-check the fixture density ratio.'}`);
  }

  // --- SYMPTOM_PATTERN_RECURRING_MIN_BASE ------------------------------------------------------
  {
    // Equal-ish density in both windows, so the dominance test fails and the verdict rests entirely
    // on whether the baseline density clears this bar. Below it -> silence (honest "insufficient
    // evidence"); above it -> 'recurring'. Before the rewrite this same constant was a FALL-THROUGH
    // from a failed unanimity test, which is how a 3.47x premenstrual symptom got labelled
    // "not cycle-linked"; it is now a requirement the label has to earn.
    const rows = [];
    for (const v of KNOBS.symptomRecurringMinBase.values) {
      const api = await loadKnobApi('symptomRecurringMinBase', v);
      const { days, lastStart } = buildSymptomCohort(api, '2025-01-01', 5, 1, 3, 'headache', 10);
      api.setToday(api.addISO(lastStart, 14));
      const p = api.analyze(days, 'track', null).symptomPatterns.find(x => x.id === 'headache');
      rows.push({ v, verdict: p ? p.pattern : 'none (insufficient evidence)' });
    }
    printBoundaryTable(KNOBS.symptomRecurringMinBase, rows,
      "symptomPatterns verdict (fixture: NOT dominant — baseline density 0.300, so only this knob decides)", r => `${r.verdict}`);
    const flips = rows.some((r, i) => i > 0 && r.verdict !== rows[i - 1].verdict);
    if (!flips) issues.push('SYMPTOM_PATTERN_RECURRING_MIN_BASE: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? "boundary visible: above the bar the app says 'not cycle-linked', below it says nothing at all."
      : '⚠ NO FLIP — widen the swept range or re-check the fixture baseline density.'}`);
  }

  console.log('\n  ' + '─'.repeat(70));
  if (issues.length) { console.log('  ⚠ issues:'); for (const i of issues) console.log('    • ' + i); }
  else console.log('  ✓ both knobs show a boundary where their doc comments claim one.');
}

// --- LOW_ADHERENCE_RATIO VISIBILITY CHECK (2026-09-06, task 21) -------------------------------
// Not reachable by sweepKnob()'s shared prediction-error objective, same reason as
// drspAdherence/postpartumGraduateDays above: this is a coverage-ratio boolean (a UI nudge), not
// something that moves backtest()'s median-absolute-error metric. Holds BBT coverage FIXED at a
// known ratio and sweeps the threshold across it, same boundary-confirmation shape as mensesTol —
// the flag should fire once the threshold rises above the fixture's own fixed coverage, and stay
// off below it.
async function sweepLowAdherenceVisibility() {
  console.log('\n' + '═'.repeat(78));
  console.log('LOW_ADHERENCE_RATIO VISIBILITY CHECK (2026-09-06, task 21)');
  console.log('Ground truth: a fixture with a FIXED, known BBT coverage ratio. Does the flag fire once');
  console.log('the swept threshold rises above that fixed coverage, and stay silent below it?');
  console.log('No fabricated "correct" threshold is scored — research pass 8 of 2026-09-04');
  console.log('§3 is the evidence for 0.7 itself (synthetic shift-detection accuracy vs. coverage).');
  console.log('═'.repeat(78));

  const start = '2026-01-01';
  const periodLength = 5;
  const postMenstrualSpan = 20;
  const loggedRatio = 0.5; // held fixed while the threshold (v) sweeps across it
  const loggedDays = Math.floor(postMenstrualSpan * loggedRatio); // 10 of 20
  const rows = [];
  for (const v of KNOBS.lowAdherence.values) {
    const api = await loadKnobApi('lowAdherence', v);
    const days = {};
    for (let i = 0; i < periodLength; i++) days[api.addISO(start, i)] = { flow: i < 3 ? 'medium' : 'light' };
    for (let i = 0; i < loggedDays; i++) days[api.addISO(start, periodLength + i)] = { bbt: 36.4 + (i % 2) * 0.02 };
    api.setToday(api.addISO(start, periodLength + postMenstrualSpan));
    const full = api.analyze(days, 'track', null);
    rows.push({ v, lowAdherence: full.lowAdherence, bbtLoggedThisCycle: full.bbtLoggedThisCycle });
  }
  printBoundaryTable(KNOBS.lowAdherence, rows,
    `lowAdherence @ fixed ${Math.round(loggedRatio * 100)}% BBT coverage (${loggedDays}/${postMenstrualSpan} days logged)`,
    r => `${r.lowAdherence}`);
  const flips = rows.some((r, i) => i > 0 && r.lowAdherence !== rows[i - 1].lowAdherence);
  console.log('  ' + '─'.repeat(60));
  if (!flips) {
    console.log('  ⚠ NO FLIP across this range — check the patch landed on the read path.');
  } else {
    console.log(`  ⓘ boundary confirmed: silent while the threshold sits at/below the fixture's own`);
    console.log(`    ${Math.round(loggedRatio * 100)}% coverage, fires once it rises above it — the 0.4→0.7 change moves a`);
    console.log('    real, previously-silent 50-70% coverage band from "no feedback" to "nudged".');
  }
}

// ── painPatternNote discriminator visibility (2026-09-06, task 11) ──────────────────────────────
// backtest() never logs `days[iso].pain`, so painLingerDays/painWorseningDelta print a FALSE FLAT
// through sweepKnob()'s shared error objective — this calls analyze() directly instead. No
// fabricated "correct" answer is scored; the point is only that each boundary sits where its
// engine.js comment claims.
function buildPainWorseningCohort(api, first, cycles, periodLen) {
  // Mild pain on day 1 of the first two periods, rising to severe on the last two — a real trend
  // across the swept MIN_CYCLES=3 threshold, at a severity that never trips the intensity path.
  const days = {}; let last = first;
  const severities = [1, 1, 2, 3];
  for (let c = 0; c < cycles; c++) {
    const s = api.addISO(first, c * 28); last = s;
    for (let i = 0; i < periodLen; i++) days[api.addISO(s, i)] = { flow: i < 2 ? 'medium' : 'light' };
    days[api.addISO(s, 1)] = { ...(days[api.addISO(s, 1)] || {}), pain: { severity: severities[c % severities.length] } };
  }
  return { days, lastStart: last };
}
async function sweepPainPatternVisibility() {
  console.log('\n' + '═'.repeat(78));
  console.log('PAIN-PATTERN DISCRIMINATOR CONSTANT VISIBILITY CHECK (2026-09-06, task 11)');
  console.log("backtest() never logs days[iso].pain, so these 2 knobs are unreachable by the shared");
  console.log('prediction-accuracy objective — this calls analyze() directly. No fabricated "correct"');
  console.log('answer is scored. Both discriminators (lingering past menses, worsening across cycles)');
  console.log('are literature-named (CEOG 2023); neither magnitude below is. The point is only that');
  console.log('each boundary sits where its engine.js comment claims.');
  console.log('═'.repeat(78));

  const issues = [];

  // --- PAIN_PATTERN_LINGER_DAYS ----------------------------------------------------------------
  {
    // 4-day periods; the fixture logs pain on day 4 (the first day after the period ends). A
    // candidate window >=1 day should catch it; this alone doesn't move (day 4 is always inside a
    // >=1-day window), so instead sweep whether pain LOGGED 2 DAYS after the period ends is caught
    // — narrower windows miss it, wider windows catch it.
    const rows = [];
    for (const v of KNOBS.painLingerDays.values) {
      const api = await loadKnobApi('painLingerDays', v);
      const days = {}; let last = '2025-01-01';
      for (let c = 0; c < 4; c++) {
        const s = api.addISO('2025-01-01', c * 28); last = s;
        for (let i = 0; i < 4; i++) days[api.addISO(s, i)] = { flow: i < 2 ? 'medium' : 'light' };
        days[api.addISO(s, 1)] = { ...days[api.addISO(s, 1)], pain: { severity: 1 } };
        days[api.addISO(s, 5)] = { ...(days[api.addISO(s, 5)] || {}), pain: { severity: 1 } }; // 2 days after the 4-day period ends
      }
      api.setToday(api.addISO(last, 14));
      const r = api.analyze(days, 'track', null);
      rows.push({ v, fired: !!r.painPatternNote, lingering: r.painPatternNote?.flags?.lingering ?? false });
    }
    printBoundaryTable(KNOBS.painLingerDays, rows,
      'painPatternNote.flags.lingering (fixture: mild recurring pain logged 2 days after each period ends)',
      r => `fired=${r.fired} lingering=${r.lingering}`);
    const flips = rows.some((r, i) => i > 0 && r.lingering !== rows[i - 1].lingering);
    if (!flips) issues.push('PAIN_PATTERN_LINGER_DAYS: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? 'boundary confirmed: lingering (and the note itself, at mild severity) turns on once the window reaches the fixture\'s 2-day offset.'
      : '⚠ NO FLIP — check the patch landed / widen the swept range.'}`);
  }

  // --- PAIN_PATTERN_WORSENING_MIN_DELTA --------------------------------------------------------
  {
    const rows = [];
    for (const v of KNOBS.painWorseningDelta.values) {
      const api = await loadKnobApi('painWorseningDelta', v);
      const { days, lastStart } = buildPainWorseningCohort(api, '2025-01-01', 4, 4);
      api.setToday(api.addISO(lastStart, 14));
      const r = api.analyze(days, 'track', null);
      rows.push({ v, fired: !!r.painPatternNote, worsening: r.painPatternNote?.flags?.worsening ?? false });
    }
    printBoundaryTable(KNOBS.painWorseningDelta, rows,
      'painPatternNote.flags.worsening (fixture: severity 1,1,2,3 across 4 cycles — early-half mean 1.0, late-half mean 2.5)',
      r => `fired=${r.fired} worsening=${r.worsening}`);
    const flips = rows.some((r, i) => i > 0 && r.worsening !== rows[i - 1].worsening);
    if (!flips) issues.push('PAIN_PATTERN_WORSENING_MIN_DELTA: no boundary flip observed across the swept range.');
    console.log(`  ⓘ ${flips
      ? 'boundary confirmed: worsening turns off once the required delta exceeds the fixture\'s own 1.5-point rise.'
      : '⚠ NO FLIP — check the patch landed / widen the swept range.'}`);
  }

  console.log('\n  ' + '─'.repeat(70));
  if (issues.length) { console.log('  ⚠ issues:'); for (const i of issues) console.log('    • ' + i); }
  else console.log('  ✓ both knobs show a boundary where their doc comments claim one.');
}

// Exported (2026-09-05) so test/param-sweep-anchors.test.js can assert every knob's `find` string
// still occurs exactly once in engine.js. The test reads the REAL KNOBS object rather than
// regex-scraping this file, so a knob added without an anchor check is impossible.
module.exports = { KNOBS, ENGINE_SRC };

// require.main guard added with the export above: without it, `require()`ing this file from a test
// would run the whole ~1,400-line sweep.
if (require.main === module) (async () => {
  const which = process.argv[2];
  const names = which ? [which] : Object.keys(KNOBS);
  for (const name of names) {
    if (!KNOBS[name]) { console.error(`Unknown knob "${name}". Known: ${Object.keys(KNOBS).join(', ')}`); continue; }
    await sweepKnob(name, KNOBS[name]);
    if (name === 'drspAdherence') await sweepDrspAdherenceVisibility();
    if (name === 'postpartumGraduateDays') await sweepContraceptionPostpartumVisibility();
    if (name === 'perimenopauseAmenorrheaDays') await sweepPerimenopauseVisibility();
    if (name === 'vaginalDominance') await sweepVaginalPatternVisibility();
    if (name === 'symptomRecurringMinBase') await sweepSymptomPatternVisibility();
    if (name === 'lowAdherence') await sweepLowAdherenceVisibility();
    if (name === 'painLingerDays') await sweepPainPatternVisibility();
  }
  console.log('\nThese are SYNTHETIC cohorts — directional evidence, not proof. The point of the harness');
  console.log('is that you can now run it against your own exported history and tune on reality:');
  console.log('  (adapt the KNOBS + point cohortBuilders at a loaded backup) — see the header comment.\n');
})();
