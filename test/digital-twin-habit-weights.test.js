// Unit tests for computeHabitWeights() (digital-twin.js) and its wiring into
// selectDailyActions() (daily-actions.js) — Section 1 of the Digital Twin
// implementation plan (2026-09-21).
//
// This is a DERIVED value, not a new persisted field: it is recomputed from
// twinState.actionHistory every call, specifically so there is no separate
// write path to forget wiring up — the exact failure mode that silently
// broke Grace Mode and targetSymptoms in this same feature before this pass.

const test = require('node:test');
const assert = require('node:assert/strict');

const { computeHabitWeights } = require('../src/digital-twin.js');
const { selectDailyActions } = require('../src/daily-actions.js');

test('computeHabitWeights: unseen action id defaults to neutral 1.0 (absent from the map, not just implicitly 1.0)', () => {
  const weights = computeHabitWeights([{ date: '2026-09-01', actions: [{ id: 'other', completed: true }] }]);
  assert.equal(weights.never_shown, undefined);
});

test('computeHabitWeights: a single miss does not decay weight', () => {
  const weights = computeHabitWeights([{ date: '2026-09-01', actions: [{ id: 'x', completed: false }] }]);
  assert.equal(weights.x, 1.0);
});

test('computeHabitWeights: two consecutive misses still does not decay (gate is >=3)', () => {
  const weights = computeHabitWeights([
    { date: '2026-09-01', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-02', actions: [{ id: 'x', completed: false }] },
  ]);
  assert.equal(weights.x, 1.0);
});

test('computeHabitWeights: three consecutive misses begins decay, never below the 0.15 floor', () => {
  const missDates = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06', '2026-09-07', '2026-09-08'];
  const weights = computeHabitWeights(missDates.map(date => ({ date, actions: [{ id: 'x', completed: false }] })));
  assert.ok(weights.x < 1.0, 'weight should have decayed after 3+ consecutive misses');
  assert.ok(weights.x >= 0.15, 'weight must never drop below the 0.15 floor — a fully suppressed action is undiscoverable again');
});

test('computeHabitWeights: a completion after misses resets consecutiveMisses and recovers weight sharply', () => {
  const decayed = computeHabitWeights([
    { date: '2026-09-01', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-02', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-03', actions: [{ id: 'x', completed: false }] },
  ]);
  const recovered = computeHabitWeights([
    { date: '2026-09-01', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-02', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-03', actions: [{ id: 'x', completed: false }] },
    { date: '2026-09-04', actions: [{ id: 'x', completed: true }] },
  ]);
  assert.ok(recovered.x > decayed.x, 'a completion should recover weight faster than misses decayed it');
});

test('computeHabitWeights: malformed or empty history never throws, returns {}', () => {
  assert.deepEqual(computeHabitWeights(null), {});
  assert.deepEqual(computeHabitWeights(undefined), {});
  assert.deepEqual(computeHabitWeights([]), {});
  assert.deepEqual(computeHabitWeights([{ notAnEntry: true }]), {});
  assert.deepEqual(computeHabitWeights([{ date: '2026-09-01', actions: [{ notAnAction: true }] }]), {});
});

test('selectDailyActions: currentSymptoms boosts a targetSymptoms-matching action into the picks (regression guard — this parameter reached the function and was silently unused before 2026-09-21)', () => {
  const base = { phase: 'luteal', energy: 3, today: '2026-09-21', cycleDay: 20 };
  const without = selectDailyActions(base).map(a => a.id);
  const withMatch = selectDailyActions({ ...base, currentSymptoms: ['stress'] }).map(a => a.id);
  assert.equal(without.includes('sleep_heat_dump_shower'), false);
  assert.equal(withMatch.includes('sleep_heat_dump_shower'), true);
});

test('selectDailyActions: a habitWeights entry at the 0.15 floor can knock that day\'s top pick out of the top 3', () => {
  const base = { phase: 'luteal', energy: 3, today: '2026-09-21', cycleDay: 20 };
  const topPick = selectDailyActions(base)[0].id;
  const suppressed = selectDailyActions({ ...base, habitWeights: { [topPick]: 0.15 } }).map(a => a.id);
  assert.equal(suppressed.includes(topPick), false);
});

test('selectDailyActions: habitWeights defaults to {} — omitting it changes nothing', () => {
  const base = { phase: 'luteal', energy: 3, today: '2026-09-21', cycleDay: 20 };
  const a = selectDailyActions(base).map(x => x.id);
  const b = selectDailyActions({ ...base, habitWeights: {} }).map(x => x.id);
  assert.deepEqual(a, b);
});
