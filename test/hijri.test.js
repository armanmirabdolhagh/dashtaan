// src/hijri.js — the umm al-Qura Hijri calendar, validated against ICU.
//
// Unlike the Jalali converter, this one does not compute anything: it reads the answer from
// `Intl`. So these tests are less "is the arithmetic right" and more "are we asking ICU the right
// question, and does the inverse we built on top of it actually invert".
//
// WHY UMM AL-QURA SPECIFICALLY (a deliberate product decision, 2026-08-24). The Hijri calendar has several
// reference implementations that disagree by a day or more: `islamic-umalqura` is the civil
// standard in Saudi Arabia and the Gulf and what phones there display, while `islamic-civil` and
// `islamic-tbla` are tabular approximations. Picking the wrong one produces dates that look
// plausible and are wrong, which is the worst failure mode for a calendar.
//
// Negative controls, verified before committing:
//   - switching the formatter to 'islamic-civil'      -> the ICU-agreement test fails
//   - dropping the year check from isAvailable()      -> the "detects a fake" test fails
//   - returning 29 unconditionally from daysIn()      -> the month-length test fails

const test = require('node:test');
const assert = require('node:assert/strict');

let H, F;
const load = async () => {
  H ??= await import('../src/hijri.js');
  F ??= await import('../src/format.js');
  return { ...H, F };
};

// Node ships full ICU, but a small-ICU build would make every test here meaningless rather than
// failing honestly — so detect that and skip, the same posture as format.test.js's Persian oracle.
const icuHijriAvailable = (() => {
  try {
    const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', timeZone: 'UTC' })
      .formatToParts(new Date(Date.UTC(2026, 7, 24)));
    return Math.abs(Number(p.find(x => x.type === 'year').value) - 1448) <= 1;
  } catch { return false; }
})();
const skip = icuHijriAvailable ? false : 'this Node build lacks the islamic-umalqura calendar';

test('isAvailable(): true on a full-ICU build', { skip }, async () => {
  const { isAvailable } = await load();
  assert.equal(isAvailable(), true);
});

test('g2h agrees with ICU on every day from 2000 to 2050', { skip }, async () => {
  const { g2h } = await load();
  const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',
    { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const icu = d => {
    const p = fmt.formatToParts(d);
    const g = t => Number(p.find(x => x.type === t).value);
    return [g('year'), g('month'), g('day')].join('-');
  };
  let compared = 0;
  const bad = [];
  for (let t = Date.UTC(2000, 0, 1); t <= Date.UTC(2050, 11, 31); t += 86400000) {
    const d = new Date(t);
    compared++;
    const mine = g2h(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (!mine || mine.join('-') !== icu(d)) {
      if (bad.length < 10) bad.push(`${d.toISOString().slice(0, 10)}: ours=${mine} icu=${icu(d)}`);
    }
  }
  // Guard the guard — a loop that compared nothing would otherwise pass.
  assert.ok(compared > 18000, `expected ~18,600 days, compared ${compared}`);
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('h2g inverts g2h exactly, across the same span', { skip }, async () => {
  const { g2h, h2g } = await load();
  // h2g is the piece we actually built: ICU formats one way only, so the inverse estimates from
  // the mean Hijri year and then walks. This is the test that the walk always converges.
  const bad = [];
  for (let t = Date.UTC(2000, 0, 1); t <= Date.UTC(2050, 11, 31); t += 86400000) {
    const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
    const back = h2g(...(g2h(y, m, dd) || []));
    if (!back || back.join('-') !== [y, m, dd].join('-')) {
      if (bad.length < 10) bad.push(`${y}-${m}-${dd} -> ${back}`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('a known anchor: 2026-08-24 is 11 Rabiʻ I 1448', { skip }, async () => {
  const { g2h, h2g } = await load();
  assert.deepEqual(g2h(2026, 8, 24), [1448, 3, 11]);
  assert.deepEqual(h2g(1448, 3, 11), [2026, 8, 24]);
});

test('daysIn(): months are 29 or 30 days, and the lengths are IRREGULAR', { skip }, async () => {
  const { daysIn } = await load();
  const lengths = [];
  for (let hy = 1440; hy <= 1460; hy++) {
    for (let hm = 1; hm <= 12; hm++) {
      const n = daysIn(hy, hm);
      assert.ok(n === 29 || n === 30, `daysIn(${hy},${hm}) = ${n}`);
      lengths.push(n);
    }
  }
  // The point of reading the table rather than computing it: umm al-Qura month lengths do NOT
  // alternate 30/29 the way a tabular Hijri calendar does. If this ever fails, something has
  // started approximating instead of asking ICU.
  const alternating = lengths.every((n, i) => n === (i % 2 === 0 ? 30 : 29));
  assert.ok(!alternating, 'month lengths alternate perfectly — that is a tabular calendar, not umm al-Qura');
});

test('every function returns null when the calendar is unavailable', async () => {
  // Simulates a small-ICU Android WebView, which is a real part of this app's audience. The
  // contract is null, never a wrong date: callers treat null as "do not offer this calendar".
  const { _resetAvailability } = await load();
  const RealDTF = Intl.DateTimeFormat;
  try {
    Intl.DateTimeFormat = function () { throw new RangeError('unsupported calendar'); };
    _resetAvailability();
    const fresh = await import(`../src/hijri.js?nocache=${Date.now()}`);
    assert.equal(fresh.isAvailable(), false);
    assert.equal(fresh.g2h(2026, 8, 24), null);
    assert.equal(fresh.h2g(1448, 3, 11), null);
    assert.equal(fresh.daysIn(1448, 3), null);
  } finally {
    Intl.DateTimeFormat = RealDTF;
    _resetAvailability();
  }
});

test('isAvailable() detects a build that silently formats GREGORIAN instead', async () => {
  // The nastiest failure mode: an engine that does not know islamic-umalqura may fall back to the
  // Gregorian calendar rather than throwing, so a naive probe sees a number and says "works" while
  // showing 2026 as a Hijri year. The probe checks the VALUE, not just that a value came back.
  const { _resetAvailability } = await load();
  const RealDTF = Intl.DateTimeFormat;
  try {
    Intl.DateTimeFormat = function () {
      return { formatToParts: () => [{ type: 'year', value: '2026' }, { type: 'month', value: '8' }, { type: 'day', value: '24' }] };
    };
    _resetAvailability();
    const fresh = await import(`../src/hijri.js?nocache=${Date.now()}b`);
    assert.equal(fresh.isAvailable(), false, 'a Gregorian year passed as a Hijri one must be rejected');
  } finally {
    Intl.DateTimeFormat = RealDTF;
    _resetAvailability();
  }
});

// ---------------------------------------------------------------------------
// Integration with the shared date formatter
// ---------------------------------------------------------------------------

test('fmtDate/monthNames render Hijri in the active locale', { skip }, async () => {
  const { F: fmt } = await load();
  const original = fmt.getLocale();
  try {
    fmt.setLocale('ar');
    assert.equal(fmt.fmtDate('2026-08-24', 'hijri', { withYear: true }), '١١ ربيع الأول ١٤٤٨');
    fmt.setLocale('fa');
    assert.match(fmt.fmtDate('2026-08-24', 'hijri', { withYear: true }), /^۱۱ .+ ۱۴۴۸$/);
    fmt.setLocale('en');
    assert.match(fmt.fmtDate('2026-08-24', 'hijri'), /^11 /);
    assert.equal(fmt.monthNames('hijri').length, 12);
    assert.equal(fmt.weekdayNames('hijri').length, 7);
  } finally { fmt.setLocale(original); }
});

test('the other two calendars are untouched by the Hijri addition', { skip }, async () => {
  const { F: fmt } = await load();
  const original = fmt.getLocale();
  try {
    fmt.setLocale('fa');
    assert.equal(fmt.fmtDate('2026-08-24', 'jalali', { withYear: true }), '۲ شهریور ۱۴۰۵');
    assert.equal(fmt.fmtDate('2026-08-24', 'gregorian', { withYear: true }), '۲۴ اوت ۲۰۲۶');
    // The default (anything that is not 'gregorian' or 'hijri') must still be Jalali.
    assert.equal(fmt.fmtDate('2026-08-24', undefined, { withYear: true }), '۲ شهریور ۱۴۰۵');
  } finally { fmt.setLocale(original); }
});

test('fmtDayNum takes an optional Hijri day, and 3-argument callers still work', { skip }, async () => {
  const { F: fmt } = await load();
  const original = fmt.getLocale();
  try {
    fmt.setLocale('fa');
    assert.equal(fmt.fmtDayNum(24, 2, 'hijri', 11), '۱۱');
    // A grid that has not been taught Hijri keeps showing the Gregorian number rather than
    // silently showing the Jalali one, which would be wrong AND look right.
    assert.equal(fmt.fmtDayNum(24, 2, 'hijri'), '۲۴');
  } finally { fmt.setLocale(original); }
});
