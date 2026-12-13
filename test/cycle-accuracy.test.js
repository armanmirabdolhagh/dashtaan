// summarizeCycleAccuracy — the figure the app shows HER about its own predictions.
//
// The engine already adapts to her (split conformal sets the window half-width from her own
// residuals). It never told her. This module is the telling, and because a displayed accuracy
// claim is a promise, these vectors pin the three properties that make it honest:
//   1. leave-one-out, so a cycle is never scored against a mean it helped set;
//   2. fixed-width measures only, never a hit rate against the engine's own window (the engine
//      picks that width, so widening it "improves" the rate with no prediction getting better —
//      the change-playbook's standing warning, and the reason two earlier readings of this engine
//      were computed and withdrawn);
//   3. fails CLOSED — anything unmeasurable is "cannot predict well".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let M;
test.before(async () => { M = await import('../src/cycle-accuracy.js'); });

test('the min-cycles bar matches the one notifications.js already uses', () => {
  // One bar for "enough of her own history to say something about her", not two numbers a reader
  // has to reconcile. If PHASE_SYMPTOM_MIN_CYCLES moves, this must move with it — deliberately a
  // failure rather than a silent divergence.
  //
  // Anchored on the DECLARATION, with comments stripped first. The first version of this guard
  // matched /PHASE_SYMPTOM_MIN_CYCLES\s*=\s*(\d+)/ against the raw file and hit the COMMENT four
  // lines above the declaration, which also spells the number. Changing the real constant left the
  // guard green — it was reading prose about the code instead of the code. Caught by mutating the
  // constant and finding this test still passed.
  const notif = fs.readFileSync(path.join(__dirname, '..', 'src', 'notifications.js'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const m = notif.match(/const\s+PHASE_SYMPTOM_MIN_CYCLES\s*=\s*(\d+)/);
  assert.ok(m, 'PHASE_SYMPTOM_MIN_CYCLES declaration not found — rewrite this guard, do not delete it');
  assert.equal(M.ACCURACY_MIN_CYCLES, Number(m[1]),
    `ACCURACY_MIN_CYCLES (${M.ACCURACY_MIN_CYCLES}) and PHASE_SYMPTOM_MIN_CYCLES (${m[1]}) have drifted apart`);
});

test('a regular cycle history reports a small error and keeps predicting', () => {
  const s = M.summarizeCycleAccuracy([28, 29, 28, 27, 28]);
  assert.equal(s.enoughData, true);
  assert.equal(s.canPredict, true);
  assert.ok(s.meanAbsError < 1, `expected well under a day, got ${s.meanAbsError}`);
  assert.equal(s.withinTight, 5, 'every cycle should land inside the fixed tight band');
});

test('a wildly irregular history stops predicting rather than showing a date', () => {
  const s = M.summarizeCycleAccuracy([21, 45, 30, 60, 25]);
  assert.equal(s.enoughData, true, 'she has plenty of history — it is the regularity that is the problem');
  assert.equal(s.canPredict, false);
  assert.equal(s.tightRate, 0);
});

// BOUNDARY VECTORS for ACCURACY_STOP_PREDICTING_DAYS. Each set is built so leave-one-out lands the
// mean absolute error exactly on, just under, and just over the threshold.
test('boundary: mean error exactly at the threshold still predicts', () => {
  const s = M.summarizeCycleAccuracy([21, 35, 28]); // errors 10.5, 10.5, 0 -> mean exactly 7
  assert.equal(s.meanAbsError, M.ACCURACY_STOP_PREDICTING_DAYS);
  assert.equal(s.canPredict, true, 'the threshold is inclusive — exactly at the floor is not below it');
});

test('boundary: just under the threshold predicts, just over does not', () => {
  const under = M.summarizeCycleAccuracy([22, 34, 28]); // errors 9, 9, 0 -> mean 6
  const over  = M.summarizeCycleAccuracy([20, 36, 28]); // errors 12, 12, 0 -> mean 8
  assert.equal(under.meanAbsError, 6);
  assert.equal(over.meanAbsError, 8);
  assert.equal(under.canPredict, true);
  assert.equal(over.canPredict, false);
});

test('leave-one-out: a cycle is never scored against a mean it helped set', () => {
  // In-sample scoring of [21,35,28] against mean(all)=28 gives errors 7,7,0 -> mean 4.67, which
  // would sit comfortably under the threshold. Leave-one-out gives 7.0, exactly at it. The whole
  // difference between a flattering number and an honest one is in this vector.
  const s = M.summarizeCycleAccuracy([21, 35, 28]);
  assert.equal(s.meanAbsError, 7, 'this is the leave-one-out figure; 4.7 would mean in-sample scoring crept back in');
});

test('fails closed on everything it cannot measure', () => {
  for (const bad of [null, undefined, 'nonsense', [], [28], [28, 29], [0, 0, 0], [NaN, 28, 29]]) {
    const s = M.summarizeCycleAccuracy(bad);
    assert.equal(s.canPredict, false, `canPredict must be false for ${JSON.stringify(bad)}`);
    assert.equal(s.enoughData, false, `enoughData must be false for ${JSON.stringify(bad)}`);
  }
});

test('junk is filtered rather than propagated into the arithmetic', () => {
  const s = M.summarizeCycleAccuracy([28, 'x', null, 29, 28, -5, NaN]);
  assert.equal(s.cycles, 3, 'only the three real intervals should count');
  assert.ok(Number.isFinite(s.meanAbsError), 'a NaN leaked into the mean');
});

test('every reported figure is fixed-width, never a rate against the engine’s own window', () => {
  const s = M.summarizeCycleAccuracy([28, 29, 28, 27, 28]);
  const keys = Object.keys(s).join(' ');
  assert.ok(!/realizedHitRate|windowHit|coverage/i.test(keys),
    `summary exposes a window-relative figure (${keys}). The engine picks that window's width, so ` +
    'the rate improves when the window widens and no prediction gets better.');
});

// ── The wiring, added with the Insights row ───────────────────────────────────────────────────
// A pure function nothing calls is the bug class this repo has hit twice. These drive the seam
// between engine.js and the display rather than the arithmetic, which the vectors above cover.
test('analyze() exposes the intervals the accuracy figure is computed from', async () => {
  const engine = await import('../src/engine.js');
  const days = {};
  const d = new Date('2026-01-05');
  for (let i = 0; i < 6; i++) {
    days[d.toISOString().slice(0, 10)] = { flow: 'medium' };
    d.setDate(d.getDate() + 28 + (i % 3));
  }
  const a = engine.analyze(days);
  assert.ok(Array.isArray(a.cycleIntervals), 'analyze() no longer returns cycleIntervals, so the Insights row has nothing to compute from');
  assert.ok(a.cycleIntervals.length >= 3, `expected several intervals from six logged periods, got ${a.cycleIntervals.length}`);
  const s = M.summarizeCycleAccuracy(a.cycleIntervals);
  assert.equal(s.enoughData, true, 'a real six-period history should clear the min-cycles bar');
  assert.equal(s.canPredict, true, 'cycles of 28-30 days should be comfortably predictable');
});


test('the full-analysis page renders the accuracy note and its copy is about the app, not her body', () => {
  // The accuracy row moved from Insights.jsx to the «تحلیل کامل سیکل» page on 2026-10-16.
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'CycleAnalysis.jsx'), 'utf8');
  assert.match(src, /summarizeCycleAccuracy\(a\.cycleIntervals\)/,
    'the analysis page no longer computes the accuracy summary — the module would be a pure function nothing calls');
  for (const key of ['insights.accuracy.learningTitle', 'insights.accuracy.unreliableTitle', 'insights.accuracy.title']) {
    assert.ok(src.includes(key), `the analysis page does not render ${key}, so one of the three states is unreachable`);
  }
  // The state that matters most: a woman whose cycles this engine cannot predict must be told
  // about the ENGINE. Persian is the source bundle, so check the string she actually sees.
  const fa = fs.readFileSync(path.join(__dirname, '..', 'src', 'messages.fa.js'), 'utf8');
  const line = fa.split('\n').find(l => l.includes("'insights.accuracy.unreliableSub'"));
  assert.ok(line, 'insights.accuracy.unreliableSub is missing from the Persian bundle');
  assert.match(line, /پیش‌بینی/, 'the "cannot predict" copy must name the PREDICTION as the thing that is off, not her cycle');
});
