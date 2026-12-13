// Unit tests for pickHabitNudgeCandidate() (digital-twin.js) — Section 6 of the Digital Twin
// implementation plan (2026-09-21).
//
// Deliberately narrow: this only picks a CANDIDATE id. The no-guilt copy, the cadence
// (habitNudgeStep) and the Grace Mode / developmentallyNormal gating all live in
// notifications.js — see test/notifications.test.js's habit-nudge section for those.

const test = require('node:test');
const assert = require('node:assert/strict');

const { pickHabitNudgeCandidate } = require('../src/digital-twin.js');

function history(entries) {
  return entries;
}

test('pickHabitNudgeCandidate: a habit completed before, then missed 3+ times in a row, qualifies', () => {
  const h = history([
    { date: '2026-09-01', actions: [{ id: 'x', completed: true }] },
    { date: '2026-09-02', actions: [{ id: 'x', completed: true }] },
    { date: '2026-09-03', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-04', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-05', actions: [{ id: 'x', completed: false }] },
  ]);
  const candidate = pickHabitNudgeCandidate(h);
  assert.ok(candidate, 'should return a candidate');
  assert.equal(candidate.id, 'x');
  assert.ok(candidate.weight < 1.0);
});

test('pickHabitNudgeCandidate: a habit never completed does NOT qualify, even with only misses', () => {
  const h = history([
    { date: '2026-09-01', actions: [{ id: 'y', completed: false }] },
    { date: '2026-09-02', actions: [{ id: 'y', completed: false }] },
    { date: '2026-09-03', actions: [{ id: 'y', completed: false }] },
  ]);
  assert.equal(pickHabitNudgeCandidate(h), null);
});

test('pickHabitNudgeCandidate: only 2 consecutive misses does not qualify (gate is >=3, same as computeHabitWeights)', () => {
  const h = history([
    { date: '2026-09-01', actions: [{ id: 'z', completed: true }] },
    { date: '2026-09-02', actions: [{ id: 'z', completed: false }] },
    { date: '2026-09-03', actions: [{ id: 'z', completed: false }] },
  ]);
  assert.equal(pickHabitNudgeCandidate(h), null);
});

test('pickHabitNudgeCandidate: a currently-neutral-or-rising habit does not qualify', () => {
  const h = history([
    { date: '2026-09-01', actions: [{ id: 'w', completed: true }] },
    { date: '2026-09-02', actions: [{ id: 'w', completed: true }] },
  ]);
  assert.equal(pickHabitNudgeCandidate(h), null);
});

test('pickHabitNudgeCandidate: with two qualifying candidates, picks the MORE decayed one', () => {
  const h = history([
    // 'a': completed once, then 3 misses
    { date: '2026-09-01', actions: [{ id: 'a', completed: true }, { id: 'b', completed: true }] },
    { date: '2026-09-02', actions: [{ id: 'a', completed: false }, { id: 'b', completed: false }] },
    { date: '2026-09-03', actions: [{ id: 'a', completed: false }, { id: 'b', completed: false }] },
    { date: '2026-09-04', actions: [{ id: 'a', completed: false }, { id: 'b', completed: false }] },
    // 'b' gets one more miss than 'a' -> more decayed
    { date: '2026-09-05', actions: [{ id: 'b', completed: false }] },
  ]);
  const candidate = pickHabitNudgeCandidate(h);
  assert.equal(candidate.id, 'b');
});

test('pickHabitNudgeCandidate: safe with null/empty/malformed history', () => {
  assert.equal(pickHabitNudgeCandidate(null), null);
  assert.equal(pickHabitNudgeCandidate([]), null);
  assert.equal(pickHabitNudgeCandidate([{ date: '2026-09-01' }]), null); // no actions array
  assert.equal(pickHabitNudgeCandidate('not an array'), null);
});

test('pickHabitNudgeCandidate: one completion right after the 3rd miss fully recovers the weight to 1.0, dropping it from candidacy', () => {
  const decayed = history([
    { date: '2026-09-01', actions: [{ id: 'x', completed: true }] },
    { date: '2026-09-02', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-03', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-04', actions: [{ id: 'x', completed: false }] },
  ]);
  const before = pickHabitNudgeCandidate(decayed);
  assert.ok(before, 'sanity: this history alone qualifies');
  assert.equal(before.weight, 0.85, 'weight after exactly 3 consecutive misses (1.0 * 0.85)');
  const recovered = [...decayed, { date: '2026-09-05', actions: [{ id: 'x', completed: true }] }];
  // 0.85 + 0.3 = 1.15, capped at 1.0 by computeHabitWeights' own ceiling — so ONE completion right
  // after the minimum-decay case is enough to fully clear candidacy. A habit decayed further (more
  // than 3 misses) would need more than one completion to recover past 1.0; this vector only claims
  // the specific case it sets up, not a general "one completion always clears it" guarantee.
  assert.equal(pickHabitNudgeCandidate(recovered), null, 'must no longer qualify once fully recovered');
});
