// computeHourAffinity — a small nudge toward the actions she actually does at this time of day.
//
// the maintainers' brief asked for suggestions timed to when she needs them ("suggest the breathing
// exercise when she is likely to be stressed"). That signal does not exist and cannot be derived:
// engine.js's sanitizeEntry stores symptoms and energy PER DAY with no time of day anywhere, so
// there is no record of WHEN she felt stressed. This uses when she actually COMPLETED each action
// instead — behaviour rather than inference, which needs no second inference to be trusted.
//
// The three properties these vectors exist to hold:
//   1. a MULTIPLIER, never a filter, and never below 1.0 — a penalty would hide an action she needs
//      now because she usually does it at another hour, invisibly (the same call the habit weights
//      got right, for the same reason);
//   2. FAILS CLOSED to no weight on anything unmeasurable, including every entry written before
//      hours were recorded;
//   3. hour ONLY, never a finer timestamp — a privacy decision, not a precision one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { computeHourAffinity, HOUR_AFFINITY_MAX, MIN_HOUR_SAMPLES, getTodayActions } = require('../src/digital-twin.js');

const at = (...hours) => hours.map((h, i) => ({
  date: `2026-09-${String(i + 1).padStart(2, '0')}`,
  actions: [{ id: 'deep_breathing', completed: true, hour: h }],
}));

test('an evening habit is boosted in the evening and not in the morning', () => {
  const history = at(20, 21, 19);
  assert.equal(computeHourAffinity(history, 20).deep_breathing, HOUR_AFFINITY_MAX);
  assert.deepEqual(computeHourAffinity(history, 9), {}, 'no weight at an hour she never does it');
});

test('the weight is never a penalty — the floor is 1.0, so nothing is ever hidden', () => {
  const mixed = at(20, 21, 9, 10, 11);
  for (const hour of Array.from({ length: 24 }, (_, i) => i)) {
    const w = computeHourAffinity(mixed, hour).deep_breathing ?? 1.0;
    assert.ok(w >= 1.0, `hour ${hour} produced a penalty (${w}); this must only ever promote`);
    assert.ok(w <= HOUR_AFFINITY_MAX, `hour ${hour} exceeded the cap (${w})`);
  }
});

test('hours wrap around midnight — 23:00 and 01:00 are two hours apart, not twenty-two', () => {
  assert.equal(computeHourAffinity(at(23, 0, 1), 0).deep_breathing, HOUR_AFFINITY_MAX);
});

test(`below ${MIN_HOUR_SAMPLES} recorded completions there is no weight at all`, () => {
  assert.deepEqual(computeHourAffinity(at(20, 20), 20), {}, 'two samples is not a pattern');
  assert.equal(computeHourAffinity(at(20, 20, 20), 20).deep_breathing, HOUR_AFFINITY_MAX);
});

test('entries written before hours were recorded produce no weight, not a midnight one', () => {
  // The migration hazard: defaulting a missing hour to 0 would invent a midnight completion for
  // every action in her whole history and permanently bias the small hours.
  const legacy = [1, 2, 3].map(i => ({ date: `2026-08-0${i}`, actions: [{ id: 'deep_breathing', completed: true }] }));
  assert.deepEqual(computeHourAffinity(legacy, 0), {}, 'a missing hour was treated as hour 0');
  assert.deepEqual(computeHourAffinity(legacy, 20), {});
});

test('fails closed on junk, bad hours, and an unknown clock', () => {
  const good = at(20, 20, 20);
  for (const bad of [null, undefined, 'nonsense', 42, {}]) {
    assert.deepEqual(computeHourAffinity(bad, 20), {}, `history ${JSON.stringify(bad)} must yield no weights`);
  }
  for (const badHour of [null, undefined, -1, 24, 99, 12.5, NaN, '20']) {
    assert.deepEqual(computeHourAffinity(good, badHour), {}, `hour ${String(badHour)} must yield no weights`);
  }
  const outOfRange = [{ date: 'd', actions: [{ id: 'x', completed: true, hour: 99 }] }];
  assert.deepEqual(computeHourAffinity(outOfRange, 20), {});
});

test('an action she skipped does not count as a completion at that hour', () => {
  const skipped = [1, 2, 3].map(i => ({ date: `2026-09-0${i}`, actions: [{ id: 'deep_breathing', completed: false, hour: 20 }] }));
  assert.deepEqual(computeHourAffinity(skipped, 20), {}, 'skipping at 8pm is not evidence she does it at 8pm');
});

test('the weight actually reaches action selection — not a pure function nothing calls', () => {
  // Drives the real path. A unit test of computeHourAffinity cannot detect that getTodayActions
  // never passes it on, which is the bug class this repo has shipped twice.
  const twinState = { actionHistory: at(20, 20, 20) };
  const args = { twinState, analyzeResult: { phase: 'luteal', cycleDay: 20 }, days: {}, today: '2026-09-21' };
  const evening = getTodayActions({ ...args, hour: 20 });
  assert.ok(Array.isArray(evening) && evening.length > 0, 'getTodayActions returned nothing; this vector proves nothing');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'digital-twin.js'), 'utf8');
  assert.match(src, /hourWeights:\s*computeHourAffinity\(/, 'getTodayActions no longer passes hourWeights to selectDailyActions');
  const daily = fs.readFileSync(path.join(__dirname, '..', 'src', 'daily-actions.js'), 'utf8');
  assert.match(daily, /hourWeights\[action\.id\]/, 'selectDailyActions accepts hourWeights but never applies it');
});

test('minutes are never stored — the hour is the whole record', () => {
  // The writer moved to src/DailyHabit.jsx on 2026-09-22 when the Twin tab was retired; the
  // habit engine outlived the tab it shipped in.
  const twinTab = fs.readFileSync(path.join(__dirname, '..', 'src', 'DailyHabit.jsx'), 'utf8');
  assert.match(twinTab, /new Date\(\)\.getHours\(\)/, 'TwinTab no longer records the hour');
  assert.ok(!/getMinutes\(\)|Date\.now\(\)\s*[,}]|toISOString\(\)\.slice\(11/.test(twinTab),
    'TwinTab is recording something finer than the hour against an action. Hour only is a privacy ' +
    'decision: enough to learn "evenings work for her", far less of a movement log if the device is examined.');
});
