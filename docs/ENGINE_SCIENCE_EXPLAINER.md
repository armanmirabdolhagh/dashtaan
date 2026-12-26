# Dashtaan Engine — Why It Works This Way, and What's Actually Validated

> **Scope.** This file answers *is this logic scientifically defensible?* with per-mechanism
> ✅/⚠️/❌ verdicts. `MENSTRUAL_SCIENCE_REFERENCES.md` answers *what does the literature say?* A new
> citation goes there; a new verdict goes here.

Compiled from `src/engine.js`, `MENSTRUAL_SCIENCE_REFERENCES.md`,
the bleed-classifier redesign spec, and `../AGENTS.md`. Purpose: for every piece of
prediction/classification logic in the engine, state
what it does, why it's built that way, and whether real clinical/scientific literature supports it
— or whether it's an unvalidated, hand-tuned choice. It ties each citation to the exact line of logic it backs.

Legend: ✅ validated by cited literature · ⚠️ partially supported / literature exists but doesn't
pin the exact number · ❌ no literature support found, hand-tuned only.

---

## 1. Ovulation detection: the 3-over-6 BBT rule (`detectThermalShift`)

**What it does:** scans daily basal body temperature (BBT) readings for three consecutive
readings above a "coverline" (the max of up to 6 clean readings before them), with the third
reading ≥0.2°C above the coverline — plus two official exceptions for a low third reading or one
transient dip. Disturbed readings (illness, alcohol, poor sleep, hormonal contraception) are
excluded as *missing*, not as real data points that could suppress a signal.

**Why:** this is not invented — it is a direct implementation of the **Sensiplan
(symptothermal method)** "3-over-6" rule, including its own two standard exceptions for a slightly
low third value and one transient dip.

- ✅ **The rule is validated:** see "Clinical framework to build on: Sensiplan" in `MENSTRUAL_SCIENCE_REFERENCES.md`
  (re-checked 2026-12-22); [Sensiplan official FAQ](https://www.sensiplan.de/en/faqs).
- **Fixed 2026-12-22: the dip exception (`rule:'transientDrop'`) follows the published rule, on web, Android and
  iOS.** Only the 2nd or 3rd high reading may dip, and the 4th must itself be ≥0.2 °C above the coverline. Before, any
  of readings 2–4 could dip and the +0.2 °C could come from any of them, so `36.4, 36.6, 36.4, 36.2` and
  `36.4, 36.2, 36.6, 36.4` over a 36.3 line both confirmed. The slow-rise exception is unchanged. Past cycles are
  recalculated, so a few old confirmations disappear. Measurements: the constants provenance record (§AI).

**Known limitation, also literature-backed:** BBT is a real but imperfect signal.

- ⚠️ ~20% of truly ovulatory cycles show **no detectable BBT shift** (false negative). True
  anovulatory cycles run ~10% in the general population, but higher (up to ~37% in one older-age
  single-sample cohort) and ~2.6–5% per-cycle in prospective multi-cycle cohorts. Oral BBT
  shift-detection sensitivity against an LH reference is only ~0.23 (i.e. most genuinely ovulatory
  cycles produce no confirmable oral-BBT shift at all), and the negative predictive value of "no
  shift detected" is only ~11% — so the app is correct to never treat "no shift" as "no ovulation."
  [Fertility & Sterility](https://www.fertstert.org/article/S0015-0282(16)42257-0/pdf); [Frontiers 2025](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1732233/full); [Zhu et al. 2021, JMIR](https://pubmed.ncbi.nlm.nih.gov/); [Henry 2024/Najmabadi 2020 anovulation rates, cited in the luteal-phase section below].
- **Correction after re-checking the code:** `detectThermalShift` itself does not gate on a
  percentage of cycle span — its actual density gate is an **absolute minimum of 6 clean readings**
  (`reads.length<6 → return null`), full stop, with no coverage-percentage threshold at all. The
  0.6/0.8×span coverage floor only exists in a *separate*, narrower check —
  `ovulationPatternNote`'s `goodAdherence` gate (`bbtDays >= 0.8×postMenstrualSpan`), which decides
  whether a *completed cycle* counts toward the "possible anovulatory pattern" note, not whether
  shift-detection itself runs. The code's own comment records that this specific gate was
  deliberately **raised from 0.6 to 0.8**, explicitly to align with a 2025 study's ~80% "usable"
  coverage floor. ⚠️ The 0.8 value is now literature-matched for that one narrow use; the 6-reading
  floor for `detectThermalShift` proper is ✅ **cited-by-construction, not hand-tuned** (corrected
  2026-07-24): the Sensiplan/symptothermal coverline is *defined* as the maximum of the 6 baseline
  readings before the rise (Barrett & Marshall 1969; McCarthy & Rockette 1983; Sensiplan), so with
  fewer than 6 clean readings the coverline — and therefore the whole 3-over-6 rule — is literally
  undefined. The floor isn't a tunable density threshold; it's the minimum the implemented rule
  structurally requires. This was a documentation error (flagged ❌ hand-tuned in an earlier pass),
  not an engine one.
- **2026-09-29:** the two exceptions now require the full 6-reading baseline; a 3–5-reading baseline
  may confirm only through the standard rule. Before, a thin baseline plus exception 1 confirmed a
  flat monophasic cycle on cycle day 4.
  [Frontiers 2025](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1732233/full); [Barrett & Marshall 1969 / Sensiplan 3-over-6 rule — see §1 citations above].

---

## 2. Luteal-phase length: `personalLuteal`, `lutealSD`, the `[9,17]` clamp, `POP_LUTEAL_DEFAULT`

**What it does:** once a thermal shift is confirmed, the engine measures the gap from
`firstHigh` (Sensiplan's "1.hM" — the first elevated reading, not the later confirmation day) to
the next period start, across this user's own cycles. The median of those observed gaps becomes
`personalLuteal`, clamped to `[9, 17]` days. Until any confirmed-shift observation exists, the
engine falls back to a population default (`POP_LUTEAL_DEFAULT` = 12, i.e. `Math.round(11.8)`).
`lutealSD` estimates *this user's own* luteal-phase variability (shrinking toward a
literature-cited population SD prior when few samples exist) and is used to widen prediction
buffers.

**Why 11.8 days, not the older "14 days" figure:** this is the single most-researched constant in
the codebase (see `MENSTRUAL_SCIENCE_REFERENCES.md`, "Luteal phase length variability," 2026-07-22
addendum). The key insight: **the anchor point matters as much as the number.** LH/OPK-anchored
cohorts count from the day of ovulation itself and report a mean of ~14 days (Crawford 2017,
1,635 cycles/284 women). But Dashtaan measures `firstHigh → next period`, and BBT confirmation
under the 3-over-6 rule lands ~1–3 days *after* true ovulation (a slow BBT rise can begin 2–3 days
pre-ovulation, but the sharp confirmatory shift is post-ovulatory). So the textbook 14-day figure
is anchored ~2–3 days earlier than what this app actually measures — using it as a population
reference for THIS app's own measurement convention is a category error. The
Sensiplan/BBT-anchored population reference (Mitake et al. 2023, >80,000 women, mean 11.8 days) is
anchor-matched to what the engine computes and is the correct population default.

- ✅ **Validated (the ~11.8-day default, and the reasoning for why it's the right anchor vs. 14).**
  [Mitake et al. 2023, Reproductive Medicine and Biology — PMC10182386]; [Crawford et al. 2017, Fertility and Sterility — PMID 28065408].

**What's genuinely well-supported but only partially acted on:**

- ✅ A per-user luteal-phase estimate (rather than a flat population literal) is directly supported:
  a 2024 prospective study (53 women, ~694 cycles, all pre-screened as normal) found *median
  within-woman* luteal-phase variability of 3.0 days and explicitly showed the luteal phase is
  **not** fixed at 13–14 days even in healthy women — this validates `lutealSD`'s whole premise.
  [PMC11532606](https://pmc.ncbi.nlm.nih.gov/articles/PMC11532606/); [Human Reproduction, same study](https://academic.oup.com/humrep/article/39/11/2565/7775370).
- ⚠️ The classic **"<10 days = short luteal phase"** clinical threshold (Quantitative Basal
  Temperature literature; also cited by ASRM's 2021 Committee Opinion on luteal phase deficiency)
  is real and could be a useful sanity floor, but ASRM's own opinion notes LPD is **not proven** to
  independently cause infertility/pregnancy loss, and no LPD test is proven reliable — so this
  threshold is directionally supported, not a hard diagnostic line. [PubMed 6743610](https://pubmed.ncbi.nlm.nih.gov/6743610/?dopt=Abstract); ASRM Committee Opinion, Fertility and Sterility 2021;115(6):1416–23; [Duane et al. 2022, PMC9733331](https://www.ncbi.nlm.nih.gov/pmc/) (isolated short luteal phase not associated with miscarriage, adjusted IRR 1.01).
- ✅ **The `[9,17]` clamp bounds split is now implemented (2026-07-23).** A dedicated 2026-07-22
  literature review argued the clamp was likely chosen against the wrong (14-day) reference point in
  the first place, and flagged that the *lower* bound deserves more scrutiny: genuine ovulatory
  luteal phases as short as 3 days occur (Henry 2024 range: 3.0–16.0 days), and given the app's own
  ~1–3 day measurement bias, a measured value of exactly 9 could correspond to a true luteal phase
  of ~10–12 — i.e. values just above the floor may already be silently pulled up from genuinely
  shorter (but real) measurements. **The recommendation on record was implemented exactly as
  written:** `personalLuteal` keeps `[9,17]` for *prediction* (guards `nextStart`/`floorE`/
  `tightEarliest` against absurd values from a mis-detected shift), while a new `classificationLuteal()`
  helper produces a separately-clamped `[6,17]` value for *classification/insight* uses (the
  luteal-anchored bleed-classifier anchor and the displayed `avgLuteal` stat), so a genuinely-short
  measured value isn't force-clamped up to 9 before it's ever shown. **Caveat found while
  implementing, not addressed by the split itself:** the 6-floor is mathematically unreachable in
  practice — `lutealObsFrom` only ever admits raw observations in `[7,20]` before they reach
  `median()`/shrinkage, and shrinkage toward `POP_LUTEAL_DEFAULT=12` can only pull an estimate up,
  never below the raw median (which is itself `>=7`). So `classificationLuteal`'s real output range
  is `~[7,17]`; the genuinely new information the split exposes is the 7–8 day zone, not values down
  to 6. A `possible-short-luteal-pattern` `ovulationPatternNote` signal was added alongside the
  split and was itself first gated on `avgLuteal<=6` for the same (mistaken) reason — caught and
  corrected to `avgLuteal<=8` same-day, before shipping. Test-covered by `analyze.test.js` V38/V39.
  True sub-7-day luteal measurements are invisible to `lutealObsFrom`'s own collection filter and to
  both sides of the clamp split — **and the fix for that is NOT to widen the filter.** ✅ **Addressed
  2026-07-24 via a separate counter, not estimator-widening.** The competitive comparison of the
  no-BBT/short-luteal tier (Proov/Inito/Mira detect short luteal phases with PdG/progesterone, never
  with temperature length — precisely because BBT can't resolve it) makes clear the `[7,20]` floor is
  the *correct* posture for a BBT-only engine, not a bug: at oral-BBT sensitivity ~0.23 a measured
  4–6 day high-phase is far more likely a mis-detected shift than a real 4–6 day luteal phase, so
  widening the floor would make *noise* visible in the app's highest-liability feature, not short
  luteal phases. The fix instead keeps the filter and adds a *separate, non-estimator* signal:
  confirmed-shift, well-covered (≥80% adherence) cycles whose `firstHigh→menses` interval is `<7`
  increment a `shortHigh` counter that never touches `median()`/shrinkage, and `≥3` of them (same
  3-of-4 conservatism as the anovulatory gate) fires a new `ovulationPatternNote`,
  `'possible-very-short-highphase'`, whose copy points to a mid-luteal progesterone blood test.
  Clinical signal reachable, estimator uncontaminated. Test-covered by `analyze.test.js` V42; UI copy
  (`tabs/Insights.jsx`, `components.jsx` `buildDoctorQuestions`) NOT YET clinician/native-speaker-
  reviewed. **What remains genuinely open:** whether a raw/unshrunk personal mean should be trusted
  past ~6 confirmed cycles (unrelated to the sub-7 question, still unimplemented).
- ✅ **Implemented 2026-07-22 (alongside the anchor fix).** The engine no longer
  reclassifies with a raw personal value as soon as `lutealObs.length` is nonzero. `engine.js` now
  gates on `MIN_LUTEAL_OBS_FOR_PERSONALIZATION=3` — below that, `shrunkPersonalLuteal()` returns
  `POP_LUTEAL_DEFAULT` untouched. Once the gate clears, the personal median is shrunk toward
  `POP_LUTEAL_DEFAULT` by weight `n/(n+k)`, but with `k≈1.15` (derived from the two cited SDs'
  variance ratio, `(3.0/2.8)²`), not the `k≈4` this doc originally proposed from a first-pass
  reading of the research report. The correction came from review pushback on the first estimate. `personalLutealRaw` (the unshrunk,
  unclamped median) is now also exposed as a separate output field for future analysis of the
  `[9,17]` bounds — not consumed by any prediction/classification math itself. **The `[9,17]`
  clamp-bounds split directly above is now also implemented (2026-07-23) — see that entry for the
  full writeup.** Whether a raw/unshrunk mean should be trusted past ~6 confirmed cycles remains
  open and unimplemented.
- `lutealSD`'s prior values (1.6–2.4 days depending on cycle length) are sourced from Lenton
  (n=327, SD 1.41) and an npj Digital Medicine 612k-cycle cohort (SD ~2.4, larger for long cycles)
  — ✅ the *shape* (population prior, shrunk toward per-user observations) is standard
  empirical-Bayes practice and the cited SDs are real, but the specific breakpoints (`≤24` /
  `≥35` days) that select which prior to use are ❌ hand-tuned.

---

## 3. `bleedEpisodes` — is this bleeding a period or spotting? (multi-signal classifier)

**What it does:** every bleeding run is classified automatically — never by asking the user to
judge — into one of: `spotting-only`, `manual` (explicit `notPeriod` override), `luteal-anchored`
(light-only run landing near `firstHigh + personalLuteal`, i.e. expected next menses),
`ovulation-anchored` (light-only run near this cycle's confirmed ovulation date),
`fertile-signal` (light-only run coinciding with peak/eggwhite mucus or an LH surge ±1 day, when
no shift-anchored verdict is available), `personal-baseline` / `personal-baseline-coldstart`
(shorter than this user's own historical period length, or a `len<=1` floor before any history
exists), or `flow` (real, unambiguous period). See the bleed-classifier redesign spec for the full
before/after rationale.

**Why not a flat "days since last period" rule (the old design):**

- ✅ **FIGO System 1** (the actual gynecological standard, 2018 revision) defines normal bleeding
  duration as ≤8 days with no lower limit (corrected 2026-12-22; this said 2–7) and normal cycle
  frequency as 24–38 days. A flat "≤2 days = spotting" rule has no FIGO support — it would
  misclassify real short periods (common in teens, on hormonal contraception, some PCOS presentations). This is why the
  classifier uses proximity/anchoring signals instead of a duration cutoff.
  [FIGO Systems 1&2 — PMC10952771](https://pmc.ncbi.nlm.nih.gov/articles/PMC10952771/); [Wiley/IJGO](https://obgyn.onlinelibrary.wiley.com/doi/10.1002/ijgo.12666); [StatPearls — Abnormal Uterine Bleeding](https://www.ncbi.nlm.nih.gov/books/NBK532913/).
- ✅ **Ovulation/mid-cycle spotting** is benign, documented in ~8% of cycles, occurring
  ~12–14 days *before the next period* (i.e. mid-cycle in a standard 28-day cycle) — a
  "gap<N days from last period start" rule structurally cannot catch this, since it isn't near the
  *last* period at all. This directly justifies the `ovulation-anchored` classification path
  (anchored to *this cycle's* confirmed ovulation, not a flat gap). Verified in testing: the old
  engine misclassified a single light day at cycle-day 14 as a new period.
  [Cleveland Clinic](https://health.clevelandclinic.org/spotting-during-ovulation); [Helloclue](https://helloclue.com/articles/cycle-a-z/ovulation-bleeding-what-it-is-how-to-know-if-youre-experiencing-it).
- ⚠️ **PCOS/anovulatory breakthrough bleeding** does not reliably fit a duration cutoff either —
  documented patterns are *either* light/intermittent spotting at unpredictable intervals *or*
  prolonged irregular flow lasting many days, so a genuinely light PCOS breakthrough episode can
  run 3–4+ days. This is evidence *against* any duration-only heuristic, but the classifier doesn't
  have a dedicated PCOS-breakthrough path — it relies on the personal-baseline and anchoring
  signals to indirectly avoid the failure mode. Not a direct 1:1 validation of a specific rule, but
  supports the overall "don't use duration alone" design choice.
  [Medscape — Abnormal (Dysfunctional) Uterine Bleeding](https://emedicine.medscape.com/article/257007-overview); [Hickey et al., Women's Health](https://journals.sagepub.com/doi/10.2217/WHE.09.20).
- ✅ **Sensiplan's own rule** for distinguishing real menstruation from other bleeding is that true
  menstruation is expected ~12–16 days after a confirmed thermal shift, anchored to *this user's*
  confirmed ovulation rather than a flat calendar gap — this is the direct clinical precedent for
  the `luteal-anchored` classification path's whole design.
  [Sensiplan FAQ](https://www.sensiplan.de/en/faqs).
- ⚠️ The `±3d` tolerance around expected-menses date (tightened from `±4d` on 2026-07-29), and the
  `±2d` ovulation-proximity tolerance, are hand-tuned — no single source pins either exact number —
  but `mensesTol` now has two independent, converging lines of support rather than none. They sit
  in a *defensible* neighborhood — the luteal-phase within-woman variability research above (median
  3.0 days) suggests a window tighter than ~3 days would false-flag normal variation — and no
  literature pins these exact numbers as *bleed-classifier tolerances* specifically.

  **Swept 2026-07-26 via `param-sweep.cjs` oracle cohorts.** Note: classification knobs
  self-cancel in the standard prediction-accuracy objective — when a wide tolerance creates a
  false period start, that start enters the engine's own ground truth AND is predicted correctly by
  the same patched engine, so the error cancels exactly. The sweep therefore uses a separate
  *oracle* scoring path: an external ground truth (which runs are known-spotting by construction)
  checked against `bleedEpisodes[].classification` after `analyze()`. See the "false-flat trap §3"
  note in `scripts/param-sweep.cjs`'s header.

  *mensesTol (±3d, was ±4d):* Prediction curve flat — self-cancellation confirmed. Oracle boundary
  at value 3→4: tolerances ≤3 give 100% classification accuracy on the synthetic spot-near-menses
  cohort; tolerances ≥4 (the old default) give 50%. The 50%, not 0%, at values ≥4 is a two-pass
  artefact: the false period created by the wide tolerance causes pass-2 personalLuteal shrinkage
  (raw luteal obs ≈ 8 days → shrunk to 9, vs POP_LUTEAL_DEFAULT 12), which shifts expectedMenses ~3
  days earlier and moves the spot back outside the tolerance for approximately half the synthetic
  cycles. **2026-07-26 verdict was: the old ±4d sat exactly at the oracle-measured
  misclassification boundary; ±3d would avoid it on the synthetic cohort — tightening was flagged
  as a product decision, not an engineering one.**

  **2026-07-29: tightened to ±3d,** on clinical grounds rather than
  waiting on a real-backup inspection: (1) premenstrual spotting is clinically distinct from true
  cycle day 1 and a classifier that folds the two together corrupts the cycle-day-1 anchor the rest
  of the app depends on; (2) the physiological ceiling for the relevant lag is ~3 days on
  independent grounds — Sensiplan's own 3-over-6 rule requires three consecutive elevated readings
  to CONFIRM a thermal shift, so by construction the confirmed-shift anchor this tolerance is built
  from already trails true ovulation/progesterone rise by up to 3 days. Neither of these is a direct
  citation for "3 days, exactly, as a bleed-classifier tolerance" — the ❌ designation for
  hand-tuned-not-literature-pinned stays accurate in that narrow sense — but both point the same
  direction as the independently-measured oracle boundary, which is why this is now scored ⚠️
  (reasoned adoption) rather than left ❌ (arbitrary) or promoted to ✅ (would overclaim a direct
  citation that doesn't exist). See `engine.js`'s `nearExpectedMenses` comment for the full
  reasoning kept next to the code, and the engine scorecard's bleed-classification row for the
  decision record.

  **CORRECTION, same day.** The 2026-07-29 change and this doc's own first pass at recording it
  originally cited a third reason: "excessively prolonged premenstrual spotting is the ASRM's
  recognized signal for luteal phase deficiency (LPD)." Checked against the actual source (ASRM
  Practice Committee, "Diagnosis and treatment of luteal phase deficiency: a committee opinion,"
  *Fertil Steril* 2021) and it doesn't hold up as support for this specific number: ASRM defines LPD
  by a WHOLE luteal-phase length of ≤10 days (ovulation/thermal-shift to menses), not by a count of
  premenstrual spotting days — and, more importantly, the committee opinion explicitly states there
  is no reproducible diagnostic standard for LPD and that current evidence does **not** support it
  as an independently significant clinical entity outside a known pathology. It is not a citation
  for a spotting-duration tolerance at all. Removed from the reasoning above rather than left to
  quietly mislead a future reader. (ASRM's
  ≤10-day figure IS relevant elsewhere: `classificationLuteal`'s ≤8-day floor / the
  `possible-short-luteal-pattern` note below is a genuinely different, still-open question about
  whether that threshold should move toward 10 — flagged, not acted on, this pass.)

  **2026-07-29, same day: premenstrual-precursor look-ahead added.** A separate, deeper problem
  surfaced during the correction above: even at ±3d, a light run landing near `expectedMenses` was
  *always* accepted as the period start on timing alone, with no check on whether it was actually a
  brief precursor to a heavier, continuous flow arriving a day or two later — the classic pattern of
  real premenstrual spotting. Two sources informed the fix: Heitmann et al. 2014 (*Am J Obstet
  Gynecol*; "Premenstrual spotting of ≥2 days is strongly associated with histologically confirmed
  endometriosis in women with infertility" — 89% of women with ≥2 days of premenstrual spotting in
  their infertility cohort had confirmed endometriosis), which establishes premenstrual spotting as
  a real, sometimes clinically significant pattern in its own right, not classifier noise to smooth
  away; and general FAM/consumer-health literature (lower-authority sources, triangulated rather than
  singly relied on) placing typical premenstrual spotting onset anywhere from 1 to 7 days before true
  flow, with no hard clinical ceiling the way "day 1 vs. mid-cycle" is more crisply defined elsewhere
  in this file. `classifyRuns` now defers: a light run near `expectedMenses` becomes `spotting`
  (reason `premenstrual-precursor`) if the very next logged run has real flow and starts within
  `PRECURSOR_LOOKAHEAD` (=3, same value as `mensesTol` for the same Sensiplan-lag reasoning, but kept
  as a separate constant — see engine.js's comment for why) days; otherwise the original
  `luteal-anchored` behavior is unchanged. Swept 2026-07-29 (`param-sweep.cjs`'s `precursorLookahead`
  knob, oracle-scored via the new `bleedPrecursor` cohort): boundary at value 1→2, exactly the same
  shape as `mensesTol`'s own boundary. ❌ (hand-tuned, not literature-pinned as an exact day-count —
  Heitmann and the FAM literature support the *existence* and *rough scale* of the pattern, not the
  number 3 specifically). Known, stated trade-off: this can also fire for a genuinely single period
  split across two logged runs by a missed logging day, shifting the recognized start date a few
  days later — judged acceptable against the more severe failure mode it replaces (a fabricated
  second period corrupting `personalLuteal`/interval statistics). Full reasoning: `engine.js`'s
  `PRECURSOR_LOOKAHEAD` comment; test coverage: `analyze.test.js` V46 (fires) / V47 (regression,
  doesn't fire when nothing real-flow follows).

  *ovulTol (±2d):* Prediction curve flat — same self-cancellation. Oracle boundary at value 1→2:
  ovulTol=1 gives 0% accuracy (all near-ovulation spotting runs misclassified as period);
  ovulTol≥2 gives 50% (same pass-2 partial-self-correction pattern as above). **Verdict: the
  current ±2d is above the minimum needed and is confirmed safe. Reducing to ±1d would lose
  ovulation-anchored spotting detection entirely.** No change needed — the 2026-07-29 change
  was specifically about the menses-side tolerance (premenstrual spotting vs. true onset), not this
  one, and the sweep already confirmed ±2d has margin.

  Both tolerances stay without a direct literature pin for the exact number. Sweep provides
  empirical boundary characterisation; `mensesTol` additionally now has a documented clinical
  rationale for landing on 3 specifically (see above).
- ❌ Fertility-signal corroboration (peak mucus / LH surge ±1 day) is methodologically sound
  (mucus texture and LH are exactly what fertility-awareness methods like Billings/Creighton/
  Sensiplan treat as primary fertility signals — texture over color, matching what Dashtaan already
  tracks via `MUCUS_TYPES`), but the specific "±1 day" tolerance window is a hand-tuned choice, not
  a cited clinical figure.
- ❌ **Personal-baseline classification** (comparing a run's length to this user's own historical
  median) has no direct clinical citation — it's a general statistical design choice (use the
  individual as their own reference rather than a population constant), consistent with, but not
  itself validated by, the industry-benchmarking precedent below (Natural Cycles, Clue).

### No-real-flow reason refinement (fixed 2026-08-17)

**The bug.** `classifyRuns` short-circuited every run made entirely of `spotting`-tier days to
reason `'spotting-only'` before any of the anchoring logic above could run. Two consequences, both
silent:

- `'ovulation-anchored'` was **unreachable for exactly the runs most likely to be ovulation
  spotting** — light, 1–2 days, mid-cycle. A user logging «لکه‌بینی» at cycle day 14 with a confirmed
  thermal shift sitting in her own BBT data still got the uninformative flat label.
- `spottingPatternNote`'s Heitmann-2014 detection counts episodes with
  reason `'premenstrual-precursor'`, so **a user who logs spotting-tier (not light-tier) for the two
  days before her period — the most on-the-nose case of the pattern that note exists to find — was
  invisible to it.**

**The fix.** The no-real-flow branch now runs the same anchoring and resolves to
`'ovulation-anchored'`, `'fertile-signal'` or `'premenstrual-precursor'` where the evidence
supports it, falling back to `'spotting-only'` otherwise. ✅ **The classification is unchanged in
every case** — these runs were spotting before and are spotting after; only the *reason* becomes
informative, and `'luteal-anchored'` is deliberately unreachable here because it is a *period*
verdict and a run with no real flow day must never be promoted (pinned by `analyze.test.js` V146).
The anchoring math was extracted to a shared `anchorFor` helper in the same pass so the two branches
cannot drift apart. Reason-refinement vectors: V142–V147.

**Why it mattered beyond tidiness:** this was the blocking dependency for fixing
`buildDoctorQuestions`' Priority 5, which had been dead code. With every pure-spotting run collapsed
into one bucket, "unexplained spotting" could not distinguish benign day-14 ovulation spotting from
erratic intermenstrual bleeding — measured, not assumed, before the fix was attempted. See §3b.

### 3b. Priority 5 — "unexplained" now means something (fixed 2026-08-17)

`buildDoctorQuestions`' Priority 5 asks about intermenstrual bleeding the classifier could not
attribute. It had never fired for any user: its exclusion set enumerated all eight reasons
`classifyRuns` can assign to a spotting episode, so its filter was always empty.

- ✅ **The clinical question is legitimate** — intermenstrual bleeding is a named FIGO AUB symptom,
  and nothing else in the app surfaces it (Priority 7 covers only the premenstrual pattern).
- ✅ **Coverage gate (≥1 confirmed thermal shift).** "Unexplained" is only meaningful when the
  classifier had a real chance to explain the episode. A user logging no BBT, no mucus and no LH
  gives the engine no ovulation evidence, so her ordinary mid-cycle spotting stays `'spotting-only'`
  because nothing was measured, not because anything is unusual — firing there would report the
  app's own blind spot back to her as a clinical finding. Same honest-silence posture as
  `ovulationPatternNote`'s coverage gates. ⚠️ **Documented under-capture:** a no-BBT user with
  genuinely erratic intermenstrual bleeding gets nothing. Accepted as a trade, because the measured
  alternative was a false alarm for the majority of users.
- ✅ **Suppressions (hormonal contraception, `developmentallyNormal`)** — the same two populations
  `spottingPatternNote`/`ovulationPatternNote` already suppress, for the same reason: breakthrough
  bleeding on a hormonal method and anovulatory spotting post-menarche are mechanistically
  explained, so flagging them misleads.
- ⚠️ **`personal-baseline`/`-coldstart` stay excluded** even though they attribute only duration
  ("shorter than her own period"), not a cause. A deliberate blast-radius choice, not a principled
  one; revisit with evidence rather than for symmetry.

Vectors: `test/doctor-questions-imb.test.js` P5-1 through P5-8, including the paired benign/notable
fixtures (same bleeding volume, different meaning) that the pre-fix version could not tell apart.

**2026-09-29 — contiguous premenstrual spotting.** A run that opens with ≥2 spotting-tier days and
goes on to real flow is split before classification (Pass 3), so the spotting becomes
'premenstrual-precursor' and cycle day 1 is the first day of real flow. Before, the precursor path
only saw spotting separated from the period by a gap day, so the most natural way to log the
Heitmann pattern hid it and lengthened the period. Vectors V243/V244.

---

## 4. Bleeding/discharge **color** — deliberately NOT tracked as a classifier input

**Decision:** color (of blood or discharge) was evaluated as a candidate new field and rejected in
favor of reusing mucus *texture* + LH, both already collected.

- ✅ **Why colour was rejected for blood:** bright red vs. brown/black blood is a real signal
  (fresh/fast vs. older/slow-moving, most common at period start/tail and during spotting) but is
  largely a *proxy* for what intensity + duration + cycle-timing already capture once those are
  used properly — so it has low marginal value as a new required field.
  [Helloclue — period blood color](https://helloclue.com/articles/cycle-a-z/period-blood-color-brown-black-dark-does-it-matter); [Medical News Today](https://www.medicalnewstoday.com/articles/324848).
- ✅ **Why texture beats color for mucus:** fertility-awareness methods (Billings, Creighton,
  Sensiplan) treat mucus *texture* (dry/sticky/creamy/egg-white) as the primary fertility signal;
  color is explicitly secondary and varies more between individuals. Discharge color's real
  clinical use is flagging infection (yellow/green/gray) — a different feature with a different
  purpose than cycle prediction, not a cycle-timing signal.
  [Cleveland Clinic — Cervical Mucus](https://my.clevelandclinic.org/health/body/21957-cervical-mucus).

---

## 5. Period "intensity" (`شدت قاعدگی`) — mean of logged flow tiers, never the max day

**What it does:** the Insights chip that reports overall period heaviness averages (rounds) the
flow tier logged on each day of the period, rather than taking the single heaviest day.

**Why:** this is directly, specifically validated —

- ✅ Clinically, menstrual heaviness is a **whole-period property, not a single-day property**.
  FIGO 2018 judges volume by her own description, not a mL range (corrected 2026-12-22); measured
  loss, where used, is a *total summed* across the period. The validated
  self-report instrument for menstrual blood loss, the **Pictorial Blood Loss Assessment Chart
  (PBAC)**, scores every product on every day and *adds them up* (a period total ≥100 ≈ >80mL /
  heavy menstrual bleeding) — no clinical method characterizes a period by its worst single day.
- ✅ Flow also naturally peaks in the first ~3 days then tapers (Dasharathy et al. 2012), so a
  period that's heavy on day 1–2 and light after is the *normal shape* of a period — taking the max
  would inflate a normal early-peak period into "severe."
  [FIGO Systems 1&2 — PMC10952771](https://pmc.ncbi.nlm.nih.gov/articles/PMC10952771/); [Dasharathy et al. 2012 — Am J Epidemiol](https://pubmed.ncbi.nlm.nih.gov/22791739/); PBAC validation set (PubMed PMIDs 10740326, 32041594, 30134884).

Note: averaging ordinal flow tiers (light/medium/heavy → numeric, mean, round) is a **display
heuristic**, not a claimed mL volume — no threshold is invented here, only a sensible way to
summarize already-collected ordinal data. ✅ appropriately scoped.

---

## 6. Irregularity detection — `isHighlyIrregular`, `cycleStage`, variability range (was `std>7`)

**What it does:** flags a cycle history as "highly irregular" if the observed cycle length falls
outside a clinical band, OR the standard deviation of recent cycle lengths exceeds 7 days. Before
enough real interval history accumulates (`<3` logged intervals), a user's own onboarding
self-report (`cycleStage: 'irregular'`) can *nudge* this flag as a decaying cold-start prior — once
real data exists, the self-report's influence silently stops (a user is never permanently stuck
reflecting a day-one onboarding answer).

**Range band fixed 2026-07-23** (was `[21,45]` unconditionally for every user — see the ❌ item
below, now resolved): the band is now age/history-aware, `[24,38]` (FIGO adult) by default,
`[21,45]` (ACOG/AAP adolescent) only when `developmentallyNormal` (`cycleStage==='new'`).

**Why the self-decaying-prior design, not a permanent label:**

- ✅ This is a deliberate, cited design choice modeled on how the two most publicly documented
  competing apps behave: **Natural Cycles** (FDA-cleared) uses an individualized per-user algorithm
  that takes ~3 cycles to "learn" a user and keeps adapting — genuinely irregular users get more
  low-confidence ("red") days rather than a falsely tight prediction. **Clue** predicts from a
  rolling window (last 12 cycles, heavier weight on the last 6 — the same shape as Dashtaan's
  existing exponential recency weighting) and offers a manual "exclude this cycle" override and an
  explicit "turn off predictions" mode for cycles too irregular to predict honestly.
  [Natural Cycles vs. calendar-based methods](https://www.naturalcycles.com/research-library/how-does-natural-cycles-compare-to-calendar-based-methods); [How long for Natural Cycles to learn a cycle](https://help.naturalcycles.com/hc/en-us/articles/360003313193); [How Clue calculates predictions](https://support.helloclue.com/hc/en-us/articles/214434406); [Clue: turning off predictions for irregular cycles](https://helloclue.com/articles/about-clue/new-in-clue-turning-off-predictions-for-irregular-cycles).
  Note: neither company publishes source code — this is from public help docs/research pages, not
  code inspection, so it's evidence the *design pattern* is industry-standard, not that Dashtaan's
  exact numbers match theirs.
- ✅ The underlying statistical problem (a model shouldn't stay anchored to a stale label once the
  real pattern changes) is a recognized statistics problem — **concept drift / change-point
  detection**. A directly relevant academic paper models exactly this in real menstrual-cycle data
  around menopause (cycles measurably change, modeled as a formal change point rather than a fixed
  lifetime label) — the same shape of problem as "onboarding said regular, reality became
  irregular." Dashtaan's exponential recency weighting is a lightweight, already-implemented
  approximation of the same idea (old data naturally fades without new infrastructure), not the
  full rigorous CUSUM/change-point machinery.
  [Modeling Menstrual Cycle Length Near Menopause via Hierarchical Change Point Models — PMC3979630](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979630/).
  A 2025 Bayesian hierarchical model (SkipTrack) is noted as the academic state of the art for this
  class of problem, but is **explicitly not recommended for Dashtaan** — its statistical power comes
  from pooling priors across a large user cohort, which is architecturally impossible for an
  on-device, no-accounts, no-network app by design. [SkipTrack — arXiv](https://arxiv.org/abs/2508.05845).
- ✅ **Range bounds fixed 2026-07-23 — no longer hand-tuned, now clinically-cited.** This was the
  real, documented gap this section originally flagged: the engine unconditionally used `[21,45]`
  (ACOG/AAP's *adolescent* normal-variation band) for every user, adult or not — that band is wider
  than the actual adult clinical band (FIGO 24–38), so it silently under-flagged adults with a real,
  sustained out-of-normal cycle length (e.g. a steady 40-day cycle — outside FIGO's adult 24–38,
  but inside the old unconditional [21,45]). It also directly contradicted a SEPARATE, independent
  `isHighlyIrregular` recomputation already living in `generateYearMedicalBrief`
  (`components.jsx`), which had already (and only there) used the correct FIGO 24–38 band for its
  own per-year doctor-questions output — so the whole-history visit brief and the per-year visit
  brief could disagree about whether identical cycle data was "irregular." Fix: `engine.js` now
  uses FIGO's adult band `[24,38]` by default, ACOG/AAP's wider `[21,45]` only when
  `developmentallyNormal` (`cycleStage==='new'`, i.e. periods started within the clinically-normal
  post-menarche variability window — see §10's `IRREGULAR_CYCLE_GUIDE` entry, which cited this same
  distinction correctly the whole time; the engine's flag just didn't use it). This is also now the
  same band `generateYearMedicalBrief` uses, with the same adolescent exception added there too —
  the two visit-brief paths agree on identical data for the first time.

  **The second, independent variability trigger was `regularityStd>7` — ✅ also fixed 2026-07-24,
  same "wrong statistic" shape as the band fix.** It measured cycle-to-cycle *variability* (a
  genuinely different axis from cycle-length *normality*), but did so with the **standard deviation**,
  which is neither how the clinical literature defines regularity nor a well-calibrated threshold: FIGO
  2018 (Munro et al., IJGO 10.1002/ijgo.12666 — the *same* paper the band uses) defines regularity by
  the **range** (longest minus shortest cycle) over ~12 months, normal being ≤7 days (ages 26–41) and
  ≤9 days (18–25, 42–45). An SD of 7 implies a longest-to-shortest range well over 20 days, so `std>7`
  was *far* too permissive — under-flagging genuinely irregular adults exactly the way the old
  unconditional `[21,45]` band did. Now: `isHighlyIrregular` uses `range(filtered last-12) > (7 adult
  / 9 developmentallyNormal)`. **Two honesty caveats.** (1) This is **FIGO-inspired, not FIGO-
  conformant**: FIGO's literal definition is the RAW shortest-to-longest spread over 12 months. The
  `range`-not-`SD` correction and the 7/9 thresholds are FIGO; computing over the IQR-**filtered**
  intervals is a deliberate deviation, trading literal fidelity for concept-drift robustness so a
  single anomalous cycle doesn't permanently flag an otherwise-tight user (test V19 preserved) while
  genuine spread still flags (test V43: an adult with range 8 / SD ≈ 3 — flagged now, *missed* by the
  old `std>7`). (2) The deviation is **not** just a small-sample expedient — empirically (checked
  2026-07-24) it persists at a full 12 intervals (one 40 among eleven 28s stays filtered out at n=12,
  and — ⚠️ CORRECTED 2026-09-04: was understated as "two" —
  up to *three* long cycles among ten 28s are dropped), so relative to FIGO-raw we under-flag
  whenever the long cycles are isolated outliers rather than a cluster; genuine drift (a 28→40 ramp)
  *is* caught. The unresolvable edge: at low n a real *leading-edge* change and a stale one-off look
  identical, so a true change is only flagged once enough new cycles accumulate to survive the filter
  as a cluster — accepted deliberately, revisit against a real-backup backtest. The **display** `regularity` string
  (`منظم`/`نسبتاً منظم`/`نامنظم`) still uses SD (`std≤2/≤4`) — that's fine, it's a smooth "how
  consistent on average" summary for a stat tile, and can legitimately disagree with the range-based
  clinical flag; see the comment at `regularity`'s definition in `engine.js`. FIGO threshold verified
  against the primary source before shipping. [Munro et al. 2018, IJGO](https://obgyn.onlinelibrary.wiley.com/doi/10.1002/ijgo.12666). **Not literature-validated by a prediction-accuracy sweep** — `param-sweep.cjs`'s
  existing objective (point-estimate error + window hit-rate) turned out to be structurally blind
  to this constant's real effects (confidence-score gating isn't scored at all; the
  window-narrowing it also gates only engages for a specific shape neither original cohort nor a
  naively-added one actually produced) — see `../AGENTS.md`'s Magic Numbers section for the full
  finding. The justification here is direct clinical citation, not an empirical minimum.

---

## 7. Confidence score, prediction window widening, and other hand-tuned "magic numbers"

Several of these constants have design *reasoning* — a stated internal logic for why the number is
shaped the way it is — but **nothing ties any of them to a specific external clinical source or
outcome dataset.** So the distinction this section
draws is: does the codebase have a stated *design rationale* (even if self-consistent and sensible)
versus a *cited external validation*. All of the following have, at most, the former:

- ❌ **Confidence score bands are internally reasoned, and now PARTLY externally validated
  (2026-08-03) — but the validation only reached one branch, and even there only partially.**
  Reading the actual `confidence` assignment in `analyze()`: contraception caps at 50 ("calendar-only
  fallback — no ovulation signal under hormonal contraception"); a **clear** confirmed thermal shift
  scores 92 (86 with fewer luteal samples), while a shift only confirmed via one of Sensiplan's two
  *exception* rules scores 74 — deliberately lower, because "a marginal shift resolved via a
  Sensiplan exception is not high-confidence"; a highly irregular user (or one currently overrunning
  her own historical max, `unusuallyLongCycle`, joined this branch 2026-08-03) caps at **50/40**
  (raised from 40/25 the same day) because "we genuinely cannot predict the follicular length"; and
  the no-shift calendar-only fallback scales 80/70/60/45 by how many recent cycles are logged
  (6+/4+/2+/fewer), with a further −10 penalty once cycle-length std exceeds 2 days (the old
  std>4/−20 tier was removed as dead code — proven mathematically unreachable, since staying out of
  the isHighlyIrregular branch requires FIGO's range≤7, which caps achievable std at 3.5). A
  pre-confirmation LH-tightened prediction is explicitly capped at 60, "deliberately below the 74–92
  reserved for an actual confirmed thermal shift." **What changed:** the real-data backtest's
  real-user backtest (n=230 real cycles across 3 users, after fixing a separate lead-mixing
  measurement bug in `backtest()` itself) showed the 40/25 floor realized 93–100% hit-rate — a severe
  underclaim — while the 80% ceiling was never overconfident (86–100% realized). The floor was
  raised in response, but deliberately not all the way to the measured rate: this remains the lowest
  confidence tier by construction (below every other bucket's 60% floor), and n=230 cycles still
  comes from only 3 users who survived long enough to have a backup, so closing the whole gap risks
  fitting survivors rather than the true population. This is now the one confidence branch with a
  real-data-informed number behind it; every other band (92/86/74/80/70/60/45/50-cap/60-cap) is
  still the engine author's own judgment call, uncalibrated against outcomes. See
  The real-data backtest's "Confidence constants revised" section and
  The engine scorecard's confidence-calibration row for the full record.
- ❌ **Bleed-classifier dominance threshold `1.3×`** and **`baseMean>0.12` "recurring" threshold**:
  read together, these implement a specific, sensible-sounding design — compare how often a symptom
  appears in a `[period_start−7, period_start+1]` premenstrual window versus a mid-cycle
  `[period_end+4, next_period_start−8]` baseline window, as *occurrence rates* (hits ÷ window
  length), and require ≥2 completed cycles to agree before labeling anything (a single coincidence
  gets no label — an explicit anti-overfitting guard). That structural design (rate-based, per-user,
  multi-cycle-gated) is methodologically reasonable and loosely mirrors DRSP's own "≥2 cycles"
  standard of evidence (see §9 below) — but the specific cutoffs (why 1.3× and not 1.2× or 1.5×; why
  0.12 and not 0.10 or 0.15) have no cited source and no recorded derivation.
- ❌ **Prediction ceiling `mean×1.15`** and **`lutealSD×1.5` buffer multiplier**: both are
  labeled in-code as approximations ("~1.5 SD of coverage for the floor") rather than derived
  figures — reasonable-sounding multipliers on top of already-estimated means/SDs, but themselves
  uncited. 🔴 **CORRECTED 2026-09-06: both are now a FALLBACK ONLY, not the live mechanism.**
  Split conformal prediction intervals (`conformalQuantile()`, `CONFORMAL_TARGET_COVERAGE=0.8`,
  `CONFORMAL_MIN_RESIDUALS=8` — engine.js ~248-265, wired at the same two call sites, ~1833/~1880)
  were implemented 2026-09-06 and take priority whenever a user has ≥8 of her own residual
  samples (past-interval error for the ceiling, past-luteal-error for the floor); below that they
  degrade byte-for-byte to the x1.15/lutealSD×1.5 formulas this bullet describes. This closes the
  "uncited multiplier" critique for users with enough history — the width becomes an empirical
  quantile of her own past errors rather than a picked-then-unvalidated number — but shipped with
  **no test coverage, no sweep entry, and no doc mention** until this same pass added
  `test/conformal-quantile.test.js` and two `param-sweep.cjs` knobs
  (`conformalTargetCoverage`/`conformalMinResiduals`). ⚠️ The sweep hit the documented false-flat
  trap: `backtest()` computes its own separate `evaluations`-array residuals and never calls
  `conformalQuantile()`/`lutealSD()`, so sweeping either constant shows a flat curve on every
  synthetic cohort — that is a gap in the harness, not evidence the constants don't matter. `CONFORMAL_TARGET_COVERAGE=0.8` remains a stated judgment call, not a
  literature-derived figure; `CONFORMAL_MIN_RESIDUALS=8` is the modernisation audit's own stated
  practical threshold ("below ~8 cycles ... fall back").
- ❌ **False-wave/LH-surge bookkeeping** — the **5-day dedup window** (grouping consecutive
  LH-positive days into one surge event) and the **7-day shift-confirmation window** are both
  explicitly labeled in the code's own comment as "a judgment call loosely grounded in LH surges
  resolving within ~24–48h — not a literature-pinned number" (i.e. the code itself admits the
  number is bigger than its own stated grounding would suggest, as a safety margin). The separate
  **3-day recency window** for whether a *recent* surge should tighten the prediction floor
  (`diff(lastSurgeDate,t)<=3`) has no comparable comment at all — just the choice itself.
- ⚠️ `detectThermalShift`'s absolute minimum-readings floor (6 clean readings — ✅ cited-by-
  construction, see §1: the coverline is *defined* as the max of 6, so the rule is undefined with
  fewer; NOT hand-tuned) versus the
  `ovulationPatternNote`'s "3-of-last-4 completed cycles" threshold, which **is** reasoned from a
  real cited number: under the ~20% BBT false-negative rate, a genuinely ovulatory user has only a
  ~2.7% chance of hitting 3-of-4 misses by chance (a legitimate probability calculation the code
  comment shows explicitly) — so this one specific threshold is a defensible derivation *from* a
  cited figure, even though the 0.8×span "good adherence" input it depends on (§1) is the only
  externally-sourced piece in the chain.
- ❌ Cold-start floor: `len<=1` for personal-baseline classification before any history exists —
  no stated rationale beyond the practical need for *some* floor before any data exists.

**Bottom line:** none of these is validated against real outcomes. Most of these
constants *do* have an internal, self-consistent design logic behind them (more data → higher
confidence; marginal signal → lower confidence; rate-based per-symptom comparison with an
anti-overfitting gate) — that logic is visible in the code's own comments, not something invented
for this document. But "the shape of the logic makes sense" and "this specific number is clinically
correct" are different claims, and nothing derives or defends
the *specific numeric values* from an external source. If you want these validated rather than just
internally reasoned, the only path is empirical backtesting against real (anonymized, opted-in)
outcome data — which this app's own no-accounts/no-network design makes structurally hard to
collect, a tension `MENSTRUAL_SCIENCE_REFERENCES.md` already flags for the SkipTrack comparison.

---

## 8. Window-inversion guard (2026-07-22 fix) — an engineering bug fix, not a clinical claim

**What it does:** in the "pending" (no confirmed shift yet) prediction branch, a safety clamp
("never predict earlier than today+2") could fire independently of, and after, the "latest
plausible date" bound was already computed — for a user with thin history and short logged
cycles, this could produce `predictionLatest < predictionEarliest` (the app claiming a window like
"not before day 19, not after day 17," which is nonsensical). Fixed with a single end-of-block
invariant, guarded by `analyze.test.js` V36 and a dedicated "thin history, short cycles" cohort in
the backtest script.

This is **pure software-engineering correctness**, not a clinical claim — flagged here only so it
isn't confused with the scientifically-sourced logic elsewhere in this document. No citation
applies; it's a logic bug, now fixed.

---

## 9. Symptom-pattern classifier (`symptomPatterns`) — DRSP-inspired, but not DRSP-validated

**What it does:** classifies a user's logged symptoms as "premenstrual" (clustering before
expected menses), "midcycle" (clustering about two weeks before the next real period; added
2026-11-23) or "recurring" (present across the cycle, not cycle-linked), using fixed windows
ported conceptually from premenstrual-syndrome research.

- ❌ **The "premenstrual" claim needs 2x (2026-11-23)**; 1.3x–2x is "not enough to tell yet", while
  "recurring" keeps the 1.3 boundary, so a weaker real pattern is never relabelled "not cycle-linked".
  Measured on synthetic users only.
- ❌ **"midcycle" (2026-11-23)** closes a wrong label rather than adding a clinical claim: a mid-cycle
  cluster used to score "recurring" and be called "not cycle-linked". The window is counted back from
  the next REAL bleed (luteal + 1, ±3 days), never from an estimated ovulation, and the copy says
  "middle of the cycle", not "ovulation". Its thresholds (2x, ≥3 symptom days) are measured on
  synthetic users only.

- ⚠️→✅ **Real gap, now substantially closed (2026-07-24).** The **Daily Record of
  Severity of Problems (DRSP)** is the validated clinical instrument for PMDD diagnosis, but it is
  fundamentally an *individual, prospective, ≥2-cycle self-report* — clinicians require 2+
  consecutive cycles of a *specific user's own* DRSP data before diagnosing. There is no published
  "symptom X occurs in luteal days N–M for all users" table to port a fixed window from. So any
  fixed/generic window baked into a classifier is, by DRSP's own design philosophy, not how the
  instrument is meant to be used. The classifier was *already* per-user and prospective in two
  respects (it anchors strictly to this user's real bleed-onset dates, never average cycle-day
  math, and requires ≥2 completed cycles to agree), but its premenstrual window was a **fixed
  7-day pre-onset slab** (`[start-7, start+1]`) applied identically to every user — the one
  remaining "universal constant" piece.
  **Rebuilt 2026-07-24:** the premenstrual window is now anchored to each cycle's own **measured
  luteal phase** (`detectThermalShift` `firstHigh` on the `[prevStart..onset]` cycle — the same
  Sensiplan-1.hM anchor the luteal model and bleed classifier already use), so a short-luteal user
  gets a ~9-day window and a long-luteal user a ~15-day one instead of everyone getting 7. Priority
  fallback: measured per-cycle luteal → the user's own `personalLutealClassification` estimate once
  ≥3 confirmed cycles exist → the old fixed 7 only at cold-start before any luteal signal. The
  mid-cycle baseline window's tail was widened symmetrically (`nx.start-(lutealGuard+1)`) so the now-
  wider premenstrual window can't double-count its own days as the previous cycle's baseline (an
  invariant the fixed-7 window held for free). Test-covered by `analyze.test.js` V40; cold-start
  behaviour is unchanged (`lutealGuard` defaults to 7 → identical `nx.start-8` baseline), so V22–V25
  and every non-BBT vector are untouched. **What remains genuinely open:** this makes the *window
  boundaries* per-user, but the premenstrual/recurring verdict is still a two-bucket label, not the
  full DRSP item-level severity-over-2-cycles instrument — a fixed-window approximation of DRSP's
  *timing* is now avoided, but this classifier itself is still a two-bucket label, not per-item
  severity scoring. **The item-level layer is now implemented separately (phases 1-5, all shipped
  2026-07-28) — see §13** for the four documented deviations from C-PASS as published and the two
  phase-5 aggregation judgment calls. This §9 classifier is unchanged by that work: it still runs on
  presence-only tap-log data (`symptoms[]`), never on `drsp` ratings (§7.3's derived-sync invariant
  keeps the two layers independent by construction — see
  `DRSP_ITEM_LEVEL_SPEC.md` §5 for why they answer different questions and are kept, not merged).
  [DRSP — International Association for Premenstrual Disorders](https://www.iapmd.org/drsp); [DRSP reliability/validity — PubMed 16172836](https://pubmed.ncbi.nlm.nih.gov/16172836/).
- One deliberate carve-out: `ovulation_pain` is excluded from this classifier entirely, because its
  real physiological timing (mid-cycle, around ovulation) means the classifier's original two
  verdicts ("premenstrual" or "not cycle-linked") would be actively wrong for it (still excluded
  after "midcycle": a history that misses the window would fall through to "not cycle-linked") — silence was
  judged more honest than a wrong label. This is sound clinical reasoning applied to the engine's
  own two-bucket limitation, not itself an externally validated rule.

---

## 10. Content/UI guides that exist but do NOT (yet) feed the engine's math

Several clinician-reviewed explainer cards in `content.jsx` are well-sourced but are purely
educational UI — they don't change any prediction/classification number:

- **`IRREGULAR_CYCLE_GUIDE`** — ✅ adult FIGO range (24–38 days) vs. adolescent ACOG/AAP range
  (21–45 days, with irregularity expected/normal for 1–2 years post-menarche), amenorrhea threshold
  (>90 days), and PCOS-specific Rotterdam-criteria thresholds (>35d or <21d cycle length, <8
  cycles/year, or >6 months amenorrhea) are all real, cited clinical thresholds. **Gap closed
  2026-07-23:** these previously didn't match the engine's own internal `isHighlyIrregular`
  thresholds (a flat `[21,45]` + SD>7 for every user) — the guide was informational only and didn't
  govern the flag. `isHighlyIrregular`'s range check now uses this exact adult/adolescent split
  (see §6 above); the amenorrhea and Rotterdam-criteria thresholds remain informational-only (not
  wired into any engine math) — that part of the gap is unchanged. [ACOG Committee Opinion 651](https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2015/12/menstruation-in-girls-and-adolescents-using-the-menstrual-cycle-as-a-vital-sign); [PMC2644006](https://pmc.ncbi.nlm.nih.gov/articles/PMC2644006/); [Rotterdam criteria summary](https://www.droracle.ai/articles/213420/).
- **`PAIN_SELF_CHECK` / dysmenorrhea severity tiers** — ✅ maps to the standard 0–10 VAS
  mild(1–3)/moderate(4–6)/severe(7–10) clinical grading, with red flags (>3 days duration, fever/
  vomiting/heavy soaking, pain outside the menstrual window, sudden worsening, irregular cycles
  persisting >2–3 years post-menarche) sourced from dysmenorrhea clinical guidelines.
  [HealthPartners](https://www.healthpartners.com/blog/when-to-see-a-doctor-for-menstrual-cramps/); [Royal Children's Hospital Melbourne guideline](https://www.rch.org.au/clinicalguide/guideline_index/Dysmenorrhoea/); [PMC12462631](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12462631/).
- **`FEVER_TSS_GUIDE`** — ✅ toxic shock syndrome red-flag cluster (sudden high fever ≥102°F,
  sunburn-like rash, vomiting/diarrhea, dizziness/fainting, muscle aches, tied to internal product
  use) is accurately sourced from Mayo Clinic/Cleveland Clinic/StatPearls; correctly framed as rare
  but time-sensitive.
- **`PAIN_RELIEF_GUIDE`** — ✅ NSAID mechanism/dosing (ibuprofen 400mg/6–8h, naproxen 220mg/8–12h,
  mefenamic acid 500mg then 250mg/6h, acetaminophen fallback), timing advice (start at first twinge
  or 1–2 days before expected period, not after pain peaks), and contraindications are sourced from
  clinical/pharmacology references — flagged in the codebase itself as needing the highest bar of
  clinician review since dosing errors are a different risk class than descriptive copy.
  [Drug Topics — NSAID dosing timing](https://www.drugtopics.com/view/q-a-dosing-timing-of-nsaids-is-essential-for-menstrual-pain); [Medscape — Dysmenorrhea Medication](https://emedicine.medscape.com/article/253812-medication); mefenamic-acid-specific sources in `MENSTRUAL_SCIENCE_REFERENCES.md`.
- **`SYMPTOM_CLUSTER_NOTES`** (PCOS vs. endometriosis) — ✅ the two conditions' symptom clusters are
  real and distinguishable (endometriosis: dysmenorrhea + deep pelvic pain + pain with sex/urination/
  bowel movements + cyclical GI symptoms; PCOS: irregular ovulation + weight/hair/skin signs), with
  fatigue correctly noted as overlapping and non-discriminating between the two. Framed only as
  "worth mentioning to a doctor," never a diagnostic claim, since both conditions require imaging/
  labs/laparoscopy to actually diagnose. [Healthline](https://www.healthline.com/health/womens-health/endometriosis-vs-pcos); [PMC11672639](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11672639/).

---

## 11. What was deliberately NOT built, and why (highest-caution item)

A proposed in-app **reproductive-coercion safety note** was researched but deliberately left
unbuilt beyond a deliberately generic, non-hotline-citing note. This is flagged separately because
getting it *wrong* is categorically more dangerous than a wrong NSAID dose: an outdated, monitored,
or context-inappropriate resource number could put a coerced user at real risk, and no verified,
current, Iran-specific confidential resource was found that the app could responsibly hardcode.
The literature (myPlan, ARCHES trial, IPV-screening web-app design research) does validate that
period-tracking-adjacent apps are a recognized intervention surface for this problem, and that
human-centered design with survivors/advocates is the standard approach — but that supports *doing
this carefully with the right specialists*, not supports any specific copy Dashtaan could ship
today. What IS safely implemented without that specialist review: the app's existing technical
mitigations (PIN lock, decoy mode, lock-screen content hiding) are themselves the concrete
countermeasure the literature would call for.

[Design and Development of a Suite of IPV Screening and Safety Planning Web Apps — PMC8734925](https://pmc.ncbi.nlm.nih.gov/articles/PMC8734925/); [myPlan App](https://sexualviolenceprevention.asu.edu/gethelp/myPlan-App); [ARCHES trial — PMC4527212](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4527212/).

### 11b. Postcoital-bleeding flag — BUILT, TESTED, AND REVERTED (2026-08-17); REBUILT 2026-09-24

> **Current state:** a different version ships as `postcoitalBleedNote` (`postcoitalBleedNoteFor` in `engine.js`, added
> 2026-09-24): ≥2 separate episodes ≥14 days apart within 365 days, Insights card and doctor question only, null
> under decoy. Everything below is about the **first** version and why it was reverted.

Unlike the coercion note above, this one was actually implemented, passed a full 555-test suite, and
was then reverted the same day on re-examination. Recorded here rather than quietly deleted because
the failure mode is instructive and cheap to repeat.

**The design:** count `bleedEpisodes` entries classified `'spotting'`, with a `reason` the classifier
couldn't otherwise explain, whose start fell within 1 day of a logged `sex.happened` day. Fire on ≥2
such episodes — or on ≥1 if `perimenopauseSignalDetected`, standing in for the referral guidelines'
age≥40 urgent tier, since Dashtaan has no age field.

**Why it was reverted — three findings, the first fatal:**

1. ❌ **It measured coincidence, not association.** A Monte Carlo check against the real engine
   (300 trials/cell) placed spotting days at RANDOM with no causal link to sex; the note still fired
   20.7% / 44.7% / 62.0% of the time at 2×/week logged sex (2 / 3 / 4 random spotting episodes), and
   65–97% at 4×/week. Every one is a false positive by construction. Raising the episode threshold
   makes it worse, not better — more draws, more chances to coincide. **The correct methodology
   already exists in this codebase and wasn't used**: `vaginalSymptomNote` and `symptomPatterns`
   both test comparative DENSITY (rate inside a window vs. rate outside, with a dominance ratio)
   rather than counting co-occurrences. Any future version must compare the spotting rate on
   post-sex days against that same user's non-post-sex days, and must account for how much sex she
   logs at all — a user who logs sex daily should be near-impossible to fire on.
2. ❌ **The perimenopause-for-age substitution produced wrong clinical framing.** §15 below already
   documents that the perimenopause signals' confounder gate covers neither thyroid disease nor
   eating disorders. Verified concretely: a 22-year-old with hypothalamic amenorrhea or PCOS fires
   `perimenopauseLateSignal: true`, and would have been shown menopause-transition and
   oestrogen-atrophy framing off a single spotting day. Calling this "an imperfect but documented
   proxy" was rationalization — the output is a wrong story, told to the user least equipped to
   dismiss it.
3. ❌ **`manual` counted as qualifying evidence.** After exclusions the eligible reason set was
   `{spotting-only, manual}`, and `manual` is the user's own «this is not my period» override.
   Treating a user's annotation as a clinical sign is a category error.

**Process lesson worth keeping:** the source verification done for this feature was careful and
correct (see `MENSTRUAL_SCIENCE_REFERENCES.md`'s postcoital section — it caught and corrected a real
error about what the referral guidelines require). The detector built on top of it was never tested
for whether its *mechanism* discriminated signal from noise. Verifying citations and verifying that
a detector works are different jobs, and doing the first thoroughly lent unearned credibility to the
second. **A dense citation trail on the constants is not evidence the mechanism is sound.**

**Separate pre-existing bug found while verifying this — FIXED later the same day**, see §3's
"no-real-flow reason refinement" note: `buildDoctorQuestions`' Priority 5
("unexplained spotting") was unreachable, its exclusion set enumerating all eight reasons
`classifyRuns` can attach to a spotting episode. Worth noting how that fix went differently from
this one: the naive version was measured against benign fixtures BEFORE shipping, found to fire on
ordinary ovulation spotting, and redesigned — which is exactly the step this section records as
missing here.

---

## 12. Calendar-mode ovulation anchor — the luteal constant was doing two anchor jobs (fixed 2026-07-24)

**The finding (from a competitive-comparison critique of the no-BBT path):** most users never log
BBT, so the modal state of the app is calendar-only — no thermal shift, no `personalLuteal`, no
confirmed ovulation. In that state the engine still has to place an **ovulation estimate**, and it
did so by counting back from the predicted menses using `personalLuteal` (which defaults to
`POP_LUTEAL_DEFAULT`=12). But 12 is the **firstHigh→menses** interval (Mitake 2023, Sensiplan-
anchored) — correct only where the engine measures *from* firstHigh. To place **true ovulation**
from a menses date you need the **ovulation→menses** interval, ≈14 (Crawford 2017, LH/OPK-anchored),
because firstHigh lags true ovulation by ~1–3 days (11.8 + ~2 ≈ 14, internally consistent). Using 12
put the ovulation *marker* ~2 days late.

- ✅ **Real, verified — but narrower than the critique framed it.** The critique implied the whole
  fertile *window* was 2–3 days late. It wasn't: the fertile-window fallback already counted back a
  bare `cycleLength-14` literal (correctly LH-anchored). The inconsistency was purely the ovulation
  **point marker** `ov` (`ovulation:` output, shown in Insights as "probable ovulation · cycle day
  N"), which sat at `nextStart-12` while the window it should sit inside centred on `cycleLength-14`.
- **Fix (the same "split the constant" pattern as the `[9,17]`/`[6,17]` clamp split):** added
  `POP_LUTEAL_CALENDAR=14`; `ov` now counts back 14 in the non-confirmed branch (confirmed cycles
  are unchanged — they use the detector's own `ovulationDate`), and the fertile-window literal `14`
  is now that named constant so marker and window agree. **Does NOT touch `nextStart`** — the period-
  date prediction (recency-weighted cycle-length mean) is a different code path, so this changes
  ovulation *display*, not period-prediction accuracy. Test-covered by `analyze.test.js` V41.
- ⚠️ **Not a competitive-accuracy fix.** The critique is right that in calendar-only mode the period-
  prediction path (recency-weighted mean + SD buffer) cannot match a cohort-trained ML model
  (Flo/Clue) on raw point accuracy, and that the on-device/no-cohort architecture makes that a
  permanent trade, not a catch-up-able gap. That is a genuine strategic limitation this fix does
  **not** address — it only removes an internal inconsistency in the ovulation marker. The other
  calendar-path recommendations (lead the no-BBT UX with the confidence tier rather than the date;
  a Clue-style "predictions unreliable for your pattern" state for `isHighlyIrregular` users capped
  at 25 confidence) are product/UX decisions, deliberately left open here.
  [Crawford et al. 2017, Fertility & Sterility — PMID 28065408]; [Mitake et al. 2023 — PMC10182386]; [Bull et al. 2019, npj Digital Medicine (NC mean luteal 12.4)].

---

## 13. DRSP/C-PASS item-level scoring — implemented (phases 1-5, `DRSP_ITEM_LEVEL_SPEC.md`), four documented deviations from C-PASS as published

**What it does:** a separate, opt-in, item-level layer alongside the §9 two-bucket classifier.
Users who opt in rate up to 24 DRSP items (1-6 severity) daily; the engine computes the four C-PASS
dimensions (Eisenlohr-Moul et al. 2016) per scored item per perimenstrual span and surfaces
descriptive structure only — per-item findings in the existing §9 Insights paradigm and at most one
routed doctor-visit question. **The app never emits a PMDD/MRMD verdict** (`DRSP_ITEM_LEVEL_SPEC.md`
§2) — C-PASS's own steps 8-10 (domain rollup into a DSM-5 diagnosis) are out of scope by design, so
"C-PASS implemented" would overclaim what actually ships. What follows is honest about which parts
are the validated instrument and which are this app's own adaptation.

- ✅ **The instrument itself (item content, 1-6 scale, C-PASS's four per-item dimension rules) is
  implemented as published**, not reinterpreted: absolute severity (max premenstrual rating ≥4),
  duration (≥2 premenstrual days ≥4), relative change (≥30% premenstrual-to-postmenstrual drop,
  normalized by the user's own observed 1-6 range), and absolute clearance (max postmenstrual rating
  ≤3). [Endicott, Harrison & Nee 2006 — PubMed 16172836](https://pubmed.ncbi.nlm.nih.gov/16172836/);
  [Eisenlohr-Moul et al. 2016, C-PASS — Am J Psychiatry](https://psychiatryonline.org/doi/10.1176/appi.ajp.2016.15121510).

- **Four deliberate deviations, none C-PASS-validated, all documented at the point they're
  implemented (`DRSP_ITEM_LEVEL_SPEC.md` §10a):**

  1. ✅ **Defensible.** `premB` = onset **+1** (folds in the first 2 menses days), not C-PASS's day
     **-1**. Matches the DSM-5/DRSP literature's own framing of "final seven luteal days plus first
     two days of menses" as one continuous premenstrual-exacerbation span — this is *not* an
     invented deviation, it's picking the literature's other convention over the worksheet's
     simplified one. Same `+1` §9 already uses for `symptomPatterns`, kept identical by construction
     (`premWindowFor()` in `engine.js` is shared code, not a hand-copied parallel window).
  2. ✅ **Defensible, and arguably an improvement — but ours, not the instrument's.** `premA` is
     luteal-anchored per-cycle (measured `firstHigh` → personal luteal estimate → cold-start fixed
     -7), the same 3-tier priority §9 already established, rather than C-PASS's fixed day -7. A
     short-luteal user's true premenstrual window is genuinely narrower than 7 days and a
     long-luteal user's genuinely wider; DRSP's own design philosophy is per-individual timing, so a
     population-fixed slab is a worse fit to the instrument's own intent, not a more faithful one.
     Still: this is Dashtaan's adaptation, not something C-PASS itself validated.
  3. ⚠️ **Pure engineering correctness, not a clinical claim, but worth naming anyway.** The overlap
     clamp (`premA = max(premA, prev.start+10)`) exists only because deviation 2 makes the
     premenstrual window wide enough to reach back into the *previous* onset's own day-4-10
     postmenstrual window for long-luteal users — a bug the fixed-7 instrument's own math could
     never produce, so C-PASS had no reason to define one. Without it, one day would silently feed
     both a span's premenstrual mean and the prior span's postmenstrual mean, inflating dimension 3
     specifically for the long-luteal population deviation 2 exists to serve better.
  4. ❌ **Unsourced judgment call, and Dashtaan adds a SECOND one on top.** The 5-of-7
     adherence/per-item-sufficiency gate (`DRSP_ADHERENCE_RATIO`, `engine.js`) has no C-PASS
     worksheet precedent — the published worksheet itself states no minimum. ⚠️ CORRECTED
     2026-09-07 (SUPERSEDES a 2026-09-04/05 note that said the opposite): the worksheet was
     read in full and it publishes NO missing-data rule — the original statement was correct. The
     `cpass` package's `n_obs_min <- 4` is that implementation's choice, not the instrument's. Layered on top: the
     spec's own "5 of 7" phrasing assumes a fixed 7-day
     window, which deviation 2 already broke, so the gate is implemented as `ceil(5/7 × windowLen)`
     rather than a flat 5 — itself unvalidated. `npm run sweep
     drspAdherence` confirms (expectedly) that this constant is invisible to the prediction-accuracy
     harness, since it feeds `drspSpans`/`drspItems` only.

- ⚠️ **Phase 5's own two aggregation choices, neither in the spec text, both implementer judgment
  calls (`src/drsp.jsx`'s `summarizeDrspItems`):** (a) an item's aggregate state requires **≥2
  evaluated (non-insufficient) spans** before showing anything — the aggregate analogue of §9's
  `present.length<2` "single coincidence gets no label" rule, applied here because the spec left the
  per-item-vs-per-span routing ambiguous; (b) the doctor-question domain precedence
  ("core emotional → interference → physical", spec §7.5) is implemented as core-emotional →
  functional/behavioral → physical, because none of the 11 C-PASS domains is literally named
  "interference" and the only genuinely unscored "interference" items (22-24) never reach a
  pass/fail verdict at all — a literal reading would leave 6 of 11 scored domains unreachable even
  as the sole passing domain. See `drspDoctorTier`'s own comment in `drsp.jsx`.

- **What's still correctly withheld, per §2:** no domain-count-vs-5 threshold, no MRMD/PMDD wording
  anywhere in-app, no push notification derived from DRSP scores. The doctor report (phase 3) is the
  one place C-PASS is named and raw dimension results printed — because it's addressed to a
  clinician, and handing a clinician the standard instrument's own worksheet is the opposite of
  self-diagnosis, not a step toward it.

---

## 14. Post-contraceptive recalibration — `CONTRACEPTION_RECAL`, `INJECTABLE_LAPSE_DAYS`, the method-specific `rawIntervals` history exclusion, and EC/missed-dose windows

**What it does:** `contraceptionState={method,since,stoppedAt}` drives several downstream effects once
a user stops a hormonal method: `justStoppedContraception` widens prediction uncertainty (caps
confidence, suppresses false-irregularity triggers) for a method-specific window
(`CONTRACEPTION_RECAL`); `INJECTABLE_LAPSE_DAYS` auto-infers a stop for injectable users who never
explicitly logged one; and — added 2026-08-04 — `rawIntervals` (the cycle-length-history array behind
`maxCycle`/`minCycle`/`developmentallyNormal`/the irregularity triggers) excludes post-stop
interval(s) so a contraception-driven transition doesn't get counted as a real reflection of her
ovulatory rhythm. This entry was never written when `CONTRACEPTION_RECAL` first shipped
(2026-08-02) — a real, pre-existing gap, not something introduced by the 2026-08-04 work. The original numbers have no recorded derivation.

- ⚠️ **`CONTRACEPTION_RECAL.shortActing` (2 cycles/60d) and `.larc` (2 cycles/90d) — partially
  supported.** Girum & Wasie 2018's systematic review gives *median* time to first ovulation
  (2–4 weeks short-acting, 1–3 months hormonal LARC) and says the "vast majority" of cycles resume
  within roughly that span — but the review doesn't itself specify a hard cycle-count/day-count
  cutoff. The 2-cycle/60–90-day bucket is a reasonable translation of "vast majority resumes
  quickly" into an engineering boundary, not a number the source study states directly.
  [Girum & Wasie 2018 — *Contraception and Reproductive Medicine*](https://doi.org/10.1186/s40834-018-0064-y).
- ⚠️ **`CONTRACEPTION_RECAL.injectable` (3 cycles/300d) — same category, wider source range.**
  Girum & Wasie report DMPA's return-to-fertility as median 183–212 days with a documented range of
  70–358 days; 300 days sits inside that range but isn't the review's own median or stated boundary.
- ⚠️ **`INJECTABLE_LAPSE_DAYS=112` — a reasoned buffer, not a literature-derived threshold.**
  ~16 weeks, explicitly built as "a generous buffer past DMPA's ~13-week re-dosing interval" — the
  91-day re-dosing interval itself is a real, cited clinical fact; the buffer *width* added on top
  (how many extra days before assuming a genuinely missed dose rather than a late-but-still-covered
  one) is an engineering judgment call, not sourced to a specific missed-dose-inference study.
- ✅ **`rawIntervals`' `shortActing`/`larc` exclusion width (2026-08-04, one interval only) —
  unusually well validated for this table.** Most entries above are median-timeline studies applied
  as a proxy for a slightly different question; this one is backed by a real-data cohort measuring
  the *exact* question asked — a Natural Cycles analysis of 14,000+ users (BBT-confirmed ovulation,
  not self-report) found cycle length and ovulation timing for these two method categories already
  match never-users by the SECOND post-stop cycle. That's why the exclusion stays at exactly one
  interval for these methods, deliberately narrower than `CONTRACEPTION_RECAL`'s own 2-cycle
  caution window for the same methods — extending it further would discard genuinely representative
  data, not contaminated data.
  [How soon does ovulation return after stopping hormonal birth control? — Natural Cycles Research Library](https://www.naturalcycles.com/research-library/how-soon-does-ovulation-return-after-stopping-hormonal-birth-control).
- ⚠️ **`rawIntervals`' `injectable` exclusion width (reuses `CONTRACEPTION_RECAL.injectable`,
  3 cycles/300d) — genuinely weaker evidence than the shortActing/larc side, worth naming plainly.**
  No cohort study measuring cycle-length-history contamination across multiple post-stop DMPA cycles
  the way the Natural Cycles analysis did for the other methods was found. The choice is an
  inference from the general "documented irregularity up to 18 months" literature, plus reuse of an
  already-imperfect adjacent bucket (the ⚠️ item above) — reasoned and consistent, but not a
  freshly-measured number for this specific question the way the shortActing/larc side is.
- ❌ **`EC_EFFECT_WINDOW_DAYS=7` — self-disclosed as unsourced-precise already in `AGENTS.md`.**
  Deliberately "one conservative window... not per-method/per-type-tuned," combining two different
  mechanisms (UPA's ≥5-day ovulation delay, plus either EC type's off-cycle-bleeding duration) into
  a single number. No citation pins exactly 7 for either mechanism individually.
- ✅ **`MISSED_DOSE_WINDOW_DAYS=7` — directly mirrors a real clinical guideline, not invented.**
  CDC's US Selected Practice Recommendations specify 7 days of backup contraception after a missed
  combined pill dose; the constant is a direct translation of that guidance, not an approximation.
- ✅ **`INJECTABLE_LATE_THRESHOLD_DAYS=105` (added 2026-08-06) — the cleanest citation in this
  section, verified against the primary source directly, not a secondhand paraphrase.** CDC's 2024
  U.S. SPR states plainly: repeat DMPA may be given up to 2 weeks late (15 weeks/105 days since the
  last shot) with no backup needed; beyond that, 7 days of backup is recommended. 105 is that figure
  exactly, fetched from `cdc.gov/contraception/hcp/usspr/injectables.html` when this
  constant was added, not carried forward from the Title X secondary source the original 2026-08-02
  figure had relied on. It also explains `INJECTABLE_LAPSE_DAYS=112` above more precisely than that
  entry's own "reasoned buffer" framing did: 112 is exactly `105+7`, the point at which the USSPR's
  own post-105d backup window would already have run out — not an independently-chosen number.

**A real, disclosed symptom-confusion risk found during the 2026-08-04 research — acted on the same
day in §15 below.** DMPA induces a hypoestrogenic state while suppressing ovulation — the same
underlying mechanism as menopausal vasomotor symptoms — and its own documented adverse-effect
profile includes hot flushes in 1–5% of users during active use. That figure is for active use
specifically, not the discontinuation window; no study measuring hot-flash incidence during DMPA
recovery was found, so treating post-injectable recovery as a possible confound for the new
symptom-based perimenopause signal (§15) is a mechanism-based inference, not a directly-measured
rate for that window — but it IS acted on: `justStoppedContraception` (true throughout
`CONTRACEPTION_RECAL.injectable`'s post-stop window) is one of §15's suppression conditions, so a
DMPA-recovery hot flash cannot, on its own, contribute to `perimenopauseEarlySignal` firing. See
`MENSTRUAL_SCIENCE_REFERENCES.md`'s 2026-08-04 addendum for both citations.


### The fertile window on a hormonal method: tint stays, claim gated (decided 2026-09-25)

On a hormonal method (`a.contraception` true: `shortActing`, `larc`, `injectable`) the engine still returns
`fertileStart`/`fertileEnd` (the calendar branch, with `calendarFertileOffsets`; `fertileWindowModeFor` widens it
to 'conservative' after a missed dose or EC), and **`forecastWindows()` draws the tint for every method**: it
returns nothing only with no data or while `predictionsSuspended`. Its fertile tint never reads `a.contraception`,
and that is deliberate (since 2026-12-06 its PMS band does; below). Decision, "2026-09-25 — Second pass: the follow-ups from the 2026-09-24
review, decided and fixed": *fertile tints for users on hormonal contraception stay*. Hiding them is the unsafe
direction whenever the method is failing (missed doses, EC, and `shortActing` may include progestin-only pills,
which do not reliably suppress ovulation); showing them is at worst noise.

What IS gated is the claim. `fertilityClaimApplies(a) = !a.contraception || missedDoseActive ||
emergencyContraceptionActive` (`forecast.js`; the same in Android `ForecastAndProfile.kt` and iOS
`ForecastAndProfile.swift`) decides the in-app fertile card and the ovulation push, which also stay off while
`injectableLate`. `claimablePhase` shows only «پریود» on a hormonal method. The same day's second entry ("2026-09-25
— The in-app fertile alert had never shown; it now reads the fertile window") added the gate and records why it
does not contradict the tint decision.

Open, for a clinician: the progestin-only pill sits inside `shortActing`, so for
her the card is hidden while the tint stays.

**A late injection: card and push stay off, the tint stays; the clinician confirms.**
After a missed pill her cycle is roughly where it was, so a window means something; after a depot injection the
return of ovulation is unpredictable, and a card naming a few days would imply the rest are safe. The
`injectableLate` alert ("every day is a risk") is the more accurate signal. The clinician is asked to confirm
that, and that the tint built from her depot bleeding pattern does not mislead beside that alert.

**Amended 2026-12-10: while `injectableLate`, the Calendar draws NO fertile window.**
The 2026-12-06 note above kept the tint; this reverses that one part, for this one case. The reason is the
same one that kept the card off: after a depot injection the return of ovulation is unpredictable, so any
window, card or tint, implies the days outside it are safe, which for her is the dangerous message. "Hiding is
the unsafe direction" (2026-09-25) holds where a window still describes her cycle (a missed pill, EC, the
progestin-only pill); it does not hold here, where no window does. `forecast.js` `fertileTintApplies(a) =
!a.injectableLate` gates `forecastWindows()`'s fertile sets, and `calendarFertileWindow(a)` gates the legend
item and the explanation note (Android/iOS `ForecastAndProfile` the same; both Calendar screens read it).
Predicted bleeds, the engine's own window and the late-injection alert are unchanged. **Extended the same day:** the Calendar's plain «fertile» legend item and the Insights cycle gauge (its fertile
segments and legend) follow the same gate, so no surface draws a window while late; the native cycle widgets draw
from the gauge's track and follow with it. Vectors: `test/forecast.test.js`, `test/ui-smoke.test.js` ("no fertile
window while the injection is late"), Android/iOS `ForecastHormonalPms` (negative-controlled).

**The PMS band on a hormonal method: hidden while the method works.** The tint
reasoning does not cover it: hiding a PMS band has no safety downside, and on a working combined method there is
no natural luteal phase, so the band is wrong. `pmsClaimApplies` already kept the word PMS off every surface;
the calendar band was the one place still contradicting the text. `pmsBandApplies(a) = !(a.contraception &&
!a.missedDoseActive && !a.emergencyContraceptionActive)` (`forecast.js`, Android and iOS `ForecastAndProfile`)
gates the band inside `forecastWindows()`, so `dayForecast().pms` agrees. A missed dose or EC brings it back
(the method may have failed); a copper IUD (`contraceptionActive` only) never loses it. The fertile tint and the
predicted bleed are untouched. Note the asymmetry with `pmsClaimApplies`, which stays off on a hormonal method
even after a missed dose: the band is a drawing of where a natural cycle would put the days, and returns as soon
as there may be one again. Tests: `test/forecast.test.js` (negative-controlled), `ForecastHormonalPmsTest.kt`,
`ForecastHormonalPmsTests.swift`.

---

## 15. Automatic perimenopause detection — `perimenopauseEarlySignal`/`perimenopauseLateSignal`, the STRAW+10 follow-through deferred in §14's predecessor discussion

**Context.** `engine.js`'s `perimenopauseFlag` param comment (top of file) explicitly deferred
automatic STRAW+10 detection on 2026-07-30: cycle-length/amenorrhea signals alone would false-fire
on postpartum/post-contraceptive users, and those states didn't exist yet in the engine. They now
do (`postpartumActive`, `pregnantActive`, `contraceptionActive`, `justStoppedContraception`,
`emergencyContraceptionActive`, `missedDoseActive`) — this section is that follow-through, built
2026-08-04 on two design calls: (a) a COMPOUND signal instead of asking age at
onboarding, using data the app already collects; (b) the late-transition (amenorrhea) marker must
RECUR across 2 CONSECUTIVE qualifying cycles, not fire on one occurrence.

**`perimenopauseEarlySignal` — persistent ≥7d consecutive-cycle-length delta + non-cyclic hot
flashes.**
- ✅ **The ≥7-day consecutive-cycle-length-delta threshold is literally STRAW+10's own
  early-transition criterion** (Harlow et al. 2012, the ASRM-endorsed 2012 revision), not an
  invented number — this is the one piece of this section drawn from a validated clinical staging
  framework rather than reasoned from first principles.
- ⚠️ **The "≥2 qualifying pairs" recurrence bar is an unsourced judgment call**, same category as
  `DRSP_ADHERENCE_RATIO`'s 5-of-7 gate — STRAW+10 says "persistent" but does not specify a pair
  count. Borrows `hotFlashNote`'s own ≥2-cycle bar for internal consistency, not because a study
  validated 2 specifically over 3.
- ⚠️ **The symptom half reuses `hotFlashNote`'s existing detection wholesale** (non-cyclic hot
  flashes, ≥2 cycles) rather than adding a second independent symptom axis — this means
  `perimenopauseEarlySignal` inherits every caveat already logged for `hotFlashNote` (§ that entry,
  if promoted to its own numbered section — currently folded into this file's general symptom
  discussion), including that hot flashes read from a single boolean symptom log, not a validated
  vasomotor-symptom severity instrument.
- ✅ **STRAW+10 itself is real and ASRM-endorsed** — the compound-signal DESIGN (combining a
  validated cycle-length criterion with a symptom co-occurrence gate) is a defensible translation
  of a real clinical framework into what Dashtaan can actually observe (no FSH, no age), not an
  invented heuristic dressed up in STRAW+10's name.

**`perimenopauseLateSignal` — ≥60-day amenorrhea, recurring across 2 consecutive cycles.**
- ✅ **The 60-day threshold is literally STRAW+10's own late-transition criterion**, same sourcing
  as the 7-day threshold above.
- ⚠️ **The "2 consecutive cycles" recurrence requirement is a Dashtaan design choice, not from
  STRAW+10 directly** — STRAW+10 describes a STAGE (a woman is IN the late transition), not a
  detection RULE for a single real-time tracking app to fire an alert on. Requiring recurrence
  before flagging is a reasonable, conservative translation (matches `postpartumActive`/
  `developmentallyNormal`'s existing "require a real run" posture elsewhere in this file), but it is
  a product decision layered on top of a clinical criterion, not the criterion itself.

**Suppression conditions (both signals).** `contraceptionActive`, `justStoppedContraception`,
`emergencyContraceptionActive`, `missedDoseActive`, `predictionsSuspended` (postpartum + pregnant),
`developmentallyNormal` — every state elsewhere in this file that already explains the same raw
pattern (irregular length, long gap) via a different, already-modeled mechanism. This is the
specific gap the 2026-07-30 deferral named; closing it is what makes this section buildable at all.
Not independently validated as a SUFFICIENT confounder list — e.g. a user with an undiagnosed
thyroid condition or an eating disorder could also produce a long gap or irregular lengths with no
suppression condition here catching it, same class of open limitation `unusuallyLongCycle` and
`isHighlyIrregular` already carry.

**What this is NOT.** Neither signal touches `isHighlyIrregular`, `confidence`, or any prediction
math — Insights-card/doctor-question nudges only, same posture as `hotFlashNote`/
`spottingPatternNote`. Neither signal is a diagnosis, and neither promotes the existing
self-reported `perimenopauseFlag` toggle into an inferred value — that toggle is unchanged, still
purely self-report, still only routes `hotFlashNote`'s copy variant.

Test coverage: V89 (early signal fires), V90 (early signal needs recurrence — 1 qualifying pair
insufficient), V91 (early signal suppressed under active contraception), V92 (late signal fires on
2 consecutive completed intervals), V93 (late signal fires live via the current open cycle), V94
(late signal requires adjacency — 2 long intervals with a short one between them does not fire),
V95 (late signal suppressed under a live pregnancy).

---

## 16. The 2026-08-30 outputs — `painPatternNote`, `clinicalCoOccurrence`, `pregnancySignalWithIud` (documented 2026-09-02)

> This section is the verdict summary for these three outputs, in the shape §1–15 use.

### 16a. `painPatternNote` — ⚠️/❌ mixed; the note is honest, the gates are not sourced

| Element | Verdict | Basis |
|---|---|---|
| Reporting TIMING (cyclic-with-menses vs non-cyclic) | ✅ direction | A real branch point in the pelvic-pain differential; ~80% of endometriosis patients have CPP cyclically or non-cyclically, so the *split* carries information |
| Reporting LATERALITY (unilateral/midline) | ⚠️ proxy | `pain.side` maps onto the unilateral/midline split, but severity 1–3 is **not** the same variable as "sharp"; recorded as a known proxy and the copy must not claim otherwise |
| `PAIN_PATTERN_MIN_CYCLES=3` | ⚠️ analogy | Borrowed from `VAGINAL_PATTERN_MIN_CYCLES`; fires EARLIER than ACOG's ≥6-month CPP definition |
| `PAIN_PATTERN_MIN_SEVERITY=2` | ❌ unsourced | Load-bearing. Primary dysmenorrhoea is near-universal, so without the floor the note fires for nearly everyone |
| `PAIN_PATTERN_DOMINANCE=1.3` | ❌ unsourced | Reused from `symptomPatterns`' `premDominant` for consistency, not evidence |
| Citing ACOG PB 218 | ⚠️ mis-scoped | PB 218 covers CPP *not explained by identifiable pathology*; endometriosis is PB 114. Branch point sound, citation slightly overreaching |

**The suppression list is where this note earns its keep.** Suppressed under `developmentallyNormal`
(primary dysmenorrhoea is expected in adolescents) and `predictionsSuspended` (no cycles, so no
timing claim is possible — and unlike `vaginalSymptomNote` there is no month-count fallback, because
the entire finding *is* the timing). **Deliberately NOT suppressed under contraception**, which is
the interesting one and differs from every other note in this file: hormonal contraception does not
manufacture cyclic pain the way it manufactures breakthrough bleeding — it is first-line treatment
that generally reduces dysmenorrhoea, so moderate recurrent cyclic pain *persisting on a method* is
more notable, not less. Suppressing it would mute the note for the user it is most informative about.

### 16b. `clinicalCoOccurrence` — ⚠️ direction now sourced, threshold still not

A 2026-09-02 literature review **upgraded this from an unsupported judgment call**. Symptom
*constellations* are documented to raise the relative risk of endometriosis far more than any single
symptom (the CPP + subfertility + dyspareunia combination carried the largest increase; any
pain-related feature raised relative risk at p<0.001), and EHR comorbidity-clustering work agrees.
So the principle is supported.

`CO_OCCURRENCE_MIN_AXES=2` is still not, and neither is Dashtaan's axis list, which is not any
published cluster. Same shape as PBAC's mean-vs-peak decision (the competitive comparison
Mechanism 5): sourced direction, heuristic implementation. **The real bar is inherited** — each axis
already required 2–3 recurring cycles before contributing one point.

**Two design decisions that must survive any future edit:**

1. **Axes, not notes.** Several notes can restate one observation; counting notes would let a single
   finding trip the threshold by itself.
2. **Life-stage signals are excluded** (`perimenopauseEarlySignal`/`LateSignal`/`hotFlashNote`).
   A perimenopausal woman genuinely has several at once, all explained by one ordinary process.
   Counting them would fire this for essentially every perimenopausal user. This is explaining-away
   done by hand at the axis list — the same job the removed expert system's CPTs did with priors,
   which is precisely why deleting that system did not delete the need for this reasoning.

It computes no probability, ranks no hypotheses, names no condition. That claim needs no clinical
prior to be true, which is what makes it safe to compute automatically over her logs — the property
the removed Bayesian networks lacked (`pelvicPain`'s hypothesis node had no "nothing wrong" state).

### 16c. `pregnancySignalWithIud` — ✅ the best-sourced addition since PBAC

Verified against the primary meta-analysis, not a summary: absolute ectopic risk is **not** raised
by current IUD use (Xiong et al., pooled OR 1.06, 95% CI 0.91–1.24 vs non-pregnant controls); what
is elevated is **conditional** — among pregnancies that occur with a device in situ, a higher
proportion are extrauterine (~4.9% in a copper T380A failure cohort vs ~1–2% baseline). The OR 10.63
figure is the comparison against *pregnant* controls and answers a different question; stating it as
"IUDs raise ectopic risk" is the common and harmful inversion this flag's copy is written to avoid.

⚠️ **Known dead half, kept on purpose:** the `larc` branch is unreachable, because hormonal
suppression mutes `unusuallyLongCycle` and skips shift detection. The consequence is worth stating
plainly rather than burying — **a hormonal-IUD user currently has no pregnancy detection in this app
at all.** That is an upstream gap this block cannot fix; V167 pins it so nobody removes the branch
without meeting it.

### 16d. `days[iso].discharge` — the vocabulary is a diagnostic ladder; read the rule, not the status

> ⚠️ **CORRECTED 2026-09-05.** This section's heading and first sentence said the field was "deliberately
> not read" and that "no engine output reads them". **That is false and was false when written.**
> `dischargeContextFor` in `engine.js` reads it and feeds `vaginalSymptomNote.dischargeContext` at two
> call sites. This document was written two days AFTER the read shipped — which is exactly why the claim
> survived review: the doc was newer than the code, so it read as the more current statement.
>
> **The design rule below is unchanged and still binding.** What was wrong was only the factual status,
> and the correction makes the rule MORE load-bearing, not less: something already consumes these fields,
> so "any future note must not name a condition" is a live constraint rather than a hypothetical one.

`DISCHARGE_CONSISTENCY_IDS`/`DISCHARGE_ODOR_IDS` encode the textbook vaginitis triad nearly
one-to-one. The one existing consumer, `dischargeContextFor`, reports CO-OCCURRENCE with a logged
vulvovaginal symptom and nothing else — it names no condition and computes no probability. **That is
the correct shape.** History and discharge appearance alone are insufficient to diagnose vaginitis
and lead to inappropriate treatment; CDC's 2021 STI guidelines require NAAT for trichomonas, and
CDC also finds prior clinician-diagnosed VVC does not improve self-diagnosis accuracy. Any future
note built on these fields must report recurrence/co-occurrence only and route to the Screening tab
or a clinician — never to a label. See §11's standing rule on what was deliberately not built.


## 17. The 2026-12-23 fix list — what changed in the rules

Constants, sources and the simulation are in the constants provenance record (§AK). In short:

- Irregularity is judged on her cycles before outlier removal, and cycles over 120 days stay in the record.
- A light bleed on schedule is a period, and she can say «این پریودم بود» (`days[iso].isPeriod`).
- Without temperatures the app no longer says "follicular" after ovulation could have happened, nor "PMS" past the expected date.
- For a woman avoiding pregnancy, every day not known to be infertile is marked possibly fertile.
- After an emergency pill, predictions stay cautious until her next period.
- New outputs: `noPeriodAskNote`, `emergencyPillLateNote`, `missedDoseNoBleedNote`, `betweenPeriodsBleedNote`.

## Summary table

| Logic | Validated? | Key citation(s) |
|---|---|---|
| 3-over-6 BBT rule | ✅ rule / 🔴 dip exception | Sensiplan rules; the code's dip exception is too loose (open bug, §1) |
| "No shift ≠ no ovulation" caution | ✅ | Zhu 2021 (NPV ~11%), Fertility & Sterility BBT accuracy studies |
| BBT coverage gates | ✅ | `ovulationPatternNote`'s 0.8×span gate matches Frontiers 2025's ~80% floor; `detectThermalShift`'s 6-reading floor is cited-by-construction (coverline = max of 6, Barrett & Marshall/Sensiplan) |
| `personalLuteal` default = 12 (11.8), firstHigh-anchored | ✅ | Mitake 2023, anchor-matched to confirmed-shift measurement |
| `POP_LUTEAL_CALENDAR` = 14 for calendar-mode ovulation placement (no shift) | ✅ fixed 2026-07-24 | Crawford 2017 (LH-anchored ovulation→menses ≈14); firstHigh-anchored 12 was mislocating the ovulation marker ~2d late; `analyze.test.js` V41. Period prediction unaffected |
| Per-user luteal estimate over flat literal | ✅ | Henry 2024 (median within-woman variance 3.0, i.e. SD ≈1.7 d; corrected 2026-12-23) |
| `[9,17]`/`[6,17]` clamp bounds split (prediction vs. classification) | ✅ implemented 2026-07-23 | `personalLuteal` (`[9,17]`, prediction) vs. `classificationLuteal()`/`avgLuteal` (`[6,17]`, classification/insight) in `engine.js`; 6-floor unreachable in practice per collection-filter caveat above |
| Sample-size gate on personalLuteal (`n<3` → population default; `n≥3` → shrunk toward it, `k≈1.15`) | ⚠️ gate ✅; the derivation of `k` was wrong (2026-12-23, provenance §AK) | `MIN_LUTEAL_OBS_FOR_PERSONALIZATION`/`shrunkPersonalLuteal()` in `engine.js` |
| `possible-short-luteal-pattern` note (`avgLuteal<=8`, `n>=3`) | ✅ implemented 2026-07-23 | `engine.js`; UI copy in `components.jsx`/`tabs/Insights.jsx` NOT YET clinician-reviewed |
| Bleed classifier: no flat duration cutoff | ✅ | FIGO 2018: ≤8 days, no lower limit; PCOS breakthrough pattern variability |
| Ovulation-anchored spotting path | ✅ | ~8% of cycles, mid-cycle timing (Cleveland Clinic, Helloclue) |
| Luteal-anchored period path | ✅ | Sensiplan's own menstruation-timing rule |
| `±3d` / `±2d` tolerances (mensesTol tightened from ±4d 2026-07-29) | ⚠️ | Plausible range, not directly literature-pinned as an exact tolerance number, but mensesTol now has converging support: the 2026-07-26 oracle sweep (±3 avoids all false positives on synthetic cohort, ±4 didn't) plus Sensiplan's 3-over-6 confirmation-lag reasoning (≤3d). An earlier pass also cited "the ASRM LPD framework" here; checked against the actual 2021 ASRM committee opinion and removed 2026-07-29 same day — it defines LPD by whole luteal-phase length (≤10d), not spotting duration, and is itself skeptical LPD is a valid diagnostic entity. ovulTol=2 unchanged, confirmed above the minimum needed (±1 breaks detection entirely). See §3. |
| `PRECURSOR_LOOKAHEAD` (=3, premenstrual-precursor deferral, added 2026-07-29) | ❌ | Hand-tuned, not literature-pinned as an exact day-count. Swept 2026-07-29 (`precursorLookahead` knob, `bleedPrecursor` oracle cohort): boundary at value 1→2, current value 3 sits safely inside the accurate range. Existence/rough-scale support (not the number 3 specifically) from Heitmann et al. 2014 (premenstrual spotting ≥2 days associated with confirmed endometriosis) and general FAM literature placing premenstrual spotting onset 1–7 days before true flow. See §3. |
| Color excluded as a tracked field | ✅ | Mucus texture > color in fertility-awareness methods; blood color is largely proxy |
| Intensity = mean not max | ✅ | FIGO cumulative volume; PBAC; Dasharathy 2012 early-peak pattern |
| Decaying cycleStage prior, not permanent label | ✅ | Natural Cycles / Clue precedent; concept-drift literature |
| `isHighlyIrregular` cycle-length band (`[24,38]` adult / `[21,45]` adolescent) | ✅ fixed 2026-07-23 | FIGO (adult) / ACOG-AAP (adolescent), matching `IRREGULAR_CYCLE_GUIDE` and `generateYearMedicalBrief` |
| `isHighlyIrregular` variability trigger (was `std>7`, now `range>7`/`9`) | ✅ statistic + threshold FIGO-cited; ⚠️ IQR-filtering is a documented deviation | FIGO 2018 defines regularity by longest−shortest RANGE (≤7 adult / ≤9 adolescent), not SD; `std>7` was wrong statistic + far too permissive. Range computed on IQR-**filtered** last-12 = FIGO-*inspired* not conformant (FIGO uses raw); deviation persists at n=12, under-flags isolated outliers, catches genuine drift. V43 flagged / V19 not |
| Confidence score math, dominance/buffer multipliers | ❌ (has internal design logic, no external validation) | Rationale visible in code comments (§7); no cited source for the exact numbers |
| DRSP-style premenstrual windows | ⚠️→✅ window boundaries fixed 2026-07-24 | Premenstrual window now anchored per-cycle to the user's own measured luteal phase (`firstHigh`), not a fixed 7-day slab; `analyze.test.js` V40. Two-bucket verdict (not full item-level DRSP) still an approximation |
| DRSP/C-PASS item-level scoring (24-item capture, 4 dimensions, phase 5 aggregation) | ✅ instrument itself; ⚠️/❌ 4 documented deviations, see §13 | Endicott 2006 (DRSP); Eisenlohr-Moul 2016 (C-PASS). Deviations: `premB`=+1 (defensible), luteal-anchored `premA` (defensible, ours), overlap clamp (engineering), 5-of-7 gate incl. variable-width scaling (❌ unsourced, both layers) |
| Content guides (irregular-cycle, pain, TSS, OTC, symptom clusters) | ✅ | Each sourced individually, clinician-reviewed; not yet wired into engine math |
| Reproductive-coercion safety copy | Not built | Deliberately withheld pending specialist review |
| `CONTRACEPTION_RECAL` (shortActing/larc/injectable cycle+day windows) | ⚠️ | Girum & Wasie 2018 gives median timelines, not the exact bucket boundaries; see §14 |
| `INJECTABLE_LAPSE_DAYS`=112 | ⚠️ | Reasoned buffer past a real 91-day re-dosing interval, not itself literature-derived; see §14 |
| `rawIntervals` post-stop history exclusion — shortActing/larc (1 interval) | ✅ | Natural Cycles n=14,000+ real-data analysis: cycle length/ovulation normalize by cycle 2 for these methods; see §14 |
| `rawIntervals` post-stop history exclusion — injectable (reuses `CONTRACEPTION_RECAL.injectable`) | ⚠️ | No equivalent cohort study for DMPA; inference from the general 18-month irregularity literature, see §14 |
| `EC_EFFECT_WINDOW_DAYS`=7 | ❌ (since 2026-12-23 only a floor: confidence stays low until her next period, provenance §AK) | One conservative window covering two different mechanisms, neither individually pinned to 7; see §14 |
| `MISSED_DOSE_WINDOW_DAYS`=7 | ✅ | Direct match to CDC US SPR's 7-day backup-contraception guidance; see §14 |
| `INJECTABLE_LATE_THRESHOLD_DAYS`=105 (added 2026-08-06) | ✅ | CDC US SPR 2024's exact late-injection grace-period figure, verified against the primary source directly; see §14 |
| `PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS`=7 (early-signal threshold) | ✅ | Literal STRAW+10 early-transition criterion (Harlow 2012); see §15 |
| `PERIMENOPAUSE_QUALIFYING_PAIRS`=2 (early-signal recurrence bar) | ✅ | CORRECTED 2026-09-04 — this is STRAW+10's own recurrence requirement for stage -2 ("persistence... defined as recurrence within 10 cycles"), not a borrowed judgment call. The window it's checked over (`rawIntervals.slice(-6)`, 6 intervals) IS unsourced — STRAW+10's own window is 10 cycles; see §15 |
| `PERIMENOPAUSE_AMENORRHEA_DAYS`=60 (late-signal threshold) | ✅ | Literal STRAW+10 late-transition criterion (Harlow 2012); see §15 |
| Late-signal 2-consecutive-cycle recurrence requirement | ⚠️ | A Dashtaan design choice, not from STRAW+10 directly — STRAW+10 describes a stage, not a real-time detection rule; see §15 |
| `perimenopauseEarlySignal`/`perimenopauseLateSignal` confounder gate (reused suppression flags) | ⚠️ | Closes the exact gap the 2026-07-30 deferral named; not independently validated as a SUFFICIENT confounder list (e.g. thyroid conditions, eating disorders not covered); see §15 |
| No-real-flow reason refinement (pure spotting-tier runs can now reach ovulation-anchored / fertile-signal / premenstrual-precursor) | ✅ fixed 2026-08-17 | Classification unchanged, reason only; restored `spottingPatternNote`'s Heitmann-2014 detection for spotting-tier loggers, previously invisible to it; `analyze.test.js` V142–V147; see §3 |
| Priority 5 "unexplained spotting" reachability | ✅ fixed 2026-08-17 (was dead code, had never fired for any user) | Exclusion set enumerated every assignable spotting reason; the naive one-line fix was measured first and rejected — it fired on benign day-14 ovulation spotting as readily as on erratic bleeding; `test/doctor-questions-imb.test.js`; see §3b |
| Priority 5 coverage gate (≥1 confirmed thermal shift) + contraception/adolescent suppressions | ✅ posture, ⚠️ documented under-capture | Matches `ovulationPatternNote`'s existing honest-silence gating; no-BBT users with erratic bleeding get nothing, accepted over a majority-false-alarm alternative; see §3b |
