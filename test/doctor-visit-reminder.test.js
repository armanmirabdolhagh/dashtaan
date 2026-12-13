// doctorVisitReminderDaysLeft — the annual-visit push schedule (users' report 2026-10-05):
// a month ahead, then 7, 5 and 3 days ahead, then the day itself; silent on every other day.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine');
const { doctorVisitReminderDaysLeft, DOCTOR_VISIT_REMIND_DAYS_BEFORE } = loadEngine();

const LAST = '2025-10-05'; // anniversary 2026-10-05 (2026 is not a leap year)
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

test('fires exactly on the scheduled days before the anniversary and on the day itself', () => {
  for (let before = 40; before >= -3; before--) {
    const got = doctorVisitReminderDaysLeft([LAST], addDays('2026-10-05', -before));
    assert.equal(got, DOCTOR_VISIT_REMIND_DAYS_BEFORE.includes(before) ? before : null, `days before: ${before}`);
  }
  assert.deepEqual([...DOCTOR_VISIT_REMIND_DAYS_BEFORE].sort((x, y) => y - x), [30, 7, 5, 3, 0]);
});

test('counts from the most recent valid visit, and never fires with none logged', () => {
  assert.equal(doctorVisitReminderDaysLeft(['2024-01-01', LAST, 'garbage'], '2026-10-05'), 0);
  assert.equal(doctorVisitReminderDaysLeft([], '2026-10-05'), null);
  assert.equal(doctorVisitReminderDaysLeft(undefined, '2026-10-05'), null);
});
