// The onboarding flow (PROFILE_ONBOARDING_SPEC.md §7), moved VERBATIM out of profileControls.js on
// 2026-11-17, which still re-exports every name here.
//
// WHY ITS OWN FILE: on a clean first run, src/Root.jsx draws Onboarding before App.jsx has loaded,
// and Onboarding needs exactly this part of profileControls.js. profileControls.js also imports
// engine.js (for the fast log's missed-dose control), so importing it from Onboarding put the whole
// engine — 17 kB gzip — in front of the first paint. This file imports format.js only; keep it that
// way (vite.config.js's guardFirstPaint fails the build if engine.js reaches the first paint).
import { addISO } from './format.js';

// ---------------------------------------------------------------------------------------------
// Onboarding question list (§7).
//
// A FLAT LIST WITH PREDICATES, not a nested decision tree — the spec's own implementation note, and
// it earns its keep three ways: each question is individually testable, adding or reordering one is
// a single entry rather than a tree rewrite, and the path length for any given user is just a
// filter over this array instead of something you have to trace by hand.
//
// `shouldAsk` must be TOTAL: it is called with partially-filled drafts constantly (that is the
// point), so it may never assume a field is present. Tests call every predicate with `{}` and with
// a fully-populated draft and require that neither throws.
//
// A note on the spec's own path-length table (§7 "Path lengths"), which does NOT match its
// predicates and is wrong in two places — recorded here rather than silently reconciled:
//   - It gives "Postpartum: 2", but Q2's predicate is `lifeStage !== 'pregnant'`, so a postpartum
//     user is asked about contraception (§7 argues for exactly this: "a breastfeeding postpartum
//     woman on a progestin-only pill is extremely common") and about intent. The real path is 4.
//     The predicates are followed, because they encode the reasoning and the table doesn't.
//   - It gives "Conceiving: 8 / Avoiding: 9", one more than the predicates produce (7 and 8). The
//     spec's numbering skips Q8 entirely — the table counted a question that was never written.
export const ONBOARDING_QUESTIONS = [
  // Asked first because it gates more downstream behaviour than any other answer, and it collapses
  // the pregnant path from six meaningless questions to one.
  { id: 'lifeStage', shouldAsk: () => true },

  { id: 'menarcheMonth', shouldAsk: d => d.lifeStage === 'menarche' },
  { id: 'postpartumDetails', shouldAsk: d => d.lifeStage === 'postpartum' },

  // Separate from lifeStage on purpose: contraception is ORTHOGONAL to life stage. A perimenopausal
  // woman can be on the pill; a teenager may be on it for dysmenorrhoea. Folding the two into one
  // single-select forces a false exclusive choice and silently loses one of the two facts.
  { id: 'contraception', shouldAsk: d => d.lifeStage !== 'pregnant' },

  // The engine cannot cold-start without a last-period date, and for a pregnant or postpartum user
  // predictions are suspended anyway, so asking is pure friction.
  { id: 'lastPeriod', shouldAsk: d => d.lifeStage !== 'pregnant' && d.lifeStage !== 'postpartum' },
  // Its answer is used only to seed the period she dated, so it goes when she skips the date
  // («یادم نیست — بعداً ثبت می‌کنم», 2026-11-29).
  { id: 'periodLength', shouldAsk: d => d.lifeStage !== 'pregnant' && d.lifeStage !== 'postpartum' && !d.lastPeriodSkipped },
  // Skipped for 'menarche': asking a girl in the developmental window for her typical cycle length
  // asks her to report a rhythm that physiologically may not exist yet.
  { id: 'cycleLength', shouldAsk: d => d.lifeStage !== 'pregnant' && d.lifeStage !== 'postpartum' && d.lifeStage !== 'menarche' },

  // The core question. Asked of EVERYONE who isn't pregnant, not just irregular users: regularity
  // and concerns are orthogonal — a perfectly regular woman can have PMDD-grade PMS, can be trying
  // to conceive, can be worried about pregnancy. Gating this on irregularity silently drops all
  // three into a minimal profile that is wrong for them.
  { id: 'intent', shouldAsk: d => d.lifeStage !== 'pregnant' },

  // MANDATORY when she ticks «نگرانم باردار بشم». Must not be optimised away: that checkbox is a
  // much weaker statement than "I am using this app as my contraception", and mapping it silently
  // to trackingGoal='prevent' would both over-claim what she said and bypass the FAM safety copy
  // that guards that mode everywhere else in the app (§11.5).
  { id: 'preventGate', shouldAsk: d => (d.intents || []).includes('avoid') },

  // Only users for whom daily temping is actually load-bearing ever see it. The shipped flow asked
  // for it as the SECOND screen, before she had used the app once. Since 2026-11-29 it is an
  // INFORMATION screen, not a question (id kept so the native goldens and paths do not churn): its
  // answer gated nothing — BBT and mucus come from the goal (rankLogControls) — and «فعلاً نه»
  // promised calendar-only predictions while the temperature prompt still appeared every morning.
  // It now tells her what she will be asked and that a missed day is fine. `effort` stays in the
  // profile, always 'minimal' for a new answer set, because nothing reads it.
  { id: 'effort', shouldAsk: d => { const g = derivedTrackingGoal(d); return g === 'prevent' || g === 'conceive'; } },

  // Not a persisted toggle — see MRS_OFFER_IS_INFORMATIONAL below.
  { id: 'mrsOffer', shouldAsk: d => d.lifeStage === 'perimenopause' },
];

// The spec (§7 Q10) describes the MRS question as enabling MRS and scheduling a periodic due-nudge.
// Neither exists to be done: the MRS entry row is already gated purely on `perimenopauseFlag`, which
// this flow has set by the time Q10 renders, and there is no periodic-nudge mechanism in the app at
// all. Rather than persist a flag that does nothing, or invent a scheduler in an onboarding commit,
// this screen is INFORMATIONAL — it tells her the questionnaire exists and where it lives. That is
// not a downgrade: §1's complaint about MRS is literally "a perimenopausal user only finds it if she
// already knows to look", and being told during onboarding is the fix for that.
export const MRS_OFFER_IS_INFORMATIONAL = true;

// The tracking goal implied by the answers so far. ONE definition, used by both the effort
// question's predicate and buildProfileWrites — they disagreed before 2026-08-16 and the bug that
// caused was silent and expensive: `effort`'s shouldAsk read a `draft.trackingGoal` field that only
// the prevent-gate screen ever wrote, so ticking «می‌خوام باردار بشم» left it at 'track', the
// symptothermal question was never asked, and a woman trying to conceive ended up on
// effort:'minimal' with no BBT or mucus in her fast log — the two inputs she needs most. The final
// saved goal was still correct, which is exactly why nothing downstream looked wrong.
//
// preventConfirmed (the mandatory safety gate's answer, §11.5) wins over a 'conceive' tick if both
// are somehow set: 'prevent' carries the stricter safety semantics, so it is the safe direction to
// resolve a contradiction in.
export function derivedTrackingGoal(draft) {
  const d = draft || {};
  const intents = Array.isArray(d.intents) ? d.intents : [];
  return d.preventConfirmed ? 'prevent' : intents.includes('conceive') ? 'conceive' : 'track';
}

// The predicates applied to the draft exactly as it stands, stale answers included. Internal:
// everything outside this file goes through questionsFor, which drops stale answers first.
function rawQuestionsFor(draft) {
  const d = draft || {};
  return ONBOARDING_QUESTIONS.filter(q => q.shouldAsk(d));
}

// Which questions a given draft will be asked. The path length for any user is this array's length.
// Computed on answeredDraft(), so a stale answer cannot put a question on her path either: a
// pregnant user who had ticked «شناختن روزهای پرخطر» before going back was otherwise sent to the
// safety gate straight after «باردارم» (2026-11-29).
export function questionsFor(draft) {
  return rawQuestionsFor(answeredDraft(draft));
}

// What each question's answer resets to when the question is NOT on her path. Keys are question
// ids; every id that writes a draft field must be here (a test checks the list against
// ONBOARDING_QUESTIONS). lifeStage is always asked; mrsOffer writes nothing.
const UNASKED_ANSWER = {
  menarcheMonth: { menarcheApprox: null },
  postpartumDetails: { postpartumSince: null, postpartumBreastfeeding: false },
  contraception: { contraceptionMethod: null },
  lastPeriod: { lastDate: '', lastPeriodSkipped: false },
  periodLength: { periodLen: 5 },
  cycleLength: { cycleStage: null, cycleLen: 28, cycleLengthAnswered: false },
  intent: { intents: [] },
  preventGate: { preventConfirmed: false, preventAnswered: false },
  effort: { effort: null },
};
export const ANSWER_RESETTING_QUESTIONS = Object.keys(UNASKED_ANSWER);

// The draft with every answer to a question she is no longer asked put back to its default
// (2026-11-29). The screens keep stale answers on purpose — going back and forward again should
// restore what she typed — but nothing may SAVE one. Before this, three real paths did:
//   - she ticked «شناختن روزهای پرخطر», confirmed the safety gate, went back and unticked it, and
//     was saved in prevent mode anyway (derivedTrackingGoal reads preventConfirmed first);
//   - she answered the adult questions, went back and picked «باردارم», and was saved with the
//     pill, DRSP switched on and a seeded period she was never asked about;
//   - she picked menarche and a month, then switched stage, and the adult kept menarcheApprox,
//     which widens the engine's irregularity band for her.
// Repeated until nothing changes, because clearing one answer can take another question off the
// path (no intents → no safety gate → no effort question).
export function answeredDraft(draft) {
  let d = { ...(draft || {}) };
  for (let pass = 0; pass <= ONBOARDING_QUESTIONS.length; pass++) {
    const asked = new Set(rawQuestionsFor(d).map(q => q.id));
    const next = { ...d };
    for (const id of ANSWER_RESETTING_QUESTIONS) if (!asked.has(id)) Object.assign(next, UNASKED_ANSWER[id]);
    // An answer her screens never offered is stale too: a girl who first answered as an adult and
    // then picked menarche keeps neither a conceive/avoid tick nor a copper IUD (2026-11-29).
    const offered = new Set(intentOptionsFor(next.lifeStage).map(o => o.id));
    if (Array.isArray(next.intents)) next.intents = next.intents.filter(id => offered.has(id));
    if (next.contraceptionMethod != null && !contraceptionOptionsFor(next.lifeStage).some(o => o.id === next.contraceptionMethod)) {
      next.contraceptionMethod = null;
    }
    if (rawQuestionsFor(next).map(q => q.id).join() === [...asked].join()) return next;
    d = next;
  }
  return d;
}

// The advance step, exported so the FLOW can be tested and not just the predicates. Onboarding.jsx
// calls exactly this — it holds no branching of its own. That matters: the conceive bug above lived
// in the gap between what the predicates do with a hand-built draft and what they do with the draft
// the screens actually produce, and every test I had was on the former side of that gap.
// Returns the next question's id, or null when there is nothing left to ask (i.e. finish).
export function nextQuestionId(draft, currentId) {
  const vis = questionsFor(draft);
  const i = vis.findIndex(q => q.id === currentId);
  return (i >= 0 && i + 1 < vis.length) ? vis[i + 1].id : null;
}

// The eight answers to «چی برات مهمه؟» (§5 axis C) — ONE list, used by onboarding and by
// «پروفایل من». It briefly wasn't: the settings page carried its own shortened labels, and the
// short set lost the distinctions the long one had. «علائم قبل از پریود» and «الگو داشتن علائم»
// became nearly the same phrase for two different things (one is "this hurts", the other is "I want
// to know whether it recurs" — they turn on different features), and «خونریزی زیاد» read as a
// statement of fact rather than an answer to what matters to her. Two vocabularies for one question
// also means she has to learn it twice.
//
// `label` is written to stand alone in a chip, so both surfaces can use it. It is first-person and
// verb-led, because the question is «چی برات مهمه؟» and an answer to that is a sentence about her,
// not a category name.
//
// `sub` says WHAT THE APP WILL DO, shown in onboarding where there is room. Each one must stay
// literally true — this is the app's promise about §2 ("the profile decides what the daily log
// surfaces") made visible, and a sub that over-claims is worse than no sub. Note `avoid` in
// particular describes the safety GATE, not the fertile window: ticking it must never read as
// having switched prevent mode on (§11.5).
// ALL NOT-YET-NATIVE-SPEAKER-REVIEWED — see AGENTS.md's clinical-copy list.
// LIFE_STAGE_OPTIONS — the ONE list of answers to «مرحلهٔ زندگی» (unified 2026-08-16).
//
// Onboarding and «پروفایل من» ask the identical question, and until this was unified they each
// carried their own copy — with a different ORDER and different WORDING. The profile page listed
// «هیچ‌کدوم از موارد بالا» SECOND, with a single option above it, so "none of the above" referred to
// nothing (the maintainers' report). They also disagreed on perimenopause: «فکر می‌کنم به یائسگی نزدیک
// شدم» in one and «نزدیک یائسگی» in the other, for the option that switches on STRAW+10 signal
// handling. This is the exact drift INTENT_OPTIONS was made shared to prevent; the life-stage
// question simply never got the same treatment.
//
// ORDER IS PART OF THE CONTENT, not styling. The specific, checkable states come first, then
// «هیچ‌کدوم» as the residual, then «ترجیح می‌دم نگم» last — a catch-all that isn't at the bottom is
// a broken sentence, and "prefer not to say" belongs after the real answers rather than competing
// with them. A test pins both positions.
//
// `sub` is rendered by onboarding (roomy, one question per screen) and omitted by the settings
// page (a dense list of six cards). Same strings either way — the page shows less, never different.
// labelKey/subKey, not label/sub — resolved via t() at render, same catalog pattern as
// symptoms.jsx/drsp.jsx (2026-08-24 i18n pass). `subKey` is null exactly where `sub` used to be
// null ('reproductive' has no sub — six roomy cards is an onboarding screen, this one row isn't).
export const LIFE_STAGE_OPTIONS = [
  { id: 'menarche',      labelKey: 'lifeStageOption.menarche.label',      subKey: 'lifeStageOption.menarche.sub' },
  { id: 'pregnant',      labelKey: 'lifeStageOption.pregnant.label',      subKey: 'lifeStageOption.pregnant.sub' },
  { id: 'postpartum',    labelKey: 'lifeStageOption.postpartum.label',    subKey: 'lifeStageOption.postpartum.sub' },
  { id: 'perimenopause', labelKey: 'lifeStageOption.perimenopause.label', subKey: 'lifeStageOption.perimenopause.sub' },
  { id: 'reproductive',  labelKey: 'lifeStageOption.reproductive.label',  subKey: null },
  { id: 'undisclosed',   labelKey: 'lifeStageOption.undisclosed.label',   subKey: 'lifeStageOption.undisclosed.sub' },
];

export const INTENT_OPTIONS = [
  { id: 'literacy',  labelKey: 'intentOption.literacy.label',  subKey: 'intentOption.literacy.sub' },
  { id: 'symptoms',  labelKey: 'intentOption.symptoms.label',  subKey: 'intentOption.symptoms.sub' },
  // Reworded 2026-08-16 (the old «نگرانم ناخواسته باردار بشم» misleads in «پروفایل من»).
  // In ONBOARDING that label was safe, because the FAM safety gate is the very next screen. In the
  // profile editor there is no next screen: ticking it writes `intents` and reorders tabs, full
  // stop — no gate, no trackingGoal change, no warning. Stating a fear and watching a chip light up
  // reads as "the app is now handling this", which is the one impression §11.5 exists to prevent.
  // The label now names a PRIORITY she is setting, not a mode she is entering; «هدف ردیابی» is the
  // control that changes behaviour, and it carries the FAM confirm. ProfileSettings shows a note
  // pointing at it whenever this is ticked without the goal being set.
  { id: 'avoid',     labelKey: 'intentOption.avoid.label',     subKey: 'intentOption.avoid.sub' },
  { id: 'conceive',  labelKey: 'intentOption.conceive.label',  subKey: 'intentOption.conceive.sub' },
  { id: 'bleeding',  labelKey: 'intentOption.bleeding.label',  subKey: 'intentOption.bleeding.sub' },
  { id: 'patterns',  labelKey: 'intentOption.patterns.label',  subKey: 'intentOption.patterns.sub' },
  { id: 'clinical',  labelKey: 'intentOption.clinical.label',  subKey: 'intentOption.clinical.sub' },
  { id: 'undecided', labelKey: 'intentOption.undecided.label', subKey: 'intentOption.undecided.sub' },
];

// What the intent screen OFFERS her (2026-11-29). A girl in her first years after menarche is not
// offered «می‌خوام باردار بشم» or «شناختن روزهای پرخطر بارداری»: the 2026-09-04 adolescent design review says
// not to add fertility/ovulation emphasis for this cohort (cycles are commonly anovulatory, a
// confident fertile window would be wrong) and not to surface contraception unprompted. Both stay
// reachable from «پروفایل من» («هدف ردیابی» and the intent list there are unfiltered) — that record
// also says removing these surfaces outright would be worse, since she has the least access to
// accurate information elsewhere. answeredDraft drops either if a stale tick survives.
const MENARCHE_HIDDEN_INTENTS = ['conceive', 'avoid'];
export function intentOptionsFor(lifeStage) {
  return lifeStage === 'menarche' ? INTENT_OPTIONS.filter(o => !MENARCHE_HIDDEN_INTENTS.includes(o.id)) : INTENT_OPTIONS;
}

// The contraception question's answers (moved here from Onboarding.jsx so the native ports share one
// list). For a menarche girl the question is asked about MEDICATION (2026-11-29): a teenager on the
// pill is usually on it for period pain, heavy bleeding or acne, the answer still tells the engine
// a hormonal method is set, and a screen asking about medicine is what someone reading over her
// shoulder sees instead of one asking about contraception. The copper IUD — contraception only — is
// not offered to her. The ids are unchanged, so nothing downstream can tell the two lists apart.
export const CONTRACEPTION_OPTIONS = [
  { id: 'shortActing', titleKey: 'onboarding.contraceptionOption.shortActing' },
  { id: 'larc', titleKey: 'onboarding.contraceptionOption.larc' },
  { id: 'injectable', titleKey: 'onboarding.contraceptionOption.injectable' },
  { id: 'copperIud', titleKey: 'onboarding.contraceptionOption.copperIud' },
  { id: null, titleKey: 'onboarding.contraceptionOption.none' },
];
const MENARCHE_CONTRACEPTION_OPTIONS = [
  { id: 'shortActing', titleKey: 'onboarding.contraceptionOption.shortActingMenarche' },
  { id: 'larc', titleKey: 'onboarding.contraceptionOption.larc' },
  { id: 'injectable', titleKey: 'onboarding.contraceptionOption.injectable' },
  { id: null, titleKey: 'onboarding.contraceptionOption.none' },
];
export function contraceptionOptionsFor(lifeStage) {
  return lifeStage === 'menarche' ? MENARCHE_CONTRACEPTION_OPTIONS : CONTRACEPTION_OPTIONS;
}
// The question's title and sub-line, keyed the same way. Written out so i18n.test.js sees each key.
export function contraceptionCopyFor(lifeStage) {
  return lifeStage === 'menarche'
    ? { titleKey: 'onboarding.contraception.titleMenarche', subKey: 'onboarding.contraception.subMenarche' }
    : { titleKey: 'onboarding.contraception.title', subKey: 'onboarding.contraception.sub' };
}

// The two that are DELIBERATELY inert — every other intent must change something downstream, and a
// test enforces that. 'undecided' is answered later by §10's drift proposal rather than by changing
// anything now.
//
// 'literacy' is inert for EVERYONE again (2026-11-03, product decision when the wiki tab was removed).
// From 2026-09-06 (index task 28) it added
// the wiki tab for a `menarche` user, on the research doc's finding that for her, accurate
// information on demand is the app's main value. With the tab gone there was nothing to add; the
// wiki stays one tap away for everyone through the Insights search box. Asked whether a teen's
// literacy choice should do something else instead (e.g. the search box on Calendar too), the maintainers
// chose nothing extra.
export const INERT_INTENTS = ['literacy', 'undecided'];

// §12.5, a deliberate product decision: both «فقط می‌خوام بدنم رو بهتر بشناسم» and «الان مطمئن نیستم» are EXCLUSIVE.
// Each is a "nothing specific applies to me" answer; holding either alongside «نگرانم باردار بشم» is
// self-contradictory, and allowing it just moves the contradiction downstream for the profile to
// arbitrate later with less information than the user had at the moment she tapped.
export const EXCLUSIVE_INTENTS = ['literacy', 'undecided'];

// «شناختن روزهای پرخطر بارداری برام مهمه» and «می‌خوام باردار بشم» are OPPOSITE goals (2026-11-29,
// the maintainers). Until this date both could be ticked; declining the safety gate then saved her as
// 'conceive' with 'avoid' still in her intents, and confirming it saved 'prevent' with 'conceive'
// still there — the contradiction was left for derivedTrackingGoal to arbitrate. Ticking one now
// unticks the other, the same way EXCLUSIVE_INTENTS clears everything else.
export const OPPOSED_INTENTS = { avoid: 'conceive', conceive: 'avoid' };

export function toggleIntent(intents, id) {
  const cur = Array.isArray(intents) ? intents : [];
  if (cur.includes(id)) return cur.filter(x => x !== id);
  if (EXCLUSIVE_INTENTS.includes(id)) return [id];
  return [...cur.filter(x => !EXCLUSIVE_INTENTS.includes(x) && x !== OPPOSED_INTENTS[id]), id];
}

// ---------------------------------------------------------------------------------------------
// buildProfileWrites — the onboarding draft translated into a saveAll() patch.
//
// §6/§13: the profile is WRITTEN BY onboarding into the existing top-level fields, it does not
// replace them. analyze()'s signature is untouched and every existing consumer keeps reading what
// it already read; profile.lifeStage is the mirror, not the source of truth.
// DRSP auto-start (a deliberate product decision; the case against it is recorded below).
//
// Both of these intents are the same statement in different words: "my premenstrual symptoms are a
// problem and I want to understand them." DRSP is the instrument that answers it, and the engine
// needs TWO COMPLETE CYCLES of it before symptomPatterns says anything at all. Asking her to find
// and enable a settings toggle first meant the two-cycle clock never started for most people.
//
// `patterns` is included alongside `symptoms` because its own `sub` line literally promises «فرم
// روزانهٔ DRSP بهت پیشنهاد می‌شه» — enabling for the vaguer chip and not for the one that names the
// form would be incoherent.
//
// THE CASE AGAINST, recorded because someone will revisit this: DRSP carries daily
// hopelessness/worthlessness/out-of-control ratings. AGENTS.md classes it as a psychiatric record
// and the decoy strip removes it for that reason, so auto-enabling it is unlike every other opt-in
// in this app. The argument that carried the decision is clinically sound —
// distressing premenstrual symptoms is precisely the indication for a DRSP, and a screening
// instrument nobody can find screens nobody. Two things make it defensible in practice and MUST
// stay true: enabling writes NO data (she still fills it or doesn't), and the fast log discloses
// that it was switched on and where to switch it off.
const DRSP_AUTO_INTENTS = ['symptoms', 'patterns'];

// 🔴 LIFE-STAGE GATE (added 2026-09-06). Until this date the auto-enable was gated
// on INTENT ALONE — and the very next line of buildProfileWrites reads `d.lifeStage` to pick a
// cycleStage, so the code already knew and simply did not use it.
//
// What that meant concretely: a 13-year-old who ticked «علائم قبل از پریود اذیتم می‌کنه» — which is
// what a girl with bad cramps ticks — had a daily form switched on asking her to rate «ناامیدی»
// (hopelessness), «احساس گناه» (guilt/worthlessness), rejection sensitivity and anxiety. Nobody
// decided that for adolescents. The gate was never written.
//
// The objection recorded above was argued about ADULTS, where the counter-argument is clinically
// sound. For a girl at menarche it is a different proposition: in a population where menarche is
// already the most distressing event of puberty, asking her to rate her hopelessness every day
// BECAUSE SHE SAID HER CRAMPS HURT is not the same trade.
//
// ALLOWLIST, NOT A BLOCKLIST, and that is the load-bearing choice. `hasMissableDose()` in engine.js
// made exactly this switch for exactly this reason — a blocklist (`lifeStage !== 'menarche'`) means
// every future life stage auto-enables by default and is only excluded if someone remembers. Here
// the default must be "do not switch on a psychiatric record", so an unknown, absent or new stage
// fails CLOSED. `undisclosed` is deliberately outside the allowlist: it is also what a girl who
// does not want to say picks, and it is `DECOY_PROFILE`'s value.
//
// The cost is real and worth stating: an adult who picked «ترجیح می‌دم نگم» no longer gets the
// auto-start and must find the Settings toggle — which is exactly what every user did before
// 2026-08-16, so it is a return to an accepted state, not a new harm.
const DRSP_AUTO_LIFE_STAGES = ['reproductive', 'perimenopause', 'pregnant', 'postpartum'];

// The sub-line under an intent card, for HER life stage (2026-11-29). Each sub must be literally
// true about what the app then does, and two of them are not true for everyone: the daily DRSP form
// switches on for «علائم قبل از پریود اذیتم می‌کنه» and «می‌خوام بدونم علائمم الگو دارن یا نه» only
// on DRSP_AUTO_LIFE_STAGES. For a menarche girl or «ترجیح می‌دم نگم», the one true effect is that the
// «علائم و درد» section moves up in her day log (orderDayTabs), so that is what her card says. Keys
// are written out so i18n.test.js's scanner sees each one.
export function intentSubKeyFor(option, lifeStage) {
  if ((option.id === 'symptoms' || option.id === 'patterns') && !intentWantsDrsp([option.id], lifeStage)) {
    return 'intentOption.symptoms.subNoDrsp';
  }
  return option.subKey;
}

export function intentWantsDrsp(intents, lifeStage) {
  const list = Array.isArray(intents) ? intents : [];
  if (!DRSP_AUTO_LIFE_STAGES.includes(lifeStage)) return false;
  return DRSP_AUTO_INTENTS.some(id => list.includes(id));
}


// Three period starts delimit two complete cycles — the maintainers' own definition of the window. Counting
// STARTS rather than elapsed days is what makes it a cycle window instead of a ~56-day guess, and
// it self-corrects for anyone irregular, which is disproportionately who this cohort is.
const DRSP_PROMPT_CYCLES = 3;

// Is the daily fast-log prompt still owed? Only ever closes for the AUTO-started cohort:
// `drspPromptSince` is null for anyone who enabled DRSP herself from settings, and she keeps the
// prompt indefinitely because she went looking for it. This is a prompt window, not a feature flag
// — when it closes, DrspCard is still right there in the day editor's energy tab. Demote the
// nagging, never remove the control.
export function drspPromptWindowOpen(profile, a) {
  const since = profile && profile.drspPromptSince;
  if (!since) return true;
  const history = (a && Array.isArray(a.cycleHistory)) ? a.cycleHistory : [];
  const startsSince = history.filter(c => c && typeof c.start === 'string' && c.start >= since).length;
  return startsSince < DRSP_PROMPT_CYCLES;
}

export function buildProfileWrites(draft, today) {
  const d = answeredDraft(draft);
  const intents = Array.isArray(d.intents) ? d.intents : [];

  // Same derivation the effort question's predicate uses — see derivedTrackingGoal. Ticking
  // «نگرانم باردار بشم» alone must never reach 'prevent'; only the mandatory safety gate does.
  const trackingGoal = derivedTrackingGoal(d);

  const isPregnant = d.lifeStage === 'pregnant';
  const isPostpartum = d.lifeStage === 'postpartum';

  return {
    profile: {
      lifeStage: d.lifeStage || 'undisclosed',
      menarcheApprox: d.menarcheApprox || null,
      intents,
      // `effort` is now a RECORD of what she answered at Q9, not a filter. Nothing gates on it:
      // it exists so the app can be honest with her about prediction accuracy (and so the
      // prevent-mode precaution copy knows whether she said she'd temp), while adherence itself is
      // measured. See rankLogControls' comment for why gating on it was wrong.
      effort: d.effort || 'minimal',
      version: 1,
      completedAt: today,
      lastReviewedAt: today,
      // Anchors the two-cycle prompt window. Set ONLY when the auto-start fires, so a user who
      // enables DRSP herself later keeps the prompt forever — see drspPromptWindowOpen.
      drspPromptSince: intentWantsDrsp(intents, d.lifeStage) ? today : null,
      conceiveSince: trackingGoal === 'conceive' ? today : null,
    },
    trackingGoal,
    // See DRSP_AUTO_INTENTS. Written only as `true`: this must never be the thing that turns DRSP
    // OFF, or re-answering onboarding would silently revoke a form she had been filling in.
    ...(intentWantsDrsp(intents, d.lifeStage) ? { drspEnabled: true } : {}),
    // For 'menarche' the engine's own 'new' bucket is the point; otherwise Q5's factual answer.
    cycleStage: d.lifeStage === 'menarche' ? 'new' : (d.cycleStage ?? null),
    perimenopauseFlag: d.lifeStage === 'perimenopause',
    pregnantSince: isPregnant ? today : null,
    postpartumSince: isPostpartum ? (d.postpartumSince || null) : null,
    postpartumBreastfeeding: isPostpartum ? !!d.postpartumBreastfeeding : false,
    contraception: d.contraceptionMethod
      ? { method: d.contraceptionMethod, since: today, stoppedAt: null }
      : null,
    onboarded: true,
    // DELIBERATELY ABSENT, each for its own reason:
    //   calSystem      — the onboarding date picker's شمسی/میلادی toggle is only how she TYPED the
    //                    date. It must not set the app-wide calendar; App.jsx has carried that note
    //                    since the original flow and a mechanical answer→write mapping would undo
    //                    it. Pinned by a test.
    //   enabledSymptoms— null already MEANS "the default set" (§4: seed DEFAULT_ENABLED_SYMPTOMS and
    //                    let symptomPatterns narrow it after two cycles). Writing the defaults
    //                    explicitly would only freeze them against a future change to that list.
    //   (drspEnabled was on this list until 2026-08-16 — "«الگو داشتن علائم» promotes DRSP; it
    //    does not switch it on" — and is now written above. See DRSP_AUTO_INTENTS for the reversal
    //    and for the objection that lost.)
  };
}

// Onboarding's seeded period: the start she dated and the length she gave, and NOTHING she did not
// say (2026-11-29). The engine needs the start and the length (V114: the seeded period is the
// confirmed episode periodLength anchors on); it never needed an intensity.
//
// Until this date every seeded day carried an invented medium→heavy→light pattern plus `cramp: 0`
// and empty symptom lists. Saved as if she had logged them, they fed the app: a 7-day period
// already carried three "heavy" days, so one real heavy period later fired heavyFlowNote
// ("repeated heavy periods") half on data she never entered; the zeros counted as "logged, no
// symptoms" in symptomPatterns' any-entry denominator; and they went into backups and the doctor
// report. Every seeded day is now plain `medium` — the app's own neutral one-tap entry, the same
// shape as Calendar's «امروز پریودمه — ثبت کن» — and carries no other field.
//
// The prior start (when she knows her cycle length) is now a whole period of the same length, not a
// single day: a one-day bleed is not the period she described, and it pulled the length average.
export function seedDaysFromOnboarding(draft, today) {
  const d = answeredDraft(draft);
  const seed = {};
  if (!d.lastDate) return seed;
  const len = Math.max(1, d.periodLen || 5);
  const addPeriod = start => {
    for (let i = 0; i < len; i++) {
      const iso = addISO(start, i);
      if (iso <= today && !seed[iso]) seed[iso] = { flow: 'medium' };
    }
  };
  addPeriod(d.lastDate);
  // A known prior start gives the engine one real interval to work from instead of a cold start.
  if (d.cycleStage === 'regular' && d.cycleLen) addPeriod(addISO(d.lastDate, -d.cycleLen));
  return seed;
}

// The message shown when onboarding finishes. «اولین پیش‌بینی سیکل تو آماده است» is true only when
// a period was seeded; a user who skipped the date, or is pregnant or postpartum, has no prediction
// (2026-11-29). hadDays: a re-run over existing history, which keeps its own message.
export function welcomePingKey(draft, today, hadDays) {
  if (hadDays) return 'app.ping.profileUpdated';
  if (Object.keys(seedDaysFromOnboarding(draft, today)).length) return 'app.ping.profileWelcome';
  const stage = answeredDraft(draft).lifeStage;
  return stage === 'pregnant' || stage === 'postpartum' ? 'app.ping.profileWelcomePlain' : 'app.ping.profileWelcomeNoPeriod';
}

// The hormonal methods, as the onboarding answer ids. Mirrors engine.js's
// HORMONAL_CONTRACEPTION_METHODS — this file cannot import engine.js (first paint), so a test holds
// the two lists equal. Copper IUD is deliberately absent: her BBT and mucus still count.
export const HORMONAL_ONBOARDING_METHODS = ['shortActing', 'larc', 'injectable'];
export function usesHormonalMethod(draft) {
  return HORMONAL_ONBOARDING_METHODS.includes(answeredDraft(draft).contraceptionMethod);
}

