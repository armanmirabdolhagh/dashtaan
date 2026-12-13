// Iranian help lines (2026-11-15, product decision), shown under the privacy page's safety note and
// under the «see a doctor» note of the low-mood and anxiety symptom cards.
//
// Checked 2026-11-15 against Behzisti statements reported by Mehr and others: 123 (اورژانس اجتماعی)
// answers day and night, free and confidential, and takes reports of violence against women;
// 1480 (صدای مشاور) is free counselling that does not ask who is calling. Its hours have changed
// with circumstances (8:00–24:00 normally, round the clock during the 1404 war), so the copy names
// no hours. 115 and 110 are the national medical-emergency and police numbers.
// The copy is UNREVIEWED crisis copy: the clinical-copy review list. Persian only on purpose: these
// are Iranian numbers, and other locales fall back to it (test/pending-translation.cjs).
export const CRISIS_LINES = [
  { number: '123', descKey: 'crisisLines.desc.social' },
  { number: '1480', descKey: 'crisisLines.desc.counsel' },
  { number: '115', descKey: 'crisisLines.desc.medical' },
  { number: '110', descKey: 'crisisLines.desc.police' },
];

// The lines render only for Persian (2026-12-10, pre-review G2). An Arabic reader used to get
// four Iranian numbers under a Persian heading she cannot read; every other locale now gets one
// line, `crisisLines.generic.line`, pointing at her own country's emergency number. An allowlist,
// so a new locale fails closed.
export const CRISIS_LINE_LOCALES = ['fa'];
export const crisisLinesShown = locale => CRISIS_LINE_LOCALES.includes(String(locale || '').split('-')[0]);

// Symptom ids whose «see a doctor» note mentions feeling unsafe or overwhelmed.
export const CRISIS_LINE_SYMPTOMS = ['depression', 'anxiety'];
