// Users' report 2026-10-05: date-anchored pushes (period, PMS, fertile window, annual visit) land
// in the morning, with the push relay's ~09:15 Iran wake-up, never in a pre-dawn foreground check.
// The two hours below control each other: same inputs, opposite outcome.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pinLocalHour } = require('./pin-local-hour.cjs');

const SETTINGS = { period: true, pms: true, ovulation: false, dailyLog: false, doctorVisit: true, backupNudge: false,
  dailyQuote: false, hideContent: false, staleAppWarning: false, coOccurrence: false, habitNudge: false, breastCheck: false };
const A = { predictionsSuspended: false, predictionPending: false, daysToNext: 0, pmsDays: 5 };

async function firedAt(hour, a) {
  const M = await import(path.join(__dirname, '..', 'src', 'notifications.js'));
  const restore = pinLocalHour(hour);
  const fired = [];
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async id => { fired.push(id); };
  try {
    const { todayISO } = await import(path.join(__dirname, '..', 'src', 'date-core.js'));
    const lastVisit = new Date(Date.parse(todayISO() + 'T00:00:00Z') - 365 * 864e5).toISOString().slice(0, 10);
    await M.notifEngine.check(a, {}, SETTINGS, [lastVisit], null, null);
  } finally { M.notifEngine.fire = real; restore(); }
  return fired;
}

test('before 09:00 no date-anchored alert fires', async () => {
  const fired = await firedAt(7, A);
  for (const id of ['period_today', 'period_alert', 'pms_alert', 'doctor_visit']) assert.ok(!fired.includes(id), id);
});

test('from 09:00 the same day-of alerts fire', async () => {
  const fired = await firedAt(9, A);
  assert.ok(fired.includes('period_today'));
  assert.ok(fired.includes('doctor_visit'));
  assert.ok((await firedAt(10, { ...A, daysToNext: 5 })).includes('pms_alert'));
});
