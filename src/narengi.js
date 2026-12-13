// Narengi — the header character on the Calendar tab (added 2026-09-30, a deliberate product decision). Since
// 2026-11-23 she is drawn as the hand-drawn girl in the black coat (design/character/); the name
// "Narengi" stays as the code's name for the mascot, whatever she looks like.
// Decided 2026-09-30, revised 2026-10-02/03 and 2026-11-23.
//
// Pure and React-free so every rule is unit-testable. Inputs are only the clock and the days she
// logged (`displayDays`, so under decoy it reflects what the decoy view shows). It NEVER reads a
// predicted phase: an ovary that "changes with the phase" was rejected because it would claim to
// know what her body is doing. Nothing here is stored; every value is derived from `days`.
//
// There is deliberately NO negative state. A late period, a skipped day or a long gap never makes
// Narengi look worried or sad; a gap is met with a welcome, and a hard day she logged (pain, low
// energy, poor sleep) is met with comfort, never with a frown. There are deliberately NO
// logging-streak celebrations either (removed 2026-09-30, a deliberate product decision): a party hat can land on
// the day her period is late, and a streak turns a missed day into guilt.
// Think twice before re-adding.

import { hasLoggedDay, canonSym } from './engine.js';
import { addISO, diff } from './date-core.js';
import { DAILY_LOOKS, TAP_LOOKS, OCCASIONS } from './character/looks.js';
import { jalali } from './jalali-core.js';

export const NARENGI_STATES = Object.freeze([
  'nudge', 'morning', 'evening', 'logged', 'bright', 'comfort', 'firstDay', 'rest', 'night', 'welcomeBack',
]);

const NIGHT_FROM_HOUR = 22;
const NIGHT_UNTIL_HOUR = 6;
const MORNING_UNTIL_HOUR = 11;     // 06:00–10:59
const EVENING_FROM_HOUR = 18;      // 18:00–21:59
const PERIOD_FLOWS = new Set(['light', 'medium', 'heavy']); // spotting is NOT a period day
const WELCOME_BACK_GAP_DAYS = 4;   // 3 quiet days is an ordinary weekend; 4+ reads as "away"
const LOOKBACK_DAYS = 400;         // bounds the scan; beyond a year nothing changes the answer
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// What makes a logged day a HARD day, from her own entry only. Energy is the 1–5 scale in
// symptoms.jsx's ENERGY_LEVELS: 1–2 are «خیلی کم»/«کم», 4–5 are «خوب»/«عالی».
const LOW_ENERGY_MAX = 2;
const HIGH_ENERGY_MIN = 4;
const COMFORT_DISTURBANCES = new Set(['illness', 'poor_sleep', 'stress']);
// An ALLOWLIST of canonical ids (pp_* aliases go through canonSym), so a symptom added later reads
// as an ordinary logged day until someone decides otherwise. Left out on purpose: acne and food
// craving (not a hard day), and the chronic pelvic-floor and vaginal ids, which describe an ongoing
// condition rather than how today is going.
const COMFORT_SYMPTOMS = new Set([
  'cramps', 'headache', 'backache', 'fatigue', 'nausea', 'stomach', 'pelvic_heavy', 'digestive',
  'bloating', 'breast_tender', 'dizziness', 'brainfog', 'leg_weakness', 'ovulation_pain',
  'hot_flash', 'dyschezia', 'dysuria', 'dyspareunia', 'insomnia', 'anxiety', 'depression',
  'irritability', 'mood_swings',
]);

function assertIso(iso, fn) {
  if (typeof iso !== 'string' || !ISO_DATE.test(iso)) throw new RangeError(`${fn}: bad date ${iso}`);
}

export const loggedOn = (days, iso) => hasLoggedDay(days?.[iso]);

// Days between the most recent logged day BEFORE today and today; null when there is none.
export function daysSinceLastLog(days, today) {
  assertIso(today, 'daysSinceLastLog');
  for (let back = 1; back <= LOOKBACK_DAYS; back++) {
    const iso = addISO(today, -back);
    if (hasLoggedDay(days?.[iso])) return diff(iso, today);
  }
  return null;
}

// Her first logged day ever: nothing logged on any earlier date (no lookback limit, so a long
// break ends in welcomeBack, never in a second "nice to meet you").
function isFirstLoggedDay(days, today) {
  return !Object.keys(days || {}).some(iso => ISO_DATE.test(iso) && iso < today && hasLoggedDay(days[iso]));
}

function loggedSymptomIds(entry) {
  return [
    ...(entry.symptoms || []), ...(entry.pmsSymptoms || []), ...(entry.postSymptoms || []),
    ...Object.keys(entry.sympLevels || {}),
  ].map(canonSym);
}

export function isHardDay(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.pain && Object.keys(entry.pain).length) return true;
  if (typeof entry.energy === 'number' && entry.energy <= LOW_ENERGY_MAX) return true;
  if ((entry.disturbances || []).some(id => COMFORT_DISTURBANCES.has(id))) return true;
  return loggedSymptomIds(entry).some(id => COMFORT_SYMPTOMS.has(id));
}

const isBrightDay = entry => typeof entry?.energy === 'number' && entry.energy >= HIGH_ENERGY_MIN;

function waitingState(hour) {
  if (hour < MORNING_UNTIL_HOUR) return 'morning';
  if (hour >= EVENING_FROM_HOUR) return 'evening';
  return 'nudge';
}

// Priority: night > rest > comfort > firstDay > bright > logged > welcomeBack > morning/evening/nudge.
export function narengiState({ days, today, hour }) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new RangeError(`narengiState: bad hour ${hour}`);
  assertIso(today, 'narengiState');
  if (hour >= NIGHT_FROM_HOUR || hour < NIGHT_UNTIL_HOUR) return 'night';
  const entry = days?.[today];
  if (entry && PERIOD_FLOWS.has(entry.flow)) return 'rest';
  if (hasLoggedDay(entry)) {
    if (isHardDay(entry)) return 'comfort';
    if (isFirstLoggedDay(days, today)) return 'firstDay';
    return isBrightDay(entry) ? 'bright' : 'logged';
  }
  const gap = daysSinceLastLog(days, today);
  if (gap != null && gap >= WELCOME_BACK_GAP_DAYS) return 'welcomeBack';
  return waitingState(hour);
}

// Daily variety: each state has a few looks (the list is character/looks.js's DAILY_LOOKS). The pick
// is DETERMINISTIC per date: stable across re-renders and reloads within a day, so it never flickers,
// and it changes from one day to the next. It is chosen from the date alone, never from her data.
export const NARENGI_VARIANTS = Object.freeze(Object.fromEntries(
  Object.entries(DAILY_LOOKS).map(([state, looks]) => [state, looks.length])));

// Looks that must NEVER be drawn under decoy mode: the LAST n looks of a state. Today only the
// hot-water bottle on a period day (2026-10-03, product decision): «کیسه آب گرم» reads as "she has her
// period" to an onlooker. It lives in `rest` only, so it appears on days she logged real flow and
// nowhere else; under decoy the picker never reaches it, nor its tap-sequence drawings, which are
// reachable only from it. Keep such looks at the END of their list in character/looks.js.
export const NARENGI_DECOY_HIDDEN = Object.freeze({ rest: 1 });

function dateHash(key) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

// `decoy` is REQUIRED, not defaulted: a caller that forgets it must fail loudly rather than show a
// decoy-hidden look in decoy mode.
export function narengiVariant({ state, dateIso, decoy }) {
  const count = NARENGI_VARIANTS[state];
  if (!count) throw new RangeError(`narengiVariant: unknown state ${state}`);
  assertIso(dateIso, 'narengiVariant');
  if (typeof decoy !== 'boolean') throw new TypeError(`narengiVariant: decoy must be a boolean, got ${decoy}`);
  const allowed = decoy ? count - (NARENGI_DECOY_HIDDEN[state] || 0) : count;
  return dateHash(`${dateIso}:${state}`) % allowed; // state in the key: each state rotates on its own
}

/** The drawing (a character/looks.js id) for a state and its variant index. */
export function narengiLook({ state, variant }) {
  const looks = DAILY_LOOKS[state];
  if (!looks) throw new RangeError(`narengiLook: unknown state ${state}`);
  if (!Number.isInteger(variant) || !looks[variant]) throw new RangeError(`narengiLook: ${state} has no variant ${variant}`);
  return looks[variant];
}

// Occasions (character/looks.js OCCASIONS): chosen by the date alone, so safe under decoy. A hard
// day or a period day keeps her own look: the holiday does not overrule how her day is going. On
// Yalda the evening and the night are Hafez, awake: it is the night people stay up.
const OCCASION_KEEPS_OWN_LOOK = new Set(['comfort', 'rest']);

/** The occasion whose date this is (an OCCASIONS key), or null. */
export function narengiOccasion(dateIso) {
  assertIso(dateIso, 'narengiOccasion');
  const [, jm, jd] = jalali.g2j(...dateIso.split('-').map(Number));
  return Object.keys(OCCASIONS).find(id => OCCASIONS[id].jalali[0] === jm && OCCASIONS[id].jalali[1] === jd) || null;
}

/** The look an occasion puts on her today in `state`, or null for her ordinary look. */
export function narengiOccasionLook({ state, dateIso }) {
  if (!NARENGI_VARIANTS[state]) throw new RangeError(`narengiOccasionLook: unknown state ${state}`);
  const occasion = narengiOccasion(dateIso);
  if (!occasion || OCCASION_KEEPS_OWN_LOOK.has(state)) return null;
  return state === 'evening' || state === 'night' ? OCCASIONS[occasion].evening : OCCASIONS[occasion].day;
}

// Blinking: every BLINK_EVERY_MS, for BLINK_MS, on looks that have a blink frame (BLINK_LOOKS).
// Never under reduced motion, while the page is hidden, or during a reaction or a pose change.
export const BLINK_EVERY_MS = 5000;
export const BLINK_MS = 140;

// The one-off reaction when she logs while Narengi is on screen. Keyed on "today went from not
// logged to logged", not on a state change, so a log made at night is seen too (night outranks
// every other state, so the state never changes then). The reaction fits the day: a sleepy peek at
// night, a gentle nod on a period or hard day (a jump there would be tone-deaf), a cheer otherwise.
export function logReaction({ wasLogged, isLogged, state }) {
  if (wasLogged || !isLogged) return null;
  if (state === 'night') return 'peek';
  if (state === 'comfort' || state === 'rest') return 'nod';
  return 'cheer';
}

// Tapping her is a little sequence (2026-11-23, product decision), counted in RUNS of taps:
//   taps 1–2  a whole-figure reaction (jump, then wiggle; at night a yawn: she is asleep);
//   tap 3     she sits down: the same face, and any prop she held is set on the ground in front of her;
//   tap 4     she goes deadpan, still seated, then gets up into her look for the day.
// No deadpan on comfort, rest or night: a flat stare on a hard day, a period day or while she sleeps
// reads as dismissive, so on those days tap 4 just keeps her seated. Wrapped in her blanket she is
// already seated, so there every tap is a small wiggle (SEATED_TAP_REACTION) and the drawing stays. The deadpan is also the end of
// the joke: taps during it do nothing. Timing lives in NarengiMascot.jsx; the rule lives here.
export const NARENGI_REACTIONS = Object.freeze(['jump', 'wiggle']);
export const NIGHT_TAP_REACTION = 'yawn';
export const SEATED_TAP_REACTION = 'wiggle';
export const TAP_RUN_GAP_MS = 2500;   // a pause this long while she stands starts a new run
export const SIT_HOLD_MS = 4000;      // seated and no further tap: she gets up after this
export const DEADPAN_HOLD_MS = 1600;  // long enough to read the face, short enough to stay a joke
const SIT_TAP = 3;
const NO_DEADPAN_STATES = new Set(['comfort', 'rest', 'night']);

// What tap number `tapInRun` (1-based) does to her `look` (a DAILY_LOOKS id) in `state`.
// { pose: 'stand', reaction } (her look for the day stays, and reacts) | { pose: 'sit' | 'deadpan', look }.
export function narengiTapStep({ state, look, tapInRun }) {
  if (!NARENGI_VARIANTS[state]) throw new RangeError(`narengiTapStep: unknown state ${state}`);
  if (!Number.isInteger(tapInRun) || tapInRun < 1) throw new RangeError(`narengiTapStep: bad tap ${tapInRun}`);
  if (!(look in TAP_LOOKS)) throw new RangeError(`narengiTapStep: no tap looks for ${look}`);
  const next = TAP_LOOKS[look];
  if (!next) return { pose: 'stand', reaction: state === 'night' ? NIGHT_TAP_REACTION : SEATED_TAP_REACTION };
  if (tapInRun < SIT_TAP) {
    return { pose: 'stand', reaction: state === 'night' ? NIGHT_TAP_REACTION : NARENGI_REACTIONS[tapInRun - 1] };
  }
  if (tapInRun > SIT_TAP && next.deadpan && !NO_DEADPAN_STATES.has(state)) return { pose: 'deadpan', look: next.deadpan };
  return { pose: 'sit', look: next.sit };
}
