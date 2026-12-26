/* =============================================================================
   Dashtan cycle engine — pure, framework-free module (no React/JSX).
   Extracted from App.jsx so it can be imported by the app AND unit-tested directly
   (tests now import this module instead of regex-slicing the JSX file).
   Date helpers come from ./date-core.js (the single source shared with format.js);
   todayISO is settable via setToday() for deterministic tests.
   ============================================================================= */
// Date helpers: ONE source, src/date-core.js (extracted 2026-08-22 — they used to be
// copy-pasted here and in format.js, with a standing "fix both" gotcha and nothing
// enforcing it). date-core.js imports nothing, so engine.js stays as dependency-free
// as it was. Re-exported at the bottom of this file so the engine's public surface is
// unchanged for every existing consumer and test.
import { pad, dISO, isoTime, addISO, diff, todayISO, setToday, _getRawToday } from './date-core.js';

const median=arr=>{if(!arr.length)return null;const s=[...arr].sort((a,b)=>a-b);const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};

// Symptom id canonicalization — maps legacy per-bucket ids (the old pp_* post-period set,
// and any duplicate-by-name ids) onto a single canonical id, so analysis and display pool
// the same symptom regardless of which legacy field it was logged in. Lives inside the
// engine block (between `const median=` and `6. ICONS`) so it is extracted for unit tests.
const SYMPTOM_CANON={
  pp_cramps:'cramps', pp_stomach:'stomach', pp_pelvic_heavy:'pelvic_heavy',
  pp_bloating:'bloating', pp_digestive:'digestive', pp_fatigue:'fatigue',
  pp_headache:'headache', pp_backache:'backache', pp_breast_tender:'breast_tender',
  pp_dizziness:'dizziness', pp_brainfog:'brainfog', pp_mood:'mood_swings',
};
const canonSym=id=>SYMPTOM_CANON[id]||id;
// all stored ids (canonical + legacy aliases) that map to a given canonical id
const symAliases=cid=>{ const out=[cid]; for(const k in SYMPTOM_CANON){ if(SYMPTOM_CANON[k]===cid&&k!==cid) out.push(k); } return out; };

// Symptoms deliberately kept OUT of the premenstrual/baseline symptomPatterns classifier. For these,
// the classifier's verdicts would mislead. ovulation_pain is mid-cycle (ovulation window), so
// "not cycle-linked" is actively wrong. The 'midcycle' verdict (2026-11-23) does not lift this: the
// chip already names its own timing, and a history that misses the mid window would still fall
// through to 'recurring'.
//
// The vulvovaginal trio (added 2026-08-17) is excluded for the OPPOSITE reason: not because a
// pattern read is meaningless for them, but because they get a better one. Their diagnostically
// interesting shape is POST-menstrual clustering, a bucket this classifier does not have — its
// baseline window swallows those days into "mid-cycle" and would report the cleanest possible
// post-menses cluster as 'recurring' (= not cycle-linked), the exact opposite of the truth. They
// run through analyze()'s vaginalSymptomNote detector instead; see that block for the full
// reasoning. Running both would be worse than running neither — two systems labelling the same
// symptom eventually contradict each other on the same screen.
const VAGINAL_SYMPTOM_IDS=['vaginal_burning','vaginal_itching','vaginal_dryness'];
const SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER=new Set(['ovulation_pain',...VAGINAL_SYMPTOM_IDS]);

// DRSP/C-PASS item-level scoring (phase 4, DRSP_ITEM_LEVEL_SPEC.md §5-6). These two sets duplicate
// src/drsp.jsx's DRSP_ITEMS catalog (the `n`/`scored`/`core` fields only) rather than importing it —
// engine.js stays a dependency-free, framework-free module (AGENTS.md: "no React, no JSX"; it
// currently has zero imports), matching the existing SYMPTOM_CANON/date-helper duplication pattern
// this codebase already accepts elsewhere. Kept honest by test/drsp-engine-sync.test.js, which loads
// BOTH files and cross-checks these sets against the real catalog — a divergence fails loudly rather
// than silently mis-scoring.
const DRSP_SCORED_NS=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,21]); // 20 scored items (excludes 20,22,23,24 — §4a)
// WIDENED 2026-09-05 from {1,4,5,7} to all EIGHT items drsp.jsx marks `core: true` (task 8).
//
// The old value was `DRSP_CORE_IDS` — which drsp.jsx defines as "the 4 core items shown on SCREEN 1
// of the hybrid layout". That is a UI grouping, and using it as the adherence gate conflated a
// screen with a scoring rule. The four items it leaves out (2 hopelessness, 3 worthlessness/guilt,
// 6 rejection sensitivity, 8 interpersonal conflict) are core-domain items by the catalog's own
// `core: true` flag, and are exactly the app's screen 2.
//
// Demonstrated: four cycles with DRSP filled in on EVERY day —
//     items 1,4,5,7 (the old set)          spans=4  adherent=3  premRated=9/7
//     items 2,3,6,8 (also all core:true)    spans=4  adherent=0  premRated=0/7
// A woman who filled in the form perfectly, every day, for four cycles, on four items her own app
// labels core, got zero adherent spans and zero output — silently, because the span is `continue`d
// with nothing surfaced.
//
// This can only ever INCREASE the number of scored spans. It also moves back toward C-PASS, whose
// own cycle-level gate counts a day when at least one of ANY of the 24 items is rated; restricting
// to core items at all is already a Dashtan deviation, and restricting further to four of the eight
// was a second, undocumented narrowing on top of it.
//
// test/drsp-engine.test.js now pins this against `DRSP_ITEMS.filter(i => i.core)` rather than
// against DRSP_CORE_IDS — which is why the drift was invisible before: the guard was comparing the
// screen-1 set to itself. DRSP_CORE_IDS stays as it is and keeps its UI meaning (DrspCoreDomainChart).
const DRSP_CORE_NS=new Set([1,2,3,4,5,6,7,8]); // every core-DOMAIN item — depression{1,2,3}, anxiety{4}, mood lability{5,6}, anger{7,8}

// The 5-of-7 adherence/sufficiency figure (§6.4) is an UNSOURCED JUDGMENT CALL. See AGENTS.md's
// magic-number list and the constants provenance record.
//
// ✅ RESOLVED 2026-09-07 BY READING THE WORKSHEET ITSELF — and the answer restores the ORIGINAL
// claim that two later "corrections" had overturned. The UNC C-PASS Cycle-Level Worksheet
// (med.unc.edu/psych/wmd, Eisenlohr-Moul 2016) was fetched and read in full. **It publishes NO
// missing-data rule.** Every one of its ten steps is a computation over whatever ratings exist —
// "calculate the premenstrual mean by averaging the item ratings in the premenstrual phase" — with
// no minimum count of rated days stated anywhere, for either phase.
//
// So the history here, which is the actual lesson:
//   - the original comment said C-PASS publishes no missing-data rule. TRUE.
//   - 2026-09-02 called that FALSE and wrote "3 of 7", from a search summary.
//   - 2026-09-04 called THAT false and wrote "4 of 7", from a different search summary.
//   - Both figures are absent from the worksheet. The "4" is real but it is `n_obs_min <- 4` in the
//     `cpass` R package (Symul & Eisenlohr-Moul) — a REFERENCE IMPLEMENTATION's own choice, not the
//     instrument's published rule. An implementation detail was twice promoted to a citation.
// **Two independent passes agreeing did not make it true**; they agreed because they were reading
// the same secondary material, and neither opened the PDF. Reverting a correct statement takes the
// same evidence as making one.
//
// What this means for the 5/7 figure below: it is an unsourced Dashtan judgment call in a vacuum,
// exactly as originally recorded — NOT "stricter than the instrument's own bar", because the
// instrument states no bar to be stricter than. It is still the safe direction (it under-reports
// rather than over-reports), and loosening a clinical sufficiency gate is still a deliberate product decision.
//
// Two things the worksheet DOES settle, both checked against the code above:
//   - Its phases are "days -7 to -1" and "days 4 to 10", i.e. BOTH exactly 7 days. That is the
//     fixed window the variable-width note below deviates from, now confirmed rather than assumed.
//   - Its four per-item dimensions are premMax>=4, >=2 days rated >=4, change >=30% of scale range,
//     postMax<=3 — which is what `dims` implements, verbatim. ⚠️ Note the worksheet CONTRADICTS
//     ITSELF on the fourth: the prose instructions say "if the rating is <=4, circle Y" while the
//     scoring grid says "IF <=3, CIRCLE Y". Dashtan follows the GRID (<=3), the stricter reading and
//     the one that is the operative scoring table. Recorded because it is a real ambiguity in the
//     primary source, not a Dashtan choice anyone should silently "fix".
//
// A SECOND judgment call, made here and not resolved by the spec text: §6.4 writes "5 of the 7
// premenstrual days", but Dashtan's premenstrual window is variable-width (luteal-anchored, §5) —
// it can run 7 to 17+ days wide, not a fixed 7. Applying a flat "5" regardless of width would let a
// long-luteal user's 15-day window pass adherence at 33% coverage, far looser than the ~71% the
// figure implies. Scaled proportionally instead: ceil(5/7 * windowLen). The postmenstrual window is
// ALWAYS exactly 7 days (day 4-10, fixed), so this reduces to exactly 5 there — matching the spec's
// literal figure verbatim. The premenstrual window is NEVER literally 7 days under Dashtan's own
// deviation (premB = start+1, not C-PASS's day -1, per §5) — even the cold-start fallback
// (start-7 .. start+1) is 9 days wide, requiring 7 of 9. Record this alongside the base figure —
// neither the 5/7 ratio nor its application to a variable-width window is validated.
const DRSP_ADHERENCE_RATIO=5/7;
const drspMinRatedDays=windowLen=>Math.ceil(DRSP_ADHERENCE_RATIO*windowLen);

// PBAC / Higham chart (Pictorial Blood Loss Assessment Chart, added 2026-08-09). Per-day tally of
// pads/tampons/clots/flooding logged on bleed days, summed per bleedEpisode below. Unlike DRSP
// above (a 24-item mood/symptom instrument scored per premenstrual/postmenstrual SPAN), this is a
// single validated scoring formula with no adherence gate — every value the maintainers proposed was
// verified directly against the original instrument (Higham, O'Brien & Shaw 1990) and the
// placement research in the screening questionnaires assessment: pad light/moderate/
// saturated = 1/5/20, tampon light/moderate/saturated = 1/5/10, clot small/large = 1/5, one
// flooding episode = 5. A cycle total >=100 is the instrument's own published correlate of
// menorrhagia (>80mL measured blood loss) — not a Dashtan-tuned threshold, so (unlike the
// hand-tuned magic numbers AGENTS.md tracks elsewhere in this file) it is not swept by
// scripts/param-sweep.cjs and must not be adjusted without a new citation.
//
// 🔴 THE NUMBERS ARE CITED CORRECTLY; THE CONFIDENCE AROUND THEM WAS NOT (corrected 2026-09-07,
// decision D2 — research pass 17 of 2026-09-04, the 2026-09-04 engine modernisation review). Every
// sentence above is true and stays. What was missing is that "verified against the primary
// literature" describes ONE study. Higham 1990 reports sensitivity 86% / specificity 89%; two
// later systematic reviews pool it at sensitivity 58–98% and **specificity 7.5–97%**, LR+ 1.1–7.8.
// A specificity of 7.5% means the chart flagged nearly everyone; an LR+ of 1.1 is close to
// uninformative. The reviews name the causes, and TWO of them land squarely on this
// implementation:
//   (a) THERE ARE NO PICTURES. It is the PICTORIAL chart; the illustrations are the calibration
//       that makes "moderate" mean the same thing for every user, and they are what 1990
//       validated. Dashtan ships three bare words, so the 4x step from padModerate(5) to
//       padSoaked(20) rests on an unanchored self-judgement. Partly mitigated 2026-09-07 by
//       adding TEXTUAL staining anchors under each counter (pbac.hint.* — see PbacCounterRow).
//       Deliberately text and not images: bundle cost on low-end Android, and under this app's
//       coercion threat model a page of soaked-pad diagrams is a far louder tell than a number.
//       An honest partial restoration, NOT the instrument.
//   (b) PRODUCT ABSORBENCY IS UNMODELLED. Higham's weights encode specific 1990 UK products;
//       there is no product-type field here, and the reviews flag exactly that as limiting
//       transferability.
// So: read the weights as a CITED FORMULA and the resulting number as a STRUCTURED ESTIMATE, not
// as a measurement. Do not "improve" the weights — they are not ours to tune — and do not read the
// >=100 threshold as carrying Higham's 89% specificity in this app.
const PBAC_WEIGHTS=Object.freeze({
  padLight:1, padModerate:5, padSoaked:20,
  tamponLight:1, tamponModerate:5, tamponSoaked:10,
  clotSmall:1, clotLarge:5,
  flooding:5,
});
const PBAC_MENORRHAGIA_THRESHOLD=100;
// Pure scoring function — reused by the DayEditor input (live running total as she taps counters)
// and by analyze()'s per-episode aggregation below, so the two can never disagree on the formula.
// Missing groups/counts default to 0 rather than throwing, since a day may log only some fields.
function pbacDayScore(pbac){
  if(!pbac||typeof pbac!=='object') return 0;
  const p=pbac.pads||{}, t=pbac.tampons||{}, c=pbac.clots||{};
  return (p.light||0)*PBAC_WEIGHTS.padLight + (p.moderate||0)*PBAC_WEIGHTS.padModerate + (p.soaked||0)*PBAC_WEIGHTS.padSoaked
       + (t.light||0)*PBAC_WEIGHTS.tamponLight + (t.moderate||0)*PBAC_WEIGHTS.tamponModerate + (t.soaked||0)*PBAC_WEIGHTS.tamponSoaked
       + (c.small||0)*PBAC_WEIGHTS.clotSmall + (c.large||0)*PBAC_WEIGHTS.clotLarge
       + (pbac.flooding||0)*PBAC_WEIGHTS.flooding;
}

// MRS (Menopause Rating Scale, Heinemann et al. — added 2026-08-09, see
// the screening questionnaires assessment). 11 items, canonical numbers 1-11 (the
// instrument's own official order, matching menopause-rating-scale.info), each scored 0 (none) to
// 4 (very severe), grouped into 3 subscales exactly as published. Kept as metadata only — engine.js
// does NOT run analyze() over mrsAssessments (see the field's own comment in sanitizeMrsAssessments
// below for why: it's a periodic self-report with no day-key, structurally unlike every other
// analyze() input, closer to the tests/doctors/visitRecords archive fields than to `drsp`). Exported
// so src/MrsSettings.jsx (the entry form) and tabs/Insights.jsx (the trend display) share one
// definition instead of duplicating item order/domain assignment.
// NOTE ON COPY: the `label`/`desc` strings below are Dashtan's own Persian rendering of the item
// names AND the instrument's own official item descriptors (the parenthetical elaboration each
// item carries in the published English MRS, e.g. item 2's "unusual awareness of heart beat, heart
// skipping, heart racing, tightness") — not invented Dashtan copy, just translated. A validated
// Persian MRS translation exists (Allahverdipour et al. 2020, IJWH; Jahangiry et al. 2020, BMC
// Women's Health) but this pass could not retrieve its verbatim item wording (both papers describe
// the translation methodology in English; neither PMC/SpringerLink page was fetchable to confirm
// the exact translated phrasing). These labels/descs should be checked against that published
// translation's actual wording before shipping — same NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED bar
// as everything else on AGENTS.md's clinical-copy list, flagged explicitly here because the whole
// point of choosing MRS over the other 8 candidates was that an existing validated translation
// should have LOWERED this review burden, and until the wording is actually checked against it,
// that benefit hasn't been realized yet.
//
// `desc` was added 2026-08-09 (same day as the first build) after the maintainers flagged the original
// bare-one-word item labels as too thin to answer meaningfully ("مشکلات خواب" alone doesn't tell
// her whether trouble falling asleep counts, or only waking early) — every item now carries the
// instrument's own official elaboration, matching the pattern item 2 alone had in the first pass.
const MRS_ITEMS=Object.freeze([
  {n:1, domain:'somatic', labelKey:'mrsItem.n1.label', descKey:'mrsItem.n1.desc'},
  {n:2, domain:'somatic', labelKey:'mrsItem.n2.label', descKey:'mrsItem.n2.desc'},
  {n:3, domain:'somatic', labelKey:'mrsItem.n3.label', descKey:'mrsItem.n3.desc'},
  {n:4, domain:'psychological', labelKey:'mrsItem.n4.label', descKey:'mrsItem.n4.desc'},
  {n:5, domain:'psychological', labelKey:'mrsItem.n5.label', descKey:'mrsItem.n5.desc'},
  {n:6, domain:'psychological', labelKey:'mrsItem.n6.label', descKey:'mrsItem.n6.desc'},
  {n:7, domain:'psychological', labelKey:'mrsItem.n7.label', descKey:'mrsItem.n7.desc'},
  {n:8, domain:'urogenital', labelKey:'mrsItem.n8.label', descKey:'mrsItem.n8.desc'},
  {n:9, domain:'urogenital', labelKey:'mrsItem.n9.label', descKey:'mrsItem.n9.desc'},
  {n:10, domain:'urogenital', labelKey:'mrsItem.n10.label', descKey:'mrsItem.n10.desc'},
  {n:11, domain:'somatic', labelKey:'mrsItem.n11.label', descKey:'mrsItem.n11.desc'},
]);
const MRS_DOMAINS=['somatic','psychological','urogenital'];
// Severity scale — the instrument's own 5-point anchors (0 none .. 4 very severe), no invented
// elaboration beyond the official words themselves (unlike DRSP_SCALE in drsp.jsx, which carries a
// clinician-reviewed `gloss` per point — the published MRS doesn't define one, so adding our own
// would be inventing instrument content, not translating it). Exported so MrsSettings.jsx's picker
// and any future display share one definition — this is also the fix for the picker rendering bare
// numbers with no text anchor at all in the first pass (the maintainers' report), which was a real bug, not
// a design choice: `{v,label}` existed in that file already but the button only rendered `v`.
const MRS_SEVERITY_SCALE=Object.freeze([
  {v:0, labelKey:'mrsScale.v0.label'},
  {v:1, labelKey:'mrsScale.v1.label'},
  {v:2, labelKey:'mrsScale.v2.label'},
  {v:3, labelKey:'mrsScale.v3.label'},
  {v:4, labelKey:'mrsScale.v4.label'},
]);
// Pure scoring helper — total 0-44, plus each subscale's own sum (0-16 somatic, 0-16
// psychological, 0-12 urogenital). Missing items score 0, same "absent = unrated, not zero-in-the-
// clinical-sense, but this function's job is arithmetic" posture sanitizeMrsAssessments documents.
function mrsScoreFor(items){
  const out={total:0, somatic:0, psychological:0, urogenital:0};
  if(!items||typeof items!=='object') return out;
  for(const {n,domain} of MRS_ITEMS){
    const v=items[String(n)];
    if(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=4){ out.total+=v; out[domain]+=v; }
  }
  return out;
}

// ISO-date max/min ("which date is later/earlier"). YYYY-MM-DD strings compare correctly
// lexically, so a plain string compare suffices. Null-safe: a null operand yields the other.
const laterISO=(a,b)=> a==null?b : b==null?a : (a>=b?a:b);
const earlierISO=(a,b)=> a==null?b : b==null?a : (a<=b?a:b);
// Variance-aware luteal buffer (PENDING_WINDOW_PROPOSAL §2.2). Separate value from
// personalLuteal and its [9,17] clamp are untouched. lutealSD estimates the standard deviation of
// THIS user's luteal-phase length, used to widen the pending floor. It replaces the old ad-hoc
// ceil(spread/2) buffer with a literature-grounded prior (Lenton n=327: SD 1.41; npj Digital
// Medicine 612k-cycle cohort: SD ~2.4, larger for long cycles) blended with the user's own
// observations via empirical-Bayes-style shrinkage — so few samples lean on the cited population
// SD rather than over-trusting 2–3 noisy readings.
function lutealSD(lutealObs, cycleLength){
  const priorSD = cycleLength<=24 ? 1.8 : cycleLength>=35 ? 2.4 : 1.6;
  if(lutealObs.length===0) return priorSD;
  const mean=lutealObs.reduce((a,b)=>a+b,0)/lutealObs.length;
  const sampleSD=Math.sqrt(lutealObs.reduce((a,b)=>a+(b-mean)**2,0)/lutealObs.length);
  const w=lutealObs.length/(lutealObs.length+3); // shrinkage weight toward the prior
  return w*sampleSD + (1-w)*priorSD;
}
// lutealSD() above is now a FALLBACK ONLY (see CONFORMAL_MIN_RESIDUALS below): a hand-tuned
// literature-blended SD estimate, used only when a user doesn't yet have enough of her own
// residual history for a genuine empirical quantile. Its three priors (1.8/1.6/2.4) and internal
// shrinkage denominator (3) are exactly the "three lutealSD priors" / "k=3" the 2026-09-04
// modernisation audit (the 2026-09-04 engine modernisation review) flagged as unlabelled, hand-tuned, and
// circular with `confidence` — see the split-conformal implementation below, which supersedes it
// as the PRIMARY width mechanism wherever there is enough calibration data to trust one.

// ---- Split (inductive) conformal prediction — width from her own residuals, not a hand-tuned prior.
// Algorithm (Vovk/Lei et al.): given a set of
// nonconformity scores (here, |actual - predicted| from the user's OWN past cycles, using the exact
// point-estimate formula the engine is about to apply again), the ceil((n+1)*coverage)-th smallest
// score is a half-width that guarantees >=coverage marginal coverage under exchangeability, by
// construction — no distributional assumption, no fitting. This is what replaces the old
// x1.15 ceiling multiplier and the lutealSD*1.5 floor buffer: instead of picking a width and then
// (circularly) checking whether it happens to hit often enough, the width IS the quantile of how
// often past predictions of this same kind were off by how much.
//
// CONFORMAL_TARGET_COVERAGE is deliberately NOT the per-branch `confidence` number computed
// elsewhere in analyze() — reusing it here would just reintroduce the same circularity in a new
// shape (pick a confidence -> pick a width -> that width's hit-rate "validates" the confidence).
// 0.8 is a fixed, stated target: "we want the window to contain the real date about 80% of the
// time for a user with enough history to measure it," independent of the separately-computed
// confidence label shown to her (D5 — whether to also retune that display number — is explicitly
// out of scope here).
const CONFORMAL_TARGET_COVERAGE=0.8;
// Below this many residual samples the empirical quantile is too coarse to trust (a handful of
// values can only ever land on a handful of possible quantiles) — the 2026-09-04 engine modernisation review's
// own stated honest limit ("below ~8 cycles ... fall back to the current behaviour and say so").
// Both call sites below fall back to the pre-existing hand-tuned formula under this threshold, so
// a low-data user's behaviour is BYTE-IDENTICAL to before this change.
const CONFORMAL_MIN_RESIDUALS=8;
// Split-conformal empirical quantile: the ceil((n+1)*coverage)-th smallest nonconformity score,
// clamped to the largest available (never extrapolate past the observed residuals). Pure, no
// mutation of the input. Returns null on empty input so callers can detect "not enough data" and
// fall back explicitly rather than silently treating null as zero.
function conformalQuantile(residuals, coverage){
  if(!residuals || !residuals.length) return null;
  const sorted=[...residuals].sort((a,b)=>a-b);
  const n=sorted.length;
  const rank=Math.min(n, Math.max(1, Math.ceil((n+1)*coverage)));
  return sorted[rank-1];
}

// Last peak-type ('eggwhite') mucus day from cycleStart through endISO inclusive, or null. Used by the
// Sensiplan double-check (mucusCorroboratesShift) so luteal-phase egg-white patches logged AFTER the
// thermal shift was confirmed cannot displace the ovulatory peak. See the ⚠️ note at that call site.
function lastPeakMucusOnOrBefore(days, cycleStart, endISO){
  let peak=null;
  for(let sd=cycleStart; diff(sd,endISO)>=0; sd=addISO(sd,1)){
    if(days[sd]?.mucus==='eggwhite') peak=sd;
  }
  return peak;
}

// fertileWindowModeFor (added 2026-10-08) — which question the CURRENT cycle's fertile window answers
// while ovulation is still unconfirmed (ovulationStatus 'pending'). Two different questions had been
// sharing one window since 2026-09-25:
//   'conservative' — "which days can she not yet treat as low-risk?" The symptothermal rule: once her
//     signs have opened the window, no later day is known to be infertile until a thermal shift
//     confirms ovulation, so forecast.js holds the window open to the day before the predicted period.
//   'estimate' — "which days is she most likely fertile?" forecast.js closes the window from her own
//     signs (peak mucus, LH surge) and the calendar estimate.
// Conservative for anyone who told the app that avoiding a pregnancy matters to her — goal «پیشگیری»,
// or the `avoid` intent («شناختن روزهای پرخطر بارداری برام مهمه») — and for a live missed dose or
// emergency contraception, where the risk has re-opened whatever her goal says. The goal test is an
// ALLOWLIST of the goals that do not ask about avoiding pregnancy, so an unknown or future goal value
// fails closed into the conservative window (playbook §6c), never into the narrower one.
// Display-only: nothing in the engine reads it, so fertileStart/fertileEnd/phase are unchanged.
// `intents` comes from displayProfile, so under decoy (intents: []) the `avoid` tick does not leak
// through a visibly different calendar.
const ESTIMATE_WINDOW_GOALS=new Set(['track','conceive']);
function fertileWindowModeFor({trackingGoal, intents, missedDoseActive, emergencyContraceptionActive}){
  const avoids = !ESTIMATE_WINDOW_GOALS.has(trackingGoal)
    || (Array.isArray(intents) && intents.includes('avoid'))
    || !!missedDoseActive || !!emergencyContraceptionActive;
  return avoids ? 'conservative' : 'estimate';
}
// Billings/Sensiplan quality ladder for the PEAK of this cycle's mucus (added 2026-10-08). Peak Day is
// the last day of the most fertile-type mucus she observed; when she never sees egg-white, it is the
// last day of the best quality she did see. `dry` is not a grade — it is the infertile baseline.
// `moist` (2026-12-05, worklist item 9) is Sensiplan's `f`: a damp FEELING with nothing seen. It is the
// lowest grade, so it is Peak Day only when nothing better was seen; grades are only ever compared.
const MUCUS_GRADE={moist:1, sticky:2, creamy:3, eggwhite:4};

// Calendar-aware thermal-shift detector within a date window [start, end).
// Implements Sensiplan's "3-over-6" coverline rule, including the two official exceptions,
// excludes disturbed readings (illness/alcohol/poor sleep/etc) as MISSING rather than data,
// keeps the gap guard so a previous wave's temps can't contaminate the baseline,
// and returns a graded strength ('clear' | 'weak') so the UI never claims high confidence off a marginal signal.
// Returns { shiftConfirmedOn, ovulationDate, strength, coverline, firstHigh, rule, baselineDates }
// or null. `rule` names WHICH of the three confirmation paths fired — 'standard' |
// 'lowThirdValue' (exception 1) | 'transientDrop' (exception 2) — and `baselineDates` lists the
// clean readings the coverline was taken as the maximum of. Both are KEYS AND DATES, never
// labels (engine.js is locale-free). They exist because `strength` alone cannot answer either
// question a symptothermal user asks of a marginal confirmation: 'weak' is returned BOTH by an
// exception branch AND by the standard rule computed off fewer than 6 clean baseline readings,
// so a UI reading only `strength` has to guess, and the Persian caption guessed wrong for
// months (it asserted «مبتنی بر قاعده استثنا» for every weak result, thin-baseline ones
// included). Nothing in this file reads either field; they are additive for the UI.
// ovulationDate = firstHigh-1, i.e. a ONE-day firstHigh->true-ovulation lag. The literature puts that lag at 1-3 days, and
// POP_LUTEAL_CALENDAR's own derivation elsewhere in this file already assumes ~2 — this anchor
// itself is left at -1 (changing it would ripple into classification/prediction/LH windowing
// everywhere firstHigh is read), and the resulting under-coverage is instead absorbed downstream by
// widening the fertile window's lookback (FERTILE_WINDOW_LOOKBACK_DAYS, near `ov`/`fertileStart`).
function detectThermalShift(days, start, end){
  const reads=[]; let d=start;
  while(d<end){
    const dd=days[d];
    // exclude disturbed / contraception readings: treat as missing, not as data
    const disturbed = dd && ((dd.disturbances&&dd.disturbances.length) || dd.hormonalContraception);
    if(dd && dd.bbt!=null && !disturbed) reads.push({date:d,temp:dd.bbt});
    d=addISO(d,1);
  }
  // 6-reading floor is CITED-BY-CONSTRUCTION, not a hand-tuned density gate: the Sensiplan/
  // symptothermal coverline is DEFINED as the maximum of the 6 baseline readings preceding the rise
  // (Barrett & Marshall 1969; McCarthy & Rockette 1983; Sensiplan). With fewer than 6 clean readings
  // there is no coverline to compute — the rule is literally undefined — so this isn't a tunable
  // threshold, it's the minimum the implemented rule structurally requires. See ENGINE_SCIENCE_EXPLAINER §1.
  if(reads.length<6) return null;

  for(let i=3;i<reads.length;i++){
    // baseline = up to the 6 clean readings immediately before the candidate rise, within 12 days (gap guard)
    const baseline=reads.slice(Math.max(0,i-6),i).filter(r=>diff(r.date,reads[i].date)<=12);
    if(baseline.length<3) continue;
    const cover=Math.max(...baseline.map(r=>r.temp));
    const baseWeak = baseline.length<6; // fewer than 6 clean baseline days => never better than 'weak'
    // The two Sensiplan EXCEPTIONS below are defined relative to the full 6-reading coverline, so a
    // thin baseline may confirm only through the standard rule (which still demands the +0.2 third
    // reading). Stacking a thin baseline with an exception confirmed a flat, monophasic cycle on
    // cycle day 4 (3 menstrual readings + 4 noise readings above their max).
    const a=reads[i], b=reads[i+1], c=reads[i+2], e=reads[i+3];

    // --- Standard rule: 3 consecutive over the coverline, 3rd at least 0.2 above ---
    if(a&&b&&c && a.temp>cover && b.temp>cover && c.temp>cover && diff(a.date,c.date)<=5){
      if(c.temp>=cover+0.2)
        return { shiftConfirmedOn:c.date, ovulationDate:addISO(a.date,-1), strength: baseWeak?'weak':'clear', coverline:cover, firstHigh:a.date, rule:'standard', baselineDates:baseline.map(r=>r.date) };
      // --- Exception 1 (low third value): 3rd is above but <0.2; require a 4th reading still above coverline ---
      if(!baseWeak && e && e.temp>cover && diff(a.date,e.date)<=6)
        return { shiftConfirmedOn:e.date, ovulationDate:addISO(a.date,-1), strength:'weak', coverline:cover, firstHigh:a.date, rule:'lowThirdValue', baselineDates:baseline.map(r=>r.date) };
    }

    // --- Exception 2 (transient drop): first elevated, exactly one of the NEXT TWO dips to/below cover;
    //     that reading is disregarded and the 4th must itself be at least 0.2 above the coverline
    //     (mutually exclusive w/ Ex.1). Until 2026-12-22 the dip could be the 4th reading and the +0.2
    //     could come from any of the three, so 36.4/36.6/36.4/36.2 and 36.4/36.2/36.6/36.4 over a 36.3
    //     coverline both confirmed. Provenance §AI. ---
    if(!baseWeak && a&&b&&c&&e && a.temp>cover && diff(a.date,e.date)<=6){
      const dips=[b,c].filter(r=>r.temp<=cover).length;
      if(dips===1 && e.temp>=cover+0.2)
        return { shiftConfirmedOn:e.date, ovulationDate:addISO(a.date,-1), strength:'weak', coverline:cover, firstHigh:a.date, rule:'transientDrop', baselineDates:baseline.map(r=>r.date) };
    }
  }
  return null;
}

// ACOG Committee Opinion 651 (Menstruation in Girls and Adolescents): cycles typically 21-45 days in
// the years after menarche. Used only by the doctor report's developmental note, to say when a logged
// cycle falls outside that range (2026-09-29).
const ADOLESCENT_CYCLE_MIN_DAYS=21;
const ADOLESCENT_CYCLE_MAX_DAYS=45;

// One row per logged period start, paired with ITS OWN cycle: cycleLen runs to the NEXT start and
// is null for the current, still-running cycle. `a.cycleHistory` pairs each start with the length
// of the cycle BEFORE it (cycleLen = diff(prevStart, start)) — right for interval statistics, wrong
// for any table that prints "start date | cycle length" on one row, which is what the doctor
// report and the Insights history list both did (fixed 2026-09-29). periodLen comes from `lens`,
// which is index-aligned with `starts`.
function cycleRowsFromStarts(starts, lens){
  const s=Array.isArray(starts)?starts:[];
  return s.map((start,i)=>({
    start,
    periodLen: (lens && typeof lens[i]==='number') ? lens[i] : null,
    cycleLen: i<s.length-1 ? diff(start, s[i+1]) : null,
  }));
}

// cycleStage (optional): 'new' (periods recently started — irregularity is developmentally normal),
// 'irregular', 'regular', or null/'unknown'. It is a DECAYING cold-start prior (see FIX 5 below):
// while there's fewer than ~3 real cycle intervals logged, a self-reported 'irregular' stage can
// nudge isHighlyIrregular (and therefore confidence) before the engine has enough data to see it
// directly. Once real interval history accumulates, this influence silently stops — the measured
// regularityStd fully takes over and self-report is never a permanent override (a user who starts
// "regular" and drifts irregular, or vice versa, is never stuck reflecting day-one onboarding input).
//
// perimenopauseFlag (optional, default false, added 2026-07-30): a SELF-REPORTED, independent
// boolean — deliberately NOT a 4th cycleStage value. It only routes hotFlashNote (see that block
// below); it does not touch isHighlyIrregular, the irregularity band, or confidence. Two reasons
// it isn't folded into cycleStage: (1) cycleStage is a single mutually-exclusive enum, but
// "irregular" and "perimenopausal" are not mutually exclusive — STRAW+10's early transition IS
// irregular cycles, so a perimenopausal user would have to give up the existing irregular
// cold-start prior to report this; (2) an earlier version of this feature considered INFERRING
// perimenopause from cycle-length data directly (STRAW+10: a persistent >=7-day difference between
// consecutive cycles for the early transition, an amenorrhea episode >=60 days for the late
// transition — both single-subject thresholds, no cohort needed). That was rejected AT THE TIME:
// with no postpartum or post-contraceptive state yet in this engine (see the engine scorecard),
// those users' own long/irregular gaps would false-trigger an inferred perimenopause flag,
// unlike every other cycleStage value here, which is something the user tells the app rather than
// something the app concludes about her. Self-report shipped that day as the safe option.
//
// IMPLEMENTED 2026-08-04 as `perimenopauseEarlySignal`/`perimenopauseLateSignal` (see that block
// further down, near hotFlashNote) — the blocker named above is resolved: postpartumActive,
// pregnantActive, contraceptionActive, justStoppedContraception, emergencyContraceptionActive, and
// missedDoseActive all now exist and gate the new signals off. This did NOT replace
// `perimenopauseFlag` — self-report still exists, unchanged, still only routes hotFlashNote's
// copy. The new signals are a SEPARATE, additive nudge (Insights/doctor-questions only, same as
// hotFlashNote/spottingPatternNote), not a promotion of self-report into an inferred cycleStage
// value — reason (1) above (mutual non-exclusivity with 'irregular') still applies verbatim.
//
// postpartum (optional, default null, added 2026-07-30): `{since: isoDate|null, breastfeeding:
// bool}`. Bundled as ONE object rather than two more positional params — this function already
// has four; a 3rd/4th/5th+ bare boolean/date param is exactly what structured option objects are
// for. `since` is a DATED event (delivery date), unlike cycleStage/perimenopauseFlag which are
// undated self-report buckets — it drives three things, all additive/override passes rather than
// new branches inside the existing (already dense, already-swept) prediction/classification logic:
//   1. classifyRuns' output gets a POST-PASS (see the "postpartum lochia" block after bleedEpisodes
//      is finalized) that reclassifies the first bleeding within LOCHIA_MAX_DAYS of `since` as
//      lochia, not a period — done as a separate pass rather than a new Piece inside classifyRuns
//      itself specifically so it can't touch behavior for the ~100% of users who never set this.
//   2. rawIntervals explicitly excludes the interval spanning `since` by DATE, not by relying on
//      the pre-existing dd<=120 filter catching it by coincidence (it usually does, since a full
//      pregnancy alone exceeds 120 days — but "usually" isn't "always," and naming the reason is
//      better than leaning on an accidental threshold match).
//   3. `postpartumActive` (below) gates predictions/confidence off — a 9-month-stale pre-pregnancy
//      cycleLength/personalLuteal has no business producing a confident-looking date the moment one
//      lochia-adjacent bleed is logged. Expires like developmentallyNormal: whichever comes first of
//      POSTPARTUM_GRADUATE_CYCLES real starts since `since`, or POSTPARTUM_GRADUATE_DAYS elapsed —
//      except that since 2026-09-05 the DAY ceiling is skipped while `breastfeeding` is set, because
//      it could only ever bind for a woman in ongoing lactational amenorrhoea. See postpartumActive's
//      own comment for the demonstration; it is not a "bigger number" fix.
//
// `postpartum.history` (optional, default [], added 2026-08-09, the maintainers' explicit "what if she's
// had several pregnancies" question): point 2 above — the rawIntervals exclusion — only ever read
// the CURRENT `since`. A user who delivers a SECOND (or later) time overwrites `postpartumSince`
// with the new date (PostpartumSettings.jsx has no slot for more than one active date at a time,
// by design — see that file), which permanently lost the ability to ever exclude the FIRST
// pregnancy's own cycle-history gap again. That old, now-unaddressable gap re-enters rawIntervals
// as an ordinary long interval, the exact same false-positive risk class the
// contraceptionState.history gap was (found/fixed 2026-08-06; see that field's own comment just
// below `postpartum`'s param block here). `history` is an array of past `{since}` entries — only
// the date matters for this exclusion, unlike contraceptionHistory's `{method,since,stoppedAt}`
// (postpartum has no method-specific recovery window, just "the interval spanning a delivery date
// is not organic cycle-length data"). App.jsx's `onPostpartumClear` archives the current `since`
// into `history` whenever a recorded delivery date is explicitly cleared (the only way, by the UI's
// own design, that a second date can ever be entered) — mirroring `onContraceptionSet`'s archiving.
// `pregnantSince` had NO history array until 2026-09-24, on the reasoning that it never creates a
// rawIntervals discontinuity because no delivery occurred. That was true only for pregnancies
// longer than the 120-day interval ceiling. An early pregnancy that ENDS (miscarriage or abortion —
// the app never asks which, see `pregnancyHistory` below) leaves an interval from the last
// pre-pregnancy period to the end-of-pregnancy bleed well inside 15..120 days, and it went into
// cycle-length statistics as an ordinary long cycle.
//
// pregnancyHistory (optional, default null, added 2026-09-24): [{since, endedOn}] — PAST pregnancy
// episodes that ended without a delivery date being entered (App.jsx's onPregnancyEnd archives
// them). DATES ONLY, BY DESIGN: no outcome, no cause, no "miscarriage"/"abortion" field. In Iran
// and Afghanistan an induced abortion is a crime in most circumstances, and this app's threat model
// is someone inspecting the phone — a stored cause is evidence against her whichever answer she
// gave, and asking forces her to choose between that and lying. Both outcomes need the same
// exclusion and the same warning signs, so nothing downstream needs to know. Decoy: App.jsx passes
// the decoy-emptied display copy, so under decoy the intervals re-enter the stats (the safe
// direction — a slightly worse prediction, never a leak) and `recentPregnancyEnd` is null.
// Two exclusions per episode (pregnancyEndExclusion, module scope):
//   1. the interval SPANNING `since` — last pre-pregnancy period to the end-of-pregnancy bleed;
//   2. the interval that STARTS within PREGNANCY_END_BLEED_WINDOW days after `endedOn` — the bleed
//      at or after the end of the pregnancy to the first real period, which is the recovery
//      interval, not an organic cycle.
//
// pregnantSince (optional, default null, added 2026-08-01): isoDate|null — a lighter, undated-by-
// the-user signal for "currently pregnant, no delivery date yet." Unlike postpartum.since, the app
// sets this itself (todayISO() at the moment she flips the Settings toggle on) rather than asking
// her for a date she may not want to give — see PostpartumSettings.jsx. It exists because postpartum
// only had an entry point for AFTER delivery; a user who is currently pregnant had no way to tell
// the app that, so predictions kept confidently projecting off pre-pregnancy data through the whole
// pregnancy. `pregnantActive` (below) gates the same things postpartumActive does, but with NO
// "confirmed shift overrides the cap" exception — a sustained BBT elevation during a KNOWN pregnancy
// is the pregnancy's own temperature, not evidence of resumed ovulation, so it must never be read as
// a trustworthy signal the way a real postpartum shift is. Defensively superseded by postpartumSince
// if both are ever set at once (delivery date is the more specific, more recent fact) — App.jsx also
// clears one when the other is set, but the engine doesn't trust the caller to always do that.
// Safety-net expiry at PREGNANCY_SAFETY_EXPIRY_DAYS, same reasoning as postpartumActive's 365-day
// ceiling: a user who never comes back to update this shouldn't be stuck in a suppressed state
// forever just because she forgot.
//
// contraceptionState (optional, default null, added 2026-08-02): {method, since, stoppedAt}|null.
// Replaces the old model where "on contraception" was inferred purely from a per-day
// `days[iso].hormonalContraception` boolean she'd have had to re-tap EVERY SINGLE DAY to keep
// accurate (the maintainers caught this: she pushes the button when she STARTS a method, not every day
// she's still on it). Now a persisted state, same shape as `postpartum`: `since` is when she
// started/last renewed; `stoppedAt` is null while active, set once she explicitly stops OR (for
// `method==='injectable'` only) once auto-lapse below infers she likely stopped without saying so.
// `method` is one of 'shortActing' (pill/patch/ring), 'larc' (hormonal IUD/implant), 'injectable'
// (DMPA/Depo), or — added 2026-08-16 — 'copperIud' (non-hormonal). The first three suppress
// ovulation; copperIud does NOT, and that distinction is now explicit in the code rather than
// implied by "a method is set". See HORMONAL_CONTRACEPTION_METHODS/suppressesOvulation() below for
// why every bucket used to be interchangeable here and what breaks if they stay that way.
// See the new contraception control in the BBT/clinical
// section of DayEditor (components.jsx), which is where this state is actually set, per the maintainers'
// steer to build on the existing UI location rather than a new settings page.
//
// Two genuinely different things this drives, NOT the same shape as postpartum/pregnant:
//   1. `contraception` (the boolean — same field name, and the same meaning every existing
//      consumer already reads it with: feed.js/Insights.jsx treat `a.contraception` as "skip
//      ovulation detection, cap confidence, this is calendar-only right now") is derived from the
//      persisted range, with the old per-day boolean kept as a fallback so nothing already logged
//      under the old model silently breaks. NARROWED 2026-08-16 to HORMONAL methods only: it was
//      always about hormonal suppression — that is what makes detection untrustworthy — it just
//      never had to say so while every bucket was hormonal. `a.contraceptionActive` is the field
//      that means "a method is on file and not stopped"; the two now genuinely differ, and only
//      for copperIud.
//   2. `justStoppedContraception` (new) is the recalibration window AFTER she stops — explicitly
//      NOT a "suspend predictions" state like postpartumActive/pregnantActive. She could ovulate
//      again immediately or not for months; suspending predictions here would be dishonest in the
//      opposite direction. Instead it: (a) suppresses the anovulation/short-luteal notes and the
//      isHighlyIrregular length/variability triggers, the same way `developmentallyNormal` already
//      does for teens — irregularity during this window is expected, not a real signal; (b) caps
//      confidence like `contraception` does, but — like postpartumActive, unlike pregnantActive —
//      WITH the "a real confirmed shift overrides the cap" exception, since catching resumed
//      ovulation fast is the entire point of this window; (c) deliberately does NOT suppress
//      `lowAdherence` — nagging her to log more BBT is exactly what helps catch that resumed shift
//      earliest, the opposite reasoning from postpartum/pregnancy where more BBT logging can't
//      produce a meaningful confirmation. Method-specific window lengths (CONTRACEPTION_RECAL
//      below) come from Girum & Wasie 2018's systematic review of return-to-fertility timelines —
//      see docs/MENSTRUAL_SCIENCE_REFERENCES.md's post-contraceptive addendum.
//   Left explicitly undone this pass: no reclassification of the first post-stop bleed as
//   "withdrawal bleeding" (unlike postpartum's lochia post-pass) — unlike lochia, which is
//   near-certainly never a real period, an early post-stop bleed is genuinely ambiguous (sometimes
//   it IS a reasonable cycle anchor), and reclassifying it risks fighting the hand-tuned
//   `classifyRuns` tree the same way AGENTS.md warns against. This paragraph originally also said
//   `rawIntervals` never excludes the stop-spanning interval either, for the same reasoning — THAT
//   part is now stale prose, not current behavior: 2026-08-04 added exactly that exclusion (see the
//   `contraceptionHistoryExclusionFor`/`contraceptionHistoryExclusions` comment further down, right
//   above the `rawIntervals` loop, for the current, accurate account, including why it is NOT a
//   reversal of the withdrawal-bleed reasoning above — different downstream use, history stats vs.
//   single-cycle prediction anchoring). Left here as a record of the drift, not silently deleted.
//
// `history` (optional, default [], added 2026-08-06, nested inside contraceptionState): array of
// PAST, already-CLOSED episodes, each `{method, since, stoppedAt}` with `stoppedAt` always set.
// Exists because `contraceptionState` itself only ever holds the CURRENT episode — App.jsx's
// onContraceptionSet overwrites it completely the moment a new one starts (method change, or a
// restart after an explicit stop), which is correct for "what's active now" but meant every PAST
// episode's own post-stop transition interval sat permanently uncorrected in `rawIntervals`, with
// no way to exclude it, indefinitely — not just until the next episode began. Empirically confirmed
// 2026-08-06 that this is a real, not theoretical, false
// positive risk for `perimenopauseLateSignal` specifically, since that signal only reads the last
// two intervals: a single old, unrecorded contraception-driven gap sitting next to one genuine
// recent long gap was enough to fire it, when neither the old gap (an artifact) nor the recent gap
// alone (correctly, per its own recurrence requirement) should have. `history` closes that gap:
// App.jsx now archives the outgoing episode into it before overwriting the current slot, and
// `rawIntervals`'s post-stop exclusion below runs once per entry in `history` PLUS the current
// episode (if stopped), not just the current one — same method-specific width logic, reused as-is,
// not re-derived per episode.
//
// contraceptionEvents (optional, default null, added 2026-08-02): {emergencyContraception,
// missedDose}|null. A different SHAPE of input than contraceptionState — not persisted ongoing
// state, but short-lived, dated EVENTS that auto-expire with no stop action, because there's
// nothing to stop: she didn't start a method, she took one dose or missed one.
//   emergencyContraception: {takenOn, type:'lng'|'upa'}|null. UPA (ella) delays ovulation >=5 days
//     in ~59% of cycles and still works even after the LH surge has begun; LNG (Plan B) only works
//     pre-surge, so its effect is shorter/less reliable — both from the pooled-trial analysis in
//     docs/MENSTRUAL_SCIENCE_REFERENCES.md's EC addendum, which also covers the comparable-length
//     off-cycle-bleeding window the same literature reports. EC_EFFECT_WINDOW_DAYS=7 is one
//     conservative window covering both types and both effects, not per-type-tuned. Deliberately
//     does NOT set contraceptionActive — EC is a one-time perturbation to THIS cycle's timing, not
//     an ongoing suppressive method, and it can happen to someone on no method at all.
//   missedDose: {loggedOn}|null. Only meaningful while contraceptionActive is true, and does NOT
//     change contraceptionState — she hasn't told us she stopped, so `since`/`stoppedAt` stay
//     untouched; this is a temporary asterisk on top of the existing state, not a new state. CDC's
//     US SPR: ~7 continuous days of hormone use is needed to reliably keep ovulation suppressed,
//     and missing 2+ combined pills (~48h+) is the point real ovulation risk resumes; standard
//     clinical advice is 7 days of backup contraception. MISSED_DOSE_WINDOW_DAYS mirrors that
//     7-day figure directly.
// Both get the SAME "confirmed shift overrides the cap" exception as justStoppedContraception/
// postpartumActive — a real detected shift resolves the exact uncertainty these windows exist for,
// so there's no reason to stay cautious once we can see when ovulation happened. For missedDose
// this requires one more change beyond the confidence calc: detection is normally skipped entirely
// while `contraception` is true (running it would produce a confidently-wrong answer under an
// intact method) — missedDoseActive is the one exception to that skip too, since the whole point
// is that the method may NOT be intact right now. emergencyContraceptionActive feeds
// irregularitySuppressed the same way contraceptionActive/justStoppedContraception already do;
// missedDoseActive doesn't need to be listed there separately, since it's already a strict subset
// of contraceptionActive, which is. Left explicitly undone: no day-level bleed-classifier
// reclassification for either (same "genuinely ambiguous" reasoning as post-contraceptive stops
// above), no retroactive exclusion of the disrupted interval from `rawIntervals` — only the
// "currently within window" live state is suppressed, the same scope limitation the two states
// above already carry — and no special handling for the rare combination of taking EC while ALSO
// on an intact ongoing method (detection stays skipped in that specific combo unless missedDose is
// ALSO logged; EC's primary use case is no-method-or-condom-failure, not on-method, so this is
// judged low-value to build out further this pass).

// Hoisted to module scope (2026-08-03). These three
// constants and the three functions below them used to be declared INSIDE analyze()'s main path
// only, which meant the all.length===0 early-return stub a few lines down (fires when a user has
// never logged a single flow day) had to hand-roll its own, looser copy of the same logic instead
// of sharing it. That drift produced three real bugs, all narrow-audience (they only matter before
// a user's first logged period) but real, found by scripts/param-sweep.cjs's
// sweepContraceptionPostpartumVisibility(): the stub's contraceptionActive never applied the
// injectable auto-lapse below; its emergencyContraceptionActive read a hardcoded 7 instead of this
// constant; its missedDoseActive was missing the larc exclusion. Hoisting + extracting shared
// functions makes the stub and the main path provably the same code, not just doc-comment siblings
// that happened to agree the day they were written.
const INJECTABLE_LAPSE_DAYS = 112; // ~16 weeks: a buffer past DMPA/Depo's ~13-week re-dosing
// interval (Jain et al. 2004) — if she hasn't renewed by then, she likely didn't get her next
// shot rather than forgetting to log a stop she consciously chose, unlike short-acting/LARC
// methods where stopping is always a deliberate, loggable action. Not an arbitrary round number:
// it is exactly INJECTABLE_LATE_THRESHOLD_DAYS(105) + MISSED_DOSE_WINDOW_DAYS(7) below — confirmed
// 2026-08-06 directly against CDC's 2024 U.S. SPR (cdc.gov/contraception/hcp/usspr/injectables.html,
// "Timing of repeat injections"), not a secondhand paraphrase: repeat DMPA is due every 13 weeks: 91d;
// may be given up to 2 weeks late (15 weeks/105d) with NO backup needed; beyond 105d she needs 7
// days of backup contraception (barrier/abstinence) if she gets the shot. So 112d is where the
// USSPR's own "you need backup now" window would have already run out — the point past which this
// engine treats her as having likely missed the shot entirely, not just run late within it.
// (E8, 2026-12-23) A FLOOR, not the end: see emergencyContraceptionActiveFor.
const EC_EFFECT_WINDOW_DAYS = 7; // covers both UPA's >=5-day ovulation delay and either type's
// off-cycle-bleeding window — one conservative figure, not per-type-tuned (see
// docs/MENSTRUAL_SCIENCE_REFERENCES.md's EC addendum).
const MISSED_DOSE_WINDOW_DAYS = 7; // mirrors CDC's US SPR figures directly: ~7 continuous days of
// hormone use to reliably keep ovulation suppressed, and 7 days of recommended backup coverage
// after missing 2+ combined pills.
const INJECTABLE_LATE_THRESHOLD_DAYS = 105; // 15 weeks — CDC's US SPR 2024 late-injection grace
// period for DMPA ends here: before this, a late shot needs no backup at all; after it, 7 days of
// backup is recommended (see INJECTABLE_LAPSE_DAYS's comment for the full citation and the 105+7=112
// relationship). Added 2026-08-06 to close a disclosed gap: injectable's missed-dose signal used to
// be manual-only (same button as the pill), even though — unlike the pill — the app already holds
// the one fact (`contraceptionSince`, her last shot date) this threshold needs. Used ONLY to
// auto-activate missedDoseActiveFor() below; it does not change contraceptionActive/auto-lapse
// itself, which still runs on INJECTABLE_LAPSE_DAYS exactly as before.
// Guidance differs on the cut-off: FSRH (UK) uses 14 weeks, CDC 15 — 15 kept (pre-review A6 withdrawn, 2026-12-10).

// Hormonal vs non-hormonal contraception (added 2026-08-16, alongside the copperIud bucket).
// Until now every bucket was hormonal, so "a method is set" and "ovulation is suppressed" were the
// same fact and this file used ONE boolean for both. Copper IUD breaks that: it is a real, ongoing
// contraceptive method — contraceptionActive MUST be true for it (the UI, the backup payload and
// the stop action all key off that) — but it suppresses nothing. She ovulates on her own schedule,
// her thermal shift is real, her LH strips work, her BBT logging is worth something. Shipping the
// bucket without this split would have silently disabled thermal-shift detection, the fertile
// window, LH reading and lowAdherence for her, and hard-capped her confidence: strictly WORSE than
// not offering the option at all, since she'd otherwise have answered «نه» and kept full function.
// So the two facts get two names — `contraceptionActive` keeps its existing meaning, and every
// site that is really about HORMONAL SUPPRESSION reads suppressesOvulation() instead.
// Post-menarche developmental window. Hoisted to module scope 2026-08-16 (was function-local
// inside analyze()) for the same anti-drift reason INJECTABLE_LAPSE_DAYS/EC_EFFECT_WINDOW_DAYS were
// hoisted on 2026-08-03: the `all.length===0` early-return stub now has to apply the same expiry as
// the main path, and a second hand-rolled copy of a threshold is exactly how the stub silently
// drifted three times before. Both are still named for grep-ability — do NOT inline them.
// DEVELOPMENTAL_CYCLE_COUNT is DECLARED BUT NO LONGER USED to gate developmentallyNormal
// (task 27, 2026-09-06). Kept, and left named
// for grep-ability, purely as a RECORD of the removed mechanism and as the obvious place a future
// separate "engine calibration readiness" constant would go if that question is ever built out on
// its own — see the verdict below and the constants provenance record for the full trace of
// why it was pulled out of this gate rather than retuned.
//
// It used to be ANDed into developmentallyNormal alongside the calendar/day-span half: graduation
// fired on WHICHEVER came first, 12 completed cycles OR DEVELOPMENTAL_DAY_SPAN days. Executed
// directly (research pass 3 §1), that AND meant the cycle-count half was the constraint that
// actually bound for essentially every real adolescent — a girl with 42-day cycles (squarely inside
// ACOG 651's own adolescent 21-45 band) graduated at 12 cycles/~17 months, and a short-cycling girl
// at 12 cycles/~10.5 months, both well inside her first-or-second gynecologic year, the exact window
// the literature says is dominated by anovulatory cycles. The day-span constant — the one whose
// value was actually reasoned about in a comment — was close to dead code for this cohort as a
// result: it could only ever bind for a user logging fewer than ~12 cycles across the full window,
// which real adolescent use doesn't produce. The stated reason for the count ("enough data for the
// engine to calibrate independently of calendar time") is a claim about ENGINE READINESS, not
// developmental maturity — a different question wearing this gate's name. Removed outright rather
// than retuned, per the research doc's own suggested direction: "decouple the two questions... let
// the adolescent band expire on calendar time alone, anchored on menarcheApprox where given."
// oxlint-disable-next-line no-unused-vars -- kept on purpose as a named record, see above
const DEVELOPMENTAL_CYCLE_COUNT = 12;   // record only — see comment above; not read below anymore
// DEVELOPMENTAL_DAY_SPAN widened 548 -> 1095 (task 27, same trace as above). 548 (365.25*1.5, "the
// midpoint of ACOG/AAP's '1-2 years'") measured the wrong benchmark: that 1-2-year figure describes
// the window where MOST CYCLES ARE ANOVULATORY, the most extreme part of the developmental period,
// not the point at which adult cycle-length/variability norms become appropriate. The
// normalization benchmarks are later and vary by what's being measured: only 60-80% of cycles are
// 21-34 days ("typical of adult patterns") by the 3rd post-menarche year, and ovulatory maturity
// (~75-80%) isn't reached until year 5. The 2023 international PCOS guideline — cited elsewhere in
// this file as the strongest available justification for developmentallyNormal existing at all —
// sets its OWN floor at 2 years: below that, irregularity isn't evaluated as PCOS at all, precisely
// to avoid the overdiagnosis this widened band exists to prevent. 1095 (365*3) targets the 3rd-year
// cycle-length-normalization benchmark, one year past the PCOS guideline's own 2-year floor —
// deliberately more generous than that floor's minimum, in keeping with this app's non-diagnostic,
// suppress-rather-than-flag posture, and short of the 5-year ovulatory-maturity figure, which would
// leave a 17-year-old in the widened band. See the constants provenance record
const DEVELOPMENTAL_DAY_SPAN    = 1095; // 365 * 3 — 3rd post-menarche gynecologic year (task 27)

// MENARCHE_HMB_WINDOW_DAYS (added 2026-09-06, index task 12): heavy bleeding PRESENTING AT MENARCHE is the strongest calendar-
// observable predictor of an underlying bleeding disorder in adolescents — ~13% of women with heavy
// menstrual bleeding have von Willebrand disease, about half of adolescent girls with bleeding
// disorders present with HMB at menarche, and ACOG/AAP have recommended screening since 2006
// (reaffirmed 2019) — yet screening was performed in only ~8% of girls with HMB (16% of those with
// SEVERE HMB). pbacMenorrhagiaSignal below is already deliberately unsuppressed for
// developmentallyNormal (adolescent) users; this constant adds the TIMING dimension the research
// pass found missing. ⚠️ 730 days (~2 years) is the research document's OWN recommended proximity
// window ("within ~2 years of menarche") — it is NOT a bleeding-disorder-specific validated cutoff.
// The literature establishes the ASSOCIATION (HMB at menarche -> screen for a bleeding disorder) but
// no source found states a numeric proximity window for it; the ~2-year figure borrows the adjacent
// 2023 international PCOS guideline's own post-menarche floor (the point below which irregularity
// isn't evaluated as PCOS at all) for convenience, not because it was validated against bleeding-
// disorder presentation timing specifically. Recorded honestly as a Dashtan judgment call, same
// posture as VAGINAL_PATTERN_DOMINANCE/CO_OCCURRENCE_MIN_AXES elsewhere in this file — see
// the constants provenance record for the full verdict. Deliberately a NEW constant rather than
// reusing DEVELOPMENTAL_DAY_SPAN (1095d/3yr as of task 27, 2026-09-06 — was 548d/1.5yr): that
// window answers a different question ("is she still in the post-menarche developmental band at
// all") and the research document explicitly gives this mechanism its own, wider number.
const MENARCHE_HMB_WINDOW_DAYS = 730;   // ~2 years, see comment above

// FIGO 2018 (Munro et al., IJGO 10.1002/ijgo.12666) age-bands the cycle-VARIABILITY criterion
// (index task 19): normal shortest-to-longest
// variation is <=9 days for ages 18-25, <=7 for 26-41, <=9 again for 42-45. Before 2026-09-06 this
// engine used a flat developmentallyNormal-only split (9 for the adolescent proxy, 7 for every
// adult), which contradicts FIGO for the 18-25 and 42-45 bands and was justified only by "age
// unknown" — stale since menarcheApprox gave the engine a real age anchor on 2026-08-16.
// ASSUMED_MENARCHE_AGE translates menarcheApprox into an ESTIMATED current age (it is a population
// median, not a claim about this user's actual menarche age) — this is the same kind of
// approximation `developmentalAnchor`'s own comment already accepts for a coarser question (is she
// within the post-menarche window at all), just carried one step further to also pick a FIGO band.
const ASSUMED_MENARCHE_AGE = 12.5; // median menarche age, US CDC/ACOG-cited
const FIGO_VARBAND_YOUNG_ADULT = 9;  // ages 18-25
const FIGO_VARBAND_ESTABLISHED = 7;  // ages 26-41
const FIGO_VARBAND_LATE = 9;         // ages 42-45; also applied >45 (FIGO's table stops at 45, and
                                      // the perimenopausal transition beyond it is, if anything, MORE
                                      // variable, not less — see the STRAW+10 signals elsewhere in
                                      // this file for the same directional judgment) — a deliberate
                                      // extension beyond the cited table, not itself FIGO-sourced.
// menarcheApprox=null (the overwhelmingly common case, and every pre-2026-08-16 user) falls back to
// the exact pre-existing developmentallyNormal-only split — byte-identical to old behaviour, same
// discipline as developmentalAnchor's own null fallback. V196 pins this.
function figoVarBand(menarcheApprox, referenceDateISO, developmentallyNormal){
  if(!menarcheApprox) return developmentallyNormal ? FIGO_VARBAND_YOUNG_ADULT : FIGO_VARBAND_ESTABLISHED;
  const yearsSinceMenarche = diff(`${menarcheApprox}-01`, referenceDateISO) / 365.25;
  const estimatedAge = ASSUMED_MENARCHE_AGE + yearsSinceMenarche;
  if(estimatedAge <= 25) return FIGO_VARBAND_YOUNG_ADULT;
  if(estimatedAge <= 41) return FIGO_VARBAND_ESTABLISHED;
  return FIGO_VARBAND_LATE;
}

const HORMONAL_CONTRACEPTION_METHODS=['shortActing','larc','injectable'];
function suppressesOvulation(method){ return HORMONAL_CONTRACEPTION_METHODS.includes(method); }
// Which methods have a dose that can be MISSED day-to-day. Deliberately a whitelist, not the
// `method!=='larc'` blacklist it replaced: under a blacklist every future bucket defaults to
// missable, which is exactly how copperIud would have inherited a missed-dose toggle for a device
// that has no dose. larc (hormonal IUD/implant) and copperIud are both fit-and-forget.
const DOSED_CONTRACEPTION_METHODS=['shortActing','injectable'];
function hasMissableDose(method){ return DOSED_CONTRACEPTION_METHODS.includes(method); }

// `menarcheApprox` ('YYYY-MM' | null, added 2026-08-16 — PROFILE_ONBOARDING_SPEC.md §11.1): the
// anchor for developmentallyNormal's CALENDAR half. Until now that clock started at `starts[0]`,
// the first period start present in LOGGED data — which for anyone who installs the app some time
// after menarche is simply the install date wearing a disguise. A girl 22 months post-menarche who
// answers «کمتر از دو سال از اولین پریودم می‌گذره» was therefore treated as developmentally normal
// for another 1.5 years — until ~3.5 years post-menarche — with the widened 21–45 irregularity band
// suppressing real flags that entire time. `null` (the overwhelmingly common case, and the value
// for every user who predates this field or answers «یادم نیست») falls back to `starts[0]` and
// produces byte-identical output to before; V125 pins exactly that.
//
// contraceptionActive + the injectable auto-lapse inference (see INJECTABLE_LAPSE_DAYS above).
// Pure function of its inputs so both the early-return stub and the main path can call the exact
// same logic instead of maintaining two copies.
// injectableLateFor (2026-10-04, survey case 25): more than INJECTABLE_LATE_THRESHOLD_DAYS since
// her last recorded injection and no stop or new injection recorded. Unlike missedDoseActive it does
// not end at INJECTABLE_LAPSE_DAYS: a shot that is even later is still a shot she has not had.
function injectableLateFor(method, since, stoppedAtRaw, t){
  if(method!=='injectable' || !since || stoppedAtRaw) return null;
  const daysSince=diff(since, t);
  return daysSince>INJECTABLE_LATE_THRESHOLD_DAYS ? {daysSince} : null;
}
function contraceptionActiveInfo(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t){
  let contraceptionStoppedAt = contraceptionStoppedAtRaw;
  if(contraceptionMethod==='injectable' && !contraceptionStoppedAtRaw){
    const lapseDate = addISO(contraceptionSince, INJECTABLE_LAPSE_DAYS);
    if(diff(lapseDate, t) >= 0) contraceptionStoppedAt = lapseDate; // auto-inferred, not user-declared
  }
  return { contraceptionStoppedAt, contraceptionActive: !!contraceptionMethod && !contraceptionStoppedAt };
}

// emergencyContraceptionActive (see EC_EFFECT_WINDOW_DAYS above). Same sharing rationale.
// Until her next period starts, however long that takes (2026-12-23, E8). A fixed window let confidence jump from 50%
// to 80% on day 8, while after ulipristal 18.5% of women bleed more than 7 days late and 4% more than 20 (EU product
// information). `starts` are her accepted period starts; without them (nothing logged yet) no period can have ended it.
function emergencyContraceptionActiveFor(emergencyContraception, t, starts=[]){
  const takenOn = emergencyContraception?.takenOn ?? null;
  if(!takenOn || diff(takenOn, t) < 0) return false;
  return diff(takenOn, t) <= EC_EFFECT_WINDOW_DAYS || !starts.some(s=>s>takenOn);
}
// Her period is more than a week late after an emergency pill: time for a test (2026-12-23, E8; the leaflets' own
// advice). Not before a test can be trusted, 3 weeks after the sex.
const EC_LATE_PERIOD_DAYS=7;
const PREGNANCY_TEST_RELIABLE_DAYS=21;
function emergencyPillLateNoteFor({ takenOn, active, lastStart, cycleLength, today, excluded }){
  if(excluded || !active || !takenOn || !lastStart) return null;
  const daysLate = diff(addISO(lastStart, cycleLength), today);
  if(daysLate <= EC_LATE_PERIOD_DAYS || diff(takenOn, today) < PREGNANCY_TEST_RELIABLE_DAYS) return null;
  return { daysLate };
}
// No bleeding for a whole pack after a missed pill, patch or ring (2026-12-23, E9). Every missed-period note is off on a
// hormonal method, rightly: bleeding can stop by design. A missed dose is what changes that, so this is tied to it.
// Not on the injection (its own late alert) or an IUD/implant (no dose to miss).
const MISSED_DOSE_NO_BLEED_DAYS=28;
const MISSED_DOSE_NOTE_MAX_DAYS=180;
function missedDoseNoBleedNoteFor({ days, method, contraceptionActive, loggedOn, today, excluded }){
  if(excluded || !contraceptionActive || method!=='shortActing' || !loggedOn) return null;
  const daysSince = diff(loggedOn, today);
  if(daysSince < MISSED_DOSE_NO_BLEED_DAYS || daysSince > MISSED_DOSE_NOTE_MAX_DAYS) return null;
  const bledSince = Object.keys(days).some(d=>d>loggedOn && d<=today && days[d]?.flow);
  return bledSince ? null : { daysSince };
}

// missedDoseActive (see MISSED_DOSE_WINDOW_DAYS above), including the no-dose exclusion (an IUD or
// implant has nothing to "miss" day-to-day — see the 2026-08-02 fix this codified; generalized
// 2026-08-16 from a `!=='larc'` blacklist to the hasMissableDose() whitelist, so copperIud and any
// future fit-and-forget bucket are excluded by default rather than by remembering to list them). `contraceptionActive`
// must already be the injectable-auto-lapse-aware value from contraceptionActiveInfo() above, not
// the raw stoppedAt, or a lapsed-but-not-yet-declared-stopped injectable would wrongly count.
// `contraceptionSince` param added 2026-08-06: injectable gets a SECOND, automatic path to active
// alongside the pre-existing manual one (self-reporting via `missedDose.loggedOn`, still checked
// first and unchanged) — once she's more than INJECTABLE_LATE_THRESHOLD_DAYS(105d) past her last
// shot and not yet past INJECTABLE_LAPSE_DAYS(112d, where she's instead treated as fully lapsed),
// the app already knows this from `contraceptionSince` alone and shouldn't need her to notice and
// tap a button — unlike the pill, where "did she take it" has no equivalent stored fact. Deliberately
// additive, not a replacement: the manual path stays, for the case where she knows something's off
// before day 105 (missed appointment, etc.) that the app has no way to see. The two paths are kept
// OUT of the same UI toggle on purpose — returns {active, manuallyActive} rather than a plain
// boolean specifically so components.jsx's toggle button can key its pressed/label state off
// `manuallyActive` (was it HER tap that's live right now) while every suppression/confidence call
// site elsewhere in this file keeps using `active` (was EITHER path live) — folding them into one
// boolean would make the "cancel" button a no-op once auto-active, since tapping it clears the
// manual `missedDose` field but can't clear a date-derived signal, so the button would stay showing
// "active" after a tap that visibly did nothing.
function missedDoseActiveFor(contraceptionMethod, contraceptionActive, missedDose, t, contraceptionSince=null){
  if(!contraceptionActive || !hasMissableDose(contraceptionMethod)) return {active:false, manuallyActive:false};
  const loggedOn = missedDose?.loggedOn ?? null;
  const manuallyActive = !!loggedOn && diff(loggedOn, t) >= 0 && diff(loggedOn, t) <= MISSED_DOSE_WINDOW_DAYS;
  if(manuallyActive) return {active:true, manuallyActive:true};
  if(contraceptionMethod==='injectable' && contraceptionSince){
    const daysSince = diff(contraceptionSince, t);
    if(daysSince > INJECTABLE_LATE_THRESHOLD_DAYS && daysSince < INJECTABLE_LAPSE_DAYS) return {active:true, manuallyActive:false};
  }
  return {active:false, manuallyActive:false};
}

// A contraception episode stopped on or before the day it started was never used (2026-11-29, from a
// real backup). The method buttons mean "as of today" in one tap and, until the same-day undo in
// App.jsx, «متوقفش کردم» was the only way back out of a mis-tap — so a tap on «آمپول» followed by
// a stop wrote {since:X, stoppedAt:X}. Read as real, the injectable branch then discarded the period
// on X as a withdrawal bleed and her next three cycles as post-injection recovery
// (CONTRACEPTION_RECAL.injectable), and her cycle length was computed from older, noisier cycles:
// 31 days instead of her own 33/34/35, which put PMS on top of her mucus-based fertile window.
// A same-day stop cannot describe a real course of ANY method — an injection acts ~13 weeks whatever
// date she later marks — so ignoring it is safe; and its failure direction is the safe one: an
// ignored method shows MORE possible fertile days, never fewer. Read-time only: the stored record is
// untouched, so a restore keeps everything (docs/EXPORT_SCHEMA.md).
function isUnusedContraceptionEpisode(ep){
  return !!ep && typeof ep.since==='string' && typeof ep.stoppedAt==='string' && ep.stoppedAt<=ep.since;
}

// rawIntervals post-stop exclusion for ONE closed contraception episode — shared by the CURRENT
// episode (if stopped) and every entry in contraceptionState.history (added 2026-08-06; see that
// param's own comment above analyze() for why a per-episode, not just per-current-episode,
// exclusion is needed). Pure function of its inputs so every episode gets the exact same
// method-specific width logic (see CONTRACEPTION_RECAL's own comment, still inside analyze()):
// shortActing/larc exclude only the single interval ending at that episode's first post-stop start;
// injectable additionally excludes every start within ITS OWN CONTRACEPTION_RECAL.injectable
// window, anchored to THIS episode's own stoppedAt — not the caller's `t`/"today", since a past
// episode's recovery window is fixed in history, not still running.
function contraceptionHistoryExclusionFor({method, since, stoppedAt}, starts, CONTRACEPTION_RECAL){
  if(!stoppedAt) return null;
  // Non-hormonal methods (copperIud) suppress nothing, so there is no post-stop recovery interval
  // to exclude — not a narrower window, ZERO. Note this is method-keyed, unlike the stoppedAt guard
  // above: shortActing/larc still fall through and return an exclusion object with a null
  // recalExcludeStarts, which the rawIntervals loop reads as "drop the one spanning interval".
  if(!suppressesOvulation(method)) return null;
  const recal = method==='injectable' ? CONTRACEPTION_RECAL.injectable : null;
  const recalExcludeStarts = recal
    ? new Set(starts.filter(s=>s>=stoppedAt).slice(0, recal.cycles).filter(s=>diff(stoppedAt,s)<recal.days))
    : null;
  return {stoppedAt, since, recalExcludeStarts};
}
// WITHDRAWAL_BLEED_DAYS (2026-10-04): a bleed starting this soon after a hormonal method stopped is
// the withdrawal bleed of the last pack, not her first period. ⚠️ Dashtan's choice: a combined-pill
// withdrawal bleed usually starts 2-4 days after the last active pill; 7 leaves room for logging late.
const WITHDRAWAL_BLEED_DAYS=7;
// A start that belongs to a closed hormonal episode: a withdrawal bleed while on the method or just
// after it stopped. Its interval and its length stay out of cycle statistics (survey case 23).
function isHormonalEraStart(ex, start){
  return !!ex.since && start>=ex.since && start<=addISO(ex.stoppedAt, WITHDRAWAL_BLEED_DAYS);
}

// Skip-aware interval filter (added 2026-09-06). When a user misses logging a period start for
// one or more cycles, the interval between her two logged starts is roughly an INTEGER MULTIPLE of
// her true cycle length (she logs day 1, then day 62 with a ~30-day median — almost certainly two
// unlogged cycles, not one genuine 62-day cycle). Left alone, that interval corrupts `maxCycle`, the
// variability/irregularity range, and the mean cycle length predictions are built from — the same
// class of contamination the contraception/postpartum transition-interval exclusions above already
// guard against, just a different cause. **Scope, mirroring that precedent exactly**: this flags
// intervals for STATS use only (`maxCycle`, the variability trigger, `cycleLength`) — it must NEVER
// remove anything from `rawIntervals` itself (still the source for `cycleHistory`, shown in
// Calendar/history) or change which interval anchors the single-cycle prediction (`lastStart` is
// untouched). See the wiring below, which builds a separate `statsIntervals` array rather than
// filtering `rawIntervals` in place.
// SKIP_DETECT_MIN_INTERVALS: below this count a median is too noisy to trust as a multiple-of
// reference (mirrors `iqr()`'s own `arr.length<4` "too little data to filter" floor a few lines
// below) and the doc explicitly warns the rule "must never fire when only 2-3 intervals exist".
// ❌ Both constants below are a DASHTAN JUDGMENT CALL, not literature-sourced — the modernisation-
// options doc proposes the mechanism (flag intervals near k·median, k=2,3) but leaves the exact
// tolerance unspecified ("tolerance(k)"). SKIP_DETECT_TOLERANCE_RATIO=0.15 (±15% of the k·median
// target) was chosen here as a sensible relative-error band: tight enough that a genuinely long
// single cycle (PCOS/perimenopause-shaped, not a multiple of her own median) survives — see
// test/analyze.test.js's over-firing vector for the
// boundary this was checked against. Needs `npm run sweep` before ever being loosened.
const SKIP_DETECT_MIN_INTERVALS = 4;
const SKIP_DETECT_TOLERANCE_RATIO = 0.15;
// Returns, per interval, the multiple k (2 or 3) of her median it sits near, or 0 — a number rather
// than a boolean since 2026-10-28, because the question shown to her names the multiple.
function detectSkippedIntervals(intervals, minIntervals = SKIP_DETECT_MIN_INTERVALS, toleranceRatio = SKIP_DETECT_TOLERANCE_RATIO){
  if(intervals.length < minIntervals) return intervals.map(()=>0);
  const sorted=[...intervals].sort((a,b)=>a-b);
  const mid=Math.floor(sorted.length/2);
  const median = sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
  if(!median) return intervals.map(()=>0);
  return intervals.map(v=>{
    for(const k of [2,3]){
      const target=k*median;
      if(Math.abs(v-target) <= toleranceRatio*target) return k;
    }
    return 0;
  });
}

// PREGNANCY_END_BLEED_WINDOW (added 2026-09-24): how long after `endedOn` a bleed-start still counts
// as the end-of-pregnancy bleed whose FOLLOWING interval is recovery, not an organic cycle. The
// bleed usually starts before or on the day she records the end, but she may record it late.
// ⚠️ Dashtan's own tolerance, not a literature value — see the constants provenance record.
const PREGNANCY_END_BLEED_WINDOW=21;
// PREGNANCY_END_CARD_DAYS (added 2026-09-24): how long the "after a pregnancy ends" card stays
// available. Periods usually return 4–6 weeks after an early pregnancy ends (NICE NG126 patient
// information; ACOG PB 200) — 42 days covers that window and no longer.
const PREGNANCY_END_CARD_DAYS=42;
// The bleed that ends a recorded pregnancy: it starts after `since` and no later than
// PREGNANCY_END_BLEED_WINDOW after `endedOn`. It anchors the next cycle but is not a period, so its
// length stays out of period statistics (2026-10-04, survey case 22).
function isPregnancyEndBleedStart(ep, start){
  return start>=ep.since && diff(ep.endedOn, start)<=PREGNANCY_END_BLEED_WINDOW;
}
function pregnancyEndExclusion(ep, prevStart, start){
  if(prevStart<ep.since && start>=ep.since) return true;
  return isPregnancyEndBleedStart(ep, prevStart);
}
// pregnancyDangerSignFor (2026-10-04, survey case 21). While she is pregnant, the danger signs the
// pregnancy card lists (pregnancyWarning.card.*) that she can actually LOG, over today and the
// previous PREGNANCY_DANGER_LOOKBACK_DAYS days. 'urgent' mirrors the card's go-today list: heavy
// bleeding, bleeding with pain, severe (3) or one-sided pain, dizziness with bleeding or pain.
// Dizziness alone is common in early pregnancy and the card's sign is "severe dizziness or
// fainting", which a plain chip cannot express, so it does not fire alone. Any other bleeding is
// 'spotting' — the card's own "worth telling your doctor" line.
// ⚠️ The 2-day lookback is Dashtan's choice: long enough to catch yesterday's log, short enough
// that the alert does not linger after a resolved episode.
const PREGNANCY_DANGER_LOOKBACK_DAYS=2;
function pregnancyDangerSignFor(days, pregnant, t){
  if(!pregnant) return null;
  let bleeding=false, heavy=false, pain=false, severeOrOneSided=false, dizzy=false, lastOn=null;
  for(let k=PREGNANCY_DANGER_LOOKBACK_DAYS;k>=0;k--){
    const iso=addISO(t,-k); const d=days[iso];
    if(!d) continue;
    const p=d.pain;
    const signs=[!!d.flow, !!p, !!(d.symptoms&&d.symptoms.includes('dizziness'))];
    if(!signs.some(Boolean)) continue;
    lastOn=iso;
    if(d.flow){ bleeding=true; if(d.flow==='heavy') heavy=true; }
    if(p){ pain=true; if(p.severity===3||p.side==='left'||p.side==='right') severeOrOneSided=true; }
    if(signs[2]) dizzy=true;
  }
  if(heavy||severeOrOneSided||(bleeding&&pain)||(dizzy&&(bleeding||pain))) return {level:'urgent', lastOn};
  return bleeding ? {level:'spotting', lastOn} : null;
}
// recentPregnancyEndFor: the most recent ended episode, if it ended within PREGNANCY_END_CARD_DAYS
// and she has not since recorded a new pregnancy or a delivery (either makes the card about the
// wrong event). Returns {endedOn, daysSince} or null — dates only, like the history itself.
function recentPregnancyEndFor(episodes, pregnantSince, postpartumSince, today){
  if(!episodes.length || pregnantSince || postpartumSince) return null;
  const last=episodes.reduce((a,b)=>b.endedOn>a.endedOn?b:a);
  const daysSince=diff(last.endedOn, today);
  if(daysSince<0 || daysSince>PREGNANCY_END_CARD_DAYS) return null;
  return {endedOn:last.endedOn, daysSince};
}
// noPeriodNoteFor (added 2026-09-24) — "no period for 3 months" (6 if her cycles were already
// irregular). Secondary amenorrhoea is defined that way (NICE CKS Amenorrhoea; ASRM Practice
// Committee, Current evaluation of amenorrhea). Adolescents get 90 days whatever their pattern:
// ACOG CO 651 calls any cycle over 90 days abnormal even in the first gynecologic year.
//
// The ACTIVITY GATE is the part that matters most. "No period logged" is not "no period": a woman
// who stopped opening the app would otherwise be told her periods have stopped. So every
// NO_PERIOD_ACTIVITY_WINDOW-day block counted back from today must hold at least one logged day of
// any kind — the same honest-silence posture as the coverage gates elsewhere in this file.
// ⚠️ The 30-day block is Dashtan's own choice, not a literature value.
//
// Silent (null) while anything explains the absence: pregnancy or postpartum (predictionsSuspended),
// hormonal contraception (can stop bleeding by design), breastfeeding (lactational amenorrhoea),
// and self-reported perimenopause (a >=60-day gap is an expected STRAW+10 marker there, with its own
// copy). After an ended pregnancy the clock starts at endedOn, not at the pre-pregnancy period.
// Bleed classification and irregularity limits (2026-12-23, constants provenance record §AK).
const MIN_ON_SCHEDULE_PERIOD_DAYS=2;      // one light day stays spotting unless she says otherwise
const ON_SCHEDULE_TOLERANCE_DAYS=7;       // FIGO's own 7-day cycle-to-cycle variation
const FIGO_SHORTEST_CYCLE_DAYS=24;        // FIGO 2018 normal frequency starts at 24 days
const COLD_START_SPOTTING_MAX_DAYS=2;
const MAX_AVERAGED_CYCLE_DAYS=120;
const VERY_LONG_CYCLE_DAYS=90;            // PCOS guideline 2023: any one cycle over 90 days
const FIRST_YEAR_DAYS=365;
const VARIABILITY_WINDOW_CYCLES=12;
const NO_PERIOD_DAYS_REGULAR=90;
const NO_PERIOD_DAYS_IRREGULAR=180;
const NO_PERIOD_ACTIVITY_WINDOW=30;
function noPeriodNoteFor({ days, lastStart, today, irregular, developmentallyNormal, excluded, pregnancyEpisodes }){
  if(excluded || !lastStart) return null;
  const endedAfter = pregnancyEpisodes.map(ep=>ep.endedOn).filter(d=>d>lastStart).sort().pop();
  const anchor = endedAfter || lastStart;
  const daysSince = diff(anchor, today);
  const threshold = (irregular && !developmentallyNormal) ? NO_PERIOD_DAYS_IRREGULAR : NO_PERIOD_DAYS_REGULAR;
  if(daysSince < threshold) return null;
  if(!activeEveryBlock(days, anchor, today, daysSince)) return null;
  return { daysSince, threshold };
}
// The same absence for a woman who logged little or nothing meanwhile (2026-12-23, E4). The gate above kept a woman who
// logs only her periods from ever hearing about a missed one. Her gap is not evidence, so this ASKS: she reads it only
// after opening the app again.
function noPeriodAskNoteFor({ lastStart, today, irregular, developmentallyNormal, excluded, pregnancyEpisodes, noPeriodNote }){
  if(excluded || noPeriodNote || !lastStart) return null;
  const endedAfter = pregnancyEpisodes.map(ep=>ep.endedOn).filter(d=>d>lastStart).sort().pop();
  const daysSince = diff(endedAfter || lastStart, today);
  const threshold = (irregular && !developmentallyNormal) ? NO_PERIOD_DAYS_IRREGULAR : NO_PERIOD_DAYS_REGULAR;
  return daysSince < threshold ? null : { daysSince };
}
// Every NO_PERIOD_ACTIVITY_WINDOW-day block from `anchor` to `today` holds a logged day of any kind.
function activeEveryBlock(days, anchor, today, daysSince){
  const logged = Object.keys(days).filter(d=>days[d] && d>anchor && d<=today);
  for(let k=0; k<Math.floor(daysSince/NO_PERIOD_ACTIVITY_WINDOW); k++){
    const hi=addISO(today, -k*NO_PERIOD_ACTIVITY_WINDOW), lo=addISO(today, -(k+1)*NO_PERIOD_ACTIVITY_WINDOW);
    if(!logged.some(d=>d>lo && d<=hi)) return false;
  }
  return true;
}
// bleedAfterLongGapFor (added 2026-12-22) — a bleed that starts LONG_GAP_BLEED_DAYS or more after the last
// logged bleeding. Twelve months without a period is the definition of menopause after the fact, and any
// bleeding after that needs assessing (NICE NG12; about 9% have endometrial cancer, Clarke 2018). Until now
// the engine called such a bleed a period and predicted the next one. The app stores no age and must not
// guess a cause: a year-long gap needs a doctor at any age (PCOS and other causes of absent periods too).
//
// `loggedThroughout` is noPeriodNote's activity gate over the gap: true means she logged through it, so the
// gap is real; false means she may simply have stopped opening the app, so the card ASKS and no prediction
// is held (forecast.js longGapHoldsPrediction).
//
// Silent while something explains the gap: pregnancy, postpartum or breastfeeding now; a birth or an ended
// pregnancy around the gap; a hormonal method at any time during it. 🔴 NOT silent for perimenopause or
// hormone therapy: bleeding after a bleed-free spell on HRT needs an ultrasound referral (British Menopause
// Society, June 2026).
// ❌ LONG_GAP_CARD_DAYS=90 is Dashtan's own: long enough to book a visit, and where noPeriodNote takes over.
const LONG_GAP_BLEED_DAYS=365;
const LONG_GAP_CARD_DAYS=90;
const BIRTH_BEFORE_GAP_DAYS=42;   // = lochia's upper bound: her last bleed before the gap may be lochia
function hormonalMethodDuring(episodes, from, to){
  return episodes.some(({method, since, stoppedAt})=>
    suppressesOvulation(method) && (!since || since<=to) && (!stoppedAt || stoppedAt>=from));
}
function bleedAfterLongGapFor({ days, bleedEpisodes, today, excluded, births, pregnancyEpisodes, contraceptionEpisodes }){
  if(excluded) return null;
  for(let i=bleedEpisodes.length-1; i>0; i--){
    const startedOn = bleedEpisodes[i].start;
    const sinceStart = diff(startedOn, today);
    if(sinceStart > LONG_GAP_CARD_DAYS) return null;
    const lastBleedOn = bleedEpisodes[i-1].end;
    const gapDays = diff(lastBleedOn, startedOn);
    if(sinceStart<0 || gapDays<LONG_GAP_BLEED_DAYS) continue;
    const bornAround = births.some(d=>d>=addISO(lastBleedOn,-BIRTH_BEFORE_GAP_DAYS) && d<=startedOn);
    const pregnantAround = pregnancyEpisodes.some(ep=>ep.since<=startedOn && ep.endedOn>=lastBleedOn);
    if(bornAround || pregnantAround || hormonalMethodDuring(contraceptionEpisodes, lastBleedOn, startedOn)) return null;
    const dayBefore = addISO(startedOn,-1);
    return { startedOn, gapDays, loggedThroughout: activeEveryBlock(days, lastBleedOn, dayBefore, diff(lastBleedOn, dayBefore)) };
  }
  return null;
}
// perimenopausePregnancyNoteFor (added 2026-11-15, a deliberate product decision). In perimenopause noPeriodNote is
// silent on purpose and `unusuallyLongCycle` needs three logged starts, so a woman with one or two
// periods logged and a late period was told nothing about a pregnancy test — while pregnancy stays
// possible: FSRH (Contraception for Women Aged over 40, and its menopause guidance) advises
// contraception until 2 years after the last period if it came before 50, and 1 year if at 50 or
// later. This prompts the test, calmly. (Until 2026-12-10 this said "12 months, NICE NG23"; the
// 2-year rule is FSRH's, and the clinical pre-review could not confirm that NICE NG23 states it.)
// "Late": past PERI_PREGNANCY_PROMPT_DAYS since her last period (a >=60-day gap is the STRAW+10
// late-transition marker, so before it a long gap is ordinary for her stage), and past her one
// logged gap + 5 days when she has two periods logged (the unusuallyLongCycle buffer). It stops at
// PERI_POSTMENOPAUSE_DAYS. Same silences as noPeriodNote, and the same activity gate.
// ⚠️ 60 rests on STRAW+10's marker, not on a pregnancy-testing source. 730 is FSRH's 2-year rule for
// a woman under 50 (2026-12-10, clinical pre-review A3; was 365, which is the definition of menopause
// after the fact, not the point where contraception can stop before 50). The profile stores no age,
// so the under-50 figure applies to everyone: the safe direction. Android and iOS carry the same value.
const PERI_PREGNANCY_PROMPT_DAYS=60;
const PERI_POSTMENOPAUSE_DAYS=730;
function perimenopausePregnancyNoteFor({ days, starts, today, excluded, pregnancyEpisodes, gapBuffer }){
  if(excluded || !starts.length || starts.length>=3) return null;
  const lastStart = starts[starts.length-1];
  const endedAfter = pregnancyEpisodes.map(ep=>ep.endedOn).filter(d=>d>lastStart).sort().pop();
  const anchor = endedAfter || lastStart;
  const daysSince = diff(anchor, today);
  const loggedGap = starts.length===2 ? diff(starts[0], starts[1]) : null;
  const threshold = Math.max(PERI_PREGNANCY_PROMPT_DAYS, loggedGap!=null ? loggedGap+gapBuffer : 0);
  if(daysSince<threshold || daysSince>=PERI_POSTMENOPAUSE_DAYS) return null;
  if(!activeEveryBlock(days, anchor, today, daysSince)) return null;
  return { daysSince };
}
// bleedAroundSexNotesFor (postcoitalBleedNoteFor until 2026-12-23; added 2026-09-24) — bleeding that is not a period, starting on a day she
// logged sex or the day after. Bleeding after sex needs assessment (NICE CKS: postcoital bleeding —
// cervical causes, chlamydia and other STIs); one episode after first sex, friction or dryness is
// common and harmless, so it takes POSTCOITAL_MIN_EPISODES separate episodes, at least
// POSTCOITAL_EPISODE_GAP days apart so one prolonged bleed can't count twice, inside the last
// POSTCOITAL_LOOKBACK_DAYS. ⚠️ All three are Dashtan's own thresholds; NICE sets none.
//
// PRIVACY. It reads `sex`, which applyDecoyStrip removes — under decoy it is null by construction.
// It never reaches a push notification (Insights card only), and its doctor question is dropped
// whenever the PDF's own «فعالیت جنسی» switch is off, because the question itself discloses sex.
const POSTCOITAL_MIN_EPISODES=2;
const POSTCOITAL_EPISODE_GAP=14;
const POSTCOITAL_LOOKBACK_DAYS=365;
const POSTCOITAL_CHANCE_LIMIT=0.05;
function bleedAroundSexNotesFor(days, bleedEpisodes, today){
  const hadSex = iso => days[iso]?.sex?.happened === true;
  const hits = [];
  // adjacentStarts (2026-10-02): EVERY sex-adjacent non-period episode, including the ones the gap
  // rule folds into an earlier hit. buildDoctorQuestions uses it to keep these episodes out of the
  // "unexplained spotting" count while this note's own question is shown — one finding, one slot.
  const adjacentStarts = [];
  for(const ep of bleedEpisodes){
    if(ep.classification==='period' || ep.reason==='postpartum-lochia') continue;
    if(diff(ep.start, today) > POSTCOITAL_LOOKBACK_DAYS) continue;
    if(!(hadSex(ep.start) || hadSex(addISO(ep.start, -1)))) continue;
    adjacentStarts.push(ep.start);
    if(hits.length && diff(hits[hits.length-1], ep.start) < POSTCOITAL_EPISODE_GAP) continue;
    hits.push(ep.start);
  }
  if(hits.length < POSTCOITAL_MIN_EPISODES) return { postcoital: null, betweenPeriods: null };
  // Counting alone fires by chance (2026-12-23, E10): with sex twice a week about half of all days are the day of sex or
  // the day after, and 68% of simulated women with four unrelated spotting days a year got this note. So the count is
  // compared with what chance gives for HER days. When it does not stand out, the bleeding itself still matters, so
  // she gets the neutral note instead. Never raise POSTCOITAL_MIN_EPISODES to quiet this.
  const others = [];
  for(const ep of bleedEpisodes){
    if(ep.classification==='period' || ep.reason==='postpartum-lochia' || adjacentStarts.includes(ep.start)) continue;
    if(diff(ep.start, today) > POSTCOITAL_LOOKBACK_DAYS) continue;
    if(others.length && diff(others[others.length-1], ep.start) < POSTCOITAL_EPISODE_GAP) continue;
    others.push(ep.start);
  }
  const episodes = hits.length + others.length;
  const standsOut = chanceOfAtLeast(hits.length, episodes, shareOfDaysAfterSex(days, bleedEpisodes, today, hadSex)) <= POSTCOITAL_CHANCE_LIMIT;
  return standsOut
    ? { postcoital: { episodes: hits.length, lastOn: hits[hits.length-1], adjacentStarts }, betweenPeriods: null }
    : { postcoital: null, betweenPeriods: { episodes } };
}
// How much of her time outside periods is the day of sex or the day after: the rate chance alone would give.
function shareOfDaysAfterSex(days, bleedEpisodes, today, hadSex){
  const oldest = addISO(today, -POSTCOITAL_LOOKBACK_DAYS);
  const firstLogged = Object.keys(days).filter(d=>days[d]).sort()[0] || today;
  const from = firstLogged > oldest ? firstLogged : oldest;
  const inPeriod = iso => bleedEpisodes.some(e=>e.classification==='period' && iso>=e.start && iso<=e.end);
  let total=0, exposed=0;
  for(let iso=from; iso<=today; iso=addISO(iso,1)){
    if(inPeriod(iso)) continue;
    total++;
    if(hadSex(iso) || hadSex(addISO(iso,-1))) exposed++;
  }
  return total ? exposed/total : 0;
}
// Binomial upper tail: the chance of k or more of n episodes landing on such days if they were unrelated.
function chanceOfAtLeast(k, n, p){
  let below=0, term=Math.pow(1-p, n);
  if(p>=1) return 1;
  for(let i=0;i<k;i++){ below+=term; term*=((n-i)/(i+1))*(p/(1-p)); }
  return 1-below;
}
// offPeriodPainNoteFor (added 2026-09-24) — pelvic pain that keeps coming back AWAY from her
// periods. Chronic pelvic pain is defined as non-cyclic pain lasting 6 months or more (RCOG Green-top
// Guideline 41; EAU chronic pelvic pain guideline), and it is a condition in its own right that the
// period-anchored painPatternNote cannot see. "Away from her periods" = outside every accepted
// period from 3 days before it to 1 day after (premenstrual pain is cyclic, not this), and not on a
// day she tagged ovulation pain. Fires when such pain was logged in at least
// OFF_PERIOD_PAIN_MIN_MONTHS different calendar months inside the last OFF_PERIOD_PAIN_LOOKBACK
// days — "recurring through most of six months", which also means a user who logs rarely cannot
// fire it. ⚠️ The 4-of-6-months reading is Dashtan's own; RCOG sets duration, not a logging rule.
const OFF_PERIOD_PAIN_LOOKBACK=183;
const OFF_PERIOD_PAIN_MIN_MONTHS=4;
// The lookback expressed in months — only for the copy: pain in every one of them reads «در هر شش
// ماه گذشته» rather than «۶ ماهِ مختلف از شش ماه گذشته» (2026-09-30).
const OFF_PERIOD_PAIN_WINDOW_MONTHS=6;
function offPeriodPainNoteFor(days, bleedEpisodes, today){
  const near=new Set();
  for(const ep of bleedEpisodes){
    if(ep.classification!=='period') continue;
    for(let d=addISO(ep.start,-3); d<=addISO(ep.end,1); d=addISO(d,1)) near.add(d);
  }
  const months=new Set();
  for(const iso of Object.keys(days)){
    const e=days[iso];
    if(!e?.pain || !(e.pain.severity>=1) || near.has(iso)) continue;
    if(diff(iso,today)<0 || diff(iso,today)>OFF_PERIOD_PAIN_LOOKBACK) continue;
    if((e.symptoms||[]).includes('ovulation_pain')) continue;
    months.add(iso.slice(0,7));
  }
  return months.size>=OFF_PERIOD_PAIN_MIN_MONTHS ? { months: months.size, allMonths: months.size>=OFF_PERIOD_PAIN_WINDOW_MONTHS } : null;
}
// heavyFlowNoteFor (added 2026-09-30) — repeated heavy periods read from the FLOW LEVEL alone, for
// the user who never fills in the PBAC counts. Until now `flow:'heavy'` fed nothing: the only
// heavy-bleeding signal was pbacMenorrhagiaSignal, and PBAC is optional work most users skip.
// NICE NG88 defines heavy menstrual bleeding by its effect on her life, not by a volume, so her own
// "heavy" rating is legitimate evidence — but one heavy period, or one or two heavy days, is common
// and not a pattern. Hence: at least HEAVY_FLOW_MIN_DAYS days logged 'heavy' within a period, in at
// least HEAVY_FLOW_MIN_PERIODS of her last HEAVY_FLOW_WINDOW_PERIODS periods.
// ❌ All three numbers are a deliberate product decision (2026-09-30), not literature values — no guideline sets a
// day count for self-rated flow. See the constants provenance record.
// Only 'period'-classified episodes count (spotting and postpartum lochia are not periods). Not
// suppressed on contraception, copper IUD or in adolescence: heavy bleeding matters in all three,
// and pbacMenorrhagiaSignal is unsuppressed for the same reason. Silent while predictionsSuspended.
const HEAVY_FLOW_MIN_DAYS=3;
const HEAVY_FLOW_MIN_PERIODS=2;
const HEAVY_FLOW_WINDOW_PERIODS=3;
function heavyFlowNoteFor(days, bleedEpisodes){
  const periods=bleedEpisodes.filter(ep=>ep.classification==='period').slice(-HEAVY_FLOW_WINDOW_PERIODS);
  if(periods.length<HEAVY_FLOW_MIN_PERIODS) return null;
  let heavyPeriods=0;
  for(const ep of periods){
    let n=0;
    for(let d=ep.start; d<=ep.end; d=addISO(d,1)) if(days[d]?.flow==='heavy') n++;
    if(n>=HEAVY_FLOW_MIN_DAYS) heavyPeriods++;
  }
  return heavyPeriods>=HEAVY_FLOW_MIN_PERIODS ? { periods: heavyPeriods, evaluated: periods.length } : null;
}
function analyze(days, trackingGoal='track', cycleStage=null, perimenopauseFlag=false, postpartum=null, pregnantSince=null, contraceptionState=null, contraceptionEvents=null, menarcheApprox=null, pregnancyHistory=null, intents=null){
  const pregnancyEpisodes = sanitizePregnancyHistory(pregnancyHistory);
  const { since: postpartumSince=null, breastfeeding: exclusivelyBreastfeeding=false, history: postpartumHistory=[] } = postpartum || {};
  const contraceptionInput = contraceptionState || {};
  const { method: contraceptionMethod=null, since: contraceptionSince=null, stoppedAt: contraceptionStoppedAtRaw=null } =
    isUnusedContraceptionEpisode(contraceptionInput) ? {} : contraceptionInput;
  const contraceptionHistory = (contraceptionInput.history || []).filter(ep=>!isUnusedContraceptionEpisode(ep));
  const { emergencyContraception=null, missedDose=null } = contraceptionEvents || {};
  const all=Object.keys(days).filter(d=>days[d]&&days[d].flow!=null).sort();
  // t0: only for the early-return stub below (before `all.length` is known to be non-zero). The
  // main path hoists its own `t` separately further down — same helper, unrelated variable, not
  // reused across the two branches on purpose (the early-return branch never reaches that point).
  const t0=todayISO();
  // recentPregnancyEnd (added 2026-09-24) — computed before the no-data early return because a
  // woman whose pregnancy just ended may have no flow logged yet, and she is exactly who the card
  // is for. See recentPregnancyEndFor's own comment.
  const recentPregnancyEnd = recentPregnancyEndFor(pregnancyEpisodes, pregnantSince, postpartum?.since ?? null, t0);
  if(!all.length){
    // 2026-08-03: now calls the SAME shared functions as the main path below (contraceptionActiveInfo/
    // emergencyContraceptionActiveFor/missedDoseActiveFor, declared just above analyze()) instead of a
    // separate hand-rolled copy — the hand-rolled copy had silently drifted from the main path on all
    // three (missing the injectable auto-lapse, a hardcoded 7 instead of EC_EFFECT_WINDOW_DAYS, and no
    // larc exclusion for missedDoseActive). See that section's comment.
    const { contraceptionStoppedAt: stoppedAt0, contraceptionActive: contraceptionActive0 } =
      contraceptionActiveInfo(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t0);
    const emergencyContraceptionActive0 = emergencyContraceptionActiveFor(emergencyContraception, t0);
    const { active: missedDoseActive0, manuallyActive: missedDoseManuallyActive0 } =
      missedDoseActiveFor(contraceptionMethod, contraceptionActive0, missedDose, t0, contraceptionSince);
    // developmentallyNormal here used to be an unconditional `cycleStage==='new'` with no expiry at
    // all — defensible while the only available anchor (starts[0]) needed logged data this branch
    // by definition doesn't have. menarcheApprox is an anchor that does NOT need logged data, so as
    // of 2026-08-16 the stub can and does apply the same DEVELOPMENTAL_DAY_SPAN expiry as the main
    // path: a girl well past the developmental window (DEVELOPMENTAL_DAY_SPAN, 1095d/3yr as of
    // task 27) who hasn't logged a period yet is not developmentally normal just because the app
    // has nothing on file about her. This stub never read DEVELOPMENTAL_CYCLE_COUNT (0 cycles
    // logged, by definition) so task 27's removal of that guard from the main path changes nothing
    // here — the two paths were already calendar-only in this branch.
    const developmentallyNormal0 = cycleStage==='new' &&
      (!menarcheApprox || diff(`${menarcheApprox}-01`, t0) < DEVELOPMENTAL_DAY_SPAN);
    // regularity/regularityStd added to this stub 2026-08-23. The stub omitted them entirely, so
    // `a.regularity` was `undefined` for a zero-data user. `Insights` early-returns before its two
    // uses and `DataTab` guards on hasData, but `components.jsx`'s medical-summary stat block does
    // neither and rendered an EMPTY tile under the «وضعیت فواصل قاعدگی» label. 'unknown' is what
    // the main path already returns when there aren't enough intervals to grade, so this makes the
    // stub agree with it rather than inventing a state — same anti-drift reason as the 2026-08-03
    // constant hoists.
    // pregnantSince / postpartumSince are echoed for the same reason (2026-11-29): the main path
    // returns both, and profileProposals' «still pregnant?» (10 months) and «a year since birth»
    // checks read them. Without them the stub silenced both checks for exactly the users who log no
    // bleeding — most pregnant users and a new mother before her period returns — and the unbounded
    // breastfeeding branch is safe only because the second check exists. Kotlin and Swift already
    // echoed pregnantSince; all three now echo both.
    return {hasData:false,cycleLength:28,periodLength:5,cycleLengthMeasured:false,periodLengthMeasured:false,pregnancyDangerSign:pregnancyDangerSignFor(days, !!pregnantSince, t0),injectableLate:injectableLateFor(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t0),cycleLengthBand:null,pregnancyEndBleedStarts:[],starts:[],loggedCount:0,pmsStart:null,pmsDays:5,regularity:'unknown',regularityStd:null,isHighlyIrregular:false,irregularityReasons:[],cycleStage,developmentallyNormal:developmentallyNormal0,bleedEpisodes:[],postpartumActive:false,breastfeeding:exclusivelyBreastfeeding,lamLikelyEffective:null,pregnantActive:!!pregnantSince,pregnantSince,postpartumSince,predictionsSuspended:!!pregnantSince,recentPregnancyEnd,noPeriodNote:null,noPeriodAskNote:null,emergencyPillLateNote:null,missedDoseNoBleedNote:null,betweenPeriodsBleedNote:null,bleedAfterLongGap:null,perimenopausePregnancyNote:null,postcoitalBleedNote:null,offPeriodPainNote:null,heavyFlowNote:null,unusuallyLongCycle:false,contraception:contraceptionActive0&&suppressesOvulation(contraceptionMethod),contraceptionMethod,contraceptionActive:contraceptionActive0,contraceptionSince,contraceptionStoppedAt:stoppedAt0,justStoppedContraception:false,emergencyContraceptionActive:emergencyContraceptionActive0,emergencyContraceptionTakenOn:emergencyContraception?.takenOn??null,emergencyContraceptionType:emergencyContraception?.type??null,missedDoseActive:missedDoseActive0,missedDoseManuallyActive:missedDoseManuallyActive0,missedDoseLoggedOn:missedDose?.loggedOn??null,pbacMenorrhagiaSignal:false,latestPbacTotal:null,pbacHeavyBleedContext:null,pbacMenorrhagiaNearMenarche:false,mucusCorroboratesShift:null,mucusPeakDate:null,lhSurgeDate:null,fertileWindowMode:fertileWindowModeFor({trackingGoal,intents,missedDoseActive:missedDoseActive0,emergencyContraceptionActive:emergencyContraceptionActive0})};
  }

  // Pass 1: group logged flow days into RAW clusters wherever two logged bleeding days are the
  // same or the very next calendar day — UNCHANGED, zero-gap rule, exactly as before. Kept as its
  // own pass (rather than folded into the bridging below) specifically so it stays byte-for-byte
  // identical to the pre-2026-08-17 behavior every existing classification test already pins.
  const rawRuns=[]; let cur=[all[0]];
  for(let i=1;i<all.length;i++){ if(diff(all[i-1],all[i])<=1) cur.push(all[i]); else{rawRuns.push(cur);cur=[all[i]];} }
  rawRuns.push(cur);

  // FLOW_RANK hoisted here (previously declared ~30 lines further down, next to classifyRuns) —
  // Pass 2's tier-match guard below needs it before that point now. Nothing between the old and
  // new declaration sites reads it, so this is a pure move, not a behavior change.
  const FLOW_RANK={spotting:0,light:1,medium:2,heavy:3};
  const clusterMaxRank=cl=>Math.max(...cl.map(d=>FLOW_RANK[days[d].flow]??0));

  // Pass 2 (added 2026-08-17): bridge a SINGLE missed-logging day (gap<=2, i.e. at most one
  // unlogged calendar day between two raw clusters) into one run — but ONLY when both clusters
  // sit on the SAME side of the lightOnly boundary (both maxRank<=1 — spotting/light-only — or
  // both maxRank>=2 — real medium/heavy flow present). Sourced from THREE independent,
  // convergent references, none of which Dashtan's original zero-gap rule (no entry anywhere in
  // the constants provenance record, confirmed on checking — an unreviewed default, not a
  // considered decision) had ever been checked against:
  //   - WHO's prospective bleeding-diary methodology: "days of spotting that were not separated
  //     by more than one day were counted as days of bleeding."
  //   - Li et al. 2020: a period is bleeding "unbroken by >1 day on which only spotting, or no
  //     bleeding occurred" — >1 gap day ends it, so exactly 1 is tolerated.
  //     (Both via the review cited in docs/MENSTRUAL_SCIENCE_REFERENCES.md's "Bleeding episode
  //     boundary / run-grouping gap tolerance" entry.)
  //   - The Apple Women's Health Study (2023, PMC9877138) — the closest real-world analog to
  //     Dashtan's own problem (defining an episode from app-logged daily self-tracked bleeding,
  //     not a clinical-trial diary), fetched directly as a primary source: "Menstrual bleeding
  //     separated by 1 day of missed tracking or no flow was merged into 1 menses, and >=2 days
  //     without tracking was not merged." Exact same threshold, independently.
  // THE TIER-MATCH GUARD IS NOT OPTIONAL POLISH — a first version of this bridged ANY 1-day gap
  // regardless of tier, and broke 4 existing tests (V46, V48, V49, V50) by merging a deliberately
  // SEPARATE light precursor cluster into the real-flow cluster that follows it 1-2 days later —
  // exactly erasing the distinction `premenstrual-precursor`/PRECURSOR_LOOKAHEAD(=3) exists to
  // detect (Heitmann et al. 2014: premenstrual spotting is itself a clinically meaningful signal,
  // not noise to smooth over — see that constant's own comment below). V48's own fixture even
  // says so directly: "2026-02-26 deliberately left unlogged so the precursor and the real period
  // are two SEPARATE runs... rather than merging into one contiguous run at the grouping step."
  // The WHO/Li/Apple studies are answering a DIFFERENT question than PRECURSOR_LOOKAHEAD — theirs
  // is "was she bleeding on this missed-logging day, for duration-counting purposes," not "is
  // this light cluster meaningfully distinct from the real flow that follows it" — so applying
  // their rule blindly at the raw-grouping step collides with a MORE specific, already-clinically-
  // motivated mechanism Dashtan already has for exactly the light-then-real-flow case. The
  // tier-match guard is what keeps this change scoped to its actual target (a genuinely
  // homogeneous bleed with one missed logging day in the middle, e.g. two medium-flow clusters a
  // day apart) without touching the precursor mechanism's cross-tier cases at all. This is scoped as its own change rather than bundled with the two
  // `EXPLAINED_SPOTTING_REASONS`/header fixes from the same investigation.
  const runs=[];
  for(const cl of rawRuns){
    const prev=runs[runs.length-1];
    const gap=prev?diff(prev[prev.length-1],cl[0]):null;
    if(prev && gap<=2 && (clusterMaxRank(prev)<=1)===(clusterMaxRank(cl)<=1)){ prev.push(...cl); }
    else{ runs.push(cl); }
  }

  // Bleed classification redesign — classify every bleeding
  // run as a period start vs mid-cycle spotting, AUTOMATICALLY, from the data — never by asking
  // the user to judge a bleed. The classification is made transparent (`bleedEpisodes`, each with
  // a machine `reason`) so the UI can show *how* an episode was treated.
  //   - spotting-only run (no light/medium/heavy)          -> spotting, reason 'spotting-only'
  //   - a day flagged `notPeriod`                          -> spotting, reason 'manual' (reversible escape hatch)
  //   - light-only run landing near a confirmed thermal shift's expected next-menses date
  //     (firstHigh + this user's personalLuteal, see the anchor note below) -> period, reason 'luteal-anchored'
  //     (real menses can start light — proximity to the expected date, not intensity, decides)
  //   - light-only run landing near the SAME cycle's confirmed ovulation date                -> spotting, reason 'ovulation-anchored'
  //     (textbook ovulation spotting — ~8% of cycles; FIX 1, replaces the old flat gap<10 rule)
  //   - light-only run coinciding with peak (eggwhite) mucus or an LH surge (±1 day), with no
  //     shift-anchored verdict available                    -> spotting, reason 'fertile-signal' (FIX 2, corroboration)
  //   - light-only run shorter than this user's OWN observed period-length baseline (median of her
  //     own past accepted periods, never a flat literal), or a cold-start `len<=1` floor before any
  //     history exists                                      -> spotting, reason 'personal-baseline' /
  //                                                             'personal-baseline-coldstart' (FIX 3)
  //   - EITHER of the two 'period'-bound rules just above ('luteal-anchored' OR the 'flow' fallback
  //     from a non-brief/uncorroborated light run below), but the VERY NEXT logged run has real
  //     flow within PRECURSOR_LOOKAHEAD days — THIS run defers instead    -> spotting, reason
  //     'premenstrual-precursor' (added 2026-07-29 for the shift-anchored case, extended same day
  //     to the no-shift fallback below; see the shared followedByRealFlowSoon comment for the full
  //     reasoning — Heitmann 2014, the trade-off, why it's a separate constant from mensesTol)
  //   - anything else with real (light+) flow                -> period, reason 'flow'
  // The old flat `gap<10` constant is gone entirely (FIX 4 — no clinical basis for it).
  // FLOW_RANK is now declared above, next to Pass 1/2 of the run-grouping step — it needs to
  // exist before that point as of 2026-08-17. Not redeclared here.
  const runHasRealFlow=run=>run.some(d=>['light','medium','heavy'].includes(days[d].flow));
  // Pass 3 (added 2026-09-29): split LEADING spotting-tier days off a run that goes on to real flow.
  // Logged the natural way — «لکه‌بینی» for two days, then the period the very next morning — the
  // spotting sat in the same zero-gap run as the flow, so the period started on the first spotting
  // day: an 8-day "period" (firing the ≥8-day bleeding question), a cycle-day-1 anchor two days
  // early, and the Heitmann 2014 premenstrual-spotting pattern invisible, because
  // spottingPatternNote only counts runs classified 'premenstrual-precursor'. Cycle day 1 is the
  // first day of real bleeding (Sensiplan; FIGO counts the bleeding episode, not the cycle anchor).
  // Only runs of >= PREMENSTRUAL_SPOTTING_MIN_DAYS are split — the same >=2-day definition the note
  // counts — so a period that opens with ONE brown day keeps its start exactly as before.
  // The split-off part is then classified by the existing spotting-only branch, whose
  // followedByRealFlowSoon check (gap 1 <= PRECURSOR_LOOKAHEAD) makes it 'premenstrual-precursor'.
  const PREMENSTRUAL_SPOTTING_MIN_DAYS=2;
  for(let i=0;i<runs.length;i++){
    const run=runs[i];
    let lead=0;
    while(lead<run.length && days[run[lead]].flow==='spotting') lead++;
    if(lead>=PREMENSTRUAL_SPOTTING_MIN_DAYS && lead<run.length && runHasRealFlow(run.slice(lead))){
      runs.splice(i, 1, run.slice(0, lead), run.slice(lead));
      i++;
    }
  }
  // Corroborating signals (FIX 2): a light run that coincides with peak mucus or a recent LH
  // surge is corroborating evidence FOR ovulation spotting. Checked within the run's own dates
  // plus a ±1-day tolerance (fertile-window signs are commonly logged the day before/after the
  // bleed itself). Zero new fields — consumes the same day-entry fields the current-cycle
  // windowOpenDate/peakMucusDate/lastSurgeDate logic below already reads.
  const runFertileSignal=run=>run.some(d=>{
    const hit=iso=>{ const dd=days[iso]; return !!dd && (dd.mucus==='eggwhite' || dd.lh==='peak' || dd.lh==='positive'); };
    return hit(d) || hit(addISO(d,-1)) || hit(addISO(d,1));
  });
  // Classifies every run given an estimate of this user's personal luteal length. Run as a
  // two-pass process (below) because the ovulation-anchored rule needs personalLuteal, which
  // itself is only knowable from REAL period starts — i.e. from this same classification's own
  // output. Pass 1 seeds the population default (14); pass 2 (a no-op unless real luteal
  // observations exist) reclassifies with the refined, personal value.
  // premenstrual-precursor look-ahead (added 2026-07-29, extended to the no-shift fallback
  // 2026-07-29 same day). Shared by BOTH
  // classification pieces below: Piece 1 (light run near a confirmed thermal shift's
  // expectedMenses) and Piece 3 (the no-confirmed-shift fallback, comparing against this user's
  // own baseline). A light run does NOT by itself mean it's the period — real premenstrual
  // spotting commonly precedes true onset by 1-3+ days (Heitmann et al. 2014, Am J Obstet
  // Gynecol: premenstrual spotting of ≥2 days is strongly associated with histologically
  // confirmed endometriosis in an infertility cohort — a real, sometimes clinically meaningful
  // pattern, not just noise to smooth over). Folding it into a false 'period' call both corrupts
  // the cycle-day-1 anchor downstream classification/prediction depend on, AND hides that
  // pattern from the user/doctor. So: before accepting a light run as the period start, check
  // whether the VERY NEXT logged run has real (light/medium/heavy) flow and starts within
  // PRECURSOR_LOOKAHEAD days. If so, defer — this run is spotting, and that next run becomes the
  // period start on its own (any run with real flow already falls through to 'period'/'flow'
  // unconditionally in Piece 3, so no further change was needed there for the run being deferred
  // TO). If nothing real-flow follows within the window, keep the original behavior.
  // PRECURSOR_LOOKAHEAD is a SEPARATE constant from the mensesTol tolerance used in Piece 1's own
  // nearExpectedMenses check, even though both currently equal 3 for the same physiological
  // reasoning (Sensiplan's 3-over-6 confirmation lag). Kept distinct on purpose — mensesTol
  // governs "how close to expectedMenses counts as near," this governs "how soon after must real
  // flow follow to defer," a different question the sweep harness characterizes independently
  // (see the precursorLookahead knob in scripts/param-sweep.cjs) rather than one number silently
  // doing two jobs.
  // Known trade-off, stated plainly rather than glossed over: this can also fire for a genuinely
  // single period that got split into two logged runs purely by a missed logging day (not true
  // precursor spotting) — in that case the recognized period-start date shifts a few days later
  // than the true one. That's judged an acceptable trade: the failure mode it replaces (every
  // such case unconditionally becoming a fabricated SECOND period, corrupting
  // personalLuteal/interval stats) is more severe than a start-date that's off by a few days
  // while still counted once. Only the immediate next run is checked (no unbounded chain scan) —
  // deliberately simple; a light run followed by ANOTHER light run (rather than a clearly-real
  // one) still resolves correctly in practice because 'light' itself already counts as real flow
  // here, so a chain of close light runs cascades correctly to whichever run is NOT followed by
  // another nearby run.
  const PRECURSOR_LOOKAHEAD=3;
  const followedByRealFlowSoon=(idx, runEnd)=>{
    const nextRun=runs[idx+1];
    return nextRun!=null
      && diff(runEnd, nextRun[0])<=PRECURSOR_LOOKAHEAD
      && runHasRealFlow(nextRun);
  };
  function classifyRuns(personalLutealGuess){
    // Shared thermal-shift anchoring — EXTRACTED 2026-08-17 (pure refactor, no behaviour change on
    // its own) so the no-real-flow branch and Piece 1 below share ONE source of truth for this math
    // instead of two copies that could drift. Returns null when there is no accepted period to
    // search from, or no confirmed shift this cycle.
    //
    // The search window runs from the last accepted period through the NEXT bleeding run (or
    // through today, for the most recent one) — not just up to `start` — because thermal-shift
    // CONFIRMATION lags real ovulation by design (Sensiplan's 3-over-6 rule needs several days of
    // subsequent readings), so classic day-14 spotting itself precedes its own confirmation. Safe
    // because analyze() runs once over already-logged history, not a live stream: "looking a few
    // days past the spotting day" uses data that already exists, never future data that doesn't.
    const anchorFor=(idx, start, lastAcceptedStart)=>{
      if(lastAcceptedStart==null) return null;
      const nextRunStart = runs[idx+1] ? runs[idx+1][0] : null;
      const boundEnd = nextRunStart || addISO(todayISO(),1);
      const shift=detectThermalShift(days, lastAcceptedStart, boundEnd);
      if(!shift) return null;
      // Anchor to firstHigh (Sensiplan's 1.hM, the first elevated reading), NOT shiftConfirmedOn
      // (the 3rd/4th reading that CONFIRMS the shift, 2-3 days later depending on which
      // detectThermalShift branch fired). personalLuteal is measured from firstHigh too (see
      // lutealObsFrom below) — anchor and measurement must match, and firstHigh is the anchor the
      // 11.8-day population default (Mitake 2023, Sensiplan high-temperature-phase convention) was
      // itself measured against. See docs/MENSTRUAL_SCIENCE_REFERENCES.md "Luteal phase length
      // variability" 2026-07-22 addendum for the full reasoning (a prior version anchored to
      // shiftConfirmedOn, which is branch-dependent — 2 days after firstHigh in the standard rule,
      // 3 under Exception 1 — so it couldn't be corrected with one constant).
      const expectedMenses=addISO(shift.firstHigh, personalLutealGuess);
      // Tolerance windows are hand-tuned, not literature-pinned (see AGENTS.md magic numbers).
      // mensesTol tightened 4d -> 3d on 2026-07-29 (a deliberate product decision, closing the "one remains open"
      // item from the engine scorecard 2026-07-26/28 rounds). Two reasons converge on 3: (1) the
      // oracle sweep (docs/ENGINE_SCIENCE_EXPLAINER.md §3, scripts/param-sweep.cjs) measured ±4d as
      // sitting EXACTLY on the misclassification boundary (≤3 -> 100% accuracy on the synthetic
      // near-menses cohort, ≥4 -> 50%); (2) Sensiplan's own 3-over-6 rule needs three consecutive
      // RE-MEASURED 2026-09-05, the first run of this knob since a refactor silently disarmed its
      // sweep anchor (see scripts/param-sweep.cjs's mensesTol comment). The BOUNDARY reproduces
      // exactly — 100% class accuracy at ≤3, first misclassification at 4 — so reason (1) stands
      // and 3 is still the right value. The MAGNITUDE in the sentence above does not: ≥4 now scores
      // 67%, not 50%, because a third oracle cohort (bleedPrecursor) was added on 2026-07-29 after
      // that measurement and changed the denominator. Left in place rather than silently rewritten
      // so the stale figure is visible as stale; what is load-bearing is the boundary, not the 50%.
      // elevated readings to CONFIRM a thermal shift, so the confirmed shift this anchor
      // (`firstHigh`) is built from already trails true ovulation/progesterone rise by up to 3 days
      // — a menses-tolerance wider than that lag risks folding genuine premenstrual spotting into a
      // false 'period' call. Neither is a direct citation for "3 days" as a bleed-classifier
      // tolerance specifically — remains ❌ hand-tuned — but both point the same direction.
      // CORRECTION (2026-07-29, same day): an earlier version of this comment additionally cited
      // "the ASRM's luteal-phase-deficiency framework" as support for the 3-day figure. Checked
      // against the actual source (ASRM Practice Committee, "Diagnosis and treatment of luteal
      // phase deficiency," Fertil Steril 2021) and it doesn't hold up: ASRM defines LPD as a WHOLE
      // luteal-phase length of ≤10 days (ovulation-to-menses, not a "days of premenstrual spotting"
      // count), and the committee opinion itself says there is no reproducible diagnostic standard
      // for LPD and that current evidence does NOT support it as an independently significant
      // clinical entity outside a known pathology. It is not a source for a 3-day spotting
      // tolerance at all. Removed rather than left to quietly mislead a future reader. (ASRM's ≤10-day figure IS relevant
      // elsewhere in this file — see classificationLuteal's ≤8 floor / possible-short-luteal-pattern
      // below, a genuinely different, still-open question about whether that threshold should move
      // toward 10.)
      // ±2d around the confirmed ovulation date is unchanged: ovulation spotting clusters tightly
      // around ovulation itself, and the sweep confirmed ±2d safe with margin (±1d would zero out
      // ovulation-anchored spotting detection entirely).
      // RE-MEASURED 2026-09-05 alongside mensesTol above, same reason. Boundary reproduces: 2 is
      // the minimum value scoring 100%, and 1 is the first that misclassifies. Same magnitude
      // caveat — ±1d scores 67%, not "zero out entirely"; that phrasing described the one
      // ovulation cohort in isolation, not the three-cohort oracle set the sweep scores today.
      return {
        nearExpectedMenses: Math.abs(diff(expectedMenses, start))<=3,
        nearOvulation: Math.abs(diff(shift.ovulationDate, start))<=2,
      };
    };
    const nextRunIsHeavier = idx => !!runs[idx+1]?.some(d=>(FLOW_RANK[days[d].flow]??0)>=FLOW_RANK.medium);
    const eps=[]; let lastAcceptedStart=null; const acceptedLens=[]; const acceptedGaps=[];
    for(let idx=0; idx<runs.length; idx++){
      const run=runs[idx];
      const start=run[0], end=run[run.length-1], len=diff(start,end)+1;
      const manualExclude=run.some(d=>days[d]&&days[d].notPeriod===true);
      const hasReal=runHasRealFlow(run);
      const maxRank=Math.max(...run.map(d=>FLOW_RANK[days[d].flow]??0));
      let classification, reason;
      // Her own answer beats every rule below (2026-12-23, E3): «this was my period» on the bleed card.
      if(run.some(d=>days[d]&&days[d].isPeriod===true)){ classification='period'; reason='confirmed'; }
      else if(!hasReal){
        // A run with no light/medium/heavy day is ALWAYS spotting — that verdict is not in
        // question here and is deliberately hard-locked below. What changed 2026-08-17 is the
        // REASON.
        //
        // THE BUG THIS FIXES. This branch used to short-circuit straight to a flat 'spotting-only'
        // for every run of pure `spotting`-tier days, before any of the anchoring logic in the
        // `else` block below could run. That made 'ovulation-anchored' unreachable for exactly the
        // runs most likely to BE ovulation spotting (light, 1-2 days, mid-cycle) — a user logging
        // literal «لکه‌بینی» at cycle day 14, with a confirmed thermal shift sitting right there in
        // her own BBT data, still got the uninformative 'spotting-only'. Same for
        // 'premenstrual-precursor': a user who logs spotting-tier (not light-tier) for the two days
        // before her period is the most on-the-nose case of the Heitmann et al. 2014 pattern
        // `spottingPatternNote` exists to surface, and she was invisible to it, because that note
        // counts episodes with reason==='premenstrual-precursor'.
        //
        // Found while investigating why buildDoctorQuestions' Priority 5 ("unexplained spotting")
        // can never fire: its exclusion set lists every reason classifyRuns can assign, so its
        // filter is always empty. Narrowing that set alone would have been wrong — with every pure
        // spotting run collapsed into one bucket, benign day-14 ovulation spotting and erratic
        // intermenstrual bleeding are indistinguishable, so the question would have fired on both.
        // The reason had to become informative FIRST.
        //
        // WHAT IS DELIBERATELY NOT REACHABLE HERE: 'luteal-anchored', because that is a 'period'
        // verdict and a run with no real flow day must never be promoted to a period. When the
        // anchor says "near expected menses" but no real flow follows, the reason stays
        // 'spotting-only' rather than borrowing a label that would imply a verdict this branch
        // cannot make. Same for 'personal-baseline'/'-coldstart': those compare a run's LENGTH
        // against her own period baseline to answer "is this too brief to be a period" — a question
        // already settled here by the absence of any real flow day, so applying them would be
        // reasoning about the wrong thing.
        //
        // Precedence mirrors the real-flow path below exactly (shift-anchored first, then the
        // fertile-signal/precursor fallbacks) so the two branches stay explainable as one rule.
        classification='spotting';
        let refined=null;
        const anchor=anchorFor(idx, start, lastAcceptedStart);
        if(anchor && anchor.nearExpectedMenses){
          if(followedByRealFlowSoon(idx, end)) refined='premenstrual-precursor';
        }
        else if(anchor && anchor.nearOvulation) refined='ovulation-anchored';
        else if(runFertileSignal(run)) refined='fertile-signal';
        else if(followedByRealFlowSoon(idx, end)) refined='premenstrual-precursor';
        reason = refined || 'spotting-only';
      }
      else if(manualExclude){ classification='spotting'; reason='manual'; }
      else{
        const lightOnly=maxRank<=1;
        let decided=false;
        // Piece 1: ovulation-anchored, only meaningful for ambiguous (light-only) runs — a
        // medium/heavy day is unambiguous real flow regardless of cycle timing. The anchoring
        // math itself now lives in `anchorFor` at the top of this function (extracted 2026-08-17,
        // shared with the no-real-flow branch above); its comment carries the full reasoning for
        // the firstHigh anchor and both tolerance windows.
        if(lightOnly && lastAcceptedStart!=null){
          const anchor=anchorFor(idx, start, lastAcceptedStart);
          if(anchor){
            if(anchor.nearExpectedMenses){
              // premenstrual-precursor check — see the shared followedByRealFlowSoon comment above
              // classifyRuns for the full reasoning (Heitmann 2014, the trade-off, the scope note).
              if(followedByRealFlowSoon(idx, end)){ classification='spotting'; reason='premenstrual-precursor'; decided=true; }
              else { classification='period'; reason='luteal-anchored'; decided=true; }
            }
            else if(anchor.nearOvulation){ classification='spotting'; reason='ovulation-anchored'; decided=true; }
          }
        }
        // Piece 3 (fallback, also carries piece 2's corroboration): no shift-anchored verdict —
        // either no confirmed shift yet this cycle (new cycle / sparse BBT), or the run doesn't
        // land near either anchor. Compare against THIS USER's own observed period-length
        // baseline (median of her own already-accepted runs in this pass), never a flat literal.
        // Before any history exists, fall back to a documented conservative cold-start floor
        // (len<=1) rather than guessing. The light-only intensity gate stays a required, separate
        // condition throughout — a genuine short-but-heavy period must never be reclassified.
        if(!decided){
          const corroborated=lightOnly && runFertileSignal(run);
          const baseline=acceptedLens.length?median(acceptedLens):null;
          // A run still in progress (logged today or yesterday) has no final length yet, so
          // "shorter than her usual period" cannot be judged: on day 1-3 of a 4-day light period
          // every real period read as spotting, and she was told cycle day 36 / PMS while bleeding
          // (2026-11-03, screenshot). While it is ongoing, give it the benefit of the doubt
          // unless it started sooner than her own shortest accepted cycle (mid-cycle spotting stays
          // spotting). Once it stops short, the next analyze() re-judges the finished run.
          const ongoing = end>=addISO(todayISO(),-1);
          const tooSoon = acceptedGaps.length>0 && lastAcceptedStart!=null
            && diff(lastAcceptedStart,start)<Math.min(...acceptedGaps);
          const lengthUnknown = ongoing && baseline!=null && !tooSoon;
          // A shorter, lighter period that arrives when her period is due IS her period (2026-12-23, E3). FIGO sets
          // an upper limit for length (8 days) and no lower one, so after four 5-day periods a 3-day light one was
          // erased and the app said the next was due now. Off schedule, "shorter than her usual" still means spotting.
          const gapSinceLast = lastAcceptedStart!=null ? diff(lastAcceptedStart,start) : null;
          const onSchedule = gapSinceLast!=null && len>=MIN_ON_SCHEDULE_PERIOD_DAYS
            && gapSinceLast >= (acceptedGaps.length ? median(acceptedGaps)-ON_SCHEDULE_TOLERANCE_DAYS : FIGO_SHORTEST_CYCLE_DAYS);
          // Before any period of hers is known, two light days followed by a real flow are not her first period: they
          // made a false 25-day cycle (2026-12-23, E11). Real flow within days is the premenstrual-precursor rule's.
          const coldStartSpotting = len<=1
            || (len<=COLD_START_SPOTTING_MAX_DAYS && nextRunIsHeavier(idx) && !followedByRealFlowSoon(idx, end));
          const brief = lengthUnknown ? false : (baseline!=null ? len<baseline && !onSchedule : coldStartSpotting);
          if(lightOnly && (brief||corroborated)){
            classification='spotting';
            reason = corroborated ? 'fertile-signal' : (baseline!=null ? 'personal-baseline' : 'personal-baseline-coldstart');
          }
          // premenstrual-precursor, second call site (added 2026-07-29, same day as Piece 1's —
          // see the shared followedByRealFlowSoon comment above classifyRuns). This branch is
          // reached for a lightOnly run that ISN'T brief/corroborated AND has no confirmed thermal
          // shift to anchor against this cycle (no BBT logged, or not enough of it) — exactly the
          // no-BBT-user version of the same blind spot Piece 1 had: a light run was being accepted
          // as the period on no more than "not short enough to be spotting," with no check on
          // whether real flow followed shortly after. Same fix, same constant, same trade-off.
          else if(lightOnly && followedByRealFlowSoon(idx, end)){
            classification='spotting'; reason='premenstrual-precursor';
          }
          else { classification='period'; reason='flow'; }
        }
      }
      if(classification==='period'){
        if(lastAcceptedStart!=null) acceptedGaps.push(diff(lastAcceptedStart,start));
        lastAcceptedStart=start; acceptedLens.push(len);
      }
      eps.push({start,end,len,classification,reason,manual:manualExclude});
    }
    return eps;
  }
  function realRunsFrom(eps){
    let rr=runs.filter((r,i)=>eps[i].classification==='period');
    // fallback: user only ever logs spotting. Postpartum lochia keeps its label (2026-10-03): when
    // it is all she has logged, promoting it re-created the 24-day "period in progress" the lochia
    // pass exists to remove (case 17). `rr` still falls back to every run, so the cycle math below
    // keeps an anchor — predictions are suspended in that window anyway.
    if(!rr.length){ rr=runs; eps.forEach(e=>{ if(e.reason!=='postpartum-lochia'){ e.classification='period'; e.reason='only-data'; } }); }
    return rr;
  }
  // L is measured from firstHigh (Sensiplan 1.hM), NOT shiftConfirmedOn — see the anchor note in
  // classifyRuns above. Anchoring here and there must match, since personalLuteal computed here
  // is what classifyRuns' expectedMenses projection (and the nextStart prediction, further below)
  // both add days on top of.
  // shiftCycleCount: completed intervals with ANY detected shift, before the [7,20] filter below.
  // It is `ovulatoryCycles` ("ovulation confirmed by a thermal shift N times"). Until 2026-12-16
  // that field was lutealObs.length, so a woman with three confirmed but very short (<7d) high
  // phases read "confirmed 0 times" on the full-analysis page while Insights' very-short-highphase card told her
  // the shift WAS confirmed. The [7,20] filter is right for the luteal ESTIMATE (V42), not for the
  // count.
  let shiftCycleCount=0;
  function lutealObsFrom(starts){
    const obs=[]; shiftCycleCount=0;
    for(let i=1;i<starts.length;i++){
      const sh=detectThermalShift(days, starts[i-1], starts[i]);
      if(sh){ shiftCycleCount++; const L=diff(sh.firstHigh, starts[i]); if(L>=7&&L<=20) obs.push(L); }
    }
    return obs;
  }

  // Population default: 11.8 days (Mitake et al. 2023, Reproductive Medicine and Biology,
  // PMC10182386, >80,000 women, >9M BBT readings), measured under the Sensiplan convention that
  // bounds the high-temperature phase at the FIRST elevated reading (1.hM) — i.e. the same
  // quantity as this codebase's `firstHigh`, now that the classifier/prediction anchor above has
  // been switched to match. Previously this constant was 14 (the LH/OPK-anchored textbook figure,
  // e.g. Crawford 2017), which is anchored ~2-3 days earlier in the cycle than firstHigh and was
  // therefore the wrong population reference for what this app actually measures. See
  // docs/MENSTRUAL_SCIENCE_REFERENCES.md "Luteal phase length variability" 2026-07-22 addendum.
  // NOTE: this figure rests on the research report's characterization of Sensiplan's boundary
  // definition (1.hM = first elevated reading) — not independently re-verified against Sensiplan's
  // own primary documentation. Flagged for anyone revisiting this constant.
  const POP_LUTEAL_DEFAULT=Math.round(11.8); // =12; kept as a named round() so the un-rounded
  // provenance figure (11.8) stays visible in the diff/blame rather than being silently baked in.

  // POP_LUTEAL_CALENDAR (=14, added 2026-07-24): the OTHER luteal population reference — the one
  // anchored to TRUE ovulation (LH surge), not to firstHigh. POP_LUTEAL_DEFAULT=12 (Mitake 2023,
  // Sensiplan) is the firstHigh->menses interval, correct ONLY where the engine measures from
  // firstHigh (the confirmed-shift prediction/classification math). But when there is NO thermal
  // shift, the engine has to place an OVULATION estimate by counting back from a predicted MENSES
  // date — and that requires the ovulation->menses interval, which is ~14 (Crawford 2017, LH/OPK-
  // anchored, 1,635 cycles), because firstHigh lags true ovulation by ~1-3 days (so firstHigh->
  // menses 11.8 + ~2 lag ≈ ovulation->menses 14, internally consistent). Using 12 to place
  // ovulation from a calendar menses estimate mislocates ovulation ~2 days LATE. The fertile-window
  // fallback below already (correctly, but with a bare literal) counted back `cycleLength-14`; this
  // names that 14 and makes the ovulation POINT marker (`ov`) agree with the window it should sit
  // inside — previously the marker sat at cycleLength-12 while the window centred on cycleLength-14.
  // This is the calendar-mode analogue of the prediction/classification clamp split: one constant
  // was doing two anchor jobs. See docs/ENGINE_SCIENCE_EXPLAINER.md §12.
  // Cross-reference (2026-09-06): this constant's own "~2 lag" reasoning above is what
  // FERTILE_WINDOW_LOOKBACK_DAYS (defined near `ov`/`fertileStart`, much further down this function)
  // was widened to match — the confirmed-shift fertile window used to assume only a 1-day lag while
  // this constant already assumed 2. See that constant's comment for the full fix.
  const POP_LUTEAL_CALENDAR=14;

  // Personalization gating + shrinkage (2026-07-22 addition — see docs/MENSTRUAL_SCIENCE_REFERENCES.md
  // "Luteal phase length variability" addendum). Two problems with just using a raw per-user
  // median the moment any observation exists (the prior behavior): (1) oral BBT shift-detection
  // sensitivity is only ~0.23 against an LH reference (Zhu 2021, 193 cycles/57 women) — most
  // genuinely ovulatory cycles never produce a confirmable shift at all, so 1-2 observations are
  // too noisy to trust on their own; (2) even with 3+ observations, a raw per-user mean/median
  // ignores that between-woman variability is comparable to within-woman variability, so some
  // pull toward the population default is warranted (empirical-Bayes shrinkage) rather than fully
  // trusting a small personal sample.
  const MIN_LUTEAL_OBS_FOR_PERSONALIZATION=3; // below this, use POP_LUTEAL_DEFAULT outright —
  // don't even attempt personalization off 1-2 noisy observations.
  const LUTEAL_SHRINKAGE_K=(3.0*3.0)/(2.8*2.8); // ≈1.148. ⚠️ Its derivation was WRONG (corrected
  // 2026-12-23; the value is unchanged). k should be within-woman variance / between-woman variance.
  // The 3.0 taken from Henry et al. 2024 is that paper's median within-woman VARIANCE, i.e. an SD of
  // ≈1.7 days, and was used here as an SD. The 2.8 taken from Najmabadi et al. 2020 is the SD over all
  // cycles, so it mixes between- and within-woman variation. The right k could be lower or higher
  // than this, depending on the study used; the effect is about half a day at most in ordinary
  // cases, so the value waits for a statistician (constants provenance record §AK).
  function shrunkPersonalLuteal(obs){
    if(obs.length<MIN_LUTEAL_OBS_FOR_PERSONALIZATION) return POP_LUTEAL_DEFAULT;
    const w=obs.length/(obs.length+LUTEAL_SHRINKAGE_K); // weight on the personal estimate
    return Math.round(w*median(obs) + (1-w)*POP_LUTEAL_DEFAULT);
  }
  // classificationLuteal: the SAME shrunk estimate as personalLuteal, but floored at 6 instead of
  // 9. Split 2026-07-23 — see docs/MENSTRUAL_SCIENCE_REFERENCES.md's 2026-07-22 addendum and
  // docs/ENGINE_SCIENCE_EXPLAINER.md §2. personalLuteal's [9,17] clamp exists to protect DATE
  // PREDICTIONS (nextStart/floorE/tightEarliest) from an absurd value if the thermal-shift
  // detector mis-fired — that protection is still needed there and personalLuteal itself is
  // UNCHANGED. But the same clamp was also being applied to classification/insight uses (the
  // bleed classifier's luteal-anchored anchor, and the displayed avgLuteal stat), where forcing a
  // genuinely-measured value up to 9 silently hides a real signal: ovulatory luteal phases as
  // short as 3 days occur (Henry 2024, range 3.0-16.0d), and the app's own ~1-3 day firstHigh
  // measurement bias means a raw 9 may already be pulled up from a true value closer to 6-8.
  // Floor of 6 (not lower) is used because it's independently supported by TWO lines of evidence:
  // the commissioned research report's informal "~6" recommendation, AND the standard statistical
  // outlier convention of population-mean minus 2 SD (Mitake 2023 mean 11.8d, Najmabadi 2020
  // between-woman SD 2.8d: 11.8-2*2.8=6.2). Ceiling stays 17 — only the lower bound was ever
  // flagged as too tight. CAVEAT, found and worked through while writing this function's tests
  // (2026-07-23, same day): the 6-floor here is actually UNREACHABLE, not just rare. lutealObsFrom
  // (above) discards any raw observation outside [7,20] before it ever reaches median()/shrinkage,
  // so median(obs)>=7 always; shrunkPersonalLuteal() then averages that median with
  // POP_LUTEAL_DEFAULT=12, which — for any median<12 — can only pull the result UP toward 12, never
  // below the median itself. So this function's real output range is ~[7,17], and the 6 here is a
  // defensive floor that never actually binds against real data, not a value classification will
  // ever equal. What the split DOES meaningfully expose is the 7-8 day zone: values that clear the
  // [7,20] collection filter but that the single [9,17]-clamped personalLuteal used to silently
  // round up to 9, hiding them. (The possible-short-luteal-pattern signal below was originally
  // gated on <=6 for the same mistaken reason and was corrected to <=8 the same day, before shipping
  // — see that condition's own comment.) True sub-7-day measurements are invisible to BOTH the old
  // and new clamp and to lutealObsFrom's own collection filter — unaddressed by this change.
  function classificationLuteal(obs){
    return Math.max(6,Math.min(17, shrunkPersonalLuteal(obs)));
  }

  let bleedEpisodes=classifyRuns(POP_LUTEAL_DEFAULT); // pass 1: population-default seed
  let realRuns=realRunsFrom(bleedEpisodes);
  let starts=realRuns.map(p=>p[0]);
  let lutealObs=lutealObsFrom(starts);
  // personalLutealRaw: the UNCLAMPED, un-shrunk, unrounded personal median — kept purely for
  // future analysis (e.g. to eventually validate/revise the [9,17] clamp and the shrinkage k
  // against real user data instead of arguing from a handful of external studies — see the clamp
  // caveat in docs/MENSTRUAL_SCIENCE_REFERENCES.md). Logged from the FIRST observation on (unlike
  // personalLuteal itself, which is gated at >=3) since this field's whole purpose is collecting
  // real distribution data, not producing a trustworthy point estimate. Not consumed by any
  // prediction/classification math. null when there are no confirmed-shift observations yet.
  let personalLutealRaw = lutealObs.length ? median(lutealObs) : null;
  let personalLuteal = Math.max(9,Math.min(17, shrunkPersonalLuteal(lutealObs)));
  // personalLutealClassification: split 2026-07-23 from personalLuteal — see classificationLuteal's
  // comment above. Same shrunk estimate, floored at 6 instead of 9; used for classification/insight
  // (classifyRuns' anchor below, the displayed avgLuteal stat, and the possible-short-luteal-pattern
  // signal) — NEVER for date predictions, which keep using the [9,17]-clamped personalLuteal.
  let personalLutealClassification = classificationLuteal(lutealObs);
  if(lutealObs.length>=MIN_LUTEAL_OBS_FOR_PERSONALIZATION){ // pass 2: reclassify with the
    // shrunk personal value — only once there's enough confirmed-shift history to trust it
    // (below the gate, shrunkPersonalLuteal() already returns POP_LUTEAL_DEFAULT, identical to
    // what pass 1 already classified with, so re-running would be a no-op).
    bleedEpisodes=classifyRuns(personalLutealClassification); // classification anchor uses the
    // less-clamped value (floor 6), not the prediction-clamped personalLuteal (floor 9) — a
    // genuinely short measured luteal phase should shift the expected-menses anchor earlier
    // rather than being silently rounded up.
    realRuns=realRunsFrom(bleedEpisodes);
    starts=realRuns.map(p=>p[0]);
    lutealObs=lutealObsFrom(starts);
    personalLutealRaw = lutealObs.length ? median(lutealObs) : null;
    personalLuteal = Math.max(9,Math.min(17, shrunkPersonalLuteal(lutealObs)));
    personalLutealClassification = classificationLuteal(lutealObs);
  }

  // Postpartum lochia reclassification (added 2026-07-30) — a POST-PASS over the already-finalized
  // bleedEpisodes, deliberately NOT a new Piece inside classifyRuns' decision tree above. Reason:
  // classifyRuns' existing branches are hand-tuned/oracle-swept against non-postpartum data (see
  // docs/ENGINE_SCIENCE_EXPLAINER.md §3); adding a lochia branch in there would risk the existing 9
  // reasons for every user, not just the ones who set postpartumSince. This pass only ever touches
  // episodes for users who did, and only within a bounded window after it.
  //
  // LOCHIA_MAX_DAYS=42 (6 weeks): commonly cited upper bound for lochia duration. Any run the
  // classifier called a real 'period' whose start falls in [postpartumSince, postpartumSince+42]
  // is reclassified to spotting/'postpartum-lochia' instead — so it's excluded from `starts`
  // (via realRunsFrom below) and can't seed a fake cycle-length/luteal observation from what is
  // physiologically postpartum bleeding, not a period.
  // Known, stated trade-off (same shape as the premenstrual-precursor one above): a genuinely fast
  // return to real cycling within that 6-week window would also get swept into 'postpartum-lochia'
  // and excluded from starts. Judged acceptable: an early real period arriving before six weeks
  // postpartum is uncommon (see docs/MENSTRUAL_SCIENCE_REFERENCES.md's postpartum citation), and
  // the failure mode this replaces — a fragmented run of lochia bleeding minting one or more fake
  // 'period' starts off a 9-month-stale personalLuteal/cycleLength — is worse.
  if(postpartumSince){
    const LOCHIA_MAX_DAYS=42;
    const lochiaWindowEnd=addISO(postpartumSince,LOCHIA_MAX_DAYS);
    for(const ep of bleedEpisodes){
      if(ep.start<postpartumSince) continue;      // predates delivery — not lochia
      if(ep.start>lochiaWindowEnd) break;         // bleedEpisodes is chronological; nothing later qualifies
      if(ep.classification==='period'){ ep.classification='spotting'; ep.reason='postpartum-lochia'; }
    }
    realRuns=realRunsFrom(bleedEpisodes);
    starts=realRuns.map(p=>p[0]);
    // lutealObs/personalLuteal etc. are NOT recomputed here on purpose: lochia reclassification
    // only ever removes 'period' starts inside the lochia window, and lutealObsFrom only measures
    // luteal length BETWEEN consecutive starts — removing a start that was never used as a luteal
    // anchor (it's inside the window this pass just excluded) cannot change lutealObs's contents.
  }

  // PBAC/Higham score per bleed episode (added 2026-08-09) — see the PBAC_WEIGHTS comment above for
  // the citation and the screening questionnaires assessment for why this is a bleedEpisodes
  // field rather than a disconnected one-off tool: the instrument's own design IS a cumulative daily
  // tally across one bleed episode, which is exactly what classifyRuns already computed a [start,end]
  // range for. Summed over EVERY episode regardless of classification (period vs spotting) — a
  // heavy "spotting"-classified run can still represent real, clinically relevant blood loss the
  // classifier just didn't count toward cycle-length stats, and suppressing the raw tally there would
  // hide the number from exactly the day she logged it. `pbacTotal` stays null (not 0) when nothing
  // was logged, so the UI can tell "no bleeding" apart from "logged but scored zero" (which can't
  // actually happen given the weights, but null-vs-0 is the same whitelist-admission posture every
  // other sanitized field in this file uses). postpartum lochia is naturally excluded from the
  // MENORRHAGIA headline below by the classification==='period' filter, not by a special case here —
  // lochia is already reclassified to 'spotting'/'postpartum-lochia' by the pass above.
  for(const ep of bleedEpisodes){
    let total=0, anyLogged=false;
    for(let iso=ep.start; iso<=ep.end; iso=addISO(iso,1)){
      const pbac=days[iso]&&days[iso].pbac;
      if(pbac){ anyLogged=true; total+=pbacDayScore(pbac); }
    }
    ep.pbacTotal = anyLogged ? total : null;
    ep.pbacPossibleMenorrhagia = anyLogged && total>=PBAC_MENORRHAGIA_THRESHOLD;
  }
  // WaLIDD-style summary per PERIOD episode (2026-10-10) — see waliddFor; not rendered anywhere.
  // Spotting runs get null: the instrument is about menstrual pain.
  for(const ep of bleedEpisodes){
    ep.walidd = ep.classification==='period' ? waliddFor(days, ep) : null;
  }
  // Headline signal for Insights/doctor-question nudges — the most recent PERIOD-classified episode
  // with any PBAC data. Restricted to 'period' (not 'spotting') because menorrhagia/heavy MENSTRUAL
  // bleeding is what the instrument and the >=100 threshold were validated against; a heavy tally on
  // a spotting-classified run is still visible via that episode's own pbacTotal, just not promoted to
  // this headline. Deliberately NOT suppressed under contraceptionActive/postpartumActive/
  // pregnantActive the way the STRAW+10 perimenopause signals are — those suppressions exist because
  // a DIFFERENT mechanism already explains the same raw pattern (irregularity, a long gap); heavy
  // bleeding while on contraception or pregnant is not explained away by either state, and unlike the
  // perimenopause signals this isn't an inferred pattern needing a confounder check. No recurrence
  // requirement either (unlike perimenopauseEarlySignal/LateSignal) — Higham's own instrument treats
  // a single cycle's score as the unit of measurement, so requiring a second cycle would misrepresent
  // it, not add rigor.
  //
  // ⚠️ ONE CLAUSE OF THAT REASONING WAS OVERSTATED AND IS NOW CORRECTED (2026-09-07, decision D2).
  // It used to end "...it's a DIRECTLY MEASURED cumulative volume score with its own published
  // clinical threshold." Without the chart's pictures and without product typing it is a structured
  // ESTIMATE, and the pooled specificity range says the estimate can be very weak — see
  // PBAC_WEIGHTS' own comment above for the numbers.
  //
  // THE BEHAVIOUR ABOVE IS DELIBERATELY UNCHANGED ANYWAY, and the reasons are specific rather than
  // inertia — anyone tempted to "follow through" on the correction by adding suppressions should
  // read these first:
  //   - A RECURRENCE REQUIREMENT would delay pbacMenorrhagiaNearMenarche (below, index task 12) by a
  //     whole cycle. That branch exists because heavy bleeding at menarche is the strongest
  //     calendar-observable predictor of a bleeding disorder in adolescents and is already
  //     under-screened; making a 14-year-old bleed heavily twice before the app will mention blood
  //     tests is a worse error than a false positive here.
  //   - SUPPRESSING UNDER contraceptionActive would hide copper-IUD menorrhagia, which is real
  //     bleeding needing real attention. pbacHeavyBleedContext already handles that case the right
  //     way: it ATTRIBUTES (names the device as the likely benign explanation) instead of hiding.
  // The correction therefore lands on the FRAMING and the COPY, not the trigger: PBAC's own card no
  // longer lets a sub-threshold score read as reassurance, because NICE NG88 defines heavy menstrual
  // bleeding by quality-of-life impact rather than volume, and a woman under 100 whose periods stop
  // her working meets that definition. See tabs/Insights.jsx's insights.pbac.qualityOfLife.
  const periodEpsWithPbac=bleedEpisodes.filter(e=>e.classification==='period'&&e.pbacTotal!=null);
  const latestPbacEpisode=periodEpsWithPbac.length?periodEpsWithPbac[periodEpsWithPbac.length-1]:null;
  const pbacMenorrhagiaSignal=!!(latestPbacEpisode&&latestPbacEpisode.pbacPossibleMenorrhagia);
  const latestPbacTotal=latestPbacEpisode?latestPbacEpisode.pbacTotal:null;
  // pbacMenorrhagiaNearMenarche (added 2026-09-06, index task 12) — see MENARCHE_HMB_WINDOW_DAYS'
  // own comment above for the full citation and the window's provenance. Three-valued on purpose,
  // same "measured vs. cannot tell" shape symptomPatterns' 'insufficient' verdict already uses in
  // this file: `false` means there IS a headline menorrhagia signal but it is NOT near menarche (or
  // there is no signal at all — nothing to flag either way); `null` means there IS a signal but
  // menarcheApprox is unknown, so proximity genuinely cannot be assessed (most users, and every
  // profile written before 2026-08-16); `true` means both conditions hold. A consumer that only
  // ever checks truthiness (the doctor-question branch below) gets the right behaviour either way —
  // the three-valued shape exists so a future consumer can distinguish "checked, not close" from
  // "couldn't check" without re-deriving menarcheApprox itself.
  // The small negative-day allowance (-60) absorbs menarcheApprox's own 'YYYY-MM' month-level
  // imprecision — a real period that started a few weeks before the first day of her reported
  // menarche month is still "at menarche" for this purpose, not a data error to discard.
  const pbacMenorrhagiaNearMenarche = !pbacMenorrhagiaSignal ? false :
    !menarcheApprox ? null :
    (() => {
      const daysSinceMenarche = diff(`${menarcheApprox}-01`, latestPbacEpisode.start);
      return daysSinceMenarche > -60 && daysSinceMenarche < MENARCHE_HMB_WINDOW_DAYS;
    })();

  const spottingRuns=bleedEpisodes.filter(e=>e.classification==='spotting').map(e=>e.start);
  const lens=realRuns.map(p=>diff(p[0],p[p.length-1])+1);

  // Hoisted here (was further down, alongside justStoppedContraception) so rawIntervals below can
  // use contraceptionStoppedAt for its own exclusion. `t` moves with it — nothing between the old
  // and new declaration sites depends on either, confirmed by grep (no other local `t` in this
  // function's scope).
  const t=todayISO();
  const { contraceptionStoppedAt, contraceptionActive } =
    contraceptionActiveInfo(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t);
  // Attribution, NOT suppression (added 2026-08-16 with the copperIud bucket). A copper IUD raises
  // menstrual blood loss substantially and heavier bleeding is its single most common side effect,
  // so a PBAC score over threshold has a known, benign, device-shaped explanation a hormonal
  // method's wouldn't. The signal itself stays exactly as unsuppressed as the pbacMenorrhagiaSignal
  // comment above insists it should be — the score is a real measurement either way, and "your IUD
  // probably explains this" is not the same claim as "this isn't worth mentioning to a doctor".
  // This field only lets Insights/buildDoctorQuestions say the former alongside the number instead
  // of alarming. Declared HERE rather than beside pbacMenorrhagiaSignal (where it belongs
  // topically) purely because contraceptionActive is a `const` declared on the line above — reading
  // it any earlier is a temporal-dead-zone ReferenceError, not merely undefined.
  const pbacHeavyBleedContext = contraceptionActive && contraceptionMethod==='copperIud' ? 'copperIud' : null;
  // CONTRACEPTION_RECAL/contraceptionRecalStarts also hoisted here (2026-08-04) — previously only
  // declared alongside justStoppedContraception further down, but rawIntervals' injectable-specific
  // exclusion below needs both. See CONTRACEPTION_RECAL's own comment (still below, unchanged) for
  // the Girum & Wasie 2018 sourcing; contraceptionRecal/justStoppedContraception themselves stay
  // computed where they were — nothing else needs them this early.
  const CONTRACEPTION_RECAL = {
    shortActing: { cycles: 2, days: 60 },
    larc:        { cycles: 2, days: 90 },
    injectable:  { cycles: 3, days: 300 },
    // copperIud has no recovery window because it suppressed nothing to recover FROM — fertility
    // is unchanged the cycle after removal. Written as an explicit null rather than an omitted key
    // so the absence reads as a decision instead of an oversight: justStoppedContraception's own
    // `!!contraceptionRecal` guard below treats null and undefined identically, so this is purely
    // documentation. scripts/param-sweep.cjs hardcodes its own three-method list rather than
    // iterating these keys, so a null entry here can't be swept as if it were a tunable window.
    copperIud:   null,
  };
  const contraceptionRecalStarts = contraceptionStoppedAt ? starts.filter(s=>s>=contraceptionStoppedAt) : [];

  // cycle-length intervals between REAL starts. postpartumSince (2026-07-30): explicitly exclude
  // the interval that SPANS the delivery date by name, rather than relying on the dd<=120 filter
  // below to catch it by coincidence (a full pregnancy alone already exceeds 120 days, so it
  // usually would anyway — but naming the real reason is more honest than leaning on that).
  //
  // contraceptionStoppedAt (2026-08-04, product decision, refined same day after research): excludes
  // the interval(s) right after she stopped — width is METHOD-SPECIFIC, not uniform, because the
  // two shapes of evidence for each pointed different directions:
  //   - shortActing/larc: excludes ONLY the one interval ending at the first real post-stop start.
  //     Deliberately narrower than CONTRACEPTION_RECAL's own 2-cycle caution window for these two
  //     methods — a large real-data analysis (Natural Cycles, n=14,000+, BBT-confirmed ovulation)
  //     found the first post-stop cycle is measurably longer/more variable, but by the SECOND
  //     post-stop cycle, median cycle length and ovulation timing already match users who never
  //     used hormonal birth control at all. Excluding a second cycle for these methods would remove
  //     genuinely representative data, not contaminated data — see
  //     docs/MENSTRUAL_SCIENCE_REFERENCES.md's addendum for the citation.
  //   - injectable: excludes every interval within CONTRACEPTION_RECAL.injectable's existing window
  //     (3 cycles OR 300 days, whichever first — the same constant `justStoppedContraception`
  //     already uses below, not a new one). DMPA's return-to-fertility tail is fundamentally
  //     different and longer (median 183–212 days, documented irregularities up to 18 months post
  //     last injection) — nothing in the literature suggests cycle 2 normalizes the way it does for
  //     the other two methods, so a single-interval exclusion would leave real DMPA-recovery noise
  //     in the history. See docs/MENSTRUAL_SCIENCE_REFERENCES.md's addendum for both citations.
  // Neither width is a reversal of the existing "genuinely ambiguous" reasoning a few hundred lines
  // up (no bleed-classifier reclassification, no change to single-cycle prediction anchoring) —
  // that reasoning is scoped to whether an early post-stop bleed is a trustworthy anchor for THIS
  // cycle's own prediction, where it sometimes still is. This exclusion is for a different
  // downstream use: cycle-length HISTORY stats spanning a user's full record (e.g. a future
  // perimenopause-pattern check), where contraception-driven transition intervals aren't worth
  // keeping even if one might still have been fine to anchor a single cycle's prediction on.
  // contraceptionHistoryExclusions (2026-08-06): generalizes the single-current-episode exclusion
  // this comment block used to describe alone into a list covering every PAST closed episode in
  // contraceptionState.history too, via the same contraceptionHistoryExclusionFor() helper (module
  // scope, above analyze()) — one exclusion mechanism, not two that could quietly drift apart. The
  // current episode (if stopped) is just the last entry in this same list, not a separate special
  // case. See contraceptionState's `history` param comment (top of file) for why this matters: a
  // past, no-longer-recorded episode's own transition interval used to sit uncorrected in
  // rawIntervals indefinitely, which is a real, empirically-confirmed false-positive risk for
  // perimenopauseLateSignal specifically.
  const contraceptionHistoryExclusions = [
    ...contraceptionHistory.map(ep=>contraceptionHistoryExclusionFor(ep, starts, CONTRACEPTION_RECAL)),
    contraceptionHistoryExclusionFor({method:contraceptionMethod, since:contraceptionSince, stoppedAt:contraceptionStoppedAt}, starts, CONTRACEPTION_RECAL),
  ].filter(Boolean);
  // postpartumExclusionDates: every delivery date whose spanning interval must be excluded from
  // cycle-length history — the CURRENT postpartumSince plus every PAST episode in
  // postpartum.history (see that param's own comment on analyze() above for why the single-date
  // version of this was a real bug once a user had a second pregnancy). Deduped via Set: history
  // and the current `since` never legitimately collide, but a defensive dedup costs nothing.
  const postpartumExclusionDates = new Set([
    ...postpartumHistory.map(ep=>ep.since),
    ...(postpartumSince ? [postpartumSince] : []),
  ]);
  // The interval ending at starts[i] spans a delivery, a pregnancy or a contraception change, or ends
  // in a withdrawal bleed of a closed hormonal episode (2026-10-04) — a transition, not a cycle.
  // One predicate for rawIntervals and cycleHistory, so the averages and the displayed range agree.
  const isTransitionInterval = i =>
    [...postpartumExclusionDates].some(since=>starts[i-1]<since && starts[i]>=since) ||
    pregnancyEpisodes.some(ep=>pregnancyEndExclusion(ep, starts[i-1], starts[i])) ||
    contraceptionHistoryExclusions.some(ex =>
      (starts[i-1]<ex.stoppedAt && starts[i]>=ex.stoppedAt) ||
      (ex.recalExcludeStarts && ex.recalExcludeStarts.has(starts[i])) ||
      isHormonalEraStart(ex, starts[i]));
  // Bleeds that are not periods even though they anchor a cycle: the bleed ending a pregnancy, and
  // withdrawal bleeds of a closed hormonal episode. Their lengths stay out of period statistics.
  const pregnancyEndBleedStarts = starts.filter(s=>pregnancyEpisodes.some(ep=>isPregnancyEndBleedStart(ep, s)));
  const nonPeriodStarts = new Set([...pregnancyEndBleedStarts,
    ...starts.filter(s=>contraceptionHistoryExclusions.some(ex=>isHormonalEraStart(ex, s)))]);
  const rawIntervals=[];
  const rawIntervalStarts=[]; // the start of the cycle each rawIntervals entry measures
  const beyondAverage=[]; // cycles too long for any average (E5, 2026-12-23): kept for the irregularity check only
  for(let i=1;i<starts.length;i++){
    if(isTransitionInterval(i)) continue;
    const dd=diff(starts[i-1],starts[i]); if(dd>=15&&dd<=MAX_AVERAGED_CYCLE_DAYS){ rawIntervals.push(dd); rawIntervalStarts.push(starts[i-1]); }
    else if(dd>MAX_AVERAGED_CYCLE_DAYS && i>=starts.length-VARIABILITY_WINDOW_CYCLES) beyondAverage.push({length:dd, start:starts[i-1],
      logged:days[starts[i-1]]?.noMissedPeriod===true || activeEveryBlock(days, starts[i-1], starts[i], dd)});
  }
  // One such gap with nothing logged in it may only mean she stopped opening the app, so it proves nothing. Two do,
  // and so does one she logged through or confirmed.
  const realLongCycles = beyondAverage.filter(c=>c.logged || beyondAverage.length>=2).map(c=>c.length);
  // skippedIntervalFlags/statsIntervals (2026-09-06, see detectSkippedIntervals's own comment
  // above): a parallel, STATS-ONLY view of rawIntervals with likely-skipped-log intervals removed.
  // `rawIntervals` itself is left completely untouched below — cycleHistory (raw display) and
  // lastStart (the single-cycle prediction anchor) both read from `starts`/`rawIntervals`
  // independently of this and must never see this exclusion.
  //
  // ASKED, NOT DECIDED (2026-10-28, competitor review of Lunavi's `lengthConfirmed`). A cycle near
  // 2x or 3x her median is set aside only until she answers. `days[cycleStart].noMissedPeriod`
  // is her "no, it really was this long": the interval returns to every statistic. It matters
  // most for a PCOS-shaped CLUSTER (30, 60, 30, 60): iqr() below keeps a cluster on purpose, but
  // this filter removed every double-length cycle before iqr() saw them, so the variability
  // flag never fired. Unanswered ones are `unconfirmedSkippedCycles`; CycleAnalysis asks.
  // Profile drift follows the same rule: the engine proposes, it never silently adapts.
  const skippedIntervalFlags = detectSkippedIntervals(rawIntervals)
    .map((k,i)=>(days[rawIntervalStarts[i]] && days[rawIntervalStarts[i]].noMissedPeriod===true) ? 0 : k);
  const unconfirmedSkippedCycles = rawIntervals
    .map((length,i)=>({start:rawIntervalStarts[i], end:addISO(rawIntervalStarts[i], length), length, multiple:skippedIntervalFlags[i]}))
    .filter(c=>c.multiple>0);
  const statsIntervals = rawIntervals.filter((_,i)=>!skippedIntervalFlags[i]);
  function iqr(arr){ if(arr.length<4) return arr; const s=[...arr].sort((a,b)=>a-b); const q1=s[Math.floor(s.length/4)],q3=s[Math.floor(3*s.length/4)]; const i=q3-q1; return arr.filter(x=>x>=q1-1.5*i&&x<=q3+1.5*i); }
  const filtered=iqr(statsIntervals);
  const recent=filtered.slice(-6);

  // developmentallyNormal hoisted here (was previously only computed inline at the return
  // statement) so the irregularity range check below can use it. Early-return above (line ~122,
  // no logged days at all) still inlines cycleStage==='new' directly since it fires before this
  // point ever runs.
  //
  // developmentallyNormal's expiry — REDESIGNED 2026-09-06, task 27. Until this change graduation fired on
  // WHICHEVER of two thresholds came first — 12 completed cycles OR ~548 calendar days — which
  // sounds like a safety net (either signal is enough to end the window) but is actually the
  // opposite for who it protects: ANDing two "graduate if EITHER fires" conditions makes the
  // FASTER one binding, and 12 cycles is faster for almost every real adolescent, including one
  // whose cycles are exactly as irregular as her age predicts. Executed directly on realistic
  // fixtures (research pass 3 §1): a girl with 42-day cycles — squarely inside ACOG 651's own
  // adolescent 21-45 band — graduated at 12 cycles / ~17 months and was IMMEDIATELY flagged
  // isHighlyIrregular for length, because 42 exceeds the adult ceiling of 38 the moment the
  // widened band drops away. A short-cycling girl graduated at 12 cycles / ~10.5 months, still
  // inside her FIRST gynecologic year, where the literature expects 0-45% of cycles to be
  // ovulatory at all. The 548-day constant — the one whose value was actually reasoned about in a
  // comment — was close to dead code for this cohort as a result.
  //
  // Now: developmentallyNormal is gated on the CALENDAR/AGE anchor ALONE.
  // DEVELOPMENTAL_CYCLE_COUNT is no longer read here (kept, unused, as a record — see its own
  // comment at the declaration). The day-span itself was also widened, 548 -> 1095 (see
  // DEVELOPMENTAL_DAY_SPAN's own comment for why 3 years and not the 2-year PCOS-guideline floor).
  // If there is no anchor at all (no menarche month given AND no period classified yet), the
  // calendar check is skipped and the user is unconditionally developmentallyNormal while
  // cycleStage==='new' — there is no other developmental signal available for her, and treating
  // "no anchor" as "not developmentally normal" would be strictly worse (adult-strictness
  // irregularity flags on a genuinely brand-new tracker with zero information to justify them).
  //
  // 2026-08-16: the calendar half prefers `menarcheApprox` over `starts[0]` when she gave one.
  // starts[0] is the first period present in LOGGED data, which is a fine proxy only for someone
  // who installed the app at menarche; for everyone else it silently restarts the developmental
  // clock at install time. See the menarcheApprox param comment above for the concrete failure.
  // With menarcheApprox null this expression is exactly the old one MODULO the widened span and
  // the removed cycle-count guard — V45/V127 are the updated pins for the new 1095-day boundary;
  // V44 is rewritten (task 27) to pin that a fast cycle count no longer graduates her early.
  const developmentalAnchor = menarcheApprox ? `${menarcheApprox}-01` : (starts.length ? starts[0] : null);
  const developmentallyNormal = cycleStage === 'new' &&
    (developmentalAnchor === null || diff(developmentalAnchor, all[all.length - 1]) < DEVELOPMENTAL_DAY_SPAN);

  // Post-contraceptive recalibration (added 2026-08-02) — see the `contraceptionState` param
  // comment on analyze()'s signature above for the full reasoning. `t`/contraceptionStoppedAt/
  // contraceptionActive are now hoisted further up (2026-08-04), alongside rawIntervals, which
  // needs contraceptionStoppedAt for its own exclusion — see that comment for the full story.
  // Legacy per-day hormonalContraception logs (from before this was a persisted state) still count
  // for any day they were set, alongside the persisted [since, stoppedAt) range — so history logged
  // under the old model isn't silently reinterpreted.
  // Renamed + narrowed 2026-08-16 (was loggedContraceptionDay, `contraceptionMethod!=null`): this
  // predicate answers "was ovulation hormonally suppressed on this day", which is why its four call
  // sites all either skip detection or DISCARD that day's BBT reading. Under the old any-method
  // test a copperIud user's every temperature would have been thrown away — bbtLoggedThisCycle
  // stuck at 0, lowAdherence nagging forever, lastBbt always null, ovulationPatternNote unable to
  // fire — while she is precisely the symptothermal user for whom those readings are real. The
  // legacy per-day field is itself literally named `hormonalContraception`, so hormonal-only is the
  // field's own semantics, not a reinterpretation of it.
  const loggedHormonalContraceptionDay = iso => {
    const dd = days[iso];
    return !!(dd && dd.hormonalContraception) ||
      (suppressesOvulation(contraceptionMethod) && iso>=contraceptionSince && (!contraceptionStoppedAt || iso<contraceptionStoppedAt));
  };
  // Method-specific recalibration windows — Girum & Wasie 2018 (systematic review, return to
  // fertility after contraceptive discontinuation): short-acting methods median 2-4 weeks to
  // ovulation, LARC 1-3 months, DMPA/injectable 6-7 months (range 70-358 days). Dual expiry per
  // method, same "whichever comes first" shape as postpartumActive/developmentallyNormal. See
  // docs/MENSTRUAL_SCIENCE_REFERENCES.md's post-contraceptive addendum. CONTRACEPTION_RECAL/
  // contraceptionRecalStarts themselves are hoisted above rawIntervals now (2026-08-04) — see that
  // section's comment for why (the injectable-specific history exclusion needs them earlier).
  const contraceptionRecal = contraceptionMethod ? CONTRACEPTION_RECAL[contraceptionMethod] : null;
  const justStoppedContraception = !!contraceptionStoppedAt && !!contraceptionRecal &&
    contraceptionRecalStarts.length < contraceptionRecal.cycles &&
    diff(contraceptionStoppedAt, t) < contraceptionRecal.days;

  // Emergency contraception (added 2026-08-02) — a single-dose EVENT, not an ongoing method, so
  // there's no start/stop, just a short window that ages out on its own. See the
  // `contraceptionEvents` param comment on analyze()'s signature above for the full reasoning, and
  // EC_EFFECT_WINDOW_DAYS's own comment (module scope, just above analyze()) for the window itself.
  // emergencyContraceptionActive is shared with the early-return stub above via
  // emergencyContraceptionActiveFor(). Deliberately independent of contraceptionMethod/
  // contraceptionActive — she can take EC whether or not she's on any ongoing method.
  const ecTakenOn = emergencyContraception?.takenOn ?? null;
  const emergencyContraceptionActive = emergencyContraceptionActiveFor(emergencyContraception, t, starts);

  // Missed dose (added 2026-08-02) — NOT a stop, so contraceptionState/contraceptionActive are
  // untouched; this only matters while she's already marked active. MISSED_DOSE_WINDOW_DAYS's own
  // comment (module scope, just above analyze()) has the CDC US SPR sourcing. Requires
  // contraceptionActive — logging a missed dose while not on any method (or after she's already
  // tapped "متوقفش کردم") is a no-op, not an error, since there's nothing for it to temporarily
  // un-trust. missedDoseActive is shared with the early-return stub above via missedDoseActiveFor(),
  // including the larc exclusion (an IUD/implant has nothing to "miss" day-to-day — see that
  // function's comment for the full reasoning, added 2026-08-02). Injectable ALSO gets an automatic
  // path into this same `active` value (added 2026-08-06, see missedDoseActiveFor's own comment and
  // INJECTABLE_LATE_THRESHOLD_DAYS) — `missedDoseLoggedOn` below stays manual-report-only by design,
  // so it correctly reads null when injectable's active state came from the automatic path instead.
  // `missedDoseManuallyActive` is the narrower flag components.jsx's toggle button actually keys off.
  const missedDoseLoggedOn = missedDose?.loggedOn ?? null;
  const { active: missedDoseActive, manuallyActive: missedDoseManuallyActive } =
    missedDoseActiveFor(contraceptionMethod, contraceptionActive, missedDose, t, contraceptionSince);

  // Suppresses the two irregularity triggers just below AND the anovulation/short-luteal notes
  // further down, the same way contraceptionActive/developmentallyNormal already do — irregular or
  // long cycles during either window are expected, not a real signal about her baseline. Found
  // while building this (not part of the original ask): contraceptionActive was NEVER wired into
  // these two triggers before now — a user on the pill with variable withdrawal-bleed timing could
  // already have been flagged isHighlyIrregular purely from that artifact. Fixed here as the same
  // class of gap, not filed separately. emergencyContraceptionActive joins the same list (added
  // 2026-08-02) for the same reason; missedDoseActive doesn't need to be listed separately — it's
  // already a strict subset of contraceptionActive, which is already in the list.
  const irregularitySuppressed = contraceptionActive || justStoppedContraception || emergencyContraceptionActive;
  let cycleLength=28; const irregularityReasons=[]; let cycleLengthBand=null;
  if(recent.length){
    let ws=0,vs=0; recent.forEach((v,i)=>{const w=Math.pow(1.5,i);ws+=w;vs+=v*w;});
    cycleLength=Math.round(vs/ws);
    // Irregularity range check, fixed 2026-07-23: previously a single [21,45] band for every
    // user, which is ACOG/AAP's *adolescent* normal-variation range (expected/normal for ~1-2
    // years post-menarche) — it was being applied unconditionally to adults too. Adult default is
    // now FIGO's actual normal cycle-frequency band, 24-38 days; the wider 21-45 band applies only
    // when developmentallyNormal (cycleStage==='new'). Same clinical sourcing as
    // IRREGULAR_CYCLE_GUIDE in content.jsx, and now the same band generateYearMedicalBrief
    // (components.jsx) already used independently — this fix is what makes the two agree instead
    // of silently disagreeing on identical data. Before this fix, an adult with a real, sustained
    // out-of-normal-range cycle (e.g. a steady 40-day cycle — outside FIGO's 24-38, but inside
    // [21,45]) was silently treated as "normal" by this flag. See docs/ENGINE_SCIENCE_EXPLAINER.md §6.
    const irregularLo = developmentallyNormal ? 21 : 24;
    const irregularHi = developmentallyNormal ? 45 : 38;
    if(!irregularitySuppressed && (cycleLength>irregularHi||cycleLength<irregularLo)) irregularityReasons.push('length');
    // Short or long but steady cycles are frequent or infrequent, not variable: the copy names them
    // so (2026-10-04, cases 23-24).
    cycleLengthBand = irregularitySuppressed ? null : cycleLength<irregularLo ? 'short' : cycleLength>irregularHi ? 'long' : null;
    cycleLength=Math.max(15,Math.min(90,cycleLength));
  }
  // std-dev of recent intervals — still computed here for the `regularity` DISPLAY string later
  // (std<=2 'منظم' / <=4 'نسبتاً منظم' / else 'نامنظم'). It NO LONGER feeds isHighlyIrregular — see
  // the range-based variability trigger immediately below, which replaced the old `std>7` flag.
  let regularityStd=null;
  if(recent.length>=3){
    const mean=recent.reduce((a,b)=>a+b,0)/recent.length;
    regularityStd=Math.sqrt(recent.reduce((a,b)=>a+(b-mean)**2,0)/recent.length);
  }
  // Irregularity VARIABILITY trigger — switched from SD>7 to FIGO's actual definition (2026-07-24).
  // FIGO 2018 (Munro et al., IJGO 10.1002/ijgo.12666 — the SAME paper the cycle-length band above
  // cites) defines cycle regularity by the RANGE (longest minus shortest cycle) over ~12 months,
  // NOT the standard deviation: normal variation is <=7 days (ages 26-41) and <=9 days (18-25 and
  // 42-45). `std>7` was wrong on BOTH counts — wrong statistic, and far too permissive: an SD of 7
  // implies a longest-to-shortest range well over 20 days, so the old trigger under-flagged
  // genuinely irregular adults the same way the old unconditional [21,45] cycle-length band did
  // (see docs/ENGINE_SCIENCE_EXPLAINER.md §6). **FIGO-INSPIRED, not FIGO-conformant** — an explicit,
  // documented deviation: FIGO's literal definition is the RAW shortest-to-longest spread over 12
  // months, which counts a single 40-day cycle among 28s. We instead range over the IQR-FILTERED
  // intervals, trading literal fidelity for concept-drift robustness — a lone anomalous cycle
  // (illness, stress, one skipped month) is treated as noise, not a standing "irregular" verdict, the
  // same posture cycleLength and the Change-2 ceiling already take. The `range`/`SD` correction and
  // the 7/9 thresholds ARE FIGO (Munro 2018, web-verified); the IQR filtering is the deviation.
  // Known consequences (empirically checked 2026-07-24, `/tmp/iqr.mjs`), NOT just a low-n expedient:
  //   - the deviation PERSISTS at a full 12 intervals — one 40 among eleven 28s stays dropped (range
  //     0) at n=12 too, so we under-flag vs FIGO-raw whenever an outlier is isolated, at any n;
  // - ⚠️ CORRECTED 2026-09-04 (research pass 6 of 2026-09-04): up to THREE long cycles among
  //     ten 28s are dropped -> not flagged (FIGO-raw would flag) — measured directly, "two" was an
  //     understatement; three 40-day cycles in thirteen is an oligomenorrhoea-shaped cluster, not
  //     the isolated-outlier case this filter was built for;
  //   - genuine drift IS caught (a 28->40 ramp survives the filter, range 12 -> flagged), which is
  //     the case we most want to catch.
  // Open limitation this can't resolve: at low n a genuinely NEW change (leading edge of real
  // irregularity) and a STALE one-off look identical — the drift is only caught once enough new
  // cycles accumulate to survive the filter as a cluster. Accepted deliberately; revisit if a
  // real-backup backtest shows it delaying a needed flag. 2026-09-06 (index task 19): band selection
  // is now FIGO's actual age-banded criterion via figoVarBand() (see its own comment, module scope,
  // for the 18-25/26-41/42-45 bands and the menarcheApprox->estimated-age math) rather than the flat
  // developmentallyNormal-only split this paragraph used to describe — that split remains exactly
  // the menarcheApprox=null fallback path.
  const varRecent=filtered.slice(-12);
  if(varRecent.length>=3){
    const cycleRange=Math.max(...varRecent)-Math.min(...varRecent);
    const varBand = figoVarBand(menarcheApprox, t0, developmentallyNormal);
    if(!irregularitySuppressed && cycleRange>varBand) irregularityReasons.push('variability');
  }
  // The same limit on the UNFILTERED cycles (2026-12-23, E1). iqr() drops a minority of long cycles before the check
  // above sees them, so ten 28-day cycles with three 40-day ones read "regular", unflagged, at 80% confidence.
  // One cycle outside the limit is still treated as a one-off (illness, stress): it stops the word "regular" and
  // nothing more. Two or more are a pattern, and are flagged.
  const unfilteredRecent=statsIntervals.slice(-VARIABILITY_WINDOW_CYCLES);
  let exceedsVariabilityLimit=false, repeatedOutliers=false;
  if(unfilteredRecent.length>=3){
    const limit=figoVarBand(menarcheApprox, t0, developmentallyNormal);
    const typical=median(unfilteredRecent);
    exceedsVariabilityLimit=Math.max(...unfilteredRecent)-Math.min(...unfilteredRecent)>limit;
    repeatedOutliers=exceedsVariabilityLimit && unfilteredRecent.filter(v=>Math.abs(v-typical)>limit).length>=2;
    if(repeatedOutliers && !irregularitySuppressed && !irregularityReasons.includes('variability')) irregularityReasons.push('variability');
  }
  // A single cycle over 90 days counts as irregular from one year after the first period (international PCOS
  // guideline 2023, recommendation 1.1.1; 2026-12-23, E5). It is a reason to see a doctor, never a diagnosis.
  const pastFirstYear = menarcheApprox ? diff(`${menarcheApprox}-01`, t0)>=FIRST_YEAR_DAYS : !developmentallyNormal;
  const cyclesOver90 = [...statsIntervals.slice(-VARIABILITY_WINDOW_CYCLES).filter(v=>v>VERY_LONG_CYCLE_DAYS), ...realLongCycles];
  if(!irregularitySuppressed && pastFirstYear && cyclesOver90.length && !irregularityReasons.length){
    const allCycles=[...statsIntervals.slice(-VARIABILITY_WINDOW_CYCLES), ...realLongCycles];
    const mostlyLong=median(allCycles)>38;
    irregularityReasons.push(mostlyLong ? 'length' : 'variability');
    if(mostlyLong) cycleLengthBand='long';
  }
  if(irregularityReasons.includes('variability')) cycleLengthBand=null;
  // FIX 5: cycleStage as a decaying cold-start prior (see the param comment on `analyze`, above).
  // Only nudges irregularityReasons — and, downstream, confidence, which branches on isHighlyIrregular
  // below — while there's fewer than ~3 real cycle intervals to measure irregularity from directly.
  // Once rawIntervals.length>=3 this is a no-op and the measured signal alone decides. Deliberately
  // one-directional: a 'regular' self-report never suppresses a genuine outlier/range trigger,
  // since hiding a real irregularity signal could delay a needed doctor visit; only 'irregular'
  // gets trusted ahead of the data, because believing "possibly irregular" too early is safe.
  if(rawIntervals.length<3 && cycleStage==='irregular' && !irregularityReasons.length){
    irregularityReasons.push('onboarding-prior');
  }
  // Derived boolean — preserved in the return shape for all consumers that only need true/false.
  const isHighlyIrregular = irregularityReasons.length > 0;
  const minCycle=rawIntervals.length?Math.min(...rawIntervals):cycleLength;
  // maxCycle reads statsIntervals (skip-filtered), not rawIntervals directly — see
  // detectSkippedIntervals's comment above. Falls back to the raw max in the (expected-rare) case
  // every raw interval got flagged, so a real historical max is never silently replaced by the
  // cycleLength default while genuine interval data exists.
  const maxCycle=statsIntervals.length?Math.max(...statsIntervals):(rawIntervals.length?Math.max(...rawIntervals):cycleLength);

  // period length
  // BUG FIX (2026-08-10, user report): a still-open bleed episode — the one currently being
  // logged, with no confirmed gap after its last day yet — was being folded into this average as
  // soon as it had any real flow, using its INCOMPLETE day-count so far (e.g. day 3 of what might
  // end up a 5-day period), so the average visibly moved while she was still mid-period. Fix: only
  // count the most recent run once it's CONFIRMED ended — at least
  // PERIOD_LENGTH_CONFIRM_GAP_DAYS (2) days have passed since its last logged bleeding day with no
  // new flow logged since — mirrors the same "wait for a gap" idea `runs` grouping already uses,
  // just applied one step later to trust a run's LENGTH, not just its classification. Only the
  // newest run is ever excluded this way (older runs in `lens` are already-finished, by
  // construction — a later run wouldn't exist yet if an earlier one were still open). Until the
  // newest run is confirmed, the average silently falls back to whatever's already in `lens` — for
  // a brand-new user that's exactly the onboarding-seeded period (`Onboarding.finish()` in
  // components.jsx logs it as a real dated episode of her self-reported length), so "keep using the
  // onboarding number until the new period is confirmed" falls out of this fix for free rather than
  // needing a separate stored default.
  const PERIOD_LENGTH_CONFIRM_GAP_DAYS=2;
  let periodLens=lens.map((l,i)=>nonPeriodStarts.has(starts[i]) ? null : l);
  if(realRuns.length){
    const lastRun=realRuns[realRuns.length-1];
    const lastRunEnd=lastRun[lastRun.length-1];
    if(diff(lastRunEnd,t)<PERIOD_LENGTH_CONFIRM_GAP_DAYS) periodLens=periodLens.slice(0,-1);
  }
  const validLens=periodLens.filter(l=>l>=1&&l<=12).slice(-6);
  let periodLength=5;
  if(validLens.length){ let ws=0,vs=0; validLens.forEach((v,i)=>{const w=Math.pow(1.3,i);ws+=w;vs+=v*w;}); periodLength=Math.max(2,Math.min(10,Math.round(vs/ws))); }

  // personalLuteal/lutealObs are already computed above (part of the two-pass bleed
  // classification, since the ovulation-anchored rule needed them before `starts` was even final).

  const lastStart=starts[starts.length-1];
  // t was hoisted above (before the irregularity triggers, which need contraceptionActive/
  // justStoppedContraception) — reused here rather than redeclared.
  const cycleDay=Math.max(1,diff(lastStart,t)+1);

  // postpartumActive (added 2026-07-30) — see the `postpartum` param comment on analyze()'s
  // signature above. Dual expiry, same shape as developmentallyNormal's: whichever comes first of
  // POSTPARTUM_GRADUATE_CYCLES real starts logged on/after `since`, or POSTPARTUM_GRADUATE_DAYS
  // elapsed since `since`. The cycle-count threshold of 3 (=2 completed postpartum intervals)
  // matches the postpartum literature's own observation that luteal-phase length is usually back
  // to normal by the third recovered cycle (docs/MENSTRUAL_SCIENCE_REFERENCES.md's postpartum
  // citation); the 365-day ceiling is a safety net for a user who rarely logs, same reasoning as
  // developmentallyNormal's day-span half used to have (before task 27 fixed it — see below).
  //
  // GATED ON !breastfeeding, 2026-09-05 — the ceiling was graduating exactly the wrong cohort.
  // Think about who it can actually bind for. The cycle-count path already graduates anyone whose
  // cycles resume, so the 365-day ceiling ONLY ever fires for a woman with ZERO logged postpartum
  // starts — which, if she is still breastfeeding, means she genuinely has not menstruated. That is
  // ordinary lactational amenorrhoea, not an edge case: exclusively breastfeeding mothers commonly
  // wait anywhere from 4 months to well past 18 for menstruation to return.
  //
  // Demonstrated before the fix (exclusive breastfeeding, delivery 2026-01-01, nothing logged
  // since, three 28-day pre-pregnancy cycles on file):
  //     day 364 -> postpartumActive true    day 366 -> false
  // At day 366 the app resumed predicting periods from her PRE-PREGNANCY data and re-armed every
  // period/PMS/ovulation alert, because `predictionsSuspended` is what notifications.js, feed.js
  // and Calendar.jsx all gate on. That is precisely the failure predictionsSuspended was added on
  // 2026-08-01 to prevent — deferred by a year rather than avoided.
  //
  // The fix is NOT a bigger number. A woman who has stopped breastfeeding and still logs nothing is
  // a genuine rarely-logging user and the safety net is right for her; a woman still breastfeeding
  // at 12 months is not, and no constant separates them. `breastfeeding` does.
  //
  // Is the unbounded branch safe against a STALE flag? Yes, and only because something already asks:
  // profileControls.js's `profileDriftPostpartum` proposal fires at POSTPARTUM_REVIEW_DAYS (365) and
  // offers to return her profile to normal. So at exactly the moment this ceiling used to expire
  // silently, she is instead asked — which is this app's standing posture (propose, never silently
  // adapt). If that proposal is ever removed, this branch needs a bound again.
  //
  // Third instance of the "whichever comes first" dual-expiry shape misfiring in this file — the
  // other one was developmentallyNormal's own cycle-count/day-span AND, FIXED 2026-09-06 (task 27)
  // by removing the cycle-count guard entirely and gating on calendar time alone. The comment above
  // even says it copied its reasoning from developmentallyNormal's day-span half, so the flaw
  // propagated with it; this postpartum ceiling is a live, still-unfixed instance of the same
  // "whichever comes first" shape and needs its own pass if it turns out to bind for a real user
  // the way the developmental guard did.
  const POSTPARTUM_GRADUATE_CYCLES=3, POSTPARTUM_GRADUATE_DAYS=365;
  const postpartumStarts = postpartumSince ? starts.filter(s=>s>=postpartumSince) : [];
  const postpartumDayCeilingApplies = !exclusivelyBreastfeeding;
  const postpartumActive = !!postpartumSince &&
    postpartumStarts.length < POSTPARTUM_GRADUATE_CYCLES &&
    (!postpartumDayCeilingApplies || diff(postpartumSince, t) < POSTPARTUM_GRADUATE_DAYS);
  // lamLikelyEffective: LAM's three published conditions (exclusive breastfeeding, <6 months
  // postpartum [approximated as <180 days], still amenorrheic since `since`) — never a prediction,
  // never consumed by anything else the engine computes. null (not false) when postpartumSince
  // isn't set, so "not applicable" is never confused with "checked and failed."
  // ⚠️ CORRECTED 2026-09-04 (research pass 9 of 2026-09-04): this used to describe itself as a
  // "purely FACTUAL echo" of LAM's own conditions — not accurate. The Bellagio Consensus states the
  // amenorrhoea condition precisely as "no menstrual bleeding before the 56th postpartum day";
  // Dashtan's amenorrhoea test is `postpartumStarts.length===0`, and `starts` has already had
  // lochia reclassified only within `LOCHIA_MAX_DAYS=42`. So a bleed classified as a period between
  // day 43 and day 55 postpartum sets this false, while Bellagio says LAM still holds. Direction is
  // conservative (Dashtan withdraws the claim where the criterion would still allow it), which is
  // the right direction for a contraception-adjacent claim in an app that disclaims being
  // contraception — deliberately not changed — but it is a stricter deviation, not an echo.
  const lamLikelyEffective = postpartumSince
    ? (exclusivelyBreastfeeding && diff(postpartumSince,t)<180 && postpartumStarts.length===0)
    : null;

  // pregnantActive (added 2026-08-01) — see the `pregnantSince` param comment on analyze()'s
  // signature above. Defensively superseded by postpartumSince: a real delivery date is a more
  // specific, more recent fact than the earlier "currently pregnant" flag, so if both are somehow
  // set at once, postpartum wins rather than the two suppression reasons fighting each other.
  const PREGNANCY_SAFETY_EXPIRY_DAYS=315;
  const pregnantActive = !!pregnantSince && !postpartumSince &&
    diff(pregnantSince, t) < PREGNANCY_SAFETY_EXPIRY_DAYS;
  // predictionsSuspended: single source of truth for "don't show a cycle prediction right now,"
  // consumed by Calendar.jsx (rendering), notifications.js and feed.js (push/in-app alerts) instead
  // of each of them repeating `postpartumActive || pregnantActive` separately.
  const predictionsSuspended = postpartumActive || pregnantActive;

  // ---- current-cycle ovulation analysis ----
  // FIX 2: LH/mucus OPEN the fertile window; ovulation is CONFIRMED only by a sustained thermal shift.
  let windowOpenDate=null, lastSurgeDate=null, peakMucusDate=null;
  // mucusPeakDate (2026-10-08): Peak Day by the quality ladder (MUCUS_GRADE) — unlike peakMucusDate,
  // which only ever sees 'eggwhite'. Read only by forecast.js to close an 'estimate' window.
  let mucusPeakDate=null, mucusPeakGrade=0;
  for(let i=0;i<cycleDay;i++){
    const sd=addISO(lastStart,i), dd=days[sd]; if(!dd) continue;
    // Any value but dry opens it — `moist` (felt, nothing seen) included, as Sensiplan's `f` does.
    if(dd.mucus && dd.mucus!=='dry' && !windowOpenDate) windowOpenDate=sd;
    if(dd.mucus==='eggwhite') peakMucusDate=sd;
    const grade=MUCUS_GRADE[dd.mucus]||0;
    if(grade>0 && grade>=mucusPeakGrade){ mucusPeakGrade=grade; mucusPeakDate=sd; }
    if(dd.lh==='peak'||dd.lh==='positive'){ lastSurgeDate=sd; if(!windowOpenDate) windowOpenDate=sd; }
  }
  // STEP 7: HORMONAL contraception suppresses the thermal shift the detector looks for. A
  // non-hormonal method (copperIud) does not, and deliberately falls through this whole block —
  // see suppressesOvulation()'s comment at module scope for why that distinction has to be
  // explicit rather than implied by contraceptionActive.
  // If active anywhere in the current cycle (persisted state OR a legacy per-day log), skip
  // BBT/ovulation detection entirely and fall back to calendar-only with capped confidence —
  // running the detector would produce a confidently-wrong answer. contraceptionActive alone is
  // usually enough (it means "active as of today"), but a method started or stopped MID-cycle
  // still needs the per-day scan to catch the days it actually covered within this cycle.
  let contraception = contraceptionActive && suppressesOvulation(contraceptionMethod);
  if(!contraception) for(let i=0;i<cycleDay;i++){ if(loggedHormonalContraceptionDay(addISO(lastStart,i))){contraception=true;break;} }

  // missedDoseActive (added 2026-08-02) is the ONE exception to "skip detection entirely while
  // contraception is true" just above — she may have actually ovulated because of the gap, and
  // the whole point of this window is to catch that fast (same reasoning as the confidence-cap
  // override further down). Everything else `contraception` gates (ovulationStatus,
  // loggedHormonalContraceptionDay-based BBT-day exclusion, the anovulation-note guard) is left keyed on
  // the nominal method state, unchanged — only detection itself, and what it feeds, gets the
  // exception.
  const shift = (contraception && !missedDoseActive) ? null : detectThermalShift(days, lastStart, addISO(t,1));
  const ovulationConfirmed = !!shift;
  const confirmedOvulation = shift ? shift.ovulationDate : null;
  const shiftStrength = shift ? shift.strength : null;

  // mucusCorroboratesShift (added 2026-09-06, index task 13): "Dashtan calls itself symptothermal but is temperature-primary." Sensiplan — the method
  // detectThermalShift's own header comment cites for the 3-over-6 coverline rule — is a DOUBLE-CHECK
  // method: the temperature rule is meant to be cross-validated against the cervical-mucus PEAK DAY
  // rule, not trusted alone. Before this change `mucus` (Billings-ladder enum dry/sticky/creamy/
  // eggwhite, MucusPicker/`days[iso].mucus`) was read in exactly two places in this file — as a
  // pre-confirmation FLOOR tightener alongside LH (`pendingTightenedBy` below, mutually exclusive
  // with this block: it only runs inside the `else` branch further down, while `!ovulationConfirmed`)
  // and as a bleed-classifier/vaginal-symptom-note input elsewhere — never as a cross-check on the
  // BBT-CONFIRMED ovulation call itself, despite the app citing Sensiplan as that call's methodological
  // basis. This closes that gap ADDITIVELY: it reports agreement/disagreement and nudges `confidence`
  // (see the ovulationConfirmed branch of the confidence calc below), but deliberately does NOT move
  // `shift.ovulationDate`/`nextStart`/`fertileStart`/`fertileEnd` — the app's most safety-exposed
  // outputs under its own "not contraception" boundary. Sensiplan's actual published double-check
  // (Peak Day + 3 vs. the 3rd sustained-high-temperature evening, whichever is LATER) decides when the
  // FERTILE WINDOW CLOSES, not the ovulation date — implementing that faithfully would change
  // fertileEnd for every user with mucus data, and the review behind it
  // flags that as needing clinical review BEFORE shipping, unlike the other three fixes in that
  // document. This ships the safe, non-anchor-changing half now; the anchor-changing half is an
  // explicit, disclosed follow-up gated on that review (see the constants provenance record).
  //
  // ⚠️ CORRECTED 2026-09-24. This used to compare peakMucusDate (the last 'eggwhite' day this cycle, scanned
  // up to TODAY) directly. That scan runs past shiftConfirmedOn, so egg-white-type mucus logged later in
  // the luteal phase — a normal secondary oestrogen rise, not a fertile sign (Hill, Period Power ch.2;
  // the Billings/Sensiplan teaching on luteal "patches") — overwrote the ovulatory peak and turned a
  // correctly corroborated shift into a false disagreement (clear shift: 89 -> 78). The comparison now
  // uses lastPeakMucusOnOrBefore(..., shiftConfirmedOn). When NO peak-type day precedes confirmation, it
  // falls back to peakMucusDate, so a peak that only appears after the shift is still a real
  // disagreement (V218) — in Sensiplan a Peak Day after the 3rd high reading defers the evaluation, it
  // does not vanish. peakMucusDate itself is unchanged; its other consumer (pendingTightenedBy) only runs
  // within 3 days of an LH surge, before any luteal patch can exist.
  //
  // null (not false) when she logged no 'eggwhite' mucus at all this cycle — "cannot tell", the same
  // "measured vs. cannot tell" shape symptomPatterns' 'insufficient' verdict and
  // pbacMenorrhagiaNearMenarche use elsewhere in this file. This also means a user who never logs
  // mucus (most users today, and every user before this change) is BYTE-IDENTICAL: peakMucusDate stays
  // null, mucusCorroboratesShift stays null, and the confidence adjustment below never fires.
  //
  // MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS=3, deliberately NOT reusing pendingTightenedBy's own ±2
  // (that check compares peak mucus to the LH SURGE day, a different anchor with its own, uncited,
  // judgment call). This one has a real citation for the MAGNITUDE: Fehring 2002 (Marquette — pooled
  // analysis of 4 published studies, 108 menstrual cycles from 53 women, self-detected Peak Day vs.
  // urinary-LH-surge-estimated ovulation) found the Peak Day fell within ±3 days of estimated ovulation
  // ~96.7% of the time and within ±4 days ~97.8% of the time; Hilgers 1978 (serum progesterone-confirmed,
  // 65 cycles) independently found ovulation from 3 days before to 3 days after the peak symptom.
  // ±3 is chosen over ±4 as the tighter, more conservative figure (favoring "cannot corroborate" over a
  // false corroboration) and because it matches the field's own standard teaching rule of counting 3
  // days after Peak. ⚠️ Real citation for the magnitude, but reused here for a subtly different
  // comparison than either study measured (Peak Day vs. Dashtan's own BBT-derived shift.ovulationDate,
  // not vs. an LH-surge-estimated ovulation) — see the constants provenance record for the
  // honest verdict.
  const MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS = 3;
  // Confidence deltas: judgment calls (❌), not literature-sourced magnitudes — only the DIRECTION
  // (corroboration should help most where BBT alone is weakest) is grounded in Sensiplan's own reason
  // for double-checking. Every bound below reuses the EXISTING confidence tiers already established a
  // few lines down (92/86/74/60) rather than inventing a new highest-or-lowest achievable value.
  const MUCUS_CORROBORATION_CONFIDENCE_BOOST_WEAK = 10;  // a corroborated 'weak' shift moves meaningfully toward 'clear'-level trust, capped at 86 (never exceeding an actual 'clear' shift's floor)
  const MUCUS_CORROBORATION_CONFIDENCE_BOOST_CLEAR = 3;  // a corroborated 'clear' shift gets a small confirming nudge, capped at the existing 92 ceiling
  const MUCUS_DISAGREEMENT_CONFIDENCE_PENALTY = 8;       // symmetric magnitude, opposite direction; floored at 60 so disagreement never reads as more alarming than the unconditional-cap tier
  let mucusCorroboratesShift = null;
  // 2026-09-24: compare against the last peak-type day ON OR BEFORE shiftConfirmedOn, falling back to
  // the cycle's last one only when none precedes confirmation. See the helper's comment for why.
  const corroborationPeak = shift
    ? (lastPeakMucusOnOrBefore(days, lastStart, shift.shiftConfirmedOn) ?? peakMucusDate)
    : null;
  if(corroborationPeak!=null){
    mucusCorroboratesShift = Math.abs(diff(corroborationPeak, shift.ovulationDate)) <= MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS;
  }

  // count anovulatory waves: LH surges NOT followed by a confirmed shift within 7 days.
  // Uses a 5-day dedup window (same as priorFalseWaves below) so a 2–3 day surge that isn't
  // followed by a shift counts as ONE false wave, not one per consecutive LH-positive day.
  // lastCountedWaveDate anchors the dedup to the first day of each counted false wave.
  let falseWaves=0, lastCountedWaveDate=null;
  if(!contraception) for(let i=0;i<cycleDay;i++){
    const sd=addISO(lastStart,i), dd=days[sd]; if(!dd) continue;
    if(dd.lh==='peak'||dd.lh==='positive'){
      if(lastCountedWaveDate!=null && diff(lastCountedWaveDate,sd)<5) continue; // same surge event
      const sh=detectThermalShift(days, sd, addISO(sd,7));
      if(!sh){ falseWaves++; lastCountedWaveDate=sd; }
    }
  }

  let ovulationStatus = contraception ? 'contraception' : (ovulationConfirmed ? 'confirmed' : (windowOpenDate ? 'pending' : 'early'));

  // Adherence: how many usable BBT readings this cycle, and whether that's too sparse to confirm ovulation.
  let bbtLoggedThisCycle=0;
  for(let i=0;i<cycleDay;i++){ const sd=addISO(lastStart,i), dd=days[sd]; if(dd&&dd.bbt!=null && !((dd.disturbances&&dd.disturbances.length)||loggedHormonalContraceptionDay(sd))) bbtLoggedThisCycle++; }
  const postMenstrualSpan=Math.max(1, cycleDay-periodLength);
  // postpartumActive suppression added 2026-07-30: without it, a "prevent" user whose lastStart is
  // still her 9-month-stale pre-pregnancy period would see cycleDay in the hundreds, making
  // bbtLoggedThisCycle's ratio against postMenstrualSpan trivially fail and firing a nagging
  // "log more BBT" alert that has nothing useful to say right now — same suppression shape as the
  // contraception/developmentallyNormal gates already on this line.
  // pregnantActive suppression added 2026-08-01, same reasoning as postpartumActive just above:
  // nagging a known-pregnant user to log BBT more often to "confirm ovulation" is pointless — she
  // isn't going to ovulate — and dishonest, since no amount of extra logging would satisfy this check.
  // LOW_ADHERENCE_RATIO raised 0.4 -> 0.7 on 2026-09-06 (task 21). The old 0.4 was exactly half of
  // `goodAdherence`'s own 0.8 bar (the anovulation-detection gate, ~10 lines below) for the SAME
  // underlying question ("is there enough BBT here to trust"), and a synthetic measurement (n=500
  // ovulatory cycles/row, noise SD 0.10°C, shift 0.30°C) found shift-detection accuracy is only
  // ~51% at 40% coverage — barely better than chance — and plateaus around 70%. The old threshold
  // therefore stayed silent through the entire 40-70% coverage band: exactly the range where a
  // user's BBT effort is substantial but insufficient, and where a nudge to log more consistently
  // would be both actionable and likely to change the outcome. 0.7 sits just below `goodAdherence`'s
  // 0.8, so the two now read as one coherent scale ("warn below 70%, don't infer anovulation below
  // 80%") instead of a factor-of-two gap. Real BBT has autocorrelated disturbance and non-Gaussian
  // outliers the synthetic curve doesn't, so treat 0.7 as tracking the plateau's SHAPE, not a
  // precisely-validated cutoff. See the constants provenance record
  // 2026-09-06 entry for the full trace, including the before/after param-sweep comparison.
  const LOW_ADHERENCE_RATIO=0.7;
  const lowAdherence = !ovulationConfirmed && !contraception && !predictionsSuspended && cycleDay>periodLength+3 && bbtLoggedThisCycle < Math.max(3, Math.floor(postMenstrualSpan*LOW_ADHERENCE_RATIO));

  // ---- ovulationPatternNote (stateless — no persisted schema field): a gentle, NON-diagnostic
  // flag set when a BBT-logging user shows several recent well-covered cycles with no confirmed
  // thermal shift — a possible anovulatory pattern worth a clinician's eyes, never an assertion.
  // Derived from `days` on the fly, reusing the same per-cycle detectThermalShift the luteal loop
  // already runs, so it needs no new stored field and keeps analyze() pure. Suppressed under
  // contraception (anovulation is expected) and for developmentally-normal post-menarche cycles
  // (cycleStage 'new' — anovulation is physiologically normal there). Requires genuine BBT
  // coverage per cycle, so users who don't log temperature never trigger it.
  //
  // IMPORTANT CAVEAT (docs/MENSTRUAL_SCIENCE_REFERENCES.md "BBT reliability for ovulation/anovulation
  // detection"): BBT has a real ~20% false-negative rate — roughly 1-in-5 genuinely OVULATORY
  // cycles show no detectable thermal shift even with good temperature coverage. So "no shift
  // confirmed" is NOT equivalent to "anovulation confirmed" — it can also mean the signal was
  // simply missed. The 0.6-coverage floor below only screens out low-data cycles; it does nothing
  // to reduce this inherent BBT sensitivity gap. Coverage floor raised 0.6->0.8 (in line with the
  // ~80% "usable" floor in the cited literature) specifically to keep this note conservative — do
  // not lower it without re-reading that section. The 3-of-last-4 threshold is a second, deliberate
  // layer of conservatism on top of that: under a 20% per-cycle false-negative rate, a genuinely
  // ovulatory user has only a ~2.7% chance of hitting 3-of-4 misses by chance, which is what keeps
  // this note rare enough to be trustworthy rather than a routine false alarm.
  // bbtCoverageGood: >=80% of a completed cycle's non-bleeding days carry a clean BBT reading.
  // Extracted 2026-09-29 (pure move) so ovulationEvaluation below judges "enough temperature data"
  // by exactly the rule this note uses.
  const bbtCoverageGood=(cs, ce)=>{
    const cycLen=diff(cs,ce);
    const span=Math.max(1, cycLen-periodLength);
    let bbtDays=0;
    for(let d=0; d<cycLen; d++){ const sd=addISO(cs,d), dd=days[sd]; if(dd&&dd.bbt!=null && !((dd.disturbances&&dd.disturbances.length)||loggedHormonalContraceptionDay(sd))) bbtDays++; }
    return bbtDays >= 0.8*span;
  };
  let ovulationPatternNote=null;
  if(!contraception && !justStoppedContraception && !emergencyContraceptionActive && !developmentallyNormal){
    const completed=[];
    for(let i=Math.max(1, starts.length-4); i<starts.length; i++){
      const cs=starts[i-1], ce=starts[i];
      // shortHighPhase: a cycle where a shift IS confirmed but the firstHigh->menses interval is
      // BELOW lutealObsFrom's [7,20] collection floor — i.e. one of the sub-7 measurements that is
      // (correctly) never fed to the personalLuteal estimator, because at oral-BBT sensitivity ~0.23
      // a lone 4-6 day high-phase is far more likely a mis-detected shift than a real 4-6 day luteal
      // phase. We do NOT widen the estimator floor (that would let noise into the app's highest-
      // liability output); instead we COUNT these separately and only surface a NON-diagnostic
      // "get a progesterone test" off-ramp when the pattern is persistent (3-of-4 gate below), the
      // same posture (count, don't estimate) the anovulatory note uses. See ENGINE_SCIENCE_EXPLAINER §2.
      const sh=detectThermalShift(days, cs, ce);
      let shortHighPhase=false;
      if(sh){ const L=diff(sh.firstHigh, ce); shortHighPhase = L>=1 && L<7; } // <7 = below the lutealObsFrom floor
      completed.push({ goodAdherence: bbtCoverageGood(cs, ce), shiftConfirmed: !!sh, shortHighPhase });
    }
    const anov=completed.filter(c=>c.goodAdherence && !c.shiftConfirmed).length;
    // shortHigh: confirmed-shift, well-covered cycles whose measured high-phase is below the [7,20]
    // floor. Same 3-of-4 conservatism as the anovulatory gate — a single sub-7 reading is ignored
    // (noise); only a persistent pattern across well-covered cycles surfaces the note. These cycles
    // never enter lutealObs, so this is the ONLY signal that can reach them (the estimator-based
    // possible-short-luteal-pattern branch below, gated on avgLuteal<=8, structurally cannot — its
    // inputs are the >=7 values that survived the collection filter). Ordered BEFORE that branch:
    // a below-floor high-phase is the more acute finding and takes precedence in the else-if chain.
    const shortHigh=completed.filter(c=>c.goodAdherence && c.shiftConfirmed && c.shortHighPhase).length;
    if(completed.length>=3 && anov>=3) ovulationPatternNote='possible-anovulatory-pattern';
    else if(completed.length>=3 && shortHigh>=3) ovulationPatternNote='possible-very-short-highphase';
    // possible-short-luteal-pattern (added 2026-07-23, alongside the personalLuteal clamp split
    // above): a DIFFERENT signal from the anovulatory one — this fires when a shift IS being
    // confirmed consistently, but the measured luteal phase itself is persistently very short.
    // Gated on the same MIN_LUTEAL_OBS_FOR_PERSONALIZATION>=3 threshold personalLuteal's own
    // shrinkage uses (don't flag off 1-2 noisy observations), and on personalLutealClassification<=8.
    // CORRECTED same-day, before this shipped: the threshold was originally written as <=6 (reasoning
    // "the classification-side floor-6 value is AT its floor"), but that's unreachable in practice —
    // lutealObsFrom (above) only ever admits raw observations in [7,20], so median(lutealObs)>=7
    // always, and shrunkPersonalLuteal() is a weighted average of that median with
    // POP_LUTEAL_DEFAULT=12, which for a median below 12 can only pull the estimate UP toward 12,
    // never down below the median. So classificationLuteal's output is bounded below by ~7 in every
    // real case and the floor of 6 (in classificationLuteal itself, left as a defensive clamp — see
    // its comment) never actually binds. <=8 is the threshold that's actually reachable: it catches
    // exactly the 7-8 day zone that clears the [7,20] collection filter but that the OLD single
    // [9,17]-clamped personalLuteal used to silently round up to 9, hiding the signal entirely — see
    // classificationLuteal's own comment for why 7-8 is the meaningful newly-visible band. Mutually
    // exclusive with the anovulatory check above (else if) since a user who is missing confirmed
    // shifts in 3+ of their last 4 cycles wouldn't also have >=3 confirmed-shift lutealObs to trust
    // this signal from — the two conditions describe different underlying histories. Same
    // suppressions as the anovulatory note and for the same reasons (contraception: luteal-phase
    // concept doesn't apply; developmentallyNormal: short/irregular luteal phases are expected in
    // the first 1-2 years post-menarche).
    else if(lutealObs.length>=MIN_LUTEAL_OBS_FOR_PERSONALIZATION && personalLutealClassification<=8){
      ovulationPatternNote='possible-short-luteal-pattern';
    }
    // "3-of-last-4" when ≥5 starts (4 completed cycles); "3-of-3" when exactly 4 starts —
    // both are at least as strict as the documented threshold, never looser.
  }

  // Possible pregnancy: a confirmed shift, then temperatures stay elevated for 18+ days with no new period.
  // Suppressed while predictionsSuspended (added 2026-08-01): if she's already told the app she's
  // pregnant (pregnantActive) or postpartum, a "you might be pregnant, consider a test" nudge from
  // a stale/unrelated BBT reading is redundant at best and confusing at worst.
  let possiblePregnancy=false, daysSinceShift=null;
  if(shift && shift.coverline!=null && !predictionsSuspended){
    daysSinceShift=diff(shift.firstHigh, t);
    let lastBbt=null;
    for(let i=0;i<cycleDay;i++){ const sd=addISO(lastStart,i), dd=days[sd]; if(dd&&dd.bbt!=null&&!((dd.disturbances&&dd.disturbances.length)||loggedHormonalContraceptionDay(sd))) lastBbt=dd.bbt; }
    const stillElevated = lastBbt!=null && lastBbt>shift.coverline;
    possiblePregnancy = daysSinceShift>=18 && stillElevated;
  }

  // Unusually long running cycle (added 2026-08-01) — a proactive nudge for calendar-only trackers
  // (no BBT signal to confirm ovulation, so `possiblePregnancy` above can never fire for them) whose
  // CURRENT, still-open cycle has already run notably longer than anything in their own history.
  // Deliberately compares against her OWN history, not a generic clinical threshold — irregular
  // users already have a wide personal range, and comparing to their own worst case (plus a buffer)
  // avoids false-alarming people for whom a long cycle is already normal. Requires >=3 real starts
  // so the anchor reflects actual history, not the cycleLength fallback a brand-new tracker gets.
  //
  // research pass 8 of 2026-09-04: this used to anchor on the raw `maxCycle`, which
  // never decays and never excludes anything — one atypical cycle anywhere in her history (a
  // stressful month, an illness, a single long-ago outlier that is NOT a skip artifact — task 16's
  // `detectSkippedIntervals` only catches intervals near an integer multiple of the median, so a
  // genuine one-off 45-day cycle among 28s survives it untouched) permanently raised the bar, in the
  // measured case delaying this signal by up to +30 days past a missed period for the very users who
  // have no other pregnancy signal (no BBT => `possiblePregnancy` can never fire for them either).
  // Fix (2026-09-06, task 18): anchor on `Math.max(...filtered)` — the SAME IQR-filtered interval
  // array (`filtered=iqr(statsIntervals)`, declared above) the predictionLatest ceiling already uses
  // for exactly this reason (see its own comment: "a real-but-unusual cycle already excluded by
  // iqr() ... may be dropped ... but a long-yet-non-outlier cycle that survived the filter must
  // not be"). This is the doc's cheapest recommended option ("consistent with every other use of
  // interval history") and needed no new constant of its own — `iqr()` already ran unconditionally
  // on `statsIntervals` a few lines up. When `statsIntervals.length<4`, `iqr()` returns the array
  // unfiltered, so `longCycleAnchor === maxCycle` and low-sample users are byte-identical to before.
  const LONG_CYCLE_BUFFER_DAYS=5;
  const longCycleAnchor = filtered.length ? Math.max(...filtered) : maxCycle;
  // !recentPregnancyEnd (2026-10-04, case 22): weeks after a pregnancy ends, "longer than any cycle
  // you logged, take a pregnancy test" contradicts the after-pregnancy card she is shown instead.
  const unusuallyLongCycle = starts.length>=3 && !contraception && !predictionsSuspended && !recentPregnancyEnd &&
    !ovulationConfirmed && cycleDay > longCycleAnchor + LONG_CYCLE_BUFFER_DAYS;
  // perimenopausePregnancyNote (added 2026-11-15) — the under-three-starts counterpart for
  // perimenopause; see perimenopausePregnancyNoteFor at module scope.
  const perimenopausePregnancyNote = perimenopausePregnancyNoteFor({
    days, starts, today: t, pregnancyEpisodes, gapBuffer: LONG_CYCLE_BUFFER_DAYS,
    excluded: !perimenopauseFlag || contraception || predictionsSuspended || !!recentPregnancyEnd || ovulationConfirmed || exclusivelyBreastfeeding,
  });
  // offPeriodPainNote (added 2026-09-24) — see offPeriodPainNoteFor's comment. Silent during
  // pregnancy/postpartum, when pain has other, expected explanations.
  const offPeriodPainNote = predictionsSuspended ? null : offPeriodPainNoteFor(days, bleedEpisodes, t);
  // heavyFlowNote (added 2026-09-30) — see heavyFlowNoteFor's comment at module scope.
  const heavyFlowNote = predictionsSuspended ? null : heavyFlowNoteFor(days, bleedEpisodes);
  // postcoitalBleedNote (added 2026-09-24) — see bleedAroundSexNotesFor's comment at module scope.
  const { postcoital: postcoitalBleedNote, betweenPeriods: betweenPeriodsBleedNote } = bleedAroundSexNotesFor(days, bleedEpisodes, t);
  // noPeriodNote (added 2026-09-24) — see noPeriodNoteFor's comment at module scope.
  const noPeriodNote = noPeriodNoteFor({
    days, lastStart, today: t, irregular: isHighlyIrregular,
    developmentallyNormal,
    excluded: predictionsSuspended || contraception || exclusivelyBreastfeeding || perimenopauseFlag,
    pregnancyEpisodes,
  });
  // noPeriodAskNote / emergencyPillLateNote / missedDoseNoBleedNote (2026-12-23) — see their functions at module scope.
  const noPeriodAskNote = noPeriodAskNoteFor({
    lastStart, today: t, irregular: isHighlyIrregular, developmentallyNormal, noPeriodNote,
    excluded: predictionsSuspended || contraception || exclusivelyBreastfeeding || perimenopauseFlag,
    pregnancyEpisodes,
  });
  const emergencyPillLateNote = emergencyPillLateNoteFor({
    takenOn: ecTakenOn, active: emergencyContraceptionActive, lastStart, cycleLength, today: t,
    excluded: predictionsSuspended || contraception || exclusivelyBreastfeeding,
  });
  const missedDoseNoBleedNote = missedDoseNoBleedNoteFor({
    days, method: contraceptionMethod, contraceptionActive, loggedOn: missedDoseLoggedOn, today: t, excluded: predictionsSuspended,
  });
  // bleedAfterLongGap (added 2026-12-22) — see bleedAfterLongGapFor's comment at module scope.
  const bleedAfterLongGap = bleedAfterLongGapFor({
    days, bleedEpisodes, today: t, pregnancyEpisodes,
    excluded: predictionsSuspended || contraception || exclusivelyBreastfeeding,
    births: [postpartumSince, ...postpartumHistory.map(ep=>ep.since)].filter(Boolean),
    contraceptionEpisodes: [{method:contraceptionMethod, since:contraceptionSince, stoppedAt:contraceptionStoppedAt}, ...contraceptionHistory],
  });

  // ---- prediction ----
  let nextStart, predictionPending, predictionEarliest, predictionLatest;
  let pendingTightenedBy=null; // §2: 'lh-surge' | 'lh-surge+mucus' | null — set only when LH tightening fires
  if(ovulationConfirmed){
    // Anchor to firstHigh (Sensiplan 1.hM), the SAME anchor personalLuteal was measured from
    // (lutealObsFrom, above) and the same one classifyRuns' expectedMenses projection uses.
    // Previously anchored to shiftConfirmedOn (the 2-3-day-later confirmation day, branch-
    // dependent) — that was internally coherent for personalized users (measurement and
    // projection used the same wrong anchor, so the error cancelled), but meant the population
    // default (formerly 14) was being added to the wrong starting point for every user without
    // enough confirmed-shift cycles to personalize. See docs/MENSTRUAL_SCIENCE_REFERENCES.md
    // "Luteal phase length variability" 2026-07-22 addendum.
    nextStart = addISO(shift.firstHigh, personalLuteal);
    predictionPending=false;
    predictionEarliest=addISO(nextStart,-1);
    predictionLatest=addISO(nextStart,1);
  } else {
    // No confirmed ovulation -> never emit a precise date. The period cannot arrive until ~luteal days AFTER ovulation,
    // and ovulation has not happened yet, so we can only give a floor (+ a ceiling if we have cycle history).
    predictionPending=true;
    const floorE = Math.max(periodLength+7, personalLuteal); // earliest plausible from cycle start
    predictionEarliest = addISO(lastStart, floorE);
    // Never earlier than TODAY (2026-10-14, : "we push it two days in the morning before she
    // has had a chance to log — that is a mistake"). This used to be today+2, which made the
    // predicted start slide forward one day every morning from two days BEFORE the expected date:
    // the day before her period the calendar had already moved it, and on the expected day itself
    // it jumped two days ahead before she could log anything. The backtest scored it as a 100%
    // floor violation at a 1-day lead for a clockwork 28-day user. Now the expected day keeps its
    // date for the whole day; only once that day is over with no bleeding does the prediction move,
    // one day at a time (nextStart below is floored at today, so it reads "today" again).
    if(diff(t,predictionEarliest)<0) predictionEarliest=t;

    // ---- Change 2 (§ variance-aware ceiling): narrow predictionLatest ONLY for a user the
    // engine already independently classifies as regular, and ONLY when the tighter bound does
    // not exclude a cycle length the user has actually had (a real interval still in rawIntervals).
    let ceilDays = Math.max(maxCycle, floorE+7); // existing conservative ceiling (raw historical max)
    // recent.length>=4 is intentionally ONE sample stricter than the existing regularity threshold
    // (which uses >=3), because this narrows real prediction math rather than just a display label.
    if(rawIntervals.length>=1 && recent.length>=4 && !isHighlyIrregular){
      const rMean=recent.reduce((a,b)=>a+b,0)/recent.length;
      const rStd=Math.sqrt(recent.reduce((a,b)=>a+(b-rMean)**2,0)/recent.length);
      if(rStd<=2){ // same threshold that yields regularity==='regular'
        // Split conformal (2026-09-06, replaces the old flat x1.15 multiplier): nonconformity score
        // per past interval = |actual interval - rMean|, i.e. exactly how wrong the same "predict
        // the mean" point estimate this ceiling narrows around would have been on her own history.
        // Drawn from `filtered` (the FULL IQR-filtered interval history), not `recent` (capped at the
        // last 6 for the regularity check above) — `recent` alone can never reach
        // CONFORMAL_MIN_RESIDUALS, which would make this branch permanently unreachable for every
        // user. With >=CONFORMAL_MIN_RESIDUALS samples the empirical quantile IS the half-width, at
        // CONFORMAL_TARGET_COVERAGE marginal coverage; below that, fall back to the pre-existing
        // x1.15 formula byte-for-byte (the 2026-09-04 engine modernisation review's own stated fallback rule).
        const residuals=filtered.map(v=>Math.abs(v-rMean));
        const q = residuals.length>=CONFORMAL_MIN_RESIDUALS ? conformalQuantile(residuals, CONFORMAL_TARGET_COVERAGE) : null;
        const tightDays = q!=null ? Math.max(Math.round(rMean+q), floorE+7)
                                   : Math.max(Math.round(rMean*1.15), floorE+7);
        // Only ever narrow, and never below an interval the engine doesn't already treat as a
        // statistical outlier. The floor is the IQR-FILTERED max, not the raw max: a real-but-
        // unusual cycle already excluded by iqr() (e.g. one 50-day among eight 27–29s) may be
        // dropped from the ceiling, but a long-yet-non-outlier cycle that survived the filter
        // must not be. When rawIntervals.length<4, iqr() returns the array unfiltered, so
        // max(filtered)===maxCycle and this correctly cannot fire for low-sample users.
        const filteredMax=Math.max(...filtered);
        if(tightDays < ceilDays && tightDays >= filteredMax) ceilDays=tightDays;
      }
    }
    predictionLatest   = rawIntervals.length>=1 ? addISO(lastStart, ceilDays) : null; // null = open-ended until ovulation

    // ---- Change 1 (§2): LH-surge (+ mucus corroboration) tightening of the FLOOR. Only ever
    // raises predictionEarliest; never moves predictionLatest. Degrades to a no-op without LH data.
    // NOTE: we gate on a locally-scoped `priorFalseWaves`, NOT the shipped `falseWaves` field.
    // The shipped field counts a 0–3-day-old surge as "false" merely because its 7-day verification
    // window hasn't elapsed yet (data doesn't exist, not a confirmed failure) — using it here would
    // make the fresh trigger surge disqualify its own tightening. `priorFalseWaves` only counts
    // already-resolved surges earlier this cycle, excluding the candidate. The `falseWaves` output
    // field is left untouched (its definition/behaviour are documented and rendered elsewhere).
    // Exclude the WHOLE current surge event, not just the single lastSurgeDate day: an LH surge
    // commonly reads positive on 2–3 consecutive days, so excluding only the exact last day would
    // leave the earlier days of the SAME event in the loop and (since no shift is confirmed yet in
    // this pending branch) miscount them as distinct false waves. The 5-day buffer is a judgment
    // call loosely grounded in "LH surges resolve within ~24–48h" — not a literature-pinned number.
    let priorFalseWaves=0;
    // Guarded on lastSurgeDate!=null: with no LH logged there is no candidate surge (Change 1
    // can't fire anyway), and diff(sd,null) would crash. Keeps no-LH users on identical behaviour.
    if(!contraception && lastSurgeDate!=null) for(let i=0;i<cycleDay;i++){
      const sd=addISO(lastStart,i);
      if(diff(sd,lastSurgeDate)<5) continue;      // part of (or too close to) the current candidate surge event
      const dd=days[sd]; if(!dd) continue;
      if((dd.lh==='peak'||dd.lh==='positive') && diff(sd,t)>=7){ // only surges whose 7-day window fully elapsed
        const sh=detectThermalShift(days, sd, addISO(sd,7));
        if(!sh) priorFalseWaves++;
      }
    }
    if(!contraception && !isHighlyIrregular && lastSurgeDate!=null && priorFalseWaves===0 && diff(lastSurgeDate,t)>=0 && diff(lastSurgeDate,t)<=3){
      // Split conformal (2026-09-06, replaces the old lutealSD*1.5 buffer): nonconformity score per
      // confirmed-shift cycle = |observed luteal length - personalLuteal|, the exact point estimate
      // this floor is built from. With >=CONFORMAL_MIN_RESIDUALS observations the empirical quantile
      // IS the buffer, at CONFORMAL_TARGET_COVERAGE; below that (the common case — confirmed shifts
      // are comparatively rare), fall back to lutealSD()'s literature-blended SD*1.5 byte-for-byte.
      const lutealResiduals=lutealObs.map(v=>Math.abs(v-personalLuteal));
      const conformalBuffer = lutealResiduals.length>=CONFORMAL_MIN_RESIDUALS
        ? conformalQuantile(lutealResiduals, CONFORMAL_TARGET_COVERAGE) : null;
      const buffer = conformalBuffer!=null ? Math.ceil(conformalBuffer)
                                            : Math.ceil(lutealSD(lutealObs, cycleLength)*1.5); // ~1.5 SD of coverage for the floor
      const estOvulation=addISO(lastSurgeDate,1);
      const tightEarliest=addISO(estOvulation, personalLuteal-buffer);
      predictionEarliest=laterISO(predictionEarliest, tightEarliest);        // raise floor only
      if(predictionLatest!=null) predictionEarliest=earlierISO(predictionEarliest, addISO(predictionLatest,-2)); // don't crowd ceiling
      // mucus corroborates (metadata only) when peak mucus agrees within ±2 days of the surge —
      // it never changes the date math, only the label.
      pendingTightenedBy = (peakMucusDate!=null && Math.abs(diff(peakMucusDate,lastSurgeDate))<=2) ? 'lh-surge+mucus' : 'lh-surge';
    }

    // soft estimate purely so the dial keeps working; the UI labels it as an estimate.
    // FIX (2026-07-11): this used to be Math.round((minCycle+maxCycle)/2) when predictionLatest
    // was set — but minCycle/maxCycle come from the RAW, unfiltered rawIntervals (not the
    // IQR-outlier-filtered `filtered`/`recent` arrays cycleLength is built from), so a single
    // unusually long past cycle could pull this "soft estimate" days away from what every other
    // prediction surface in the app shows (the Calendar's colored period/PMS dots and the Insights
    // track bar both derive their positions from `cycleLength` directly). Anchoring to cycleLength
    // here keeps this single soft-estimate date consistent with those, instead of drifting off on
    // its own outlier-sensitive math. Still floored at predictionEarliest via laterISO so it can
    // never promise an impossibly early date the floor logic above already ruled out.
    // Floored at today explicitly, not only via predictionEarliest: the LH step above can LOWER the
    // floor (earlierISO against the ceiling). On the expected day this is today; on each later day
    // with no bleeding it is that day — the one-day-per-night move.
    nextStart = laterISO(laterISO(addISO(lastStart, cycleLength), predictionEarliest), t);

    // Window-inversion guard (found 2026-07-22, pre-existing, unrelated to the firstHigh anchor
    // fix above — reproduced identically whether personalLuteal defaults to 12 or 14). Root cause:
    // the "never earlier than today" safety clamp on predictionEarliest (above; today+2 until
    // 2026-10-14) can push the
    // floor PAST an already-computed ceiling for a user with thin history and short logged cycles
    // (predictionLatest is computed independently, from floorE/maxCycle, with no knowledge of the
    // clamp). Change 1's own LH-tightening step already guards against ITS adjustment crowding the
    // ceiling (`earlierISO(predictionEarliest, addISO(predictionLatest,-2))` above) — but that only
    // covers Change 1's own raise, not this earlier clamp. Placed here, after every earliest/latest
    // adjustment in this branch has run, as a single final invariant rather than patching each
    // heuristic individually. Collapses to a same-day window rather than leaving the app able to
    // tell a user "not before day 19, but also not after day 17."
    if(predictionLatest!=null && predictionLatest<predictionEarliest) predictionLatest=predictionEarliest;
  }

  const daysToNext=diff(t,nextStart);
  // avgLuteal: the displayed/reported luteal-phase length (Insights' PMS-window sub-label and
  // stat tile). Split 2026-07-23 to use personalLutealClassification (floor 6) rather than the
  // prediction-clamped personalLuteal (floor 9) — a user with a genuinely short measured luteal
  // phase should see their real (floor-6) number here, not one silently rounded up to 9. See
  // classificationLuteal's comment above.
  const avgLuteal=personalLutealClassification;
  // ov: TRUE-ovulation estimate. When confirmed, it's the detector's own ovulationDate (firstHigh-1).
  // When NOT confirmed, we place it by counting back from the predicted menses using the
  // OVULATION->menses interval (POP_LUTEAL_CALENDAR=14, LH-anchored), NOT personalLuteal/12 — 12 is
  // the firstHigh->menses interval and would put the ovulation marker ~2 days late, past the fertile
  // window it belongs in. Note personalLuteal is deliberately NOT used even for a personalized user
  // here: their personal median is still firstHigh-anchored, so it's the wrong convention for
  // placing TRUE ovulation from a menses date. See POP_LUTEAL_CALENDAR's definition.
  //
  // FERTILE_WINDOW_LOOKBACK_DAYS (fixed 2026-09-06, index task 9): the detector's `firstHigh-1` anchor (above) assumes the BBT rise lags TRUE
  // ovulation by exactly one day. The literature ("BBT does not clearly change until 1-2 days after
  // ovulation"; charts "retrospectively confirm ovulation 2 or 3 days after its occurrence") says
  // 1-3 days — and POP_LUTEAL_CALENDAR's own derivation two screens up already assumes a 2-day lag
  // ("firstHigh->menses 11.8 + ~2 lag ~= ovulation->menses 14"). So the confirmed-shift anchor and
  // the calendar-only anchor disagreed with each other on this exact question: one built on a 1-day
  // lag, the other on 2. Not fixed by re-deriving the anchor itself (that would touch `firstHigh-1`
  // everywhere it's read — classification, prediction, LH windowing — a much larger blast radius for
  // an unvalidated single-user correction). Fixed the cheaper, conservative-only way the research doc
  // itself recommends: widen the FERTILE WINDOW's lookback from `ov-5` to `ov-6`, so the displayed
  // window still covers Wilcox's true fertile days at the engine's OWN already-assumed 2-day lag
  // (POP_LUTEAL_CALENDAR's 14 = 11.8 + ~2), rather than only at a 1-day lag as before. This does NOT
  // fully close the gap at a 3-day lag (residual 1-day miss on the earliest fertile day) — recorded
  // honestly, not silently, in the constants provenance record's entry for this constant. The
  // anchor value (`firstHigh-1`) and `ov` above are UNCHANGED; only the window's lookback widened.
  const FERTILE_WINDOW_LOOKBACK_DAYS = 6; // was a bare 5 (=Wilcox's 5-day pre-ovulatory window with
  // no lag margin); widened by 1 to absorb POP_LUTEAL_CALENDAR's own assumed ~2-day firstHigh lag.
  // Sweep knob: fertileWindowLookbackDays (scripts/param-sweep.cjs).
  const ov = confirmedOvulation || addISO(nextStart, -POP_LUTEAL_CALENDAR);
  // PMS_DAYS_ACOG (fixed 2026-09-06):
  // pmsDays used to be `min(7,max(3,round(cycleLength*0.15)))` — proportional to TOTAL cycle
  // length. That anchors the wrong phase: cycle-length variation is absorbed almost entirely by
  // the FOLLICULAR phase (this file's own POP_LUTEAL_DEFAULT=12 and personalLuteal/
  // personalLutealClassification show the luteal phase is close to constant across users), so the
  // old formula gave a LONG-cycle user (long follicular, ordinary luteal) an inflated PMS window
  // and a SHORT-cycle user a truncated one — for the modal 28-day cycle it painted 4 days where
  // ACOG's own criterion (Practice Bulletin 15: >=1 symptom in "the 5 days before menses", fixed,
  // independent of cycle length) says 5. `premWindowFor()` below already anchors the equivalent
  // RETROSPECTIVE premenstrual window (DRSP/symptomPatterns) on measured/personal luteal length —
  // considered reusing it here, but it is built around a classified PAST bleed episode
  // (measured shift -> personal estimate -> cold-start fallback), and `pmsDays` anchors a
  // PREDICTED FUTURE date (`nextStart`) that has no classified episode to anchor from; adapting it
  // would be a parallel re-implementation, not a genuine reuse. `pmsDays` is also purely a display
  // band — the calendar's PMS tint and phase='pms', not a clinical determination (see the
  // daysToNext<=pmsDays comment below) — which is exactly the case the research doc's own verdict
  // says a flat ACOG fix is the right-sized answer for. Citation, not a hand-tuned value — like
  // PBAC_WEIGHTS, deliberately NOT a `scripts/param-sweep.cjs` knob.
  const PMS_DAYS_ACOG = 5;
  const pmsDays = PMS_DAYS_ACOG;
  const pmsStart = addISO(nextStart, -pmsDays);

  // fertile window for the gauge. Lookback is FERTILE_WINDOW_LOOKBACK_DAYS (=6, see its own comment
  // above `ov`) in BOTH the confirmed and calendar-only branches, so the two stay in agreement with
  // each other the same way `ov`/POP_LUTEAL_CALENDAR already do — a fix that widened only one branch
  // would silently reopen the exact "two constants, two lags" inconsistency this fix closes.
  // The calendar-only window as day OFFSETS from a cycle's start (2026-09-24), returned below as
  // `calendarFertileOffsets` so forecast.js can paint FUTURE cycles — which analyze() never sees —
  // with this function's own arithmetic instead of a second copy of POP_LUTEAL_CALENDAR and
  // FERTILE_WINDOW_LOOKBACK_DAYS. Its copy had already drifted (a 5-day lookback after this one
  // moved to 6), and it painted the current cycle from lastStart+cycleLength rather than from the
  // window computed here, so the grid disagreed with the headline and phase card beside it.
  // No floor but the cycle's own first day (offset 0), since 2026-12-05 (worklist item 2a). It used to be
  // Math.max(7,…)/Math.max(9,…) — cycle day 8, the Standard Days Method's start, which that method uses
  // only for 26–32-day cycles; applied to every length it put a short cycle's whole window AFTER the
  // estimated ovulation (18 days: days 8–10 against ovulation on day 5). The floor had no comment or
  // source since the initial commit (the constants provenance record). Below ~21 days the window
  // now opens during the period, which is true: sex during a short cycle's period can cause pregnancy.
  // CONSERVATIVE mode (2026-12-05, worklist item 2b + addendum) uses the classic calendar rule instead:
  // start = shortest − 19, end = longest − 11 (cycle days) over her last six FILTERED intervals (`recent`;
  // the raw history holds bleed-to-bleed splits that would collapse the start to day 1). Every calendar
  // rule (Knaus-Ogino, Mayo, MSD) reads the shortest and longest cycles, not the average; the average
  // missed early fertile days in ~4 of 10 irregular cycles and could close before ovulation
  // (the constants provenance record). The end is capped at the day before the predicted period,
  // so a long outlier never paints the window over the next period. `estimate` keeps the average.
  const fertileWindowMode=fertileWindowModeFor({trackingGoal, intents, missedDoseActive, emergencyContraceptionActive});
  const calendarFertileOffsets = (fertileWindowMode==='conservative' && recent.length)
    ? {from:Math.max(0,Math.min(...recent)-20), to:Math.max(0,Math.min(Math.max(...recent)-12, cycleLength-1))}
    : {from:Math.max(0,cycleLength-POP_LUTEAL_CALENDAR-FERTILE_WINDOW_LOOKBACK_DAYS), to:Math.max(0,cycleLength-POP_LUTEAL_CALENDAR+1)};
  let fertileStart, fertileEnd;
  if(ovulationConfirmed){ fertileStart=addISO(confirmedOvulation,-FERTILE_WINDOW_LOOKBACK_DAYS); fertileEnd=addISO(confirmedOvulation,1); }
  // A sign (first non-dry mucus / positive LH) may only open the window EARLIER than the calendar
  // rule, never later (2026-12-05): Sensiplan ends the pre-ovulatory infertile phase at the calendar
  // rule OR the first mucus, WHICHEVER COMES FIRST — a "dry" day past the calendar start is not
  // evidence of infertility. Replacing the calendar start gave a sign-logging user a LATER start than
  // one who logged nothing, in `prevent` too. ENGINE_SCIENCE_EXPLAINER.md has the start/close rules.
  else if(windowOpenDate){ fertileStart=earlierISO(windowOpenDate, addISO(lastStart,calendarFertileOffsets.from)); fertileEnd=addISO(t,1); }
  else { fertileStart=addISO(lastStart,calendarFertileOffsets.from); fertileEnd=addISO(lastStart,calendarFertileOffsets.to); } // was a bare `14-5` literal pair; same POP_LUTEAL_CALENDAR value, lookback now the named, widened constant so ov (above) and this window agree

  // phase
  // Order matters: the calendar grid (Calendar.jsx) colors a day "PMS" using pure date
  // arithmetic — is it within pmsDays of the (predicted) nextStart? — with no dependency on
  // whether ovulation was confirmed this cycle. Previously the `!ovulationConfirmed` branch
  // was checked BEFORE the `daysToNext<=pmsDays` branch, so any user without a confirmed
  // thermal shift (extremely common for the irregular/PCOS audience this app targets) got
  // phase='follicular' even while sitting inside the calendar's own PMS-colored window —
  // the calendar said PMS, the phase-note card below it said "follicular". Checking the PMS
  // window first (right after menstrual) makes the two agree: "near predicted next period"
  // reads as PMS regardless of confirmation status, and only days that are neither
  // menstrual nor near the next period fall through to the ovulation-confirmation-dependent
  // follicular/ovulation/luteal branches below.
  //
  // STILL-BLEEDING OVERRIDE (added 2026-08-21, from a real report). `periodLength` is a weighted
  // average of her PAST periods, so the moment a real period outruns that average by one day
  // (cycleDay 5 against a periodLength of 4) this chain fell straight through to 'pms' /
  // 'follicular' / 'luteal' while she was actively logging medium flow. Every phase-keyed surface
  // followed it: the phase chip and PHASE_EXPLANATIONS, MICRO_INSIGHTS, feed.js's phase tips and
  // its PMS alert, and SHARE_MESSAGES — whose partner text told her partner she was "energetic and
  // open, a good time to tackle something important" on day 5 of her period.
  // Keyed on the CLASSIFIED bleed episode, deliberately NOT on `days[t].flow`: mid-cycle spotting
  // is an episode classified 'spotting' (as is postpartum lochia, reclassified above) and must not
  // claim the menstrual phase, while the episode's own one-day gap tolerance keeps a single
  // unlogged day mid-period from ending the phase. It only ever ADDS menstrual days that are
  // genuinely bleeding — with nothing logged today, `t` is past the episode's end and the original
  // cycleDay<=periodLength test decides exactly as before.
  const bleedingTodayIsPeriod=bleedEpisodes.some(e=>e.classification==='period'&&t>=e.start&&t<=e.end);
  let phase;
  if(cycleDay<=periodLength||bleedingTodayIsPeriod) phase='menstrual';
  else if(daysToNext<=pmsDays) phase='pms';
  else if(!ovulationConfirmed) phase='follicular';            // extended/awaiting ovulation — honest for anovulatory waits
  else if(t>=fertileStart && t<=fertileEnd) phase='ovulation';
  else phase='luteal';

  // regularity — reuses regularityStd computed/hoisted up near the cycle-length check.
  // NOTE: this grade is a deliberately DIFFERENT statistic from the two isHighlyIrregular
  // triggers, not a duplicate. It grades cycle-to-cycle variability by STANDARD DEVIATION (a smooth
  // "how consistent, on average" summary, nice for a stat tile), whereas isHighlyIrregular now uses
  // (a) the cycle-length BAND and (b) FIGO's longest-minus-shortest RANGE — both clinically-cited
  // pass/fail thresholds. std and range can legitimately disagree: a user can read 'fairlyRegular'
  // (std≤4, mostly consistent) here while isHighlyIrregular=true because one outlier cycle pushed
  // the RANGE past 7 — or a steady 40-day cycle can be low-std/low-range here yet flagged for
  // sitting outside the 24-38 band. Both combinations look contradictory at a glance but are correct;
  // don't "fix" them by coupling the display std to the clinical triggers without re-reading this.
  //
  // ENUM, NOT A DISPLAY STRING (changed 2026-08-23 — do not revert). This used to be one of four
  // Persian labels ('نامشخص'/'منظم'/'نسبتاً منظم'/'نامنظم') and `Insights.jsx` compared against
  // 'نامنظم' directly to pick which cycle-trend sentence to show. That made a *rendered Persian
  // label* load-bearing for control flow inside a module whose whole contract is purity, so the
  // trend copy would have silently taken the wrong branch the moment a second locale existed.
  // The four Persian strings now live in `content.jsx`'s REGULARITY_LABELS and are applied at
  // render. Safe to change with no migration because this field is never persisted: it is absent
  // from storage, from both backup payloads, from `sw.js`, and from the widget snapshot.
  // `analyze.test.js`'s "regularity is a locale-free enum" vector is the tripwire.
  let regularity='unknown';
  if(regularityStd!=null){
    regularity=regularityStd<=2?'regular':regularityStd<=4?'fairlyRegular':'irregular';
  }
  // Never "regular" beyond the medical limit (E1), nor with a cycle over 90 days in the record (E5).
  if(repeatedOutliers || realLongCycles.length) regularity='irregular';
  else if(exceedsVariabilityLimit && regularity==='regular') regularity='fairlyRegular';

  // FIX 4: honest confidence — high ONLY inside a confirmed luteal window; low while ovulation is pending for irregular users
  //
  // unconditionalCap/conditionalCapGroup split (added 2026-08-02, for missedDoseActive): normally
  // `contraception===true` caps with NO override — a shift shouldn't be occurring at all under an
  // intact method. missedDoseActive is the one case where `contraception` is true but that
  // assumption doesn't hold (she may have actually ovulated because of the gap), so it needs to
  // fall into the SAME conditional group as justStoppedContraception instead of the unconditional
  // one, without changing plain contraceptionActive's existing (correct) unconditional behavior.
  const unconditionalCap = (contraception && !missedDoseActive) || pregnantActive;
  const conditionalCapGroup = postpartumActive || justStoppedContraception || emergencyContraceptionActive || missedDoseActive;
  let confidence;
  if(unconditionalCap || (conditionalCapGroup && !ovulationConfirmed)){
    // postpartumActive added 2026-07-30: same cap/reasoning as contraception (calendar-only
    // fallback, no trustworthy ovulation signal) — but ONLY while no shift is confirmed. A REAL
    // confirmed thermal shift during the postpartum window is trustworthy signal (unlike under
    // hormonal contraception, where a shift shouldn't be occurring at all) and is the honest,
    // fastest way to notice cycling has resumed — so it deliberately falls through to the
    // ovulationConfirmed branch below instead of being capped here.
    // justStoppedContraception added 2026-08-02: same exception as postpartumActive, for the same
    // reason — catching a resumed shift fast is the entire point of the recalibration window, so a
    // real confirmed one must win rather than being capped.
    // emergencyContraceptionActive/missedDoseActive added 2026-08-02: same exception again — both
    // exist specifically to stay honest about resumed-ovulation UNCERTAINTY, so a real confirmed
    // shift (which resolves that uncertainty outright) must win here too, same as the two above.
    // pregnantActive added 2026-08-01: deliberately has NO such exception — unlike postpartum, a
    // "confirmed shift" during a known pregnancy is just the pregnancy's own sustained temperature,
    // not a sign of resumed cycling, so it must never be allowed to override this cap.
    confidence = 50;                               // calendar-only fallback; capped — no ovulation signal under HC
  } else if(ovulationConfirmed){
    // graded by signal strength (Step 6): a marginal shift resolved via a Sensiplan exception is not high-confidence
    confidence = shiftStrength==='clear' ? (lutealObs.length>=1 ? 92 : 86) : 74;
    // mucusCorroboratesShift (task 13, see its own computation/comment above): nudges within the
    // SAME tier ceilings already set on the line above — it never invents a new highest achievable
    // value. null (no eggwhite mucus logged this cycle) leaves confidence untouched, so a user who
    // doesn't log mucus is byte-identical to before this change.
    if(mucusCorroboratesShift===true){
      confidence = shiftStrength==='clear'
        ? Math.min(92, confidence+MUCUS_CORROBORATION_CONFIDENCE_BOOST_CLEAR)
        : Math.min(86, confidence+MUCUS_CORROBORATION_CONFIDENCE_BOOST_WEAK);
    } else if(mucusCorroboratesShift===false){
      confidence = Math.max(60, confidence-MUCUS_DISAGREEMENT_CONFIDENCE_PENALTY);
    }
  } else if(isHighlyIrregular || unusuallyLongCycle){
    // unusuallyLongCycle joined this branch 2026-08-03 (see the real-data backtest's "long-gap
    // confidence" finding): it was already computed above (cycleDay > maxCycle + buffer, no
    // confirmed ovulation) but never reached confidence, so a currently-overrunning cycle got the
    // SAME high, history-length-based confidence as a routine one — observed directly on a real
    // backup (confidence 80% while 657 days into a cycle whose own historical max was 47).
    // Deliberately does NOT set isHighlyIrregular/irregularityReasons itself, and does not require
    // isHighlyIrregular to already be true — the two are independent signals (a regular user can
    // still be currently overrunning) and this only lowers the CONFIDENCE for the live moment, not
    // the standing regularity label, which stays evidence-based per that same doc's correction: a
    // long overrun is real-time signal about *right now*, whereas the historical irregularity label
    // is about the pattern across many cycles and shouldn't move on a single live data point.
    //
    // Values raised 2026-08-03 (40->50, 25->40; see the real-data backtest's calibration
    // correction) — the OLD 40/25 floor was measured (after fixing a separate lead-mixing bug in
    // backtest()'s calibration table) to realize 93-100% hit-rate on n=230 real cycles across three
    // users, a severe underclaim, not a marginal one. Raised, not fully closed to 90+: this branch
    // must stay the lowest tier (below the 60 floor of every other bucket below), and n=230 cycles
    // still comes from only 3 real users who kept logging long enough to have a backup at all —
    // moving further risks fitting to survivors rather than the true population of irregular/
    // long-gap users.
    //
    // 🔴 THAT JUSTIFICATION IS WITHDRAWN; THE VALUES ARE KEPT (decision D5, 2026-09-07). The
    // "93-100% hit-rate, a severe underclaim" evidence was measured on `realizedHitRate`, which
    // scores the period against a window the engine widened at the same moment it lowered this very
    // number — see backtest()'s calibration block for why that is circular. On the width-independent
    // measure added by D5 the picture is different and, in one place, reversed:
    //   - the PCOS-like cohort claims 40% and lands within +/-3 days 42% of the time. This branch is
    //     ALREADY well calibrated, and the "severe underclaim" was the 12-day window doing the work.
    //   - the 75-100% band on the irregular cohort claims 80%, scores 100% on its own window, and
    //     lands within +/-3 days only 33% of the time (median error 5 d). The one real calibration
    //     problem is at the TOP, which is the opposite of what the raise was reasoning about.
    // So the number here survives its own justification: 40 is close to right, but not for the
    // reason recorded above, and NOT because 25 was measured to underclaim. Deliberately NOT
    // reverted to 25/40 either — the corrected metric says 40 is the better value, and reverting on
    // withdrawn evidence is the same error in the other direction. The top-band finding is n=6 on
    // SYNTHETIC cohorts and is recorded as an open item, not acted on: retuning on synthetic data
    // is the identical mistake one level down (decision D5, 2026-09-07).
    confidence = ovulationStatus==='pending' ? 50 : 40; // we genuinely cannot predict the follicular length
  } else {
    confidence = recent.length>=6?80:recent.length>=4?70:recent.length>=2?60:45;
    if(recent.length>=3){
      // std>4 branch removed 2026-08-03 (was dead code, unreachable by construction): staying out
      // of the isHighlyIrregular branch above requires FIGO's range<=7 among these same `recent`
      // intervals, which caps the achievable standard deviation at 3.5 (proof: for a fixed range R
      // among n values, max std is R/2, the two-point extremal split) — so `std>4` could never be
      // true here. Documented in the engine scorecard before this fix; left in
      // place until now only because nobody had removed it. std>2 stays: 2 < std <= 3.5 is reachable.
      const mean=recent.reduce((a,b)=>a+b,0)/recent.length;
      const std=Math.sqrt(recent.reduce((a,b)=>a+(b-mean)**2,0)/recent.length);
      if(std>2) confidence=Math.max(45,confidence-10);
    }
  }
  // Change 1 (§3): pre-confirmation LH signal nudges confidence up, capped at 60 — deliberately
  // below the 74–92 reserved for an actual confirmed thermal shift.
  if(pendingTightenedBy) confidence = Math.min(60, confidence + 8);

  // A transition interval keeps its row with cycleLen null, and a non-period bleed with periodLen
  // null (2026-10-04): the doctor's range, the brief and the prolonged-bleeding question read only
  // real cycles and periods. Row 0 has no interval before it and is dropped, as before.
  const cycleHistory=starts.map((s,i)=>({start:s,periodLen:nonPeriodStarts.has(s)?null:(lens[i]||1),cycleLen:i>0&&!isTransitionInterval(i)?diff(starts[i-1],s):null})).slice(1).slice(-12);
  // `cycles` (2026-10-05, clinical fuzz): one row per start with ITS OWN cycle, the same exclusions
  // as cycleHistory, and nothing dropped. cycleHistory's shape (length of the cycle BEFORE each
  // start, first period dropped) was read as "one row per period" by the Insights 3-cycle summary
  // (a null length averaged as 0: "9 days") and the year brief (one period short). Any per-period
  // display reads this. cycleLen is null for the running cycle and for a transition interval;
  // periodLen is null for a non-period bleed; bleedOngoing marks a period still being logged.
  const cycles=starts.map((s,i)=>({
    start:s,
    periodLen:nonPeriodStarts.has(s)?null:(lens[i]||1),
    cycleLen:i<starts.length-1&&!isTransitionInterval(i+1)?diff(s,starts[i+1]):null,
    bleedOngoing:i===starts.length-1&&diff(addISO(s,(lens[i]||1)-1),t)<=1,
    // 2026-10-10, not rendered: null wherever cycleLen is null (running cycle, transition interval).
    ovulationEvidence:i<starts.length-1&&!isTransitionInterval(i+1)?ovulationEvidenceFor(days, s, starts[i+1]):null,
  }));

  // Cycle-length trend: compare the older half vs the newer half of observed intervals.
  let cycleTrend=null;
  // An unanswered skip-looking cycle stays out of the trend, as out of every other statistic
  // (2026-10-31): one forgotten period log (30, 30, 30, 30, 62) must not read as "lengthening"
  // while the question about that cycle is still open. Her "no" returns it here too.
  const unconfirmedEnds=new Set(unconfirmedSkippedCycles.map(c=>c.end));
  const trendInts=cycleHistory.filter(c=>!unconfirmedEnds.has(c.start)).map(c=>c.cycleLen).filter(Boolean);
  if(trendInts.length>=4){
    const half=Math.floor(trendInts.length/2);
    const older=trendInts.slice(0,half), newer=trendInts.slice(half);
    const om=older.reduce((a,b)=>a+b,0)/older.length, nm=newer.reduce((a,b)=>a+b,0)/newer.length;
    const delta=Math.round(nm-om);
    cycleTrend = { dir: delta<=-5?'shortening':delta>=5?'lengthening':'stable', delta, olderAvg:Math.round(om), newerAvg:Math.round(nm) };
  }

  // ---- symptom pattern detection (windowed, rate-based, ≥2 completed cycles) ----
  // Anchors strictly to REAL bleed-episode dates (never predicted/average cycle-day math).
  // For each completed cycle, compares a PREMENSTRUAL window against a mid-cycle baseline window,
  // as occurrence RATES. A symptom is only labelled once ≥2 completed cycles agree; a single
  // coincidence gets no label.
  //
  // Premenstrual-window anchoring — PER-USER PROSPECTIVE (rebuilt 2026-07-24, was a fixed
  // [start-7,start+1] slab). DRSP characterises each symptom's timing against THIS user's own
  // luteal phase, not a universal 7-day pre-onset window: a short-luteal user's PME clusters in a
  // ~9-day pre-onset span, a long-luteal user's in a ~15-day one, and a fixed 7 either misses the
  // early luteal days or bleeds mid-cycle days into "premenstrual." So the window START is now
  // anchored, in priority order:
  //   1. MEASURED — detectThermalShift on [prevStart..E.start] gives firstHigh (Sensiplan 1.hM),
  //      the real start of the luteal phase leading into THIS onset; premA = firstHigh. True
  //      per-cycle prospective timing, matched to what the same shift-detector anchors everywhere
  //      else in the engine (personalLuteal, the bleed classifier).
  //   2. PERSONAL — once ≥MIN_LUTEAL_OBS_FOR_PERSONALIZATION confirmed cycles exist but THIS cycle
  //      has no usable shift, fall back to the user's own luteal estimate
  //      (personalLutealClassification, the floor-6 classification clamp) as the window width.
  //   3. COLD-START — the old fixed 7 ONLY before any luteal signal exists at all.
  // premB stays start+1 (folds in the first 2 menses days — premenstrual exacerbation makes the
  // late-luteal and early-menses days one continuous pattern). Guard: never let the window cross
  // back past the previous period's end (a long personal/measured luteal must not eat prior menses).
  const periodEps=bleedEpisodes.filter(e=>e.classification==='period');
  const inWin=(iso,a,b)=>iso>=a&&iso<=b;
  const havePersonalLuteal=lutealObs.length>=MIN_LUTEAL_OBS_FOR_PERSONALIZATION;
  // premA/premB derivation, factored out so the DRSP span builder below (§5 of
  // DRSP_ITEM_LEVEL_SPEC.md) can reuse the IDENTICAL window this classifier uses — the spec
  // requires "keep premA verbatim... keep +1", and a second hand-copied version would be exactly
  // the kind of silent-divergence risk the addISO DST bug (AGENTS.md) already burned this codebase
  // on once. Behavior is unchanged from before this was extracted (same 3-tier priority, same
  // never-cross-prior-menses guard) — only the DRSP loop passes anything new (the day-10 clamp,
  // applied by ITS caller, not in here, so this shared window is untouched by the DRSP deviation).
  function premWindowFor(E, prev){
    const cycleShift=prev ? detectThermalShift(days, prev.start, E.start) : null;
    let premA;
    if(cycleShift && diff(cycleShift.firstHigh, E.start)>=1){
      premA=cycleShift.firstHigh;                                 // 1. measured luteal phase for this onset
    } else if(havePersonalLuteal){
      premA=addISO(E.start, -(Math.round(personalLutealClassification)-1)); // 2. personal luteal width
    } else {
      premA=addISO(E.start, -7);                                  // 3. cold-start fixed fallback
    }
    if(prev){ const lo=addISO(prev.end,1); if(diff(premA,lo)>0) premA=lo; } // never cross prior menses
    return { premA, premB: addISO(E.start,1) };                   // [premA .. start+1]
  }
  // ── THE ADHERENCE CONFOUND — measured, then FIXED 2026-09-05 (a deliberate product decision) ─────────────────
  //
  // Until today both densities divided by WINDOW LENGTH, which silently measures logging behaviour
  // as much as physiology: an unlogged day scored identically to a day she was present for and had
  // no symptom. Women open a period tracker far more around their period than mid-cycle, so a user
  // logging 8 of 9 premenstrual days and 3 of 13 baseline days, with the symptom on every day she
  // logged, scored prem 0.89 vs base 0.23 — a 3.9x "dominance" clearing a 1.3 threshold with
  // nothing about her body involved. Dividing by DAYS SHE ACTUALLY OBSERVED gives 1.0 vs 1.0:
  // correctly no signal.
  //
  // This is also why the planned cosinor rewrite (the 2026-09-04 engine modernisation review) was NOT
  // done. It fixes the three structural defects below, but it does not fix this, and on binary
  // presence data a regression over phase-unevenly-sampled points fits amplitude to the SAMPLING
  // pattern. Measured, 40 seeds x 6 cycles:
  //     truly cyclic symptom + uniform logging   median amplitude 0.150   (5-95%: 0.109 .. 0.214)
  //     NOT cyclic at all   + CYCLIC logging     median amplitude 0.122   (5-95%: 0.073 .. 0.170)
  // Overlapping ranges: no amplitude threshold separates a real pattern from a logging habit.
  //
  // ⚠️ THE DENOMINATOR HAS TO BE "ANY ENTRY", NOT "ANY SYMPTOM LOGGED" — the first attempt used the
  // latter and collapsed. For the commonest real user, who logs the SYMPTOM and little else, those
  // are the same set: density 1.0 everywhere, no signal for anyone. Counting any entry (a period day
  // carrying only `flow` is real evidence she was present and reported no symptom) keeps the
  // denominator independent of the thing being measured. See the loop below.
  //
  // WHAT THIS COSTS, STATED PLAINLY: a woman who never opens the app mid-cycle has ZERO baseline
  // observations, so there is no honest way to say a symptom is premenstrual FOR HER — "more common
  // before your period than at other times" is a comparison, and one side is missing. She now gets
  // an explicit `'insufficient'` verdict instead of a manufactured `'premenstrual'` one. That is not
  // the feature going quiet: `'insufficient'` carries its observation counts so the Insights card
  // can say "logged in 3 of 5 cycles — not enough to call it a pattern yet", which is both honest
  // and tells her exactly what would change the answer.
  // ── MID-CYCLE WINDOW (added 2026-11-23, a deliberate product decision) ──────────────────────────────────────
  // Without it a symptom that clusters mid-cycle had one place to go: the baseline window, where it
  // scored 'recurring' and she was told it is "not related to any phase of the cycle" — the
  // opposite of the truth. Measured on synthetic users (headache on the 5 days around a varying
  // ovulation day, 6 cycles, regular logging): 99% were told that. HerLife's app (decompiled
  // 2026-10-28) checks every phase; this borrows the IDEA, not code.
  //
  // RETROSPECTIVE and anchored on the NEXT REAL BLEED, never on a predicted or estimated ovulation:
  // the window is centred on next-start minus (luteal + 1), luteal being the same per-user value
  // the baseline guard below already uses (firstHigh-anchored, hence the +1 for ovulation), or
  // POP_LUTEAL_DEFAULT before she has one. Clipped to the baseline window; the rest of the
  // baseline is what it is compared against. The copy says "mid-cycle", never "ovulation".
  //
  // ⚠️ All three numbers are ❌ hand-chosen (the constants provenance record), measured only
  // on synthetic users. Deliberately STRICTER than the premenstrual verdict (1.3x, no hit floor):
  // splitting the baseline creates a new way for noise to win, and at 1.3x a symptom that is not
  // cyclic at all was labelled 'midcycle' for 7-21% of users; at 2x with >=3 symptom days, 0-7%.
  const SYMPTOM_PATTERN_MID_DOMINANCE=2;   // mid density must be >= 2x both the rest of the baseline and premenstrual
  const SYMPTOM_PATTERN_MID_MIN_HITS=3;    // symptom days inside the mid windows, pooled across cycles
  const SYMPTOM_PATTERN_MID_HALF_WIDTH=3;  // window = centre +-3 days (7 days); 4 and 5 measured no better
  // hot_flash keeps its two-verdict reading: hotFlashNote needs a POSITIVE 'recurring' (non-cyclic)
  // verdict, and a mid-cycle label would switch that note off — a perimenopause signal is not
  // worth trading for a timing label nobody has described for hot flashes.
  const SYMPTOMS_EXCLUDED_FROM_MIDCYCLE=new Set(['hot_flash']);
  const symCycleStats={}; // canonical id -> [{premHits, premObserved, baseHits, baseObserved, midHits, midObserved} per OBSERVABLE cycle]
  let completedCycles=0;  // cycles with both a bounding next-period AND a valid baseline window
  // Earliest date carrying any entry at all — the left edge of what this app could ever have seen.
  const loggedISOs=Object.keys(days).filter(k=>days[k]).sort();
  const firstLoggedISO=loggedISOs.length?loggedISOs[0]:null;
  for(let i=0;i<periodEps.length;i++){
    const E=periodEps[i], nx=periodEps[i+1];
    if(!nx) continue; // need the next real period to bound the cycle -> "completed cycle"
    const prev=periodEps[i-1];
    const { premA, premB } = premWindowFor(E, prev);
    // OBSERVABILITY (2026-09-05). premWindowFor returns the window BEFORE E's own onset, while the
    // baseline sits after it — deliberate, and matching C-PASS's "premenstrual week of one cycle +
    // postmenstrual week of the next". The consequence nobody had noticed: for the FIRST logged
    // period that premenstrual window predates all logged data, so it can only ever score zero —
    // yet the interval still counted as `present` whenever the symptom appeared in its baseline
    // window, which IS inside the data. Under the old unanimity rule that single unobservable
    // zero made the 'premenstrual' verdict permanently unreachable, however many textbook cycles
    // followed. Whether the classifier worked at all depended on whether she happened to log the
    // symptom mid-cycle during her very first cycle.
    //
    // Scoped to the PREMENSTRUAL half deliberately, and the first attempt got this wrong by
    // `continue`ing the whole interval. Only that window is unobservable; the baseline sits after
    // the onset and is ordinary data. Dropping the cycle outright threw away real mid-cycle
    // evidence — V24/V51/V51b/V161 caught it, because their hot flashes live in exactly that
    // baseline window. So an unobservable premenstrual window contributes NOTHING to the
    // premenstrual pool (not a zero, which is the bug) while its baseline still counts.
    const premObservable = !!firstLoggedISO && diff(firstLoggedISO, premA)>=0;
    // Baseline = strictly mid-cycle, and must END before the NEXT cycle's luteal phase begins, or a
    // luteal-anchored premenstrual window wider than 7 days would double-count its own days as the
    // prior cycle's baseline (the old fixed-7 window ended at nx.start-8, so it could never overlap;
    // the wider per-user window can). Guard the baseline tail by the same luteal width used above.
    const lutealGuard=havePersonalLuteal ? Math.round(personalLutealClassification) : 7; // 7 -> nx-8, old behaviour
    const baseA=addISO(E.end,4),    baseB=addISO(nx.start,-(lutealGuard+1)); // mid-cycle low-symptom span
    if(diff(baseA,baseB)<0) continue; // cycle too short to have a real baseline window
    completedCycles++;
    const premHit={}, baseHit={}, midHit={};
    const midCentre=(havePersonalLuteal ? Math.round(personalLutealClassification) : POP_LUTEAL_DEFAULT)+1;
    let midA=addISO(nx.start,-(midCentre+SYMPTOM_PATTERN_MID_HALF_WIDTH)), midB=addISO(nx.start,-(midCentre-SYMPTOM_PATTERN_MID_HALF_WIDTH));
    if(midA<baseA) midA=baseA;
    if(midB>baseB) midB=baseB; // a short cycle can leave midA>midB: no mid window that cycle
    // OBSERVED days — the attention proxy, and the denominator (see the block above the loop).
    // "Any entry at all", NOT "any symptom logged": a period day carrying only `flow` is real
    // evidence she was present and reported no symptom, and counting it is what keeps this
    // independent of the symptom being measured. The first attempt at this used days-with-a-symptom
    // and collapsed — for the commonest user, who logs the symptom and little else, that denominator
    // IS the numerator, giving density 1.0 in every window and no signal anywhere.
    let premObserved=0, baseObserved=0, midObserved=0;
    Object.entries(days).forEach(([iso,entry])=>{
      if(!entry) return;
      const inP=inWin(iso,premA,premB), inB=!inP&&inWin(iso,baseA,baseB);
      if(!inP&&!inB) return;
      // `_m` is stamped by toggleDay on every write, so an entry carrying nothing else is a day she
      // touched and then emptied — not attention, and counting it would quietly inflate a denominator.
      const inM=inB&&midA<=midB&&inWin(iso,midA,midB); // a SUBSET of the baseline, never of prem
      if(Object.keys(entry).some(k=>k!=='_m')){ if(inP) premObserved++; else baseObserved++; if(inM) midObserved++; }
      const raw=[...(entry.symptoms||[]),...(entry.pmsSymptoms||[]),...(entry.postSymptoms||[])];
      if(!raw.length) return;
      const seen=new Set();
      raw.forEach(r=>{ const id=canonSym(r); if(seen.has(id))return; seen.add(id);
        if(inP) premHit[id]=(premHit[id]||0)+1; else baseHit[id]=(baseHit[id]||0)+1;
        if(inM) midHit[id]=(midHit[id]||0)+1; });
    });
    // Hit COUNTS and OBSERVED-day counts are carried per cycle rather than a pre-divided density, so
    // the verdict below can pool across cycles (see its comment) instead of averaging per-cycle ratios.
    new Set([...Object.keys(premHit),...Object.keys(baseHit)]).forEach(id=>{
      (symCycleStats[id]=symCycleStats[id]||[]).push({
        premHits:premObservable?(premHit[id]||0):0, premObserved:premObservable?premObserved:0,
        baseHits:baseHit[id]||0, baseObserved, midHits:midHit[id]||0, midObserved,
      });
    });
  }
  // ── Verdict (rewritten 2026-09-05 — task 6, three demonstrated defects) ─────────────────────
  //
  // 1. UNANIMITY IS GONE. The old test was `premDominant.length === present.length`: every single
  //    observable cycle had to clear 1.3x, so one unrepresentative cycle vetoed the verdict and
  //    MORE EVIDENCE COULD NEVER OVERCOME IT. Demonstrated: a user logging bloating on 4
  //    premenstrual days plus 1 mid-cycle day, cycles 1-4 all passing at 5.78x dominance, cycle 0
  //    failing (the unobservable window above) -> verdict `null`. Same fixture at 8 cycles, 7
  //    passing -> still `null`. The classifier got WORSE with every cycle added, since each was
  //    another chance to veto. Now the densities are POOLED across observable cycles and the
  //    dominance test is applied once, to the pooled means — so evidence accumulates.
  //
  // 2. `baseMean > 0.12` IS GONE. It was the fall-through for a failed unanimity test, and it
  //    turned that failure into an actively WRONG label rather than silence. Measured: a symptom
  //    occurring at 3.47x premenstrual density was labelled 'recurring' — a verdict whose own
  //    comment reads "frequent in both windows -> not cycle-linked". The threshold was not choosing
  //    between a right answer and a wrong one; it was choosing between two failure modes.
  //    'recurring' now has to EARN its meaning: a substantial baseline density AND a prem/base
  //    ratio that is genuinely not dominant.
  //
  // 3. The unobservable first window is excluded upstream (see the observability guard).
  //
  // Tuned CONSERVATIVELY, a deliberate product decision: where the evidence is ambiguous this emits NOTHING rather
  // than a label. These verdicts drive a lock-screen push notification (the personalized PMS line),
  // the feed's "your symptoms seem to follow a pattern" card, an Insights card, the fast log's top
  // symptoms and hotFlashNote's POI branch (corrected 2026-11-24: they never drove the DRSP
  // auto-start, which is intents-only) — telling a woman a pattern exists when it does not
  // is the more expensive error here, and silence is a state this app already uses honestly
  // elsewhere (predictionPending, `lamLikelyEffective: null`).
  //
  // ⚠️ SWEEPABLE, AND NOT YET SWEPT AGAINST OUTCOMES. Four constants, all ❌ hand-chosen: nothing in
  // the literature expresses "premenstrual dominance" as a within-user presence-density ratio.
  // DOMINANCE keeps 1.3 only so this change is not two changes at once (the old value, applied to a
  // mean instead of unanimously) — do not read continuity as evidence.
  const SYMPTOM_PATTERN_MIN_CYCLES=2;        // unchanged: no single-cycle claims
  const SYMPTOM_PATTERN_DOMINANCE=1.3;       // unchanged VALUE, now applied to the pooled means
  // ── THE PREMENSTRUAL CLAIM NEEDS 2x (2026-11-23, product decision) ─────────────────────────────
  // 1.3 decides two things that were one until today: "is it NOT cycle-linked?" (below 1.3 ->
  // 'recurring' may fire) and "is it premenstrual?". Measured on synthetic users, 1.3 as the
  // premenstrual bar labelled a symptom that is not cyclic at all 'premenstrual' for 11-36% of users
  // (multi-day episodes included), and that label drives the personalized PMS push, the feed's
  // symptom-pattern card, the fast log's top symptoms and the Insights card. The claim now needs 2x; 1.3x-2x is 'insufficient' ("not enough to tell yet").
  // 'recurring' keeps its 1.3 boundary ON PURPOSE: raising DOMINANCE itself to 2 sends a real but
  // weaker premenstrual pattern (ratio 1.3-2) to 'recurring' = "not cycle-linked", and measured, that
  // raised wrong labels for such users from 27% to 49%. As split, no scenario got MORE wrong labels;
  // the cost is that weaker real patterns wait longer (6 cycles, 35% vs 12% of days: 72% -> 47%
  // labelled). A chance-based (Fisher) test was measured too and rejected: it rarely fires for a
  // woman who logs mid-cycle sparsely (real strong pattern, light logging: 55% -> 1%), and on top of
  // 2x it changed nothing. ❌ hand-chosen; the constants provenance record
  const SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM=2;
  const SYMPTOM_PATTERN_RECURRING_MIN_BASE=0.12; // unchanged VALUE, now a REQUIREMENT, not a fallback
  // Minimum OBSERVED days per window before a density means anything. Without it a single logged
  // baseline day carrying the symptom reads as a 100% baseline density — the small-denominator
  // hazard the observed-days denominator introduces and has to pay for. 2 is the direct analogue of
  // the MIN_CYCLES=2 gate above ("never claim anything from one observation"), deliberately not
  // higher: 3 would discard V24's real two-day mid-cycle cluster, and killing sparse-but-genuine
  // data is how a conservative guard turns into a broken feature.
  const SYMPTOM_PATTERN_MIN_OBSERVED=2;
  // 'midcycle': the mid windows against the REST of the baseline and against premenstrual, with the
  // same observed-days denominators and the same >=2-cycle / >=2-observed floors as everything else.
  const isMidcycle=(id,present,premMean)=>{
    if(SYMPTOMS_EXCLUDED_FROM_MIDCYCLE.has(id)) return false;
    const sum=k=>present.reduce((s,c)=>s+c[k],0);
    const midObs=sum('midObserved'), restObs=sum('baseObserved')-midObs;
    if(midObs<SYMPTOM_PATTERN_MIN_OBSERVED||restObs<SYMPTOM_PATTERN_MIN_OBSERVED) return false;
    const midHits=sum('midHits');
    if(midHits<SYMPTOM_PATTERN_MID_MIN_HITS) return false;
    if(present.filter(c=>c.midHits>0).length<SYMPTOM_PATTERN_MIN_CYCLES) return false;
    const midMean=midHits/midObs, restMean=(sum('baseHits')-midHits)/restObs;
    return midMean>=SYMPTOM_PATTERN_MID_DOMINANCE*Math.max(restMean,premMean);
  };
  const symptomPatterns=[];
  Object.entries(symCycleStats).forEach(([id,cyc])=>{
    if(SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER.has(id)) return; // e.g. ovulation_pain — silence is correct for it
    const present=cyc.filter(c=>c.premHits>0||c.baseHits>0);
    if(present.length<SYMPTOM_PATTERN_MIN_CYCLES) return;
    // POOLED across cycles, not a mean of per-cycle densities, and not gated per cycle either.
    // Gating each cycle on its own observation count would drop a partial cycle entirely — the same
    // "throw away the whole interval" error the observability guard above already made once. Pooling
    // weights every cycle by what it actually observed and lets five thin cycles add up to real
    // evidence, which per-cycle gating cannot.
    const sum=k=>present.reduce((s,c)=>s+c[k],0);
    const premObs=sum('premObserved'), baseObs=sum('baseObserved');
    const premCycles=present.filter(c=>c.premHits>0).length;
    // The honest third state. `'insufficient'` is NOT absence — it is emitted, carries its own
    // observation counts, and means "the comparison this verdict rests on has a missing side".
    // Overwhelmingly it is the woman who never opens the app mid-cycle: baseObs is 0, so there is
    // no baseline to be premenstrually dominant OVER. The old code scored those unobserved days as
    // confirmed absences and handed her a `'premenstrual'` verdict built from nothing.
    if(premObs<SYMPTOM_PATTERN_MIN_OBSERVED||baseObs<SYMPTOM_PATTERN_MIN_OBSERVED){
      symptomPatterns.push({id,pattern:'insufficient',cycles:present.length,premMean:null,baseMean:null,premObserved:premObs,baseObserved:baseObs});
      return;
    }
    const premMean=sum('premHits')/premObs, baseMean=sum('baseHits')/baseObs;
    // A conservative guard, and the reason one unusually heavy cycle cannot carry a verdict alone:
    // the symptom has to have actually appeared premenstrually in at least two of them.
    const dominant = premMean>0 && premMean >= SYMPTOM_PATTERN_DOMINANCE*baseMean;
    const premenstrualClaim = premMean>0 && premMean >= SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM*baseMean;
    if(premenstrualClaim && premCycles>=SYMPTOM_PATTERN_MIN_CYCLES){
      symptomPatterns.push({id,pattern:'premenstrual',cycles:present.length,premMean,baseMean,premObserved:premObs,baseObserved:baseObs});
    } else if(isMidcycle(id,present,premMean)){
      // Checked BEFORE 'recurring' because that is exactly the label it corrects; a premenstrual
      // verdict above is never touched.
      symptomPatterns.push({id,pattern:'midcycle',cycles:present.length,premMean,baseMean,premObserved:premObs,baseObserved:baseObs});
    } else if(!dominant && baseMean>=SYMPTOM_PATTERN_RECURRING_MIN_BASE){
      symptomPatterns.push({id,pattern:'recurring',cycles:present.length,premMean,baseMean,premObserved:premObs,baseObserved:baseObs}); // genuinely frequent in BOTH windows -> not cycle-linked
    } else {
      // includes 1.3x-2x: ahead premenstrually, but not by enough to claim it (see the 2x block above)
      // Observed enough, but the signal itself is ambiguous — same state, different reason.
      symptomPatterns.push({id,pattern:'insufficient',cycles:present.length,premMean,baseMean,premObserved:premObs,baseObserved:baseObs});
    }
  });
  // 'insufficient' must never outrank a real verdict in a list a consumer slices the head off.
  symptomPatterns.sort((a,b)=>{
    const rank=p=>p.pattern==='premenstrual'?0:p.pattern==='midcycle'?1:p.pattern==='recurring'?2:3;
    // Final tie-break by id, code-point order (2026-10-22): without it, exact ties kept the order in
    // which symptoms first appeared in the days OBJECT, i.e. the order she happened to log days in —
    // so the same history could rank differently after a restore, and the native ports (which walk
    // dates in order) could not reproduce it at all.
    return rank(a)-rank(b) || (b.cycles-a.cycles) || ((b.premMean||0)-(a.premMean||0)) || (a.id<b.id?-1:a.id>b.id?1:0);
  });
  // (the old two-way sort lived here; replaced above by the ranked sort, since a boolean
  //  premenstrual-or-not comparator cannot place a third verdict and would have left 'insufficient'
  //  interleaved with real ones in a list profileControls.js slices the head off.)

  // ---- DRSP / C-PASS item-level scoring (phase 4, DRSP_ITEM_LEVEL_SPEC.md §5-6) ----
  // A DRSP "perimenstrual span" needs only ONE bleed onset (§5) — unlike symptomPatterns above, it
  // does NOT need a bounding next period, so DRSP scoring becomes available slightly earlier than
  // the two-bucket verdict for the same user (a span can exist here while symptomPatterns is still
  // empty — expected and tested, not a bug). premA/premB reuse premWindowFor() VERBATIM — the exact
  // same luteal-anchored window symptomPatterns computes above (§5: "keep premA verbatim... keep
  // +1"). postA/postB are new: a fixed day 4-10 after onset, specifically to test C-PASS's
  // clearance criterion, which symptomPatterns' mid-cycle baseline was never built to answer.
  //
  // Per §2, this stops at descriptive per-item structure — no domain rollup, no criterion A/B, no
  // MRMD/PMDD. Aggregating drspItems into "N of M cycles" / doctor-prompt triggers is phase 5's job.
  let userMaxRatingEver=1; // C-PASS dimension 3's denominator: this user's own scale range across
  // ALL DRSP responses ever (§1) — a single scalar shared by every item/span below, not per-item.
  Object.values(days).forEach(entry=>{
    if(!entry||!entry.drsp) return;
    Object.values(entry.drsp).forEach(v=>{ if(typeof v==='number'&&v>userMaxRatingEver) userMaxRatingEver=v; });
  });
  const drspSpans=[];
  const drspItemSpans={}; // n -> [{onset, verdict, ...}] for adherent spans only
  DRSP_SCORED_NS.forEach(n=>{ drspItemSpans[n]=[]; });
  for(let i=0;i<periodEps.length;i++){
    const E=periodEps[i], prev=periodEps[i-1];
    const premWin=premWindowFor(E, prev);
    let premA=premWin.premA;
    const premB=premWin.premB;
    if(prev){
      // Overlap hazard (§5): a long measured/personal luteal phase can reach premA back before the
      // PREVIOUS onset's own postB (day 10) — the menses-crossing guard inside premWindowFor()
      // stops it reaching past prev.end, but prev.end+1 can still be inside prev's day-4-10 window.
      // Without this, the same day would feed both this span's premenstrual mean AND the prior
      // span's postmenstrual mean, inflating dimension 3 in exactly the long-luteal users the
      // luteal anchor was built for. This is DRSP-only — symptomPatterns' own baseline window is
      // untouched (premWindowFor()'s shared output is not mutated, only this local copy is).
      premA=laterISO(premA, addISO(prev.start,10));
    }
    const postA=addISO(E.start,3), postB=addISO(E.start,9); // day 4-10 after onset, 1-indexed
    const premLen=diff(premA,premB)+1, postLen=diff(postA,postB)+1; // postLen is always 7
    const premRequired=drspMinRatedDays(premLen), postRequired=drspMinRatedDays(postLen);

    const premByItem={}, postByItem={}; // canonical n -> [values] rated within this span
    let premCoreDays=0, postCoreDays=0; // days with >=1 core item rated — the span-level "rated" test
    Object.entries(days).forEach(([iso,entry])=>{
      if(!entry||!entry.drsp) return;
      const inP=inWin(iso,premA,premB), inQ=!inP&&inWin(iso,postA,postB);
      if(!inP&&!inQ) return;
      let hasCore=false;
      for(const k in entry.drsp){
        const n=Number(k), v=entry.drsp[k];
        if(DRSP_CORE_NS.has(n)) hasCore=true;
        (inP ? (premByItem[n]=premByItem[n]||[]) : (postByItem[n]=postByItem[n]||[])).push(v);
      }
      if(hasCore){ if(inP) premCoreDays++; else postCoreDays++; }
    });

    const adherent=premCoreDays>=premRequired && postCoreDays>=postRequired;
    drspSpans.push({ onset:E.start, premA, premB, postA, postB, adherent,
      premRatedDays:premCoreDays, postRatedDays:postCoreDays, premRequired, postRequired });
    if(!adherent) continue; // exclude the span entirely — do not partially score it (§6.4)

    DRSP_SCORED_NS.forEach(n=>{
      const premValues=premByItem[n]||[], postValues=postByItem[n]||[];
      // Per-item sufficiency (§6.4) — the mandatory guard. Dimensions 3 and 4 fail OPEN on missing
      // data (an empty postValues would make Math.max read as perfect clearance, and an absent
      // postMean would inflate the dimension-3 change). Never let that happen: gate BEFORE any
      // Math.max/mean is taken, exactly as the spec requires ("no sentinel defaults").
      if(premValues.length<premRequired || postValues.length<postRequired){
        // premRatedDays/postRatedDays/premRequired/postRequired (added for §12.3 groundwork,
        // DRSP_ITEM_LEVEL_SPEC.md — "coverage feedback that nudges fast-path users toward the
        // insufficient threshold") are purely descriptive of what was already computed above;
        // no new math, no change to the verdict itself. Lets a future UI answer "how many more
        // days until this item has enough data" without touching the sufficiency gate.
        drspItemSpans[n].push({ onset:E.start, verdict:'insufficient',
          premRatedDays:premValues.length, postRatedDays:postValues.length, premRequired, postRequired });
        return;
      }
      const premMax=Math.max(...premValues), postMax=Math.max(...postValues);
      const premMean=premValues.reduce((s,v)=>s+v,0)/premValues.length;
      const postMean=postValues.reduce((s,v)=>s+v,0)/postValues.length;
      const denom=userMaxRatingEver-1;
      // denom<=0 means NOTHING in this user's entire history was ever rated above 1 (userMaxRatingEver
      // starts at 1 and only rises) — which, since premValues/postValues are themselves part of that
      // same history, forces premMean===postMean===1 too whenever this branch is reached. So a raw
      // 0/0 division would already evaluate to NaN, and `NaN>=30` is already `false` in JS — this
      // guard is currently behaviorally inert (verified: mutating it away changes no test outcome).
      // Kept explicit anyway rather than relying on IEEE-754 NaN-comparison semantics for a clinical
      // pass/fail decision: if `userMaxRatingEver`'s scope ever changes (e.g. no longer spans the
      // item's own values), this stops being a coincidence and becomes load-bearing.
      const changePct=denom>0 ? (premMean-postMean)/denom*100 : -Infinity;
      const dims={
        severity: premMax>=4,        // dimension 1
        duration: premValues.filter(v=>v>=4).length>=2, // dimension 2
        change: changePct>=30,       // dimension 3
        clearance: postMax<=3,       // dimension 4
      };
      const pass=dims.severity&&dims.duration&&dims.change&&dims.clearance;
      // premRatedDays/postRatedDays (added for §12.3 groundwork, same reasoning as the
      // 'insufficient' branch above) — descriptive only, not read by any pass/fail/dims logic.
      drspItemSpans[n].push({ onset:E.start, verdict: pass?'pass':'fail', dims, premMean, postMean,
        premRatedDays:premValues.length, postRatedDays:postValues.length, premRequired, postRequired });
    });
  }
  const drspItems=[...DRSP_SCORED_NS].sort((a,b)=>a-b).map(n=>({ n, spans:drspItemSpans[n] }));

  // Hot-flash gentle note (Insights tab ONLY — never a Today banner or push). Hot flashes are
  // common premenstrually (benign) but, when they DON'T cluster premenstrually in a young person,
  // are a documented early sign of primary ovarian insufficiency worth a soft mention to a doctor.
  // Fire when hot_flash is logged across ≥2 completed cycles AND is not classified premenstrual,
  // captured via the classifier's own output plus the sparse-but-present case. Guard: only fire
  // with enough cycle-anchor data (≥1 luteal sample OR ≥3 completed cycles) so "not premenstrual"
  // is a real finding, not a data-quality artifact.
  //
  // Life-stage routing (FIXED 2026-07-30, was the 'general'-only REVISIT noted here previously):
  // non-cyclic hot flashes mean something different at 24 than at 47 — in the former they're a
  // possible-POI flag worth a doctor's attention, in the latter (perimenopause) they're expected
  // and not itself alarming, though still worth mentioning for symptom-management reasons. Routes
  // on the new `perimenopauseFlag` param (self-reported, see its own comment on `analyze`'s
  // signature above) — the detection logic itself is unchanged, only the label/copy differs
  // downstream (content.jsx / Insights.jsx). ❌ not a diagnosis either way — this is a label on the
  // SAME non-diagnostic note, not a new clinical claim.
  let hotFlashNote=null;
  // nonCyclicHotFlashPattern: pulled out of the hotFlashNote block below (2026-08-04, no behavior
  // change to hotFlashNote itself) so perimenopauseEarlySignal further down can reuse the SAME
  // underlying detection rather than re-deriving it — hotFlashNote's 'general'/'perimenopause'
  // split is just a copy-routing label on top of this one boolean, per perimenopauseFlag's own
  // param comment above `analyze`'s signature.
  let nonCyclicHotFlashPattern=false;
  {
    const hf=symCycleStats['hot_flash']||[];
    // Reads symCycleStats' entry shape, which changed on 2026-09-05 from pre-divided {prem, base}
    // densities to raw {premHits, premLen, baseHits, baseLen} counts so the verdict above can pool
    // across cycles. `c.prem>0` and `c.premHits>0` ask the identical question — "did it occur in
    // that window this cycle" — but the old field names silently read `undefined>0` === false,
    // which zeroed hfCycles and took hotFlashNote (and, through nonCyclicHotFlashPattern,
    // perimenopauseEarlySignal and clinicalCoOccurrence's hot-flash axis) permanently dark. Caught
    // by V24/V51/V51b/V89/V91/V161 — six vectors across four features, which is the argument for
    // having had them.
    const hfCycles=hf.filter(c=>c.premHits>0||c.baseHits>0).length;
    const enoughAnchor=lutealObs.length>=1 || completedCycles>=3;
    // 🔴 REQUIRES A POSITIVE 'recurring' VERDICT — it used to be `!hfPremenstrual`, and the
    // three-state verdict (2026-09-05) turned that into a live harm rather than a subtlety.
    //
    // `!premenstrual` conflates "we measured this and it is NOT cycle-linked" with "we have no
    // baseline observations and cannot tell" — and the second case is the COMMON one: a woman who
    // logs hot flashes before every period and never opens the app mid-cycle. Under the old test
    // she scored 'premenstrual' (from unobserved days counted as absences) and the note stayed
    // quiet by accident. Under an honest denominator she scores 'insufficient', `!premenstrual`
    // goes true, and this fires — telling a woman with textbook premenstrual hot flashes that she
    // may be perimenopausal, and routing her to POI-adjacent copy and a doctor question.
    //
    // Absence of evidence is not evidence of absence, and here the two point opposite ways. The
    // note is a claim about non-cyclicity, so it now needs the classifier to have actually found
    // non-cyclicity. Pinned by V183/V184.
    // The `2` below is an UNSOURCED JUDGMENT CALL — recorded once, here, rather than as a citation
    // chain: `spottingPatternNote` and `PERIMENOPAUSE_QUALIFYING_PAIRS` both used to say they
    // "borrow hotFlashNote's own >=2-cycle bar for consistency", which reads as three corroborating
    // sources when it is one undocumented number three places point at (corrected 2026-09-04,
    // research pass 6 of 2026-09-04 — note `PERIMENOPAUSE_QUALIFYING_PAIRS` was separately found
    // to in fact be independently sourced from STRAW+10, so that particular citation was accidental
    // corroboration, not evidence this `2` is sound). Treat this comment as the one place the
    // decision lives; other constants should say "same judgment call as hotFlashNote's `2`", not
    // "sourced from" or "consistent with" it.
    const hfRecurring=symptomPatterns.some(p=>p.id==='hot_flash'&&p.pattern==='recurring');
    nonCyclicHotFlashPattern = hfCycles>=2 && hfRecurring && enoughAnchor;
    if(nonCyclicHotFlashPattern) hotFlashNote = perimenopauseFlag ? 'perimenopause' : 'general';
  }

  // perimenopauseEarlySignal / perimenopauseLateSignal (added 2026-08-04) — the automatic STRAW+10
  // detection the param comment on perimenopauseFlag (top of file, ~line 159) explicitly deferred
  // on 2026-07-30: "automatic STRAW+10 detection is future work, gated on the postpartum/
  // post-contraceptive states existing first." Those states (postpartumActive, pregnantActive,
  // contraceptionActive, justStoppedContraception, emergencyContraceptionActive, missedDoseActive,
  // developmentallyNormal) all now exist, so the false-trigger risk that comment named is
  // resolvable — this is that follow-through, not a new idea. the design two explicit design calls:
  // (1) a COMPOUND signal (cycle-length pattern + symptom co-occurrence) instead of asking age at
  // onboarding — the app already collects both halves, so nothing new is asked of her; (2) the
  // late-transition (amenorrhea) marker must RECUR across 2 CONSECUTIVE qualifying cycles before
  // flagging, not fire on one occurrence — same "require a real run, not a single event" posture
  // developmentallyNormal/postpartumActive already use elsewhere in this file. Both signals are
  // gentle Insights/doctor-question nudges only (see hotFlashNote/spottingPatternNote precedent
  // just above/below) — NOT folded into isHighlyIrregular, confidence, or any prediction math, and
  // NOT a diagnosis either way. ⚠️ unvalidated at the individual-constant level, same footing as
  // CONTRACEPTION_RECAL — STRAW+10's thresholds (7d, 60d) are population/cohort criteria for
  // staging a group retrospectively, not validated single-user real-time detectors; see
  // docs/ENGINE_SCIENCE_EXPLAINER.md's entry for the honest caveat.
  const PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS=7; // STRAW+10 early-transition: persistent >=7d
  // difference between CONSECUTIVE cycle lengths (Harlow et al. 2012, STRAW+10 the ASRM-endorsed
  // 2012 revision — cited in this file's own perimenopauseFlag comment already).
  const PERIMENOPAUSE_AMENORRHEA_DAYS=60; // STRAW+10 late-transition: an interval of amenorrhea >=60d.
  const PERIMENOPAUSE_RECURRENCE_CYCLES=10; // ✅ SOURCED: STRAW+10, "recurrence within 10 cycles"
  const PERIMENOPAUSE_QUALIFYING_PAIRS=2; // recurrence bar for the early signal — ✅ SOURCED
  // (corrected 2026-09-04, research pass 4 of 2026-09-04): STRAW+10's own stage -2 definition
  // requires the >=7d consecutive-cycle-length difference to recur, "persistence... defined as
  // recurrence within 10 cycles of the first variable cycle" — 2 is exactly that recurrence bar,
  // not a borrowed judgment call. The actually-unsourced number is `recentRaw`'s own 6-interval
  // window just below: STRAW+10's own window for this recurrence is 10 cycles, not 6.
  //
  // Confounder gate: every state elsewhere in this file that already explains an irregular or long
  // gap via a DIFFERENT, already-modeled mechanism. Firing a perimenopause signal on top of one of
  // these would be a false attribution, not a real finding — variable withdrawal-bleed timing
  // (contraceptionActive), a genuinely resuming cycle after stopping (justStoppedContraception),
  // EC/missed-dose disruption, real postpartum/pregnancy amenorrhea (predictionsSuspended), or
  // expected post-menarche irregularity (developmentallyNormal) are all better, existing
  // explanations for the same raw pattern.
  const perimenopauseSignalSuppressed = contraceptionActive || justStoppedContraception ||
    emergencyContraceptionActive || missedDoseActive || predictionsSuspended || developmentallyNormal;

  let perimenopauseEarlySignal=false;
  {
    // rawIntervals is already contraception/postpartum-transition-clean (see its own construction
    // above) — no extra filtering needed here beyond the confounder gate on the CONCLUSION, the
    // same split isHighlyIrregular's irregularitySuppressed already uses (data stays, the
    // INTERPRETATION is what's suppressed).
    // STRAW+10's own window: the >=7-day difference between consecutive cycles recurs within 10 cycles (Harlow 2012).
    // It was 6 until 2026-12-23 (E15), which missed women and caused no false alarms.
    const recentRaw=rawIntervals.slice(-PERIMENOPAUSE_RECURRENCE_CYCLES);
    let qualifyingDeltaPairs=0;
    for(let i=1;i<recentRaw.length;i++){
      if(Math.abs(recentRaw[i]-recentRaw[i-1])>=PERIMENOPAUSE_CONSECUTIVE_DELTA_DAYS) qualifyingDeltaPairs++;
    }
    perimenopauseEarlySignal = !perimenopauseSignalSuppressed &&
      qualifyingDeltaPairs>=PERIMENOPAUSE_QUALIFYING_PAIRS && nonCyclicHotFlashPattern;
  }

  let perimenopauseLateSignal=false;
  {
    // Two consecutive COMPLETED long intervals (the fully-retrospective case)...
    const recentLong=rawIntervals.slice(-2).map(d=>d>=PERIMENOPAUSE_AMENORRHEA_DAYS);
    const twoConsecutiveCompleted = recentLong.length>=2 && recentLong[0] && recentLong[1];
    // ...or the CURRENT open cycle has itself already crossed 60 days, with the one immediately
    // preceding completed interval also >=60 — i.e. the second occurrence is happening live,
    // not waiting for her to eventually log a start to confirm it in hindsight.
    const openCycleQualifies = cycleDay>=PERIMENOPAUSE_AMENORRHEA_DAYS && rawIntervals.length>=1 &&
      rawIntervals[rawIntervals.length-1]>=PERIMENOPAUSE_AMENORRHEA_DAYS;
    perimenopauseLateSignal = !perimenopauseSignalSuppressed && (twoConsecutiveCompleted || openCycleQualifies);
  }
  const perimenopauseSignalDetected = perimenopauseEarlySignal || perimenopauseLateSignal;

  // spottingPatternNote (added 2026-07-29): a gentle, NON-diagnostic flag for RECURRING
  // premenstrual spotting, deliberately kept separate from ovulationPatternNote (a different
  // clinical question — bleeding pattern, not luteal-phase length) the same way hotFlashNote is
  // kept separate above. Grounded in Heitmann et al. 2014 (Am J Obstet Gynecol): premenstrual
  // spotting of ≥2 days was strongly associated with histologically confirmed endometriosis in an
  // infertility cohort (89% of n=80 with ≥2 days had confirmed endometriosis) — i.e. this is a
  // real, sometimes clinically significant pattern, not classifier noise.
  // ⚠️ BASE-RATE CAVEAT added 2026-09-04 (research pass 5 of 2026-09-04): the 89% is a
  // POST-TEST probability in a surgical infertility cohort with ~56% endometriosis prevalence
  // (Heitmann's sensitivity 0.76/specificity 0.89, LR+ ≈6.6). Applied to Dashtan's actual
  // population, the same test result implies roughly 42% post-test probability at a 10% general
  // prevalence and ~26% at a 5% asymptomatic-app-user prevalence — and that assumes sensitivity/
  // specificity transport out of a surgical cohort, which they generally do not. "89%" should never
  // be quoted to a Dashtan user; it describes the cited cohort, not this app's population.
  // classifyRuns' own
  // 'premenstrual-precursor' reason (added same day, see the followedByRealFlowSoon comment)
  // already identifies exactly this pattern per-cycle; this note tallies it ACROSS cycles rather
  // than leaving it buried in bleedEpisodes, one entry at a time, that no one reads as a trend.
  // Deliberately requires RECURRENCE (≥2 qualifying cycles — same bar as hotFlashNote above): a
  // single cycle's premenstrual spotting is common and not by itself noteworthy; Heitmann's own
  // cohort is about a repeated pattern, not an isolated incident. A "qualifying cycle" is one
  // whose immediately-preceding run(s) of 'premenstrual-precursor' spotting sum to ≥2 days —
  // Heitmann's own threshold — directly preceding a real period start. Suppressed for
  // hormonal-contraception and developmentallyNormal (adolescent) users for the same reason
  // ovulationPatternNote is: breakthrough/irregular spotting is expected and mechanistically
  // different in both populations (progestin-driven endometrial thinning; anovulatory teen
  // cycles), so flagging the same pattern there would be clinically misleading, not informative.
  // ❌ not literature-pinned as "≥2 qualifying cycles specifically" — Heitmann supports the
  // existence and clinical relevance of the ≥2-day-per-cycle pattern, not a cross-cycle recurrence
  // count; the ≥2 here borrows hotFlashNote's own unvalidated recurrence bar for consistency
  // rather than inventing a third number.
  // ovulationEvaluation (added 2026-09-29): over every COMPLETED cycle, how many had enough BBT to
  // judge (bbtCoverageGood) and how many of those confirmed a shift. The doctor report used to
  // divide confirmed shifts by ALL cycles, so a user who never logged a temperature read «۰ / ۶».
  // 2026-10-05 (clinical fuzz): the report printed «۱ / ۱» shifts beside a luteal phase «از ۳ سیکل»,
  // because the luteal figure came from lutealObs — every interval with a shift, however sparse its
  // temperatures, transition intervals included. Both report figures now come from ONE set: real
  // cycles (no pregnancy/postpartum/hormonal transition) with enough temperatures. lutealObs
  // itself is unchanged, so predictions are unchanged (2026-10-05: report only).
  const ovulationEvaluation={evaluated:0, confirmed:0};
  const reportLutealObs=[];
  for(let i=1;i<starts.length;i++){
    if(isTransitionInterval(i)) continue;
    if(!bbtCoverageGood(starts[i-1], starts[i])) continue;
    ovulationEvaluation.evaluated++;
    const sh=detectThermalShift(days, starts[i-1], starts[i]);
    if(!sh) continue;
    ovulationEvaluation.confirmed++;
    const L=diff(sh.firstHigh, starts[i]);
    if(L>=7&&L<=20) reportLutealObs.push(L);
  }
  const reportLuteal={avg:reportLutealObs.length?classificationLuteal(reportLutealObs):null, samples:reportLutealObs.length};
  let spottingPatternNote=null;
  if(!contraception && !justStoppedContraception && !emergencyContraceptionActive && !developmentallyNormal){
    let qualifyingCycles=0, precursorRun=0;
    for(const ep of bleedEpisodes){
      if(ep.reason==='premenstrual-precursor'){ precursorRun+=ep.len; continue; }
      if(ep.classification==='period'){ if(precursorRun>=PREMENSTRUAL_SPOTTING_MIN_DAYS) qualifyingCycles++; }
      precursorRun=0; // any other episode (period OR unrelated spotting) breaks the streak — only
      // an UNBROKEN run of precursor episodes immediately before a period start counts, since
      // that's the only shape classifyRuns guarantees precedes real flow within days.
    }
    if(qualifyingCycles>=2) spottingPatternNote='recurring-premenstrual-spotting';
  }

  // ---- vaginalSymptomNote (added 2026-08-17, a deliberate product decision) ----
  //
  // Ships WITH the three chips rather than as a phase 2, on the maintainers' explicit reasoning: a symptom
  // logged for months with no read on it is a field, not a feature.
  //
  // WHY A SEPARATE DETECTOR. symptomPatterns above has exactly two verdicts — 'premenstrual' and
  // 'recurring' (= not cycle-linked) — and for the vulvovaginal trio both are wrong in a way that
  // points at the opposite clinical question:
  //   - POST-MENSTRUAL clustering is the diagnostically interesting shape here. Menstrual blood is
  //     alkaline (~7.4) against a normal vaginal pH of 3.8-4.5, so the days after bleeding are when
  //     that buffer is re-establishing — the window in which bacterial-vaginosis recurrence is
  //     classically described. symptomPatterns has no post-menstrual bucket; its baseline window
  //     (E.end+4 .. next luteal) swallows those days, so the cleanest possible post-menses cluster
  //     would surface as 'recurring', i.e. "not cycle-linked" — the opposite of what the data says.
  //   - PREMENSTRUAL clustering is a DIFFERENT question (vulvovaginal candidiasis is classically
  //     premenstrual, not post-menstrual — the two are routinely conflated), and handing it the
  //     same generic 'premenstrual' chip the classifier gives cramps loses that distinction.
  //
  // NOT A DIAGNOSIS, and deliberately not named as one anywhere downstream. This reports WHEN a
  // logged symptom clusters, never what causes it. The mechanisms above are why the windows sit
  // where they sit; they are not claims about any individual user. Same non-diagnostic bar and the
  // same gentle-Insights-note treatment as hotFlashNote/spottingPatternNote.
  //
  // WINDOW GEOMETRY deviates from the symptomPatterns loop above on purpose. That loop pairs the
  // premenstrual window BEFORE episode E with a baseline AFTER E — fine for its two-bucket
  // question, but not a contiguous timeline. Here one cycle runs strictly forward:
  //     [E.end+1 .. cycle day 13]   post-menstrual  (starts at bleed END, ends on a CYCLE DAY)
  //     (whatever remains)          mid-cycle
  //     [premA(nx) .. premB]        premenstrual    (premWindowFor VERBATIM, for the NEXT onset)
  // The post window's two ends are anchored to different things on purpose — see the constant's own
  // provenance note below. It is NOT the DRSP span's day-4-10-from-onset window: that one exists to
  // test C-PASS's symptom-CLEARANCE criterion, a different question, and for any period longer than
  // 3 days it still overlaps the bleed itself.
  // ---- CONSTANTS ----------------------------------------------------------------------------
  // Researched 2026-08-17 (the maintainers asked for provenance before these went on AGENTS.md's
  // magic-number list). Full citations in docs/MENSTRUAL_SCIENCE_REFERENCES.md's vulvovaginal
  // addendum; the honest per-constant verdicts are recorded in the constants provenance record.
  //
  // ✅ VAGINAL_PATTERN_POST_WINDOW_END_CYCLE_DAY — LITERATURE-ANCHORED, and the first version of
  // this detector had it wrong. It was a flat "bleed end + 7 days", chosen by analogy to the DRSP
  // post-span's width. Morison et al. (2005, Gambia cohort, n=30 women followed over four cycles)
  // measured BV prevalence BY CYCLE DAY and found it is not a fixed-width tail at all: highest on
  // cycle days <7 (OR 35.9, 95% CI 4.8-268.6 vs day 14+ in the low-frequency group; OR 6.56, 95%
  // CI 4.39-9.80 in the medium-low group), still clearly elevated on days 7-13 (OR 14.9 and 2.51
  // respectively), and lowest from day 14 on. So the elevated band ENDS at a cycle day, it does
  // not extend a fixed number of days past whenever bleeding happened to stop. Anchoring the end
  // to cycle day 13 is what the data actually says; the width now varies with period length, which
  // is correct rather than a bug.
  // The START stays anchored to bleed END even though the measured PEAK is days <7 (i.e. mostly
  // during bleeding). That is a deliberate trade: symptoms logged on bleeding days are confounded
  // by the pads/tampons/blood contact this same detector is supposed to help distinguish from
  // pH-driven recurrence, so including them would buy sensitivity by destroying specificity.
  // Recorded as a known under-capture, not an oversight.
  const VAGINAL_PATTERN_POST_WINDOW_END_CYCLE_DAY=13;
  //
  // ⚠️ VAGINAL_PATTERN_MIN_CYCLES — ANALOGY, not a validated threshold, but a much better-grounded
  // one than the arbitrary 3 this shipped with first. Both conditions the two cycle-linked branches
  // point at use the SAME recurrence number in their clinical definitions: CDC's 2021 STI Treatment
  // Guidelines define recurrent vulvovaginal candidiasis as "three or more episodes of symptomatic
  // VVC in <1 year", and the vaginitis literature uses "frequent BV (three or more episodes per
  // year)" for the bacterial side. Dashtan counts a different unit — CYCLES (or, in the suspended-
  // prediction branch below, calendar MONTHS) in which the user logged the symptom at all, not
  // clinician-confirmed episodes — so this borrows the number, not the criterion. It must never be
  // presented to a user as meeting a clinical definition, and the copy does not.
  const VAGINAL_PATTERN_MIN_CYCLES=3;
  //
  // ❌ VAGINAL_PATTERN_DOMINANCE — UNSOURCED, and the research pass did not change that. Nothing in
  // the vaginitis literature expresses "this window is clearly ahead of the others" as a ratio;
  // Morison reports odds ratios between cycle-day bands (6.6x to 35.9x), which are a different
  // quantity on a different denominator and cannot be read as a within-user density ratio. Kept at
  // symptomPatterns' own premDominant ratio rather than inventing a second unvalidated number for
  // the same judgment — consistency, not evidence. Swept for boundary visibility in
  // scripts/param-sweep.cjs (`vaginalDominance`); a sweep shows where the knob bites, it does not
  // validate the value.
  const VAGINAL_PATTERN_DOMINANCE=1.3;
  //
  // ⚠️ VAGINAL_PATTERN_LOOKBACK_DAYS — the "<1 year" / "per year" in the two definitions above,
  // taken literally. Only used by the suspended-prediction branch, which has no cycles to count and
  // substitutes distinct calendar months inside this window.
  const VAGINAL_PATTERN_LOOKBACK_DAYS=365;
  //
  // POSTPARTUM / PREGNANCY, previously a recorded gap and now the `no-cycle-anchor` branch below.
  // predictionsSuspended users have no completed cycles to anchor windows to, and they are the
  // single highest-prior cohort for atrophic dryness (lactational hypo-oestrogenism). Leaving them
  // with silence meant the feature was absent for exactly the people it was built for. They get a
  // recurrence read with NO timing claim — there is no cycle to time against, so the copy says so.
  let vaginalSymptomNote=null;
  {
    // Same-day 'dry' mucus alongside a logged vaginal symptom. ENRICHMENT ONLY, never a
    // precondition: rankLogControls gates the fast-log mucus control on trackingGoal, so requiring
    // discharge data would silently mute this note for every cycle-tracking user — the majority.
    // It is also the ONLY cross-check MUCUS_TYPES can support: a fertility ladder with no colour or
    // odour dimension, so nothing infection-side is derivable from it. Routes copy, nothing else.
    // Discharge-character enrichment (added 2026-08-30, audit item C3). Same posture as
    // hasDryMucusWith below: ENRICHMENT ONLY, never a precondition, and it routes copy rather than
    // changing which pattern fires. Reports the most clinically informative thing she logged on a
    // day she also logged one of the trio, so the card can say "and you noted this alongside it"
    // and the doctor question can carry it.
    //
    // WHY NOT ITS OWN DETECTOR. A standalone "recurring fishy odour" signal is the obvious next
    // step and is deliberately NOT built here: there is no validated single-user threshold for it
    // (unlike PBAC's >=100, which is the instrument's own published cutoff), so any recurrence bar
    // would be a fourth invented number dressed as a finding. This surfaces what she recorded and
    // stops there. Revisit once there is real logged data to calibrate against, not before.
    //
    // Priority is diagnostic informativeness, not frequency: a fishy odour is the single most
    // useful discriminator available without a laboratory, so it wins over consistency when both
    // are present. `normal`/`none` are deliberately NOT reported — "I checked and it was usual" is
    // real information for her, but appending it to a doctor-facing note adds nothing.
    // The two axes are collected into SEPARATE variables rather than one ordered collection, so
    // the odour-wins rule below is a real decision rather than an accident of iteration order. The
    // first version used a Set and picked the first odour entry out of it, which returned the right
    // answer only because the loop happened to add odour first — a negative control removing the
    // priority changed nothing, i.e. the rule was untested. Keep them separate.
    const dischargeContextFor=ids=>{
      let odor=null, consistency=null;
      Object.values(days).forEach(entry=>{
        if(!entry||!entry.discharge) return;
        const matched=[...(entry.symptoms||[]),...(entry.pmsSymptoms||[]),...(entry.postSymptoms||[])]
          .some(r=>ids.includes(canonSym(r)));
        if(!matched) return; // enrichment must be PAIRED with a logged symptom, never stand alone
        const d=entry.discharge;
        if(!odor&&d.odor&&d.odor!=='none') odor=d.odor;
        if(!consistency&&d.consistency&&d.consistency!=='normal') consistency=d.consistency;
      });
      if(odor) return 'odor:'+odor;
      return consistency ? 'consistency:'+consistency : null;
    };
    const hasDryMucusWith=ids=>Object.values(days).some(entry=>entry&&entry.mucus==='dry'&&
      [...(entry.symptoms||[]),...(entry.pmsSymptoms||[]),...(entry.postSymptoms||[])]
        .some(r=>ids.includes(canonSym(r))));
    const vaginalIdsIn=entry=>{
      const raw=[...(entry.symptoms||[]),...(entry.pmsSymptoms||[]),...(entry.postSymptoms||[])];
      return [...new Set(raw.map(canonSym).filter(id=>VAGINAL_SYMPTOM_IDS.includes(id)))];
    };

    const winStats={}; // canonical id -> [{post, prem, mid} densities], one entry per usable cycle
    for(let i=0;i<periodEps.length;i++){
      const E=periodEps[i], nx=periodEps[i+1];
      if(!nx) continue; // need a bounding next period — same "completed cycle" rule as symptomPatterns
      const postA=addISO(E.end,1), postB=addISO(E.start,VAGINAL_PATTERN_POST_WINDOW_END_CYCLE_DAY-1);
      if(diff(postA,postB)<0) continue;  // period ran past the elevated band -> no post window at all
      const { premA, premB } = premWindowFor(nx, E);
      if(diff(postB,premA)<=0) continue; // cycle too short for two separable windows
      const midA=addISO(postB,1), midB=addISO(premA,-1);
      const postLen=diff(postA,postB)+1, premLen=diff(premA,premB)+1;
      const midLen=Math.max(0, diff(midA,midB)+1); // 0 when the two windows sit back to back
      const hits={}; VAGINAL_SYMPTOM_IDS.forEach(id=>{ hits[id]={post:0,prem:0,mid:0}; });
      Object.entries(days).forEach(([iso,entry])=>{
        if(!entry) return;
        const bucket = inWin(iso,postA,postB) ? 'post'
          : inWin(iso,premA,premB) ? 'prem'
          : (midLen>0 && inWin(iso,midA,midB)) ? 'mid' : null;
        if(!bucket) return;
        vaginalIdsIn(entry).forEach(id=>{ hits[id][bucket]++; }); // a day counts once per symptom
      });
      VAGINAL_SYMPTOM_IDS.forEach(id=>{
        const h=hits[id];
        if(!h.post&&!h.prem&&!h.mid) return; // absent this cycle -> contributes no sample at all
        (winStats[id]=winStats[id]||[]).push({
          post:h.post/postLen, prem:h.prem/premLen, mid:midLen>0?h.mid/midLen:0,
        });
      });
    }
    // Classifies ONE symptom's per-cycle densities. Returns null for "too thin or too mixed to say
    // anything" — the same honest-silence branch symptomPatterns ends with.
    const classifyWindows=cycles=>{
      if(cycles.length<VAGINAL_PATTERN_MIN_CYCLES) return null;
      const meanOf=key=>cycles.reduce((sum,c)=>sum+c[key],0)/cycles.length;
      const post=meanOf('post'), prem=meanOf('prem'), mid=meanOf('mid');
      if(post>0 && post>=VAGINAL_PATTERN_DOMINANCE*Math.max(prem,mid)) return 'post-menstrual';
      if(prem>0 && prem>=VAGINAL_PATTERN_DOMINANCE*Math.max(post,mid)) return 'premenstrual';
      if(post>0 && prem>0 && mid>0) return 'persistent'; // present in every window -> not cycle-linked
      return null;
    };
    // Priority is clinical specificity, not signal strength: a post-menstrual cluster is the most
    // actionable finding, 'persistent' the least (it mostly says "this isn't cycle-driven", which is
    // what routes the copy toward products, life stage and non-gynaecological causes).
    const PATTERN_PRIORITY=['post-menstrual','premenstrual','persistent'];
    const idsByPattern={};
    Object.entries(winStats).forEach(([id,cycles])=>{
      const pattern=classifyWindows(cycles);
      if(pattern) (idsByPattern[pattern]=idsByPattern[pattern]||[]).push(id);
    });
    const pattern=PATTERN_PRIORITY.find(p=>idsByPattern[p]);
    if(pattern){
      const ids=idsByPattern[pattern];
      vaginalSymptomNote={ pattern, ids, unit:'cycle',
        count:Math.max(...ids.map(id=>winStats[id].length)), dryMucusContext:hasDryMucusWith(ids),
        dischargeContext:dischargeContextFor(ids) };
    } else if(predictionsSuspended){
      // No cycles exist, so no window can be drawn and no timing claim can honestly be made. Count
      // distinct calendar MONTHS with at least one logged day instead — the same >=3-per-year shape
      // as the cycle branches, expressed in the only unit available here.
      // Deliberately gated on predictionsSuspended rather than "no usable cycles": a brand-new user
      // three weeks into the app also has no cycles, and she should get honest silence, not a
      // fallback that fires EARLIER than the cycle path it is standing in for.
      const lookbackFrom=addISO(todayISO(), -VAGINAL_PATTERN_LOOKBACK_DAYS);
      const monthsById={};
      Object.entries(days).forEach(([iso,entry])=>{
        if(!entry || iso<lookbackFrom) return;
        vaginalIdsIn(entry).forEach(id=>{ (monthsById[id]=monthsById[id]||new Set()).add(iso.slice(0,7)); });
      });
      const ids=Object.keys(monthsById).filter(id=>monthsById[id].size>=VAGINAL_PATTERN_MIN_CYCLES);
      if(ids.length){
        vaginalSymptomNote={ pattern:'no-cycle-anchor', ids, unit:'month',
          count:Math.max(...ids.map(id=>monthsById[id].size)), dryMucusContext:hasDryMucusWith(ids),
          dischargeContext:dischargeContextFor(ids) };
      }
    }
  }

  // ---- painPatternNote (added 2026-08-30; discriminator-based redesign 2026-09-06, Tier 2 task 11) ----
  //
  // WHY THIS EXISTS AT ALL. `days[iso].pain` ({side, location, severity, duration, note}) has been
  // collected, sanitized and stored since the pain protocol shipped, and NOTHING has ever read it:
  // before this block engine.js touched `.pain` in exactly two places, `hasData` and
  // `sanitizeEntry`. Its only consumer was MedicalReport's table. A structured field logged for
  // months with no read on it is a field, not a feature — the same argument that shipped
  // vaginalSymptomNote alongside its own chips (2026-08-17).
  //
  // WHAT IT REPORTS. Two things, both taken from the pelvic-pain differential's own top branch
  // points (src/expert/knowledge/pelvicPain.js, now removed — see AGENTS.md's expert-system-removal
  // note; the underlying clinical points are ACOG PB 218, Nnoaham/WERF 2012):
  //   - TIMING: does logged pain cluster on bleed days, or is it scattered across the cycle?
  //     'cyclic_with_menses' vs 'non_cyclic' is the single variable most of that network's
  //     posterior mass turns on.
  //   - LATERALITY: `pain.side` maps near-directly onto that network's unilateral/midline split.
  //     Reported ONLY as a consistent-side observation; the DAG's node is `unilateral_sharp`,
  //     laterality AND character, and severity 1-3 is not the same variable as "sharp". Recorded
  //     as a known proxy, and the copy must not claim otherwise.
  //
  // NOT A DIAGNOSIS, and here that bar bites harder than usual: cyclic pain with menses is the
  // single most ordinary thing this app could observe. Primary dysmenorrhoea is near-universal, so
  // "your pain is cyclic" is NOT a finding on its own and must never be phrased as one. Same
  // non-diagnostic, gentle-Insights-note treatment as hotFlashNote/spottingPatternNote/
  // vaginalSymptomNote — never names a condition, and specifically never says "endometriosis"
  // however suggestive the shape.
  //
  // 🔴 2026-09-06 REDESIGN — READ THIS BEFORE TOUCHING THE GATE AGAIN. This block used to gate
  // firing (and even inclusion of a day as evidence) on `pain.severity>=2`, and separately
  // suppressed the WHOLE note under `developmentallyNormal` (adolescents/early post-menarche).
  // A research pass (2026-09-04) demonstrated, by executing the engine, that
  // the severity gate does not achieve its own stated goal: textbook-benign primary dysmenorrhoea
  // (28-day cycles, cramps day 1-2, self-labelled "متوسط") fires the note, while the three features
  // the literature actually uses to flag secondary causes — WORSENING across cycles, pain LINGERING
  // past the end of menstruation, and UNILATERAL laterality (CEOG 2023 review) — were computable
  // from data Dashtan already stores and were not used as gates at all; laterality was decoration.
  // The adolescent design review went further: endometriosis diagnostic delay
  // is 8-10 YEARS, is LONGEST when symptoms begin in adolescence, and the literature names the exact
  // mechanism — "painful symptoms are often highly underestimated and considered normal and
  // transient in young women" — as the cause. The old `!developmentallyNormal` suppression encoded
  // that identical sentence as a design decision, in the cohort where the delay is worst. Research
  // pass 1 §2 Finding C independently found the same self-report deflation documented in Dashtan's
  // own target population (Arab/Pakistani/Malaysian/Hindu contexts, Islamic-law menstrual norms
  // named as a contributing factor) — so a severity-only gate is not culturally neutral either.
  //
  // THE FIX, in two independent parts:
  //   1. The adolescent suppression is REMOVED outright (not narrowed, not re-gated on a milder
  //      threshold) — a teenager who rates her pain "شدید" (severe) every period for 3 cycles must
  //      not be silently dropped by an age check that has nothing to do with what she reported.
  //   2. `PAIN_PATTERN_MIN_SEVERITY` is no longer the sole gate. It survives as ONE of several
  //      independent firing conditions ("the intensity path") rather than a floor on which days
  //      even count as evidence — a day with ANY recorded severity (including "خفیف") now
  //      contributes to the TIMING/laterality computation, because excluding it is exactly the
  //      self-report bias described above. Firing itself now requires intensity **OR** one of the
  //      literature-named discriminators (worsening / lingering) to be true — a genuine OR, not a
  //      replacement, so a straightforwardly-reported moderate-or-worse case still fires exactly as
  //      before (V151/V152/V156 pin this) and a minimised-but-discriminated case now ALSO fires
  //      (new vectors below). ⚠️ The third discriminator, `unilateral`, was in that OR from
  //      2026-09-06 to 2026-09-07 and was REMOVED from it — it qualifies a note, it cannot trigger
  //      one. See the 🔴 block at the fire condition itself for the demonstration; the short version
  //      is that laterality dominance is inert against a zero comparison bucket, so it fired for
  //      every woman whose cramps are consistently one-sided.
  // The two remaining discriminators from the adolescent doc — persistence-despite-treatment and
  // functional impact — were left out on 2026-09-06 because nothing collected them. Since 2026-09-24
  // PainCard asks both (`pain.relief`, `pain.impact`) and they are `reliefFailed`/`dailyLifeImpact`
  // below. They fire the note but deliberately do NOT light the co-occurrence axis — see
  // `coOccurrenceEligible` at the fire condition.
  //
  // ---- CONSTANTS ----------------------------------------------------------------------------
  // ⚠️ PAIN_PATTERN_MIN_CYCLES — ANALOGY, not a validated threshold. Borrowed from
  // VAGINAL_PATTERN_MIN_CYCLES for consistency rather than inventing a fourth recurrence number
  // for the same class of judgment. ACOG PB 218 defines chronic pelvic pain at >=6 months, which
  // is LONGER than 3 cycles — so this fires earlier than that definition and must never be
  // presented as meeting it. Unchanged by the 2026-09-06 redesign — the research docs for this task
  // did not recommend touching it.
  const PAIN_PATTERN_MIN_CYCLES=3;
  // ⚠️ PAIN_PATTERN_MIN_SEVERITY — upgraded from ❌ to ⚠️ 2026-09-06 per
  // the 2026-09-04 research pass's verdict: "moderate-or-worse" as a CUT POINT is
  // plausible and conventional (the standard first split in dysmenorrhea instruments), so the value
  // itself is not arbitrary. What is no longer true is that this is the ONLY way to qualify — see
  // the 2026-09-06 redesign note above. `pain.severity` is a 1-3 scale, so 2 is "moderate or worse".
  const PAIN_PATTERN_MIN_SEVERITY=2;
  // ❌ PAIN_PATTERN_DOMINANCE — UNSOURCED, same value and same reasoning as
  // VAGINAL_PATTERN_DOMINANCE: nothing expresses "this window is clearly ahead" as a within-user
  // density ratio. A 2026-09-04 research pass additionally found this
  // ratio is INERT whenever the comparison bucket is 0 (the common case — A>=1.3*0 reduces to
  // A>0), so in practice it does little independent work here; not changed in this pass, since
  // fixing the underlying comparison is a separate, larger recommendation (§3's "30%-criterion"
  // option) that needs its own sweep and fixtures.
  const PAIN_PATTERN_DOMINANCE=1.3;
  // ⚠️ PAIN_PATTERN_LINGER_DAYS — NEW 2026-09-06. Operationalizes the literature-named discriminator
  // "pain that lingers at the end of menstruation" (CEOG 2023 review) as a day count. The FEATURE is
  // sourced; this specific window width is a Dashtan judgment call, since the review names the
  // phenomenon, not a day count.
  const PAIN_PATTERN_LINGER_DAYS=3;
  // ⚠️ PAIN_PATTERN_RECURRENCE_MIN — NEW 2026-09-06. A discriminator counts only once it recurs
  // across cycles, matching every other recurrence-gated note in this file (e.g.
  // VAGINAL_PATTERN_MIN_CYCLES) rather than firing on one cycle's noise. The RECURRENCE REQUIREMENT
  // is precedented; this count (2) is not literature-sourced.
  const PAIN_PATTERN_RECURRENCE_MIN=2;
  // ⚠️ PAIN_PATTERN_WORSENING_MIN_DELTA — NEW 2026-09-06. On the 1-3 self-rated severity scale,
  // requires the later half of qualifying cycles' mean severity to exceed the earlier half's by at
  // least this much to call the trend "worsening". The DISCRIMINATOR (worsening across cycles) is
  // literature-named (CEOG 2023); this magnitude is a Dashtan judgment call.
  const PAIN_PATTERN_WORSENING_MIN_DELTA=0.5;
  //
  // SUPPRESSIONS, and two deliberate NON-suppressions:
  //   - predictionsSuspended (pregnant/postpartum): no cycles exist, so no window can be drawn and
  //     no timing claim can honestly be made. Unlike vaginalSymptomNote there is no month-count
  //     fallback here, because the ENTIRE finding is about timing relative to bleeding.
  //   - developmentallyNormal (adolescent) is DELIBERATELY NOT a suppressor as of 2026-09-06 — see
  //     the redesign note above. This is a REMOVAL, not an oversight: leaving it in place would
  //     re-encode the exact "expected, so ignore it" reasoning the adolescent literature identifies
  //     as the mechanism of the diagnostic delay this note exists to shorten.
  //   - NOT suppressed under contraception, deliberately, and this is the one that differs from
  //     every other note on this list. Hormonal contraception does not MANUFACTURE cyclic pain the
  //     way it manufactures breakthrough bleeding (the artifact spottingPatternNote suppresses for)
  //     — it is a first-line treatment that generally REDUCES dysmenorrhoea. Recurrent cyclic pain
  //     persisting on a method is therefore more notable, not less, and suppressing it would mute
  //     the note for exactly the user it is most informative about.
  let painPatternNote=null;
  if(!predictionsSuspended){
    // A day "counts" as evidence for TIMING/laterality with ANY recorded severity — no intensity
    // floor on inclusion (2026-09-06). A pain entry with no severity at all (the field is
    // individually optional in sanitizeEntry) is still not evidence of intensity either way, so it
    // is skipped rather than treated as mild.
    const loggedPain=entry=>entry&&entry.pain&&typeof entry.pain.severity==='number';
    const moderateOrWorse=entry=>loggedPain(entry)&&entry.pain.severity>=PAIN_PATTERN_MIN_SEVERITY;
    const cycles=[]; // per completed cycle: {mens,other,mensModerate,otherModerate,lingering,avgSeverity,reliefFailed,dailyLifeImpact}
    const sideHits={left:0,right:0,center:0};
    for(let i=0;i<periodEps.length;i++){
      const E=periodEps[i], nx=periodEps[i+1];
      if(!nx) continue; // need a bounding next period — same "completed cycle" rule as above
      const mensA=E.start, mensB=E.end;
      const otherA=addISO(E.end,1), otherB=addISO(nx.start,-1);
      const mensLen=diff(mensA,mensB)+1, otherLen=diff(otherA,otherB)+1;
      if(mensLen<=0||otherLen<=0) continue; // back-to-back episodes leave no comparison to make
      const lingerA=addISO(mensB,1), lingerB=addISO(mensB,PAIN_PATTERN_LINGER_DAYS);
      let mens=0, other=0, mensModerate=0, otherModerate=0, lingering=false;
      let reliefFailed=false, dailyLifeImpact=false;
      const severities=[];
      Object.entries(days).forEach(([iso,entry])=>{
        // relief/impact (2026-09-24) are read BEFORE the severity gate: an entry that says "the
        // painkiller didn't help" or "I couldn't do my usual things" is evidence even when she
        // skipped the severity row, and dropping it would repeat the self-report bias above.
        const pain=entry&&entry.pain;
        if(pain && inWin(iso,mensA,otherB)){
          if(pain.relief==='not_helped') reliefFailed=true;
          if(pain.impact==='stopped') dailyLifeImpact=true;
        }
        if(!loggedPain(entry)) return;
        const bucket = inWin(iso,mensA,mensB) ? 'mens' : inWin(iso,otherA,otherB) ? 'other' : null;
        if(!bucket) return;
        if(bucket==='mens'){ mens++; if(moderateOrWorse(entry)) mensModerate++; }
        else { other++; if(moderateOrWorse(entry)) otherModerate++; }
        severities.push(entry.pain.severity);
        if(inWin(iso,lingerA,lingerB)) lingering=true;
        const s=entry.pain.side;
        if(s&&sideHits[s]!==undefined) sideHits[s]++;
      });
      if(!mens&&!other) continue; // no logged pain this cycle -> contributes no sample
      cycles.push({
        mens:mens/mensLen, other:other/otherLen, mensModerate, otherModerate, lingering,
        reliefFailed, dailyLifeImpact,
        avgSeverity: severities.length ? severities.reduce((a,b)=>a+b,0)/severities.length : null,
      });
    }
    if(cycles.length>=PAIN_PATTERN_MIN_CYCLES){
      const meanOf=key=>cycles.reduce((sum,c)=>sum+c[key],0)/cycles.length;
      const mens=meanOf('mens'), other=meanOf('other');
      const timing = (mens>0 && mens>=PAIN_PATTERN_DOMINANCE*other) ? 'cyclic-with-menses'
        : (other>0 && other>=PAIN_PATTERN_DOMINANCE*mens) ? 'non-cyclic'
        : null; // genuinely mixed -> honest silence, same as classifyWindows' null branch
      if(timing){
        // Laterality is reported only when ONE side clearly dominates, by the same ratio. 'unsure'
        // is excluded at collection (sideHits has no bucket for it), so it can neither create nor
        // break a laterality read — it simply carries no information.
        const {left,right,center}=sideHits;
        const laterality = (left>0 && left>=PAIN_PATTERN_DOMINANCE*Math.max(right,center)) ? 'unilateral'
          : (right>0 && right>=PAIN_PATTERN_DOMINANCE*Math.max(left,center)) ? 'unilateral'
          : (center>0 && center>=PAIN_PATTERN_DOMINANCE*Math.max(left,right)) ? 'midline'
          : null;
        const side = laterality==='unilateral' ? (left>right?'left':'right') : null;

        // ---- discriminators (added 2026-09-06, task 11) ----
        // Intensity: does the DOMINANT bucket (the one `timing` is actually about) carry a
        // recurring moderate-or-worse read? This is the old gate, now one OR-branch among several.
        const moderateCycles = cycles.filter(c =>
          timing==='cyclic-with-menses' ? c.mensModerate>0 : c.otherModerate>0
        ).length;
        const intensity = moderateCycles>=PAIN_PATTERN_MIN_CYCLES;
        // Lingering: pain recorded in the days immediately after menses ends, recurring across
        // cycles — the CEOG-named "lingers at the end of menstruation" flag.
        const lingeringCycles = cycles.filter(c=>c.lingering).length;
        const lingering = lingeringCycles>=PAIN_PATTERN_RECURRENCE_MIN;
        // Worsening: mean self-rated severity across the later half of qualifying cycles exceeds
        // the earlier half's by the threshold above. Needs at least MIN_CYCLES cycles carrying a
        // severity value to say anything about a trend.
        const withSeverity = cycles.filter(c=>c.avgSeverity!=null);
        let worsening=false;
        if(withSeverity.length>=PAIN_PATTERN_MIN_CYCLES){
          const mid=Math.floor(withSeverity.length/2);
          const early=withSeverity.slice(0,Math.max(1,mid));
          const late=withSeverity.slice(mid);
          const earlyMean=early.reduce((s,c)=>s+c.avgSeverity,0)/early.length;
          const lateMean=late.reduce((s,c)=>s+c.avgSeverity,0)/late.length;
          worsening = (lateMean-earlyMean)>=PAIN_PATTERN_WORSENING_MIN_DELTA;
        }
        // Unilateral: reuse the laterality read itself — CEOG names unilateral pain directly as a
        // discriminator, so this makes `laterality` load-bearing rather than decorative (it was
        // decoration-only before 2026-09-06 — see research pass 1 §2 Finding B).
        const unilateral = laterality==='unilateral';
        // Persistence despite treatment / functional impact (added 2026-09-24). Same recurrence bar
        // as `lingering` (PAIN_PATTERN_RECURRENCE_MIN cycles, ⚠️ a Dashtan count), so one bad month
        // never fires it. The FEATURES are sourced: NICE NG73 §1.3 lists "period-related pain
        // affecting daily activities" as a reason to suspect endometriosis and §1.4 names initial
        // management that "is not effective" as a referral trigger; the 2026-09-04 adolescent design review names both.
        const reliefFailed = cycles.filter(c=>c.reliefFailed).length>=PAIN_PATTERN_RECURRENCE_MIN;
        const dailyLifeImpact = cycles.filter(c=>c.dailyLifeImpact).length>=PAIN_PATTERN_RECURRENCE_MIN;

        // FIRE on intensity OR a discriminator — a genuine OR-path, not a replacement: a
        // straightforwardly-reported moderate-or-worse case still fires exactly as before, and a
        // case where she reports mild severity but the pattern shows worsening or pain lingering
        // past menstruation now ALSO fires, which is the whole point of the 2026-09-06 redesign.
        //
        // 🔴 `unilateral` CANNOT FIRE ALONE (corrected 2026-09-07) — it qualifies, it does not
        // trigger. The 2026-09-06 pass put it in the OR on equal footing with the other three, and
        // that was wrong for a reason PAIN_PATTERN_DOMINANCE's own comment, thirty lines above,
        // already stated in the same pass: the ratio is INERT when the comparison bucket is 0, so
        // `left >= 1.3 * max(right,center)` collapses to `left > 0` for any woman who consistently
        // reports one side. Demonstrated on the real engine, four cycles, nothing else logged:
        //
        //     pain on period days 1-2, severity 1 ("خفیف"), side 'left' every time
        //       -> flags {intensity:false, worsening:false, lingering:false, unilateral:true}
        //       -> painPatternNote fires, and clinicalCoOccurrence's `pain` axis lights with it
        //
        // That is textbook-benign primary dysmenorrhoea that happens to be one-sided, and lighting
        // the pain axis on it is not a card she can ignore: two axes arm the co-occurrence PUSH
        // (three lock-screen pings, notifications.js CO_OCCURRENCE_SEND_DAYS), so ordinary cramps
        // plus one other benign recurring finding produced an unprompted "several things are
        // co-occurring, see a clinician" alert. That is the exact false-alarm shape
        // the 2026-09-04 adolescent design review identified and task 26 suppressed — for `developmentallyNormal`
        // users ONLY. Task 11 shipped the same day and widened the pain axis for everyone else, so
        // the adult case regressed while the adolescent case was being patched.
        //
        // The other three discriminators each carry a recurrence bar of their own (intensity:
        // MIN_CYCLES moderate-or-worse cycles; lingering: RECURRENCE_MIN cycles; worsening: a trend
        // over MIN_CYCLES severity-bearing cycles). `unilateral` carries none — `sideHits` is a flat
        // per-DAY tally with no cycle structure and no floor — so it was the weakest signal in the
        // set holding the strongest position. It stays in `flags` (the copy and the doctor question
        // both read it, and `laterality`/`side` are unchanged), it still strengthens a note that
        // fired for another reason, and the under-reporting case the redesign exists for is still
        // caught: `lingering` does not look at severity magnitude at all.
        if(intensity || worsening || lingering || reliefFailed || dailyLifeImpact){
          painPatternNote={ timing, laterality, side, cycles:cycles.length,
            flags:{ intensity, worsening, lingering, unilateral, reliefFailed, dailyLifeImpact },
            // Whether the note may light clinicalCoOccurrence's `pain` axis — the axis that can
            // arm a lock-screen push. Only the three pre-2026-09-24 firing paths do, for now: the
            // two new discriminators reach Insights and the doctor report, but letting them arm a
            // push is a separate, explicit decision (the 2026-09-07 `unilateral` regression is
            // what happens when a new firing path widens the push without anyone choosing to).
            coOccurrenceEligible: intensity || worsening || lingering };
        }
      }
    }
  }

  // ---- pregnancySignalWithIud (added 2026-08-30, audit item B4) ----
  //
  // The app already KNOWS whether an IUD is in place — `contraceptionState.method` — so this asks
  // her nothing. That was B4's whole point: the expert questionnaire has an `IudPresent` node it
  // puts to the user, and it is a question Dashtan can answer from its own records.
  //
  // WHY IT MATTERS. A pregnancy signal (`possiblePregnancy` from a sustained thermal shift, or its
  // calendar-only counterpart `unusuallyLongCycle`) is ordinary news for most users. With an IUD in
  // situ it is news that wants prompt evaluation rather than watchful waiting.
  //
  // ⚠️ THE DIRECTION OF THIS CLAIM IS EASY TO GET BACKWARDS, AND GETTING IT BACKWARDS REPEATS A
  // COMMON AND HARMFUL MISCONCEPTION. Verified against the literature before this shipped
  // (docs/MENSTRUAL_SCIENCE_REFERENCES.md, IUD/ectopic addendum):
  //   - IUD use does NOT increase the absolute risk of ectopic pregnancy. Xiong et al.'s
  //     meta-analysis of case-control studies finds no increased risk for current IUD use vs
  //     non-pregnant controls (pooled OR 1.06, 95% CI 0.91-1.24). IUDs are PROTECTIVE overall,
  //     because they prevent the great majority of pregnancies of any kind.
  //   - What is elevated is CONDITIONAL: among the few pregnancies that do occur with an IUD in
  //     place, a higher PROPORTION are extrauterine, because the device prevents intrauterine
  //     implantation far more effectively than extrauterine (~4.9% of 81 pregnancies in a copper
  //     T380A cohort, vs a ~1-2% population baseline).
  // So the copy this flag routes must never say or imply "your IUD raises your risk of ectopic
  // pregnancy". It says: if you might be pregnant with an IUD in place, get it checked soon. Any
  // rewrite that loses that distinction is a clinical error, not a tone change.
  //
  // Deliberately a FLAG, not a note of its own: it escalates the wording of the pregnancy alerts
  // that already exist rather than adding a fourth card competing with them. Both hormonal
  // (`larc`) and non-hormonal (`copperIud`) devices are named — the mechanism here is the device's
  // effect on implantation site, which is not about hormones, so the RULE deliberately ignores the
  // hormonal/non-hormonal split.
  //
  // ⚠️ BUT THE `larc` HALF IS CURRENTLY UNREACHABLE, and that is a real gap rather than a tidy
  // detail. Measured, not assumed (V167): under hormonal suppression `contraception` is true, which
  // suppresses `unusuallyLongCycle` AND skips thermal-shift detection — both correctly, since an
  // LNG-IUS legitimately causes long or absent cycles and a long cycle on one is expected rather
  // than suspicious. The consequence is that **a hormonal-IUD user has no pregnancy detection in
  // this app at all**: the calendar path is muted by design and the BBT path never runs. Nothing in
  // this block can fix that — it is upstream of here — so `larc` stays in the predicate because it
  // is the correct rule the day a signal does become reachable, and V167 pins the reason it cannot
  // fire today so nobody "cleans up" the branch without meeting the gap it stands on.
  //
  // FOLLOWS FROM THE ABOVE, and it is the honest scope of this whole flag: EVERY non-copper method
  // this app models is hormonal, and hormonal suppression mutes both pregnancy signals. So in
  // practice `pregnancySignalWithIud` can only ever fire for `copperIud`. The method whitelist is
  // therefore not currently distinguishable from "copper IUD only" by any input analyze() accepts
  // — a negative control removing the whitelist entirely changes no test result (V164 records
  // that). It is kept as a rule rather than narrowed to one string because the rule is what is
  // actually true clinically; the narrowing is an artifact of what the engine can currently see.
  // The feature is still worth having: copper IUDs are common, non-hormonal, and their users are
  // exactly the device users whose cycle signals stay readable.
  const pregnancySignalWithIud = !!(
    (possiblePregnancy || unusuallyLongCycle) &&
    contraceptionActive &&
    (contraceptionMethod === 'larc' || contraceptionMethod === 'copperIud')
  );

  // ---- clinicalCoOccurrence (added 2026-08-30) ----
  //
  // WHY. Every note above is single-axis and each ends with some version of "worth mentioning to
  // your doctor sometime". Three of those firing at once is a materially different situation from
  // any one of them, and the app had no way to say so — she'd see three gentle cards and reasonably
  // read each as minor. What this adds is TRIAGE PRIORITY, not new information: the same findings,
  // with the fact that they are concurrent made explicit.
  //
  // WHAT IT IS NOT. It is not the Bayesian expert system's inference, and must not become it. It
  // computes NO probability, ranks NO hypotheses, and names NO condition — it reports that several
  // independent patterns she logged have each recurred, in the same stretch of cycles. That claim
  // needs no clinical prior to be true, which is exactly why it is safe to make automatically.
  //
  // (The expert networks are deliberately NOT reused here. Their priors come from symptomatic
  // outpatient cohorts — women who had already sought care — and pelvicPain's hypothesis node has
  // no "nothing wrong" state at all: its six outcomes are all pathologies, so it cannot return
  // "you're fine" no matter what it sees. Correct for a tool someone opens BECAUSE they have a
  // complaint; badly wrong run automatically over the logs of a user who tapped the pain card
  // twice.)
  //
  // AXES, AND WHY THE LIST IS SHORT. Counting notes would be wrong; the unit has to be independent
  // AXES, because several notes can restate one observation. Each axis contributes at most 1.
  const CO_OCCURRENCE_AXES=[
    ['pain', !!painPatternNote?.coOccurrenceEligible], // recurrent pain via intensity/worsening/lingering — see coOccurrenceEligible
    ['bleedVolume', !!pbacMenorrhagiaSignal],       // measured PBAC >= the menorrhagia threshold
    ['bleedPattern', !!spottingPatternNote],        // recurring premenstrual spotting
    ['vulvovaginal', !!vaginalSymptomNote],         // recurring vulvovaginal symptom cluster
    ['ovulation', !!ovulationPatternNote],          // anovulatory / short-luteal patterns
  ];
  // DELIBERATELY EXCLUDED: perimenopauseEarlySignal, perimenopauseLateSignal and hotFlashNote.
  // This is the most important line in the block and the easiest to "fix" by mistake. Those three
  // are LIFE-STAGE signals, not pathology axes, and a woman in the transition genuinely has
  // several of them at once — all explained by one ordinary process. Counting them would fire this
  // alert for essentially every perimenopausal user and tell her to seek care for being 47. It is
  // the same explaining-away the expert networks do with CPTs, done by hand at the axis list:
  // when one ordinary mechanism already accounts for a cluster, the cluster is not a finding.
  // (Those signals keep their own dedicated card, which says what they mean. Nothing is lost.)
  //
  // NO EXTRA SUPPRESSIONS. Every constituent already carries its own — contraception, postpartum/
  // pregnancy, adolescence, post-contraceptive recalibration — so re-suppressing here would double
  // up and silently raise the bar in ways no single comment could keep track of. If a note is
  // honest enough to show on its own, it is honest enough to count.
  //
  // ⚠️ CO_OCCURRENCE_MIN_AXES=2 — a judgment call, not a validated threshold, and NOT comparable to
  // the recurrence bars elsewhere in this file: the real bar here is inherited, since every axis
  // has already required 2-3 recurring cycles of its own before it can contribute. Two independent
  // multi-cycle patterns is therefore already an uncommon state. Deliberately not swept —
  // scripts/param-sweep.cjs cannot construct a cohort that trips several independent detectors at
  // once without the fixture itself deciding the answer.
  const CO_OCCURRENCE_MIN_AXES=2;
  const coOccurringAxes=CO_OCCURRENCE_AXES.filter(([,on])=>on).map(([id])=>id);
  const clinicalCoOccurrence = coOccurringAxes.length>=CO_OCCURRENCE_MIN_AXES
    ? { axes:coOccurringAxes, count:coOccurringAxes.length }
    : null;

  return {
    // cycleIntervals (2026-09-21): the IQR-FILTERED interval history, exposed so the UI can report
    // how wrong this engine's own predictions have been for her (src/cycle-accuracy.js). Additive
    // and read-only. The spread is defensive style only — `filtered` is a local const rebuilt on
    // every analyze() call, so there is no shared state a caller could corrupt; do not describe it
    // as protecting engine internals, and do not write a test claiming to prove that, because
    // nothing can make such a test fail. `filtered` rather than `rawIntervals` on purpose: it is
    // the same basis the split-conformal residuals above are drawn from, so the accuracy figure
    // she is SHOWN rests on exactly what the prediction window rests on. Two different bases
    // would eventually disagree on screen.
    cycleIntervals:[...filtered],
    // 2026-10-04 (survey cases 21-25): see each helper's comment.
    pregnancyDangerSign:pregnancyDangerSignFor(days, pregnantActive, t),
    injectableLate:injectableLateFor(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t),
    cycleLengthBand, pregnancyEndBleedStarts,
    // Whether cycleLength/periodLength were measured from her data or are the 28/5 starting
    // defaults — the doctor report prints «—» for a default (2026-10-03, case 17).
    cycleLengthMeasured:recent.length>0, periodLengthMeasured:validLens.length>0,
    hasData:true,cycleLength,periodLength,starts,lens,lastStart,nextStart,
    cycleDay,daysToNext,ovulation:ov,fertileStart,fertileEnd,calendarFertileOffsets,
    // `contraception` here is HORMONAL suppression only (narrowed 2026-08-16 — see the
    // contraceptionState param comment at the top of this file). `contraceptionActive` further
    // down is the "a method is on file" flag; for every method except copperIud they agree.
    isOvulationConfirmed:ovulationConfirmed, ovulationStatus, falseWaves, contraception, shiftStrength,
    mucusCorroboratesShift,
    // Added 2026-10-08 for forecast.js's goal-aware fertile window (see fertileWindowModeFor).
    mucusPeakDate, lhSurgeDate:lastSurgeDate,
    fertileWindowMode,
    bbtLoggedThisCycle, lowAdherence, ovulationPatternNote, possiblePregnancy, daysSinceShift,
    cycleTrend, ovulatoryCycles:shiftCycleCount, priorCycles:Math.max(0,starts.length-1),
    predictionPending, predictionEarliest, predictionLatest, pendingTightenedBy,
    personalLuteal, personalLutealRaw, lutealSamples:lutealObs.length, ovulationEvaluation, reportLuteal,
    missingDataWarning:lowAdherence, trackingGoal,
    // missingDataWarning: Today.jsx gates this on trackingGoal==='prevent' && !isOvulationConfirmed,
    // so the engine just emits the data-quality signal (insufficient BBT coverage this cycle).
    // lowAdherence is exactly that: no confirmed shift yet, past menstrual phase, BBT <40% of
    // post-menstrual span. The alert was permanently dead (hardcoded false) until this fix.
    periodsCount:realRuns.length, loggedCount:all.length, spottingRuns,
    pmsStart,pmsDays,phase,regularity,regularityStd,avgLuteal,confidence,
    minCycle,maxCycle, unconfirmedSkippedCycles, cycleHistory,cycles,symptomPatterns,hotFlashNote,spottingPatternNote,vaginalSymptomNote,painPatternNote,clinicalCoOccurrence,pregnancySignalWithIud,isHighlyIrregular,irregularityReasons,
    cycleStage, developmentallyNormal, bleedEpisodes,
    postpartumActive, postpartumSince, lamLikelyEffective,
    // breastfeeding (2026-09-22): the flag she reported, exposed read-only so consumers stop
    // re-deriving it from the raw profile. daily-actions.js's life-stage gate is the first caller —
    // it withholds herbal and supplement suggestions while she is breastfeeding, and a gate reading
    // the profile directly would be a second opinion about a state analyze() already resolves.
    // Additive. It is the RAW reported flag, deliberately not ANDed with postpartumActive: nursing
    // routinely outlasts the postpartum window, and the day that window expires is not the day an
    // herb becomes appropriate to volunteer.
    breastfeeding: exclusivelyBreastfeeding,
    pregnantActive, pregnantSince, predictionsSuspended, unusuallyLongCycle, perimenopausePregnancyNote, recentPregnancyEnd, noPeriodNote, noPeriodAskNote, emergencyPillLateNote, missedDoseNoBleedNote, bleedAfterLongGap, postcoitalBleedNote, betweenPeriodsBleedNote, offPeriodPainNote, heavyFlowNote,
    contraceptionMethod, contraceptionActive, contraceptionSince, contraceptionStoppedAt, justStoppedContraception,
    emergencyContraceptionActive, emergencyContraceptionTakenOn: ecTakenOn, emergencyContraceptionType: emergencyContraception?.type ?? null,
    missedDoseActive, missedDoseManuallyActive, missedDoseLoggedOn,
    perimenopauseEarlySignal, perimenopauseLateSignal, perimenopauseSignalDetected,
    drspSpans, drspItems,
    pbacMenorrhagiaSignal, latestPbacTotal, pbacHeavyBleedContext, pbacMenorrhagiaNearMenarche,
  };
}

// Annual well-woman visit reminder (ACOG recommends a yearly visit). Pure + tested.
// Returns true ONLY when at least one visit is logged AND the most recent one is at least
// DOCTOR_VISIT_DUE_DAYS old. With zero visits logged it returns false and never fires — there's
// no reliable baseline (not onboarding, not first period) to anchor an annual clock to, so we
// don't start counting until the user logs a real visit. The buffer is ~13 months, not exactly
// 365, so the nudge isn't naggy the day the year ticks over. Invalid/garbage entries are ignored.
const DOCTOR_VISIT_DUE_DAYS=390;
function lastDoctorVisit(doctorVisits){
  if(!Array.isArray(doctorVisits)) return null;
  const valid=doctorVisits.filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d));
  return valid.length ? valid.reduce((m,d)=>d>m?d:m) : null;
}
function doctorVisitDue(doctorVisits, today){
  const last=lastDoctorVisit(doctorVisits);
  return last!==null && diff(last, today) >= DOCTOR_VISIT_DUE_DAYS;
}

// Push schedule for the annual visit (users' report 2026-10-05): a month ahead, then 7, 5 and 3
// days ahead, then on the anniversary itself. Returns the days left on a reminder day, else null.
// Same "no logged visit => no clock" rule as doctorVisitDue. The in-app banner keeps its own
// ~13-month buffer; this only decides which days the lock screen hears about it.
const DOCTOR_VISIT_INTERVAL_DAYS=365;
const DOCTOR_VISIT_REMIND_DAYS_BEFORE=[30,7,5,3,0];
function doctorVisitReminderDaysLeft(doctorVisits, today){
  const last=lastDoctorVisit(doctorVisits);
  if(last===null) return null;
  const daysLeft=DOCTOR_VISIT_INTERVAL_DAYS-diff(last, today);
  return DOCTOR_VISIT_REMIND_DAYS_BEFORE.includes(daysLeft) ? daysLeft : null;
}

const _FLOW_SET=new Set(['spotting','light','medium','heavy']);
const _LH_SET=new Set(['negative','positive','peak']);
// 'moist' added 2026-12-05 (worklist item 9). An older build drops it on import (docs/EXPORT_SCHEMA.md).
const _MUCUS_SET=new Set(['dry','moist','sticky','creamy','eggwhite']); // mirror MUCUS_TYPES ids in symptoms.jsx
// Discharge character (2026-08-30) — a pathology axis, NOT a fertility one. See sanitizeEntry's
// `discharge` comment for why this must never be merged into _MUCUS_SET. The state names are the
// vaginitis network's own (src/expert/knowledge/vaginitis.js DischargeConsistency / PerceivedMalodor)
// so the two vocabularies cannot drift; `normal` is the explicit "I looked and it seemed usual"
// answer, which is real information and must stay distinct from "didn't say".
const DISCHARGE_CONSISTENCY_IDS=['thick_curd_white','thin_gray','frothy_yellow_green','normal'];
const DISCHARGE_ODOR_IDS=['fishy','yeasty_sweet','none'];
const _DISCHARGE_CONSISTENCY_SET=new Set(DISCHARGE_CONSISTENCY_IDS);
const _DISCHARGE_ODOR_SET=new Set(DISCHARGE_ODOR_IDS);
const _DISTURB_SET=new Set(['illness','alcohol','poor_sleep','late_wake','travel','stress','fasting']); // mirror DISTURBANCES ids in App.jsx
// ---------------------------------------------------------------------------
// SCHEMA VERSION — increment when a day-entry field is renamed or removed.
// Adding new optional fields or widening a range does NOT need a bump.
// ---------------------------------------------------------------------------
// Backup-file format contract: docs/EXPORT_SCHEMA.md. Bumping this REQUIRES a migrateBackup step,
// a row in that doc's version-history table, and a vector in test/migrate-backup.test.js.
const SCHEMA_VERSION=4;
function _inferSchema(j){
  if(typeof j.schemaVersion==='number') return j.schemaVersion;
  if(j.v===2) return 2;
  return 1;
}
// Deterministic, pure migration: takes a raw parsed backup object,
// returns {days, deleted, schemaVersion:SCHEMA_VERSION}.
// Always runs BEFORE sanitizeDays so the sanitizer sees current field names.
function migrateBackup(j){
  let sv=_inferSchema(j);
  let days={...( j.days||{})}, deleted={...(j.deleted||{})};
  if(sv<2){
    const out={};
    for(const k in days){
      const e={...days[k]};
      if(typeof e.cramp==='number'&&e.cramp>0){
        e.symptoms=Array.isArray(e.symptoms)?[...e.symptoms]:[];
        if(!e.symptoms.includes('cramps')) e.symptoms.push('cramps');
      }
      delete e.cramp;
      out[k]=e;
    }
    days=out; sv=2;
  }
  if(sv<3){ sv=3; }
  // sv<4: purely additive — `drsp` is a new optional field on day entries. No transform needed.
  if(sv<4){ sv=4; }
  return {days, deleted, schemaVersion:sv};
}
// Whether a day's entry represents genuine daily logging — NOT just "flow is set", which is what
// notifEngine.check's daily-log reminder and feed.js's matching in-app card each independently
// (and identically) used to check. That definition is too narrow: `flow` is only ever set on
// bleeding days, but a symptothermal user (trackingGoal 'prevent'/'conceive') is expected to log
// BBT + mucus EVERY day regardless of period status (see profileControls.js's rankLogControls).
// For her, the old check meant the reminder claimed "you haven't logged anything today" every
// single non-period day, even on a day she'd already logged BBT and mucus that morning — reported
// 2026-08-18, confirmed by reading both call sites. flow is one signal among several, not a stand-in
// for all of them; every field sanitizeEntry accepts as real per-day data counts here too.
// sanitizeEntry does not drop empty containers (e.g. `symptoms:[]` or `notes:''` both survive it as
// present keys — see its own comments), so this checks for a genuinely non-empty value in each
// field rather than just key presence, to avoid the opposite false positive.
function hasLoggedDay(entry){
  if(!entry||typeof entry!=='object') return false;
  if(entry.flow!=null) return true;
  if(typeof entry.bbt==='number') return true;
  if(typeof entry.mucus==='string') return true;
  if(typeof entry.lh==='string') return true;
  if(typeof entry.energy==='number') return true;
  if(Array.isArray(entry.symptoms)&&entry.symptoms.length) return true;
  if(Array.isArray(entry.pmsSymptoms)&&entry.pmsSymptoms.length) return true;
  if(Array.isArray(entry.postSymptoms)&&entry.postSymptoms.length) return true;
  if(Array.isArray(entry.disturbances)&&entry.disturbances.length) return true;
  if(entry.sympLevels&&Object.keys(entry.sympLevels).length) return true;
  if(entry.pain&&Object.keys(entry.pain).length) return true;
  if(entry.drsp&&Object.keys(entry.drsp).length) return true;
  if(entry.pbac) return true; // sanitizeEntry only keeps this key when at least one count > 0
  if(entry.sex&&typeof entry.sex.happened==='boolean') return true;
  if(entry.notPeriod===true || entry.isPeriod===true) return true;
  if(typeof entry.notes==='string'&&entry.notes.trim().length) return true;
  return false;
}
// WaLIDD-style dysmenorrhea summary (added 2026-10-10) — COMPUTED, NOT SHOWN. Nothing renders it
// yet: it exists so the numbers can be shown to clinicians on real test data before anyone decides
// whether it belongs in the doctor report. Same posture as personalLutealRaw.
//
// WaLIDD (Teherán et al. 2018, Int J Womens Health, doi 10.2147/IJWH.S143510): four items scored
// 0-3 — Working ability, Location, Intensity, Days of pain — total 0-12; the paper's bands are
// 0 none, 1-4 mild, 5-7 moderate, 8-12 severe. ⚠️ It was validated as a RECALL QUESTIONNAIRE in
// 585 medical students at one university, NOT as an aggregate of daily diary entries, so every
// item mapping below is a Dashtan adaptation (the constants provenance record, WaLIDD entry):
//   W  impact on activities: 0 never limited, 1 only 'limited', 2 'stopped' on one day, 3 'stopped'
//      on two or more days. The paper's item is a frequency (never .. always); ours counts days.
//   L  distinct WaLIDD sites. PainCard's lower_abdomen and pelvic both map to the paper's "lower
//      abdomen", lower_back to "lumbar"; upper_abdomen is not a WaLIDD site. PainCard cannot record
//      the paper's other two sites (lower limbs, inguinal), so L can never exceed 2 here — a known
//      UNDER-count, never an over-count.
//   I  the episode's maximum pain.severity (1-3), used directly.
//   D  pain days in the window: 1-2 -> 1, 3-4 -> 2, 5+ -> 3 (the paper's own bands).
// Window: the episode plus WALIDD_PRE_ONSET_DAYS before it, so cramping logged the day before flow
// counts as part of the same period (⚠️ a Dashtan choice, no source verified). Returns null when no day in the
// window has a severity — no data is not "no dysmenorrhea". `missing` lists items she never
// answered (impact, location), which score 0 rather than being guessed.
const WALIDD_PRE_ONSET_DAYS=1;
const WALIDD_SITE_OF_LOCATION=Object.freeze({lower_abdomen:'lowerAbdomen', pelvic:'lowerAbdomen', lower_back:'lumbar'});
function waliddDaysItem(painDays){
  if(painDays>=5) return 3;
  if(painDays>=3) return 2;
  return 1;
}
function waliddWorkItem(stoppedDays, anyLimited){
  if(stoppedDays>=2) return 3;
  if(stoppedDays===1) return 2;
  return anyLimited ? 1 : 0;
}
function waliddFor(days, episode){
  let painDays=0, maxSeverity=0, stoppedDays=0, anyLimited=false, impactAnswered=false, locationAnswered=false;
  const sites=new Set();
  for(let iso=addISO(episode.start,-WALIDD_PRE_ONSET_DAYS); iso<=episode.end; iso=addISO(iso,1)){
    const pain=days[iso]&&days[iso].pain;
    if(!pain) continue;
    // impact is read before the severity gate, as painPatternNote does: "it stopped my day" is
    // evidence even on a day she skipped the severity row.
    if(pain.impact){ impactAnswered=true; if(pain.impact==='stopped') stoppedDays++; if(pain.impact==='limited') anyLimited=true; }
    if(typeof pain.severity!=='number') continue;
    painDays++;
    maxSeverity=Math.max(maxSeverity, pain.severity);
    if(pain.location){ locationAnswered=true; if(WALIDD_SITE_OF_LOCATION[pain.location]) sites.add(WALIDD_SITE_OF_LOCATION[pain.location]); }
  }
  if(!painDays) return null;
  const w=waliddWorkItem(stoppedDays, anyLimited), l=sites.size, i=maxSeverity, d=waliddDaysItem(painDays);
  const missing=[];
  if(!impactAnswered) missing.push('w');
  if(!locationAnswered) missing.push('l');
  return { score:w+l+i+d, w, l, i, d, missing };
}

// Which markers backed a completed cycle's ovulation (added 2026-10-10) — COMPUTED, NOT SHOWN.
// The npj Women's Health 2026 scoping review (doi 10.1038/s44294-026-00146-7) names inconsistent
// ovulation-estimation methods as a main reason studies disagree, and a clinician reading a cycle
// table needs to know whether "ovulation" was measured or merely inferred from length. Returns a
// subset of ['bbt','lh','mucus'] in that fixed order; [] means no marker at all (length-only).
// 'bbt' uses detectThermalShift exactly as ovulationEvaluation does; 'lh' is a positive or peak
// test; 'mucus' is eggwhite. Presence only — this does not claim the markers agree with each other.
function ovulationEvidenceFor(days, start, nextStart){
  const evidence=[];
  if(detectThermalShift(days, start, nextStart)) evidence.push('bbt');
  let lh=false, mucus=false;
  for(let iso=start; iso<nextStart; iso=addISO(iso,1)){
    const dd=days[iso];
    if(!dd) continue;
    if(dd.lh==='peak'||dd.lh==='positive') lh=true;
    if(dd.mucus==='eggwhite') mucus=true;
  }
  if(lh) evidence.push('lh');
  if(mucus) evidence.push('mucus');
  return evidence;
}

// Pain-card enums shared by sanitizeEntry and painPatternNote (added 2026-09-24). Values are keys,
// never labels. 'not_helped' and 'stopped' are the two the note reads: persistence despite
// treatment and functional impact are the discriminators NICE NG73 §1.3 and the adolescent
// literature name ("period-related pain affecting daily activities"; "initial management is not
// effective"), and the two Dashtan could not compute before because it never asked.
const PAIN_RELIEF_VALUES=Object.freeze(['not_taken','helped','not_helped']);
const PAIN_IMPACT_VALUES=Object.freeze(['none','limited','stopped']);

function sanitizeEntry(e){
  if(!e||typeof e!=='object') return null;
  const o={};
  if(typeof e.flow==='string'&&_FLOW_SET.has(e.flow)) o.flow=e.flow;
  // Integer scales (energy 1-5, sympLevels 1-3, pain.severity 1-3): the UI only ever writes whole
  // steps, and the native ports hold them as integers, so a fractional value is malformed input and
  // is dropped like any other (2026-10-21; before, 2.5 survived here and nowhere else).
  if(Number.isInteger(e.energy)&&e.energy>=1&&e.energy<=5) o.energy=e.energy;
  if(Array.isArray(e.symptoms)) o.symptoms=e.symptoms.filter(s=>typeof s==='string').slice(0,60);
  if(Array.isArray(e.pmsSymptoms)) o.pmsSymptoms=e.pmsSymptoms.filter(s=>typeof s==='string').slice(0,60);
  if(Array.isArray(e.postSymptoms)) o.postSymptoms=e.postSymptoms.filter(s=>typeof s==='string').slice(0,60);
  if(e.sympLevels&&typeof e.sympLevels==='object'){o.sympLevels={};for(const k in e.sympLevels){const v=e.sympLevels[k];if(Number.isInteger(v)&&v>=1&&v<=3)o.sympLevels[k]=v;}}
  if(typeof e.bbt==='number'&&e.bbt>=30&&e.bbt<=45) o.bbt=e.bbt;
  if(typeof e.lh==='string'&&_LH_SET.has(e.lh)) o.lh=e.lh;
  if(typeof e.mucus==='string'&&_MUCUS_SET.has(e.mucus)) o.mucus=e.mucus;
  // Discharge CHARACTER (added 2026-08-30, audit item C3) — deliberately a SEPARATE field from
  // `mucus` above, and this separation is the whole point rather than an implementation detail.
  // `mucus` is a FERTILITY ladder (dry/moist/sticky/creamy/eggwhite, Billings/Sensiplan): `eggwhite` is
  // the fertile-window signal that detectThermalShift's corroboration, rankLogControls and every
  // prevent/conceive user depend on. `discharge` is a PATHOLOGY axis on a different dimension
  // (consistency + odour). Folding one into the other — which they superficially invite, both
  // being "what discharge is like today" — would destroy the fertile-window signal for the users
  // who need it most. They are two measurements of the same substance answering different
  // questions, and they must stay two fields.
  //
  // Both sub-fields are individually optional: she may notice an odour and have nothing to say
  // about consistency, or the reverse. An empty object is dropped entirely rather than stored.
  if(e.discharge&&typeof e.discharge==='object'){
    const od={};
    if(typeof e.discharge.consistency==='string'&&_DISCHARGE_CONSISTENCY_SET.has(e.discharge.consistency)) od.consistency=e.discharge.consistency;
    if(typeof e.discharge.odor==='string'&&_DISCHARGE_ODOR_SET.has(e.discharge.odor)) od.odor=e.discharge.odor;
    if(Object.keys(od).length) o.discharge=od;
  }
  if(Array.isArray(e.disturbances)) o.disturbances=e.disturbances.filter(s=>typeof s==='string'&&_DISTURB_SET.has(s));
  if(e.hormonalContraception===true) o.hormonalContraception=true;
  if(e.notPeriod===true) o.notPeriod=true; // Task 2: optional, reversible "this wasn't a real period" override
  if(e.isPeriod===true && e.notPeriod!==true) o.isPeriod=true; // 2026-12-23: «this was my period», the reverse of notPeriod
  if(e.noMissedPeriod===true) o.noMissedPeriod=true; // 2026-10-28: she confirmed the cycle starting here had no unlogged period
  // Sexual activity. `happened` must be a strict boolean to keep the field at all. `protected`
  // is only meaningful when happened===true AND it's a strict boolean; otherwise it's forced to
  // null (so "no sex" or "didn't say" never carries a stray protection value). Privacy-sensitive
  // category — sanitized like everything else so a malformed import can't smuggle other shapes in.
  if(e.sex&&typeof e.sex==='object'&&typeof e.sex.happened==='boolean'){
    o.sex={happened:e.sex.happened, protected:(e.sex.happened===true&&typeof e.sex.protected==='boolean')?e.sex.protected:null};
  }
  if(typeof e.notes==='string') o.notes=e.notes.slice(0,2000);
  if(typeof e._m==='number'&&isFinite(e._m)) o._m=e._m;
  // Structured pelvic/abdominal pain entry — separate from flat chip symptoms.
  // Stores location, side, severity, duration and optional note.
  if(e.pain&&typeof e.pain==='object'){
    const p=e.pain; const op={};
    if(['left','right','center','unsure'].includes(p.side)) op.side=p.side;
    if(['upper_abdomen','lower_abdomen','pelvic','lower_back'].includes(p.location)) op.location=p.location;
    if(Number.isInteger(p.severity)&&p.severity>=1&&p.severity<=3) op.severity=p.severity;
    if(['brief','hours','all_day'].includes(p.duration)) op.duration=p.duration;
    // relief/impact (added 2026-09-24): did a painkiller help, did the pain stop her usual
    // activities. Unknown values are dropped individually, like every other pain field — an older
    // app importing a newer backup loses only these two keys, never the whole pain entry.
    if(PAIN_RELIEF_VALUES.includes(p.relief)) op.relief=p.relief;
    if(PAIN_IMPACT_VALUES.includes(p.impact)) op.impact=p.impact;
    // radiatesToLeg (added 2026-11-18): the pain shoots down the leg. Only `true` is stored; absence
    // means "not reported", never "no". Recorded for her and her doctor — no engine rule reads it,
    // because leg pain alone is common and points at no single cause.
    if(p.radiatesToLeg===true) op.radiatesToLeg=true;
    if(typeof p.note==='string'&&p.note.length>0) op.note=p.note.slice(0,80);
    if(Object.keys(op).length) o.pain=op;
  }
  // DRSP severity ratings — keys are canonical DRSP item numbers (strings "1"–"24"), values 1–6.
  // Absent key ≠ rated-1: missing means unrated, which C-PASS treats as insufficient data (§6.4).
  // Kept separate from sympLevels (1–3) — the two scales are incompatible and must never merge.
  if(e.drsp&&typeof e.drsp==='object'){
    o.drsp={};let n=0;
    for(const k in e.drsp){if(n>=24)break;
      const num=Number(k);const v=e.drsp[k];
      if(Number.isInteger(num)&&num>=1&&num<=24&&typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=6){o.drsp[String(num)]=v;n++;}
    }
    if(!n) delete o.drsp;
  }
  // PBAC/Higham tally (added 2026-08-09) — see PBAC_WEIGHTS's own comment for the citation. Same
  // "sanitize drops, it does not clamp" posture as every ranged field in this function
  // (EXPORT_SCHEMA.md): a present-but-malformed group (wrong type, non-integer, negative, or an
  // absurd count) drops the WHOLE `pbac` field for the day rather than silently defaulting just
  // that value to 0, so a garbled import never masquerades as "she logged nothing heavier than
  // normal." A group that's simply ABSENT (never touched in the UI) defaults to all-zero counts —
  // that's the ordinary "didn't use any of these today" case, not malformed input.
  if(e.pbac!==undefined){
    const validCount=v=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=20;
    const sanitizeGroup=(raw,keys)=>{
      if(raw===undefined) return keys.reduce((acc,k)=>{acc[k]=0;return acc;},{});
      if(!raw||typeof raw!=='object') return null;
      const out={};
      for(const k of keys){
        const v=raw[k];
        if(v===undefined){ out[k]=0; continue; }
        if(!validCount(v)) return null;
        out[k]=v;
      }
      return out;
    };
    const pads=e.pbac&&typeof e.pbac==='object'?sanitizeGroup(e.pbac.pads,['light','moderate','soaked']):null;
    const tampons=e.pbac&&typeof e.pbac==='object'?sanitizeGroup(e.pbac.tampons,['light','moderate','soaked']):null;
    const clots=e.pbac&&typeof e.pbac==='object'?sanitizeGroup(e.pbac.clots,['small','large']):null;
    const floodingRaw=e.pbac&&typeof e.pbac==='object'?e.pbac.flooding:undefined;
    const flooding=floodingRaw===undefined?0:(validCount(floodingRaw)?floodingRaw:null);
    if(e.pbac&&typeof e.pbac==='object'&&pads&&tampons&&clots&&flooding!==null){
      const hasAny=Object.values(pads).some(v=>v>0)||Object.values(tampons).some(v=>v>0)||Object.values(clots).some(v=>v>0)||flooding>0;
      if(hasAny) o.pbac={pads,tampons,clots,flooding};
    }
  }
  return Object.keys(o).length?o:null;
}
// Enabled-symptoms whitelist. null = all symptoms shown (backwards compat). An array of ids
// limits the chip grid to those ids; already-selected symptoms are always shown regardless.
function sanitizeEnabledSymptoms(raw){
  if(!Array.isArray(raw)) return null;
  const valid=raw.filter(s=>typeof s==='string'&&s.length>0);
  return valid.length>0?valid:null;
}
function sanitizeDays(raw){
  const out={}; if(!raw||typeof raw!=='object') return out;
  for(const k in raw){ if(!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue; const e=sanitizeEntry(raw[k]); if(e) out[k]=e; }
  return out;
}
function sanitizeDeleted(raw){
  const out={}; if(!raw||typeof raw!=='object') return out;
  for(const k in raw){ if(/^\d{4}-\d{2}-\d{2}$/.test(k)&&typeof raw[k]==='number'&&isFinite(raw[k])) out[k]=raw[k]; }
  return out;
}
// Doctor-visit list: keep only valid ISO date strings, dedup, sort ascending. Tolerates a
// non-array (returns []), so a corrupt/legacy blob can't break load or feed the reminder bad data.
function sanitizeVisits(raw){
  if(!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
}
// Backup-import sanitizers for the profile-level clinical state fields added 2026-08-06 to close
// EXPORT_SCHEMA.md's disclosed gap (contraception/postpartum/pregnancy state was never in the
// backup file at all, unlike days/deleted/doctorVisits
// entry). Same defensive posture as sanitizeDays/sanitizeVisits above: an import file is untrusted
// input, and a malformed value here shouldn't corrupt or crash analyze(), it should just fall back
// to "no data" the same way a missing field always has.
const _ISO_DATE_RE=/^\d{4}-\d{2}-\d{2}$/;
// 'copperIud' added 2026-08-16. NOTE the cross-version hazard this creates, disclosed in
// docs/EXPORT_SCHEMA.md: an unknown method makes this function return null for the WHOLE state
// object, so a backup written by this build and restored on an older one silently drops her entire
// contraception record rather than just the method string. Additive-only forward (an older backup
// restores fine here); the loss is backward, and is why new buckets are not free.
const _CONTRACEPTION_METHODS=['shortActing','larc','injectable','copperIud'];
function sanitizeContraceptionState(raw){
  if(!raw||typeof raw!=='object') return null;
  const {method,since,stoppedAt}=raw;
  if(!_CONTRACEPTION_METHODS.includes(method)) return null;
  if(typeof since!=='string'||!_ISO_DATE_RE.test(since)) return null;
  if(stoppedAt!=null&&(typeof stoppedAt!=='string'||!_ISO_DATE_RE.test(stoppedAt))) return null;
  return {method,since,stoppedAt:stoppedAt??null};
}
// contraceptionHistory: array of PAST, already-CLOSED episodes (added 2026-08-06 — see the
// contraceptionState.history param comment on analyze()). Each entry validated the same way as the
// current episode, but a null/missing stoppedAt is rejected outright here (unlike
// sanitizeContraceptionState) — a "closed" episode with no close date is a contradiction, not a
// legitimate edge case, for this array specifically. Capped defensively; no realistic user
// approaches this many distinct contraception episodes.
function sanitizeContraceptionHistory(raw){
  if(!Array.isArray(raw)) return [];
  return raw.map(sanitizeContraceptionState).filter(ep=>ep&&ep.stoppedAt).slice(-24);
}
function sanitizeEmergencyContraception(raw){
  if(!raw||typeof raw!=='object') return null;
  const {takenOn,type}=raw;
  if(typeof takenOn!=='string'||!_ISO_DATE_RE.test(takenOn)) return null;
  if(type!=='lng'&&type!=='upa') return null;
  return {takenOn,type};
}
function sanitizeMissedContraceptionDose(raw){
  if(!raw||typeof raw!=='object') return null;
  const {loggedOn}=raw;
  if(typeof loggedOn!=='string'||!_ISO_DATE_RE.test(loggedOn)) return null;
  return {loggedOn};
}
// Profile object (added 2026-08-16 — PROFILE_ONBOARDING_SPEC.md §6). One persisted top-level
// field holding the answers onboarding collects that LOGS CAN NEVER REVEAL: life stage, when
// menarche was, what she wants from the app, and how much she'll log daily. Everything the engine
// can measure for itself (regularity, cycle length, which symptoms actually recur) is deliberately
// NOT in here — §4's governing principle, and what bounds the question count by construction.
//
// The existing top-level fields (trackingGoal, cycleStage, perimenopauseFlag, pregnantSince,
// postpartumSince, contraception, drspEnabled, enabledSymptoms) stay AUTHORITATIVE — the engine and
// every existing consumer keep reading exactly what they read before. `profile.lifeStage` is a
// derived mirror that onboarding and the profile editor rewrite alongside those fields; it exists
// so the UI can ask "what kind of user is this" in one place instead of reassembling it from five
// booleans. Deciding it the other way round would have meant re-testing the pregnancy/postpartum
// prediction-suspension paths, which is the highest-stakes code in the app, for no user-visible
// gain. See §13: "the profile writes into existing fields".
const PROFILE_LIFE_STAGES=['menarche','reproductive','perimenopause','pregnant','postpartum','undisclosed'];
const PROFILE_INTENTS=['literacy','avoid','conceive','symptoms','patterns','bleeding','clinical','undecided'];
const PROFILE_EFFORTS=['minimal','moderate','full'];
const PROFILE_VERSION=1;
const _ISO_MONTH_RE=/^\d{4}-(0[1-9]|1[0-2])$/;
// Outer bound on a plausible menarche month. Not a clinical threshold — a crude sanity filter so a
// corrupted or hostile value can't hand diff() an absurd span. 50 years covers any user for whom
// developmentallyNormal could conceivably still be live, with enormous margin.
const MENARCHE_MAX_YEARS_AGO=50;
function sanitizeMenarcheApprox(raw){
  if(typeof raw!=='string'||!_ISO_MONTH_RE.test(raw)) return null;
  const t=todayISO();
  if(raw>t.slice(0,7)) return null;                                   // future — diff() would go negative
  if(diff(`${raw}-01`, t) > MENARCHE_MAX_YEARS_AGO*366) return null;  // implausibly long ago
  return raw;
}
// Total by construction: never throws, and returns a fully-populated object for ANY input that is
// an object at all, so no consumer has to defend against a half-built profile. Unknown lifeStage/
// intents/effort values fall back to the neutral defaults rather than being preserved — an import
// file is untrusted input, same posture as sanitizeEntry/sanitizeContraceptionState above.
//
// `version` is stamped to PROFILE_VERSION rather than preserved, because THIS FUNCTION IS the
// migration: it normalises any older shape to the current one (missing fields defaulted, unknown
// fields dropped). When a v2 exists it will branch on raw.version here before normalising. The
// same hazard the copperIud bucket has applies in the other direction — a v2 profile restored on a
// v1 build is silently downgraded to what v1 understands — so keep new profile fields additive.
function sanitizeProfile(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)) return null;
  const intents = Array.isArray(raw.intents)
    ? [...new Set(raw.intents.filter(i=>PROFILE_INTENTS.includes(i)))]
    : [];
  const isoOrNull = v => (typeof v==='string' && _ISO_DATE_RE.test(v)) ? v : null;
  return {
    lifeStage: PROFILE_LIFE_STAGES.includes(raw.lifeStage) ? raw.lifeStage : 'undisclosed',
    menarcheApprox: sanitizeMenarcheApprox(raw.menarcheApprox),
    intents,
    effort: PROFILE_EFFORTS.includes(raw.effort) ? raw.effort : 'minimal',
    version: PROFILE_VERSION,
    completedAt: isoOrNull(raw.completedAt),
    lastReviewedAt: isoOrNull(raw.lastReviewedAt),
    // Anchors the fast log's two-cycle DRSP prompt window (added 2026-08-16). Absent on every
    // profile written before that date, which sanitizes to null — and null means "no window", i.e.
    // the pre-existing unlimited behaviour. An older build reading a newer backup drops the key and
    // gets the same unlimited prompt, so this is safe in both directions.
    drspPromptSince: isoOrNull(raw.drspPromptSince),
    // When she switched to «بارداری می‌خوام» (added 2026-09-24) — anchors the "when to get fertility
    // help" card (profileControls.js fertilityHelpNote). Lives in the profile, not top-level, so
    // DECOY_PROFILE hides it with everything else that says she is trying to conceive. Absent on
    // older profiles, which sanitizes to null: no card, the safe direction.
    conceiveSince: isoOrNull(raw.conceiveSince),
  };
}

function sanitizePostpartum(raw){
  if(!raw||typeof raw!=='object') return null;
  const {since,breastfeeding}=raw;
  if(typeof since!=='string'||!_ISO_DATE_RE.test(since)) return null;
  return {since,breastfeeding:breastfeeding===true};
}
// postpartumHistory: array of PAST, already-superseded postpartum episodes (added 2026-08-09 —
// see the `postpartum.history` param comment on analyze()). Only `since` is kept — a closed
// episode's breastfeeding status has no bearing on anything once it's superseded (LAM only ever
// applies to the CURRENT episode). Capped defensively, same limit/reasoning as
// sanitizeContraceptionHistory.
function sanitizePostpartumHistory(raw){
  if(!Array.isArray(raw)) return [];
  return raw
    .map(ep=>(ep&&typeof ep==='object'&&typeof ep.since==='string'&&_ISO_DATE_RE.test(ep.since))?{since:ep.since}:null)
    .filter(Boolean)
    .slice(-24);
}
// pregnancyHistory (added 2026-09-24) — see the `pregnancyHistory` param comment on analyze().
// Keeps ONLY {since, endedOn}: any other key a hand-edited or future backup carries is dropped, so
// nothing but the two dates can ever be persisted here. endedOn before since is garbage, not a
// swapped pair — dropped rather than repaired. Capped like the other history arrays.
function sanitizePregnancyHistory(raw){
  if(!Array.isArray(raw)) return [];
  return raw
    .map(ep=>(ep&&typeof ep==='object'
      &&typeof ep.since==='string'&&_ISO_DATE_RE.test(ep.since)
      &&typeof ep.endedOn==='string'&&_ISO_DATE_RE.test(ep.endedOn)
      &&ep.endedOn>=ep.since)?{since:ep.since,endedOn:ep.endedOn}:null)
    .filter(Boolean)
    .slice(-24);
}
function sanitizePregnantSince(raw){
  return (typeof raw==='string'&&_ISO_DATE_RE.test(raw))?raw:null;
}
// "What to include in the medical report" flags. Privacy-sensitive categories default to OFF
// (excluded) — only a strict `true` opts a category in. Built as a map so future fields (notes,
// etc.) slot in without rearchitecting. Unknown keys are dropped.
// drspDetail (2026-10-02): the full multi-page daily DRSP grid. With `drsp` alone the report now
// prints a one-table C-PASS summary; the grid is a second, separate opt-in.
const _REPORT_INCLUDE_KEYS=['sex','notes','drsp','drspDetail'];
function sanitizeReportInclude(raw){
  const o={sex:false};
  if(raw&&typeof raw==='object'){ _REPORT_INCLUDE_KEYS.forEach(k=>{ if(raw[k]===true) o[k]=true; }); }
  return o;
}

// Test / doctor-profile / doctor-visit-note archive (added 2026-08-07, the Data-tab redesign) —
// three NEW persisted arrays, deliberately separate from two pre-existing, differently-scoped
// fields they might sound like duplicates of:
//   - `doctorVisits` (plain ISO date strings) already exists and drives `doctorVisitDue`/the
//     annual-checkup reminder — untouched here. `visitRecords` below is a richer per-visit JOURNAL
//     (notes + optional attachment + optional linked doctor), a different purpose, so it doesn't
//     reuse or replace that shape.
//   - `contraceptionState` (DayEditor-owned, method/since/stoppedAt) already models "am I on
//     birth control right now" for the engine. `tests` below is unrelated — lab/pregnancy/hormone
//     test RESULTS, not a contraception method — and has zero engine/analyze() consumer.
// All three are pure archive data: analyze() never reads them, so unlike most sanitizers in this
// file they exist only to keep imported/restored backup data well-shaped, not to protect a
// downstream clinical calculation. `attachmentId` (on tests/visitRecords) is a foreign key into the
// separate `attachments` store (src/attachments.js) — the binary/base64 content deliberately never
// lives in this array, for the same reason it isn't part of App.jsx's main profile object.
const MAX_ARCHIVE_RECORDS=1000; // defensive cap; not a realistic usage ceiling for a single user
function genRecordId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,10); }
function _sanitizeAttachmentId(v){ return (typeof v==='string'&&v.length>0&&v.length<200)?v:null; }
function sanitizeTests(raw){
  if(!Array.isArray(raw)) return [];
  const out=[];
  for(const r of raw){
    if(!r||typeof r!=='object') continue;
    const {id,date,category,label,attachmentId,createdAt}=r;
    if(typeof date!=='string'||!_ISO_DATE_RE.test(date)) continue;
    out.push({
      id:(typeof id==='string'&&id)?id:genRecordId(),
      date,
      category:typeof category==='string'?category.slice(0,60):'',
      label:typeof label==='string'?label.slice(0,120):'',
      attachmentId:_sanitizeAttachmentId(attachmentId),
      createdAt:(typeof createdAt==='number'&&isFinite(createdAt))?createdAt:Date.now(),
    });
  }
  return out.slice(-MAX_ARCHIVE_RECORDS);
}
function sanitizeDoctors(raw){
  if(!Array.isArray(raw)) return [];
  const out=[];
  for(const r of raw){
    if(!r||typeof r!=='object') continue;
    const {id,name,phone,address,createdAt}=r;
    if(typeof name!=='string'||!name.trim()) continue;
    out.push({
      id:(typeof id==='string'&&id)?id:genRecordId(),
      name:name.slice(0,120),
      phone:typeof phone==='string'?phone.slice(0,40):'',
      address:typeof address==='string'?address.slice(0,300):'',
      createdAt:(typeof createdAt==='number'&&isFinite(createdAt))?createdAt:Date.now(),
    });
  }
  return out.slice(-MAX_ARCHIVE_RECORDS);
}
function sanitizeVisitRecords(raw){
  if(!Array.isArray(raw)) return [];
  const out=[];
  for(const r of raw){
    if(!r||typeof r!=='object') continue;
    const {id,date,doctorId,notes,attachmentId,createdAt}=r;
    if(typeof date!=='string'||!_ISO_DATE_RE.test(date)) continue;
    out.push({
      id:(typeof id==='string'&&id)?id:genRecordId(),
      date,
      doctorId:(typeof doctorId==='string'&&doctorId)?doctorId:null,
      notes:typeof notes==='string'?notes.slice(0,4000):'',
      attachmentId:_sanitizeAttachmentId(attachmentId),
      createdAt:(typeof createdAt==='number'&&isFinite(createdAt))?createdAt:Date.now(),
    });
  }
  return out.slice(-MAX_ARCHIVE_RECORDS);
}
// MRS (Menopause Rating Scale) assessment archive (added 2026-08-09) — see MRS_ITEMS' own comment
// above for the instrument/item/domain design. Shaped like tests/doctors/visitRecords above (an
// id/createdAt-tagged array, capped at MAX_ARCHIVE_RECORDS) rather than like `drsp` — the two look
// superficially similar (both are "1"-"N" item-number-keyed severity maps) but are structurally
// different: `drsp` is a DAILY field on `days[iso]` that analyze() aggregates into cycle-anchored
// spans; an MRS assessment is a periodic, undated-relative-to-any-cycle self-report (retaken every
// few weeks/months, per the screening questionnaires assessment) with its own explicit
// `date`, so it has no natural place inside `days` and analyze() never reads this array — the trend
// display (latest vs. previous assessment) is computed directly off this array in tabs/Insights.jsx,
// the same "archive data, computed at the display layer" posture tests/doctors/visitRecords use.
// `items` is intentionally allowed to be PARTIAL (a respondent who skips one item shouldn't lose the
// whole assessment on import) — mrsScoreFor() already treats a missing item as contributing 0 to the
// total, same "absent means unrated" caveat DRSP's own comment makes about ITS scores, not a claim
// that the missing item's true severity is zero. The entry FORM (MrsSettings.jsx) enforces
// completeness before submit; this sanitizer only guards against malformed import data.
function sanitizeMrsAssessments(raw){
  if(!Array.isArray(raw)) return [];
  const out=[];
  for(const r of raw){
    if(!r||typeof r!=='object') continue;
    const {id,date,items,createdAt}=r;
    if(typeof date!=='string'||!_ISO_DATE_RE.test(date)) continue;
    if(!items||typeof items!=='object') continue;
    const cleanItems={};
    for(const {n} of MRS_ITEMS){
      const v=items[String(n)];
      if(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=4) cleanItems[String(n)]=v;
    }
    if(!Object.keys(cleanItems).length) continue; // no valid items at all — nothing worth keeping
    out.push({
      id:(typeof id==='string'&&id)?id:genRecordId(),
      date,
      items:cleanItems,
      createdAt:(typeof createdAt==='number'&&isFinite(createdAt))?createdAt:Date.now(),
    });
  }
  return out.slice(-MAX_ARCHIVE_RECORDS);
}

// Expert assessments (Bayesian Network triage & safety records) — persistent, validated, max capped.
// sanitizeExpertAssessments was here until 2026-08-30. Removed with the expertAssessments
// archive: nothing persists expert assessments any more, so there is nothing to sanitize on the
// way in. An older backup may still carry the array — backupProfile.js deliberately does not
// read it, which is what stops a removed feature's data resurrecting.

// Editable display name shown at the top of the Data tab ("✏️ Sara" in the mockup) — cosmetic
// only, never read by analyze() or shown anywhere clinical copy is reviewed.
function sanitizeProfileName(raw){
  return (typeof raw==='string')?raw.slice(0,60).trim():'';
}

/// Games/Relax hub settings — small, non-clinical, no history kept (see GAMES_HUB_SPEC.md).
// Whitelisted like every other persisted shape; unknown keys/garbage values fall back to defaults
// rather than being trusted as-is.
const MEMORY_PAIRS=12;
const DEFAULT_GAMES={
  ticTacToe:{difficulty:'hard', wins:0, losses:0, draws:0},
  // fewest moves to clear the board (lower = better); null = never finished. `pairs` records the
  // board size the record was set on: the board grew from 6 to 12 pairs on 2026-10-12, and a
  // 6-pair record (as low as 6 moves) can never be beaten on 12 pairs, so the sanitizer keeps a
  // record only when it was set on the current board.
  memory:{best:null, pairs:MEMORY_PAIRS},
  simon:{best:0},       // longest sequence fully repeated back
  ambient:{lastTrack:null, volume:0.6, favorites:[]}, // favorites: track ids she hearted on the Listen page
  breathing:{pattern:'box', lastUsedAt:null},
  dots:{wins:0, losses:0, draws:0}, // dots-and-boxes against Dashtan (2026-10-12)
};
// ---- Optional bottom-nav tabs (added 2026-08-30) ----
//
// Three tabs are PINNED and unconfigurable — Calendar, Insights, Data — because they are what the
// app is for. Everything else is chosen from this pool, at most MAX_OPTIONAL_TABS at a time.
//
// THE CAP IS WHAT MAKES THE LAYOUT WORK, and it only binds because Games is IN the pool rather than
// pinned on: 3 + 2 = a five-tab maximum, which is what fits a 360px RTL bar with Persian labels.
// If Games were ever pinned again, the cap would allow six and the constraint would stop meaning
// anything. That is the one invariant to preserve if this list changes.
const PINNED_TAB_IDS=['calendar','insights','data'];
// 'twin' was REMOVED from this pool 2026-09-22 when the Twin tab was retired. No migration is
// needed and that is by construction: sanitizeEnabledTabs is TOTAL — it drops any id not in this
// list — so a user who had turned the Twin tab on simply stops having it, and the slot frees up for
// Rest or Screening. The habit engine that was the only reason to keep the tab now renders
// on the Calendar (src/DailyHabit.jsx), which is pinned, so nobody loses the feature with the tab.
// 'wiki' was REMOVED from this pool 2026-11-03, same no-migration argument as 'twin': the wiki
// itself stays, opened as a sub-page (WikiPage.jsx) from the Insights search box and the in-context
// links, which show the same full Wiki component the tab did. The tab was a second door to the same
// room, and while it was on it HID the Insights search box (removed 2026-11-03).
const OPTIONAL_TAB_IDS=['games','screening'];
const MAX_OPTIONAL_TABS=2;
const DEFAULT_ENABLED_TABS=['games','screening'];   // Rest + Screening. Screening joined 2026-11-19; see the one-time promotion in App.jsx's load effect.
// 2026-11-19: a deliberate product decision reverses the "leave a free slot" rule below. The default now fills
// MAX_OPTIONAL_TABS, so a new user swaps a tab rather than adding one.
// History, because this flipped twice in one day. The Digital Twin work shipped ['twin'], which
// silently took the Rest tab away from every existing user — and Rest is where the Twin's own
// breathing actions deep-link to (plan Section 5). That was corrected to ['twin','games'], which
// worked but filled the bar to MAX_OPTIONAL_TABS on a fresh install, leaving a new user no slot
// to choose with. a deliberate product decision (2026-09-21): Rest keeps the default it has always had, and the
// Twin is something she turns on. A feature that reads three months of behaviour out of her own
// usage is a better fit for opt-in than for a default nobody chose.

// TOTAL, like every other sanitizer here: never throws, always returns a valid array. Unknown ids
// are dropped (so a backup from a build that had 'screening' cannot enable a tab this build cannot
// render), duplicates collapse, and the result is capped and ordered by OPTIONAL_TAB_IDS so the bar
// does not reorder itself based on the order she happened to tick the boxes.
// ⚠️ That backup sentence described a path that did not exist until 2026-09-12: `enabledTabs` was
// persisted but was in NEITHER export payload and not in extractProfileFields, so no backup could
// carry a tab id of any kind and this guard had nothing to guard. It is real now — the field is in
// both payloads and restores replace-only — which is the half of the fix worth remembering, since
// the alternative on the table was deleting the claim instead.
// `undefined` means "never set" -> the default; an explicit empty array is a real choice (she turned
// everything optional off) and is preserved as such.
function sanitizeEnabledTabs(raw){
  if(raw===undefined||raw===null) return [...DEFAULT_ENABLED_TABS];
  if(!Array.isArray(raw)) return [...DEFAULT_ENABLED_TABS];
  const seen=new Set(raw.filter(x=>typeof x==='string'&&OPTIONAL_TAB_IDS.includes(x)));
  return OPTIONAL_TAB_IDS.filter(id=>seen.has(id)).slice(0,MAX_OPTIONAL_TABS);
}

// The one ambient-track whitelist (test/ambient-tracks.test.js parses this line).
const AMBIENT_TRACK_IDS=['rain','waves','noise','piano'];
function sanitizeGames(raw){
  const o=JSON.parse(JSON.stringify(DEFAULT_GAMES));
  if(!raw||typeof raw!=='object') return o;
  if(raw.ticTacToe&&typeof raw.ticTacToe==='object'){
    const t=raw.ticTacToe;
    if(t.difficulty==='hard'||t.difficulty==='normal') o.ticTacToe.difficulty=t.difficulty;
    ['wins','losses','draws'].forEach(k=>{ if(typeof t[k]==='number'&&t[k]>=0&&t[k]<100000) o.ticTacToe[k]=Math.floor(t[k]); });
  }
  if(raw.memory&&typeof raw.memory==='object'){
    const m=raw.memory;
    if(m.pairs===MEMORY_PAIRS&&typeof m.best==='number'&&m.best>=MEMORY_PAIRS&&m.best<100000) o.memory.best=Math.floor(m.best);
  }
  if(raw.simon&&typeof raw.simon==='object'){
    const s=raw.simon;
    if(typeof s.best==='number'&&s.best>=0&&s.best<100000) o.simon.best=Math.floor(s.best);
  }
  if(raw.ambient&&typeof raw.ambient==='object'){
    const a=raw.ambient;
    if(AMBIENT_TRACK_IDS.includes(a.lastTrack)) o.ambient.lastTrack=a.lastTrack;
    if(typeof a.volume==='number'&&a.volume>=0&&a.volume<=1) o.ambient.volume=a.volume;
    if(Array.isArray(a.favorites)) o.ambient.favorites=AMBIENT_TRACK_IDS.filter(id=>a.favorites.includes(id));
  }
  if(raw.breathing&&typeof raw.breathing==='object'){
    const b=raw.breathing;
    if(b.pattern==='box'||b.pattern==='478') o.breathing.pattern=b.pattern;
    if(typeof b.lastUsedAt==='string'||b.lastUsedAt===null) o.breathing.lastUsedAt=b.lastUsedAt||null;
  }
  if(raw.dots&&typeof raw.dots==='object'){
    const d=raw.dots;
    ['wins','losses','draws'].forEach(k=>{ if(typeof d[k]==='number'&&d[k]>=0&&d[k]<100000) o.dots[k]=Math.floor(d[k]); });
  }
  return o;
}

// Read/seen state for the in-app notification center (NotifCenter). Shape:
// { "<YYYY-MM-DD:itemId>": {t, title, text, icon, tone} } — the full item content is persisted
// (not just the key) because feed/alert items are re-derived daily from live data; yesterday's
// item can't be regenerated after the data changes, so «Old Notify» history needs a snapshot.
// Pruned to NOTIF_READ_KEEP_DAYS and capped at 200 entries. `now` is injectable for tests.
const NOTIF_READ_KEEP_DAYS = 7;
const _NOTIF_ICON_SET = new Set(['insight','moon','sun','bell','note']);
const _NOTIF_TONE_SET = new Set(['signal','info','plain']);
function sanitizeNotifRead(raw, now = Date.now()) {
  const o = {};
  if (!raw || typeof raw !== 'object') return o;
  const maxAge = NOTIF_READ_KEEP_DAYS * 86400000;
  const entries = [];
  for (const k in raw) {
    if (typeof k !== 'string' || k.length > 80) continue;
    // key format: ISO date + ':' + item id
    if (!/^\d{4}-\d{2}-\d{2}:[\w-]{1,40}$/.test(k)) continue;
    const v = raw[k];
    if (!v || typeof v !== 'object') continue;
    if (typeof v.t !== 'number' || !isFinite(v.t) || v.t <= 0) continue;
    if (v.t > now) continue;             // future timestamps are garbage
    if (now - v.t > maxAge) continue;    // prune old history
    const e = { t: Math.floor(v.t) };
    e.title = typeof v.title === 'string' ? v.title.slice(0, 120) : '';
    e.text = typeof v.text === 'string' ? v.text.slice(0, 600) : '';
    e.icon = _NOTIF_ICON_SET.has(v.icon) ? v.icon : 'insight';
    e.tone = _NOTIF_TONE_SET.has(v.tone) ? v.tone : 'plain';
    entries.push([k, e]);
  }
  entries.sort((a, b) => b[1].t - a[1].t); // newest first, cap total
  entries.slice(0, 200).forEach(([k, e]) => { o[k] = e; });
  return o;
}

// Cross-device sync merge: last-write-wins per DAY using each entry's _m (last-modified)
// timestamp, with tombstones so a delete on one device isn't resurrected by a stale edit
// on another. Returns the merged {days, deleted}.
//
// UNTIL 2026-09-05 THIS FUNCTION HAD NO PRODUCTION CALLER. It was exported, tested (this file's
// tests open "conflict resolution is the highest-stakes correctness requirement in the whole
// storage layer"), and imported by nothing in src/. The real import path — DataTab's applyImport —
// ran a second, inline algorithm that disagreed with this one: it cleared the tombstone for ANY
// imported date, so merge-importing a 30-day-old backup RESURRECTED a day she deleted yesterday.
// Under this app's threat model a deletion is not housekeeping; she is usually removing something
// she does not want on the device.
//
// `preferLocalOnConflict` (added the same day, for that caller) makes a same-date conflict resolve
// to the LOCAL entry regardless of `_m`, which is what a manual merge-import needs and is NOT what
// sync needs. The reason is specific rather than a matter of taste: applyImport stamps an incoming
// entry with `_m: entry._m || now`, so an entry from a file with no timestamp of its own — an old
// backup predating `_m`, or a hand-edited one — arrives looking like the newest write in existence
// and would clobber current on-device data under plain last-write-wins. "Merge never destroys what
// is already here" is the promise that button has always made and should keep making. Tombstone
// handling is unaffected by this flag: that is the half that was actually broken.
function mergeDays(remoteDays={}, localDays={}, remoteDel={}, localDel={}, opts={}){
  const {preferLocalOnConflict=false}=opts;
  const days={}, deleted={};
  const allDel=new Set([...Object.keys(remoteDel||{}),...Object.keys(localDel||{})]);
  allDel.forEach(k=>{ deleted[k]=Math.max(remoteDel[k]||0, localDel[k]||0); });
  const allDates=new Set([...Object.keys(remoteDays||{}),...Object.keys(localDays||{})]);
  allDates.forEach(k=>{
    const r=remoteDays[k], l=localDays[k];
    const best=(l&&r)?((preferLocalOnConflict||((l._m||0)>=(r._m||0)))?l:r):(l||r);
    const bestM=best._m||0;
    // `k in deleted`, not `(deleted[k]||0)`: without a tombstone there is nothing to win a tie. The old
    // test read "no tombstone" as a tombstone at 0, so a day with no `_m` (0 >= 0) was dropped: every
    // onboarding-seeded day, which seedDaysFromOnboarding writes without `_m`, vanished on merge-import
    // (2026-11-14; test/data-tab-import-merge.test.js). The native ports already tested for a tombstone.
    if((k in deleted) && deleted[k]>=bestM){ /* tombstone is newer or tied → stays deleted (delete-wins-on-tie) */ }
    else { days[k]=best; if(deleted[k]) delete deleted[k]; } // entry newer (or re-added) → keep, drop stale tombstone
  });
  return {days, deleted};
}


// ============================================================================
// backtest(days, opts) — retrospective self-validation of the prediction engine.
//
// WHY. analyze()'s tuning constants are hand-chosen and have never been scored against real
// outcomes (AGENTS.md admits this openly). backtest() closes that gap WITHOUT any network,
// account, or shared data: it replays analyze() over the user's OWN history as it stood before
// each real period start, then compares the forecast the engine WOULD have shown to the date
// the period actually arrived. Same core answers two audiences: "how good have MY predictions
// been?" (user card) and "are the tuned constants earning their keep?" (dev harness).
//
// METHOD. For each real period start `starts[i]` (with >= minPriorCycles priors), stand at
// `lead` days before it, hide every entry dated after that snapshot day (so cycle i's own flow
// is never visible — the engine is genuinely forecasting, not peeking), run analyze(), record:
//   - windowHit  : did the actual start land in [predictionEarliest, predictionLatest]?
//                  (open-ended ceiling -> hit if actual >= earliest, i.e. the floor held)
//   - absErr     : |point - actual| in days (point = nextStart when anchored, else window mid)
//   - pending    : was it still an un-anchored window (no confirmed ovulation)?
//   - confidence : the engine's own stated confidence % then, for calibration
//
// BIAS, STATED HONESTLY. Snapshotting a fixed lead before the *actual* event is a mild
// look-ahead in choosing WHEN to sample (in real life we don't know the true date in advance).
// It is NOT a data leak: no entry dated after the snapshot is ever handed to analyze(). Smaller
// leads flatter the engine (the window has tightened), so we report every lead and let the
// optimism show; the user card headlines the ~week-out number, which is what people plan around.
// Nothing here is validated against a population — it is strictly this user's own track record.
//
// Pure + framework-free like the rest of engine.js. Restores the module `today` on exit.
// The fixed half-width, in days, that `backtest()`'s width-independent calibration column scores
// against: a prediction counts as a hit when |point − actual| <= this, whatever window the engine
// happened to draw. 3 is a REPORTING choice, not a validated clinical bar — it is the median window
// the BBT-confirmed cohort earns on its own, so it asks "how often is the app as accurate as its
// best case?", one question with one answer for every band and every user.
//
// Deliberately NOT a param-sweep knob and it must not become one. It cannot change a single
// prediction, a single notification or a single rendered string — it exists only inside the
// diagnostic harness, so sweeping it against prediction error is meaningless by construction. It is
// the measuring stick; sweeping the stick is how the circularity D5 fixed got in.
const CALIBRATION_FIXED_WINDOW_DAYS=3;
function backtest(days, opts={}){
  const {
    trackingGoal='track', cycleStage=null,
    leads=[7,3,1],       // days-before-actual snapshots; headline uses the largest (most honest)
    minPriorCycles=2,    // need at least this many prior intervals before a cycle is scorable
  }=opts;
  const sortedLeads=[...leads].sort((a,b)=>b-a); // largest first so headlineLead is deterministic
  const raw=_getRawToday(); // save module today so a live app is never left pinned to a past date
  try{
    const full=analyze(days, trackingGoal, cycleStage);
    const starts=(full && Array.isArray(full.starts)) ? full.starts.slice() : [];
    if(starts.length < minPriorCycles+1){
      return {insufficient:true, haveCycles:Math.max(0,starts.length-1), neededCycles:minPriorCycles+1};
    }

    const perLead={};
    const evaluations=[];
    for(const lead of sortedLeads){
      const abs=[], signed=[], hits=[]; let total=0, pend=0, floorViol=0, late=0;
      for(let i=minPriorCycles; i<starts.length; i++){
        const actual=starts[i];
        const snap=addISO(actual, -lead);
        if(diff(starts[i-1], snap) < 2) continue; // snapshot must sit at least ~2d past the prior start
        const known={};
        for(const d of Object.keys(days)){ if(d<=snap) known[d]=days[d]; } // only what was knowable then
        setToday(snap);
        const p=analyze(known, trackingGoal, cycleStage);
        if(!p || !p.hasData) continue;
        total++;
        if(p.predictionPending) pend++;
        const earliest=p.predictionEarliest, latest=p.predictionLatest;
        // Window verdict, split into its two failure modes (they mean very different things):
        //   floor violation = period arrived BEFORE the "not before" floor  -> the app said "not yet"
        //   late            = period arrived AFTER the ceiling               -> the app said "by now"
        let hit=null, below=false, above=false;
        if(earliest){
          below = actual < earliest;
          above = latest ? actual > latest : false;
          hit = latest ? (actual>=earliest && actual<=latest) : (actual>=earliest);
          hits.push(hit?1:0);
          if(below) floorViol++;
          if(above) late++;
        }
        // Point estimate = nextStart: the SINGLE date the app actually surfaces to the user (the
        // "N روز دیگه" countdown / dial). analyze() always sets it (both branches). We must NOT use
        // the window midpoint — for an irregular user whose ceiling is dragged out by a rare long
        // gap, the [earliest,latest] window is huge and its midpoint lands ~a full cycle past the
        // real date, inflating the error ~10x while coverage stays high. Score what the user sees.
        const point = p.nextStart || (earliest && latest ? addISO(earliest, Math.round(diff(earliest,latest)/2)) : null);
        if(point){ const e=diff(point, actual); signed.push(e); abs.push(Math.abs(e)); }
        evaluations.push({
          target:actual, lead, snap, pending:!!p.predictionPending,
          earliest, latest, point,
          absErr: point ? Math.abs(diff(point,actual)) : null,
          hit, floorViolation:below, late:above, confidence: p.confidence,
        });
      }
      perLead[lead]={
        nCycles: total,
        nWindows: hits.length,
        windowHitRate: hits.length ? hits.reduce((s,x)=>s+x,0)/hits.length : null,
        floorViolationRate: hits.length ? floorViol/hits.length : null, // "said not-yet but it came"
        lateRate: hits.length ? late/hits.length : null,                // "said by-now but it was late"
        nScored: abs.length,
        medianAbsErr: median(abs),
        meanAbsErr: abs.length ? abs.reduce((s,x)=>s+x,0)/abs.length : null, // MAE — the "average error"
        medianSignedErr: median(signed), // + => period arrived LATER than predicted
        pctPending: total ? pend/total : null,
      };
    }

    // Confidence calibration: does a stated confidence % match the realized window hit-rate?
    // Every lead is scored again since 2026-10-14, when the today+2 floor clamp became "never earlier
    // than today". HISTORY: from 2026-08-03 to then this excluded lead<2 (see
    // the real-data backtest's calibration-measurement correction). The old today+2 clamp forced every lead<2
    // evaluation to floorViolation=true/hit=false regardless of prediction quality or claimed
    // confidence (already the reason the 1-day-lead row is footnoted out of the ACCURACY headline
    // in backtest-report.cjs) — but this exclusion was never applied here, so roughly a third of
    // every band's sample was a guaranteed miss unrelated to calibration, dragging every band's
    // realized rate down by a fixed amount having nothing to do with how well-calibrated the
    // confidence claim actually was. `evaluations` itself is untouched (still returned in full, one
    // row per lead per cycle) — only the calibration AGGREGATION is scoped to the leads that can
    // actually be scored.
    // 🔴 `realizedHitRate` ALONE CANNOT CALIBRATE CONFIDENCE, AND READING IT AS IF IT COULD HAS
    // ALREADY MOVED A CONSTANT ONCE (decision D5, 2026-09-07). The measure is CIRCULAR: `hit` asks
    // whether the period landed inside a window whose width THE ENGINE CHOSE ITSELF, and the engine
    // widens that window at exactly the moment it lowers confidence. Measured on the synthetic
    // cohorts, the PCOS-like row scores 93% against a claimed 40% using a TWENTY-DAY window on a
    // ~40-day cycle — half the cycle. Hitting that is not an achievement, and scoring it as "claims
    // 40%, delivers 93%" credits the engine for its own hedging. Every "the engine is
    // underconfident" conclusion in this repo was drawn from this column.
    //
    // So each band now also carries three WIDTH-INDEPENDENT figures, and any future confidence
    // retune must argue from these rather than from realizedHitRate:
    //   - medianAbsErr       : |point − actual|, the error in the ONE date the user is shown. Falls
    //                          5 -> 0 -> 0 across the bands on the current cohorts, i.e. the ladder
    //                          discriminates correctly; the "underconfidence" was the hedge.
    //   - medianWindowWidth  : the hedge itself, made visible next to the hit rate it produces.
    //                          Falls 12 -> 7 -> 6 as claimed confidence rises. A reader who sees
    //                          these two columns side by side cannot make the original mistake.
    //   - fixedWidthHitRate  : hit rate recomputed at a FIXED +/-CALIBRATION_FIXED_WINDOW_DAYS band
    //                          around the point estimate, identical for every band and every user.
    //                          This is the one that is comparable ACROSS confidence levels, and it
    //                          is what scripts/param-sweep.cjs's MACE objective now uses.
    // `realizedHitRate` is deliberately KEPT, not removed: coverage of the window actually shown to
    // the user is a real thing to know, and deleting the column would just move the same misreading
    // somewhere else. What it must never again be is the sole basis for a confidence change.
    const scoreableForCalibration=evaluations;
    const bands=[[0,40],[40,60],[60,75],[75,101]];
    const calibration=bands.map(([lo,hi])=>{
      const rows=scoreableForCalibration.filter(e=>e.hit!=null && e.confidence!=null && e.confidence>=lo && e.confidence<hi);
      const n=rows.length;
      const errs=rows.map(e=>e.absErr).filter(x=>x!=null);
      const widths=rows.filter(e=>e.earliest&&e.latest).map(e=>diff(e.earliest,e.latest)+1); // inclusive
      // Only rows with a point estimate can be scored at a fixed width — an open-ended window with
      // no `point` is not a near-miss, it is unscoreable, and counting it either way would be a
      // second confound replacing the first.
      const fixedRows=rows.filter(e=>e.absErr!=null);
      return {
        range:[lo, Math.min(hi,100)], n,
        claimedConfidence: n ? rows.reduce((s,e)=>s+e.confidence,0)/n : null,
        realizedHitRate: n ? rows.reduce((s,e)=>s+(e.hit?1:0),0)/n : null,
        medianAbsErr: median(errs),
        medianWindowWidth: median(widths),
        nFixedWidth: fixedRows.length,
        fixedWidthHitRate: fixedRows.length
          ? fixedRows.reduce((s,e)=>s+(e.absErr<=CALIBRATION_FIXED_WINDOW_DAYS?1:0),0)/fixedRows.length
          : null,
      };
    }).filter(b=>b.n>0);

    const headlineLead=sortedLeads[0];
    const head=perLead[headlineLead]||{};
    return {
      insufficient:false,
      cyclesScored: starts.length-minPriorCycles,
      leads:sortedLeads, headlineLead,
      headline:{ windowHitRate: head.windowHitRate, medianAbsErr: head.medianAbsErr, meanAbsErr: head.meanAbsErr, nCycles: head.nCycles },
      perLead, calibration, evaluations,
    };
  } finally {
    setToday(raw); // never leave a live app pinned to a historical snapshot date
  }
}


// ---- Answers from her own data (2026-11-01, step 7 of the question-mapping plan) ----------------
// Two plain calculations that turn a general wiki answer into "for you". Both read an analyze()
// result and return numbers and keys only (this file is locale-free); the copy lives in
// src/PersonalAnswers.jsx, which marks every one of them «آزمایشی». Neither is
// part of analyze() on purpose: they add nothing to the forecast, so the native parity goldens and
// the param sweep stay exactly what they measured before. Provenance:
// the constants provenance record, "Personal answers (2026-11-01)".

// How many complete cycles before her longest recent delay is worth comparing against. Three is
// Dashtan's own choice (2026-11-01); `usualShift` was removed 2026-12-05 (worklist item 5).
const LATE_CONTEXT_MIN_CYCLES=3;
// Only the most recent cycles describe her variation now (a year-old pattern may not).
const PERSONAL_RECENT_CYCLES=6;

// The IQR-filtered intervals the forecast itself uses (a.cycleIntervals), not raw a.cycleHistory
// (2026-12-05): the raw history keeps bleed-to-bleed splits (8- and 13-day "cycles" in a real
// backup), and with the shortest cycle as the OPK basis one split answered "start on day 1" for months.
function recentCycleLengths(a){
  const intervals=(a&&Array.isArray(a.cycleIntervals))?a.cycleIntervals:[];
  return intervals.filter(n=>Number.isFinite(n)&&n>0).slice(-PERSONAL_RECENT_CYCLES);
}

// latenessContext — "am I late?", against her own variation rather than a textbook 28 days.
// null when there is nothing to say: no data, predictions suspended (pregnancy, postpartum), or the
// usual date has not passed. Otherwise:
//   daysPast       days since lastStart + cycleLength (her usual date), >= 1
//   longestPast    how many days past usual her longest recent cycle ran, or null (too few)
//   verdict        'withinUsual' | 'beyondUsual' | 'tooFewCycles'
// It never says "late" in the clinical sense and never names a cause; the copy points to a
// pregnancy test (or, for a girl in her first years of periods, to the puberty article).
function latenessContext(a, today){
  if(!a||!a.hasData||a.predictionsSuspended||!a.lastStart||!Number.isFinite(a.cycleLength)) return null;
  const daysPast=diff(addISO(a.lastStart, a.cycleLength), today);
  if(!(daysPast>=1)) return null;
  const lens=recentCycleLengths(a);
  if(lens.length<LATE_CONTEXT_MIN_CYCLES) return {daysPast, longestPast:null, verdict:'tooFewCycles'};
  // No `usualShift` (removed 2026-12-05): a median absolute deviation told a 25–41-day user her
  // cycles «usually move by about 2 days». The verdict below already answers "is this usual for me".
  const longestPast=Math.max(0, Math.max(...lens)-a.cycleLength);
  return {daysPast, longestPast, verdict: daysPast<=longestPast?'withinUsual':'beyondUsual'};
}

// The LH surge comes 1-1.5 days before ovulation (FDA), ovulation about 14 days before the next
// period, and testing starts 3-5 days before ovulation (MedlinePlus): 14 + 3 = 17 days before the
// expected period. For irregular cycles the SHORTEST recent cycle is used, so an early surge is not
// missed — the same rule the wiki's ovulation-kit answer gives.
const OPK_DAYS_BEFORE_PERIOD=17;
const OPK_MIN_CYCLES=2;

// opkStartDay — the cycle day to start ovulation tests. null without at least OPK_MIN_CYCLES
// complete cycles, or while predictions are suspended. Otherwise:
//   startCycleDay  1-based day of the cycle (day 1 = first day of the period)
//   startDate      that day in the CURRENT cycle (ISO)
//   basis          'shortest' (irregular, or her cycles vary) | 'usual'
function opkStartDay(a){
  // Hormonal contraception suppresses the surge the kit looks for (a.contraception is hormonal-only;
  // a copper IUD leaves ovulation intact, so it does not block this).
  if(!a||!a.hasData||a.predictionsSuspended||a.contraception||!a.lastStart) return null;
  const lens=recentCycleLengths(a);
  if(lens.length<OPK_MIN_CYCLES) return null;
  const irregular=a.regularity==='irregular'||a.regularity==='fairlyRegular';
  const base=irregular?Math.min(...lens):Math.round(median(lens));
  const startCycleDay=Math.max(1, base-OPK_DAYS_BEFORE_PERIOD);
  return {startCycleDay, startDate:addISO(a.lastStart, startCycleDay-1), basis:irregular?'shortest':'usual'};
}


export {
  cycleRowsFromStarts, ADOLESCENT_CYCLE_MIN_DAYS, ADOLESCENT_CYCLE_MAX_DAYS,
  HEAVY_FLOW_MIN_DAYS, HEAVY_FLOW_MIN_PERIODS, HEAVY_FLOW_WINDOW_PERIODS,
  pad, dISO, isoTime, addISO, diff, todayISO, setToday, _getRawToday,
  median, SYMPTOM_CANON, canonSym, symAliases, SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER, VAGINAL_SYMPTOM_IDS,
  laterISO, earlierISO, lutealSD, conformalQuantile, CONFORMAL_TARGET_COVERAGE, CONFORMAL_MIN_RESIDUALS,
  detectThermalShift, analyze, backtest,
  DOCTOR_VISIT_DUE_DAYS, doctorVisitDue, DOCTOR_VISIT_REMIND_DAYS_BEFORE, doctorVisitReminderDaysLeft,
  _FLOW_SET, _LH_SET, _MUCUS_SET, _DISTURB_SET, SCHEMA_VERSION, migrateBackup,
  DISCHARGE_CONSISTENCY_IDS, DISCHARGE_ODOR_IDS,
  PINNED_TAB_IDS, OPTIONAL_TAB_IDS, MAX_OPTIONAL_TABS, DEFAULT_ENABLED_TABS, sanitizeEnabledTabs,
  sanitizeEntry, sanitizeDays, sanitizeDeleted, mergeDays, hasLoggedDay,
  sanitizeVisits, sanitizeReportInclude, sanitizeEnabledSymptoms,
  sanitizeContraceptionState, sanitizeContraceptionHistory,
  HORMONAL_CONTRACEPTION_METHODS, suppressesOvulation, hasMissableDose,
  sanitizeEmergencyContraception, sanitizeMissedContraceptionDose,
  sanitizePostpartum, sanitizePostpartumHistory, sanitizePregnancyHistory, sanitizePregnantSince,
  PROFILE_LIFE_STAGES, PROFILE_INTENTS, PROFILE_EFFORTS, PROFILE_VERSION,
  sanitizeProfile, sanitizeMenarcheApprox,
  genRecordId, sanitizeTests, sanitizeDoctors, sanitizeVisitRecords, sanitizeProfileName, MAX_ARCHIVE_RECORDS,
  DEFAULT_GAMES, MEMORY_PAIRS, sanitizeGames,
  NOTIF_READ_KEEP_DAYS, sanitizeNotifRead,
  DRSP_SCORED_NS, DRSP_CORE_NS, DRSP_ADHERENCE_RATIO, drspMinRatedDays,
  PBAC_WEIGHTS, PBAC_MENORRHAGIA_THRESHOLD, pbacDayScore,
  MRS_ITEMS, MRS_DOMAINS, MRS_SEVERITY_SCALE, mrsScoreFor, sanitizeMrsAssessments,
  figoVarBand, ASSUMED_MENARCHE_AGE, FIGO_VARBAND_YOUNG_ADULT, FIGO_VARBAND_ESTABLISHED, FIGO_VARBAND_LATE,
  latenessContext, LATE_CONTEXT_MIN_CYCLES, opkStartDay, OPK_DAYS_BEFORE_PERIOD, OPK_MIN_CYCLES,
};
