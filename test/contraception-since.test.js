// Tests for src/contraceptionDates.js — correcting the start date of the current contraception
// episode. The bounds are the part that can silently corrupt history: a start before the previous
// episode began, or one in the future, would feed engine.js an impossible timeline.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { contraceptionSinceBounds, contraceptionSincePatch } = require(path.join(__dirname, '..', 'src', 'contraceptionDates.js'));

const TODAY = '2026-11-18';
const active = { method: 'shortActing', since: TODAY, stoppedAt: null };

test('a first-ever method can be moved back to any past date, but not into the future', () => {
  assert.deepEqual(contraceptionSinceBounds([], TODAY), { min: null, max: TODAY });
  const patch = contraceptionSincePatch({ contraception: active, history: [] }, '2026-11-11', TODAY);
  assert.deepEqual(patch, { contraception: { ...active, since: '2026-11-11' } });
  assert.equal(contraceptionSincePatch({ contraception: active, history: [] }, '2026-11-19', TODAY), null);
});

test('the corrected start cannot precede the previous episode\'s own start', () => {
  const history = [{ method: 'injectable', since: '2026-10-01', stoppedAt: TODAY }];
  assert.equal(contraceptionSinceBounds(history, TODAY).min, '2026-10-02');
  assert.equal(contraceptionSincePatch({ contraception: active, history }, '2026-10-01', TODAY), null);
  assert.notEqual(contraceptionSincePatch({ contraception: active, history }, '2026-10-02', TODAY), null);
});

test('a switch recorded late also moves the previous episode\'s end back to the real switch date', () => {
  // She switched a week ago but tapped today, so onContraceptionSet closed the old one today.
  const history = [{ method: 'injectable', since: '2026-08-01', stoppedAt: TODAY }];
  const patch = contraceptionSincePatch({ contraception: active, history }, '2026-11-11', TODAY);
  assert.deepEqual(patch.contraceptionHistory, [{ method: 'injectable', since: '2026-08-01', stoppedAt: '2026-11-11' }]);
});

test('an earlier, explicit stop is left alone', () => {
  const history = [{ method: 'larc', since: '2025-01-01', stoppedAt: '2026-06-01' }];
  const patch = contraceptionSincePatch({ contraception: active, history }, '2026-11-11', TODAY);
  assert.equal(patch.contraceptionHistory, undefined);
});

test('refused when nothing is active or the date is malformed', () => {
  assert.equal(contraceptionSincePatch({ contraception: null, history: [] }, '2026-11-11', TODAY), null);
  assert.equal(contraceptionSincePatch({ contraception: { ...active, stoppedAt: TODAY }, history: [] }, '2026-11-11', TODAY), null);
  assert.equal(contraceptionSincePatch({ contraception: active, history: [] }, 'yesterday', TODAY), null);
});

// The shared case file android-native's ContraceptionDatesTest.kt is held to (2026-11-24). If this
// fails after an intended rule change, regenerate the file from the new functions and port the
// change to ContraceptionDates.kt in the same commit.
test('the shared native-parity case file matches what these functions do', () => {
  const { cases } = require('./fixtures/native-parity/contraception-since-cases.json');
  assert.ok(cases.length > 0);
  for (const c of cases) {
    assert.deepEqual(contraceptionSinceBounds(c.history, c.today), c.bounds, c.name);
    const patch = contraceptionSincePatch({ contraception: c.contraception, history: c.history }, c.iso, c.today);
    const got = patch ? { since: patch.contraception.since, history: patch.contraceptionHistory ?? c.history } : null;
    assert.deepEqual(got, c.expected, c.name);
  }
  assert.ok(cases.some(c => c.expected === null) && cases.some(c => c.expected && c.expected.history.length), 'refusals and a history case both present');
});
