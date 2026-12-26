// Profile-driven control ranking — the single place that answers "given this profile, what does
// she actually log, and in what order?" (PROFILE_ONBOARDING_SPEC.md §7, §8, §9).
//
// WHY ONE MODULE. The spec describes three features that read as separate — the onboarding question
// list, DayEditor's tab order, and the Calendar fast-log card — but they are three renderings of one
// decision. Written apart they drift: a fast log offering mucus while the ترشحات tab is demoted
// behind «بیشتر» is precisely the incoherence §2 exists to remove. So the decision lives here once
// and the three UIs are pure consumers.
//
// Pure, no React, no JSX — same posture (and same reason) as engine.js: node:test can require() it
// directly, so the branching logic gets real unit tests instead of being reachable only through a
// mounted component. It may import from format.js/engine.js (both pure); it must never import a
// .jsx file. Labels and icons stay in the components that render them; this file traffics in ids.

import { diff } from './format.js';
import { hasMissableDose } from './engine.js';
import { t } from './i18n.js';

// ---------------------------------------------------------------------------------------------
// DayEditor tab ids. Declared here rather than in components.jsx so orderDayTabs() can be tested
// without bundling JSX; components.jsx imports this and keeps the labels/icons next to the markup.
// The ORDER of this array is the app's long-standing default and doubles as the fallback below.
export const DAY_TAB_IDS = ['clinical', 'bleed', 'discharge', 'energy', 'symptoms', 'sex'];

// Which per-day fields each day-sheet section writes (2026-10-11) — so a row can say "something is
// logged here" before she opens it. Keyed like DAY_TAB_IDS; test/day-section-logged.test.js asserts
// the two match, so a new section cannot ship without saying which fields it owns.
export const DAY_SECTION_FIELDS = {
  clinical: ['bbt', 'lh', 'disturbances'],
  bleed: ['flow', 'pbac', 'notPeriod', 'isPeriod'],
  discharge: ['mucus', 'discharge'],
  energy: ['energy', 'drsp'],
  symptoms: ['symptoms', 'pmsSymptoms', 'postSymptoms', 'sympLevels', 'pain'],
  sex: ['sex'],
};

// A value counts as logged when it carries something: not null/'' /false, not an empty list or
// object, and for a {id: level} map at least one level above zero.
function isLoggedValue(v) {
  if (v == null || v === '' || v === false) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.values(v).some(x => (typeof x === 'number' ? x > 0 : isLoggedValue(x)));
  return true;
}

// Reads the DISPLAY entry the editor is showing, so under decoy a stripped field (sex, drsp, …) is
// absent and its row shows nothing — the mark can never reveal what the decoy view hides.
export function daySectionLogged(id, entry) {
  if (!entry) return false;
  return (DAY_SECTION_FIELDS[id] || []).some(f => isLoggedValue(entry[f]));
}

// How many tabs stay on the visible strip; the rest go behind «بیشتر». DEMOTE, NEVER HIDE — §9 is
// explicit, and hard-hiding a tab would recreate the exact "I can't do X unless Y" bug class this
// codebase has a dedicated skill for chasing. Every id always survives into the returned order.
export const PRIMARY_DAY_TABS = 4;

// How many leading tab slots the day itself is allowed to claim, regardless of profile (§9
// addendum, 2026-09-14, a deliberate product decision). On a day the calendar predicts bleeding, «خونریزی» must be
// reachable without the «بیشتر» expander; on a predicted fertile day, «ترشحات» must be. The profile
// says what she told us she cares about MONTHS ago; the forecast says what is happening to her
// today, and today wins for these two.
export const FORECAST_PINNED_SLOTS = 2;

// Which tab each forecast state pins. Declared as data so the pin can't disagree with DAY_TAB_IDS.
//
// `fertile` pins `discharge`, not `clinical`, and that is the deliberate half of this decision.
// Cervical mucus is the ovulation signal every user has — no thermometer, no strips — and
// engine.js already calls `eggwhite` "the fertile-window signal". `clinical` (BBT + LH) is the
// EQUIPMENT version of the same question, and it already scores 30 for anyone whose intent is
// conceive/avoid, so the cohort that owns a thermometer has it in front of her either way. Pinning
// both would spend all FORECAST_PINNED_SLOTS on ovulation and push bleeding off a day that is
// legitimately both (short cycles reach that overlap — see Calendar.jsx's fertile-overlay comment).
const FORECAST_PINNED_TAB = { bleeding: 'bleed', fertile: 'discharge' };

// On a PMS-window day (and not a bleeding day) the strip opens symptoms then bleeding, landing on
// symptoms (users' report 2026-10-05: «خونریزی» was drifting to the fifth tab and «رابطه جنسی» could
// sit ahead of it). Temperature («بالینی», BBT + LH) leads the three only when the profile rules
// already rank it: the same conceive/avoid/clinical signal that gives `clinical` a positive score
// and puts BBT in the fast log. A woman with no thermometer gets no temperature tab pushed at her.
export const PMS_DAY_TABS = ['symptoms', 'bleed'];
export const PMS_DAY_TABS_WITH_TEMPERATURE = ['clinical', ...PMS_DAY_TABS];
const PMS_LANDING_TAB = 'symptoms';

// «خونریزی» never sits further back than the SECOND tab, on any day, for any profile (2026-10-11,
// the maintainers: "still the bleeding is far away"). The 2026-10-05 fix only covered PMS days; on every
// other day a conceive/avoid + symptoms profile ranked it fifth of six, behind temperature,
// symptoms, discharge and sex, because the profile scores never give `bleed` anything unless she
// ticked «خونریزی». Bleeding is the one thing every user of a period tracker logs, so it gets a
// position floor rather than a score: a score would have to out-bid every intent to guarantee
// anything. The floor never touches the FIRST slot, so a temperature user still opens on
// temperature. On a fertile day the forecast pin owns two slots and the floor steps back to the
// third, so a conceive user keeps temperature and discharge in front on the days they matter most.
export const BLEED_MAX_INDEX = 1;

// Move `required` ids into the first `slots` positions, disturbing nothing when they are already
// there. Order among the required ids is FORECAST_PINNED_TAB's own (bleeding before fertile): on a
// day that is both, bleeding is the more urgent of the two.
function pinToFrontSlots(order, required, slots) {
  const present = required.filter(id => order.includes(id));
  if (present.every(id => order.indexOf(id) < slots)) return order;
  return [...present, ...order.filter(id => !present.includes(id))];
}

// Move `id` forward to `maxIndex` if it sits further back; never moves it backwards.
function floorTabIndex(order, id, maxIndex) {
  if (order.indexOf(id) <= maxIndex) return order;
  const rest = order.filter(x => x !== id);
  return [...rest.slice(0, maxIndex), id, ...rest.slice(maxIndex)];
}

// Fast-log control ids (§8). Deliberately NOT one-to-one with DayEditor tabs: a tab is a surface,
// a control is a single input she can complete in one tap without leaving the calendar.
//
// 'pain' and 'energy' (added 2026-09-07, task 29, the 2026-09-04 adolescent psychology review) are the
// two ids the adult-goal-driven ranking below never emits — no `trackingGoal`/intent path reaches
// them for anyone but a `menarche` profile (see rankLogControls' adolescent branch). Kept as
// first-class LOG_CONTROL_IDS rather than a special-cased side channel so `dayTabForControl`,
// FastLog.jsx's render table, and the "every control maps to a real tab" test all cover them the
// same way as everything else.
export const LOG_CONTROL_IDS = ['missedDose', 'flow', 'pbac', 'bbt', 'mucus', 'lh', 'sex', 'symptoms', 'drsp', 'pain', 'energy'];

// §12.4 was decided 2026-08-18: the cap is DYNAMIC, scaled by how many intents she actually
// flagged. FAST_LOG_MAX stays exported as the mid/default value (and as what callers that don't
// have a profile should use).
export const FAST_LOG_MAX = 3;
export const FAST_LOG_MIN = 2;   // someone who told us almost nothing
export const FAST_LOG_CEIL = 4;  // someone tracking several things at once

// fastLogCap(profile) — how many controls today's fast-log card may show.
//
// Counts SIGNALLING intents only. 'undecided' («هنوز مطمئن نیستم») is an explicit "I don't know
// yet"; treating it as a request for more controls would be backwards. It falls out neatly against
// EXCLUSIVE_INTENTS: both 'literacy' and 'undecided' deselect everything else (§12.5), so a user
// who picks either ends up at exactly one — or zero — signalling intents and gets the smallest
// card, which is what both answers mean.
//
// Deliberately NOT keyed on profile.effort: rankLogControls' own comment records that gating on
// effort was wrong, and nothing here should re-introduce it through a side door.
//
// Fixed at FAST_LOG_MAX for `menarche` (task 29, 2026-09-07) rather than left to the intent-count
// formula below. The formula would otherwise UNDER-provision a `literacy`-only adolescent (one
// signalling intent → FAST_LOG_MIN=2), truncating the minimum-viable set — bleeding, pain, one
// day-quality marker — to two of its three items on any day she is also bleeding. It would just as
// wrongly OVER-provision an adolescent who happened to tick four intents, since §4.4's point is
// that this cohort's default should not scale up with how much she said she cares about — "the
// adolescent default should be the *minimum* useful set... everything else on request", not a
// bigger set for someone who asked for more. A fixed 3 matches the fixed 3-item set
// rankLogControls' adolescent branch actually returns, no more and no less either direction.
export function fastLogCap(profile) {
  const p = profile || {};
  if (p.lifeStage === 'menarche') return FAST_LOG_MAX;
  const intents = Array.isArray(p.intents) ? p.intents : [];
  const signalling = intents.filter(id => id !== 'undecided');
  if (signalling.length <= 1) return FAST_LOG_MIN;
  if (signalling.length >= 4) return FAST_LOG_CEIL;
  return FAST_LOG_MAX;
}

// Which DayEditor tab each fast-log control's full version lives on. §8: the fast log "ends with a
// «ثبت کامل» link that opens DayEditor on the tab matching what was surfaced" — landing her on the
// default tab instead makes her hunt for the control she was already looking at.
// Kept here, next to LOG_CONTROL_IDS and DAY_TAB_IDS, so a test can assert every control maps to a
// tab that actually exists — the failure mode otherwise is a button that opens the day editor on
// `undefined` and silently does nothing.
const CONTROL_DAY_TAB = {
  missedDose: 'sex',   // inside ContraceptionControl, which moved to the sex tab 2026-08-16.
  flow: 'bleed',
  pbac: 'bleed',
  bbt: 'clinical',
  mucus: 'discharge',
  lh: 'clinical',
  sex: 'sex',
  symptoms: 'symptoms',
  drsp: 'energy',   // DrspCard renders inside the energy tab, not a tab of its own.
  pain: 'symptoms', // PainCard renders inside the symptoms tab, not a tab of its own.
  energy: 'energy',
};
export function dayTabForControl(id) { return CONTROL_DAY_TAB[id] || null; }

// ---------------------------------------------------------------------------------------------
// The onboarding flow (§7) — question list, life-stage and intent options, the draft→saveAll
// translation and the DRSP auto-start gate — lives in onboardingFlow.js since 2026-11-17, moved
// VERBATIM. It is drawn on a first visit before App.jsx has loaded (src/Root.jsx), and this file
// imports engine.js, which would put the whole engine in front of that first paint. Everything is
// re-exported here, so `import … from './profileControls.js'` still reaches all of it, and the
// one-list rule for LIFE_STAGE_OPTIONS / INTENT_OPTIONS is unchanged: there is still one of each.
export {
  ONBOARDING_QUESTIONS, MRS_OFFER_IS_INFORMATIONAL, derivedTrackingGoal, questionsFor, nextQuestionId,
  LIFE_STAGE_OPTIONS, INTENT_OPTIONS, INERT_INTENTS, EXCLUSIVE_INTENTS, OPPOSED_INTENTS, toggleIntent, intentWantsDrsp,
  drspPromptWindowOpen, buildProfileWrites, seedDaysFromOnboarding, answeredDraft, ANSWER_RESETTING_QUESTIONS,
  welcomePingKey, HORMONAL_ONBOARDING_METHODS, usesHormonalMethod,
  intentOptionsFor, CONTRACEPTION_OPTIONS, contraceptionOptionsFor, contraceptionCopyFor, intentSubKeyFor,
} from './onboardingFlow.js';
import { drspPromptWindowOpen } from './onboardingFlow.js';
// ---------------------------------------------------------------------------------------------
// orderDayTabs (§9) — reorders DayEditor's tabs and picks its default, pushing the rest behind
// «بیشتر». Returns { order, defaultTab, primaryCount }. `order` is ALWAYS a permutation of
// DAY_TAB_IDS — the "demote, never hide" invariant, and it is asserted as set-equality in the tests
// so the invariant is executable rather than aspirational.
// `options.hasContraception` — true when a method is set and not stopped. Added 2026-08-16 when the
// contraception and emergency-contraception controls moved from the clinical tab to the sex tab
// (a deliberate product decision: the method picker belonged next to BirthControlComparisonGuide, which was already
// on the sex tab, and next to the unprotected-sex nudge that used to jump tabs to reach EC).
// Without it the move was a straight regression for one real cohort: a woman on the pill for acne
// or heavy bleeding ticks `symptoms` or `bleeding`, never `avoid`, so `sex` scored -5, sorted last,
// and landed behind «بیشتر» — taking a 72-hour-window emergency-contraception control with it that
// had been one tap away on `clinical` the day before. It is a second argument rather than a new
// profile field because it is live state (she can stop a method today), not a stored answer.
// `options.forecast` — `{bleeding, fertile}` for the DAY BEING EDITED, from forecast.js's
// dayForecast() (added 2026-09-14). Same argument as hasContraception: live state about right now,
// not a stored onboarding answer, so it is an option rather than a profile field. It is applied
// LAST, as a pin on the finished order rather than a score, because a score would have to beat
// every other score to guarantee anything and would then be indistinguishable from "always first".
export function orderDayTabs(profile, options) {
  const p = profile || {};
  const hasContraception = !!(options && options.hasContraception);
  const forecast = (options && options.forecast) || {};
  const intents = Array.isArray(p.intents) ? p.intents : [];
  // Same reasoning as rankLogControls above: what she is TRYING TO DO, not how much effort she
  // predicted she'd spend. `trackingGoal` is a top-level field rather than part of the profile
  // object (§13), so this reads the intents onboarding derives it from.
  const wantsOvulationPrecision = intents.includes('conceive') || intents.includes('avoid');
  // Higher score = closer to the front. Ties keep DAY_TAB_IDS' own order (stable sort), so with no
  // profile at all this returns today's exact layout.
  // Every baseline is 0 so that an empty profile leaves DAY_TAB_IDS' own order completely untouched
  // — an existing user must not have her tabs shuffle underneath her just because this shipped.
  // 'clinical' had NO effect anywhere until 2026-08-16 — a question she could answer that changed
  // nothing, which is the one thing §7 says an onboarding question must never be. §6 asks for
  // DoctorPage/TestsPage/reports to be promoted for her; that is Data-tab work and is still not
  // done (recorded in AGENTS.md as an open gap). What IS true and worth doing here: someone on a
  // diagnostic path logs clinical detail and bleeding detail, because that is what a doctor asks
  // about — so both tabs come forward, which is exactly what her `sub` promises.
  const score = {
    clinical: Math.max(wantsOvulationPrecision ? 30 : 0, intents.includes('clinical') ? 26 : 0),
    bleed: Math.max(intents.includes('bleeding') ? 25 : 0, intents.includes('clinical') ? 18 : 0),
    discharge: wantsOvulationPrecision ? 20 : 0,
    energy: 0,
    symptoms: intents.includes('symptoms') || intents.includes('patterns') ? 22 : 0,
    sex: intents.includes('avoid') || intents.includes('conceive') ? 15 : -5,
  };
  // Predictions are suspended in both of these states and fertility inputs are meaningless, so the
  // clinical/discharge/sex trio drops behind everything she might actually log.
  if (p.lifeStage === 'pregnant' || p.lifeStage === 'postpartum') {
    score.clinical = -10; score.discharge = -10; score.sex = -10;
    score.bleed = 30; score.symptoms = 20; score.energy = 15;
  }
  // hasSignal is read from PROFILE-derived scores only, before hasContraception is folded in below
  // (fixed 2026-08-22, IA review). hasContraception is live top-level state, unrelated to `profile`
  // and present for plenty of users who never touched onboarding at all — folding it into the same
  // score object the demotion decision reads from meant a woman with nothing on file but an active
  // contraception method got «علائم و درد» and «انرژی» demoted behind «بیشتر» too, the exact harm
  // the "NO PROFILE SIGNAL => NO DEMOTION" rule below exists to prevent, just reached through a
  // second field that check never accounted for. Verified directly: orderDayTabs(null,
  // {hasContraception:true}) demoted symptoms+energy before this fix. See
  // 'orderDayTabs: hasContraception alone must not demote tabs it has nothing to do with' in
  // test/profile-controls.test.js.
  const hasSignal = DAY_TAB_IDS.some(id => (score[id] ?? 0) > 0);
  // 24 beats `symptoms`(22) and `bleeding`(25) loses to it on purpose: a woman actively on a method
  // needs the missed-dose toggle and the EC control reachable without an expander, but a
  // heavy-bleeding user's own reason for being here still outranks it. Applied AFTER hasSignal so
  // it can still pull `sex` into an already-demoting strip (or into the always-6 list when there is
  // no demotion) without being able to trigger demotion by itself. Guarded by the same
  // pregnant/postpartum check as the override above: that branch forces sex to -10 UNCONDITIONALLY
  // ("predictions suspended... fertility inputs are meaningless"), and applying the contraception
  // boost after it would silently re-raise a score that block deliberately floored, regardless of
  // whether she has a method on file.
  if (!(p.lifeStage === 'pregnant' || p.lifeStage === 'postpartum')) {
    score.sex = Math.max(score.sex, hasContraception ? 24 : -5);
  }
  const ranked = DAY_TAB_IDS
    .map((id, i) => ({ id, i, s: score[id] ?? 0 }))
    .sort((a, b) => (b.s - a.s) || (a.i - b.i));
  const rankedOrder = ranked.map(x => x.id);
  // The pin runs on the RANKED order and does not touch `score`, so it can never make hasSignal
  // true and can never, by itself, demote anything behind «بیشتر» — the same containment
  // hasContraception needed (see hasSignal's comment above). With no profile signal primaryCount is
  // still all six tabs and this only changes which of the six comes first.
  //
  // pregnant/postpartum needs no special case here and deliberately has none: predictions are
  // suspended in both states, so forecastWindows() returns empty sets and `fertile` is always
  // false. `bleeding` can still be true from REAL logged flow, and promoting «خونریزی» for a
  // postpartum woman who is actually bleeding is correct — that branch already scores bleed 30.
  //
  // Decoy needs no special case either, and that was checked rather than assumed: mucus, discharge,
  // bbt and lh are all `strip: false` in test/decoy-strip.test.js's DECOY_FIELD_REVIEW ("fertility
  // ladder — same category as flow"), and every tab survives under decoy already because §9 demotes
  // and never hides. Pinning one of them forward therefore exposes no category the decoy view was
  // hiding. If any of those fields is ever reclassified as stripped, this pin must be revisited.
  const pinned = Object.entries(FORECAST_PINNED_TAB)
    .filter(([state]) => forecast[state])
    .map(([, tabId]) => tabId);
  const isPmsDay = !!forecast.pms && !forecast.bleeding;
  const pmsFront = score.clinical > 0 ? PMS_DAY_TABS_WITH_TEMPERATURE : PMS_DAY_TABS;
  // PMS days already place bleeding within the first three by their own fixed order (decided
  // 2026-10-05), so the floor below applies to every other day.
  const bleedMaxIndex = (forecast.fertile && !forecast.bleeding) ? FORECAST_PINNED_SLOTS : BLEED_MAX_INDEX;
  const order = isPmsDay
    ? [...pmsFront, ...rankedOrder.filter(id => !pmsFront.includes(id))]
    : floorTabIndex(pinToFrontSlots(rankedOrder, pinned, FORECAST_PINNED_SLOTS), 'bleed', bleedMaxIndex);
  // The default tab is NOT simply order[0]: with no profile signal at all every score is 0 and the
  // order is the unchanged strip order (clinical first), but the app's shipped default tab has
  // always been 'bleed' — the one thing nearly every user opens the day editor to log. Only a
  // positive score, i.e. an actual profile signal, is allowed to move it.
  // 'sex' is never the LANDING tab, however high it scores. Being top-ranked earns it a place in
  // the primary strip, not the panel that is already open when the day editor appears — under this
  // app's coercion threat model, opening every day on «رابطه جنسی و پیشگیری» in front of whoever is
  // standing behind her is a harm the tab order has no business causing. The next-best tab takes
  // it; with no other positive score that is 'bleed', the app's long-standing default.
  const landing = ranked.find(x => x.id !== 'sex' && x.s > 0);
  const profileDefaultTab = hasSignal ? (landing ? landing.id : 'bleed') : 'bleed';
  const defaultTab = isPmsDay ? PMS_LANDING_TAB : profileDefaultTab;
  // NO PROFILE SIGNAL => NO DEMOTION. Found while wiring this up: with a blanket primaryCount of 4,
  // every existing user — everyone who onboarded before the profile object shipped, and anyone
  // under decoy — had «علائم و درد» and «رابطه جنسی» silently disappear behind «بیشتر» overnight,
  // for no reason the app could articulate. That is precisely the harm §9's "demote, don't hide"
  // rule is about, arriving through the mechanism meant to honour it. Demotion is a statement that
  // the app knows something about her; with an empty profile it knows nothing and should say
  // nothing. (The ui-smoke symptom-logging vector is what caught this.)
  return { order, defaultTab, primaryCount: hasSignal ? PRIMARY_DAY_TABS : DAY_TAB_IDS.length };
}

// ---------------------------------------------------------------------------------------------
// rankLogControls (§8) — what today's fast-log card offers, by profile × PHASE.
//
// Phase matters as much as profile: a minimal user on a follicular Tuesday genuinely has nothing to
// log, and a symptothermal user needs BBT every morning regardless of phase. Returns ids in
// priority order; the caller takes the first fastLogCap(profile) of them (§12.4).
//
// Returning [] is a real, intended answer — see §8's "the empty state is the differentiator". Every
// competing tracker's quick-add exists to maximise taps; for this app's users, minimising
// time-in-app is a defensible product position, not a compromise.
// The period is due: a.phase is 'pms' from a few days before the predicted start and stays there
// while she is overdue. Not once the engine has raised noPeriodNote (~3 months without one): a daily
// "log your period" control then reads as a reminder that it has stopped.
function periodDueNow(an) {
  return an.phase === 'pms' && !an.noPeriodNote;
}

export function rankLogControls({ profile, a, entry, drspEnabled, isDecoy, today } = {}) {
  const p = profile || {};
  const an = a || {};
  const intents = Array.isArray(p.intents) ? p.intents : [];
  const out = [];

  // Predictions are suspended and there is no cycle to log against. §8: no fast log at all.
  // Read from the ENGINE, not the stored life stage (2026-11-29). `predictionsSuspended` is
  // `postpartumActive || pregnantActive`, which is the whole reason this branch exists. The stored
  // stage is a mirror that nothing moves on: clearing the birth date, recording a birth over a
  // «باردارم» profile, or three periods returning all left it saying pregnant/postpartum, and a
  // `lifeStage` test here kept the quick log EMPTY afterwards — forever, in the first two cases —
  // while the Calendar was predicting again. The profile is not rewritten (drift proposes, it does
  // not adapt); profileDriftStageEnded below asks her.
  if (an.predictionsSuspended) return [];

  // Under decoy the card collapses to flow-only (§11.3). `sex` and `drsp` are the two fields
  // applyDecoyStrip already removes from day entries, so offering them here would both re-expose
  // the categories and write data the decoy view then hides — worse than not offering them.
  if (isDecoy) return (an.phase === 'menstrual' || entry?.flow != null || periodDueNow(an)) ? ['flow'] : [];

  // Adolescent minimum-viable default (task 29, 2026-09-07 — the 2026-09-04 adolescent psychology review
  // §4.4: "every additional daily field is an additional instruction to monitor herself... the
  // adolescent default should be the minimum useful set: bleeding, pain, and how the day went.
  // Everything else on request"). This REPLACES the goal/intent-driven ranking below rather than
  // adding to it — a `menarche` profile never reaches BBT/mucus/LH/sex/symptoms/DRSP through the
  // fast log however many intents she ticked, on the theory (stated explicitly in §4.4) that this
  // cohort's daily surveillance burden should not scale up with what she said she cares about.
  // "On request" is DayEditor, which stays the full, untouched surface (FastLog.jsx's own header
  // comment) — nothing here removes a control, it only stops auto-surfacing it in the fast path.
  //
  // 🔴 `pain` and `energy` are PHASE-GATED (corrected 2026-09-07). The 2026-09-06 version returned
  // them unconditionally, on the stated reasoning that a phase gate "would reintroduce the same
  // 'why does it appear some days and not others' confusion §8 already solved for `flow`". That
  // argument is backwards on its own terms — §8 solved that confusion for `flow` BY keying it on
  // `a.phase`, so a phase gate is the precedent here, not the departure from it. And the effect
  // inverted the task's whole purpose: with both controls unconditional, `rankLogControls` never
  // returns [] for a `menarche` profile, so the fast-log pill — which renders exactly when this
  // returns something, and whose ABSENCE §8 makes the signal — was on screen every day of the
  // month asking her to rate her pain and her mood. A task citing "every additional daily field is
  // an additional instruction to monitor herself" had taken the prompt from roughly five days a
  // month to thirty. Gated to `menstrual` + `pms` it lands near ten, on the days cramps and mood
  // are actually likeliest, and the rest of the month is quiet. Nothing is removed: DayEditor is
  // still the full surface on every day of the cycle, which is what §4.4's "everything else on
  // request" means. `energy` is the app's one existing
  // day-quality scalar (ENERGY_LEVELS, the `energy` day-tab) — "how the day went" in the doc's own
  // words — not a new field. `pain` reuses the existing `days[iso].pain` field PainPatternNote
  // already reads (task 11); PBAC and the missed-dose/BBT/mucus/LH/sex/DRSP controls stay reachable
  // from DayEditor exactly as before, just not pushed into the daily fast path by default.
  //
  // Deliberately does NOT special-case `contraceptionActive`/`missedDose`: a `menarche` user on
  // hormonal treatment for heavy bleeding or acne is a real cohort, but the doc's "minimum viable"
  // set is literal and adding a fourth control here would need a cap change too (fastLogCap is
  // pinned at exactly 3 for this life stage, see its own comment) — left as the honest scope this
  // task didn't ask for rather than silently exceeding the set the research doc actually specifies.
  if (p.lifeStage === 'menarche') {
    const bleeding = an.phase === 'menstrual' || entry?.flow != null;
    if (bleeding) return ['flow', 'pain', 'energy'];
    // PMS/overdue days: the period is due, so flow joins the two (2026-10-14, see step 7 below).
    if (periodDueNow(an)) return ['pain', 'energy', 'flow'];
    // Already logged today -> keep the controls reachable so she can revise what she just entered
    // without being sent to DayEditor mid-edit. This is the one case where the pill has to appear
    // off-phase, and it appears because SHE acted, not because the app decided to ask.
    if (entry?.pain != null || entry?.energy != null) return ['pain', 'energy'];
    if (an.phase === 'pms') return ['pain', 'energy'];
    return [];
  }

  // 1. A daily pill is the one method with a genuine day-to-day input. The control surfaced is the
  //    EXISTING missed-dose toggle: the spec calls for a "pill adherence toggle" but no per-day
  //    adherence field exists in the schema, and inventing one here would mean a new day-entry
  //    field, a sanitizer change and an engine input — a much larger change than a fast-log card
  //    should carry. The missed-dose control is the real, engine-connected daily input, and it is
  //    exactly what §8 describes as "currently buried in DayEditor's clinical tab".
  // Reads the ENGINE's view, not the profile: `profile` has no contraceptionMethod field (the
  // method lives in the top-level `contraception` state, which stays authoritative — §13), and an
  // earlier version checked `p.contraceptionMethod` too, which was always undefined.
  if (hasMissableDose(an.contraceptionMethod) && an.contraceptionActive) out.push('missedDose');

  // 2. Bleeding — the one thing nearly every user logs, and often the only thing.
  if (an.phase === 'menstrual' || entry?.flow != null) {
    out.push('flow');
    if (intents.includes('bleeding')) out.push('pbac');
    // Period pain for adults (2026-10-14). Same days the panel already shows, so no new day gains
    // a prompt: only when she said symptoms matter, the engine has already found a pain pattern in
    // her own logs, or she logged pain today and may want to revise it. Until now adults could log
    // pain only from DayEditor, which on a period day opens on bleeding.
    if (intents.includes('symptoms') || an.painPatternNote || entry?.pain != null) out.push('pain');
  }

  // 3. Symptothermal: daily and phase-independent by definition.
  //
  // Keyed on the GOAL, not on `profile.effort` (changed 2026-08-16, a deliberate product decision). Gating these on
  // a declared effort level was wrong three ways. §4's own governing principle puts ADHERENCE on
  // the detect-never-ask side — `lowAdherence` measures it from real logs, so asking her to predict
  // it before she has used the app once is the exact thing that principle forbids. It also let a
  // one-tap answer permanently withhold the two controls that make ovulation detection possible
  // from someone whose stated goal IS ovulation precision. And «کم» and «متوسط» produced
  // byte-identical behaviour, because every read of `effort` tested `=== 'full'` — a three-position
  // control with two outcomes.
  //
  // If she asked for the fertile window, she gets the inputs that actually produce one. Whether she
  // then uses them is measured (lowAdherence), not declared.
  const wantsOvulationPrecision = an.trackingGoal === 'conceive' || an.trackingGoal === 'prevent';
  // ...except on a HORMONAL method (2026-11-29). `a.contraception` is hormonal-only (copper IUD is
  // false), and while it is set the engine does not read BBT or mucus for ovulation — three of
  // loggedHormonalContraceptionDay's call sites discard that day's BBT outright. Asking her every
  // morning for a reading the app throws away is a daily instruction with no use; it also sat
  // under the app's own «جهش دمایی قابل اتکا نیست» card. When she stops the method, `a.contraception`
  // goes false and the prompts come back by themselves. LH goes with them; `sex` does not — near
  // the window it matters for missed doses and EC regardless of the method.
  const detectsOvulation = wantsOvulationPrecision && !an.contraception;
  if (detectsOvulation) { out.push('bbt'); out.push('mucus'); }

  // 4. Near ovulation, and only when the fertile window is load-bearing for her stated goal.
  //    'follicular-late' in the spec isn't a real a.phase value (the engine emits
  //    menstrual|follicular|ovulation|luteal|pms), so it is expressed as the last few follicular
  //    days before fertileStart.
  const nearFertile = an.phase === 'ovulation' ||
    (an.phase === 'follicular' && an.fertileStart && today && diff(today, an.fertileStart) <= 3);
  if (detectsOvulation && nearFertile) out.push('lh');
  if (wantsOvulationPrecision && nearFertile) out.push('sex');

  // 5. Premenstrually, if symptoms are something she said she cares about.
  if ((an.phase === 'luteal' || an.phase === 'pms') && intents.includes('symptoms')) out.push('symptoms');

  // 6. A link, not an inline form — DRSP is 17 items across 5 screens and has no compact form.
  //    Time-boxed for the auto-started cohort only (see drspPromptWindowOpen): once the engine has
  //    its two cycles, a daily prompt is asking for data it already has.
  if (drspEnabled && drspPromptWindowOpen(p, an)) out.push('drsp');

  // 7. The period is due or overdue (2026-10-14). This is when an early or late period actually
  //    starts, and the one stretch where DayEditor opens on symptoms (PMS_LANDING_TAB) rather than
  //    bleeding, so logging the start took a tab switch on exactly the day it mattered. LAST, so it
  //    only fills a free slot: with a cap of 2, putting it first pushed the DRSP prompt off the PMS
  //    days it exists for. Not PBAC: nothing is bleeding yet.
  if (!out.includes('flow') && periodDueNow(an)) out.push('flow');

  return [...new Set(out)];
}

// Top symptom ids for the fast log's chips, ranked by what she has ACTUALLY logged (§4: detect,
// don't ask). a.symptomPatterns is already sorted by the engine — premenstrual, then mid-cycle,
// then recurring, each by cycle count — so this must not re-sort it. It needs >=2 completed cycles and is empty far more often
// than not, hence the caller-supplied fallback.
export function topSymptomIds(a, fallback, limit = 3) {
  const patterns = (a && Array.isArray(a.symptomPatterns)) ? a.symptomPatterns : [];
  // Real verdicts only. `symptomPatterns` gained a third value, `'insufficient'`, on 2026-09-05 —
  // "she logs this, but there is not enough observation to say whether it is cycle-linked". That is
  // a fine thing to SHOW her on the Insights card and a bad basis for promoting a chip into the
  // fast log, which is a claim that this symptom is one of her top three. Filtering here rather
  // than relying on the engine's sort so the two can't drift; the engine ranks insufficient last
  // as well, and both guards are cheap.
  // 'midcycle' (2026-11-23) is a real verdict too: a symptom she logs mid-cycle every month is one
  // of hers as much as a recurring one.
  const ranked = patterns.filter(p => p.pattern === 'premenstrual' || p.pattern === 'midcycle' || p.pattern === 'recurring');
  if (ranked.length) return ranked.slice(0, limit).map(p => p.id);
  return (Array.isArray(fallback) ? fallback : []).slice(0, limit);
}

// ---------------------------------------------------------------------------------------------
// Profile drift (§10) — a one-time answer goes stale, so each field needs a defined refresh path.
//
// PROPOSE, NEVER SILENTLY ADAPT. Silent adaptation is smoother and this app deliberately doesn't do
// it: its entire positioning is honesty about what it knows and doesn't — `predictionPending`, the
// soft due-date phrasing, "this is not a diagnosis" throughout. An app that quietly rearranges
// itself contradicts all of that. A proposal also creates the one natural moment for her to correct
// a profile that has drifted, which nothing else in this design provides.
//
// Returns notification-feed items (`{id, tone, icon, title, text, action, actionLabel}`), so these
// ride the existing NotifCenter mechanism rather than inventing a second surface. `action` MUST be
// one of PROFILE_PROPOSAL_ACTIONS — App.jsx handles exactly those, and a proposal with any other
// value would render a dead button. A test asserts the two lists agree.
// needsProfileSetup — "this user predates the profile object entirely" (added 2026-08-16).
//
// The test is `profile == null`, NOT `completedAt == null`, and the difference is load-bearing in
// two ways:
//
//   1. DECOY SAFETY. Every consumer reads `displayProfile`, which under decoy is the frozen
//      DECOY_PROFILE — whose `completedAt` is null. A completedAt test would therefore show a
//      "finish setting up your profile" nudge to EVERY user the moment decoy mode is on, and worse,
//      would invite someone under coercion into the page listing her life stage and intents.
//      DECOY_PROFILE is an object, never null, so this predicate is decoy-safe by construction.
//      Do not "improve" it into a completedAt check.
//   2. It self-terminates honestly. ProfileSettings' writeProfile spreads PROFILE_DEFAULTS, so the
//      first edit she makes anywhere on that page creates the object and the nudge stops — she has
//      demonstrably found the page, which is all the nudge was ever asking for. A completedAt test
//      would keep nagging someone who had already answered everything by hand.
export function needsProfileSetup(profile) { return profile == null; }

// The three trackingGoal labels, matching «پروفایل من»'s own segmented control verbatim so the
// fast log can't name her goal differently from the page she'd go to change it. Values are keys,
// not labels (2026-08-24 i18n pass) — renamed with the _KEYS suffix so a caller can't read this as
// a display string directly, same reasoning as DRSP_DOMAIN_LABELS' rename to DRSP_DOMAIN_LABEL_KEYS.
// ---------------------------------------------------------------------------------------------
// endPregnancyPatch (added 2026-09-24) — the ONE place that decides what ending a recorded
// pregnancy writes. Every exit that isn't a delivery goes through here (the explicit «بارداری‌ام
// تمام شد» button, unticking «در حال حاضر باردارم», and switching life stage away from باردار), so
// the archive can't be written by one path and forgotten by another.
//
// Writes DATES ONLY — {since, endedOn} — never an outcome or cause (see engine.js's
// `pregnancyHistory` param comment for why that is a safety requirement, not a data-model choice).
//
// `explicit` is true only for the button: she told us the pregnancy ended, so it is archived
// whatever its length. The two implicit exits archive only an episode of at least
// PREGNANCY_ARCHIVE_MIN_DAYS — a «باردارم» ticked by mistake and corrected the same week is not a
// pregnancy, and archiving it would exclude a real interval from her cycle statistics.
// ⚠️ 7 days is Dashtan's own mis-tap tolerance, not a literature value.
export const PREGNANCY_ARCHIVE_MIN_DAYS = 7;
export function endPregnancyPatch({ pregnantSince, pregnancyHistory, today, explicit = false }) {
  if (!pregnantSince || today < pregnantSince) return { pregnantSince: null };
  if (!explicit && diff(pregnantSince, today) < PREGNANCY_ARCHIVE_MIN_DAYS) return { pregnantSince: null };
  return {
    pregnantSince: null,
    pregnancyHistory: [...(Array.isArray(pregnancyHistory) ? pregnancyHistory : []), { since: pregnantSince, endedOn: today }],
  };
}

// ---------------------------------------------------------------------------------------------
// conceiveSince + the fertility-help card (added 2026-09-24).
//
// withConceiveSince: the profile after a tracking-goal change. Entering «بارداری» stamps today
// (keeping an existing stamp, so re-saving the same goal never resets the clock); leaving it clears
// the stamp. Returns the SAME object when nothing changes, so callers can skip the write.
export function withConceiveSince(profile, goal, today) {
  if (!profile) return profile;
  if (goal === 'conceive') return profile.conceiveSince ? profile : { ...profile, conceiveSince: today };
  return profile.conceiveSince ? { ...profile, conceiveSince: null } : profile;
}

// fertilityHelpNote: when to see a doctor about getting pregnant (NICE CG156 §1.1.2: 1 year of
// regular unprotected sex, or sooner at 36 and over or with a known cause; ASRM 2020 / ACOG CO 781:
// 12 months under 35, 6 months at 35 and over, immediately over 40 or with irregular cycles).
// Dashtan never asks her age, so the card states BOTH thresholds from month 6 and lets her apply
// the one that fits. Irregular cycles (or a gap the no-period check already flagged) show it at once
// — irregular ovulation is a known cause, and waiting a year would be the wrong advice.
// Measures time in conception mode, which is not the same as time trying; the copy says so.
// ⚠️ FERTILITY_HELP_MONTHS = 6 is the lower of the two guideline thresholds, not a separate value.
export const FERTILITY_HELP_MONTHS = 6;
// 12 = the infertility definition itself (NICE CG156, ASRM 2020). Past it, "don't wait a year" is
// advice she can no longer follow; the irregular card says "go now" instead (2026-09-30).
export const FERTILITY_HELP_OVERDUE_MONTHS = 12;
export function fertilityHelpNote({ profile, trackingGoal, a, today }) {
  if (trackingGoal !== 'conceive' || !profile?.conceiveSince || !a) return null;
  if (a.pregnantActive || a.postpartumActive) return null;
  const months = Math.floor(diff(profile.conceiveSince, today) / 30.44);
  if (a.isHighlyIrregular || a.noPeriodNote) return { months, variant: months >= FERTILITY_HELP_OVERDUE_MONTHS ? 'irregularOverdue' : 'irregular' };
  return months >= FERTILITY_HELP_MONTHS ? { months, variant: 'time' } : null;
}

export const TRACKING_GOAL_LABEL_KEYS = { track: 'trackingGoal.label.track', prevent: 'trackingGoal.label.prevent', conceive: 'trackingGoal.label.conceive' };

// Which goal put BBT/mucus in today's card, or null if they aren't there. This is the one place a
// legacy user genuinely sees something she never asked for: symptothermal logging is a real daily
// obligation, and the only thing she ever chose was the WORD «پیشگیری» in an old settings screen,
// years before onboarding started asking about daily temping. Naming the source beats both
// silently showing it and silently withholding it.
export function symptothermalGoalLabel(controls, trackingGoal) {
  const list = Array.isArray(controls) ? controls : [];
  if (!list.includes('bbt') && !list.includes('mucus')) return null;
  if (trackingGoal !== 'prevent' && trackingGoal !== 'conceive') return null;
  return t(TRACKING_GOAL_LABEL_KEYS[trackingGoal]);
}

export const PROFILE_PROPOSAL_ACTIONS = ['openProfileSettings', 'openPregnancySettings'];

const PREGNANCY_REVIEW_DAYS = 305;   // ~10 months. Past a full term plus a margin: at this point
                                     // either she gave birth and hasn't said so, or the flag is
                                     // stale, and predictions have been suspended the whole time.
const POSTPARTUM_REVIEW_DAYS = 365;  // §10's own "after 12 months, offer graduation".
const UNDECIDED_REVIEW_CYCLES = 2;   // §10: re-ask 'undecided' after 2 completed cycles.
const MENARCHE_REVIEW_DAYS = 1095;   // The «بلوغ» option's own words: «کمتر از سه سال از اولین پریودم
                                     // می‌گذره». Same three years as the engine's developmental window.

// Days between re-showing the same proposal. Without this, "propose don't adapt" degrades into
// nagging — the condition that produced a proposal is usually still true tomorrow.
const PROPOSAL_QUIET_DAYS = 30;

export function profileProposals(profile, a, today, diffDays = null) {
  const p = profile || {};
  const an = a || {};
  const d = diffDays || ((from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000));
  const out = [];

  // Quiet period: she was asked recently and either answered or declined. Either way, not again yet.
  if (p.lastReviewedAt && today && d(p.lastReviewedAt, today) < PROPOSAL_QUIET_DAYS) return out;

  // Users who predate the profile object (added 2026-08-16). This block used to be
  // `if (!p.lifeStage) return out;` — a single line that shut the entire drift system off for the
  // one cohort with the emptiest profile of all. The system exists to say "your answers have gone
  // stale"; having never answered is the most stale a profile can be, and it was the only state
  // that could not produce a proposal.
  //
  // What she actually experiences without this: nothing is WRONG — every fast-log branch reads
  // either engine state or a top-level field she really did set, and the `intents` branches simply
  // never fire — but she can never be offered pad-and-clot counting or her own symptom chips, and
  // no surface ever tells her why. Silent under-service with no route out is worse than a nudge.
  //
  // Returns early: one clear ask beats stacking a second proposal about symptom patterns on top of
  // "we don't know anything about you yet".
  if (needsProfileSetup(profile)) {
    out.push({
      id: 'profileMissing', tone: 'info', icon: 'insight',
      title: t('profileProposal.profileMissing.title'),
      text: t('profileProposal.profileMissing.text'),
      action: 'openProfileSettings', actionLabel: t('profileProposal.profileMissing.actionLabel'),
    });
    return out;
  }

  if (!p.lifeStage) return out;

  if (p.lifeStage === 'pregnant' && an.pregnantSince && d(an.pregnantSince, today) > PREGNANCY_REVIEW_DAYS) {
    out.push({
      id: 'profileDriftPregnant', tone: 'info', icon: 'insight',
      title: t('profileProposal.driftPregnant.title'),
      text: t('profileProposal.driftPregnant.text'),
      action: 'openPregnancySettings', actionLabel: t('profileProposal.driftPregnant.actionLabel'),
    });
  }

  if (p.lifeStage === 'postpartum' && an.postpartumSince && d(an.postpartumSince, today) > POSTPARTUM_REVIEW_DAYS) {
    out.push({
      id: 'profileDriftPostpartum', tone: 'info', icon: 'insight',
      title: t('profileProposal.driftPostpartum.title'),
      text: t('profileProposal.driftPostpartum.text'),
      action: 'openProfileSettings', actionLabel: t('profileProposal.driftPostpartum.actionLabel'),
    });
  }

  // The stage she gave is no longer recorded at all (2026-11-29): she cleared the birth date, or
  // recorded the birth over a «باردارم» profile (PostpartumSettings writes the dates, not the
  // profile). The two checks above need the date and so can never fire for her. Asks; never rewrites.
  // The engine echoes both dates even with no bleeding logged, so a new user is not asked this.
  if ((p.lifeStage === 'pregnant' && !an.pregnantSince) || (p.lifeStage === 'postpartum' && !an.postpartumSince)) {
    const stage = t(p.lifeStage === 'pregnant' ? 'lifeStageOption.pregnant.label' : 'lifeStageOption.postpartum.label');
    out.push({
      id: 'profileDriftStageEnded', tone: 'info', icon: 'insight',
      title: t('profileProposal.driftStageEnded.title'),
      text: t('profileProposal.driftStageEnded.text', { stage }),
      action: 'openProfileSettings', actionLabel: t('profileProposal.driftStageEnded.actionLabel'),
    });
  }

  // «بلوغ» describes a span with an end (2026-11-30). Its label says «less than three years since my
  // first period», and the engine stops treating her as developmentally new after the same three
  // years, but nothing moves the stored stage on. It keeps gating the 3-item teen quick log, the
  // wiki's teen allowlist and the hidden conceive/avoid intents, and no other proposal could ever
  // fire for her: measured on a profile five years past menarche. Asks; never rewrites — the
  // content gates are hers to lift, not the app's.
  // Anchor: her own month of first period when she gave it. Without one, the LATER of the day she set
  // up the profile and the day she last edited it: the stage was true then, and a stage chosen later
  // in «پروفایل من» moves lastReviewedAt, so this can ask late but never early.
  if (p.lifeStage === 'menarche' && today) {
    const anchor = typeof p.menarcheApprox === 'string' && /^\d{4}-\d{2}$/.test(p.menarcheApprox)
      ? `${p.menarcheApprox}-01`
      : [p.completedAt, p.lastReviewedAt].filter(x => typeof x === 'string').sort().pop();
    if (anchor && d(anchor, today) > MENARCHE_REVIEW_DAYS) {
      out.push({
        id: 'profileDriftMenarche', tone: 'info', icon: 'insight',
        title: t('profileProposal.driftMenarche.title'),
        text: t('profileProposal.driftMenarche.text', { stage: t('lifeStageOption.menarche.label') }),
        action: 'openProfileSettings', actionLabel: t('profileProposal.driftMenarche.actionLabel'),
      });
    }
  }

  const intents = Array.isArray(p.intents) ? p.intents : [];
  if (intents.length === 1 && intents[0] === 'undecided' &&
      (an.priorCycles ?? 0) >= UNDECIDED_REVIEW_CYCLES) {
    out.push({
      id: 'profileDriftUndecided', tone: 'info', icon: 'insight',
      title: t('profileProposal.driftUndecided.title'),
      text: t('profileProposal.driftUndecided.text'),
      action: 'openProfileSettings', actionLabel: t('profileProposal.driftUndecided.actionLabel'),
    });
  }

  // §10's symptom row: promote what she actually logs. The engine already computes this —
  // symptomPatterns only contains symptoms seen across >=2 completed cycles — so this asks rather
  // than silently rewriting her chip set, exactly as §10 recommends.
  const patterns = Array.isArray(an.symptomPatterns) ? an.symptomPatterns : [];
  const premenstrual = patterns.filter(x => x.pattern === 'premenstrual');
  if (premenstrual.length && !intents.includes('symptoms') && !intents.includes('patterns')) {
    out.push({
      id: 'profileDriftSymptoms', tone: 'info', icon: 'insight',
      title: t('profileProposal.driftSymptoms.title'),
      text: t('profileProposal.driftSymptoms.text'),
      action: 'openProfileSettings', actionLabel: t('profileProposal.driftSymptoms.actionLabel'),
    });
  }

  return out;
}
