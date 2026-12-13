// Split out of content.jsx on 2026-09-21. content.jsx's ONLY JSX was DISTURBANCES's `icon`
// fields; everything else here is plain data and plain functions. The extension was the whole
// problem: `notifications.js` imports `dailyQuotes` from here, `digital-twin.js` imports
// `personalizedPhaseSymptom` from notifications.js, and node cannot load a `.jsx` file, so every
// plain `node --test` of digital-twin.js died on ERR_UNKNOWN_FILE_EXTENSION before running a
// single assertion. Keeping the non-JSX content in a `.js` module keeps that chain loadable by
// node, the same reason engine.js is kept pure.
//
// content.jsx still exists, still owns DISTURBANCES, and still re-exports everything below, so
// every existing importer is unaffected. Anything reachable from a pure-node test should import
// from HERE, not from content.jsx.
// Static content constants: catalogs, copy, and pure lookup helpers with no persisted state.
// Split out of components.jsx (2026-07-05) per AGENTS.md Principle 4 (modular development /
// low maintenance cost) — components.jsx had grown to ~2,430 lines holding ~20 components plus
// unrelated content data, making it hard to hold in your head during review. This file holds
// only content: catalogs (DISTURBANCES), phase copy (PHASE_LABELS/PHASE_EXPLANATIONS/
// MICRO_INSIGHTS + the microInsight() helper), per-symptom normal/see-doctor copy
// (SYMPTOM_CONTEXT), the daily-quote pool (DAILY_QUOTES), and the discharge self-check tiers
// (DISCHARGE_SELF_CHECK). No React state, no side effects — components.jsx imports from here.
// Clinical/self-care copy in this file has been through the clinician-review passes of
// 2026-07-04 and 2026-07-18 (the clinical-copy review list). The per-const comments below are
// the record of what was approved — re-review before editing any of it.
//
// ---------------------------------------------------------------------------------------------
// LOCALIZATION: THIS FILE IS DELIBERATELY HALF-MIGRATED (2026-08-23)
//
// The KEYED constants — DISTURBANCES, PHASE_LABELS, REGULARITY_LABELS, PHASE_EXPLANATIONS,
// MICRO_INSIGHTS, SYMPTOM_CONTEXT, SYMPTOM_METABOLIC_NOTE, SYMPTOM_CLUSTER_NOTES, SHARE_MESSAGES —
// now hold message KEYS (`labelKey`, `titleKey`, `normalKey`, …) and their words live in
// messages.fa.js. Anything addressable by a symptom id or a cycle phase belongs there.
//
// The other 243 Persian strings — DAILY_QUOTES and the six guides plus three self-checks — did
// NOT move, and this is a decision rather than a to-do:
//
//   1. **The guides are documents, not labels.** BBT_GUIDE.howTo is five ordered sentences;
//      BIRTH_CONTROL_COMPARISON_GUIDE is a nested table of methods. Flattening those into
//      `guide.bbt.howTo.0` … numbers the sentences without naming them, and a translator would
//      receive an alphabetical key list instead of a document they can read start to finish.
//   2. **It would separate reviewed copy from its review record.** The comments above each guide
//      here ARE the record of what a clinician approved and why — see IRREGULAR_CYCLE_GUIDE's,
//      which names the exact field the reviewer edited and the reason. Moving the strings and
//      leaving the comments makes both halves harder to trust.
//   3. **DAILY_QUOTES is a body of attributed prose, not UI strings.** Do not hardcode the count;
//      it moves. ⚠️ This point used to read "cultural, not translatable — an Arabic build should
//      carry quotations Arabic-speaking users recognise". **That rule was retired on 2026-09-13.**
//      Nobody ever followed it: the Arabic set was the Persian pool translated with Arab names
//      substituted, 95% of its attributions false, and Pashto and Urdu were never examined. Every
//      locale now carries the SAME audited set, translated, each line credited to its real author
//      wherever that author wrote — a Persian reader seeing a translated Pashto blessing is the
//      point, not a bug. It stays here rather than in t() because each line carries an attribution
//      and a review record, which a key list loses.
//   4. **Two of these strings are load-bearing for safety, not just accuracy** —
//      BIRTH_CONTROL_COMPARISON_GUIDE's `dashtanDisclaimer` (the "Dashtan is not contraception"
//      boundary) and SAFETY_NOTE. Neither should move in a bulk mechanical pass.
//
// The intended shape for all of it is a per-locale module exporting the same object — content.fa.js
// / content.ar.js — chosen by locale, so each language gets a coherent, separately-reviewable
// document.
//
// ⚠️ CORRECTED 2026-09-05: this paragraph used to end "Not built: there is no second locale yet" —
// ten lines above the `import { CONTENT_FA } from './content.fa.js'` that builds it. Both modules
// exist and the dispatch below is live. The plan described here IS the shipped shape; only the
// status line was stale.
// ---------------------------------------------------------------------------------------------

import { t } from './i18n.js';
import { getLocale, baseLanguage } from './locale-core.js';
import { CONTENT_FA } from './content.fa.js';

// PER-LOCALE CONTENT IS LOADED ON DEMAND (2026-09-13). Persian is the ONLY eagerly-imported
// module, and it is eager because it is the FALLBACK: `localContent()` is synchronous and every
// getter below resolves through it, so it has to be in memory before the first render. The other
// six are registered by whichever entry point owns the environment.
//
// WHY THIS CHANGED. These were seven static imports. The seven modules total ~264 KB of source and
// they landed in `components-*.js`, one of the four chunks `index.html` modulepreloads — so a
// Persian user in Tehran on a filtered connection downloaded, on the FIRST-PAINT critical path and
// then precached forever, the complete Urdu, Pashto, Arabic, English, Spanish and French guide,
// self-check and daily-quote prose she will never read. Same per-locale split `messages.??-*.js`,
// `wiki.??-*.js` and `screening.??-*.js` already use, and the same reasoning vite.config.js
// already records for the wiki chunks. This file was the one that got missed on 2026-09-12.
//
// LOADERS ARE REGISTERED BY THE ENTRY POINT, not declared here, and that absence is the whole
// point — exactly the rule i18n.js's BUNDLE_LOADERS comment states, for the identical reason:
// vite-plugin-pwa's injectManifest build hardcodes `output.inlineDynamicImports: true`, so ANY
// `import()` reachable from sw.js is inlined into it, and sw.js reaches this file through
// notifications.js. An `import()` here would put all seven modules inside the service worker.
//
// So the two environments register differently:
//   - `main.jsx` -> `import('./content.ar.js')`, so the app keeps bundler-managed chunks and
//                   content hashing, and only the locale she reads is ever fetched.
//   - `sw.js`    -> `fetch` loaders over `?url` JSON assets that hold each locale's DAILY_QUOTES
//                   and nothing else (2026-10-06). Until then it statically imported all seven
//                   modules, because a worker with no content for her locale would send a Persian
//                   quote to every non-Persian user. The projection
//                   (`scripts/build-sw-quotes.cjs`) keeps her language without carrying six
//                   languages of guides, and a failed fetch turns that run's quote OFF rather than
//                   sending Persian — see sw.js's content block.
// Node tests hand modules in directly through `registerContent`, or loaders through
// `registerContentLoader`, and need neither path.
//
// If nothing registers anything for a locale, `ensureContent` resolves false and `localContent()`
// keeps returning Persian — the same degradation a missing t() key already produces, never a throw.
const CONTENT_LOADERS = {};
const CONTENTS = { fa: CONTENT_FA };

// In-flight loads, so two callers switching to the same locale share one fetch and a failed load
// can be retried rather than cached as a permanent failure. Mirrors i18n.js's BUNDLE_PROMISES.
const CONTENT_PROMISES = new Map();

/**
 * Teach this module how to fetch one locale's content module. Called once per locale by whichever
 * entry point owns the environment. Re-registering replaces the loader, which is what lets a test
 * swap in a stub without reaching into module internals.
 */
function registerContentLoader(locale, loader) {
  if (!locale || typeof loader !== 'function') {
    throw new Error('registerContentLoader: expected (locale, loaderFunction)');
  }
  CONTENT_LOADERS[baseLanguage(locale)] = loader;
}

/**
 * Hand a locale's content module in directly — the synchronous path tests use to inject a fixture.
 * (`sw.js` used it until 2026-10-06; it registers loaders now, see the block comment above.)
 */
function registerContent(locale, content) {
  if (!locale || typeof content !== 'object' || content === null) {
    throw new Error('registerContent: expected (locale, contentObject)');
  }
  CONTENTS[baseLanguage(locale)] = content;
}

/**
 * Fetch and register a locale's content. TOTAL, like `ensureBundle` and like the sanitizers in
 * engine.js: it never throws and never rejects. `true` means the module is in memory; `false`
 * means it is not and `localContent()` will keep returning Persian.
 */
function ensureContent(locale) {
  const base = baseLanguage(locale);
  if (CONTENTS[base]) return Promise.resolve(true);
  const load = CONTENT_LOADERS[base];
  if (!load) return Promise.resolve(false);
  if (!CONTENT_PROMISES.has(base)) {
    CONTENT_PROMISES.set(base, Promise.resolve()
      .then(load)
      .then(content => {
        if (content && typeof content === 'object') { CONTENTS[base] = content; return true; }
        CONTENT_PROMISES.delete(base);
        return false;
      })
      .catch(() => { CONTENT_PROMISES.delete(base); return false; }));
  }
  return CONTENT_PROMISES.get(base);
}

// Locale-aware content dispatch — returns the right per-locale module for the prose constants
// that were deliberately kept OUT of the t() key system (see this file's header, points 1–4).
// Called at access time (not import time), so switching locale takes effect immediately — and so
// that a getter reached before `ensureContent` has resolved renders Persian for that one frame
// rather than throwing. `App.jsx` awaits `ensureContent` alongside `ensureBundle` on both the boot
// path and `setAppLocale`, which is what keeps that frame from being reachable in practice.
function localContent() {
  return CONTENTS[baseLanguage(getLocale())] || CONTENT_FA;
}

// Getter functions for prose constants — these replace the static inline constants that used to
// live here. Each is called at render/use time, dispatching to the right locale module.
const dailyQuotes = () => localContent().DAILY_QUOTES;
// `const DAILY_QUOTES = CONTENT_FA.DAILY_QUOTES` used to sit here and was removed on
// 2026-09-13: it was exported, imported by nothing in src/, and pinned a Persian-only
// snapshot of the pool beside the locale-aware getter that replaced it. The catalog tests
// read `CONTENT_FA.DAILY_QUOTES` off content.fa.js directly and are unaffected.
const dischargeSelfCheck = () => localContent().DISCHARGE_SELF_CHECK;
const painSelfCheck = () => localContent().PAIN_SELF_CHECK;
const bleedSelfCheck = () => localContent().BLEED_SELF_CHECK;
const bbtGuide = () => localContent().BBT_GUIDE;
const irregularCycleGuide = () => localContent().IRREGULAR_CYCLE_GUIDE;
const feverTssGuide = () => localContent().FEVER_TSS_GUIDE;
const painReliefGuide = () => localContent().PAIN_RELIEF_GUIDE;
const emergencyContraceptionGuide = () => localContent().EMERGENCY_CONTRACEPTION_GUIDE;
const birthControlComparisonGuide = () => localContent().BIRTH_CONTROL_COMPARISON_GUIDE;
const safetyNote = () => localContent().SAFETY_NOTE;

const PHASE_LABELS={
  menstrual:'phase.label.menstrual',follicular:'phase.label.follicular',ovulation:'phase.label.ovulation',pms:'phase.label.pms',luteal:'phase.label.luteal'
};

// Labels for analyze()'s `regularity` enum. Moved here 2026-08-23 — the engine used to return
// these four Persian strings directly and `Insights.jsx` compared against 'نامنظم' to choose which
// cycle-trend sentence to render, i.e. a rendered label was load-bearing for control flow inside
// engine.js, whose contract is purity. See that field's own comment in engine.js.
//
// The four strings are REUSED VERBATIM from the engine — this was a move, not a rewrite, so they
// carry whatever review state they already had and are not new copy. Keep the keys exhaustive
// against the enum: `regularityLabel()` falls back to the 'unknown' label rather than rendering an
// empty tile, because a blank stat under a «وضعیت نظم» heading reads as a loading failure.
const REGULARITY_LABELS={
  unknown:'regularity.label.unknown', regular:'regularity.label.regular', fairlyRegular:'regularity.label.fairlyRegular', irregular:'regularity.label.irregular'
};
const regularityLabel=v=>t(REGULARITY_LABELS[v]??REGULARITY_LABELS.unknown);

// SECURITY: kept as {title, text} pairs (not raw HTML strings) so the phase-explanation tooltip
// in components.jsx (PhaseChip) can render them with plain JSX text nodes instead of
// dangerouslySetInnerHTML. This content is static/hardcoded today, but do NOT reintroduce an
// HTML-string shape here — that would silently bring back a stored-XSS surface the moment this
// ever becomes dynamic or user-editable. This shape replaced an earlier
// dangerouslySetInnerHTML version.
const PHASE_EXPLANATIONS={
  menstrual:{titleKey:'phase.explain.menstrual.title',textKey:'phase.explain.menstrual.text'},
  follicular:{titleKey:'phase.explain.follicular.title',textKey:'phase.explain.follicular.text'},
  ovulation:{titleKey:'phase.explain.ovulation.title',textKey:'phase.explain.ovulation.text'},
  pms:{titleKey:'phase.explain.pms.title',textKey:'phase.explain.pms.text'},
  luteal:{titleKey:'phase.explain.luteal.title',textKey:'phase.explain.luteal.text'},
};

const MICRO_INSIGHTS={
  menstrual:{titleKey:'insight.micro.menstrual.title',lineKeys:['insight.micro.menstrual.line1','insight.micro.menstrual.line2','insight.micro.menstrual.line3']},
  follicular:{titleKey:'insight.micro.follicular.title',lineKeys:['insight.micro.follicular.line1','insight.micro.follicular.line2','insight.micro.follicular.line3']},
  ovulation:{titleKey:'insight.micro.ovulation.title',lineKeys:['insight.micro.ovulation.line1','insight.micro.ovulation.line2','insight.micro.ovulation.line3']},
  luteal:{titleKey:'insight.micro.luteal.title',lineKeys:['insight.micro.luteal.line1','insight.micro.luteal.line2','insight.micro.luteal.line3']},
  pms:{titleKey:'insight.micro.pms.title',lineKeys:['insight.micro.pms.line1','insight.micro.pms.line2','insight.micro.pms.line3']},
};

// Resolves to display strings, so <MicroInsight> stays a plain renderer. The rotation index is
// unchanged: day-of-month modulo the line count, which is why lineKeys must keep its order.
function microInsight(phase){const m=MICRO_INSIGHTS[phase];if(!m)return null;const idx=(new Date().getDate())%m.lineKeys.length;return{title:t(m.titleKey),text:t(m.lineKeys[idx])};}

const SYMPTOM_CONTEXT={
  cramps:{normalKey:'symptom.context.cramps.normal',seeDoctorKey:'symptom.context.cramps.seeDoctor'},
  stomach:{normalKey:'symptom.context.stomach.normal',seeDoctorKey:'symptom.context.stomach.seeDoctor'},
  pelvic_heavy:{normalKey:'symptom.context.pelvic_heavy.normal',seeDoctorKey:'symptom.context.pelvic_heavy.seeDoctor'},
  bloating:{normalKey:'symptom.context.bloating.normal',seeDoctorKey:'symptom.context.bloating.seeDoctor'},
  digestive:{normalKey:'symptom.context.digestive.normal',seeDoctorKey:'symptom.context.digestive.seeDoctor'},
  nausea:{normalKey:'symptom.context.nausea.normal',seeDoctorKey:'symptom.context.nausea.seeDoctor'},
  backache:{normalKey:'symptom.context.backache.normal',seeDoctorKey:'symptom.context.backache.seeDoctor'},
  headache:{normalKey:'symptom.context.headache.normal',seeDoctorKey:'symptom.context.headache.seeDoctor'},
  dizziness:{normalKey:'symptom.context.dizziness.normal',seeDoctorKey:'symptom.context.dizziness.seeDoctor'},
  breast_tender:{normalKey:'symptom.context.breast_tender.normal',seeDoctorKey:'symptom.context.breast_tender.seeDoctor'},
  fatigue:{normalKey:'symptom.context.fatigue.normal',seeDoctorKey:'symptom.context.fatigue.seeDoctor'},
  leg_weakness:{normalKey:'symptom.context.leg_weakness.normal',seeDoctorKey:'symptom.context.leg_weakness.seeDoctor'},
  insomnia:{normalKey:'symptom.context.insomnia.normal',seeDoctorKey:'symptom.context.insomnia.seeDoctor'},
  acne:{normalKey:'symptom.context.acne.normal',seeDoctorKey:'symptom.context.acne.seeDoctor'},
  food_craving:{normalKey:'symptom.context.food_craving.normal',seeDoctorKey:'symptom.context.food_craving.seeDoctor'},
  mood_swings:{normalKey:'symptom.context.mood_swings.normal',seeDoctorKey:'symptom.context.mood_swings.seeDoctor'},
  irritability:{normalKey:'symptom.context.irritability.normal',seeDoctorKey:'symptom.context.irritability.seeDoctor'},
  anxiety:{normalKey:'symptom.context.anxiety.normal',seeDoctorKey:'symptom.context.anxiety.seeDoctor'},
  depression:{normalKey:'symptom.context.depression.normal',seeDoctorKey:'symptom.context.depression.seeDoctor'},
  brainfog:{normalKey:'symptom.context.brainfog.normal',seeDoctorKey:'symptom.context.brainfog.seeDoctor'},
  ovulation_pain:{normalKey:'symptom.context.ovulation_pain.normal',seeDoctorKey:'symptom.context.ovulation_pain.seeDoctor'},
  hot_flash:{normalKey:'symptom.context.hot_flash.normal',seeDoctorKey:'symptom.context.hot_flash.seeDoctor'},
  // Vulvovaginal trio (added 2026-08-17). Same two-field shape as every entry above: `normal`
  // answers "is this expected", `seeDoctor` answers "when is it worth raising". NEITHER names a
  // condition — the differential (candidiasis / bacterial vaginosis / atrophic change / contact
  // dermatitis) is deliberately absent from user-facing copy and lives only in engine.js's
  // vaginalSymptomNote comment, per §2's never-name-a-condition rule.
  // The persistent-for-several-days trigger the maintainers asked for is served HERE, on-demand, rather
  // than as a pushed alert: mild cyclical burning would fire a pushed nudge every single cycle,
  // and a warning a user learns to dismiss stops working for the case that matters.
  //
  // The anti-self-treatment line in vaginal_burning's seeDoctor is not editorial caution — it is
  // the CDC 2021 STI Treatment Guidelines' own position, and their reason for it is stronger than
  // the one usually given: "even women who have previously received a diagnosis of VVC by a
  // clinician are not necessarily more likely to be able to diagnose themselves", and unnecessary
  // OTC use "can lead to a delay in treatment of other vulvovaginitis etiologies". That is
  // precisely the failure mode a tracker that surfaces recurrence could otherwise encourage.
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — on AGENTS.md's clinical-copy list.
  vaginal_burning:{normalKey:'symptom.context.vaginal_burning.normal',seeDoctorKey:'symptom.context.vaginal_burning.seeDoctor'},
  exertion_leakage:{normalKey:'symptom.context.exertion_leakage.normal',seeDoctorKey:'symptom.context.exertion_leakage.seeDoctor'},
  urge_leakage:{normalKey:'symptom.context.urge_leakage.normal',seeDoctorKey:'symptom.context.urge_leakage.seeDoctor'},
  pelvic_bulge:{normalKey:'symptom.context.pelvic_bulge.normal',seeDoctorKey:'symptom.context.pelvic_bulge.seeDoctor'},
  dyschezia:{normalKey:'symptom.context.dyschezia.normal',seeDoctorKey:'symptom.context.dyschezia.seeDoctor'},
  dysuria:{normalKey:'symptom.context.dysuria.normal',seeDoctorKey:'symptom.context.dysuria.seeDoctor'},
  dyspareunia:{normalKey:'symptom.context.dyspareunia.normal',seeDoctorKey:'symptom.context.dyspareunia.seeDoctor'},
  vaginal_itching:{normalKey:'symptom.context.vaginal_itching.normal',seeDoctorKey:'symptom.context.vaginal_itching.seeDoctor'},
  vaginal_dryness:{normalKey:'symptom.context.vaginal_dryness.normal',seeDoctorKey:'symptom.context.vaginal_dryness.seeDoctor'},
};

// Metabolic "why" explainers for the premenstrual symptom-pattern breakdown in Insights.jsx
// (the "چرا؟" expand under a detected premenstrual pattern). Distinct from SYMPTOM_CONTEXT
// above: SYMPTOM_CONTEXT answers "is this normal / when should I see a doctor", this answers
// "what's the underlying metabolic mechanism" for a symptom the engine has already classified
const SYMPTOM_METABOLIC_NOTE={
  food_craving:'symptom.metabolic.food_craving',
  fatigue:'symptom.metabolic.fatigue',
};

const SYMPTOM_CLUSTER_NOTES = [
  {
    key: 'endometriosis-leaning',
    labelKey: 'cluster.note.endometriosis_leaning.label',
    symptomIds: ['cramps', 'pelvic_heavy', 'digestive', 'bloating'],
    textKey: 'cluster.note.endometriosis_leaning.text',
  },
  {
    key: 'pcos-leaning',
    labelKey: 'cluster.note.pcos_leaning.label',
    symptomIds: ['acne', 'fatigue'],
    textKey: 'cluster.note.pcos_leaning.text',
  },
];

// Reproductive-coercion-context safety note. Deliberately does NOT include a hotline name, phone
// number, or any specific external resource: see docs/MENSTRUAL_SCIENCE_REFERENCES.md "Reproductive
// coercion / app-as-safety-tool design" for why — an outdated, monitored, or context-inappropriate
// resource could put a coerced user at real risk, and this app has no way to keep such a reference
// current. What IS included is awareness of this app's own existing technical mitigations (PIN
// lock, decoy mode, lock-screen notification hiding — see PRIVACY.md) and a generic "trusted
// person in your own life" framing.
// CLINICIAN-REVIEWED 2026-07-18: `title`, `appFeatures`, `closing` approved verbatim. `text` had a
// dropped negation — originally read "...بدون که این وضعیت عادی یا حق کس دیگه‌ایه", literally
// telling the reader this situation IS normal / IS someone else's right, the exact opposite of the
// intended meaning — caught by the reviewer and fixed to "...این وضعیت عادی نیست و حق هیچ‌کس
// دیگه‌ای نیست." Cleared for shipping.
const SHARE_MESSAGES = {
  menstrual: {
    partnerKey: 'share.menstrual.partner',
    friendKey: 'share.menstrual.friend',
  },
  follicular: {
    partnerKey: 'share.follicular.partner',
    friendKey: 'share.follicular.friend',
  },
  ovulation: {
    partnerKey: 'share.ovulation.partner',
    friendKey: 'share.ovulation.friend',
  },
  luteal: {
    partnerKey: 'share.luteal.partner',
    friendKey: 'share.luteal.friend',
  },
  pms: {
    partnerKey: 'share.pms.partner',
    friendKey: 'share.pms.friend',
  },
};

export { PHASE_LABELS, REGULARITY_LABELS, regularityLabel, PHASE_EXPLANATIONS, MICRO_INSIGHTS, microInsight, SYMPTOM_CONTEXT, SYMPTOM_METABOLIC_NOTE, dailyQuotes, registerContent, registerContentLoader, ensureContent, dischargeSelfCheck, painSelfCheck, bleedSelfCheck, bbtGuide, irregularCycleGuide, feverTssGuide, painReliefGuide, emergencyContraceptionGuide, birthControlComparisonGuide, SYMPTOM_CLUSTER_NOTES, safetyNote, SHARE_MESSAGES };
