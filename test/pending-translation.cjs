// Keys that exist in messages.fa.js and DELIBERATELY have no value yet in the other six bundles.
//
// WHY THIS FILE EXISTS. The six "every Persian key has an X value" guards in i18n.test.js are
// right, and they are also how this app acquired its worst i18n bug. They demand a value for
// every key in every locale and say nothing about what the value must BE, so the cheap way to
// make them green is to paste the Persian in — or, as actually happened before 2026-09-13, to
// run a Persian->Pashto/Urdu word-substitution script over it, which produced 141 Pashto and 115
// Urdu values that are still Persian (57 and 36 of them containing non-words like «دنانه» and
// «امدن» that exist in neither language). The bundles scored 100% key coverage the whole time.
//
// So: a missing value is HONEST and a Persian value pretending to be Pashto is not. This list is
// the honest option, made visible and counted instead of hidden behind a fallback.
//
// RULES.
//   1. An entry needs a DATE and a REASON. "Not translated yet" is not a reason; "awaiting the
//      official validated MRS wording for this language" is.
//   2. An entry is temporary. `pending-translation.test.js` FAILS once a key in here acquires a
//      value in every bundle — you must delete the entry in the same commit that translates it,
//      so this list can only ever shrink.
//   3. Never add a key here to silence a guard on copy you could simply write. It is for copy
//      that a non-speaker must not author: clinical instruments and reviewed medical text.
//
// 2026-09-13 — MRS: LISTED, THEN CLEARED THE SAME DAY. The 27 MRS keys were exempted here for a
// few hours while the owner sourced wording, and removed once she returned it: the official
// Berlin Center item wording for en/es/fr/ar, the validated Urdu, and a fresh Pashto translation
// (no official Pashto version exists). This is the list working as intended — an entry that gets
// translated gets deleted, and pending-translation.test.js fails if one does not.
//
// 2026-09-13 — 2 ProfileSettings keys: LISTED AND CLEARED the same day, like the MRS block above.
// The list is now EMPTY, which is the state it is supposed to be in. Leave it empty; add an entry
// only for copy a non-speaker must not author, and delete the entry in the commit that translates
// it (pending-translation.test.js enforces that).
//
// 2026-09-22 — 30 twin.* keys, PASHTO AND URDU ONLY. These were not missing: all six non-Persian
// bundles held the KEY STRING as the value («"twin.action.hiit.desc": "twin.action.hiit.desc"»),
// so `t()` returned the identifier and users read a dotted string on screen. The coverage guards
// above could not see it, and the reason is worth keeping: they test
// `Object.hasOwn(bundle, key)`, so a key that is PRESENT counts as translated whatever its value
// is. `test/i18n-self-resolving.test.js` now closes that hole.
//
// en / es / fr / ar were translated from the Persian source in the same commit and are NOT listed
// here. These 30 are Pashto and Urdu, where the author does not speak the language and cannot
// check the result — and this repo has already shipped that mistake once: a Persian->Pashto/Urdu
// word-substitution script produced 141 Pashto and 115 Urdu values that were still Persian, 57 and
// 36 of them containing non-words, while every coverage guard stayed green. A translation nobody
// can verify is the same failure with better intentions.
//
// So the value is ABSENT and `t()` falls back to Persian — words rather than an identifier, and an
// honest gap that this list counts. `twin.labs.unit.ngml` is deliberately NOT listed: it is
// «ng/mL», a Latin-script unit symbol, which is not a translation in any language.
//
// TO CLEAR: a Pashto and an Urdu speaker translate these 30 from the Persian source, and the
// entries are deleted in the same commit (pending-translation.test.js fails if they are not).
//
// 2026-11-01 — the wiki entry points, the danger-sign check and the answers from her own data
// (keys below the twin.* block). English was written in the same commit; ar/ur/ps/es/fr are absent
// on purpose. REASON: this is unreviewed clinical triage copy («آزمایشی»), and the plan's own rule
// (step 8) is not to translate clinical text before its Persian source is reviewed — translating it
// now means paying five times to fix whatever the clinician changes. TO CLEAR: after the review in
// the clinical-copy review list, translate from the reviewed Persian and delete these entries.
// 2026-11-06 — ALL 79 ENTRIES CLEARED on the owner's decision. the maintainers asked for the held-back keys to be
// added: the 30 twin.* keys in Pashto and Urdu, and the danger-sign check, `personal.*`, the wiki entry
// points in ar/ur/ps/es/fr. They are Claude's translations from the Persian, UNREVIEWED in every
// locale, and the clinical ones were translated before their Persian source's review: when
// the clinical-copy review list changes a Persian string here, its five translations must be redone.
// 2026-11-15 — the Iranian help lines (src/crisisLines.js). Held back on purpose, not by oversight:
// they are Iranian numbers, the copy is unreviewed crisis copy, and every locale shows the Persian.
// Translate only after the clinical-copy review list clears the Persian.
// 2026-12-21 — `pregnancyEnd.card.redFlags.shoulder` CLEARED: es/fr/ur/ps written from the en/ar text.
// An emergency-level danger sign shown in Persian script is worse than an
// unreviewed translation; danger-check.test.js now fails on any danger sign missing in any locale.
module.exports = Object.freeze([
  'crisisLines.header.title',
  'crisisLines.desc.social',
  'crisisLines.desc.counsel',
  'crisisLines.desc.medical',
  'crisisLines.desc.police',
  // 2026-11-15 — the perimenopause pregnancy-test card: unreviewed clinical copy, translated only
  // after review.
  'feed.alert.periPregnancyTest.title',
  'feed.alert.periPregnancyTest.text',
  // 2026-11-23 — the mid-cycle symptom pattern: unreviewed clinical copy, translated only after
  // review (English written alongside the Persian; the other five wait).
  'insights.symptomPattern.midTitle',
  'insights.symptomPattern.midNote',
  // 2026-11-24 — the "not enough data yet" line under symptom patterns; same review as the two above.
  'insights.symptomPattern.notYetNote',
  // 2026-11-24 — the PMS tooltip's usual-symptoms line and the confidence card's «ثبت پریودهای
  // قبلی»: new, unreviewed copy written in Persian and English; the other five wait for the same
  // review as the block above (the clinical-copy review list).
  'insights.confidence.pastPeriods.hint',
  'insights.confidence.pastPeriods.action',
  'phaseChip.usualSymptoms.line',
  // 2026-12-05 — «حسِ نم», the new moist mucus value (worklist item 9): unreviewed clinical copy, written
  // in Persian and English; ar/ur/ps/es/fr wait for the review in the clinical-copy review list.
  'mucus.type.moist',
  'mucus.desc.moist',
  // 2026-12-05 — the fertile card/push text for a window that opens on a period day (short cycles):
  // unreviewed clinical copy, Persian (the maintainers' wording) and English; the other five wait for review.
  'feed.alert.fertileAlert.textOnPeriod',
  'feed.alert.fertileAlert.textIrregular', // 2026-12-05: the maintainers' irregular calendar-only fertile text; fa + en only until reviewed
  'feed.alert.fertileAlert.textIrregularLogging', // 2026-12-05: its keep-logging form (temperature already logged); fa + en only until reviewed
  'mucusPicker.card.confoundersToggle', // 2026-12-05 worklist item 8: the neutral line the confounders hint folds behind; fa + en only until reviewed
  // 2026-12-10 — clinical pre-review fixes. Persian only:
  // the report gives no draft in another language, and the rule is to translate clinical copy only
  // from reviewed Persian. Every other locale shows the Persian until then.
  'painReliefGuide.adolescent.doseLine', // H1.1: the adolescent pain guide's one line in place of the adult doses
]);
