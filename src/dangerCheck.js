// Danger-sign check (2026-11-01, step 6 of the question-mapping plan). Pure: no React, no strings.
//
// WHY A CHECK AND NOT AN ARTICLE. In 19 of the 25 danger-sign questions women asked, the app's only
// answer was an article. When she is bleeding or dizzy she should not have to read one to find the
// line that matters: she ticks what she has now and gets one of three outcomes.
//
// ONE SOURCE FOR THE SIGNS. The pregnancy, after-birth and after-a-pregnancy-ends paths ask about
// EXACTLY the signs the existing Calendar cards list (PregnancyWarningCard, PostpartumWarningCard,
// PregnancyEndCard read their lists from here), by the same message keys. A sign added to a card is
// therefore a sign the check asks about. The heavy-bleeding path has no card of its own: it reuses
// the PBAC card's red flags (verbatim keys) and adds two signs from BLEED_SELF_CHECK and the
// pregnancy cards.
//
// THE TRIAGE IS NEW AND UNREVIEWED. The cards say "any of these: see a doctor, midwife or emergency
// today". Splitting that into "emergency now" and "today" is a clinical judgement this file makes,
// sign by sign, and it ships marked «آزمایشی» with the review open in the clinical-copy review list
//. Rules for anyone editing:
//   - Outcomes only ever go UP: one 'emergency' sign makes the whole result 'emergency'.
//   - A sign's level may be lowered only with a clinician's sign-off, recorded in that doc.
//   - No path names a condition (same rule as the cards).

export const DANGER_LEVELS = ['emergency', 'today', 'watch'];

export const PREGNANCY_WARNING_KEYS = [
  'pregnancyWarning.card.signs.bleeding', 'pregnancyWarning.card.signs.pain', 'pregnancyWarning.card.signs.shoulder',
  'pregnancyWarning.card.signs.faint', 'pregnancyWarning.card.signs.fever',
  // Later-pregnancy danger signs (added 2026-09-26): the card shows for the whole pregnancy, so
  // listing only first-trimester signs left pre-eclampsia, fluid loss and reduced movements out.
  'pregnancyWarning.card.signs.headache', 'pregnancyWarning.card.signs.fluid',
  'pregnancyWarning.card.signs.movements', 'pregnancyWarning.card.signs.vomiting',
];
export const POSTPARTUM_WARNING_KEYS = [
  'postpartumWarning.card.signs.bleeding', 'postpartumWarning.card.signs.fever',
  'postpartumWarning.card.signs.discharge', 'postpartumWarning.card.signs.pain',
  'postpartumWarning.card.signs.headache', 'postpartumWarning.card.signs.breath',
  'postpartumWarning.card.signs.leg', 'postpartumWarning.card.signs.faint',
  'postpartumWarning.card.signs.mood',
];
export const PREGNANCY_END_RED_FLAG_KEYS = [
  'pregnancyEnd.card.redFlags.bleeding', 'pregnancyEnd.card.redFlags.fever',
  'pregnancyEnd.card.redFlags.discharge', 'pregnancyEnd.card.redFlags.pain', 'pregnancyEnd.card.redFlags.faint',
  // Shoulder-tip or one-sided pain (2026-12-10, clinical pre-review B1). After a loss that was never
  // scanned, an ectopic pregnancy is not ruled out, and the `pregnancy-ended` article already calls
  // this an emergency; the card and the check now say so too.
  'pregnancyEnd.card.redFlags.shoulder',
];

// level per sign. 'emergency' = go now / call 115; 'today' = be seen today; 'watch' = not urgent,
// log it and book a visit.
const PATHS = {
  pregnancy: {
    'pregnancyWarning.card.signs.bleeding': 'emergency',
    'pregnancyWarning.card.signs.pain': 'emergency',
    'pregnancyWarning.card.signs.shoulder': 'emergency',
    'pregnancyWarning.card.signs.faint': 'emergency',
    'pregnancyWarning.card.signs.fever': 'today',
    'pregnancyWarning.card.signs.headache': 'emergency',
    'pregnancyWarning.card.signs.fluid': 'emergency',
    'pregnancyWarning.card.signs.movements': 'emergency',
    'pregnancyWarning.card.signs.vomiting': 'today',
    // Light spotting without pain: be seen TODAY, not the emergency department (2026-12-10, clinical
    // pre-review B2; raised from 'watch'). NICE NG126 refers a pregnancy of 6 weeks or more, or of
    // uncertain gestation, to early pregnancy assessment within 24 hours, and an ectopic can show as
    // light bleeding only; this check does not know her gestation. The card's footnote
    // (pregnancyWarning.card.note) was changed in the same commit to "tell a doctor or midwife today",
    // so the two still agree. Raising needs no sign-off; lowering it back does.
    'dangerCheck.pregnancy.signs.spotting': 'today',
  },
  afterBirth: {
    'postpartumWarning.card.signs.bleeding': 'emergency',
    'postpartumWarning.card.signs.breath': 'emergency',
    'postpartumWarning.card.signs.faint': 'emergency',
    'postpartumWarning.card.signs.headache': 'emergency',
    'postpartumWarning.card.signs.mood': 'emergency',
    // Fever and one-leg pain or swelling raised from 'today' 2026-12-26 (guideline check: CDC lists both as "get care
    // immediately", for a year after the birth). Raising needs no sign-off; lowering does.
    'postpartumWarning.card.signs.fever': 'emergency',
    'postpartumWarning.card.signs.discharge': 'today',
    'postpartumWarning.card.signs.pain': 'today',
    'postpartumWarning.card.signs.leg': 'emergency',
  },
  pregnancyEnded: {
    'pregnancyEnd.card.redFlags.bleeding': 'emergency',
    'pregnancyEnd.card.redFlags.faint': 'emergency',
    'pregnancyEnd.card.redFlags.shoulder': 'emergency',
    'pregnancyEnd.card.redFlags.fever': 'today',
    'pregnancyEnd.card.redFlags.discharge': 'today',
    'pregnancyEnd.card.redFlags.pain': 'today',
  },
  // The PBAC card's own "act right away" list, verbatim and at its own level ("see a doctor or go
  // to the emergency department now"), so the two surfaces cannot disagree.
  heavyBleeding: {
    'pbac.card.redFlagRate': 'emergency',
    'pbac.card.redFlagClots': 'emergency',
    'pbac.card.redFlagSymptoms': 'emergency',
    'dangerCheck.heavy.signs.pregnant': 'emergency',
    // BLEED_SELF_CHECK's "see a doctor" tier: 8 days or more needs a check, not an ambulance.
    'dangerCheck.heavy.signs.long': 'watch',
  },
};

export const DANGER_CHECK_PATHS = Object.keys(PATHS);

// Iran's emergency medical number, shown and dialled by the emergency outcome.
export const EMERGENCY_NUMBER = 115;
// LOCALE SAFETY (2026-12-10, clinical pre-review G2). 115 is Iran's ambulance and nobody else's
// that matters here: Saudi Arabia is 997, Egypt 123, Afghanistan 102, and in Iraq 115 is the fire
// service. The check used to show it, and dial it, in every locale. So the number and the call
// button appear only for Persian; every other locale reads "your country's emergency number"
// (the `*.textNoNumber` keys) and gets no tel: button. An allowlist, so a new locale fails closed.
export const EMERGENCY_NUMBER_LOCALES = ['fa'];
/** The number to show and dial for this locale, or null (no number, no call button). */
export function emergencyNumberFor(locale) {
  return EMERGENCY_NUMBER_LOCALES.includes(String(locale || '').split('-')[0]) ? EMERGENCY_NUMBER : null;
}
// Values the heavy-bleeding signs name (BLEED_SELF_CHECK's 8-day tier; the 6-week window the
// postpartum and pregnancy-end cards use). Passed to t() so they render in the reader's digits.
export const DANGER_SIGN_VALUES = { 'dangerCheck.heavy.signs.pregnant': { weeks: 6 }, 'dangerCheck.heavy.signs.long': { days: 8 } };

// Shown in each card's own order, so she reads the same list on the card and in the check.
const ORDER = {
  pregnancy: [...PREGNANCY_WARNING_KEYS, 'dangerCheck.pregnancy.signs.spotting'],
  afterBirth: POSTPARTUM_WARNING_KEYS,
  pregnancyEnded: PREGNANCY_END_RED_FLAG_KEYS,
  heavyBleeding: Object.keys(PATHS.heavyBleeding),
};

/** The sign keys a path asks about, in the order they are shown. [] for an unknown path. */
export function dangerSigns(path) {
  return ORDER[path] ? [...ORDER[path]] : [];
}

/** Every sign a path SHOWS has a level, and every levelled sign is shown (test hook). */
export function dangerPathConsistent(path) {
  const shown = dangerSigns(path);
  const levelled = Object.keys(PATHS[path] || {});
  return shown.length === levelled.length && shown.every(k => levelled.includes(k));
}

/**
 * The outcome for the signs she ticked: 'emergency' | 'today' | 'watch'. Unknown signs are ignored
 * rather than lowering anything. `anySign` tells 'watch' apart from "nothing ticked": a watch-level
 * sign still deserves a visit, nothing ticked deserves "keep logging".
 */
export function dangerOutcome(path, ticked) {
  const levels = PATHS[path] || {};
  const found = (ticked || []).map(k => levels[k]).filter(Boolean);
  const level = DANGER_LEVELS.find(l => found.includes(l)) || 'watch';
  return { level, anySign: found.length > 0 };
}
