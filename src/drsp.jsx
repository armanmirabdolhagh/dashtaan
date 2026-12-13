// DRSP item catalog and scale constants for the item-level severity tracking feature.
// Spec: DRSP_ITEM_LEVEL_SPEC.md — phases 0–5 approved 2026-07-27.
//
// CRITICAL — two invariants that must never be violated:
// 1. Storage keys are canonical DRSP numbers (field `n`), NEVER display order (field `order`).
//    The two diverge widely (see §4a box in the spec). Writing drsp[order] instead of drsp[n]
//    would scramble every C-PASS domain silently.
// 2. `scored: false` is set on exactly items 20, 22, 23, 24 — no more, no fewer.
//    Item 8 is scored:true / domain:'anger' (annotated below).

// 1–6 scale anchors — clinician-reviewed 2026-07-27 (§4b).
// Row 4 («متوسط») is engine-coupled: C-PASS dimensions 1 and 2 threshold at ≥4, and dimension 4's
// clearance test is ≤3. Changing this string reopens clinical review AND invalidates phase-4 vectors.
// labelKey/glossKey, not label/gloss — same catalog discipline as symptoms.jsx (2026-08-24 i18n
// migration): the raw strings are gone entirely, not just deprecated, so a consumer can't
// silently read the stale un-keyed field. Resolve with t() at render time.
const DRSP_SCALE = [
  { v: 1, labelKey: 'drspScale.v1.label', glossKey: 'drspScale.v1.gloss' },
  { v: 2, labelKey: 'drspScale.v2.label', glossKey: 'drspScale.v2.gloss' },
  { v: 3, labelKey: 'drspScale.v3.label', glossKey: 'drspScale.v3.gloss' },
  { v: 4, labelKey: 'drspScale.v4.label', glossKey: 'drspScale.v4.gloss' }, // ← load-bearing threshold
  { v: 5, labelKey: 'drspScale.v5.label', glossKey: 'drspScale.v5.gloss' },
  { v: 6, labelKey: 'drspScale.v6.label', glossKey: 'drspScale.v6.gloss' },
];

// Persian group names for the 11 C-PASS domains — used by §7.4 Insights state placeholders
// [نام گروه علائم]. Short and low-risk strings; needed before phase 5 ships.
// Renamed DRSP_DOMAIN_LABELS -> DRSP_DOMAIN_LABEL_KEYS 2026-08-24 (i18n migration): values are now
// keys, not labels — every call site must resolve with t() (same DAY_TAB_META/TITLE_KEYS pattern
// used elsewhere). Kept the name change deliberate rather than silent, since a caller reading
// DRSP_DOMAIN_LABELS[d] as a display string directly was exactly the failure mode a same-named
// swap would invite.
const DRSP_DOMAIN_LABEL_KEYS = {
  depression:    'drspDomain.label.depression',
  anxiety:       'drspDomain.label.anxiety',
  mood_lability: 'drspDomain.label.mood_lability',
  anger:         'drspDomain.label.anger',
  interest:      'drspDomain.label.interest',
  concentration: 'drspDomain.label.concentration',
  lethargy:      'drspDomain.label.lethargy',
  appetite:      'drspDomain.label.appetite',
  sleep:         'drspDomain.label.sleep',
  overwhelm:     'drspDomain.label.overwhelm',
  physical:      'drspDomain.label.physical',
};

// The 4 core items (one per core domain) shown on screen 1 of the hybrid layout (§7.2a).
// C-PASS criterion A is satisfied if any one core domain passes — these are the must-have ratings.
const DRSP_CORE_IDS = new Set([1, 4, 5, 7]); // canonical n values: depressed, anxiety, mood swings, anger

// DRSP_ITEMS — all 24 items.
//
// Fields:
//   n       — canonical DRSP number (1–24). This is the storage key. Never use `order` as a key.
//   order   — display position (1–24). Diverges from `n` for many items — see §4a box.
//             Recommendation: do not render this number in the UI at all (clinicians expect
//             canonical numbering; display numbers invite confusion).
//   id      — symptom id for chip-sync mapping (§7.3). Null when no SYMPTOMS entry matches.
//   label   — short Persian label (for chip rendering and section headers).
//   prompt  — full daily prompt shown on the DRSP card. Clinician-reviewed 2026-07-27.
//   domain  — C-PASS domain key (matches DRSP_DOMAIN_LABELS).
//   core    — true for the four core DSM-5 domains (depression/anxiety/mood_lability/anger).
//   scored  — false for items 20, 22, 23, 24 (excluded from DSM-5 / C-PASS math).
//   screen  — which detail screen (2/3/4/5) holds this item. Screen 1 = core 4 only (§7.2a).
//
// All prompts are clinician-reviewed; do not edit without re-review per AGENTS.md.
// Two intentional exceptions to «امروز» anchoring:
//   - Item 15 (insomnia) uses «دیشب/امروز» — insomnia refers to the preceding night. Do not normalize.
//   - Item 20 (headache) carries helper text about why it's collected. Do not strip.
const DRSP_ITEMS = [
  // ── Screen 1 (core 4) ───────────────────────────────────────────────────────
  {
    n: 1, order: 1, id: null, labelKey: 'drspItem.n1.label',
    promptKey: 'drspItem.n1.prompt',
    domain: 'depression', core: true, scored: true, screen: 1,
  },
  {
    n: 4, order: 2, id: 'anxiety', labelKey: 'drspItem.n4.label',
    promptKey: 'drspItem.n4.prompt',
    domain: 'anxiety', core: true, scored: true, screen: 1,
  },
  {
    n: 5, order: 3, id: 'mood_swings', labelKey: 'drspItem.n5.label',
    promptKey: 'drspItem.n5.prompt',
    domain: 'mood_lability', core: true, scored: true, screen: 1,
  },
  {
    n: 7, order: 4, id: 'irritability', labelKey: 'drspItem.n7.label',
    promptKey: 'drspItem.n7.prompt',
    domain: 'anger', core: true, scored: true, screen: 1,
  },

  // ── Screen 2 (هیجانات تکمیلی و شناخت) ─────────────────────────────────────
  {
    n: 8, order: 5, id: null, labelKey: 'drspItem.n8.label',
    // ⚠️ Item 8 is scored:true / domain:'anger' — not mood_lability. Verified §4a.
    promptKey: 'drspItem.n8.prompt',
    domain: 'anger', core: true, scored: true, screen: 2,
  },
  {
    n: 2, order: 6, id: null, labelKey: 'drspItem.n2.label',
    promptKey: 'drspItem.n2.prompt',
    domain: 'depression', core: true, scored: true, screen: 2,
  },
  {
    n: 3, order: 7, id: null, labelKey: 'drspItem.n3.label',
    promptKey: 'drspItem.n3.prompt',
    domain: 'depression', core: true, scored: true, screen: 2,
  },
  {
    n: 6, order: 8, id: null, labelKey: 'drspItem.n6.label',
    promptKey: 'drspItem.n6.prompt',
    domain: 'mood_lability', core: true, scored: true, screen: 2,
  },
  {
    n: 16, order: 11, id: null, labelKey: 'drspItem.n16.label',
    promptKey: 'drspItem.n16.prompt',
    domain: 'overwhelm', core: false, scored: true, screen: 2,
  },
  {
    n: 17, order: 12, id: null, labelKey: 'drspItem.n17.label',
    promptKey: 'drspItem.n17.prompt',
    domain: 'overwhelm', core: false, scored: true, screen: 2,
  },
  {
    n: 9, order: 9, id: null, labelKey: 'drspItem.n9.label',
    promptKey: 'drspItem.n9.prompt',
    domain: 'interest', core: false, scored: true, screen: 2,
  },
  {
    n: 10, order: 10, id: 'brainfog', labelKey: 'drspItem.n10.label',
    promptKey: 'drspItem.n10.prompt',
    domain: 'concentration', core: false, scored: true, screen: 2,
  },

  // ── Screen 3 (انرژی، خواب و تغذیه) ─────────────────────────────────────────
  {
    n: 11, order: 13, id: 'fatigue', labelKey: 'drspItem.n11.label',
    promptKey: 'drspItem.n11.prompt',
    domain: 'lethargy', core: false, scored: true, screen: 3,
  },
  {
    n: 13, order: 14, id: 'food_craving', labelKey: 'drspItem.n13.label',
    promptKey: 'drspItem.n13.prompt',
    domain: 'appetite', core: false, scored: true, screen: 3,
  },
  {
    n: 12, order: 15, id: null, labelKey: 'drspItem.n12.label',
    promptKey: 'drspItem.n12.prompt',
    domain: 'appetite', core: false, scored: true, screen: 3,
  },
  {
    n: 15, order: 16, id: 'insomnia', labelKey: 'drspItem.n15.label',
    // Intentional: «دیشب/امروز» — insomnia refers to the preceding night. Do not normalize to «امروز».
    promptKey: 'drspItem.n15.prompt',
    domain: 'sleep', core: false, scored: true, screen: 3,
  },
  {
    n: 14, order: 17, id: null, labelKey: 'drspItem.n14.label',
    promptKey: 'drspItem.n14.prompt',
    domain: 'sleep', core: false, scored: true, screen: 3,
  },

  // ── Screen 4 (علائم جسمانی) ─────────────────────────────────────────────────
  {
    n: 18, order: 18, id: 'breast_tender', labelKey: 'drspItem.n18.label',
    promptKey: 'drspItem.n18.prompt',
    domain: 'physical', core: false, scored: true, screen: 4,
  },
  {
    n: 19, order: 19, id: 'bloating', labelKey: 'drspItem.n19.label',
    promptKey: 'drspItem.n19.prompt',
    domain: 'physical', core: false, scored: true, screen: 4,
  },
  {
    n: 21, order: 20, id: null, labelKey: 'drspItem.n21.label',
    // Note: display order 20, canonical n=21 (swapped with headache in display order).
    promptKey: 'drspItem.n21.prompt',
    domain: 'physical', core: false, scored: true, screen: 4,
  },
  {
    n: 20, order: 21, id: 'headache', labelKey: 'drspItem.n20.label',
    // Note: display order 21, canonical n=20 (swapped with joint pain in display order).
    // scored:false — this item completes the doctor's report but is NOT included in DSM-5 / C-PASS math.
    // The helper text below is intentional per §4a — do not remove it.
    promptKey: 'drspItem.n20.prompt',
    domain: null, core: false, scored: false, screen: 4,
  },

  // ── Screen 5 (تداخل در عملکرد — interference items) ────────────────────────
  {
    n: 22, order: 22, id: null, labelKey: 'drspItem.n22.label',
    promptKey: 'drspItem.n22.prompt',
    domain: null, core: false, scored: false, screen: 5,
  },
  {
    n: 23, order: 23, id: null, labelKey: 'drspItem.n23.label',
    promptKey: 'drspItem.n23.prompt',
    domain: null, core: false, scored: false, screen: 5,
  },
  {
    n: 24, order: 24, id: null, labelKey: 'drspItem.n24.label',
    // Item 24: SAFETY_NOTE rule applies if any resource/hotline is ever attached — needs
    // domestic-violence/reproductive-coercion specialist review, not a therapist.
    promptKey: 'drspItem.n24.prompt',
    domain: null, core: false, scored: false, screen: 5,
  },
];

// Map from symptom id → canonical DRSP n, for the derived chip-sync (§7.3).
// A chip renders as selected if its DRSP item is rated ≥2 on that day.
// Only items with a non-null `id` appear here.
const DRSP_ID_TO_N = {};
for (const item of DRSP_ITEMS) {
  if (item.id != null) DRSP_ID_TO_N[item.id] = item.n;
}

// Items grouped by screen number, in display order.
const DRSP_BY_SCREEN = {};
for (const item of DRSP_ITEMS) {
  if (!DRSP_BY_SCREEN[item.screen]) DRSP_BY_SCREEN[item.screen] = [];
  DRSP_BY_SCREEN[item.screen].push(item);
}
// Sort each screen by display order (items were defined in canonical-n order above).
for (const s of Object.keys(DRSP_BY_SCREEN)) {
  DRSP_BY_SCREEN[s].sort((a, b) => a.order - b.order);
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 5 — aggregating the engine's raw per-span verdicts (analyze()'s `drspItems`,
// DRSP_ITEM_LEVEL_SPEC.md phase 4) into a per-item summary. Written ONCE here so Insights.jsx
// (§7.4) and buildDoctorQuestions (§7.5, components.jsx) can't silently disagree about what
// counts as "a pattern" — both surfaces import summarizeDrspItems rather than re-deriving it.
//
// Deliberately NOT done in engine.js (see DRSP_ITEM_LEVEL_SPEC.md §11d): a span's own verdict is
// a self-contained per-cycle fact the engine computes; whether ENOUGH such facts exist to claim
// anything is a phase-5 judgment call, mirroring symptomPatterns' own `present.length<2` "single
// coincidence gets no label" rule in engine.js. This also needs DRSP_ITEMS (domain/label), which
// engine.js deliberately does not import (it stays at zero imports — see engine.js's own comment
// at DRSP_SCORED_NS).
//
// state:
//   'insufficient' — fewer than 2 EVALUATED (non-'insufficient') spans exist yet for this item.
//                    The aggregate form of §6.4's third verdict state: we haven't looked enough,
//                    say so plainly rather than defaulting to "no pattern".
//   'pattern'      — >=2 evaluated spans, and at least one passed all four C-PASS dimensions.
//                    N/M is shown honestly (N can be less than M) rather than requiring every
//                    evaluated span to agree — unlike symptomPatterns' two-bucket classifier,
//                    C-PASS is inherently a per-cycle assessment, so a partial fraction ("3 of 5")
//                    is itself the honest finding, not a weaker version of a unanimous one.
//   'persistent'   — >=2 evaluated spans, none passed, but at least one failing span still has
//                    dims.severity && !dims.clearance: symptoms severe enough (dimension 1) yet
//                    never fully clearing after menses (dimension 4 fails). This is a read of
//                    engine.js's existing per-span `dims` output (phase 4), not new math. Clinical
//                    literature calls this pattern premenstrual exacerbation (PME) as distinct from
//                    PMDD — but this module and its consumers must never say either name; they
//                    describe the record only (§2) and route it to the doctor-question slot, where
//                    the treatment distinction (full-cycle vs. luteal-phase-only) actually matters.
//                    Checked only among non-'pass' spans: a span that already passed tells the
//                    fuller, more actionable story and takes precedence.
//   'no-pattern'   — >=2 evaluated spans, zero passed, and none show the persistent signature
//                    either. We looked and found nothing — must never be conflated with
//                    'insufficient' (§4c's false-reassurance hazard: "we couldn't look" and "we
//                    looked and found nothing" are different claims).
function summarizeDrspItem(item) {
  const spans = item.spans || [];
  const evaluated = spans.filter(s => s.verdict !== 'insufficient');
  const passed = evaluated.filter(s => s.verdict === 'pass');
  // PME/persistent signature: severe (dim 1) but doesn't clear (dim 4 fails), among spans that
  // didn't already pass. `dims` only exists on evaluated (non-'insufficient') spans — see engine.js.
  const persistentSpans = evaluated.filter(s => s.verdict !== 'pass' && s.dims && s.dims.severity && !s.dims.clearance);
  let state;
  if (evaluated.length < 2) state = 'insufficient';
  else if (passed.length > 0) state = 'pattern';
  else if (persistentSpans.length > 0) state = 'persistent';
  else state = 'no-pattern';
  return {
    n: item.n, state, passed: passed.length, evaluated: evaluated.length, persistent: persistentSpans.length,
    // typicalPremLevel/typicalPostLevel (§12.3 groundwork, DRSP_ITEM_LEVEL_SPEC.md — "per-item day
    // counts and typical level per window using the §4b anchor words") — null until §12.3's actual
    // display copy is written and clinician-reviewed; NOT wired into Insights.jsx or the doctor
    // report yet. See typicalLevel()'s own comment for what this does and doesn't claim.
    typicalPremLevel: evaluated.length ? typicalLevel(mean(evaluated.map(s => s.premMean))) : null,
    typicalPostLevel: evaluated.length ? typicalLevel(mean(evaluated.map(s => s.postMean))) : null,
    // typicalPremRatedDays/typicalPostRatedDays — the other half of "per-item day counts and
    // typical level" (§12.3): rounded mean of premRatedDays/postRatedDays across evaluated spans
    // only. Same review status as the levels above — not wired into any UI yet.
    typicalPremRatedDays: evaluated.length ? Math.round(mean(evaluated.map(s => s.premRatedDays))) : null,
    typicalPostRatedDays: evaluated.length ? Math.round(mean(evaluated.map(s => s.postRatedDays))) : null,
  };
}

function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; }

// typicalLevel — maps a continuous DRSP mean (1-6) to the nearest §4b anchor {v, label, gloss},
// clinician-reviewed vocabulary already shipped for the daily rating scale itself (DRSP_SCALE
// above). §12.3 groundwork only: this makes it possible to say "typically felt X" using words
// that are ALREADY reviewed, but the sentence wrapping that word ("در این بازه معمولاً در حد X
// بود" or similar) is still new copy and still needs its own clinician pass before shipping —
// reusing an approved word inside a new sentence does not inherit that word's review status for
// the sentence as a whole (AGENTS.md's clinical-copy policy). Never used for anything but this
// descriptive echo-back; not a severity score, not a threshold, not fed into any verdict.
function typicalLevel(m) {
  if (m == null || Number.isNaN(m)) return null;
  const v = Math.min(6, Math.max(1, Math.round(m)));
  return DRSP_SCALE.find(s => s.v === v) || null;
}

// DRSP_DOMAIN_ORDER — canonical domain display order (core emotional domains first, then the
// functional/behavioral group, physical last). Single source of truth: components.jsx's
// DrspReportGrid used to keep its own identical copy of this list; both now import from here
// (AGENTS.md's own gotcha list warns about exactly this class of duplicate-copy drift).
const DRSP_DOMAIN_ORDER = ['depression', 'anxiety', 'mood_lability', 'anger', 'overwhelm',
  'interest', 'concentration', 'lethargy', 'appetite', 'sleep', 'physical'];

// groupDrspSummariesByDomain — §12.3 groundwork ("domain rollup so 20 rows become a few groups").
// Pure regrouping of summarizeDrspItems' own output; no new math, no severity aggregation across
// items (each item's own state/counts pass through unchanged). Domains with no scored items
// present are simply absent, not shown empty. Order follows DRSP_DOMAIN_ORDER; a defensive
// fallback bucket (domain=null, e.g. unscored items 20/22-24, which never appear in `drspItems` to
// begin with per DRSP_SCORED_NS, but kept for robustness) sorts last.
function groupDrspSummariesByDomain(summaries) {
  const byDomain = {};
  for (const s of summaries) {
    const key = s.domain || '_unscored';
    if (!byDomain[key]) byDomain[key] = [];
    byDomain[key].push(s);
  }
  const order = [...DRSP_DOMAIN_ORDER, '_unscored'];
  return order
    .filter(key => byDomain[key] && byDomain[key].length)
    .map(key => ({ domain: key === '_unscored' ? null : key, labelKey: DRSP_DOMAIN_LABEL_KEYS[key] || null, items: byDomain[key] }));
}

// drspItemCoverageGap — §12.3 groundwork ("coverage feedback that nudges fast-path users toward
// the insufficient threshold"). Looks ONLY at the item's most recent span (spans are pushed in
// chronological onset order by engine.js's periodEps loop — last entry is the most recent). If
// that span is 'insufficient', returns how many MORE premenstrual/postmenstrual days would have
// been needed to clear the sufficiency gate this cycle — purely arithmetic
// (max(0, required-rated)), not a new threshold or judgment call of its own. Returns null when
// there's no span yet, or the most recent span already had enough data (nothing to nudge about).
// Not wired into any UI — the actual nudge sentence is new copy, same review bar as everything
// else on this list.
function drspItemCoverageGap(item) {
  const spans = item.spans || [];
  if (!spans.length) return null;
  const last = spans[spans.length - 1];
  if (last.verdict !== 'insufficient') return null;
  if (last.premRequired == null || last.postRequired == null) return null; // defensive: older data shape
  return {
    onset: last.onset,
    premShort: Math.max(0, last.premRequired - (last.premRatedDays || 0)),
    postShort: Math.max(0, last.postRequired - (last.postRatedDays || 0)),
  };
}

// Runs summarizeDrspItem across analyze()'s drspItems output and joins each result with its
// catalog metadata (domain, label) from DRSP_ITEMS. Items absent from the catalog are skipped
// defensively (shouldn't happen — test/drsp-engine.test.js's sync guard covers this).
function summarizeDrspItems(drspItems) {
  if (!drspItems) return [];
  const byN = {};
  DRSP_ITEMS.forEach(i => { byN[i.n] = i; });
  return drspItems.map(item => {
    const meta = byN[item.n];
    if (!meta) return null;
    return { ...summarizeDrspItem(item), domain: meta.domain, labelKey: meta.labelKey };
  }).filter(Boolean);
}

// §7.5's domain precedence for the (at most one) doctor-question slot: "core emotional →
// interference → physical". None of the 11 C-PASS domains this catalog defines is literally named
// "interference" — the only genuinely unscored "interference" items are 22-24, which never reach a
// pass/fail verdict at all (§4a: scored:false), so a literal reading would leave 6 of the 11 scored
// domains (interest/concentration/lethargy/appetite/sleep/overwhelm) in no tier — unreachable even
// if one of them were the ONLY domain to show a pattern. Read instead, as an implementer judgment
// call, as: core emotional (the 4 criterion-A domains) > the functional/behavioral domains the
// spec's "interference [with functioning]" wording most plausibly gestures at > physical. This is
// a documented interpretation, not a literal spec quote.
const DRSP_DOCTOR_PRECEDENCE_TIER = {
  depression: 1, anxiety: 1, mood_lability: 1, anger: 1,
  interest: 2, concentration: 2, lethargy: 2, appetite: 2, sleep: 2, overwhelm: 2,
  physical: 3,
};
function drspDoctorTier(domain) {
  return DRSP_DOCTOR_PRECEDENCE_TIER[domain] ?? Infinity;
}

export {
  DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_LABEL_KEYS, DRSP_DOMAIN_ORDER, DRSP_CORE_IDS, DRSP_ID_TO_N, DRSP_BY_SCREEN,
  summarizeDrspItem, summarizeDrspItems, drspDoctorTier,
  typicalLevel, groupDrspSummariesByDomain, drspItemCoverageGap,
};
