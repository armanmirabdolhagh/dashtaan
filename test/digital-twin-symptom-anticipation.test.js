// Unit tests for withAnticipatedSymptoms() (digital-twin.js) — Section 3 of the Digital
// Twin implementation plan (2026-09-21).
//
// Pure function: never mutates currentSymptoms, only ever appends one id (or returns the
// array unchanged). Reuses notifications.js's personalizedPhaseSymptom() as the single
// gate (>=3 cycles of a 'premenstrual' pattern, suppressed for developmentallyNormal users)
// instead of re-deriving that logic — this file's tests exist to prove the WIRING around
// that reused gate, not to re-test the gate itself (notifications.test.js already does).

const test = require('node:test');
const assert = require('node:assert/strict');

const { withAnticipatedSymptoms } = require('../src/digital-twin.js');

function qualifyingPattern(overrides = {}) {
  return {
    phase: 'pms',
    symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 4 }],
    ...overrides,
  };
}

test('withAnticipatedSymptoms: appends the anticipated symptom inside the pms window', () => {
  const result = withAnticipatedSymptoms(qualifyingPattern(), []);
  assert.deepEqual(result, ['cramps']);
});

test('withAnticipatedSymptoms: does nothing outside the pms window, even with a qualifying pattern', () => {
  const result = withAnticipatedSymptoms(qualifyingPattern({ phase: 'luteal' }), []);
  assert.deepEqual(result, []);
});

test('withAnticipatedSymptoms: does nothing below the 3-cycle threshold', () => {
  const a = qualifyingPattern({ symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 2 }] });
  assert.deepEqual(withAnticipatedSymptoms(a, []), []);
});

test('withAnticipatedSymptoms: suppressed for developmentallyNormal users, same as the notification gate', () => {
  const result = withAnticipatedSymptoms(qualifyingPattern({ developmentallyNormal: true }), []);
  assert.deepEqual(result, []);
});

test('withAnticipatedSymptoms: never duplicates a symptom already logged today', () => {
  const result = withAnticipatedSymptoms(qualifyingPattern(), ['cramps']);
  assert.deepEqual(result, ['cramps']);
  assert.equal(result.length, 1);
});

test('withAnticipatedSymptoms: adds alongside an already-logged, different symptom (never removes)', () => {
  const result = withAnticipatedSymptoms(qualifyingPattern(), ['bloating']);
  assert.deepEqual(result.sort(), ['bloating', 'cramps']);
});

test('withAnticipatedSymptoms: safe with no symptomPatterns at all', () => {
  assert.deepEqual(withAnticipatedSymptoms({ phase: 'pms' }, []), []);
});

test('withAnticipatedSymptoms: safe with a null/undefined analyzeResult', () => {
  assert.deepEqual(withAnticipatedSymptoms(null, ['fatigue']), ['fatigue']);
  assert.deepEqual(withAnticipatedSymptoms(undefined, []), []);
});

test('withAnticipatedSymptoms: input array is not mutated', () => {
  const input = Object.freeze(['bloating']);
  assert.doesNotThrow(() => withAnticipatedSymptoms(qualifyingPattern(), input));
});
