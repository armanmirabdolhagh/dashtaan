// Fuzz / robustness tests for importers.js
//
// These parsers handle untrusted, user-supplied foreign-app export files. The
// invariant documented in importers.js's header:
//
//   "days entries are NOT run through engine.js's sanitizeEntry/sanitizeDays here
//    — the caller (DataTab.jsx import flow) does that, same as it does for a
//    native Dashtan backup file, so a bug in a parser can never smuggle an
//    invalid shape past the one sanitizer the rest of the app already trusts."
//
// What we test:
//   1. Every case MUST NOT throw — parser must handle any input without an
//      uncaught exception reaching the caller.
//   2. Return shape must always be { days: object, report: object } — never
//      undefined, null, or a plain throw.
//   3. sanitizeDays(result.days) must not throw and must return a plain object.
//   4. report fields must be numeric/array (never undefined) — caller renders them.
//
// One test per named malformed scenario (not a loop), so a failure is
// immediately identifiable by name.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { loadEngine } = require('./extract-engine.js');

const { IMPORTERS, parseMyCalendar } = require(path.join(__dirname, '..', 'src', 'importers.js'));
const { sanitizeDays } = loadEngine();

// ─── helpers ────────────────────────────────────────────────────────────────

// Assert the two invariants that must hold for every parse result:
//   • no throw (checked by the test structure — if we got here, it didn't throw)
//   • correct shape
//   • sanitizeDays survives without throwing
function assertSafe(result, label) {
  assert.ok(result !== null && result !== undefined, `${label}: result must not be null/undefined`);
  assert.equal(typeof result, 'object', `${label}: result must be an object`);
  assert.ok('days' in result, `${label}: result must have a .days property`);
  assert.ok('report' in result, `${label}: result must have a .report property`);
  assert.equal(typeof result.days, 'object', `${label}: .days must be an object`);
  assert.equal(typeof result.report, 'object', `${label}: .report must be an object`);

  // report fields the UI renders — must be present and numeric/array
  assert.equal(typeof result.report.periodsCount, 'number', `${label}: report.periodsCount must be a number`);
  assert.equal(typeof result.report.daysWithSymptoms, 'number', `${label}: report.daysWithSymptoms must be a number`);
  assert.equal(typeof result.report.weightSkipped, 'number', `${label}: report.weightSkipped must be a number`);
  assert.equal(typeof result.report.malformedLines, 'number', `${label}: report.malformedLines must be a number`);
  assert.ok(Array.isArray(result.report.unmapped), `${label}: report.unmapped must be an array`);

  // Every entry in .days must survive sanitizeDays without throwing
  const sanitized = sanitizeDays(result.days);
  assert.equal(typeof sanitized, 'object', `${label}: sanitizeDays output must be an object`);
  // sanitized keys must still be ISO dates
  for (const k of Object.keys(sanitized)) {
    assert.match(k, /^\d{4}-\d{2}-\d{2}$/, `${label}: sanitized key ${k} must be an ISO date`);
  }
}

// ─── IMPORTERS registry ──────────────────────────────────────────────────────

test('IMPORTERS registry: array with at least one entry, each has id/label/parse', () => {
  assert.ok(Array.isArray(IMPORTERS), 'IMPORTERS must be an array');
  assert.ok(IMPORTERS.length >= 1, 'IMPORTERS must have at least one entry');
  for (const imp of IMPORTERS) {
    assert.equal(typeof imp.id, 'string', `importer id must be a string`);
    assert.equal(typeof imp.label, 'string', `importer label must be a string`);
    assert.equal(typeof imp.parse, 'function', `importer parse must be a function`);
  }
});

test('IMPORTERS registry: all registered parsers handle empty string without throwing', () => {
  for (const imp of IMPORTERS) {
    const result = imp.parse('');
    assertSafe(result, `${imp.id} empty string`);
    assert.equal(result.report.periodsCount, 0);
  }
});

// ─── parseMyCalendar: null / undefined / non-string inputs ──────────────────

test('parseMyCalendar: null input', () => {
  const r = parseMyCalendar(null);
  assertSafe(r, 'null');
  assert.equal(r.report.periodsCount, 0);
});

test('parseMyCalendar: undefined input', () => {
  const r = parseMyCalendar(undefined);
  assertSafe(r, 'undefined');
});

test('parseMyCalendar: number input', () => {
  assertSafe(parseMyCalendar(42), 'number 42');
  assertSafe(parseMyCalendar(NaN), 'NaN');
  assertSafe(parseMyCalendar(Infinity), 'Infinity');
});

test('parseMyCalendar: object input', () => {
  assertSafe(parseMyCalendar({}), 'empty object');
  assertSafe(parseMyCalendar({ foo: 'bar' }), 'plain object');
});

test('parseMyCalendar: array input', () => {
  assertSafe(parseMyCalendar([]), 'empty array');
  assertSafe(parseMyCalendar(['1\tFeb 9, 2026\tPeriod Starts']), 'array of lines');
});

test('parseMyCalendar: boolean inputs', () => {
  assertSafe(parseMyCalendar(true), 'true');
  assertSafe(parseMyCalendar(false), 'false');
});

// ─── Empty / whitespace-only content ────────────────────────────────────────

test('parseMyCalendar: empty string', () => {
  const r = parseMyCalendar('');
  assertSafe(r, 'empty string');
  assert.equal(r.report.periodsCount, 0);
  assert.deepEqual(r.days, {});
});

test('parseMyCalendar: only newlines', () => {
  assertSafe(parseMyCalendar('\n\n\n'), 'only newlines');
});

test('parseMyCalendar: only whitespace', () => {
  assertSafe(parseMyCalendar('   \t   \n  \r\n  '), 'only whitespace');
});

test('parseMyCalendar: single tab character', () => {
  assertSafe(parseMyCalendar('\t'), 'single tab');
});

// ─── Date parsing edge cases ─────────────────────────────────────────────────

test('parseMyCalendar: malformed date in two-column format', () => {
  // col0=date, col1=event — date is garbage
  const input = 'not-a-date\tPeriod Starts\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'malformed date two-col');
  assert.equal(r.report.periodsCount, 0);
});

test('parseMyCalendar: malformed date in three-column format', () => {
  const input = '1\tnot-a-date\tPeriod Starts\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'malformed date three-col');
  assert.equal(r.report.periodsCount, 0);
});

test('parseMyCalendar: month name not in map', () => {
  const input = 'Xyz 5, 2026\tPeriod Starts\n';
  assertSafe(parseMyCalendar(input), 'unknown month');
});

test('parseMyCalendar: day out of calendar range (0)', () => {
  const input = 'Feb 0, 2026\tPeriod Starts\n';
  assertSafe(parseMyCalendar(input), 'day=0');
});

test('parseMyCalendar: day out of calendar range (32)', () => {
  const input = 'Feb 32, 2026\tPeriod Starts\n';
  assertSafe(parseMyCalendar(input), 'day=32');
});

test('parseMyCalendar: year with extra digits', () => {
  const input = 'Feb 9, 20261\tPeriod Starts\n';
  // regex requires exactly 4 digits — should be treated as malformed
  assertSafe(parseMyCalendar(input), 'year 5 digits');
});

// ─── Period Start/End pairing edge cases ────────────────────────────────────

test('parseMyCalendar: Period End with no preceding Period Start (orphan end)', () => {
  const input = 'Feb 14, 2026\tPeriod Ends\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'orphan end');
  assert.equal(r.report.periodsCount, 0);
  assert.equal(r.report.orphanEnds, 1);
});

test('parseMyCalendar: Period Start with no following Period End (unterminated)', () => {
  const input = 'Feb 9, 2026\tPeriod Starts\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'unterminated start');
  // 2026-11-14: the last Start with no End is an export taken mid-period. Its start day is kept (it
  // was dropped, losing her current cycle); the length is not invented.
  assert.equal(r.report.periodsCount, 1);
  assert.deepEqual(Object.keys(r.days), ['2026-02-09']);
});

test('parseMyCalendar: Period End date before Period Start date (inverted range)', () => {
  // Input has Start=Feb14, End=Feb9. The parser sorts events chronologically before
  // pairing, so after sorting: End(Feb9) comes first → orphan end (no open start),
  // Start(Feb14) comes second → unterminated (no following end).
  // Result: periodsCount=0, orphanEnds=1, no flow entries written.
  const input =
    'Feb 14, 2026\tPeriod Starts\n' +
    'Feb 9, 2026\tPeriod Ends\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'inverted range');
  assert.equal(r.report.orphanEnds, 1, 'the Feb9 End becomes an orphan after sort');
  assert.ok(!('2026-02-09' in r.days), 'orphan end → no flow entry');
  // 2026-11-14: the Feb14 Start is now the last unterminated Start, so its day is kept (one day only).
  assert.equal(r.report.periodsCount, 1);
  assert.deepEqual(r.days['2026-02-14'], { flow: 'medium' });
});

test('parseMyCalendar: two Period Starts in a row before one End', () => {
  // Second Start overrides the first — the comment in the source says so.
  const input =
    'Feb 1, 2026\tPeriod Starts\n' +
    'Feb 3, 2026\tPeriod Starts\n' +
    'Feb 5, 2026\tPeriod Ends\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'two starts one end');
  assert.equal(r.report.periodsCount, 1);
  // Range should be Feb 3–5 (second start wins), not Feb 1
  assert.ok('2026-02-03' in r.days);
  assert.ok('2026-02-05' in r.days);
  assert.ok(!('2026-02-01' in r.days), 'first (overridden) start date must not have flow');
});

test('parseMyCalendar: valid period followed immediately by another period (adjacent)', () => {
  const input =
    'Feb 1, 2026\tPeriod Starts\n' +
    'Feb 5, 2026\tPeriod Ends\n' +
    'Mar 1, 2026\tPeriod Starts\n' +
    'Mar 5, 2026\tPeriod Ends\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'two consecutive periods');
  assert.equal(r.report.periodsCount, 2);
});

test('parseMyCalendar: single-day period (start === end)', () => {
  const input =
    'Feb 9, 2026\tPeriod Starts\n' +
    'Feb 9, 2026\tPeriod Ends\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'single-day period');
  assert.equal(r.report.periodsCount, 1);
  assert.ok('2026-02-09' in r.days);
  assert.equal(r.days['2026-02-09'].flow, 'medium');
});

// ─── Temperature edge cases ──────────────────────────────────────────────────

test('parseMyCalendar: Celsius temperature in valid BBT range', () => {
  const input = 'Feb 9, 2026\tTemperature: 36.5 ℃\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'valid celsius bbt');
  assert.ok('2026-02-09' in r.days);
  assert.ok(Math.abs(r.days['2026-02-09'].bbt - 36.5) < 0.01);
});

test('parseMyCalendar: Fahrenheit temperature converts correctly', () => {
  // 97.7°F = 36.5°C
  const input = 'Feb 9, 2026\tTemperature: 97.7 ℉\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'fahrenheit converts');
  assert.ok('2026-02-09' in r.days);
  assert.ok(Math.abs(r.days['2026-02-09'].bbt - 36.5) < 0.01);
});

test('parseMyCalendar: temperature out of range (too low celsius) goes to unmapped', () => {
  const input = 'Feb 9, 2026\tTemperature: 29.0 ℃\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'temp too low');
  // entry should not have bbt
  assert.ok(!('2026-02-09' in r.days) || !('bbt' in (r.days['2026-02-09'] || {})));
  // but it must appear in unmapped, not silently swallowed
  assert.ok(r.report.unmapped.some(u => u.token.startsWith('Temperature:')));
});

test('parseMyCalendar: temperature out of range (too high celsius) goes to unmapped', () => {
  const input = 'Feb 9, 2026\tTemperature: 46.0 ℃\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'temp too high');
  assert.ok(r.report.unmapped.some(u => u.token.startsWith('Temperature:')));
});

test('parseMyCalendar: Fahrenheit that converts to out-of-range celsius goes to unmapped', () => {
  // 212°F = 100°C — obviously not a BBT
  const input = 'Feb 9, 2026\tTemperature: 212 ℉\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'fahrenheit out of range');
  assert.ok(r.report.unmapped.some(u => u.token.startsWith('Temperature:')));
});

test('parseMyCalendar: temperature with no unit (defaults to Celsius)', () => {
  const input = 'Feb 9, 2026\tTemperature: 36.6\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'temp no unit');
  // Should be treated as Celsius and accepted
  assert.ok('2026-02-09' in r.days);
  assert.ok(Math.abs(r.days['2026-02-09'].bbt - 36.6) < 0.01);
});

test('parseMyCalendar: temperature with NaN value', () => {
  const input = 'Feb 9, 2026\tTemperature: notanumber ℃\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'temp NaN');
  // NaN rounds to NaN, 30<=NaN is false — must go to unmapped or be ignored
  // Either way, bbt must not be NaN in any day entry
  for (const entry of Object.values(r.days)) {
    if ('bbt' in entry) assert.ok(!isNaN(entry.bbt), 'bbt must never be NaN');
  }
});

test('parseMyCalendar: temperature with Infinity value', () => {
  const input = 'Feb 9, 2026\tTemperature: Infinity ℃\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'temp Infinity');
  for (const entry of Object.values(r.days)) {
    if ('bbt' in entry) assert.ok(isFinite(entry.bbt), 'bbt must never be Infinity');
  }
});

// ─── Weight ──────────────────────────────────────────────────────────────────

test('parseMyCalendar: weight entry increments weightSkipped (not written to days)', () => {
  const input = 'Feb 9, 2026\tWeight: 60.5 kg\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'weight kg');
  assert.equal(r.report.weightSkipped, 1);
  // Must not appear anywhere in days
  for (const entry of Object.values(r.days)) {
    assert.ok(!('weight' in entry), 'weight must not be written to any day entry');
  }
});

test('parseMyCalendar: weight in lb still skipped (not converted or stored)', () => {
  const input = 'Feb 9, 2026\tWeight: 130 lb\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'weight lb');
  assert.equal(r.report.weightSkipped, 1);
});

// ─── Symptoms ────────────────────────────────────────────────────────────────

test('parseMyCalendar: known symptom is mapped, unknown goes to notes+unmapped', () => {
  const input = 'Feb 9, 2026\tSymptoms: +Acne,UnknownSymptom123\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'symptom mixed known/unknown');
  const entry = r.days['2026-02-09'];
  assert.ok(entry, 'day entry must exist');
  assert.ok(entry.symptoms && entry.symptoms.includes('acne'), 'known symptom must be mapped');
  // Unknown must surface in unmapped
  assert.ok(r.report.unmapped.some(u => u.token.toLowerCase() === 'unknownsymptom123'),
    'unknown symptom must appear in report.unmapped');
  // And also be appended to notes
  assert.ok(typeof entry.notes === 'string' && entry.notes.length > 0,
    'unknown symptom must be added to notes');
});

test('parseMyCalendar: all known symptoms are mapped (regression: none falls through)', () => {
  // Build a Symptoms: line with every key in MYCAL_SYMPTOM_MAP
  const knownKeys = [
    'Acne','Pelvic pain','Abdominal cramps','Cramps','Muscle pain','Headache',
    'Backache','Backaches','Back pain','Low back pain','Bloating','Nausea',
    'Fatigue','Tender breasts','Breast tenderness','Breast sensitivity',
    'Sore breasts','Insomnia','Food cravings','Cravings','Dizziness',
    'Ovulation pain','Hot flashes',
  ];
  const input = `Feb 9, 2026\tSymptoms: ${knownKeys.join(',')}\n`;
  const r = parseMyCalendar(input);
  assertSafe(r, 'all known symptoms');
  // None should appear in unmapped
  const unmappedTokens = r.report.unmapped.map(u => u.token.toLowerCase());
  for (const k of knownKeys) {
    assert.ok(!unmappedTokens.includes(k.toLowerCase()), `"${k}" must not be unmapped`);
  }
});

test('parseMyCalendar: Flow in Symptoms: sets flow tier (not treated as unmapped)', () => {
  const input = 'Feb 9, 2026\tSymptoms: ++Flow\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'flow in symptoms');
  assert.equal(r.days['2026-02-09']?.flow, 'medium', 'severity 2 → medium flow tier');
  assert.ok(!r.report.unmapped.some(u => u.token.toLowerCase() === 'flow'));
});

test('parseMyCalendar: Spotting in Symptoms: sets spotting tier', () => {
  const input = 'Feb 9, 2026\tSymptoms: +++Spotting\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'spotting in symptoms');
  assert.equal(r.days['2026-02-09']?.flow, 'spotting',
    'Spotting key must always produce spotting tier regardless of severity prefix');
});

test('parseMyCalendar: Flow inside a period range wins over medium default', () => {
  const input =
    'Feb 5, 2026\tPeriod Starts\n' +
    'Feb 9, 2026\tPeriod Ends\n' +
    'Feb 7, 2026\tSymptoms: +++Flow\n'; // heavy flow on day in middle
  const r = parseMyCalendar(input);
  assertSafe(r, 'flow wins over range default');
  assert.equal(r.days['2026-02-07']?.flow, 'heavy',
    'explicit flow tier must override the range medium default');
  assert.equal(r.days['2026-02-05']?.flow, 'medium', 'other days in range keep medium');
});

test('parseMyCalendar: Symptoms with empty raw part (no items)', () => {
  const input = 'Feb 9, 2026\tSymptoms:\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'symptoms empty body');
  // No crash; no unmapped entries needed; day entry may or may not exist
});

test('parseMyCalendar: Symptoms with only semicolons', () => {
  const input = 'Feb 9, 2026\tSymptoms: ;;;\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'symptoms only semicolons');
});

test('parseMyCalendar: Symptoms with severity prefix only (no items after)', () => {
  const input = 'Feb 9, 2026\tSymptoms: +++;++;\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'severity prefix no items');
});

test('parseMyCalendar: Symptoms with severity > 3 plusses (capped at 3)', () => {
  const input = 'Feb 9, 2026\tSymptoms: +++++Acne\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'severity > 3 plusses');
  const entry = r.days['2026-02-09'];
  if (entry?.sympLevels?.acne !== undefined) {
    assert.ok(entry.sympLevels.acne <= 3, 'sympLevels must be capped at 3');
  }
});

// ─── Moods ───────────────────────────────────────────────────────────────────

test('parseMyCalendar: known mood maps correctly', () => {
  const input = 'Feb 9, 2026\tMoods: Angry\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'known mood');
  assert.ok(r.days['2026-02-09']?.symptoms?.includes('irritability'));
});

test('parseMyCalendar: unmapped mood goes to unmapped list', () => {
  const input = 'Feb 9, 2026\tMoods: Horny\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'unmapped mood');
  assert.ok(r.report.unmapped.some(u => u.token.toLowerCase() === 'horny'));
});

// ─── Notes ───────────────────────────────────────────────────────────────────

test('parseMyCalendar: Note is preserved verbatim in day entry', () => {
  const input = 'Feb 9, 2026\tNote: feeling better\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'simple note');
  assert.ok(r.days['2026-02-09']?.notes?.includes('feeling better'));
});

test('parseMyCalendar: multi-line Note: continuation lines appended (not malformed)', () => {
  // Continuation lines have no tab and no date prefix
  const input =
    'Feb 9, 2026\tNote: first line\n' +
    'continuation text\n' +
    'more continuation\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'multi-line note');
  // No crash and continuation must not count as malformed lines — it's a note continuation
  const entry = r.days['2026-02-09'];
  assert.ok(entry?.notes?.includes('first line'), 'first note line must be present');
  assert.ok(entry?.notes?.includes('continuation text'), 'continuation must be appended');
  assert.ok(entry?.notes?.includes('more continuation'), 'second continuation must be appended');
});

test('parseMyCalendar: Note truncation: notes longer than 2000 chars survive sanitizeDays', () => {
  const longNote = 'x'.repeat(5000);
  const input = `Feb 9, 2026\tNote: ${longNote}\n`;
  const r = parseMyCalendar(input);
  assertSafe(r, 'long note survives sanitize');
  // sanitizeDays slices notes to 2000; the test just checks no crash and valid shape
  const sanitized = sanitizeDays(r.days);
  if ('2026-02-09' in sanitized && 'notes' in sanitized['2026-02-09']) {
    assert.ok(sanitized['2026-02-09'].notes.length <= 2000, 'sanitized note must be <= 2000 chars');
  }
});

test('parseMyCalendar: Note with empty body (just whitespace) is not added', () => {
  const input = 'Feb 9, 2026\tNote:   \n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'empty note body');
  // Day may not exist at all, or exist without notes
  const entry = r.days['2026-02-09'];
  if (entry) {
    assert.ok(!('notes' in entry) || entry.notes.length > 0,
      'empty notes must not be written as empty string');
  }
});

// ─── Intercourse ─────────────────────────────────────────────────────────────

test('parseMyCalendar: Intercourse with condom → protected:true', () => {
  const input = 'Feb 9, 2026\tIntercourse with condom\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'intercourse with condom');
  assert.deepEqual(r.days['2026-02-09']?.sex, { happened: true, protected: true });
});

test('parseMyCalendar: Intercourse without condom → protected:false', () => {
  const input = 'Feb 9, 2026\tIntercourse without condom\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'intercourse without condom');
  assert.deepEqual(r.days['2026-02-09']?.sex, { happened: true, protected: false });
});

test('parseMyCalendar: Intercourse with no qualifier → protected:null', () => {
  const input = 'Feb 9, 2026\tIntercourse\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'intercourse no qualifier');
  assert.deepEqual(r.days['2026-02-09']?.sex, { happened: true, protected: null });
});

test('parseMyCalendar: sex entry survives sanitizeDays with correct shape', () => {
  const input = 'Feb 9, 2026\tIntercourse with condom\n';
  const r = parseMyCalendar(input);
  const sanitized = sanitizeDays(r.days);
  const entry = sanitized['2026-02-09'];
  assert.ok(entry, 'sex entry must survive sanitizeDays');
  assert.equal(entry.sex.happened, true);
  assert.equal(entry.sex.protected, true);
});

// ─── Medicine ────────────────────────────────────────────────────────────────

test('parseMyCalendar: Medicine: line goes to notes (not a structured field)', () => {
  const input = 'Feb 9, 2026\tMedicine: Ibuprofen, Vitamin D\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'medicine line');
  const entry = r.days['2026-02-09'];
  assert.ok(entry, 'day entry must exist');
  assert.ok(typeof entry.notes === 'string', 'medicine must be in notes');
  assert.ok(entry.notes.includes('Ibuprofen'), 'ibuprofen must be in notes');
  assert.ok(!('medicine' in entry), 'medicine must not be a structured field');
});

test('parseMyCalendar: Medicine: with empty body does not create empty notes', () => {
  const input = 'Feb 9, 2026\tMedicine:\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'medicine empty body');
  // No crash; note should not be created for an empty list
  const entry = r.days['2026-02-09'];
  if (entry && 'notes' in entry) {
    assert.ok(entry.notes.length > 0, 'notes must not be empty string');
  }
});

// ─── Unknown event types ──────────────────────────────────────────────────────

test('parseMyCalendar: completely unknown event type goes to unmapped', () => {
  const input = 'Feb 9, 2026\tSomeNewFeature: somevalue\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'unknown event type');
  assert.ok(r.report.unmapped.length >= 1, 'unknown event must produce an unmapped entry');
});

test('parseMyCalendar: line with no tab at all (no event column)', () => {
  // A line with no tab that is also not a continuation goes to malformedLines
  const input = 'just a bare string with no tabs at all\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'line no tab');
  // If current is null (no prior record), this increments malformedLines
  assert.equal(r.report.malformedLines, 1);
});

// ─── Date collisions on a single day ─────────────────────────────────────────

test('parseMyCalendar: multiple events on same day merge into one entry', () => {
  const input =
    'Feb 9, 2026\tSymptoms: +Acne\n' +
    'Feb 9, 2026\tNote: test note\n' +
    'Feb 9, 2026\tMoods: Sad\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'multiple events same day');
  const entry = r.days['2026-02-09'];
  assert.ok(entry, 'day entry must exist');
  assert.ok(entry.symptoms?.includes('acne'), 'symptom must be merged');
  assert.ok(entry.notes?.includes('test note'), 'note must be merged');
  assert.ok(entry.symptoms?.includes('depression'), 'mood must be merged');
});

test('parseMyCalendar: duplicate symptom on same day (added twice) is deduped', () => {
  const input =
    'Feb 9, 2026\tSymptoms: +Acne\n' +
    'Feb 9, 2026\tSymptoms: ++Acne\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'duplicate symptom');
  const entry = r.days['2026-02-09'];
  const acneCount = (entry?.symptoms || []).filter(s => s === 'acne').length;
  assert.equal(acneCount, 1, 'acne must appear exactly once even if logged twice');
});

// ─── sanitizeDays interaction: nothing corrupt can reach the vault ────────────

test('parseMyCalendar: output with valid period + symptoms survives sanitizeDays intact', () => {
  const input =
    'Feb 5, 2026\tPeriod Starts\n' +
    'Feb 9, 2026\tPeriod Ends\n' +
    'Feb 7, 2026\tSymptoms: ++Cramps\n' +
    'Feb 7, 2026\tTemperature: 36.7 ℃\n' +
    'Feb 8, 2026\tMoods: Irritable\n' +
    'Feb 8, 2026\tNote: rough day\n';
  const r = parseMyCalendar(input);
  assertSafe(r, 'full realistic input');
  assert.equal(r.report.periodsCount, 1);
  const sanitized = sanitizeDays(r.days);
  // Period days must survive
  assert.ok('2026-02-05' in sanitized, 'period start must survive sanitize');
  assert.ok('2026-02-09' in sanitized, 'period end must survive sanitize');
  // Symptom day
  assert.ok(sanitized['2026-02-07']?.symptoms?.includes('cramps'), 'cramps must survive');
  assert.ok(Math.abs((sanitized['2026-02-07']?.bbt || 0) - 36.7) < 0.01, 'bbt must survive');
});

test('parseMyCalendar: sanitizeDays drops days with ISO date key ∉ yyyy-mm-dd regex', () => {
  // Parser only ever writes valid ISO keys, so this tests the sanitizer's own guard
  // doesn't choke on anything the parser could theoretically emit.
  const r = parseMyCalendar('Feb 9, 2026\tSymptoms: +Acne\n');
  // Manually inject a bad key to confirm sanitizeDays drops it (not a parser bug — testing
  // the defense-in-depth claim in importers.js's header comment)
  r.days['not-a-date'] = { flow: 'medium' };
  r.days['2026-13-01'] = { flow: 'medium' }; // month 13 — technically passes the regex
  const sanitized = sanitizeDays(r.days);
  assert.ok(!('not-a-date' in sanitized), 'non-ISO key must be dropped by sanitizeDays');
});

test('parseMyCalendar: sympLevels values outside [1,3] are dropped by sanitizeDays', () => {
  const input = 'Feb 9, 2026\tSymptoms: +Acne\n';
  const r = parseMyCalendar(input);
  // Manually corrupt a sympLevel (parser wouldn't do this, but confirm sanitizer handles it)
  if (r.days['2026-02-09']) {
    r.days['2026-02-09'].sympLevels = { acne: 99 };
  }
  const sanitized = sanitizeDays(r.days);
  // sanitizeEntry drops sympLevels with value > 3
  const level = sanitized['2026-02-09']?.sympLevels?.acne;
  assert.ok(level === undefined, 'out-of-range sympLevel must be dropped by sanitizeDays');
});

// ─── Stress / performance ────────────────────────────────────────────────────

test('parseMyCalendar: 10 years of daily entries does not throw or hang', () => {
  // Generate 10 * 365 = 3650 lines (rough, month/day not perfectly accurate but good enough
  // for a non-date-sensitive stress test)
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const lines = [];
  for (let y = 2015; y <= 2024; y++) {
    for (let m = 0; m < 12; m++) {
      for (let d = 1; d <= 28; d++) {
        lines.push(`${months[m]} ${d}, ${y}\tNote: day ${d}\n`);
      }
    }
  }
  const input = lines.join('');
  const r = parseMyCalendar(input);
  assertSafe(r, '10-year stress test');
  assert.ok(Object.keys(r.days).length > 1000, 'must parse a substantial number of days');
});

test('parseMyCalendar: a single very long line does not throw', () => {
  // 100 kB of garbage in the event column
  const longEvent = 'x'.repeat(100_000);
  const input = `Feb 9, 2026\t${longEvent}\n`;
  const r = parseMyCalendar(input);
  assertSafe(r, '100kB long event');
});

test('parseMyCalendar: input with only NUL bytes does not throw', () => {
  const input = '\0'.repeat(1000);
  assertSafe(parseMyCalendar(input), 'nul bytes');
});

test('parseMyCalendar: input with only Unicode surrogates does not throw', () => {
  const input = '𐏿'.repeat(100);
  assertSafe(parseMyCalendar(input), 'unicode surrogates');
});

test('parseMyCalendar: 1000 orphan Period Ends do not accumulate corrupt state', () => {
  const lines = Array.from({ length: 1000 }, (_, i) =>
    `Jan ${(i % 28) + 1}, 2026\tPeriod Ends\n`
  ).join('');
  const r = parseMyCalendar(lines);
  assertSafe(r, '1000 orphan ends');
  assert.equal(r.report.periodsCount, 0);
  assert.equal(r.report.orphanEnds, 1000);
});

test('parseMyCalendar: extremely large temperature value does not crash', () => {
  const input = `Feb 9, 2026\tTemperature: 1e308 ℃\n`;
  const r = parseMyCalendar(input);
  assertSafe(r, 'extreme temp value');
  for (const entry of Object.values(r.days)) {
    if ('bbt' in entry) assert.ok(isFinite(entry.bbt), 'bbt must never be non-finite');
  }
});

test('parseMyCalendar: a date that does not exist («Feb 31») is malformed, not a day and not glued to the record before it (2026-11-14)', () => {
  const r = parseMyCalendar('Mar 2, 2026\tPeriod Starts\nFeb 31, 2026\tNote: x\nFeb 29, 2024\tNote: leap day\n');
  assertSafe(r, 'impossible date');
  assert.ok(!('2026-02-31' in r.days), 'an impossible date never becomes a key (sanitizeDays checks the shape only)');
  assert.equal(r.report.malformedLines, 1);
  assert.deepEqual(r.days['2026-03-02'], { flow: 'medium' }, 'the Start before it is still a Start');
  assert.equal(r.days['2024-02-29'].notes, 'leap day', 'a real leap day still imports');
});
