// Every quote attributed to a real person is on the audited list below.
//
// `content.*.js`'s DAILY_QUOTES puts lines in the mouths of real, named authors. Each of those
// lines has been checked against primary sources by a person, and the result recorded outside
// this repository. Nothing automated can check that an attribution is TRUE. What this guard does
// is keep the set closed: a new real-author line fails the suite until someone has verified it
// and added its index to AUDITED_ROWS. A closed set that shrinks is recoverable; an open one is not.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Indices into DAILY_QUOTES (the same in every locale) of the lines credited to a real person.
const AUDITED_ROWS = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 13, 23, 24, 25, 26, 29,
  30, 32, 33, 34, 35, 37, 38, 39, 41, 42, 44, 48, 50, 51, 56,
  57,
]);
const auditRows = () => AUDITED_ROWS;

function quotesFrom(locale) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', `content.${locale}.js`), 'utf8');
  const block = src.match(/DAILY_QUOTES[^[]*\[([\s\S]*?)\n\s*\]/);
  assert.ok(block, `could not find DAILY_QUOTES in content.${locale}.js`);
  return block[1].split('\n')
    .filter(l => /["']/.test(l))
    .map(l => l.trim().replace(/^["']|["'],?$/g, ''));
}

// The attribution is the parenthesised name at the END of the line. Dashtan's own voice is tagged
// the same way, which is what makes the two separable at all.
const attributionOf = q => (q.match(/\(([^()]+)\)\s*$/) || [])[1] || null;

// Credits that are NOT a person, and so have nobody to verify against. Two kinds: the app's own
// voice, and an anonymous/traditional source. A proverb has no author to have or not have written
// it — «این نیز بگذرد» is centuries old and used by Ibn Yamin, Saif Farghani and Attar — so
// demanding an audit row for it would be asking who wrote an idiom. Added 2026-09-13 when the
// Behbahani line was correctly re-credited as a proverb and the guard promptly flagged "Persian
// proverb" as an unverified author.
//
// Extended 2026-09-13 when the seven bundles were unified. Three anonymous lines now ship in every
// language, and their CREDIT is rendered in each script — so "Arabic proverb" and «مثل عربي» and
// «د عربي متل» are one credit in three alphabets, not three authors. The guard caught all three the
// moment they landed (a real negative control, not a hypothetical), which is the behaviour wanted:
// an unrecognised credit is treated as a person until someone says otherwise.
//
// This is an explicit list rather than a regex on purpose. A pattern like /proverb|wisdom/i would
// quietly exempt a future line credited to, say, "The Wisdom of Solomon" — a real attributed work.
// Anything not listed here fails loudly and gets looked at, which is the whole point.
const NON_PERSON = new Set([
  // the app's own voice
  'Dashtaan', 'دشتان',
  // Persian proverb — row 60
  'Persian proverb', 'Proverbio persa', 'Proverbe persan',
  'ضرب‌المثل فارسی', 'مثل فارسي', 'فارسي متل', 'فارسی کہاوت', 'Պարսկական առած',
  // Arabic proverb — row 117
  'Arabic proverb', 'Proverbio árabe', 'Proverbe arabe',
  'ضرب‌المثل عربی', 'مثل عربي', 'د عربي متل', 'عربی کہاوت', 'Արաբական առած',
  // traditional wisdom (Qur'an 94:5–6 motif, credited generically by decision) — row 118
  'Traditional wisdom', 'Sabiduría tradicional', 'Sagesse traditionnelle',
  'حکمت', 'حكمة', 'Ավանդական իմաստություն',
  // Pashto blessing — row 119
  'Pashto blessing', 'Bendición pastún', 'Bénédiction pachto',
  'دعای پشتو', 'پښتو دعا', 'پشتو دعا', 'دعاء بشتوني', 'Փուշթունական օրհնանք',
]);
const isRealAuthor = q => { const a = attributionOf(q); return !!a && !NON_PERSON.has(a.trim()); };

test('every real-author quote in content.en.js has a row in the attribution audit', () => {
  const rows = auditRows();
  const quotes = quotesFrom('en');
  const missing = [];
  quotes.forEach((q, i) => {
    // Match on the index column, which is stable across rewording — a row whose LINE text was
    // edited during verification must still count as covered, or fixing a quote would break this.
    if (isRealAuthor(q) && !rows.has(i)) missing.push(`#${i} (${attributionOf(q)}): ${q.slice(0, 60)}`);
  });
  assert.deepEqual(missing, [],
    'these lines attribute words to a real person and are not in AUDITED_ROWS. Verify each ' +
    'against a primary source before adding it; the list exists so this set can only shrink:\n  ' + missing.join('\n  '));
});

test('the audit does not list rows that no longer exist', () => {
  // The other direction, so the doc cannot rot into a list of lines that were deleted months ago —
  // a stale checklist is how a job looks unfinished forever, and this repo has been bitten by
  // documentation that outlived the code it described more than once.
  const quotes = quotesFrom('en');
  const orphans = [...auditRows()].filter(i => !quotes[i] || !isRealAuthor(quotes[i]));
  assert.deepEqual(orphans, [],
    `the audit lists rows for quotes that are gone or no longer attributed to a real author: ${orphans.join(', ')}`);
});

test('Dashtan\'s own lines are NOT in the audit — they are not the problem', () => {
  // Guards against someone "completing" the audit by pasting all 120 lines in. The 55 Dashtan
  // lines are the app speaking in its own voice: free to translate, nothing to verify. Diluting
  // the list with them would bury the 65 that need a person.
  const rows = auditRows();
  const quotes = quotesFrom('en');
  const wrong = [];
  quotes.forEach((q, i) => { if (!isRealAuthor(q) && rows.has(i)) wrong.push(i); });
  assert.deepEqual(wrong, [], `Dashtan-authored lines listed in the audit: ${wrong.join(', ')}`);
});

test('all seven bundles are the same set, index for index — the 2026-09-13 unification rule', () => {
  // The rule this pins: ONE audited quote set, translated into every locale, every line present in
  // every language, credit travelling with the line and rendered in each script. A Persian reader
  // seeing a translated Pashto blessing is intended.
  //
  // It replaces "an Arabic build needs its own set, not a translation of a translation", which was
  // stated in four files and was never once true — every set built under it WAS a translation, with
  // the author names falsified. That rule had no test. This one does, because the property is
  // finally machine-checkable: same length, and the same KIND of credit at every index.
  //
  // Kind, not the credit string itself: «مثل عربي» and 'Arabic proverb' are one credit in two
  // alphabets. What must not drift is a row being Dashtan's voice in one language and a named
  // author's words in another — that would mean a line was quietly re-voiced in one bundle only,
  // which is how the sets diverged the first time.
  const LOCALES = ['fa', 'en', 'es', 'fr', 'ar', 'ps', 'ur', 'hy'];
  const kindOf = q => {
    const a = attributionOf(q);
    if (!a) return 'UNCREDITED';
    if (a === 'Dashtaan' || a === 'دشتان') return 'own';
    return NON_PERSON.has(a.trim()) ? 'anon' : 'named';
  };
  const kinds = Object.fromEntries(LOCALES.map(l => [l, quotesFrom(l).map(kindOf)]));
  for (const loc of LOCALES) {
    assert.equal(kinds[loc].includes('UNCREDITED'), false,
      `content.${loc}.js has a quote with no attribution at all — every line carries a credit, even ` +
      'the app\'s own (Dashtan) and the anonymous proverbs');
    assert.equal(kinds[loc].length, kinds.fa.length,
      `content.${loc}.js has ${kinds[loc].length} quotes against Persian's ${kinds.fa.length} — ` +
      'every line must exist in every language');
    const drift = kinds[loc].map((k, i) => (k === kinds.fa[i] ? null : i)).filter(i => i !== null);
    assert.deepEqual(drift, [],
      `content.${loc}.js disagrees with Persian about what KIND of line these indices are ` +
      `(${drift.map(i => `${i}: fa=${kinds.fa[i]} ${loc}=${kinds[loc][i]}`).join('; ')}) — a row ` +
      're-voiced in one bundle only is how these sets diverged before');
  }
});

test('es and fr carry the same attributed lines, so English is the right place to resolve them', () => {
  // Pins the assumption the audit's scope note rests on. If Spanish or French ever diverges — a
  // line re-authored in one locale only — the doc's "they inherit whatever English decides" stops
  // being true and someone needs to know.
  const en = quotesFrom('en').filter(isRealAuthor).length;
  for (const loc of ['es', 'fr']) {
    const n = quotesFrom(loc).filter(isRealAuthor).length;
    assert.equal(n, en,
      `content.${loc}.js has ${n} real-author quotes against English's ${en} — the locales have ` +
      'diverged, so the audit\'s "resolve English and the others follow" scope no longer holds');
  }
});

// ── DELETED 2026-09-13: "ar, ps and ur are locale-authored and stay out of this" ──────────────
//
// That vector asserted the three bundles were the locales' own work, on the evidence that their
// author NAMES differ from Persian's. It passed every run of its life and was wrong the whole time.
// The Arabic research pass showed content.ar.js was the English/Persian pool translated with Arab
// names substituted — and the names differing is exactly what that substitution produces. The test
// measured the fingerprint of the forgery and reported it as proof of authenticity.
//
// It is deleted rather than repaired because there is nothing left for it to guard: all three
// bundles were replaced on 2026-09-13 with the audited canonical set, openly translated, names
// correct, every attributed line sourced. Asserting "independence" would now assert something
// nobody intends to be true, and a green test over an empty premise is worse than no test.
//
// The lesson, kept because it generalises: an assertion can be true, stable and green while the
// sentence written above it is false. Nothing automated could separate a locale-authored set from
// a well-made translation with the names changed. That took a person reading Arabic.
// ──────────────────────────────────────────────────────────────────────────────────────────────
