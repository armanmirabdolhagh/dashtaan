// A contraception episode stopped on or before the day it started was never used (2026-11-29).
// Found in a real backup: one tap on the injectable button, then «دیگه استفاده نمی‌کنم», wrote
// {since:X, stoppedAt:X}. Read as real, the engine discarded the period on X as a withdrawal bleed
// and her next three cycles as post-injection recovery, so her cycle length came from older cycles
// and the forecast put PMS on top of her mucus-based fertile window. engine.js's
// isUnusedContraceptionEpisode ignores such an episode; App.jsx's same-day undo stops new ones.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const TODAY = '2026-11-22';

// Six older 28-day cycles, then three recent 34-day ones: dropping the recent three moves the
// average a lot, so a test that passes cannot be a scenario that never reached the exclusion.
function history(E) {
  const lengths = [28, 28, 28, 28, 28, 28, 34, 34, 34];
  const starts = ['2026-01-01'];
  for (const L of lengths) starts.push(E.addISO(starts[starts.length - 1], L));
  const days = {};
  for (const s of starts) for (let i = 0; i < 5; i++) days[E.addISO(s, i)] = { flow: 'medium' };
  return { days, starts };
}

async function setup() {
  const E = await loadEngine();
  E.setToday(TODAY);
  const { days, starts } = history(E);
  const run = c => E.analyze(days, 'track', null, false, null, null, c, {}, null, []);
  return { E, starts, run };
}

test('a same-day injectable episode changes nothing: her recent cycles still count', async () => {
  const { starts, run } = await setup();
  const on = starts[6]; // the first 34-day cycle's start
  const none = run(null);
  const unused = run({ method: 'injectable', since: on, stoppedAt: on, history: [] });
  assert.equal(unused.cycleLength, none.cycleLength);
  assert.equal(unused.nextStart, none.nextStart);
  assert.equal(unused.contraceptionMethod, null, 'an unused episode is not reported as a method either');
});

test('control: a real injectable course still discards its recovery cycles', async () => {
  // Without this, the vector above could pass on data the exclusion never touches.
  const { E, starts, run } = await setup();
  const none = run(null);
  const real = run({ method: 'injectable', since: E.addISO(starts[6], -90), stoppedAt: starts[6], history: [] });
  assert.notEqual(real.cycleLength, none.cycleLength, 'the scenario must reach the post-injection exclusion');
});

test('a stop date BEFORE the start is treated the same way', async () => {
  const { E, starts, run } = await setup();
  const none = run(null);
  const inverted = run({ method: 'injectable', since: starts[6], stoppedAt: E.addISO(starts[6], -3), history: [] });
  assert.equal(inverted.cycleLength, none.cycleLength);
});

test('a same-day episode in HISTORY is ignored; a real one beside it is not', async () => {
  const { E, starts, run } = await setup();
  const none = run(null);
  const unusedOnly = run({ method: null, since: null, stoppedAt: null,
    history: [{ method: 'injectable', since: starts[6], stoppedAt: starts[6] }] });
  assert.equal(unusedOnly.cycleLength, none.cycleLength);
  const withReal = run({ method: null, since: null, stoppedAt: null, history: [
    { method: 'injectable', since: starts[6], stoppedAt: starts[6] },
    { method: 'injectable', since: E.addISO(starts[6], -90), stoppedAt: starts[6] },
  ] });
  assert.notEqual(withReal.cycleLength, none.cycleLength, 'filtering must drop only the unused episode');
});

test('an active method started today (no stop) is untouched', async () => {
  const { run } = await setup();
  const a = run({ method: 'injectable', since: TODAY, stoppedAt: null, history: [] });
  assert.equal(a.contraceptionMethod, 'injectable');
  assert.equal(a.contraceptionActive, true);
});
