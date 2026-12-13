// Decision D4 (2026-09-07) — the per-year trashcan on the Insights year cards.
// the maintainers: "we should add a trashcan on the تحلیل section to the years files so user can delete
// a entire year."
//
// Three properties are worth a test here, and they are not the obvious one. "Does it delete the
// days" is nearly impossible to get wrong; each of these three has a known way to look correct and
// be wrong:
//
//   1. THE RANGE MATCHES THE CARD. Which year a date falls in depends on the active calendar, so
//      the delete takes the SAME `yearOf` the card labels itself with. Computing the range a second
//      way is how a delete removes a different set of days than the card it sits on displays.
//   2. IT WRITES TOMBSTONES. Removing the days is only half the job — without `deleted[iso]`, merge
//      -importing any older backup silently restores the whole year. That is the threat-model bug
//      task 5 fixed for a single day, at ~300x the scale, and it is invisible until the day someone
//      imports a backup.
//   3. IT REFUSES UNDER DECOY, in the handler and not only in the render branch. A delete from the
//      decoy view destroys hidden fields (sex/notes/drsp/pain.note) that the person performing it
//      cannot see, with no recovery — and under coercion it is a bulk-destroy control in the hands
//      of whoever is holding the phone.
// ✅ NEGATIVE-CONTROLLED 2026-09-12, two separate mutations, each failing exactly one vector:
//   1. Removed `if(decoyRef.current) return 0;` from App.jsx's deleteDays -> D4/4 fails. That is
//      the vector standing between a coerced session and a bulk-destroy control.
//   2. Moved the tombstone write INSIDE the existence check (`if(next[iso]!==undefined){ ... ;
//      del[iso]=Date.now(); }`) -> D4/5 fails. Without a tombstone per date, a later merge-import
//      silently restores the whole deleted year — task 5's bug at ~300x scale.
// Both restored and re-run green.

const test = require('node:test');
const assert = require('node:assert/strict');

// date-core.js is a pure ES module with zero imports, so it loads directly — no esbuild needed.
let dateCore = null;
async function core() {
  if (!dateCore) dateCore = await import('../src/date-core.js');
  return dateCore;
}

// A Gregorian yearOf, and a deliberately DIFFERENT one, so the "uses the injected function" vector
// can prove the result actually follows the callback rather than parsing the ISO string itself.
const gregorianYearOf = iso => +iso.slice(0, 4);
const shiftedYearOf = iso => +iso.slice(0, 4) + 1000; // nonsense on purpose — only the mapping matters

test('D4/1: datesInYear returns exactly the days the injected yearOf assigns to that year', async () => {
  const { datesInYear } = await core();
  const days = {
    '2025-12-30': { flow: 'medium' },
    '2026-01-01': { flow: 'medium' },
    '2026-06-15': { bbt: 36.5 },
    '2026-12-31': { notes: 'x' },
    '2027-01-02': { flow: 'light' },
  };
  assert.deepEqual(datesInYear(days, 2026, gregorianYearOf),
    ['2026-01-01', '2026-06-15', '2026-12-31']);
  // Boundary days on either side must NOT come along — an off-by-one here deletes a day from a
  // year she did not ask about, which she would have no way to notice.
  assert.deepEqual(datesInYear(days, 2025, gregorianYearOf), ['2025-12-30']);
  assert.deepEqual(datesInYear(days, 2027, gregorianYearOf), ['2027-01-02']);
});

test('D4/2: the year mapping comes from the CALLBACK, not from parsing the ISO key', async () => {
  // The load-bearing property. Insights passes its own calendar-aware `yearOf` (Jalali by default),
  // so a Jalali year is NOT the ISO prefix. If a future edit "simplifies" datesInYear into
  // `iso.slice(0,4)`, this is what fails — and nothing else would, because every other vector here
  // happens to use Gregorian dates.
  const { datesInYear } = await core();
  const days = { '2026-03-01': {}, '2026-04-01': {} };
  assert.deepEqual(datesInYear(days, 3026, shiftedYearOf), ['2026-03-01', '2026-04-01']);
  assert.deepEqual(datesInYear(days, 2026, shiftedYearOf), [],
    'the raw ISO year must not match when the callback maps it elsewhere');
});

test('D4/3: sorted output, and total on junk input rather than throwing', async () => {
  const { datesInYear } = await core();
  const days = { '2026-09-01': {}, '2026-01-05': {}, '2026-05-09': {} };
  assert.deepEqual(datesInYear(days, 2026, gregorianYearOf), ['2026-01-05', '2026-05-09', '2026-09-01']);
  // A delete path must never be the thing that throws — the caller is mid-confirm with a count on
  // screen. Each of these is a real shape a corrupted store could hand it.
  assert.deepEqual(datesInYear(null, 2026, gregorianYearOf), []);
  assert.deepEqual(datesInYear({}, 2026, gregorianYearOf), []);
  assert.deepEqual(datesInYear(days, 2026, null), []);
  const thrower = iso => { if (iso === '2026-05-09') throw new Error('bad key'); return +iso.slice(0, 4); };
  assert.deepEqual(datesInYear(days, 2026, thrower), ['2026-01-05', '2026-09-01'],
    'one unparseable key must be skipped, not abort the whole delete');
});

// --- the App-side handler: tombstones and the decoy refusal --------------------------------------
// deleteDays is a useCallback inside App.jsx and cannot be imported standalone, so these assert on
// the SOURCE. That is the same technique test/android-widget-source.test.js and
// test/notif-page-stacking.test.js already use for claims a mounted test cannot reach, and it is
// the right instrument here: both properties are about what the function refuses to do, and a
// mounted test that never enters decoy would pass with the guard deleted.
const fs = require('node:fs');
const path = require('node:path');
const APP = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');

function deleteDaysSource() {
  const start = APP.indexOf('const deleteDays=useCallback');
  assert.ok(start > 0, 'deleteDays must exist in App.jsx');
  const end = APP.indexOf('},[saveAll]);', start);
  assert.ok(end > start, 'could not find the end of deleteDays');
  return APP.slice(start, end);
}

test('D4/4: deleteDays refuses under decoy, before it touches anything', async () => {
  const src = deleteDaysSource();
  assert.match(src, /if\(decoyRef\.current\)\s*return 0;/,
    'the decoy refusal must be the first thing deleteDays does');
  // decoyRef, not isDecoy: the callback is stable ([saveAll]) so a captured `isDecoy` would be the
  // value from mount — the staleness bug decoyRef's own comment in App.jsx records.
  assert.ok(!/\bisDecoy\b/.test(src),
    'must read decoyRef.current, not a captured isDecoy which would be stale by construction');
  // And the guard must sit ABOVE the write, not merely somewhere in the function.
  assert.ok(src.indexOf('decoyRef.current') < src.indexOf('saveAll('),
    'the decoy check must precede the save');
});

test('D4/5: deleteDays writes a tombstone for every date, and saves ONCE', async () => {
  const src = deleteDaysSource();
  assert.match(src, /del\[iso\]=Date\.now\(\)/,
    'every deleted date needs a tombstone or a merge-import silently restores the year');
  // The tombstone must be unconditional inside the loop — writing it only for dates that existed
  // would leave a re-imported backup free to reintroduce a date this device never had. Asserted on
  // a whitespace-normalized form so the check is about STRUCTURE (tombstone outside the existence
  // check) rather than about formatting: the naive `[^}]*` version of this stops at the inner if's
  // own closing brace and passes either way, which is a guard that cannot fail.
  const flat = src.replace(/\s+/g, '');
  assert.ok(flat.includes('n++;}del[iso]=Date.now();'),
    'the tombstone must be written AFTER the if-block closes, i.e. for every date, not only for dates that existed');
  const saves = (src.match(/saveAll\(/g) || []).length;
  assert.equal(saves, 1,
    'one saveAll for the whole batch — saveAll reads savedStateRef, so N calls race and only the last survives');
});

test('D4/6: Insights hides the trashcan under decoy and when no handler is passed', async () => {
  const INSIGHTS = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Insights.jsx'), 'utf8');
  const start = INSIGHTS.indexOf('function deleteYearButton');
  assert.ok(start > 0, 'deleteYearButton must exist');
  const src = INSIGHTS.slice(start, start + 1400);
  assert.match(src, /if\(isDecoy\)\s*return null;/, 'no trashcan under decoy');
  assert.match(src, /typeof onDeleteDays!=='function'\)\s*return null/,
    'an absent handler must give an absent control, never a dead button');
  // It must count the RAW days: displayDays strips fields rather than whole days today, but the
  // confirm names an exact number and must not depend on that staying true.
  assert.match(src, /datesInYear\(rawDays\|\|days,/,
    'the count must come from rawDays, not the decoyed view');
});
