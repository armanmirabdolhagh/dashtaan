# Menstrual/gynecological science references

> **Scope.** This file answers *what does the literature say?*, with primary sources by clinical
> topic. `ENGINE_SCIENCE_EXPLAINER.md` answers *is the engine's logic defensible?* A new citation
> goes here; a new verdict goes there.
>
> A **13.3-day** population luteal length quoted without a measurement anchor must not override the
> anchor-matched 11.8/12 reasoning in the "Luteal phase length variability" 2026-07-22 addendum below.

Compiled during the bleed-classifier audit. Reference this before making other clinical/cycle-
related claims in this app — it's cheaper to check here first than to re-search each time. Add to
this file as new claims get researched; don't let it go stale.

## Normal bleeding parameters (the actual clinical standard)

FIGO System 1 (the gynecological standard for describing menstrual bleeding, 2018 revision):
normal cycle frequency 24–38 days, normal bleeding duration **≤8 days, with no lower limit stated**,
and normal volume is what **she** describes as normal (shortest-to-longest variation ≤7–9 days by age).
Abnormal: cycle <24 or >38 days, bleeding >8 days, or a volume she reports as heavy.
**Corrected 2026-12-22:** this entry said "2–7 days" and "5–80mL". Those are older figures, not the 2018
revision's ([Merck Manual's table of it](https://www.merckmanuals.com/professional/multimedia/table/normal-menstrual-parameters),
which still lists <80 mL as a reference value but judges volume clinically by her description).

**Why this matters for Dashtaan:** any duration-based spotting/period cutoff we hardcode should be
checked against this range — FIGO sets no minimum length, so a flat "≤2 days = spotting" rule has
no FIGO support. Confirmed by testing: this misclassifies real short
periods (common in teens, on hormonal contraception, some PCOS presentations).

- [FIGO Systems 1 and 2 — PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC10952771/)
- [The two FIGO systems (2018 revision) — Wiley/IJGO](https://obgyn.onlinelibrary.wiley.com/doi/10.1002/ijgo.12666)
- [Abnormal Uterine Bleeding — StatPearls, NCBI](https://www.ncbi.nlm.nih.gov/books/NBK532913/)

## Period "intensity"/heaviness — a cumulative/rate property, never the single heaviest day

Clinically, menstrual heaviness is defined over the WHOLE period, not one day: measured blood
loss (>80mL, the older research threshold for heavy) is a total summed across the period, and the validated self-report instrument,
the Pictorial Blood Loss Assessment Chart (PBAC), scores every product on every day and **adds
them up** (period total ≥100 ≈ >80mL / HMB). No clinical method characterizes a period by its
worst single day. Flow also naturally peaks in the first ~3 days then tapers, so a period heavy
on day 1–2 and light afterward is the *normal shape* of a period, not a heavy period.

**Why this matters for Dashtaan:** the Insights «شدت قاعدگی» chip must NOT take the max flow tier
across the period — that inflates a normal early-peak period into «شدید». Since طول قاعدگی
(duration) is shown separately, «شدت» is the per-day flow character → use the **mean of logged
tiers, rounded** (uses every day, robust to one outlier day), not the max. Fixed 2026-07-15
(was `sort by FLOW_LEVEL desc` = max). Averaging ordinal tiers is a display heuristic, not a
volume claim — no mL threshold invented.

- [FIGO Systems 1 and 2 — PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC10952771/)
- [Dasharathy et al. 2012, menstrual bleeding patterns (heavier first 3 days) — Am J Epidemiol](https://pubmed.ncbi.nlm.nih.gov/22791739/)
- PBAC validation set — PubMed PMIDs 10740326, 32041594, 30134884 (search: "pictorial blood loss assessment chart validation")

## Ovulation/mid-cycle spotting

Benign, documented in ~8% of cycles. Occurs ~12–14 days before the *next* period — in a standard
28-day cycle that's around cycle-day 14, i.e. **mid-cycle**, not shortly after the last period.
Usually lasts 1–2 days and is very light.

**Why this matters:** any classifier that only looks for spotting shortly *after* the last period
start (a "gap<N days" rule) will systematically miss this — the single most common real-world
form of non-menstrual bleeding. Verified in this app's engine: a single light day at cycle-day 14
was misclassified as a new period.

- [Spotting During Ovulation — Cleveland Clinic](https://health.clevelandclinic.org/spotting-during-ovulation)
- [Ovulation bleeding and ovulation spotting — Helloclue](https://helloclue.com/articles/cycle-a-z/ovulation-bleeding-what-it-is-how-to-know-if-youre-experiencing-it)

## PCOS / anovulatory breakthrough bleeding

Mechanism: chronic anovulation → unopposed estrogen → endometrium keeps thickening without a
progesterone-triggered organized shed → lining eventually breaks down unevenly. Documented
patterns: **either** light/intermittent spotting at unpredictable intervals **or** prolonged
irregular flow lasting many days — NOT reliably brief. Duration alone (e.g. "≤2 days = spotting")
does not reliably distinguish this from a real period; a genuinely light PCOS breakthrough episode
can run 3–4+ days.

Bleeding patterns worth flagging to a clinician (not just tracking): daily spotting for weeks,
soaking a pad hourly for hours, or bleeding after 6+ months of amenorrhea — these suggest
endometrial hyperplasia or other complications needing evaluation, not just tracking.

- [Abnormal (Dysfunctional) Uterine Bleeding: Pathophysiology — Medscape](https://emedicine.medscape.com/article/257007-overview)
- [Abnormal Uterine Bleeding: a Focus on PCOS — Hickey et al., Women's Health](https://journals.sagepub.com/doi/10.2217/WHE.09.20)

## Bleeding/discharge color (evaluated for a "new tracked field" proposal, not currently tracked)

**Blood color:** bright red = fresh/fast-moving blood; brown/black = older, oxidized blood that
moved slowly — most common at the start/tail of a period and during intermenstrual spotting. Real
signal, but it's largely a proxy for what intensity + duration + cycle-timing already capture, so
low marginal value as a *new required field* once those are used properly in classification.

**Discharge/mucus color:** fertility-awareness methods (Billings, Creighton, Sensiplan) treat
mucus **texture** (dry/sticky/creamy/egg-white — already tracked in Dashtaan via `MUCUS_TYPES`) as
the primary fertility signal. Color is explicitly secondary and varies more between individuals.
Discharge color's actual clinical use is flagging infection (yellow/green/gray), which is a
different feature with a different purpose than cycle prediction.

**Decision made (see the bleed-classifier redesign spec):** don't add bleeding-color or discharge-
color as new tracked fields in this round. Reuse mucus texture + LH (already collected) instead.

- [Period blood color — Helloclue](https://helloclue.com/articles/cycle-a-z/period-blood-color-brown-black-dark-does-it-matter)
- [Period blood chart — Medical News Today](https://www.medicalnewstoday.com/articles/324848)
- [Cervical Mucus: Chart, Stages, Tracking & Fertility — Cleveland Clinic](https://my.clevelandclinic.org/health/body/21957-cervical-mucus)

## Clinical framework to build on: Sensiplan (symptothermal method)

Already partially implemented in this codebase (`detectThermalShift`'s 3-over-6 BBT rule). Its
own rule for distinguishing real menstruation from other bleeding: true menstruation is expected
**~12–16 days after a confirmed thermal shift** (the luteal phase) — anchored to the user's own
confirmed ovulation, not a flat calendar gap from the last period. This is the basis for the
"ovulation-anchored classification" design in the bleed-classifier redesign spec.

**The rule and its two exceptions, re-checked 2026-12-22:**
- **Standard:** three readings above the highest of the previous six, the third ≥0.2 °C above it.
- **Exception 1 (slow rise):** the third is above the line but <0.2 °C, so wait for a fourth. It only has to be above
  the line.
- **Exception 2 (dip):** the **2nd or 3rd** reading falls to or below the line. Ignore it and wait for a fourth, which
  **must be ≥0.2 °C** above the line. A dip on the 4th reading is not covered by any exception.
- The two exceptions may not be combined.

`detectThermalShift` follows Exception 2 exactly since 2026-12-22 (`ENGINE_SCIENCE_EXPLAINER.md` §1).
⚠️ The full official manual was not read. These sources agree with each other and with a search extract of the
Sensiplan workbook.

- [How trackle evaluates (page read 2026-12-22)](https://trackle.info/blogs/about-trackle/symptothermal-evaluation/)
- [Tempdrop: where to place a cover line (search extract)](https://help.tempdrop.com/article/135-place-a-cover-line)
- [Sensiplan official FAQ](https://www.sensiplan.de/en/faqs)

## Industry benchmarking (how major apps handle the "onboarding label vs. observed data" problem)

Neither app treats an onboarding self-report as permanent — both treat it as a starting point
that real data overrides:

- **Natural Cycles** (FDA-cleared, most publicly documented): individualized per-user algorithm
  based on temperature/LH/period data; takes ~3 cycles to "learn" a user; keeps adapting as more
  data comes in; for genuinely irregular users it gives more low-confidence ("red") days rather
  than a falsely tight prediction.
- **Clue**: predictions from a rolling window — last 12 cycles, heavier weight on the last 6 (same
  shape as Dashtaan's existing exponential recency weighting). Also gives users a manual override
  to exclude/"hide" an atypical cycle from the average, and an explicit "turn off predictions" mode
  for cycles too irregular to predict honestly.

Neither company publishes source code — this is from public help docs/research pages, not code
inspection.

- [Natural Cycles vs. calendar-based methods](https://www.naturalcycles.com/research-library/how-does-natural-cycles-compare-to-calendar-based-methods)
- [How long for Natural Cycles to learn your cycle](https://help.naturalcycles.com/hc/en-us/articles/360003313193-How-long-will-it-take-for-the-algorithm-to-get-to-know-my-cycle)
- [How Clue calculates predictions/averages](https://support.helloclue.com/hc/en-us/articles/214434406-How-are-my-predictions-and-averages-calculated)
- [Clue: turning off predictions for irregular cycles](https://helloclue.com/articles/about-clue/new-in-clue-turning-off-predictions-for-irregular-cycles)

## Statistical framing for "regular user becomes irregular" (concept drift)

The general problem — a model shouldn't stay anchored to a stale label once the underlying pattern
changes — is a known statistics problem (concept drift / change-point detection). CUSUM and formal
change-point models are the rigorous version; Dashtaan's existing exponential recency weighting on
recent cycle intervals is a lightweight, already-implemented approximation of the same idea (old
data naturally fades without needing new infrastructure).

One directly relevant academic paper models exactly this in real menstrual-cycle data (approach of
menopause: cycles measurably change, modeled as a formal change point rather than a fixed lifetime
label) — same shape of problem as "onboarding said regular, reality became irregular."

A 2025 Bayesian hierarchical model for self-tracked app cycle data (SkipTrack) is the current
academic state of the art for this class of problem — noted for completeness, but **not
recommended for Dashtaan**: its statistical power comes from pooling priors across a large user
cohort, which is architecturally impossible for an on-device, no-accounts, no-network app by
design. Don't chase this as inspiration; Sensiplan (single-subject, self-contained) is the
applicable reference, not population-scale ML.

- [Modeling Menstrual Cycle Length Near Menopause via Hierarchical Change Point Models — PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979630/)
- [SkipTrack: Bayesian Hierarchical Model for Self-tracked Cycle Data — arXiv](https://arxiv.org/abs/2508.05845)

## Luteal phase length variability (relevant to `lutealSD`, the `±4d` expected-menses tolerance, and the `personalLuteal` `[9,17]` clamp)

Population mean luteal-phase SD across studies is ~1.4 days, but that's *between* women — the more
relevant number for a per-user classifier is **within-woman** variability: a 2024 prospective study
(53 women, ~694 cycles, all pre-screened as having normal cycles) found a median *within-woman*
luteal-phase variability of **3.0 days**, and explicitly found the luteal phase is *not* fixed at
13–14 days as classically assumed — even in healthy, "normal" women. Classic threshold: a
Quantitative Basal Temperature luteal phase **<10 days is "short luteal phase"**, a recognized
(if contested) fertility-relevant abnormality.

**Why this matters for Dashtaan:** this is direct support for `lutealSD`'s premise (a per-user SD
estimate is more defensible than a flat literal) and for keeping the `±4d` expected-menses
tolerance in that neighborhood — 3 days of median real within-woman swing means a *tighter* window
would false-flag normal variation, and a much looser one would blur real classification boundaries.
It does **not** validate the specific `×1.5` SD buffer multiplier or the `[9,17]` clamp bounds
against literature — those remain hand-tuned. The `<10 day` short-luteal-phase threshold could be
a useful sanity floor for `personalLuteal` if it's ever revisited.

### 2026-07-22 addendum — dedicated primary-source research commissioned on this exact clamp

A focused research report ("Luteal Phase Length Estimation for a BBT-Based Cycle-Tracking App")
went deeper than the
2024 study above and changes two of the conclusions:

- **The app's population reference should be ~11.8 days (BBT/Sensiplan-anchored, Mitake 2023,
  >80,000 women), not 14.** The reason: the app measured `shiftConfirmedOn → next period start`
  *at the time this report was commissioned* (it now measures from `firstHigh` — see the status
  note at the end of this addendum), and BBT confirmation under the 3-over-6 rule lands
  **1–3 days after true ovulation**
  (Leader 1985; Ecochard 2001/2022 — the sharp confirmatory shift is post-ovulatory even though a
  slow rise can begin 2–3 days pre-ovulation). LH/OPK-anchored cohorts (Crawford 2017, mean 14d)
  count from the day of ovulation itself, ~2–3 days earlier than the app's anchor — so 14 days is
  the wrong population reference for what this codebase actually computes. This directly confirms
  the calibration concern noted above: the `[9,17]` clamp appears to have been chosen against the
  textbook 14-day figure, not the ~11.8-day figure that matches the app's own measurement
  convention.
- **The lower bound deserves more scrutiny than "hand-tuned but plausible."** Genuine ovulatory
  luteal phases as short as 3 days occur (Henry 2024, range 3.0–16.0d, 694 cycles/53 women); given
  the app's ~1–3 day low bias, a measured gap of exactly 9 could correspond to a true luteal phase
  of ~10–12 — i.e., current values *just above* the clamp floor may already be getting silently
  pulled up from genuinely shorter (but real) measurements, not just protecting against noise.
  Report's recommendation: keep 9–17 as the **prediction** clamp (avoids absurd predictions from a
  mis-detected shift) but don't use the same clamp for **classification/insight** purposes —
  there, allow measured values down to ~6 and treat very short values as probable false-shift or
  anovulation signal rather than forcing them to 9.
- **Anovulatory bleeding is common enough to matter for the classifier directly.** Prospective
  multi-cycle cohorts put per-cycle anovulation at ~2.6–5% (Henry 2024, Najmabadi 2020); a
  single-sample population study (HUNT3, older cohort, mean age 41.7) found up to 37% — an
  upper-bound estimate, not representative of a general/younger user base, but the point stands:
  `bleedEpisodes`' `flow` fallback (no confirmed shift, doesn't match personal baseline either →
  period) has no path to represent "this was a real bleed but there's genuine reason to think it
  wasn't preceded by ovulation." Not necessarily a fix needed now, but worth having on record.
- **Personalization gating should require multiple confirmed cycles, with shrinkage — not a
  single observation.** Oral BBT shift-detection sensitivity is only 0.23 against an LH reference
  (Zhu 2021, 193 cycles/57 women) — most genuinely ovulatory cycles produce no confirmable shift at
  all from single-point oral readings. Report's recommendation: use the population default until
  ≥3 confirmed-shift cycles; from 3–6, shrink the personal mean toward ~11.8 days rather than using
  a raw per-user mean (weight `n/(n+k)`). **Implemented 2026-07-22**, with one correction to the
  report's own `k`: the report suggested k≈4 as a generic default, but the principled derivation is
  `k = σ²_within / σ²_between` — using this addendum's own cited within-woman SD (~3.0d, Henry 2024
  range) and a between-woman SD estimate of ~2.8d, that's `k ≈ (3.0/2.8)² ≈ 1.148`, not 4. A larger
  k shrinks harder toward the population default for the same n, so the generic 4 would have
  under-personalized relative to what the variance structure actually supports. `engine.js`'s
  `MIN_LUTEAL_OBS_FOR_PERSONALIZATION=3` and `LUTEAL_SHRINKAGE_K=(3.0*3.0)/(2.8*2.8)` implement this;
  🔴 **Correction 2026-12-23: that derivation misreads both inputs.** Henry 2024's 3.0 is the median
  within-woman **variance** (SD ≈1.7 days), not an SD, and Najmabadi's 2.8 is the SD over all cycles, so
  it already contains within-woman variation. The code's value is unchanged until a statistician sets
  one; see the constants provenance record (§AK).
  `shrunkPersonalLuteal()` applies `median(obs)` (not mean — the report's own recommendation, and
  more robust to the occasional false-shift outlier) at weight `n/(n+k)` once the gate is cleared,
  else falls back to `POP_LUTEAL_DEFAULT` (12) untouched. `personalLutealRaw` (new return field)
  keeps carrying the true unshrunk/ungated median regardless, so the raw distribution stays
  inspectable for a future revision of `k` or the gate threshold. Test coverage: `analyze.test.js`
  V9 (n=1, below gate, falls back to default) and V37 (n=3, gate cleared, shrinkage visibly pulls a
  raw median of 10 to a reported 11 — neither the raw value nor the population default, so the test
  can't pass by the shrinkage being a no-op). Not yet revisited: trusting a raw (unshrunk) personal
  mean past ~6 confirmed cycles, which the report also recommended but which the current code has
  no separate threshold for — past the n=3 gate, shrinkage keeps applying indefinitely as n grows
  (correctly converging weight→1, so this is likely fine, but hasn't been explicitly verified against
  the report's own n=6 recommendation).
- Also confirmed by this research, not new but worth restating: **absence of a confirmed shift
  must never be read as evidence of anovulation** (NPV only ~11% per Zhu 2021) — this matches
  `ovulationPatternNote`'s existing caveat above, just with a harder number behind it.

**Status as of 2026-07-22:** the `firstHigh` anchor fix (first bullet above) and the personalization
gate + shrinkage (fourth bullet above) are both **implemented** in `engine.js` and covered by
`analyze.test.js` (V8/V9/V14/V20/V37) plus `scripts/backtest-report.cjs`'s two BBT-confirmed
cohorts. The window-inversion bug found while backtesting the anchor fix (unrelated to any of the
above, a pre-existing bug) is also fixed, covered by V36.

**2026-07-23 update — the clamp lower-bound split (second bullet above) is now implemented,
exactly as the report recommended:** `personalLuteal` keeps `[9,17]` for prediction
(`nextStart`/`floorE`/`tightEarliest`); a new `classificationLuteal()` helper in `engine.js`
produces a separately-clamped `[6,17]` value for classification/insight uses (the bleed
classifier's luteal-anchored anchor, and the displayed `avgLuteal` stat) — this was implemented
directly, not gated on a further clinician-review pass, since it only ever *widens* what's shown
(a genuinely-measured short value is no longer forced up to 9), never narrows or changes what
counts as a "period." **A real caveat surfaced while implementing:** the report's informal "~6"
floor recommendation and this file's own mean−2SD calculation (11.8−2×2.8=6.2) both describe a
value that turns out to be unreachable given the *existing* `lutealObsFrom` collection filter
(`[7,20]`, pre-dates this fix, not part of the report's scope) — any raw luteal observation is
already required to be `>=7` before it's even added to the sample, and `shrunkPersonalLuteal()`'s
shrinkage toward `POP_LUTEAL_DEFAULT=12` can only pull an estimate up from that sample's median,
never below it. So `classificationLuteal`'s real output floor in practice is ~7, not 6 — the 6 in
the code is a defensive clamp that never actually binds. The genuinely new information the split
exposes is the 7–8 day zone (previously invisible, silently rounded up to 9 by the single clamp).
A companion `ovulationPatternNote` value, `'possible-short-luteal-pattern'`, was added alongside
the split and gates on this classification value; it was first written with the same `<=6`
threshold and for the same reason, caught while writing its tests, and corrected to `<=8` the same
day, before shipping. Test-covered: `analyze.test.js` V38 (7-day measured luteal → `personalLuteal`
stays 9 but `avgLuteal`=8, note fires) and V39 (8-day measured luteal → both land on 9, note
correctly doesn't fire). The anovulatory-bleeding classifier gap (third bullet above) is
still recorded but not scheduled. The new UI copy for `possible-short-luteal-pattern`
(`components.jsx`'s `buildDoctorQuestions`, `tabs/Insights.jsx`'s pattern-note card) is NOT YET
clinician-reviewed — see AGENTS.md's clinical-copy rule. This addendum should eventually be folded
into the main entry above rather than left as a separate dated note, but is kept separate for now
so the "what changed and why" provenance stays intact.

**2026-07-24 update — the sub-7-day blind spot flagged here is now addressed, but NOT by widening
the filter.** This note previously ended by flagging that true sub-7-day luteal measurements are
invisible to `lutealObsFrom`'s `[7,20]` collection filter, so neither side of the clamp split can
see them. That is still true of the *estimator*, deliberately: at oral-BBT sensitivity ~0.23 a
measured 4–6 day high phase is far more likely a mis-detected shift than a real 4–6 day luteal
phase, so widening the floor would feed noise into the app's highest-liability feature. (The
comparison tier — Proov/Inito/Mira — detect short luteal phases with PdG/progesterone, never with
temperature length, precisely because BBT can't resolve it.) The fix instead keeps the filter and
adds a **separate, non-estimator counter**: confirmed-shift, ≥80%-covered cycles with a
`firstHigh→menses` interval `<7` increment a `shortHigh` tally that never reaches
`median()`/shrinkage, and `≥3` of them fire a third `ovulationPatternNote` value,
`'possible-very-short-highphase'`, whose copy points at a mid-luteal progesterone blood test.
Test-covered by `analyze.test.js` V42. Its UI copy is also NOT YET clinician-reviewed.

**Status of this addendum's recommendations, as of 2026-07-24 — all implemented:** `firstHigh`
anchor (V8/V9/V14/V20), `POP_LUTEAL_DEFAULT` 14→12, the ≥3-observation gate + `k≈1.148` shrinkage
(V37), the `[9,17]`/`[6,17]` clamp split (V38/V39), and the sub-7 counter above (V42). **Still
open:** whether a raw/unshrunk personal mean should be trusted past ~6 confirmed cycles, and the
anovulatory-bleeding classifier gap.

**2026-07-29 update — a citation-accuracy correction, prompted by a mistaken use of the ASRM entry
above.** While tightening the bleed classifier's `mensesTol` (engine.js's `nearExpectedMenses`,
±4d→±3d), an early pass cited "the ASRM's luteal-phase-deficiency framework" as supporting evidence
for the *specific 3-day spotting tolerance*. That doesn't hold up against the ASRM entry already in
this file two paragraphs above: ASRM's ≤10-day LPD threshold measures the WHOLE luteal-phase length
(ovulation/thermal-shift to menses), not a count of premenstrual spotting days, and the committee
opinion is explicit that no reproducible LPD diagnostic standard exists and current evidence doesn't
support LPD as an independently significant clinical entity. It is not a source for a spotting-
duration tolerance at all — removed from `engine.js`'s comment and this file's other affected docs
the same day rather than left standing. (The ≤10-day figure remains genuinely relevant to
`classificationLuteal`'s ≤8-day floor / `possible-short-luteal-pattern` — a real, separate, still-
open question about whether that threshold should move toward 10 — just not to `mensesTol`.)

The actual, correct support for `mensesTol=3` is the oracle-sweep boundary measurement (`±3` gives
100% classification accuracy on the synthetic near-menses cohort, `±4` gave 50%; see
`ENGINE_SCIENCE_EXPLAINER.md` §3) plus the Sensiplan 3-over-6 confirmation-lag reasoning (three
consecutive elevated readings are needed to CONFIRM a thermal shift, so the confirmed-shift anchor
already trails true ovulation by up to 3 days) — both already correctly cited elsewhere and
unaffected by this correction.

**Same day — a related, genuinely new citation:** Heitmann et al. 2014, *American Journal of
Obstetrics and Gynecology* — "Premenstrual spotting of ≥2 days is strongly associated with
histologically confirmed endometriosis in women with infertility" (n=80 infertility-clinic women
with >2 days of premenstrual spotting; 89% had confirmed endometriosis). This is real support for a
different claim than the ASRM one above: premenstrual spotting is a genuine, sometimes clinically
significant pattern in its own right, not just classifier noise to be smoothed over. Used to ground
the new `premenstrual-precursor` bleed-classification reason (engine.js's `classifyRuns`, a run near
`expectedMenses` defers to spotting if a subsequent run with real flow follows within
`PRECURSOR_LOOKAHEAD` days) — see `ENGINE_SCIENCE_EXPLAINER.md` §3's 2026-07-29 entry. Also flags a
deliberately-deferred idea, not yet built: a dedicated "recurring ≥2-day premenstrual spotting"
pattern note (parallel to `possible-short-luteal-pattern`) is directly supportable by this
citation. It was built as `spottingPatternNote`; see the base-rate caveat immediately below.

⚠️ **BASE-RATE CAVEAT added 2026-09-04:** the 89% figure above
is a **post-test probability inside Heitmann's own cohort** — 80 women already undergoing surgery,
infertility in all but 3, ~56% baseline endometriosis prevalence in the whole cohort (34/38 with
≥2-day spotting had endometriosis; so did 11/42, 26%, *without* it). Back-computing Heitmann's own
sensitivity/specificity (0.76/0.89, LR+ ≈6.6) and applying them to a general population gives roughly
**42% post-test probability at a 10% prevalence baseline and ~26% at 5%** (a plausible ceiling for an
asymptomatic app-using population) — and that still assumes the sensitivity/specificity transport out
of a surgical cohort, which they generally do not (spectrum bias runs the real number lower still).
**"89%" should never be quoted to a Dashtaan user or used to justify a UI probability claim** — it
describes Heitmann's surgical cohort, not this app's population. This is the same base-rate error
`clinicalCoOccurrence`'s own comment in `engine.js` names as the reason the Bayesian expert system was
deleted (symptomatic-cohort priors applied to an asymptomatic logging population); `spottingPatternNote`
survives that comparison only because its copy reports recurrence and routes to a clinician rather
than asserting a probability or naming a condition — the citation was doing work it can't support, the
detector itself was not. `engine.js`'s `spottingPatternNote` comment carries the same correction
verbatim as of the same date.

**One more thing this collapses into a single honest note:** the citation above had been doing double
duty for two different numbers, both written as "≥2." Heitmann's ≥2 is **days of spotting within one
cycle** — the threshold the study actually measured. `spottingPatternNote`'s own separate recurrence
bar (≥2 **qualifying cycles**, i.e. the pattern repeating cycle over cycle before the note fires at
all) is a different ≥2, borrowed from `hotFlashNote`'s unrelated recurrence bar for consistency, not
derived from Heitmann at all — `engine.js`'s own comment already marks it ❌ not literature-pinned for
that specific claim. The two 2s look like one citation chain (Heitmann → "≥2" → the cross-cycle
requirement) but are two independent, differently-sourced numbers that happen to share a digit; this
paragraph is that chain collapsed into the one note that says so plainly, so a future reader does not
read the cross-cycle bar as Heitmann-supported.

- [Prospective 1-year assessment of within-woman variability of follicular and luteal phase lengths — PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC11532606/)
- [Same study, Human Reproduction (Oxford Academic)](https://academic.oup.com/humrep/article/39/11/2565/7775370)
- [Normal variation in luteal phase length: identification of the short luteal phase — PubMed](https://pubmed.ncbi.nlm.nih.gov/6743610/?dopt=Abstract)
- Mitake et al. 2023, Reproductive Medicine and Biology — PMC10182386 (>80,000 women, Sensiplan
  high-temperature-phase mean 11.8d) — the BBT/Sensiplan-anchored population reference this
  addendum recommends adopting.
- Crawford et al. 2017, Fertility and Sterility — PMID 28065408 (1,635 cycles/284 women,
  LH/OPK-anchored mean 14d) — the textbook figure, shown here to be anchor-mismatched with this
  app's measurement convention rather than simply "the right number."
- Zhu et al. 2021, J Med Internet Res 2021;23(6):e20710 (193 cycles/57 women) — oral BBT
  sensitivity 0.23 / specificity 0.70 against urinary LH reference; PPV ~84.8%, NPV ~10.9%.
- ASRM Committee Opinion, "Diagnosis and treatment of luteal phase deficiency," Fertility and
  Sterility 2021;115(6):1416–23 — ≤10-day clinical LPD threshold; explicit that LPD is not proven
  to independently cause infertility/pregnancy loss and no LPD test is proven reliable.
- Duane et al. 2022, PMC9733331 — isolated short luteal phase not associated with miscarriage
  (adjusted IRR 1.01, 95% CI 0.57–1.80); recurrent short LP (all 3 pre-conception cycles) IRR 2.14
  but non-significant (95% CI 0.7–6.55, small n).
- Heitmann et al. 2014, American Journal of Obstetrics and Gynecology — premenstrual spotting of ≥2
  days strongly associated with histologically confirmed endometriosis in women with infertility
  (n=80, 89% had confirmed endometriosis). Used for the `premenstrual-precursor` bleed-classification
  reason added 2026-07-29 — see the addendum above.

## BBT reliability for ovulation/anovulation detection (relevant to `ovulationPatternNote`'s BBT-coverage gate)

BBT is a real but imperfect signal: roughly **20% of cycles that were actually ovulatory show no
detectable BBT shift** (false negatives), while true anovulatory cycles occur in ~10% of cycles in
the general population. The field's own "three-over-six" rule (three consecutive readings ≥0.2°C
above the preceding six) is exactly what `detectThermalShift` already implements. On required data
completeness: one 2025 study treated up to ~21% of cycle days as acceptable to impute/miss (i.e.
~80% coverage as a rough usable floor).

**Updated — the gate now matches this figure.** When this entry was first written, the
`ovulationPatternNote` adherence gate was `0.6×span` (60%), noted here as "more permissive than
that study's imputation ceiling, not obviously wrong, just not literature-matched." It was
subsequently **raised to `0.8×span`** specifically to align with the ~80% floor above, and the
code comment at the gate records the change. Two clarifications worth keeping straight, since an
earlier pass conflated them:

- The `0.8×span` gate belongs to `ovulationPatternNote` only — it decides whether a *completed
  cycle* counts toward the "possible anovulatory pattern" note.
- `detectThermalShift` itself has **no** coverage-percentage gate. Its density requirement is an
  absolute floor of 6 clean readings, which is cited-by-construction rather than hand-tuned: the
  Sensiplan coverline is *defined* as the max of the 6 baseline readings before the rise, so with
  fewer than 6 the 3-over-6 rule is undefined.

**Why this matters:** confirms the underlying problem AGENTS.md already flags — a missing/low-coverage
BBT shift is *expected* in ~1-in-5 genuinely ovulatory cycles, not just anovulatory ones. This is
literature support for **not** conflating "no shift detected" with "anovulation," not a fix for it.

- [Accuracy of Basal Body Temperature for Ovulation Detection — Fertility & Sterility](https://www.fertstert.org/article/S0015-0282(16)42257-0/pdf)
- [Same, PubMed](https://pubmed.ncbi.nlm.nih.gov/1001528/)
- [Optimizing BBT measurement for cycle diagnostics — Frontiers (2025)](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1732233/full)

## DRSP (Daily Record of Severity of Problems) — relevant to the symptom classifier's ported premenstrual windows

DRSP is the validated clinical instrument for PMDD diagnosis, but it is fundamentally an
**individual daily self-report tracked prospectively across ≥2 cycles**, not a population-level
fixed time window. Clinicians require 2+ consecutive cycles of a specific user's own DRSP data
before diagnosing — there is no published "symptom X occurs in luteal days N–M for all users" table
to port a fixed window from.

**Why this matters:** this is a direct blind spot for AGENTS.md's note that "DRSP windows ported to
physical symptoms" are unvalidated — the DRSP methodology's own standard of evidence is per-user,
multi-cycle, prospective tracking, so any fixed/generic window baked into the classifier is, by the
instrument's own design philosophy, not how DRSP is meant to be used. If this classifier is
revisited, the DRSP-aligned fix is architectural (track each user's own recurring-symptom timing
across their logged cycles, the way `symptomPatterns` partly already does) rather than a better
universal constant.

- [DRSP — International Association for Premenstrual Disorders](https://www.iapmd.org/drsp)
- [Daily Record of Severity of Problems (DRSP): Reliability and validity — PubMed](https://pubmed.ncbi.nlm.nih.gov/16172836/)

### 2026-07-28 addendum — item-level DRSP/C-PASS capture and scoring, implemented (phases 1-5)

Adopted claim, not research-only: the above two citations plus C-PASS now back a SHIPPED feature
(`DRSP_ITEM_LEVEL_SPEC.md`), not just the `symptomPatterns` window-timing critique they were
originally added for. Full write-up of what's implemented, and the four documented deviations from
C-PASS as published, is `ENGINE_SCIENCE_EXPLAINER.md` §13 — not duplicated here per this file's own
"add to it; don't duplicate" rule (`AGENTS.md`). Citations, added here for completeness since this
file is where adopted clinical claims are meant to live:

- [Endicott, Harrison & Nee 2006 — the DRSP instrument, reliability/validity — PubMed 16172836](https://pubmed.ncbi.nlm.nih.gov/16172836/) (same citation as above; DRSP is both the window-timing source and the item-level instrument itself)
- [Eisenlohr-Moul et al. 2016 — C-PASS, the scoring algorithm — Am J Psychiatry](https://psychiatryonline.org/doi/10.1176/appi.ajp.2016.15121510)
- [C-PASS cycle-level worksheet (PDF, UNC)](https://www.med.unc.edu/psych/wmd/wp-content/uploads/sites/799/2018/07/CPASSWorksheet.pdf) — the four-dimension per-item rules implemented in `engine.js` follow this worksheet's own definitions
- [IAPMD — what DRSP is and why it matters for PMDD diagnosis and research](https://faq.iapmd.org/en/articles/8232981-what-is-drsp-and-why-is-it-important-for-pmdd-diagnosis-and-research)

**Scope note, matching `DRSP_ITEM_LEVEL_SPEC.md` §2:** these citations back the *instrument and
scoring math* Dashtaan implements. They do not back a PMDD/MRMD diagnosis, which the app deliberately
never emits (C-PASS's own steps 8-10 are out of scope by design) — citing C-PASS here is not a claim
that Dashtaan performs C-PASS's full diagnostic procedure.

## Pain-severity self-check (researched for a proposed «شدت درد پریود» triage, not yet built)

Clinically, dysmenorrhea severity is graded on a 0–10 VAS into three bands: **mild (1–3)** —
tolerable, no activity impairment; **moderate (4–6)** — activity-limiting, needs medication;
**severe (7–10)** — debilitating, needs aggressive management. This maps cleanly onto a 3-tier
self-check UI in the same shape as `DISCHARGE_SELF_CHECK`.

Red flags that separate ordinary primary dysmenorrhea from something needing evaluation (not just
tracking): pain severe enough to prevent work/school/normal activity; pain that doesn't respond to
standard OTC dosing; pain lasting **>3 days** (ordinary primary dysmenorrhea is concentrated in the
first 48h, consistent with the existing `cramps`/`SYMPTOM_CONTEXT` copy); pain accompanied by fever,
vomiting, or heavy bleeding (soaking a pad/tampon hourly); pain occurring **outside** the menstrual
window; pain that starts later in life or suddenly worsens after previously being manageable (a
change-in-pattern signal, not just "pain exists"); irregular cycles persisting >2–3 years after
menarche. These point toward secondary causes (endometriosis, fibroids, adenomyosis, PID, ovarian
cysts) that need medical evaluation rather than self-management.

**Why this matters for Dashtaan:** `SYMPTOM_CONTEXT.cramps` already gestures at some of this
("دردت انقدر شدیده که فعالیت‌های روزمره‌ت رو مختل کرده... خارج از دوران پریود هم ادامه داره") but
as one merged sentence, not a structured tiered self-check the user can actually place themselves
on. A `PAIN_SELF_CHECK` array mirroring `DISCHARGE_SELF_CHECK`'s 3-tier shape (mild/moderate/severe
by VAS-equivalent description, not a number the app can't actually measure) would let a user
self-locate the way the discharge guide already does, and is a good complement to the pain-tracking
UI you already log against (`PainCard`).

- [When to see a doctor for menstrual cramps (dysmenorrhea) — HealthPartners](https://www.healthpartners.com/blog/when-to-see-a-doctor-for-menstrual-cramps/)
- [Painful Periods (Dysmenorrhea): When to See a Doctor — Westside Women's Health](https://www.westsidewomenshealth.com/blog/painful-periods-dysmenorrhea-when-to-see-a-doctor)
- [Clinical Practice Guidelines: Dysmenorrhoea — Royal Children's Hospital Melbourne](https://www.rch.org.au/clinicalguide/guideline_index/Dysmenorrhoea/)
- [Clinical characteristics of endometriosis with and without dysmenorrhea — PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12462631/)

## Toxic shock syndrome (TSS) — fever-during-period red flag (built: `FEVER_TSS_GUIDE`/`FeverTSSGuide`)

⚠️ **This section's own heading is stale** — it says "researched, not yet built", but
`FEVER_TSS_GUIDE` (`content.jsx`) and its `FeverTSSGuide` renderer are shipped and cited elsewhere
in this file (see the EC-section `GuideCard` cross-reference below). **Fact-checked against the CDC
staphylococcal TSS case definition 2026-09-04**: ✅ clinically
accurate, no errors found — sudden high fever, sunburn-like rash, and the other listed red flags all
map onto the CDC criteria (the ~39°C rounding is fine for consumer copy), and menstrual-cup-
associated TSS is correctly included. Same caveat as every other fact-check on AGENTS.md's
clinical-copy list: this confirms the medical content is accurate, not that it has had the
native-speaker/clinician review pass.

TSS is rare but acute and dangerous, historically tampon-associated (S. aureus/S. pyogenes toxin
release), though risk exists at very low baseline rates even with normal tampon use. Onset is
**sudden**, often flu-like at first, then rapidly worsening. Hallmark cluster: **sudden high fever
(≥102°F/~38.9°C)**, a sunburn-like diffuse rash, vomiting or diarrhea, dizziness or fainting/
near-fainting on standing, muscle aches, and feeling generally unwell — occurring while a tampon
(esp. left in >4–8h) or other internal menstrual product is in use. Action on suspicion: remove the
product immediately and seek care right away, not "monitor."

**Why this matters for Dashtaan:** `DISTURBANCES` already tracks `illness` (fever) as a general
confound factor for prediction, but the app has no explainer connecting **fever + period + internal
product use** to this specific, time-sensitive red-flag cluster — a genuine gap, since "I have a
fever during my period" alone (the app's current framing) reads as low-urgency when this particular
combination is not. A short, non-alarmist explainer (this is rare, most fever during a period is
just a cold, but here's the specific cluster that needs immediate care) would fill it — modeled on
how `DISCHARGE_SELF_CHECK`'s top tier reassures first, then flags.

- [Toxic shock syndrome (TSS) — Mayo Clinic](https://www.mayoclinic.org/diseases-conditions/toxic-shock-syndrome/symptoms-causes/syc-20355384)
- [Toxic Shock Syndrome (TSS): Causes, Symptoms & Treatment — Cleveland Clinic](https://my.clevelandclinic.org/health/diseases/15437-toxic-shock-syndrome)
- [Toxic Shock Syndrome — StatPearls, NCBI](https://www.ncbi.nlm.nih.gov/books/NBK459345/)
- [Signs of toxic shock syndrome and how tampons play a role — HealthPartners](https://www.healthpartners.com/blog/toxic-shock-syndrome/)

## OTC pain-relief guidance for dysmenorrhea (researched, not yet built)

NSAIDs (ibuprofen, naproxen) are first-line for period pain — they work by blocking the
prostaglandins that drive uterine contractions, which is mechanistically why they outperform
acetaminophen for cramps specifically. Typical adult OTC dosing: **ibuprofen 400mg every 6–8h**
(some clinical sources allow up to 600mg/dose) as needed, most effective when **started at first
twinge or even 1–2 days before an expected period** rather than waiting for pain to peak;
**naproxen sodium 220mg every 8–12h**. Take with food to reduce GI irritation. Contraindications:
NSAID/aspirin allergy or prior reaction, asthma with aspirin-sensitivity, active or past GI ulcer/
bleeding, significant kidney or liver disease, and caution alongside blood thinners — these people
should ask a clinician rather than self-dose. Stacking multiple different NSAIDs together adds no
benefit and increases side-effect risk. Acetaminophen (500–1000mg/6h) is a fallback for people who
can't take NSAIDs, but is generally less effective specifically for cramping pain.

**Why this matters for Dashtaan:** current copy (`SYMPTOM_CONTEXT.cramps`) just says "مسکن‌های
معمولی" (regular painkillers) with no actual dosing, timing, or contraindication guidance — a real
gap, since correct NSAID *timing* (early, not after pain peaks) is itself a clinically meaningful
lever the app isn't currently telling anyone about. This is medication-dosing content, a materially
higher bar than the app's existing normal/see-doctor copy — needs explicit "این جایگزین توصیه پزشک
نیست" framing and contraindication callouts, and per AGENTS.md's clinical-copy rule, clinician
review before shipping is non-negotiable here specifically (dosing errors are a different risk
class than descriptive symptom copy).

- [Q&A: Dosing Timing of NSAIDs Is Essential for Menstrual Pain — Drug Topics](https://www.drugtopics.com/view/q-a-dosing-timing-of-nsaids-is-essential-for-menstrual-pain)
- [Dysmenorrhea Medication — Medscape](https://emedicine.medscape.com/article/253812-medication)
- [Naproxen Menstrual Pain Relief product monograph](https://pdf.hres.ca/dpd_pm/00078470.PDF)

## PCOS vs. endometriosis symptom clusters (researched, not yet built)

The two conditions are frequently conflated by patients but have distinguishable symptom clusters,
and can co-occur. **Endometriosis** cluster: dysmenorrhea (hallmark), deep pelvic pain, pain during/
after intercourse, painful urination or bowel movements, bloating/distention, bleeding between
periods, urinary urgency/frequency, severe fatigue, and a cyclical pattern of GI symptoms
(constipation/diarrhea alternating with the cycle). **PCOS** cluster: irregular or absent ovulation/
periods, difficulty conceiving, weight fluctuation, hair thinning/loss, oily skin and acne, and
(per one self-report survey) very high rates of fatigue and anxiety alongside the classic signs.
Overlap risk: fatigue appears in both, so fatigue alone isn't discriminating — the cycle-regularity
axis (PCOS) vs. the pain-and-GI axis (endometriosis) is the more useful split for a self-check.

**Why this matters for Dashtaan:** the app already has per-symptom `seeDoctor` copy (cramps, mood,
fatigue, etc. individually) but nothing that helps a user recognize when **several** of their
logged symptoms are clustering into a known pattern worth naming to a doctor — e.g., someone
logging cramps + painful bowel movements + bleeding-between-periods across cycles has a materially
different signal than any one of those alone, but the app currently only ever responds to symptoms
one at a time. This is squarely in `symptomPatterns`' territory (engine.js already detects
premenstrual/recurring patterns) — the missing piece is user-facing copy that names the *cluster*,
not a diagnosis. Framing must stay explicitly "worth mentioning to a doctor," never a diagnostic
claim — these two conditions require imaging/labs/laparoscopy to actually diagnose, which is far
beyond what a symptom-logging app can or should imply.

- [Endometriosis vs. PCOS: Symptoms, Diagnosis, Treatment — Healthline](https://www.healthline.com/health/womens-health/endometriosis-vs-pcos)
- [Do I Have PCOS Or Endo? — Pelvic Rehabilitation Medicine](https://pelvicrehabilitation.com/do-i-have-pcos-or-endometriosis/)
- [Exploring Self-Reported Symptoms for PCOS, Endometriosis, and Fibroids Symptom Checkers — PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11672639/)

## Irregular-cycle definitions (researched for a proposed «راهنمای بی‌نظمی چرخه», not yet built)

Two different normal ranges apply depending on gynecological age, and conflating them would give
teen users a false alarm. **Adults (FIGO, already cited above):** normal cycle frequency 24–38
days. **Adolescents (ACOG/AAP, "menstrual cycle as a vital sign" committee opinion):** 90% of
adolescent cycles fall in **21–45 days**; cycles consistently outside 20–45 days warrant
evaluation (PCOS, eating disorders, thyroid disease, hyperprolactinemia, rarely ovarian
insufficiency); irregularity is expected and normal in the first 1–2 years post-menarche, narrowing
to the adult 21–34 day range by year 3 in 60–80% of adolescents. **Amenorrhea threshold:** >90 days
(3 months) with no period, at any age, warrants evaluation — anovulatory long gaps are common in
adolescence but a 3-month gap is the point literature draws a line at.

**PCOS-specific irregularity thresholds (Rotterdam criteria's oligo/anovulation leg):** cycle length
**>35 days** (oligomenorrhea) or **<21 days**, and/or **<8 cycles/year**, and/or **no period for >6
months** (amenorrhea) are the specific numeric thresholds used in PCOS diagnosis — tighter/different
from the general "irregular" framing and worth citing separately since PCOS is explicitly named in
AGENTS.md as common in this app's target users.

**Why this matters for Dashtaan:** the engine already has an internal `isHighlyIrregular` flag
(engine.js) with no user-facing explainer of what threshold it's using or why, and `cycleStage`
(onboarding self-report of "regular"/"irregular") has no reference point for the user to check
their own self-report against. A guide needs to branch by age context the app doesn't currently
ask for (menarche recency) — simplest honest framing: state the adult 24–38 day FIGO range as the
general reference, note that the first 1–3 years after a first period are expected to be more
irregular, and flag both PCOS-specific thresholds (>35d / <21d / <8 cycles/yr) and the >90-day
amenorrhea threshold as "worth a checkup" regardless of age, rather than trying to silently infer
gynecological age from data the app doesn't collect.

**Status update 2026-07-23/24 — this section header's "not yet built" is out of date, and these
thresholds now govern engine math, not just copy.** `IRREGULAR_CYCLE_GUIDE` shipped in
`content.jsx` (clinician-reviewed 2026-07-18). More importantly, `isHighlyIrregular` itself was
rewired to these exact citations, closing the gap this entry describes:

- **Range band (2026-07-23):** was an unconditional `[21,45]` for every user — which is ACOG/AAP's
  *adolescent* band, silently under-flagging adults. Now FIGO's adult `[24,38]` by default, with
  `[21,45]` only when `developmentallyNormal` (`cycleStage==='new'`). This also made `engine.js`
  and `generateYearMedicalBrief` agree; they had been computing the flag with different bands.
- **Variability trigger (2026-07-24):** was `regularityStd > 7` — the wrong *statistic*. FIGO 2018
  (Munro, the same paper the band comes from) defines regularity by the **range**
  (longest − shortest) over ~12 months: ≤7d adults, ≤9d ages 18–25 and 42–45. An SD of 7 implies
  a range over 20d, so the old trigger was far too permissive. Now `range(filtered last-12) >
  (7 | 9)`. Deliberate deviation from FIGO-literal: computed on IQR-**filtered** intervals, so an
  isolated stale outlier doesn't permanently flag an otherwise-tight user. See
  `ENGINE_SCIENCE_EXPLAINER.md` §6 for the full caveats.

Still informational-only, not wired into engine math: the >90-day amenorrhea threshold and the
Rotterdam PCOS thresholds.

- [Munro et al. 2018, IJGO — FIGO regularity defined by range](https://obgyn.onlinelibrary.wiley.com/doi/10.1002/ijgo.12666)
- [Menstruation in Girls and Adolescents: Using the Menstrual Cycle as a Vital Sign — ACOG Committee Opinion 651](https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2015/12/menstruation-in-girls-and-adolescents-using-the-menstrual-cycle-as-a-vital-sign)
- [Menstruation in Adolescents: What's Normal? — PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC2644006/)
- [Rotterdam criteria / oligomenorrhea cycle-length thresholds — droracle.ai clinical summary](https://www.droracle.ai/articles/213420/what-are-the-rotterdam-criteria-for-diagnosing-polycystic-ovary)

## Reproductive coercion / app-as-safety-tool design (researched for a proposed in-app safety note, not yet built — highest caution of anything in this file)

This is a fundamentally different content category from the clinical entries above: it's safety/
crisis-adjacent, not medical. The literature found (myPlan, ARCHES trial, IPV-screening web-app
design research) validates that period-tracking-adjacent apps *are* a recognized IPV/reproductive-
coercion intervention surface, and that human-centered design with survivors/advocates involved is
the standard approach — not a single generic in-app text block designed unilaterally. Reproductive
coercion specifically includes birth-control sabotage, pregnancy pressure/forcing, and monitoring of
cycle/fertility data — directly adjacent to what this app stores.

**Why this matters for Dashtaan, and why nothing is drafted yet:** unlike the clinical entries above,
getting this *wrong* is actively dangerous in a way "wrong NSAID dose" isn't — a resource number
that's outdated, monitored, or unsafe in the user's specific country context, or copy that assumes
a safety context (e.g. "call the police") that doesn't hold for Iran, could put a coerced user at
real risk. Web search did not surface a verified, current, Iran-specific confidential resource this
app could respons­ibly hardcode, and this app has no mechanism to keep such a number current if
conditions change. **Recommendation:** do not hardcode a specific hotline/resource name or number
without review by a domestic-violence/reproductive-coercion specialist org familiar with the Iran
context specifically — this is the one category in this file where "clinician review" (per
AGENTS.md's clinical-copy rule) isn't sufficient; it needs a safety/advocacy-org review, a different
kind of expertise. What *is* safely actionable without that review: the app's existing technical
mitigations (PIN lock, decoy mode stripping sex/notes fields, lock-screen notification-content
hiding) already are the concrete coercion countermeasure, and pointing a user toward *trusted people
in their own life* (rather than a named institution) is the lowest-risk framing the literature
supports generically. See `../PRIVACY.md` for what's already implemented on this front.

- [Design and Development of a Suite of IPV Screening and Safety Planning Web Apps: User-Centered Approach — JMIR/PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC8734925/)
- [myPlan App — ASU Sexual Violence Prevention](https://sexualviolenceprevention.asu.edu/gethelp/myPlan-App)
- [Reproductive Coercion in Abusive Relationships: Screening Tools and Safety Plans](https://thefeminismproject.com/harder-stuff/reproductive-coercion-in-abusive-relationships-screening-tools-and-safety-plans/)
- [ARCHES: Addressing Reproductive Coercion in Health Settings — PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4527212/)

## Mefenamic acid — a fenamate NSAID missing from the original PAIN_RELIEF_GUIDE draft (researched 2026-07-19)

Flagged by the user as a possible gap after the initial clinician review round. Mefenamic acid is a
**fenamate**-class NSAID (distinct sub-class from the propionic-acid NSAIDs ibuprofen/naproxen
already in the guide) — it both blocks prostaglandin *synthesis* (COX-1/COX-2, same as ibuprofen/
naproxen) and blocks prostaglandin *action* at the receptor, a dual mechanism some sources argue
makes it perform as well as or better than propionic-acid NSAIDs specifically for dysmenorrhea.
Typical OTC dosing: an initial 500mg dose, then 250mg every 6 hours, started at the onset of
bleeding (one source reports ~88.6% complete symptom relief at 500mg every 8h; another protocol
uses 250mg four times daily). Guideline positioning is mixed — some sources place it first-line
alongside ibuprofen, others frame it as a next-line option if propionic-acid NSAIDs aren't enough —
but it is not contraindicated or discouraged anywhere found; the split is about prescribing
convention, not efficacy or safety. Contraindications overlap the other NSAIDs already in the guide
(GI ulcer/bleeding history, renal/hepatic disease, aspirin/NSAID sensitivity, anticoagulant use) —
no additional unique red flag found.

**Why this matters for Dashtaan:** mefenamic acid is also widely sold OTC in Iran under a recognized
brand name, same relevance rationale that led the clinician to add "ژلوفن" for ibuprofen — so this
was a real content gap, not a guideline error, and worth adding as a fourth `PAIN_RELIEF_GUIDE`
option positioned after naproxen (still an NSAID, but conventionally a step beyond the two
propionic-acid options) and before acetaminophen (the non-NSAID fallback).

- [The Effectiveness of using Mefenamic Acid Drug against Primary Dysmenorrhea in Female Adolescents](https://www.ashdin.com/articles/the-effectiveness-of-using-mefenamic-acid-drug-against-primary-dysmenorrhea-in-female-adolescents-100847.html)
- [Dysmenorrhea, a narrative review of therapeutic options — Dove Medical Press](https://www.dovepress.com/dysmenorrhea-a-narrative-review-of-therapeutic-options-peer-reviewed-fulltext-article-JPR)
- [Mefenamic acid: uses, dosing, warnings, adverse events, interactions — MedCentral](https://www.medcentral.com/drugs/monograph/11586-381028/mefenamic-acid-oral)

## Perimenopause staging — STRAW+10 (researched 2026-07-30; routing fix built same day, automatic detection built 2026-08-04)

Researched because `hotFlashNote` had no life-stage signal to route on. STRAW+10 (Stages of Reproductive Aging Workshop, 2012 revision,
ASRM-endorsed) is the standard staging framework for the menopausal transition. Two of its
menstrual-cycle criteria are genuinely **single-subject** — computable from a woman's own interval
history, no cohort or hormone assay needed, unlike models of the same transition via HPO-axis differential equations and PFGA gap processes
that need data this app doesn't have:

- **Early transition (Stage -2):** a *persistent* ≥7-day difference in length between consecutive
  menstrual cycles.
- **Late transition (Stage -1):** an episode of amenorrhea ≥60 days.

**Why this wasn't built on 2026-07-30, and what changed by 2026-08-04:** these thresholds are
appealing precisely because they need no cohort — but on 2026-07-30, `rawIntervals`/`starts[]` had
no way to tell a genuine perimenopausal pattern apart from a postpartum return-to-cycling gap or a
post-DMPA/long-acting-contraceptive gap, because **neither of those two states existed in this
engine yet**. An
inferred perimenopause flag built then would have false-triggered on exactly those users. What
shipped first instead was a plain self-reported `perimenopauseFlag` that only re-routes the existing `hotFlashNote` copy.

**Built 2026-08-04, as `perimenopauseEarlySignal`/`perimenopauseLateSignal` in `engine.js`.** By
this date the postpartum/post-contraceptive rows had landed (`postpartumActive`, `pregnantActive`,
`contraceptionActive`, `justStoppedContraception`, `emergencyContraceptionActive`,
`missedDoseActive`), closing the exact gap this entry named — both now gate the new signals off.
Two additional design decisions are layered on top of the two literal STRAW+10 criteria
above: (1) the early-transition signal is a COMPOUND one — the 7-day cycle-length criterion AND a
non-cyclic-hot-flash symptom finding (reusing `hotFlashNote`'s own detection) must both be present,
rather than inferring anything from cycle length alone, and rather than asking her age at
onboarding; (2) the late-transition (60-day amenorrhea) signal must RECUR across 2 CONSECUTIVE
qualifying cycles before firing, not fire on one occurrence — this second requirement is Dashtaan's
own product decision, not from STRAW+10 itself (STRAW+10 describes a stage a woman is in, not a
detection rule for a single real-time occurrence). See `docs/ENGINE_SCIENCE_EXPLAINER.md` §15 for
the full per-constant verdict breakdown and `AGENTS.md`'s `contraceptionState` section for the
implementation summary. Both signals remain non-diagnostic and never touch prediction math or
`isHighlyIrregular` — Insights/doctor-question nudges only, same as `hotFlashNote`/
`spottingPatternNote`. STRAW+10 stages reproductive aging for clinicians who also have FSH data;
Dashtaan, with no hormone assay, can only ever match the cycle-length half of the criteria,
non-diagnostically — same category of limitation already recorded for BBT vs. PdG/progesterone
elsewhere in this file.

- [Executive summary of the Stages of Reproductive Aging Workshop + 10 — ASRM](https://www.asrm.org/practice-guidance/practice-committee-documents/executive-summary-of-the-stages-of-reproductive-aging-workshopd10-addressing-the-unfinished-agenda-of-staging-reproductive-aging-2012/)
- [STRAW+10 Stages Explained](https://menomoxie.com/what-are-the-phases-of-menopause-straw10/)

## Postpartum return of cycling, lochia, and LAM (researched 2026-07-30; birth-only entry point built same day)

Researched while building the postpartum entry point. Three
facts anchor what shipped:

- **Ovulation can precede the first postpartum period.** In non-breastfeeding women, mean time to
  first ovulation ranges roughly 45–94 days postpartum across studies, with first bleed commonly
  around 6–8 weeks; 8–33% of women (especially multiparous or over 30) ovulate before their first
  postpartum bleed. This is *why* `trackingGoal='prevent'` users can't be told "no period yet" means
  "not fertile" — not itself implemented (Option A suppresses predictions entirely
  during the window rather than trying to predict through it, which sidesteps the question rather
  than answering it).
- **Lochia (postpartum vaginal discharge/bleeding) is commonly described as lasting up to ~6
  weeks** — the basis for `LOCHIA_MAX_DAYS=42` in `engine.js`'s postpartum reclassification pass.
  Known, stated trade-off (same shape as the `premenstrual-precursor` one elsewhere in this file): a
  genuinely fast return to real cycling within that window would also get swept into
  'postpartum-lochia'. Not independently swept against a synthetic cohort.
- **LAM (Lactational Amenorrhea Method)** is described as ~98% effective as contraception, but only
  while three conditions all hold: exclusive breastfeeding, less than 6 months postpartum, and
  amenorrhea (no return of menses). `engine.js`'s `lamLikelyEffective` is a direct, factual echo of
  those three conditions (the 6-month cutoff approximated as 180 days) — never a recommendation,
  never used to gate anything else the engine computes.
  ⚠️ **CORRECTED 2026-09-04:** "direct, factual echo" overstated
  it for the amenorrhoea leg specifically. The Bellagio Consensus states that condition precisely as
  "no menstrual bleeding has occurred before the 56th postpartum day" — bleeding before day 56 does
  not itself break LAM. Dashtaan's amenorrhoea test is `postpartumStarts.length===0`, and `starts` has
  already had lochia reclassified only within `LOCHIA_MAX_DAYS=42` (the constant two bullets above).
  So a bleed the classifier calls a real period between postpartum day 43 and day 55 sets
  `lamLikelyEffective=false`, while Bellagio's own day-56 boundary says LAM still holds. Direction is
  conservative (Dashtaan withdraws the claim where the criterion would still allow it) — the right
  direction for a contraception-adjacent claim in an app that disclaims being contraception, and
  deliberately not changed — but it is a **stricter deliberate deviation from day-56 to day-42**, not
  an echo of Bellagio's own boundary. `engine.js`'s own comment on `lamLikelyEffective` now says so;
  this entry is the same correction recorded in the citation file.

**Why this matters for Dashtaan, beyond the engine mechanics:** researching this surfaced a finding
that reframed a separate, still-open product question (whether to also build pregnancy-following
tracking) rather than the postpartum entry point itself — UK police guidance published December
2024 explicitly instructs checking fertility/period trackers on a device after a pregnancy loss, and
commercial data brokers value a pregnant user's data at roughly 15x a regular user's. Pregnancy
status is, if anything, more dangerous to disclose on-device than period data — directly relevant to
this app's own coercion threat model (`../PRIVACY.md`, decoy mode). Recorded here since it bears on
any future pregnancy-tracking work, not because it changed anything about the birth-only entry point
actually built.

- [Return of ovulation and menses in postpartum nonlactating women: a systematic review — PubMed](https://pubmed.ncbi.nlm.nih.gov/21343770/)
- [Postpartum contraception: the lactational amenorrhea method — PubMed](https://pubmed.ncbi.nlm.nih.gov/9678098/)
- [How period tracking apps threaten digital privacy rights — Context by TRF](https://www.context.news/digital-rights/how-period-tracking-apps-threaten-digital-privacy-rights)

## Post-contraceptive return of fertility, by method (researched 2026-08-02; `contraceptionState` built same day)

Researched while redesigning the hormonal-contraception toggle from a per-day boolean (which
required a daily re-tap to stay accurate) into a
persisted state with method-specific recalibration windows. One systematic review anchors the three `CONTRACEPTION_RECAL` buckets in
`engine.js`:

- **Short-acting methods (pill/patch/ring):** median time to first ovulation 2–4 weeks after
  stopping; the vast majority of cycles resume within 1–2 months. Basis for the `shortActing` bucket
  (2 cycles OR 60 days, whichever first).
- **LARC (hormonal IUD/implant):** fertility returns essentially immediately for the copper IUD (no
  hormonal suppression to begin with — not a distinct bucket here since Dashtaan doesn't currently
  distinguish copper from hormonal IUDs); hormonal IUD/implant users typically resume ovulation
  within 1–3 months. Basis for the `larc` bucket (2 cycles OR 90 days).
- **DMPA/Depo-Provera (injectable):** median time to return of ovulation 183–212 days (~6–7 months)
  after the LAST injection, with a documented range of 70–358 days — by far the longest and most
  variable of the three, because the drug is designed to persist in the body between doses rather
  than clear immediately like the other methods. Basis for the `injectable` bucket (3 cycles OR 300
  days) AND for `INJECTABLE_LAPSE_DAYS=112`: DMPA's own re-dosing interval is ~13 weeks (91 days), so
  112 days (~16 weeks) with no renewal logged is a generous buffer past that before the engine
  assumes a missed dose rather than a user who simply forgot to log a fresh injection.

**Known, disclosed limitation, same shape as this file's other addenda:** these are *median*
timelines from population-level systematic reviews, not per-user PK modeling — an individual's
actual return-to-fertility could fall well outside her bucket's window in either direction, which is
exactly why `justStoppedContraception` widens uncertainty rather than suspending predictions the way
`postpartumActive`/`pregnantActive` do (see `engine.js`'s `contraceptionState` param comment). Not
independently swept against a synthetic cohort.

- [Return of fertility after discontinuation of contraception: a systematic review and meta-analysis — Girum & Wasie 2018, *Contraception and Reproductive Medicine*](https://doi.org/10.1186/s40834-018-0064-y)

### Addendum (researched 2026-08-04): how many post-stop CYCLES stay atypical, not just when ovulation first returns — and a DMPA/perimenopause symptom-confusion risk

Researched while scoping the `rawIntervals` post-stop exclusion — the question above answers "when does ovulation first come back," a different question
from "how many cycles' worth of LENGTH data stay atypical enough to distrust." Two findings changed
the exclusion's design from a flat one-interval rule to a method-specific one:

- **Short-acting and LARC users' cycle LENGTH (not just ovulation timing) genuinely normalizes by
  the second post-stop cycle** — a real-data analysis of over 14,000 Natural Cycles users (BBT-
  confirmed ovulation, not self-report) found the first post-stop cycle measurably longer and more
  variable than later ones (median 31–32.5 days depending on method), but by the SECOND post-stop
  cycle, median cycle length and ovulation-day timing both matched users who had never used hormonal
  birth control at all. This is why `engine.js`'s `rawIntervals` exclusion for these two methods
  stays at exactly one interval, deliberately narrower than `CONTRACEPTION_RECAL`'s own 2-cycle
  caution window for the same methods — that window exists for a different, more conservative
  purpose (suppressing false irregularity flags), and extending the interval-exclusion to match it
  would discard genuinely representative data for these two methods specifically.
- **DMPA/injectable does not follow the same pattern** — nothing in the return-to-fertility
  literature suggests a second-cycle normalization point for DMPA the way the Natural Cycles data
  shows for the other methods; documented menstrual irregularity can persist up to 18 months after
  the last injection. Separately, DMPA produces a genuine hypoestrogenic state while suppressing
  ovulation (the same underlying mechanism as menopausal symptoms) — its own documented adverse-
  effect profile includes hot flushes in 1–5% of users during active use. This is a real, disclosed
  **symptom-confusion risk specific to any future perimenopause-detection design that uses hot
  flashes as a corroborating signal** (not built): a user recovering from DMPA could plausibly show both cycle irregularity
  AND hot flashes for reasons that have nothing to do with perimenopause. The 1–5% figure is for
  *active use*, not specifically the discontinuation window — no study was found measuring hot-flash
  incidence during DMPA recovery specifically, so this is a disclosed mechanism-based inference
  (hypoestrogenism doesn't switch off the moment the injection stops; recovery is gradual over the
  same multi-month tail above), not a directly-measured number for that exact window.

Basis for `engine.js`'s injectable-specific `rawIntervals` exclusion reusing the existing
`CONTRACEPTION_RECAL.injectable` window (3 cycles OR 300 days) rather than the flat one-interval rule
used for the other two methods — not a new, separately-tuned constant.

- [How soon does ovulation return after stopping hormonal birth control? — Natural Cycles Research Library](https://www.naturalcycles.com/research-library/how-soon-does-ovulation-return-after-stopping-hormonal-birth-control)
- [Depomedroxyprogesterone Acetate for Hot Flashes — ScienceDirect](https://www.sciencedirect.com/science/article/pii/S0885392402005250)
- [Vaginal Atrophy following Long-Term Depot Medroxyprogesterone Acetate Use: A Case Report — Walker 2013, *Case Reports in Obstetrics and Gynecology*](https://onlinelibrary.wiley.com/doi/10.1155/2013/835316)
- [Pharmacokinetics, ovulation suppression and return to ovulation following a lower dose subcutaneous formulation of Depo-Provera — Jain et al. 2004, *Contraception*](https://pubmed.ncbi.nlm.nih.gov/15208045/)

## Emergency contraception + missed dose (researched 2026-08-02, same day; `contraceptionEvents` built same day)

Researched because the post-contraceptive redesign above still didn't consider a
single EC dose or a missed dose of an already-active method, and neither is the same *shape* of
input as `contraceptionState` (see engine.js's `contraceptionEvents` param comment: short-lived
dated events with no start/stop, not persisted ongoing state).

- **Ulipristal acetate (UPA/ella):** delays ovulation ≥5 days in ~59% of cycles, and — unlike LNG —
  still inhibits follicular rupture even after the LH surge has already started. This is the more
  clinically important of the two mechanisms, since it means UPA remains meaningfully effective
  later in the fertile window than LNG.
- **Levonorgestrel (LNG/Plan B):** only delays follicular development if taken *before* the LH
  surge; not different from placebo at inhibiting follicular rupture once LH is already rising. Its
  real-world effect on ovulation timing is therefore shorter and less reliable than UPA's.
- **Off-cycle bleeding, either type:** can begin as early as 8 hours post-dose, average onset around
  day 4; more likely when EC is taken early in the cycle (well before presumed ovulation). Most
  cycle disruption resolves by the next cycle; a minority of users see irregularity persist up to
  ~2 cycles.
- Basis for `EC_EFFECT_WINDOW_DAYS=7` in `engine.js`: one conservative window covering both types'
  ovulation-delay effect AND the comparable-length bleeding-disruption window, not per-type-tuned —
  a per-type window would be more precise but adds complexity for a single-dose event that's
  already rare in the data.
- **Missed combined hormonal contraceptive doses (CDC US SPR):** ~7 continuous days of hormone use
  is needed to reliably suppress ovulation. Missing 1–4 consecutive pills (or 1–3 days of delayed
  patch replacement) NOT adjacent to the hormone-free interval carries low ovulation risk; risk is
  highest when the miss extends the hormone-free interval itself. The standard clinical threshold
  for recommending backup contraception is missing 2+ pills (~48 hours or more), with 7 days of
  backup coverage advised. Basis for `MISSED_DOSE_WINDOW_DAYS=7` — mirrors the 7-day backup-coverage
  figure directly, not a bespoke Dashtaan guess.

### Follow-up round, same day: LNG dosing form, DMPA late-injection window, and EC usage guidance

Researched for three follow-on requests: (1) whether the missed-dose control genuinely belongs on
all three contraception methods; (2) the "two-pill vs single-pill" framing Iranian users
are reported to recognize LNG/UPA by, rather than the generic names alone; (3) an educational guide card
for the EC section, matching the app's other `GuideCard`s (`PAIN_RELIEF_GUIDE`, `FEVER_TSS_GUIDE`).

- **LNG dosing form:** available as either two 0.75mg tablets taken 12 hours apart, OR a single
  1.5mg tablet — a randomized double-blind trial found the single-dose regimen non-inferior to the
  two-dose regimen, with no increase in side effects. Practically, both tablets of the two-pill kit
  can also be taken together immediately (not strictly 12h apart) with no loss of effectiveness —
  a genuinely useful tip for someone worried about forgetting the second dose. In Iran specifically,
  the classic/most commonly recognized product is the two-tablet kit (پوستینور/Postinor-style),
  which is why `EMERGENCY_CONTRACEPTION_TYPES`' labels lead with "(۲ قرص)" for LNG and "(تک قرص)"
  for UPA (UPA has no split-dose form at all — always one 30mg tablet).
- **DMPA/injectable late-reinjection window (CDC US SPR):** repeat DMPA can be given up to 2 weeks
  late (i.e. up to 15 weeks / ~105 days since the last injection) with NO backup contraception
  needed — the standard 13-week interval has real built-in slack. Beyond 105 days, if pregnancy can
  reasonably be ruled out, the injection can still be given, but 7 days of backup contraception is
  advised afterward. This is a DIFFERENT, earlier threshold than `INJECTABLE_LAPSE_DAYS=112` (~16
  weeks) — that constant infers she's likely stopped ENTIRELY; this one is about being late but
  still intending to continue. At the time this figure was first recorded (this addendum), it had
  only been checked against a secondary source (the Title X nursing manual below); basis then for
  keeping the missed-dose control available for `injectable` (mirrored onto the same manual-log
  mechanism as the pill, not auto-derived from this 105-day figure — a disclosed simplification, not
  a claim the two windows are identically shaped) while excluding it for `larc`: an IUD/implant is
  inserted once and lasts years with zero ongoing action, so there is no analogous "late dose"
  concept for it at all. **Verified directly against the primary source 2026-08-06** (fetched
  `cdc.gov/contraception/hcp/usspr/injectables.html`, the 2024 U.S. SPR itself, not a secondhand
  paraphrase): confirmed accurate as stated above, with one addition — `INJECTABLE_LAPSE_DAYS=112`
  is exactly `105+7`, not an independently-chosen round number, since 112 is the point at which the
  USSPR's own 7-day post-105d backup window would already have elapsed. The "disclosed
  simplification" is now CLOSED, not just disclosed: `engine.js`'s `missedDoseActiveFor()` derives
  an automatic path for `injectable` directly from `contraceptionSince` against this same 105-day
  figure, additive to the unchanged manual path.
  full build record, including a real UI bug caught before shipping.
- **Vomiting after taking EC:** if vomiting occurs within roughly 2–3 hours of taking either LNG or
  UPA, absorption may be incomplete and a repeat dose (or a pharmacist/provider consult) is
  generally advised; sources vary between a 2-hour and 3-hour cutoff, so the guide states the range
  rather than a single number.
- **UPA + hormonal contraception interaction:** starting or resuming a regular progestin-containing
  hormonal method too soon after taking UPA can reduce UPA's own effectiveness (the progestin
  antagonizes UPA's mechanism) — standard counseling is to consult a pharmacist/provider about
  timing rather than restart immediately. No equivalent interaction concern is as prominently cited
  for LNG.
- **General EC counseling, standard across WHO/ACOG-style patient materials, not specific to any one
  cited study:** EC does not terminate an existing pregnancy (no effect either way if she's already
  pregnant); it does not protect against STIs; it only covers the act(s) of intercourse already had
  before taking it, not anything afterward; and it is not intended as an ongoing/primary
  contraception method — it's less effective than a consistently-used regular method, and repeated
  use makes bleeding patterns more unpredictable, not less.

**Known, disclosed limitation, same shape as this file's other addenda:** these are population-level
figures, not per-user pharmacokinetic modeling, and — unlike the post-contraceptive windows above —
have not been swept against a synthetic cohort either. Taking EC while already on an intact ongoing method (a rare combination) is
not specially handled — shift detection stays skipped in that combo unless a `missedDose` is ALSO
logged, since EC's primary real-world use case is no-method-or-condom-failure, not on-method. The
injectable missed-dose window specifically is a mirrored mechanism, not a citation-matched one — see
above.

- [Ulipristal acetate prevents ovulation more effectively than levonorgestrel: analysis of pooled data from three randomized trials of emergency contraception regimens — Brache et al. 2013, *Human Reproduction*](https://pubmed.ncbi.nlm.nih.gov/23809278/)
- [Menstrual bleeding patterns following levonorgestrel emergency contraception — Gainer et al. 2006, *Contraception*](https://www.sciencedirect.com/science/article/abs/pii/S0010782406000722)
- [Combined Hormonal Contraceptives — U.S. Selected Practice Recommendations, CDC](https://www.cdc.gov/contraception/hcp/usspr/combined-hormonal-contraceptives.html)
- [Recommended Actions After Late or Missed Combined Oral Contraceptives — CDC](https://www.cdc.gov/contraception/media/pdfs/2024/07/recommended-action-late-missed-contraception-508.pdf)
- [A systematic review of effectiveness and safety of different regimens of levonorgestrel oral tablets for emergency contraception — PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3977662/)
- [SECTION 2.5, DMPA (Depo-Provera) Contraceptive Injection — Title X Family Planning Program nursing manual](https://hermes.cde.state.co.us/islandora/object/co:24095/datastream/OBJ/download/Title_X_Family_Planning_Program_nursing_manual__Section_2_5__DMPA_Depo_Provera_Contraceptive_Injection.pdf)
- [Injectables — U.S. Selected Practice Recommendations for Contraceptive Use, 2024, CDC (primary source, verified directly 2026-08-06)](https://www.cdc.gov/contraception/hcp/usspr/injectables.html)
- [Emergency Contraception — ACOG Practice Bulletin](https://www.acog.org/clinical/clinical-guidance/practice-bulletin/articles/2015/09/emergency-contraception)
- [Recommended Actions After Late or Missed Combined Oral Contraceptives — CDC](https://www.cdc.gov/contraception/media/pdfs/2024/07/recommended-action-late-missed-contraception-508.pdf)

## Birth-control method effectiveness comparison (researched 2026-08-02, same day; `BIRTH_CONTROL_COMPARISON_GUIDE` built same day)

Requested as a general "how do methods compare" reference for the sex tab — modeled on the
typical-use/perfect-use comparison format Natural Cycles' own effectiveness page uses
(the Natural Cycles comparison already covers Dashtaan-vs-NC positioning; this is a different,
narrower thing: an in-app reference table, not a competitive comparison). Independently researched
and cross-checked against two sources rather than copied from that page — both trace back to the
same underlying academic table, which is worth stating plainly rather than presenting as two
independent confirmations:

- [CDC's contraceptive-effectiveness chart](https://www.cdc.gov/contraception/hcp/usmec/table-of-contents.html) — implant/sterilization <1% typical-use failure; hormonal/copper IUD <1%; injectable 4% typical / <1% perfect; pill/patch/ring 7% typical / <1% perfect; male condom 13% typical / 2% perfect.
- Trussell, *Contraceptive Technology* (21st ed., 2018, Table 26-1) — the same table Natural Cycles' own page cites. Fertility-awareness-based methods as a category: perfect-use pregnancy rates range from 0.4% (symptothermal method) to 4.8% (Standard Days Method); typical-use failure is far more variable across studies/countries (roughly 2–34% depending on the specific sub-method and population, per Trussell's own review). Withdrawal: ~22% typical-use failure (US), ~4% perfect-use.

**Why Dashtaan doesn't get a row, unlike Natural Cycles' own page:** Natural Cycles is an FDA-cleared/
CE-marked Class II medical device with its own measured Pearl Index from a >15,000-woman study —
see the Natural Cycles comparison's existing "this is a safety boundary, not a preference"
language. Dashtaan has neither that certification nor that study, and the real-data backtest's
own finding is that its confidence numbers are NOT well-calibrated on the 3 real users tested. Giving
Dashtaan a row with a percentage next to it — even a hedged one — would read as a claim this app has
earned, which it hasn't. The guide's `dashtanDisclaimer` field says this outright and is rendered
unconditionally above the table, not as a footnote.

**Known, disclosed limitation, same shape as this file's other addenda:** the fertility-awareness
row's typical-use range is wide because it genuinely varies this much across sub-methods and
populations in the cited literature — presented as a range rather than a single misleadingly-precise
number. All figures are population-level statistics, not predictions about any individual's own risk.

- [Contraceptive Effectiveness in the United States — Guttmacher Institute](https://www.guttmacher.org/fact-sheet/contraceptive-effectiveness-united-states)
- [Determinants of Contraceptive Failure — Trussell, FIAPAC](https://www.fiapac.org/media/docs/44_Trussell_2.pdf)
- [How Effective is Natural Cycles? — Natural Cycles (format reference only, not a data source)](https://www.naturalcycles.com/how-effective-is-natural-cycles)

## PBAC/Higham chart + MRS (Menopause Rating Scale) — added 2026-08-09

Both instruments were fact-checked against primary literature before building — see
the screening questionnaires assessment/§2f for the full verification pass (per-value
scoring check, licensing status, placement reasoning) and `../AGENTS.md`'s engine section for what
each field drives in `analyze()`/the UI.

**PBAC/Higham chart:** every scoring weight Dashtaan uses (pad light/moderate/saturated = 1/5/20,
tampon light/moderate/saturated = 1/5/10, clot small/large = 1/5, one flooding episode = 5, ≥100
total correlating with menorrhagia/>80mL measured blood loss) is the original 1990 instrument's own
published value — a citation, not a Dashtaan-tuned threshold, which is why (unlike every other magic
number in `engine.js`) it is explicitly excluded from `scripts/param-sweep.cjs`.

⚠️ **Recorded 2026-09-04:** the ≥100 threshold's own
validation reports sensitivity 86% / specificity 89% against >80mL measured loss in the original
cohort, but the **pooled specificity range across replication studies is 7.5–97%** — an
extraordinarily wide spread; some studies found the chart flagged nearly everyone. The weight table
is a citation and stays as-is (§ above), but "≥100 = menorrhagia" should not be presented to a user
as a strong individual-level diagnostic claim — the pooled evidence says the single-study LR
estimate this app's copy implicitly leans on can be very weak in other populations. Not yet reflected
in any user-facing copy; recorded here for whoever writes or reviews it next.

- [Basis of a weighted bleeding score — Higham, O'Brien & Shaw, 1990, *British Journal of Obstetrics and Gynaecology*](https://pubmed.ncbi.nlm.nih.gov/2400752/) (the original instrument; cited secondhand via the two sources below, which reproduce its scoring table directly)
- [Pictorial Blood Loss Assessment Chart — World Federation of Hemophilia e-learning](https://elearning.wfh.org/resource/pictorial-blood-loss-assessment-chart/)
- [Pictorial methods for measuring menstrual blood loss — systematic review, PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7011238/)

**MRS (Menopause Rating Scale):** the 11-item/3-domain structure (somatic: hot flashes, heart
discomfort, sleep, joint/muscular; psychological: depressive mood, irritability, anxiety, exhaustion;
urogenital: sexual, bladder, vaginal dryness; each 0-4, total 0-44) matches the original instrument
(Heinemann et al.) exactly. A validated Persian translation exists and was checked for accuracy of
*description* (item count, domains, scoring range) — but its verbatim translated
item *wording* could not be retrieved (both PMC and SpringerLink pages returned a bot-check wall
when checked, and the Dovepress full-text PDF describes the translation methodology in
English without reproducing the Persian items themselves as extractable text). `MRS_ITEMS`'
Persian labels in `engine.js` are therefore Dashtaan's own rendering, not yet checked against the
published translation — flagged on `../AGENTS.md`'s clinical-copy list accordingly, distinct from
(and in addition to) the standard native-speaker/clinician review every new string on that list
needs.

- [The Persian Version of Menopause Rating Scale (MRS): A Psychometric Study — Allahverdipour et al. 2020, *International Journal of Women's Health*](https://www.dovepress.com/the-persian-version-of-menopause-rating-scale-mrs-a-psychometric-study-peer-reviewed-fulltext-article-IJWH)
- [The psychometric properties of the Persian menopause rating scale — Jahangiry et al. 2020, *BMC Women's Health*](https://bmcwomenshealth.biomedcentral.com/articles/10.1186/s12905-020-01027-0)
- [The Menopause Rating Scale (MRS) scale: a methodological review — Heinemann et al. 2004, *Health and Quality of Life Outcomes*](https://hqlo.biomedcentral.com/articles/10.1186/1477-7525-2-45)

## Vulvovaginal symptoms — timing across the cycle, and what "recurrent" means (researched 2026-08-17; `vaginalSymptomNote` built same day)

Researched because Dashtaan added three vulvovaginal chips (`vaginal_burning`, `vaginal_itching`,
`vaginal_dryness`) with their own phase-clustering detector, and its constants needed a source. The detector's verdicts are in
`ENGINE_SCIENCE_EXPLAINER.md`. This entry is the source material.

### BV prevalence varies by cycle day, and the elevated band ends around day 13 — not a fixed tail

**Morison et al. (2005), Gambia cohort, n=30 women followed over four cycles** — the study that
actually measures BV *by cycle day* rather than describing it qualitatively. Findings:

| Cycle day | Group A (low BV frequency) | Group B1 (medium-low) |
|---|---|---|
| <7 | **OR 35.9** (95% CI 4.8–268.6) | **OR 6.56** (95% CI 4.39–9.80) |
| 7–13 | OR 14.9 (95% CI 1.4–152.2) | OR 2.51 (95% CI 1.29–4.89) |
| 14+ | reference (very little BV detected) | reference |

Two things Dashtaan takes from this, and one it deliberately does not:

- **Taken:** the elevated band ends at a *cycle day*, not a fixed number of days after bleeding
  stops. `VAGINAL_PATTERN_POST_WINDOW_END_CYCLE_DAY=13` is this row. The first version of the
  detector used a flat "bleed end + 7 days" borrowed from the DRSP post-span's width; for an 8-day
  period that runs to cycle day 16, two days into the quiet band. Corrected same day.
- **Taken:** the effect is real and large enough to be worth surfacing at all — the confidence
  intervals are wide (n=30) but the direction is unambiguous and consistent across both groups.
- **NOT taken:** the *peak* is days <7, i.e. mostly during bleeding, and Dashtaan's window still
  starts at bleed end. Deliberate trade — symptoms logged on bleeding days are confounded by
  pad/tampon/blood contact, which is one of the alternatives this detector exists to help separate.
  Recorded as known under-capture in `engine.js`, not an oversight.

**Mechanism, consistent with the above:** *Temporal Variability of Human Vaginal Bacteria and
Relationship with Bacterial Vaginosis* (PLOS ONE, 2010) found *Gardnerella vaginalis* higher by
**1.38 logs** during menstruation while *L. crispatus*/*L. jensenii* fell by **0.6 logs**, in 81%
of monitored cycles, with recovery after bleeding ends. This is the "menstrual blood is alkaline
(~7.4) against a normal vaginal pH of 3.8–4.5" story with actual numbers behind it. Note the study
did **not** find increased BV-like states after menses in non-BV participants — so the mechanism
supports a susceptibility window, not a claim that everyone gets symptoms.

⚠️ Neither source establishes a *per-user* post-menses effect. Both are population/cohort
measurements. Dashtaan reports timing of *the user's own logged symptom*, which is a different and
much weaker claim, and the copy says so.

### Premenstrual/luteal clustering — clinically described, thinly evidenced

**Cyclic vulvovaginitis** (DermNet) is the recognised clinical entity: "intense burning,
irritation, stinging, or itching just before (luteal phase) or during menstrual bleeding," with
patients "symptom-free during the rest of the menstrual cycle." Note the differential DermNet
gives — candidiasis, **cytolytic vaginosis**, and **autoimmune progesterone dermatitis** — which is
why Dashtaan's copy must not name candidiasis even when the premenstrual branch fires.

**Primary evidence is weak.** *Premenstrual vaginal colonization of Candida and symptoms of
vaginitis* (J Med Microbiol) is a pilot: 10 women enrolled, **only 3 actually colonized**, daily
luteal-phase swabs, "an increase in the colony count preceding symptom development." That is a
plausible mechanism observed in three people, not a population finding. Cited for direction only.

Practical consequence: Dashtaan's premenstrual branch reports the *window*, and its copy points the
user at the fact that diagnosis depends on a swab taken **during** the symptomatic phase — which is
the one actionable thing that follows from knowing the timing.

### "Recurrent" is ≥3 episodes per year — for both conditions

- **CDC 2021 STI Treatment Guidelines, Vulvovaginal Candidiasis:** RVVC is "usually defined as
  three or more episodes of symptomatic VVC in <1 year"; affects <5% of women.
- **Vaginitis review (Mayo Clin Proc, 2021):** uses "frequent BV (three or more episodes per
  year)" for the bacterial side; also notes **30% of women recur within 3 months** of initial
  response to therapy and **58% within 12 months**.

⚠️ Dashtaan borrows the **number**, not the criterion. `VAGINAL_PATTERN_MIN_CYCLES=3` counts *cycles
in which the user logged the symptom at all* (or, in the suspended-prediction branch, distinct
calendar months inside `VAGINAL_PATTERN_LOOKBACK_DAYS=365`) — not clinician-confirmed episodes.
Same integer, different unit and a far lower evidentiary bar. It must never be presented to a user
as meeting a clinical definition, and it isn't.

### Self-diagnosis and OTC self-treatment — the reason the copy pushes toward a clinician

The CDC guidelines are unusually direct, and this is the strongest justification for Dashtaan's
anti-self-treatment line:

> "Even women who have previously received a diagnosis of VVC by a clinician are not necessarily
> more likely to be able to diagnose themselves."

and unnecessary/unapproved OTC use "can lead to a delay in treatment of other vulvovaginitis
etiologies, which can result in adverse outcomes." CDC also recommends clinical evaluation for
anyone whose symptoms persist after OTC treatment or who recurs **within two months**.

This is precisely the failure mode a tracker that surfaces recurrence could otherwise *cause* — a
user who reads "post-menstrual pattern" as "it's thrush again" and buys another OTC course. It is
why `vaginalSymptomNote`'s copy never names a condition, and why `SYMPTOM_CONTEXT.vaginal_burning`
says self-treating a recurring symptom can hide the underlying cause.

### Sources

- Morison L. et al., *Bacterial vaginosis in relation to menstrual cycle, menstrual protection method, and sexual intercourse in rural Gambian women* (2005) — https://soyonsreglos.com/wp-content/uploads/2021/10/2005GambiaBacterialvaginosisinrelationtomenstrualcycle.pdf
- *Temporal Variability of Human Vaginal Bacteria and Relationship with Bacterial Vaginosis*, PLOS ONE (2010) — https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0010197
- CDC, *Vulvovaginal Candidiasis — STI Treatment Guidelines* (2021) — https://www.cdc.gov/std/treatment-guidelines/candidiasis.htm
- *Evaluation and Management of Vaginitis*, Mayo Clinic Proceedings (2021) — https://www.mayoclinicproceedings.org/article/S0025-6196(21)00879-X/fulltext
- *Cyclic vulvovaginitis (candida hypersensitivity syndrome)*, DermNet NZ — https://dermnetnz.org/topics/cyclic-vulvovaginitis
- *Premenstrual vaginal colonization of Candida and symptoms of vaginitis*, J Med Microbiol — https://www.microbiologyresearch.org/content/journal/jmm/10.1099/jmm.0.044578-0
- *Defining Vaginal Community Dynamics*, Microbiome (2024) — https://link.springer.com/article/10.1186/s40168-024-01870-5 (checked; sampled from cycle day 4 only, so it cannot speak to the acute menstrual window — recorded as an honest "does not answer this")

## Bleeding episode boundary / run-grouping gap tolerance (researched 2026-08-17; implemented same day)

Dashtaan's `classifyRuns()` groups consecutive logged-flow days into "runs" before anything else
happens — every downstream classification (period vs. spotting, `bleedEpisodes.len`, cycle-length
math) depends on where one run ends and the next begins. The original rule was zero-gap: `diff(all[i-1],
all[i])<=1`, meaning a single unlogged/bleeding-free day between two logged bleeding days was enough
to split them into two separate episodes. This was never sourced; it was simply the first thing that
worked when the classifier was written.

**What the literature actually does.** Three independent sources, each addressing the same
underlying problem — how to turn a day-by-day bleeding diary into discrete "episodes" — converge on
tolerating exactly one gap day before splitting:

- **WHO's prospective bleeding-diary methodology** (the standard used across WHO-sponsored
  contraceptive and menstrual-pattern studies) treats a bleeding/spotting segment as continuous
  through a single non-bleeding day; two or more consecutive non-bleeding days end the segment.
  This convention is what nearly all subsequent menstrual-diary analysis inherited.
- **Li et al., 2020** (menstrual cycle characteristics from app-tracked data) — uses the same
  one-day-gap-tolerant episode definition when reconstructing bleeding episodes from self-reported
  daily logs, for the same reason Dashtaan needs it: any daily self-report diary has occasional
  missed-logging days that are not real bleeding-free days.
- **Apple Women's Health Study, 2023 (PMC9877138)** — the closest real-world analog to Dashtaan's
  own problem (large-scale, app-logged, self-reported daily bleeding diary, not a clinical
  observation). Confirms the same one-gap-day tolerance when deriving bleeding episodes from noisy
  daily app data.

No source addresses what should happen when the two sides of the gap differ in flow *intensity*
(e.g., a light/spotting cluster on one side, a real-flow cluster on the other) — that half of the
implementation (the tier-match guard, see `engine.js`'s Pass 2 comment above `classifyRuns`) is a
Dashtaan-specific design decision, not literature-sourced, added because a tier-blind version of the
bridge silently merged a light `premenstrual-precursor` cluster into an adjacent real-flow cluster,
breaking the separately-cited Heitmann et al. 2014 mechanism (see the AGENTS.md magic-numbers entry).

**Real-world impact check:** the real-data backtest's User C (the most fragmented logger in
the one real backtest dataset available) has a minimum gap of 3 days between bleed runs — i.e. this
specific dataset never actually exercises the 1-day-gap bridge. The fix is validated by the
literature and by dedicated new unit tests (`analyze.test.js` V139–V141), not by a measurable change
against this particular real-world sample.

- WHO prospective bleeding-diary methodology (referenced across WHO contraceptive/menstrual-pattern
  literature; standard for defining bleeding/spotting segments from daily diaries).
- Li, Q. et al. (2020), menstrual cycle characteristics from app-tracked daily bleeding logs.
- Apple Women's Health Study (2023) — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9877138/

## Postcoital bleeding (researched 2026-08-17; detector not built)

The literature here is sound and worth keeping. A detector built on it was withdrawn after testing showed the detector measured coincidence rather than association — that failure was in
Dashtaan's detection design, not in these sources. **Read "Why this was NOT built" at the end before
proposing to build it again.**

### Definition — no stated timing window

Postcoital bleeding (PCB) is "non-menstrual vaginal bleeding that occurs during or after sexual
intercourse," affecting an estimated 0.7%–9% of patients (CMAJ 2023). **None of the sources checked
— NHS Scotland, GPnotebook, CMAJ 2023 — state a specific hours/days window** for how soon after
intercourse bleeding must occur to count. There is no citable proximity number to borrow.

### Referral urgency is two-tiered — exam findings and age, not episode count alone

A first, less careful reading claimed "the literature doesn't require recurrence before flagging
postcoital bleeding." **That is wrong as stated.** The actual pathways are two-tiered:

- **Urgent (suspected-cancer) tier** — triggered by EITHER a suspicious lesion on speculum
  examination OR **age ≥40**, regardless of recurrence. NHS Scotland: "Women with PCB should be
  referred to Colposcopy as 'URGENT: Suspicious of cancer'... if the appearance of the cervix on
  speculum examination is suspicious," and separately "Women over 40 should be referred as urgent
  and seen within secondary care services within 14 days." GPnotebook independently flags PCB
  "particularly in women over 40 years" for urgent referral.
- **Routine tier — women <40, normal exam.** Persistence IS required here. NHS Scotland's routine
  trigger is literally named "Persistent PCB, 6 weeks" (plus a "12 weeks after treatment of
  STI/Chlamydia" checkpoint), after conservative measures are tried first.
- **CMAJ 2023** supports the conservative posture independently: PCB resolves spontaneously within
  6 months in ~60% of patients with no identified cause.

So the earlier claim was true only of the exam-driven/age-driven urgent tier — precisely the tier a
tracking app cannot assess.

### Cause patterns differ by life stage

Premenopausal PCB is dominated by structural/infectious causes — cervical ectropion (19%–34%),
polyps (5%–18%), infection (chlamydia and other STIs, more common in younger women), and
intercourse-related trauma. Perimenopausal/postmenopausal PCB is dominated by atrophic vaginitis:
declining oestrogen thins vaginal tissue and makes it more susceptible to bleeding.

### Why this was NOT built (implemented, tested, then reverted, 2026-08-17)

A detector was implemented and fully tested the same day, then reverted. Three findings, in order of
severity — all about Dashtaan's detection design, none about the sources above:

1. **The detector measured coincidence, not association — this is the fatal one.** The design
   counted spotting episodes falling within 1 day of a logged `sex.happened` day. A Monte Carlo
   check against the real engine (300 trials per cell) placed spotting days at RANDOM, with no
   causal link to sex whatsoever, and measured how often the note still fired:

   | logged sex/week | 2 random spotting eps | 3 eps | 4 eps |
   |---|---|---|---|
   | 1× | 3.3% | 14.0% | 24.7% |
   | 2× | 20.7% | 44.7% | 62.0% |
   | 3× | 51.3% | 68.3% | 86.0% |
   | 4× | 65.0% | 91.0% | 97.0% |

   Every firing in that table is a false positive by construction. At ordinary partnered frequency
   (2–3×/week) with a few unexplained spotting episodes, the feature would have told **half to
   five-sixths** of such users their bleeding was sex-related when nothing in the data said so.
   Raising the episode requirement makes this *worse*, not better — more draws means more chances
   to coincide.

   Dashtaan already has the correct methodology for exactly this class of question, and it was not
   used: `vaginalSymptomNote` and `symptomPatterns` both compare symptom DENSITY inside a window
   against density outside it, with a dominance ratio — a comparative test, not a co-occurrence
   count. Any future attempt must compare the spotting rate on post-sex days against the rate on
   non-post-sex days *for that same user*, and must account for how much sex she logs at all.

2. **The perimenopause proxy produced actively wrong clinical framing.** Dashtaan has no age field,
   so `perimenopauseSignalDetected` was substituted for the guidelines' age≥40 urgent trigger. But
   `perimenopauseLateSignal` fires on two consecutive ≥60-day intervals, and
   `ENGINE_SCIENCE_EXPLAINER.md` §15's own confounder gate explicitly does not cover thyroid disease
   or eating disorders. Verified against the real engine: a user with hypothalamic amenorrhea or
   PCOS at 22 fires `perimenopauseLateSignal: true`, and off a SINGLE spotting day would have been
   shown copy naming «گذار به یائسگی» (the menopause transition) and oestrogen-decline tissue
   atrophy. That is not a documented limitation — it is a wrong clinical story told to the user
   least equipped to dismiss it.

3. **The qualifying-reason set reduced to `{spotting-only, manual}`** — and `manual` is the user's
   own «this is not my period» override. Counting a user's own annotation as evidence of a clinical
   sign is a category error.

**A separate, pre-existing bug was found while verifying the above, and was FIXED later the same
day**: `buildDoctorQuestions`'
Priority 5 ("unexplained spotting") could never fire, because its exclusion set enumerated all eight
reasons `classifyRuns` can assign to a spotting episode. Notably, the same discipline that killed
the postcoital feature is what made that fix safe — the naive one-line version was measured first
and found to fire on benign day-14 ovulation spotting just as readily as on erratic intermenstrual
bleeding, so an engine change had to land before the question could discriminate at all.

### Sources

- Postcoital bleeding — NHS Scotland (Right Decisions) — https://www.rightdecisions.scot.nhs.uk/maternity-gynaecology-guidelines/gynaecology/gynaecology-guidelines/guidelines-a-z-all-gynaecology-guidelines/postcoital-bleeding-893/
- Postcoital bleeding (criteria for urgent referral) — GPnotebook — https://gpnotebook.com/en-GB/pages/general-practice/postcoital-bleeding-criteria-for-urgent-referral
- Postcoital bleeding — CMAJ (2023) — https://www.cmaj.ca/content/195/35/E1180
- Postcoital Bleeding in Pre-Menopausal Women — HWE Clinical Guidance (NHS) — https://www.hweclinicalguidance.nhs.uk/clinical-pathways/postcoital-bleeding-in-primary-care-management/
- Postcoital bleeding — Wikipedia (definition + age-related cause patterns; checked against and consistent with the primary sources above) — https://en.wikipedia.org/wiki/Postcoital_bleeding

## IUD in situ and ectopic pregnancy (added 2026-08-30, for `pregnancySignalWithIud`)

Researched **before** the flag shipped, because the claim is trivially easy to state backwards and
the backwards version is a widespread, harmful misconception ("IUDs cause ectopic pregnancies").
Both halves below must survive any future edit to the copy:

**1. IUD use does NOT increase the absolute risk of ectopic pregnancy — it lowers it.** Xiong,
Buekens & Wollast's meta-analysis of case-control studies found no increased risk for current IUD
use compared with non-pregnant controls (**pooled OR 1.06, 95% CI 0.91–1.24**). A device that
prevents the great majority of pregnancies of any kind necessarily prevents most ectopic ones too.
A later multi-centre case-control study (PLOS One 2015) reaches the same conclusion about
contraceptive use and ectopic risk.

**2. What is elevated is CONDITIONAL on a pregnancy having occurred.** An IUD prevents intrauterine
implantation far more effectively than extrauterine implantation, so among the few pregnancies that
do occur with a device in place, a higher *proportion* are extrauterine. A single-centre copper
T380A failure series found **4 ectopic among 81 pregnancies (~4.9%)**, against a population baseline
of roughly 1–2% of pregnancies.

These are two different denominators — "risk among IUD users" vs "proportion among pregnancies in
IUD users" — and conflating them is exactly the error the copy guards against. Dashtaan's message
therefore conditions on *if you are pregnant*, asks for prompt checking, and explicitly states that
the device does not raise ectopic risk.

The `earlyPregnancy` network encodes the same asymmetry in its `IudPresent` CPT
(P(IUD | ectopic)=0.12 vs P(IUD | viable IUP)=0.01). Dashtaan's flag does **not** use those numbers —
it makes no probability claim at all, only a "check this sooner" routing decision.

- IUD use and the risk of ectopic pregnancy: a meta-analysis of case-control studies — *Contraception* — https://www.contraceptionjournal.org/article/0010-7824(95)00120-Y/pdf
- Same meta-analysis, DARE quality-assessed abstract — NCBI Bookshelf — https://www.ncbi.nlm.nih.gov/books/NBK66426/
- Contraceptive failure with Copper T380A IUD: a single tertiary center experience — PMC5103111 — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5103111/
- Contraceptive Use and the Risk of Ectopic Pregnancy: A Multi-Center Case-Control Study — *PLOS One* (2015) — https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0115031

## Acute heavy-bleeding red flags (added 2026-08-30, for `PbacCard`'s urgent-guidance block)

The criterion Dashtaan **cannot** detect, which is why it is stated to the user instead:

- **Soaking through a pad or tampon every hour for more than two consecutive hours** — the standard
  urgent-care threshold, and the same rule `src/expert/safetyGate.js` encodes as
  `heavyBleedingSoakingPadsTwoHours`. It is a RATE. Dashtaan's PBAC tally is per-day cumulative and
  `days[iso]` carries no timestamps, so six soaked pads over twelve hours and six over three are
  indistinguishable to the engine. This is missing data, not a threshold that could be tuned.
- Accompanying blood-loss signs that warrant emergency assessment: dizziness, weakness, fainting or
  near-fainting, rapid heartbeat.
- Passing large clots repeatedly.

ACOG's patient guidance defines heavy menstrual bleeding as soaking through a pad or tampon every
1–2 hours, bleeding longer than 7 days, or passing large clots; the >2-consecutive-hours-at-hourly
form is the urgent subset.

Design consequence, recorded because it is the reason the block exists at all: a surface that
counts bleeding, scores it and compares it against a medical threshold implies that something is
monitoring for danger. Since the one pattern meaning *go now* is invisible to the app, the card has
to disclose that explicitly — otherwise its implied promise is false at exactly the moment it
matters most.

- Heavy Menstrual Bleeding — ACOG (patient FAQ) — https://www.acog.org/womens-health/faqs/heavy-menstrual-bleeding
- Management of Acute Abnormal Uterine Bleeding in Nonpregnant Reproductive-Aged Women — ACOG Committee Opinion — https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2013/04/management-of-acute-abnormal-uterine-bleeding-in-nonpregnant-reproductive-aged-women
- Screening and Management of Bleeding Disorders in Adolescents With Heavy Menstrual Bleeding — ACOG — https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2019/09/screening-and-management-of-bleeding-disorders-in-adolescents-with-heavy-menstrual-bleeding

## Symptom co-occurrence, PMDD confirmation cycles, and the C-PASS sufficiency rule (researched 2026-09-02)

> Prompted by an outside review asking whether the ⚠️/❌ verdicts in `engine.js` still held after
> the 2026-08-30 additions. Three findings, one of which corrects a claim this project had been
> repeating for a month.

### Symptom constellations vs. single symptoms (for `clinicalCoOccurrence`)

The direction behind `clinicalCoOccurrence` is supported, though its threshold is not:

- *Clinical diagnosis of endometriosis: a call to action* (Am J Obstet Gynecol, 2019) — the
  **constellation** of chronic pelvic pain, subfertility and dyspareunia produced the greatest
  increase in relative risk of endometriosis; the presence of any pain-related feature increased
  relative risk (p<0.001). Combinations carry more information than any single symptom.
- Comorbidity analysis / clustering of endometriosis patients in EHR cohorts (Cell Reports Medicine
  2025; medRxiv 2025) — clustering identifies meaningful subpopulations, reinforcing that
  co-occurrence patterns, not isolated symptoms, are what carry signal.

**What this does NOT license:** a count threshold. The literature names *which* constellations carry
risk; it does not say "N concurrent findings". Dashtaan's five axes are not any published cluster, so
`CO_OCCURRENCE_MIN_AXES=2` remains an unsourced number attached to a sourced principle. Do not let
this citation be read as validating the constant.

### PMDD requires two prospective cycles (for `PHASE_SYMPTOM_MIN_CYCLES`, and DRSP's prompt window)

DSM-5 requires prospective daily symptom ratings over **at least two consecutive symptomatic
cycles** to confirm PMDD, with a provisional diagnosis permitted before that; C-PASS operationalizes
the same two-cycle bar. Retrospective recall is explicitly unreliable for premenstrual symptoms,
which is the entire reason prospective charting is mandated.

Two consequences for Dashtaan, both favourable to what is already built:

1. **The DRSP prompt window ("two complete cycles", counted as three period starts) matches the
   diagnostic standard**, rather than being an arbitrary product choice. It was
   chosen as a product definition; it also happens to be DSM-5's.
2. **`PHASE_SYMPTOM_MIN_CYCLES=3` (notifications.js) deliberately exceeds it.** 2 is the recognized
   number for a *clinician-confirmed diagnosis*; an unprompted lock-screen message is a weaker
   context than that, so a stricter bar is the right direction. Anyone tempted to relax it to
   `symptomPatterns`' own 2-cycle floor should read this first.

### C-PASS and missing data

The C-PASS worksheet (Eisenlohr-Moul et al., *Am J Psychiatry* 2016; UNC Center for Women's Mood
Disorders) publishes **no** minimum-adherence rule; this was checked against the worksheet itself
after a search summary claimed a 3-of-7 rule. The `cpass` reference implementation (Symul &
Eisenlohr-Moul) hard-codes `n_obs_min <- 4`, but that is the package's choice, not the instrument's.
Dashtaan's `DRSP_ADHERENCE_RATIO = 5/7` is stricter than either and is a hand-chosen constant. Safe
direction (it under-reports sufficiency), real cost: users who log less often are told their data is
insufficient.

### ACOG PB 218 vs PB 114 — a citation-scope note (for `painPatternNote`)

`painPatternNote` cites ACOG Practice Bulletin 218 for its cyclic/non-cyclic branch point. PB 218 is
scoped to chronic pelvic pain **not completely explained by identifiable pathology**; ACOG's
evaluation and management of endometriosis lives in PB 114. The branch point itself is sound and
PB 218 does use the distinction — but if this note is ever extended toward endometriosis-shaped
reasoning, PB 114 is the correct bulletin. Also from the same pass, and useful for keeping the copy
honest: endometriosis patients experience CPP cyclically or non-cyclically in ~80% of cases, so the
*split* is informative while the *presence* of either is not rare.

### Sources

- Xiong X, Buekens P, Wollast E. *IUD use and the risk of ectopic pregnancy: a meta-analysis of
  case-control studies.* Contraception, 1995. (Pooled OR 1.06 vs non-pregnant controls; 10.63 vs
  pregnant controls; past use 1.40.) — already cited in the IUD/ectopic section above; re-verified
  against the primary meta-analysis 2026-09-02.
- *Clinical diagnosis of endometriosis: a call to action.* Am J Obstet Gynecol, 2019.
- Eisenlohr-Moul TA et al. *Toward the Reliable Diagnosis of DSM-5 Premenstrual Dysphoric Disorder:
  The Carolina Premenstrual Assessment Scoring System (C-PASS).* Am J Psychiatry, 2016.
- UNC Center for Women's Mood Disorders — C-PASS worksheet.
- *Premenstrual Disorders*, StatPearls / NCBI Bookshelf — DSM-5 two-cycle prospective requirement.
- ACOG Practice Bulletin 218, *Chronic Pelvic Pain* (Obstet Gynecol, 2020); ACOG PB 114,
  *Management of Endometriosis*.
- CDC STI Treatment Guidelines 2021 — vaginal discharge / vaginitis; NAAT for *T. vaginalis*.

## Is a pre-period spotting day "PMS"? Cycle day 1 vs premenstrual spotting — checked 2026-10-14

**Question:** when she spots for several days before her period, and her past cycles show
the same pattern, why does the app call those days PMS?

**Answer: the label is right, and the engine already follows the convention.**
- **Cycle day 1 is the first day of real bleeding; spotting does not start the period.** *A
  prospective evaluation of the impact of intermenstrual bleeding on natural fertility*
  (https://pmc.ncbi.nlm.nih.gov/articles/PMC4853238/; authors and journal not re-checked in this
  pass): menses needs at least one day of *bleeding*; cycle day 1 is "the
  first day of bleeding occurring during menses"; and "premenstrual spotting, even as little as one
  day of spotting prior to menses, was considered intermenstrual bleeding". In that framework it is
  luteal bleeding, so it still falls in the premenstrual (late-luteal) part of the cycle.
  `analyze V243` already pins this: two spotting days before real flow are premenstrual spotting,
  not the period start.
- **What "PMS" names.** The syndrome's criteria are affective and somatic symptoms in the luteal
  phase that resolve around the onset of bleeding. Bleeding or spotting is not one of them
  (summary of the ACOG/NIMH criteria: https://en.wikipedia.org/wiki/Premenstrual_syndrome; a
  secondary source, used here only for what the criteria list). So the *phase* chip «PMS» on a spotting day
  says she is in the days before her period, which is true. It does not say the spotting is a PMS
  symptom.
- **Decision: keep the PMS phase label on premenstrual spotting days.** The spotting itself already
  has its own surface (`spottingPatternNote`, Heitmann 2014 above).

## Sources checked for the *Blood* (Gunter 2024) follow-ups — 2026-11-12

The book prompted the questions; every claim below was checked against the source named, not the book.
Shipped as wiki copy only (see the blood-book follow-up list).

- **Menstrual synchrony — not supported.** Yang & Schank 2006 (*Hum Nat* 17(4), doi
  10.1007/s12110-006-1005-z); Ziomkiewicz 2006 (*Hum Nat*, doi 10.1007/s12110-006-1004-0). Both
  attribute apparent synchrony to cycle variability and chance overlap.
- **Seed cycling — no controlled trials** (Examine.com FAQ, an aggregator; re-check with a PubMed
  search at review).
- **"Post-pill PCOS" — not a diagnosis.** Teede et al. 2023, International PCOS guideline (*Hum Reprod*,
  doi 10.1093/humrep/dead156): hormonal contraception masks irregular cycles and lowers androgens;
  adolescents with features before or after the combined pill are "at increased risk" and reassessed.
- **Tampons.** Shearston et al. 2024 (*Environ Int*): 16 metals measured in 30 tampons from 14 brands;
  release and absorption not measured. FDA, July 2026 (Toxicological Sciences study + earlier
  commissioned literature review): trace metals present, amount released in use too small to cause
  harm. Dioxin: chlorine-free bleaching since the late 1990s, environmental traces remain; asbestos
  rumour never confirmed (National Center for Health Research, citing FDA).
- **COVID vaccines.** Edelman et al. 2022 (*BMJ Med*, doi 10.1136/bmjmed-2022-000297; n=19,622, Natural
  Cycles users): +0.71 day after dose 1, +0.56 after dose 2, +3.70 for two doses in one cycle; menses
  length unchanged; one-dose group back to baseline the next cycle; no difference by vaccine mechanism
  (mRNA, adenovirus vector, inactivated). EMA PRAC, October 2022: heavy menstrual bleeding added to
  Comirnaty and Spikevax product information, frequency unknown.
- **HPV vaccine.** Suzuki & Hosono 2018 (*Papillomavirus Res* 5:96–103, Nagoya, n=29,846): no increase
  in occurrence of any of 24 symptoms, including irregular menses and abnormal bleeding; hospital
  visits for those were more frequent among the vaccinated (authors: possibly health-seeking).
- **FHA / REDs.** Gordon et al. 2017, Endocrine Society guideline (*JCEM* 102:1413–39): exclude
  pregnancy first; diagnosis of exclusion; bone loss among the complications. Mountjoy et al. 2023,
  IOC consensus on REDs (*Br J Sports Med*, doi 10.1136/bjsports-2023-106994).
- **POI.** ESHRE/ASRM/CRE-WHiRL/IMS 2024 guideline (*Climacteric* 27(6):510–20, doi
  10.1080/13697137.2024.2423213): diagnosis by 4 months of absent/irregular periods plus a single raised
  FSH, repeat only if unclear. Prevalence about 4% (Vincent & Ee, *AJGP* 55(4), April 2026). Already
  in the wiki's menopause article; not re-written.
- **TENS.** Han et al. 2024, Cochrane CD013331.pub2: high-frequency TENS vs placebo/no treatment, mean
  difference −1.39 on 0–10 (95% CI −2.51 to −0.28), 10 RCTs, 345 women, low certainty (risk of bias);
  adverse events too sparse to estimate. Supersedes Proctor et al. 2002 (CD002123), which the book cites.
  Contra-indications from NHS leaflets (NHS 111 Wales; West Suffolk NHS). Market check, 2026-11-12:
  TENS units and "period massagers" are sold in Iran (emalls.ir, technolife.com, basalam.com).
- **Judging a pain treatment.** ACOG Committee Opinion 760 (2018): no improvement within 3–6 months of
  therapy → investigate secondary causes and adherence (adolescent scope).
- **App accuracy (not yet used).** Duane et al. 2016 (*J Am Board Fam Med* 29(4):508–11); Setton et al.
  2016 (*Obstet Gynecol* 128(1):58–63). For the fertile-window backtest plan.

## Sources checked for the menopause follow-ups (*The Menopause Manifesto*, *ROAR*) — 2026-11-13

Prompted by the two books; every claim checked against the source named. Shipped as wiki copy only.

- **Supplements for hot flushes — not recommended.** The Menopause Society 2023 nonhormone therapy
  position statement (*Menopause* 30(6):573–90, doi 10.1097/GME.0000000000002200): recommends CBT,
  clinical hypnosis, SSRIs/SNRIs, gabapentin, fezolinetant (Level I), oxybutynin, weight loss, stellate
  ganglion block; does not recommend supplements/herbal remedies, soy foods/extracts, equol, paced
  respiration, cooling, exercise, yoga and others; hormone therapy remains first line.
- **Black cohosh.** LiverTox (NIH, updated 2025-04-15): products labelled black cohosh implicated in
  acute liver injury, some leading to transplant or death; idiosyncratic, not inherently hepatotoxic;
  >1,200 trial patients without liver injury. Product authenticity is a confounder (case reports).
- **Compounded bioidentical hormones.** NASEM 2020, *The Clinical Utility of Compounded Bioidentical
  Hormone Therapy*: insufficient evidence of safety and effectiveness; marketing claims unsupported;
  serum/saliva testing to individualise dosing unsupported; restrict to patients who cannot use an
  approved product. The Menopause Society 2022 HT statement: avoid compounded HT.
- **Urinary incontinence.** NICE NG123 (2019): bladder diary ≥3 days; supervised pelvic floor muscle
  training ≥3 months for stress/mixed; bladder training ≥6 weeks for urgency/mixed; caffeine reduction
  trial for overactive bladder; intravaginal oestrogen for OAB in postmenopausal women with vaginal
  atrophy; do not offer systemic HRT to treat incontinence.
- **Sleep.** CBT-I first line for chronic insomnia (AASM/ESRS guidelines; menopause-specific RCTs
  summarised in a 2024 scoping review, PMC11595697). Sleep apnoea more common after menopause (Sleep
  Foundation, secondary).
- **Mood.** Maki et al. 2018, *Guidelines for the evaluation and treatment of perimenopausal
  depression* (Menopause; J Womens Health, doi 10.1089/jwh.2018.27099.mensocrec): window of
  vulnerability even without prior depression; antidepressants and psychotherapy first line; estrogen
  not approved for depression; insufficient evidence for botanicals; treat co-occurring sleep
  disturbance and night sweats.
- **Cognition.** Greendale et al. 2009, SWAN (*Neurology* 72:1850–7; n=2,362, 4 years): learning gains in
  processing speed and verbal memory smaller in perimenopause, rebounding postmenopause.
- **Bleeding in the transition.** ACOG Practice Bulletin 128 (2012, reaffirmed 2024): endometrial
  sampling first-line for abnormal uterine bleeding in women older than 45. NICE NG88: biopsy for
  persistent intermenstrual bleeding, age ≥45 with treatment failure or ineffective treatment.
- **Not adopted (*ROAR*).** Phase-based training and fuelling: contradicted by McNulty et al. 2020 and
  Colenso-Semple et al. 2023, already cited in the `cycle-exercise` article.

## Stopping contraception in the transition — checked 2026-11-29

Shipped as two `menopause` wiki questions (fa + en, unreviewed). Every age rule is the guideline's,
read in the guideline itself, not taken from the books in the blood-book follow-up list.

- **FSRH, *Contraception for Women Aged Over 40 Years*** (August 2017, amended July 2023;
  fsrh.org). Its stated review date (October 2022) has passed; the July 2023 amendment is the current
  version, and no newer one was found on 2026-11-29. Re-check before editing the copy.
  - **Table 8, stopping contraception.** Non-hormonal: age 40–50, stop after 2 years of amenorrhoea;
    over 50, after 1 year. Combined hormonal: can be continued to 50, then stop and switch to a
    non-hormonal method or IMP/POP/LNG-IUS. Progestogen-only injectable: from 50, counsel about
    switching. IMP, POP, LNG-IUS: can be continued to 50 and beyond, stop at 55; over 50 with
    amenorrhoea and wishing to stop before 55, FSH can be checked: if >30 IU/L, stop after 1 more
    year; if premenopausal, continue and recheck in a year. Footnote: a 52 mg LNG-IUS inserted at ≥45
    can stay until 55.
  - **§6.2.** "In general, all women can cease contraception at the age of 55"; spontaneous conception
    after this age is exceptionally uncommon even with some bleeding. Cu-IUDs inserted at or after 40
    can stay until menopause. IUC should not be left in indefinitely: a forgotten device can
    occasionally become a focus of infection.
  - **§2, §6.1.** Isolated FSH, estradiol and LH can be misleading in the perimenopause and should
    not be the basis for advice on stopping; ovulation may still occur. CHC and HRT suppress
    estradiol and gonadotrophins, so levels cannot inform menopausal status. HRT is not contraception.
- **NHS Lothian RefHelp, menopause / stopping contraception:** the 1-year rule after 51 "does NOT apply
  to individuals who are amenorrhoeic while using hormonal contraception or HRT". Used for the copy's
  "no periods on a hormonal method does not mean menopause".
- **Deliberately not claimed:** anything about AMH (the guideline says nothing about it), DMPA's FSH
  timing (dropped for length; the copy routes injection users to switch at 50), and "pull-out
  bleeds are not periods" (true, but not in these sources).

## Arousal fluid vs cervical mucus — the mucus picker's hint — checked 2026-12-05

- **RHNTC, *Fertility Awareness-Based Methods — Counseling Tips for Providers*** (rhntc.org): secretions are
  observed throughout the day, particularly before and after urination. Used for the hint's action: base today's
  log on what she saw or felt at other times of day, for example when using the toilet.
- **Vaginal lubrication** rises near ovulation AND during arousal (Wikipedia, *Vaginal lubrication*), so the copy
  must never tell her to dismiss aroused days. Arousal fluid is a vaginal-wall transudate; cervical mucus comes from
  the cervical crypts (fertility-specialist answer, HealthTap) — background only, not claimed in copy.
- **Deliberately not claimed:** any rule for telling the two apart (e.g. "arousal fluid dries within an hour") —
  no method source found. Semen and lubricant up to a day after sex: Sensiplan / Billings teaching.

## Bleeding after ≥12 months without a period, ferritin, progestin-only pill windows, wearables — checked 2026-12-22

**How each source was read is stated.** "Extract" means a search result's text of that page, not the whole page.
Only the first item is built (its card copy is unreviewed: the clinical-copy review list). Any other copy based on this needs
clinical review first.

### Bleeding after ≥12 months without a period (built 2026-12-22: `bleedAfterLongGapFor`)

- NICE defines postmenopausal bleeding as unexplained bleeding more than 12 months after periods stopped because of
  menopause. Aged 55 and over: urgent suspected-cancer referral. Under 55: consider it.
  [GPnotebook's summary of NICE](https://gpnotebook.com/en-GB/pages/gynaecology/unscheduled-bleeding-whilst-on-hrt)
  (page read; NG12 itself was not).
- Pooled endometrial cancer risk among women with postmenopausal bleeding: **9% (95% CI 8–11%)**, 129 studies, 40,790
  women; 7% with hormone therapy, 12% without.
  [Clarke 2018, JAMA Intern Med](https://pubmed.ncbi.nlm.nih.gov/30083701/) (abstract). Use it to justify a prompt;
  **never show the number to her.**
- 🔴 **Hormone therapy must not silence such a prompt.** More than six months after starting, bleeding on continuous
  combined HRT after a bleed-free spell should lead to an ultrasound referral.
  [British Menopause Society FAQ, June 2026](https://thebms.org.uk/wp-content/uploads/2026/06/02-NEW-BMS-GUIDELINE-FAQs-Management-of-unscheduled-bleeding-HRT-JUNE2026-B.pdf)
  (page read).
- ⚠️ These sources are about women after menopause. Dashtaan stores no age, so a 12-month gap can also be PCOS,
  another cause of absent periods, contraception, or a user who stopped logging.

### Ferritin with heavy bleeding (the HMB tool already recommends it)

- NICE removed its 2007 advice against routine serum ferritin testing in **July 2026**, citing the risk of iron
  deficiency. A full blood count is still advised for every woman with heavy bleeding.
  [NG88, updated 7 July 2026](https://www.nice.org.uk/guidance/ng88/resources/heavy-menstrualbleeding-assessment-and-management-pdf-1837701412549)
  (page read). It removed the advice against; it did not add a recommendation for.

### Progestin-only pill windows (the wiki already covers this)

- Still protected if taken within **3 hours** (traditional), **12 hours** (desogestrel) or **24 hours** (drospirenone) of the
  usual time. [NHS](https://www.nhs.uk/contraception/methods-of-contraception/progestogen-only-pill/how-to-take-it) (page
  read). `shortActing` holds these together with the combined pill, patch and ring.

### Wearable temperature (decided against, 2026-12-22)

- Oura's own validation: 1,155 cycles, 96.4% of ovulations detected, mean error 1.26 days; 1.7 days in cycles of ≥36 days.
  Every cycle had a positive LH test, so **cycles without ovulation were never tested**, and the authors say it is not
  intended for people who often do not ovulate. All three authors are Oura employees.
  [Thigpen 2025, JMIR](https://www.jmir.org/2025//e60667/) (page read).

### Not confirmed — do not quote as fact

- **Iran's cervical screening programme.** Papers mostly say Pap tests at 30–59 every 3–5 years
  ([PMC10719694](https://pmc.ncbi.nlm.nih.gov/articles/PMC10719694/), extract); one says it ends at 65
  ([Frontiers 2023](https://www.frontiersin.org/journals/oncology/articles/10.3389/fonc.2023.1132369/xml), extract). No current
  Ministry document was found.
- **Ulipristal in Iran.** One pharmacy article says it is not sold. No official register was checked.
- **A desogestrel-only pill in Iran.** Only combined pills containing desogestrel were found.
- **Final US (USPSTF) cervical guidance.** Only the December 2024 draft was found.
- **WHO's 2025 text on late injections.** The 4th edition exists; that section was not read.

## Iron testing without heavy bleeding — checked 2026-12-26

- FIGO, September 2023: regular iron testing for all girls and women of reproductive age from menarche, ferritin preferred; anaemia is a LATE sign of low iron; food insecurity, malabsorption and parasites are causes too.
  No ferritin cut-off given. [FIGO statement](https://www.figo.org/resources/figo-statements/iron-deficiency-and-anaemia-women-and-girls) (page read through a summariser).
- Tiredness, shortness of breath and paler skin are listed symptoms of iron deficiency anaemia; a full blood count is the usual first test.
  [NHS](https://www.nhs.uk/conditions/iron-deficiency-anaemia/) (extract).
- ⚠️ Neither says how to score a questionnaire where these symptoms are the only yes. The emergency signs in our result are general advice, not from these pages.
