// Tests for doctorVisitDue() — the annual well-woman visit reminder trigger.
// Pure function: given the logged visit dates and "today", decide whether the yearly
// nudge should fire.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();
const DUE = api.DOCTOR_VISIT_DUE_DAYS; // ~390 days (annual + grace buffer)

test('doctorVisitDue: no visits logged never fires (no baseline to anchor to)', () => {
  assert.equal(api.doctorVisitDue([], '2026-06-21'), false);
  assert.equal(api.doctorVisitDue(undefined, '2026-06-21'), false);
  assert.equal(api.doctorVisitDue(null, '2026-06-21'), false);
});

test('doctorVisitDue: a recent visit does not fire', () => {
  assert.equal(api.doctorVisitDue(['2026-05-01'], '2026-06-21'), false);
});

test('doctorVisitDue: exactly 365 days does NOT fire (grace buffer past one year)', () => {
  // 2025-06-21 -> 2026-06-21 is 365 days; buffer is 390, so still suppressed.
  assert.equal(api.doctorVisitDue(['2025-06-21'], '2026-06-21'), false);
});

test('doctorVisitDue: fires once the most recent visit is >= the buffer old', () => {
  const old = api.addISO('2026-06-21', -DUE);       // exactly buffer days ago
  assert.equal(api.doctorVisitDue([old], '2026-06-21'), true);
  const older = api.addISO('2026-06-21', -(DUE + 30));
  assert.equal(api.doctorVisitDue([older], '2026-06-21'), true);
  const justUnder = api.addISO('2026-06-21', -(DUE - 1));
  assert.equal(api.doctorVisitDue([justUnder], '2026-06-21'), false);
});

test('doctorVisitDue: uses the MOST RECENT visit, not the oldest', () => {
  // An old visit plus a recent one => recent one resets the clock, so no fire.
  assert.equal(api.doctorVisitDue(['2010-01-01', '2026-05-01'], '2026-06-21'), false);
  // Order in the array must not matter.
  assert.equal(api.doctorVisitDue(['2026-05-01', '2010-01-01'], '2026-06-21'), false);
});

test('doctorVisitDue: ignores malformed entries', () => {
  // Only garbage => treated as no valid visits => no fire.
  assert.equal(api.doctorVisitDue(['not-a-date', 42, null], '2026-06-21'), false);
  // A valid old date mixed with garbage still fires off the valid one.
  assert.equal(api.doctorVisitDue(['garbage', '2024-01-01'], '2026-06-21'), true);
});
