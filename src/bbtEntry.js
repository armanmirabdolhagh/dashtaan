// What a typed BBT value does: whether it is stored, and which warning (if any) she sees.
// Lifted out of components.jsx's BBTField (2026-11-24) unchanged, so android-native/ can be held
// to the same rule: test/fixtures/native-parity/bbt-entry-cases.json is checked against this
// function by test/bbt-entry.test.js and against Android's ui/model/BbtEntry.kt by BbtEntryTest.kt.
// Celsius only. Returns warning KEYS; the field renders them.

import { toLatinDigits } from './locale-core.js';

const FAHRENHEIT_FROM = 45;   // ≥45 can only be °F (or a typo); never stored
const TYPING_BELOW = 10;      // a single digit is most likely mid-typing: no store, no warning
const HUMAN_FLOOR = 30;       // below this is not a body temperature; not stored
const USUAL_MIN = 35.0;       // outside 35–38 is stored, with a "are you sure?" warning
const USUAL_MAX = 38.0;

/** @returns {{store: boolean, value: number|null, warnKey: string|null}} */
export function bbtEntryVerdict(raw) {
  const text = String(raw).replace(',', '.');
  if (text.trim() === '') return { store: true, value: null, warnKey: null };   // cleared
  const v = parseFloat(text);
  if (isNaN(v)) return { store: false, value: null, warnKey: null };
  if (v >= FAHRENHEIT_FROM) return { store: false, value: null, warnKey: 'bbtField.warning.fahrenheit' };
  if (v < TYPING_BELOW) return { store: false, value: null, warnKey: null };
  if (v < HUMAN_FLOOR) return { store: false, value: null, warnKey: 'bbtField.warning.tooLow' };
  if (v < USUAL_MIN || v > USUAL_MAX) return { store: true, value: v, warnKey: 'bbtField.warning.outOfRange' };
  return { store: true, value: v, warnKey: null };
}

// What the BBT FIELD does with the whole text she has typed (2026-12-03, ported from iOS's
// BbtEntry.fieldState). The field saves as she types, and until then it saved every prefix
// bbtEntryVerdict accepted, so a final text it refused left an earlier prefix stored: «364» (a slip
// for 36.4) kept 36, deleting 36.45 back to «3» kept 36, and those readings feed detectThermalShift.
// Now only a COMPLETE number (digits, optionally one separator followed by digits) that the verdict
// stores is saved; that is inside sanitizeEntry's 30–45. Anything else is not saved and carries a
// warning: the verdict's own, or 'bbtField.warning.incomplete' where it has none («3», «36.», «36.4x»).
// Digits in any script the app writes (Persian ۳۶٫۴۵, Arabic-Indic ٣٦٫٤٥, Latin) and the separators
// «.», «,» and the Arabic decimal «٫» all read the same (2026-12-04, as iOS's BbtEntry.normalized):
// a Persian keyboard types ۳۶٫۴۵, and until then that was not a number here at all. The field is a
// type="text" input for the same reason: a type="number" input reports such text as '' and never
// exposes it.
export const BBT_INCOMPLETE_KEY = 'bbtField.warning.incomplete';
const COMPLETE_NUMBER = /^[0-9]+(\.[0-9]+)?$/;

/** @returns {{saves: boolean, value: number|null, warnKey: string|null}} */
export const bbtNormalize = raw => toLatinDigits(raw).replace(/[,\u066B]/g, '.').trim();

export function bbtFieldState(raw) {
  const text = bbtNormalize(raw);
  if (text === '') return { saves: true, value: null, warnKey: null };            // cleared: the value goes
  if (!COMPLETE_NUMBER.test(text)) return { saves: false, value: null, warnKey: BBT_INCOMPLETE_KEY };
  const v = bbtEntryVerdict(text);
  return v.store ? { saves: true, value: v.value, warnKey: v.warnKey }
                 : { saves: false, value: null, warnKey: v.warnKey ?? BBT_INCOMPLETE_KEY };
}

// What is stored after she changes the text: the number she typed when the field saves it, otherwise
// `baseline`, the value stored when she began this edit. Never a prefix the final text no longer says.
export function bbtNextStored(raw, baseline) {
  const f = bbtFieldState(raw);
  return f.saves ? f.value : baseline;
}
