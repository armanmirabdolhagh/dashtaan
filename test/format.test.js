// Characterization tests for src/format.js — written 2026-08-23, BEFORE the locale work touches
// this file, because it had none.
//
// format.js holds the Jalali<->Gregorian converter (~20 lines of dense, hand-rolled integer
// arithmetic), the digit converter every one of the app's ~204 number renders goes through, and
// the two date-label formatters. Until now the only test naming this file was
// date-core-single-source.test.js, which is a structural guard about where the date helpers are
// DECLARED and asserts nothing about what any of them compute. So the single most-called display
// function in the app, and the calendar math the entire Jalali-first premise rests on, were
// unpinned.
//
// These tests are the safety net for the fa/ar/en work: the digit layer is about to become
// locale-aware and `fmtDate` is about to gain a third calendar, and neither change should be made
// against untested code.
//
// The g2j test is NOT a characterization test — it is a correctness test against an INDEPENDENT
// oracle, ICU's own Persian calendar via Intl. That distinction matters: pinning what the code
// currently does would have been worthless if the code were wrong. It agrees with ICU on every one
// of the ~25,900 days from 1990 to 2060, so the converter is now known-good rather than merely
// unchanged, and a refactor around it can be trusted.

const test = require('node:test');
const assert = require('node:assert/strict');

let F;
const load = async () => (F ??= await import('../src/format.js'));

// Message bundles load on demand as of 2026-09-12 (i18n.js's BUNDLE_LOADERS), so a test that
// switches locale and then reads a MONTH NAME — which comes from the bundle, unlike the digits,
// which come from locale-core's tables — has to load that bundle first, exactly as App.jsx and
// sw.js do. Without it these vectors read the Persian fallback and assert against it, which is a
// test agreeing with a bug rather than catching one.
const loadLocale = async loc => {
  const i18n = await import('../src/i18n.js');
  // i18n.js declares no loaders; each environment registers its own (main.jsx, sw.js, and this).
  // Without it ensureBundle resolves false and the assertions below read the Persian fallback.
  const { registerTestBundleLoaders } = require('./register-test-bundle-loaders.cjs');
  await registerTestBundleLoaders(i18n);
  await i18n.ensureBundle(loc);
};

// ---------------------------------------------------------------------------
// toLocaleDigits — the digit converter
// ---------------------------------------------------------------------------

test('toLocaleDigits: maps every Latin digit to its Persian counterpart', async () => {
  const { toLocaleDigits } = await load();
  assert.equal(toLocaleDigits('0123456789'), '۰۱۲۳۴۵۶۷۸۹');
});

test('toLocaleDigits: nullish renders as empty string, never "null"/"undefined"', async () => {
  const { toLocaleDigits } = await load();
  // This is load-bearing, not cosmetic: `toLocaleDigits(a.cycleDay)` runs on engine output that is legitimately
  // null in several states, and the alternative is the literal text "null" in the UI.
  assert.equal(toLocaleDigits(null), '');
  assert.equal(toLocaleDigits(undefined), '');
});

test('toLocaleDigits: 0 and empty string are NOT treated as nullish', async () => {
  const { toLocaleDigits } = await load();
  // The guard is `===null||===undefined`, deliberately not falsy — 0 is a real value to display.
  assert.equal(toLocaleDigits(0), '۰');
  assert.equal(toLocaleDigits(''), '');
});

test('toLocaleDigits: non-digit characters pass through untouched', async () => {
  const { toLocaleDigits } = await load();
  // Callers pass whole composed strings, not just numbers, so everything else must survive:
  // separators, Persian text, and Latin letters alike.
  assert.equal(toLocaleDigits('36.5'), '۳۶.۵');          // decimal point stays Latin '.' — see the note below
  assert.equal(toLocaleDigits('-3'), '-۳');
  assert.equal(toLocaleDigits('2026-08-23'), '۲۰۲۶-۰۸-۲۳');
  assert.equal(toLocaleDigits('روز ۵ و 5'), 'روز ۵ و ۵'); // already-Persian digits are left alone
  assert.equal(toLocaleDigits('BBT 36.5°C'), 'BBT ۳۶.۵°C');
});

test('toLocaleDigits: accepts numbers as well as strings, and preserves leading zeros', async () => {
  const { toLocaleDigits } = await load();
  assert.equal(toLocaleDigits(7), '۷');
  assert.equal(toLocaleDigits('07'), '۰۷');   // pad() output goes through here — the zero must not be dropped
  assert.equal(toLocaleDigits(36.5), '۳۶.۵');
});

// ---------------------------------------------------------------------------
// Locale-aware digits (added 2026-08-23)
// ---------------------------------------------------------------------------

test('DIGIT_SETS: the seven tables are ten entries each', async () => {
  const { DIGIT_SETS, LOCALES } = await load();
  assert.deepEqual(Object.keys(DIGIT_SETS).sort(), ['ar', 'en', 'es', 'fa', 'fr', 'hy', 'ps', 'ur']);
  assert.deepEqual([...LOCALES].sort(), ['ar', 'en', 'es', 'fa', 'fr', 'hy', 'ps', 'ur']);
  for (const [name, table] of Object.entries(DIGIT_SETS)) {
    assert.equal(table.length, 10, `${name} must have ten digits`);
    assert.equal(new Set(table).size, 10, `${name} has a duplicate digit`);
  }
  // The point of the whole exercise: Persian and Arabic-Indic are NOT the same code points.
  // If this ever passes trivially, someone has pointed one table at the other.
  assert.notDeepEqual([...DIGIT_SETS.fa], [...DIGIT_SETS.ar]);
  assert.equal(DIGIT_SETS.fa[4], '۴');
  assert.equal(DIGIT_SETS.ar[4], '٤');
  assert.equal(DIGIT_SETS.en[4], '4');
  assert.equal(DIGIT_SETS.es[4], '4');
  assert.equal(DIGIT_SETS.fr[4], '4');
  assert.equal(DIGIT_SETS.ur[4], '۴');
  assert.equal(DIGIT_SETS.ps[4], '۴');
});

test('DIGIT_SETS: the tables sit in the code blocks their comments claim', async () => {
  const { DIGIT_SETS } = await load();
  // Pins the actual Unicode ranges, not just that the glyphs differ — a copy-paste from a source
  // that used the wrong block would look identical in most editors.
  const cp = s => s.codePointAt(0);
  for (let i = 0; i < 10; i++) {
    assert.equal(cp(DIGIT_SETS.fa[i]), 0x06F0 + i, `fa[${i}] must be EXTENDED ARABIC-INDIC U+06F${i}`);
    assert.equal(cp(DIGIT_SETS.ar[i]), 0x0660 + i, `ar[${i}] must be ARABIC-INDIC U+066${i}`);
    assert.equal(cp(DIGIT_SETS.en[i]), 0x0030 + i, `en[${i}] must be ASCII`);
    assert.equal(cp(DIGIT_SETS.es[i]), 0x0030 + i, `es[${i}] must be ASCII`);
    assert.equal(cp(DIGIT_SETS.fr[i]), 0x0030 + i, `fr[${i}] must be ASCII`);
    assert.equal(cp(DIGIT_SETS.ur[i]), 0x06F0 + i, `ur[${i}] must be EXTENDED ARABIC-INDIC U+06F${i}`);
    assert.equal(cp(DIGIT_SETS.ps[i]), 0x06F0 + i, `ps[${i}] must be EXTENDED ARABIC-INDIC U+06F${i}`);
  }
});

test('toLocaleDigits: an explicit locale argument overrides the active one', async () => {
  const { toLocaleDigits } = await load();
  assert.equal(toLocaleDigits('456', 'fa'), '۴۵۶');
  assert.equal(toLocaleDigits('456', 'ar'), '٤٥٦');
  assert.equal(toLocaleDigits('456', 'en'), '456');
  assert.equal(toLocaleDigits('456', 'es'), '456');
  assert.equal(toLocaleDigits('456', 'fr'), '456');
  assert.equal(toLocaleDigits('456', 'hy'), '456');
  assert.equal(toLocaleDigits('456', 'ur'), '۴۵۶');
  assert.equal(toLocaleDigits('456', 'ps'), '۴۵۶');
});

test('toLocaleDigits: an unknown locale falls back to Persian instead of throwing', async () => {
  const { toLocaleDigits } = await load();
  // Deliberately forgiving at render time — throwing here would take the screen down through the
  // ErrorBoundary over a cosmetic problem. The strict check lives in setLocale; see below.
  assert.equal(toLocaleDigits('5', 'klingon'), '۵');
  assert.equal(toLocaleDigits('5', null), '۵');
});

test('setLocale: changes what every subsequent call renders, with no call-site changes', async () => {
  const { toLocaleDigits, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    assert.equal(getLocale(), 'fa', 'the default must stay Persian');
    setLocale('ar');
    assert.equal(getLocale(), 'ar');
    assert.equal(toLocaleDigits(456), '٤٥٦');    // same call, no locale argument
    setLocale('en');
    assert.equal(toLocaleDigits(456), '456');
    setLocale('es');
    assert.equal(toLocaleDigits(456), '456');
    setLocale('ur');
    assert.equal(toLocaleDigits(456), '۴۵۶');
    setLocale('ps');
    assert.equal(toLocaleDigits(456), '۴۵۶');
    setLocale('fa');
    assert.equal(toLocaleDigits(456), '۴۵۶');
  } finally {
    setLocale(original);   // module state is shared across this whole file — never leak it
  }
});

test('setLocale: rejects an unknown locale loudly', async () => {
  const { setLocale, getLocale } = await load();
  const original = getLocale();
  assert.throws(() => setLocale('de'), /unknown locale/);
  assert.throws(() => setLocale(undefined), /unknown locale/);
  assert.equal(getLocale(), original, 'a rejected setLocale must not have changed anything');
});

test('locale and calSystem are orthogonal: locale picks the numerals, calSystem picks the calendar', async () => {
  const { fmtDate, fmtDayNum, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    // These are two SEPARATE user preferences and must stay that way. calSystem (شمسی/میلادی) is
    // persisted and decides which calendar her dates are in; locale decides which numerals every
    // number is drawn with. Switching interface language must never silently move her to a
    // different calendar, and picking Gregorian must never change the app's language. Pinned
    // because collapsing the two into one setting would be an easy-looking "cleanup".
    await loadLocale('en');
    setLocale('en');
    // The Jalali month name is the English transliteration now that the en bundle is registered.
    assert.equal(fmtDate('2026-03-21', 'jalali', { withYear: true }), '1 Farvardin 1405');
    assert.equal(fmtDayNum(21, 1, 'jalali'), '1');
    await loadLocale('ar');
    setLocale('ar');
    // The Jalali month name is the Arabic TRANSLITERATION now that the ar bundle is registered —
    // it was the Persian spelling when Arabic fell back. Same calendar either way, which is the
    // property this test is actually about.
    assert.equal(fmtDate('2026-03-21', 'jalali', { withYear: true }), '١ فروردين ١٤٠٥');
    assert.equal(fmtDayNum(21, 1, 'jalali'), '١');
  } finally {
    setLocale(original);
  }
});

test('the Gregorian branch localizes too — calSystem picks the calendar, locale picks the script', async () => {
  const { fmtDate, fmtDayNum, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    // This was a KNOWN GAP until 2026-08-23: fmtDate's Gregorian branch was hardcoded Latin
    // (`${gd}` raw plus English month names), so a Persian user who picked «میلادی» got
    // "21 March 2026" inside an RTL Persian interface — the calendar SYSTEM silently choosing the
    // language. a deliberate product decision: "calendar is different from language". Both halves had to change
    // together; localizing the digits alone would have produced «۲۱ March ۲۰۲۶».
    setLocale('fa');
    assert.equal(fmtDate('2026-03-21', 'gregorian', { withYear: true }), '۲۱ مارس ۲۰۲۶');
    assert.equal(fmtDayNum(21, 1, 'gregorian'), '۲۱');
    setLocale('en');
    // No English bundle exists yet, so the month name falls back to Persian — but the DIGITS
    // follow the locale, which is the half this test is really pinning.
    assert.equal(fmtDayNum(21, 1, 'gregorian'), '21');
    assert.match(fmtDate('2026-03-21', 'gregorian'), /^21 /);
  } finally { setLocale(original); }
});

test('FA is no longer exported, DIGIT_SETS replaces it', async () => {
  const F2 = await load();
  // It was exported and imported by nobody. Asserted so a future edit does not reinstate a
  // single-language table beside the three-language one.
  assert.equal(F2.FA, undefined);
});

// NOTE for the locale work, recorded here rather than asserted because it is a decision, not a bug:
// toLocaleDigits leaves the DECIMAL SEPARATOR as Latin '.'. Persian and Arabic both have their own
// (U+066B ARABIC DECIMAL SEPARATOR '٫'). Today only BBT renders a decimal, and '.' is what Iranian
// users see. If the separator is ever localized, this is the function that has to do it, and these
// two assertions above are the ones that will fail — deliberately.

// ---------------------------------------------------------------------------
// Jalali <-> Gregorian — validated against ICU, not against itself
// ---------------------------------------------------------------------------

// Intl with a non-default calendar needs full-ICU. Node ships it, but a small-icu build would
// silently format everything as Gregorian and turn this into a test that always fails for the
// wrong reason. Detect that and skip rather than lie.
const icuPersianAvailable = (() => {
  try {
    const p = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', timeZone: 'UTC' })
      .formatToParts(new Date(Date.UTC(2026, 2, 21)));
    return Number(p.find(x => x.type === 'year').value) === 1405;
  } catch { return false; }
})();

test('jalali.g2j: agrees with ICU\'s Persian calendar on every day from 1990 to 2060',
  { skip: icuPersianAvailable ? false : 'this Node build lacks full-ICU Persian calendar support' },
  async () => {
    const { jalali } = await load();
    const fmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn',
      { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    const icu = (y, m, d) => {
      const p = fmt.formatToParts(new Date(Date.UTC(y, m - 1, d)));
      const g = t => Number(p.find(x => x.type === t).value);
      return [g('year'), g('month'), g('day')];
    };

    let compared = 0;
    const mismatches = [];
    for (let t = Date.UTC(1990, 0, 1); t <= Date.UTC(2060, 11, 31); t += 86400000) {
      const D = new Date(t), y = D.getUTCFullYear(), m = D.getUTCMonth() + 1, d = D.getUTCDate();
      compared++;
      const mine = jalali.g2j(y, m, d).join('-');
      const theirs = icu(y, m, d).join('-');
      if (mine !== theirs && mismatches.length < 10) mismatches.push(`${y}-${m}-${d}: ours=${mine} icu=${theirs}`);
    }
    // Guard the guard: a broken loop that compared nothing would otherwise "pass".
    assert.ok(compared > 25000, `expected to compare ~25900 days, compared ${compared}`);
    assert.deepEqual(mismatches, [], 'g2j disagrees with ICU:\n' + mismatches.join('\n'));
  });

test('jalali.j2g: round-trips every day from 1990 to 2060 back to the exact Gregorian date', async () => {
  const { jalali } = await load();
  const failures = [];
  for (let t = Date.UTC(1990, 0, 1); t <= Date.UTC(2060, 11, 31); t += 86400000) {
    const D = new Date(t), y = D.getUTCFullYear(), m = D.getUTCMonth() + 1, d = D.getUTCDate();
    const back = jalali.j2g(...jalali.g2j(y, m, d));
    if (back.join('-') !== [y, m, d].join('-') && failures.length < 10) {
      failures.push(`${y}-${m}-${d} -> ${back.join('-')}`);
    }
  }
  assert.deepEqual(failures, [], 'g2j/j2g are not inverses:\n' + failures.join('\n'));
});

test('jalali: the Nowruz anchors are right', async () => {
  const { jalali } = await load();
  // Nowruz moves between 20 and 21 March, so these pin both the year boundary AND which side of it
  // a given March date falls on — the single most consequential thing this converter gets asked.
  assert.deepEqual(jalali.g2j(2026, 3, 21), [1405, 1, 1]);
  assert.deepEqual(jalali.g2j(2026, 3, 20), [1404, 12, 29]);
  assert.deepEqual(jalali.g2j(2025, 3, 21), [1404, 1, 1]);
  assert.deepEqual(jalali.j2g(1405, 1, 1), [2026, 3, 21]);
});

test('jalali.daysIn: month lengths match the real distance to the next month', async () => {
  const { jalali } = await load();
  // Derived from j2g rather than restating the 31/30/29 table, so this cross-checks daysIn's leap
  // rule (the r=[1,5,9,13,17,22,26,30] cycle) against the converter instead of against itself.
  const bad = [];
  for (let jy = 1360; jy <= 1440; jy++) {
    for (let jm = 1; jm <= 12; jm++) {
      const [gy, gm, gd] = jalali.j2g(jy, jm, 1);
      const nxt = jm === 12 ? jalali.j2g(jy + 1, 1, 1) : jalali.j2g(jy, jm + 1, 1);
      const real = Math.round((Date.UTC(nxt[0], nxt[1] - 1, nxt[2]) - Date.UTC(gy, gm - 1, gd)) / 86400000);
      if (jalali.daysIn(jy, jm) !== real && bad.length < 10) {
        bad.push(`${jy}/${jm}: daysIn=${jalali.daysIn(jy, jm)} actual=${real}`);
      }
    }
  }
  assert.deepEqual(bad, [], 'daysIn disagrees with the converter:\n' + bad.join('\n'));
  // Spot-check the shape so a daysIn() that returned `real` by accident still has to be correct.
  assert.equal(jalali.daysIn(1404, 1), 31);   // first half of the year: 31
  assert.equal(jalali.daysIn(1404, 7), 30);   // second half: 30
  assert.equal(jalali.daysIn(1403, 12), 30);  // Esfand in a leap year
  assert.equal(jalali.daysIn(1404, 12), 29);  // Esfand in a common year
});

// ---------------------------------------------------------------------------
// fmtDate / fmtDayNum — the label formatters
// ---------------------------------------------------------------------------

test('fmtDate: Jalali is the default for any UNRECOGNISED calSystem', async () => {
  const { fmtDate } = await load();
  // Jalali-first: only the literal strings 'gregorian' and 'hijri' branch away, so undefined, null
  // and anything misspelled fall through to Jalali. Pinned so a future refactor to a switch
  // statement cannot quietly make an unknown value render Gregorian.
  //
  // NOTE: 'hijri' used to be in this list as an example of a garbage value, and became a real
  // calendar on 2026-08-24. That is why it is called out here — the next person to add a calendar
  // should expect this test to fail and should move the new name into the recognised set, not
  // delete the assertion.
  for (const cal of ['jalali', undefined, null, 'JALALI', 'gregorain', 'islamic']) {
    assert.equal(fmtDate('2026-03-21', cal), '۱ فروردین', `calSystem=${String(cal)}`);
  }
});

test('fmtDate: Gregorian renders in the active locale, not in Latin/English', async () => {
  const { fmtDate } = await load();
  // Was '21 March' / '1 December' until 2026-08-23 — see the orthogonality test below.
  assert.equal(fmtDate('2026-03-21', 'gregorian'), '۲۱ مارس');
  assert.equal(fmtDate('2026-12-01', 'gregorian'), '۱ دسامبر');
});

test('fmtDate: withYear appends the year in the same numeral system as the day', async () => {
  const { fmtDate } = await load();
  assert.equal(fmtDate('2026-03-21', 'jalali', { withYear: true }), '۱ فروردین ۱۴۰۵');
  assert.equal(fmtDate('2026-03-21', 'gregorian', { withYear: true }), '۲۱ مارس ۲۰۲۶');
  // opts is optional and any falsy withYear means "no year".
  assert.equal(fmtDate('2026-03-21', 'jalali', {}), '۱ فروردین');
});

test('fmtDate: covers all twelve Jalali month names', async () => {
  const { fmtDate, monthNames, jalali } = await load();
  // Walks one date inside each Jalali month via j2g, so a mis-ordered month list is caught.
  const months = monthNames('jalali');
  for (let jm = 1; jm <= 12; jm++) {
    const [gy, gm, gd] = jalali.j2g(1405, jm, 15);
    const iso = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
    assert.equal(fmtDate(iso, 'jalali'), `۱۵ ${months[jm - 1]}`);
  }
});

test('Gregorian names come from Intl, and REGIONAL Arabic variants work', async () => {
  const { monthNames, fmtDate, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    // a deliberate product decision (2026-08-24): default to the يناير set, but let Intl answer when the locale
    // names a region. Both are correct MSA; which one is right is an audience question, and Intl
    // already knows the answer per region so the bundle does not have to pick one for everybody.
    setLocale('ar');
    assert.equal(monthNames('gregorian')[0], 'يناير', 'plain ar -> the Egypt/Gulf/Maghreb set');
    setLocale('ar-EG');
    assert.equal(monthNames('gregorian')[0], 'يناير');
    setLocale('ar-SY');
    assert.equal(monthNames('gregorian')[0], 'كانون الثاني', 'the Levant set');
    assert.equal(fmtDate('2026-03-21', 'gregorian', { withYear: true }), '٢١ آذار ٢٠٢٦',
      'a regional locale must reach the date label, not just the month list');
  } finally { setLocale(original); }
});

test('a region subtag still picks the base language\'s DIGITS and messages', async () => {
  const { toLocaleDigits, setLocale, getLocale } = await load();
  const { t } = await import('../src/i18n.js');
  const original = getLocale();
  try {
    // Digit tables and message bundles are keyed on the base language; only Intl sees the region.
    // Without this, 'ar-SY' would fall through to the Persian digit table.
    // The bundle load is keyed on the base language too — ensureBundle('ar-SY') resolves the `ar`
    // loader, which is half of what this vector is checking now that the bundles are lazy.
    await loadLocale('ar-SY');
    setLocale('ar-SY');
    assert.equal(toLocaleDigits(456), '٤٥٦');
    assert.equal(t('calendar.headline.dueToday'), 'موعد دورتكِ المتوقع اليوم',
      'ar-SY must resolve the ar MESSAGE bundle via baseLanguage(), not fall through to Persian');
  } finally { setLocale(original); }
});

test('setLocale accepts a region subtag but still rejects an unknown language', async () => {
  const { setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    setLocale('ar-SY');
    assert.equal(getLocale(), 'ar-SY', 'the full tag is kept — Intl needs the region');
    setLocale('fa-IR');
    assert.equal(getLocale(), 'fa-IR');
    assert.throws(() => setLocale('de-DE'), /unknown locale/);
    assert.throws(() => setLocale('klingon'), /unknown locale/);
  } finally { setLocale(original); }
});

test('REGRESSION: Intl month names are forced to the GREGORIAN calendar', async () => {
  const { monthNames, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    // ICU's DEFAULT calendar for `fa` is `persian`, so Intl.DateTimeFormat('fa',{month:'long'})
    // returns «دی بهمن اسفند…» — JALALI names where Gregorian ones belong. Dropping
    // calendar:'gregory' would silently relabel every میلادی date with Persian-calendar months.
    setLocale('fa');
    const g = monthNames('gregorian');
    assert.equal(g[0], 'ژانویه');
    assert.ok(!g.includes('فروردین') && !g.includes('دی'),
      'a Jalali month name appeared in the Gregorian list — calendar:"gregory" was dropped');
    // And the two lists must stay different from each other.
    assert.notDeepEqual(g, monthNames('jalali'));
  } finally { setLocale(original); }
});

test('Jalali names are NOT delegated to Intl — they are the app\'s own reviewed copy', async () => {
  const { monthNames, weekdayNames, setLocale, getLocale } = await load();
  const { t } = await import('../src/i18n.js');
  const original = getLocale();
  try {
    setLocale('fa');
    // Pinned because the obvious "simplify" is to route both calendars through Intl. Persian users
    // see these on every screen and they are bundle copy, not a formatting detail.
    assert.deepEqual(monthNames('jalali'), Array.from({ length: 12 }, (_, i) => t(`month.jalali.${i + 1}`)));
    assert.deepEqual(weekdayNames('jalali'), Array.from({ length: 7 }, (_, i) => t(`weekday.jalali.${i}`)));
  } finally { setLocale(original); }
});

test('fmtDayNum: both calendars render in the active locale\'s digits', async () => {
  const { fmtDayNum } = await load();
  // The Gregorian branch returned a bare String(gd) until 2026-08-23, so a Persian user on
  // «میلادی» read a whole month grid in Latin numerals.
  assert.equal(fmtDayNum(21, 1, 'gregorian'), '۲۱');
  assert.equal(fmtDayNum(21, 1, 'jalali'), '۱');
  assert.equal(fmtDayNum(21, 1, undefined), '۱');   // same default-to-Jalali rule as fmtDate
});

// ---------------------------------------------------------------------------
// Module surface
// ---------------------------------------------------------------------------

test('format.js re-exports the date-core helpers its ~20 importers rely on', async () => {
  const F2 = await load();
  // date-core.js owns these (see test/date-core-single-source.test.js); format.js re-exports them
  // so importers did not have to change when they moved. That re-export is load-bearing and
  // nothing else asserts it exists.
  for (const name of ['pad', 'dISO', 'isoTime', 'addISO', 'diff', 'todayISO']) {
    assert.equal(typeof F2[name], 'function', `format.js must re-export ${name}`);
  }
  assert.equal(F2.addISO('2026-03-20', 1), '2026-03-21');
  assert.equal(F2.diff('2026-03-20', '2026-03-21'), 1);
});

test('monthNames/weekdayNames are complete, resolved, and per-calendar', async () => {
  const { monthNames, weekdayNames } = await load();
  // The calendar grid and the date pickers index these directly; a short list renders `undefined`
  // in a header cell, and an unresolved key renders «month.jalali.3» where a month should be.
  for (const cal of ['jalali', 'gregorian']) {
    const months = monthNames(cal), days = weekdayNames(cal);
    assert.equal(months.length, 12, `${cal} months`);
    assert.equal(days.length, 7, `${cal} weekdays`);
    for (const v of [...months, ...days]) {
      assert.ok(v && !v.startsWith('month.') && !v.startsWith('weekday.'), `unresolved key: ${v}`);
    }
  }
  // Per-CALENDAR, not per-language: the Jalali week starts Saturday, the Gregorian week Sunday.
  assert.notDeepEqual(weekdayNames('jalali'), weekdayNames('gregorian'));
  assert.equal(monthNames('jalali')[0], 'فروردین');
  assert.equal(monthNames('gregorian')[0], 'ژانویه');
});

// --- fmtDayHeading (2026-09-28): the day editor's heading line ------------------------------------

test('fmtDayHeading: «امروز» for today, the weekday name for any other day', async () => {
  const { fmtDayHeading } = await load();
  // 2026-09-26 is a Saturday (۴ مهر ۱۴۰۵).
  assert.equal(fmtDayHeading('2026-09-26', '2026-09-26', 'jalali'), 'امروز، ۴ مهر ۱۴۰۵');
  assert.equal(fmtDayHeading('2026-09-26', '2026-09-28', 'jalali'), 'شنبه، ۴ مهر ۱۴۰۵');
  // A future day gets its name too (the editor can't open one, but the helper shouldn't care).
  assert.equal(fmtDayHeading('2026-09-27', '2026-09-26', 'jalali'), 'یکشنبه، ۵ مهر ۱۴۰۵');
  // All seven names, Sunday..Saturday, from a week that starts on a Sunday.
  const names = [];
  for (let d = 20; d <= 26; d++) names.push(fmtDayHeading(`2026-09-${d}`, '2000-01-01', 'jalali').split('،')[0]);
  assert.deepEqual(names, ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']);
});

test('fmtDayHeading: the weekday comes from the day, not the calendar system', async () => {
  const { fmtDayHeading } = await load();
  assert.equal(fmtDayHeading('2026-09-26', '2000-01-01', 'gregorian'), 'شنبه، ۲۶ سپتامبر ۲۰۲۶');
});

test('fmtDayHeading: each locale uses its own template and names', async () => {
  const { fmtDayHeading, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    await loadLocale('en');
    setLocale('en');
    assert.equal(fmtDayHeading('2026-09-26', '2026-09-26', 'gregorian'), 'Today, 26 September 2026');
    assert.equal(fmtDayHeading('2026-09-26', '2000-01-01', 'gregorian'), 'Saturday, 26 September 2026');
  } finally {
    setLocale(original);
  }
});
