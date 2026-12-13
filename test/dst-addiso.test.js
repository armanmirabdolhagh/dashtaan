// Regression test for the addISO/isoTime DST bug.
//
// Root cause: the old isoTime/addISO built a *local-timezone* Date and added a fixed 24h in ms.
// On Iran's DST "fall back" date (one per year, 2010-2022 — Iran has had no DST since), the
// local civil day is 25h long, so adding exactly 24h landed back on the SAME calendar day.
// Any unbounded day-stepping loop (e.g. detectThermalShift) hitting one of these 13 dates would
// never advance and hang forever.
//
// Fix: isoTime/addISO now do UTC-anchored arithmetic, so they're immune to the runtime's local
// TZ/DST rules entirely. This test still forces TZ=Asia/Tehran (Node reads TZ once at process
// startup, and `node --test` runs each test file in its own process, so this only affects this
// file) to prove the fix holds under the exact runtime environment that used to break.
process.env.TZ = 'Asia/Tehran';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

// All 13 historical DST "fall back" dates that used to make addISO(date, 1) return `date`
// unchanged under TZ=Asia/Tehran.
const DST_DATES = [
  '2010-09-21', '2011-09-21', '2012-09-20', '2013-09-21', '2014-09-21', '2015-09-21',
  '2016-09-20', '2017-09-21', '2018-09-21', '2019-09-21', '2020-09-20', '2021-09-21',
  '2022-09-21',
];

test('addISO advances by exactly one day across every historical Iran DST transition (TZ=Asia/Tehran)', () => {
  for (const d of DST_DATES) {
    const next = api.addISO(d, 1);
    assert.notEqual(next, d, `addISO(${d}, 1) must not return the same date (DST hang)`);
    // Expected next calendar date, computed independently via UTC.
    const [y, m, day] = d.split('-').map(Number);
    const expected = new Date(Date.UTC(y, m - 1, day + 1));
    const exp = `${expected.getUTCFullYear()}-${String(expected.getUTCMonth() + 1).padStart(2, '0')}-${String(expected.getUTCDate()).padStart(2, '0')}`;
    assert.equal(next, exp);
  }
});

test('detectThermalShift no longer hangs when its day-stepping loop crosses a DST date (2022-09-21)', () => {
  // Build a days object with BBT readings straddling the 2022 DST date so detectThermalShift's
  // internal while(d<end){...; d=addISO(d,1);} loop must step across it.
  const start = '2022-09-15';
  const end = '2022-09-28';
  const temps = [36.3, 36.32, 36.31, 36.29, 36.33, 36.30, 36.8, 36.82, 36.85, 36.9, 36.88, 36.91, 36.93];
  const days = {};
  let d = start;
  for (const t of temps) {
    days[d] = { bbt: t };
    d = api.addISO(d, 1);
  }

  // If addISO were still buggy, this loop inside detectThermalShift would spin forever and the
  // test would time out (node:test's default per-test timeout) rather than fail cleanly — that
  // is itself the regression signal.
  const result = api.detectThermalShift(days, start, end);
  assert.ok(result === null || typeof result === 'object');
});

test('diff() is consistent with the new UTC-anchored isoTime across the DST date', () => {
  assert.equal(api.diff('2022-09-20', '2022-09-22'), 2);
  assert.equal(api.diff('2022-09-21', '2022-09-22'), 1);
});
