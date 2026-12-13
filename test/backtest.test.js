// Tests for backtest() — the retrospective self-validation loop. It replays analyze() over the
// user's own history as it stood before each real period start and scores the forecast against
// what actually happened. These vectors pin the contract; they are the source of truth for
// verified backtest behavior (see AGENTS.md). backtest() postdates the original engine spec,
// so that spec says nothing about it — these vectors are its only specification.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

// Build `n` periods, each 5 days of flow, spaced exactly `len` days apart, from `first`.
function regularHistory(first, len, n) {
  const days = {};
  let start = first;
  for (let c = 0; c < n; c++) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = api.addISO(start, len);
  }
  return days;
}

test('backtest: perfectly regular 28-day history scores near-zero error and high hit-rate', () => {
  api.setToday('2027-01-01');
  const days = regularHistory('2026-01-01', 28, 9); // 9 periods => 8 intervals
  const r = api.backtest(days, { trackingGoal: 'track' });

  assert.equal(r.insufficient, false);
  assert.ok(r.cyclesScored >= 5, `expected several scored cycles, got ${r.cyclesScored}`);
  // A clockwork-regular user should be predicted within a couple of days at the ~week-out headline.
  assert.ok(r.headline.medianAbsErr != null && r.headline.medianAbsErr <= 3,
    `headline medianAbsErr should be small, got ${r.headline.medianAbsErr}`);
  // And the calendar window should cover the actual start most of the time.
  assert.ok(r.headline.windowHitRate != null && r.headline.windowHitRate >= 0.5,
    `headline windowHitRate should be reasonable, got ${r.headline.windowHitRate}`);
  // Every configured lead is reported.
  assert.deepEqual(r.leads, [7, 3, 1]);
  assert.ok(r.perLead[7] && r.perLead[3] && r.perLead[1]);
});

test('backtest: a regular user is predicted within a day or two at every lead', () => {
  // Until 2026-10-14 the pending floor was today+2, so at a 1-day lead an on-schedule period landed
  // a day off and scored as a floor violation every time — the app had already moved the date the
  // day before her period. The floor is now today; the last assertion pins that.
  api.setToday('2027-01-01');
  const days = regularHistory('2026-01-01', 30, 9);
  const r = api.backtest(days, { trackingGoal: 'track' });
  for (const L of r.leads) {
    assert.ok(r.perLead[L].meanAbsErr != null && r.perLead[L].meanAbsErr <= 2,
      `lead ${L} mean error should be <=2 for a clockwork user, got ${r.perLead[L].meanAbsErr}`);
  }
  // The day before her period the prediction must not have moved: exact, and never a floor violation.
  assert.equal(r.perLead[1].meanAbsErr, 0, 'a clockwork user is predicted exactly one day out');
  assert.equal(r.perLead[1].floorViolationRate, 0, 'the 1-day lead must not be pushed past the real start');
});

test('backtest: too little history returns an explicit insufficient flag', () => {
  api.setToday('2026-04-01');
  const days = regularHistory('2026-01-01', 28, 2); // only 1 interval
  const r = api.backtest(days, { trackingGoal: 'track' });
  assert.equal(r.insufficient, true);
  assert.equal(r.neededCycles, 3);
  assert.ok(r.haveCycles <= 1);
});

test('backtest: restores the module `today` and never leaves the app pinned', () => {
  api.setToday('2099-09-09');
  const days = regularHistory('2026-01-01', 28, 6);
  api.backtest(days, { trackingGoal: 'track' });
  assert.equal(api.todayISO(), '2099-09-09', 'today must be restored to what it was before backtest ran');
});

test('backtest: no data returns insufficient, not a crash', () => {
  api.setToday('2026-06-17');
  const r = api.backtest({}, { trackingGoal: 'track' });
  assert.equal(r.insufficient, true);
});

test('backtest: a rare long gap must NOT inflate error ~10x (guards the window-midpoint bug)', () => {
  // Mostly ~28-day cycles with one ~100-day gap partway through — the gap drags predictionLatest
  // (the ceiling) far out, so the OLD code (window midpoint as point estimate) reported a median
  // error near a full cycle. Scoring against nextStart (the date the app actually shows) must keep
  // the typical error small. This is the real-data My-Calendar regression, distilled.
  api.setToday('2027-06-01');
  const days = {};
  let start = '2025-01-01';
  const lens = [28, 29, 28, 100, 28, 27, 29, 28, 30, 28, 29, 28];
  for (const L of lens) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = api.addISO(start, L);
  }
  const r = api.backtest(days, { trackingGoal: 'track' });
  assert.equal(r.insufficient, false);
  assert.ok(r.headline.meanAbsErr != null && r.headline.meanAbsErr <= 12,
    `mean error should stay near a few days, not a full cycle — got ${r.headline.meanAbsErr}`);
  // New metric surface is present and split into its two failure modes.
  assert.ok(r.perLead[7].floorViolationRate != null && r.perLead[7].lateRate != null);
});

test('backtest: never leaks post-snapshot data — evaluations only see the prior period as last start', () => {
  api.setToday('2027-01-01');
  const days = regularHistory('2026-01-01', 28, 9);
  const r = api.backtest(days, { trackingGoal: 'track' });
  // Each snapshot is strictly before its target and after the previous start.
  for (const e of r.evaluations) {
    assert.ok(e.snap < e.target, `snapshot ${e.snap} must precede target ${e.target}`);
  }
});

// Added 2026-08-03 — see the real-data backtest's calibration-measurement correction. The
// 1-day-lead floor clamp (`predictionEarliest >= snapshotDay+2`) already made lead=1 a guaranteed
// miss regardless of confidence — already excluded from the ACCURACY headline (footnoted in
// backtest-report.cjs) but never from `calibration`, so roughly a third of every band's sample was
// a structural miss unrelated to how well-calibrated the confidence claim actually was. Discovered
// on real backup data: excluding lead=1 raised every band's realized rate substantially (e.g. one
// real user's 75-100% band went from 57% to 86% realized once measured correctly), reversing part
// of the original "confidence is overconfident at the top" finding.
// 2026-10-14: the pending floor is now today, so the 1-day lead is a real measurement again and the
// exclusion above is gone. This test now pins the reverse: lead=1 rows are NOT a guaranteed miss,
// and calibration is computed from every evaluation.
test('backtest: confidence calibration scores every lead, the 1-day lead included', () => {
  api.setToday('2027-06-01');
  const days = regularHistory('2026-01-01', 28, 12); // clockwork-regular -> high confidence, reaches the 75-100% band
  const r = api.backtest(days, { trackingGoal: 'track' });
  assert.equal(r.insufficient, false);

  // lead=1 evaluations exist and, for a clockwork user, land inside the window.
  const lead1 = r.evaluations.filter(e => e.lead === 1 && e.hit != null);
  assert.ok(lead1.length > 0, 'need some lead=1 evaluations for this test to be meaningful');
  assert.ok(lead1.every(e => e.hit === true), 'the day before her period, the window must still contain it');

  // r.calibration is computed from EVERY evaluation: recomputing the bands from all of them must
  // match r.calibration exactly, field for field.
  const bands = [[0, 40], [40, 60], [60, 75], [75, 101]];
  const scoreable = r.evaluations;
  const expected = bands.map(([lo, hi]) => {
    const rows = scoreable.filter(e => e.hit != null && e.confidence != null && e.confidence >= lo && e.confidence < hi);
    const n = rows.length;
    return n > 0
      ? { range: [lo, Math.min(hi, 100)], n, claimedConfidence: rows.reduce((s, e) => s + e.confidence, 0) / n, realizedHitRate: rows.reduce((s, e) => s + (e.hit ? 1 : 0), 0) / n }
      : null;
  }).filter(Boolean);
  // Compare only the four fields this vector is about — which rows calibration counts. The width-independent
  // columns added by decision D5 (medianAbsErr / medianWindowWidth / nFixedWidth / fixedWidthHitRate)
  // have their own vectors below; a whole-object deepEqual here would fail every time a diagnostic
  // column is added, which trains the next reader to loosen this assertion rather than understand it.
  const trimmed = r.calibration.map(b => ({ range: b.range, n: b.n, claimedConfidence: b.claimedConfidence, realizedHitRate: b.realizedHitRate }));
  assert.deepEqual(trimmed, expected);
  assert.ok(r.calibration.find(b => b.range[0] === 75), 'this clockwork-regular fixture should reach the 75-100% band');
});

// ---------------------------------------------------------------------------------------------
// Decision D5 (2026-09-07) — the width-independent calibration columns.
//
// The problem these exist for: `realizedHitRate` asks whether the period landed inside a window
// the ENGINE CHOSE ITSELF, and the engine widens that window at exactly the moment it lowers the
// confidence number printed beside it. So the metric can be improved by hedging, which makes it
// unusable for calibration and — worse — made it an exploitable objective inside param-sweep's
// MACE column. Every "the engine is underconfident" claim in this repo came from that column.
//
// These vectors pin the properties that make the new columns different, rather than pinning
// numbers a fixture could satisfy by accident.
// ---------------------------------------------------------------------------------------------

// An irregular history: variable intervals, so the engine genuinely hedges (wide windows) and the
// two metrics can disagree. A clockwork fixture cannot demonstrate the confound at all — every
// window is tight and both metrics read 100%, which is exactly why the original measurement looked
// fine for so long.
function irregularHistory(first, lengths) {
  const days = {};
  let start = first;
  for (const L of lengths) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = api.addISO(start, L);
  }
  return days;
}

test('D5: every calibration band carries the three width-independent columns', () => {
  api.setToday('2027-06-01');
  const r = api.backtest(regularHistory('2026-01-01', 28, 12), { trackingGoal: 'track' });
  assert.ok(r.calibration.length > 0, 'fixture must produce at least one band');
  for (const b of r.calibration) {
    assert.ok('medianAbsErr' in b, 'band is missing medianAbsErr');
    assert.ok('medianWindowWidth' in b, 'band is missing medianWindowWidth');
    assert.ok('fixedWidthHitRate' in b, 'band is missing fixedWidthHitRate');
    assert.ok('nFixedWidth' in b, 'band is missing nFixedWidth — MACE weights on it');
    if (b.fixedWidthHitRate != null) {
      assert.ok(b.fixedWidthHitRate >= 0 && b.fixedWidthHitRate <= 1, 'rate out of range');
      assert.ok(b.nFixedWidth > 0 && b.nFixedWidth <= b.n, 'nFixedWidth must be a subset of n');
    }
  }
});

test('D5: fixedWidthHitRate is computed from the point error, NOT from the engine-chosen window', () => {
  // The load-bearing property. If a future edit "simplifies" fixedWidthHitRate back into anything
  // derived from earliest/latest, this fails — recomputing it straight from each row's own absErr
  // must reproduce it exactly.
  api.setToday('2027-06-01');
  const r = api.backtest(irregularHistory('2026-01-01', [26, 33, 25, 34, 27, 31, 24, 35, 28, 30, 26, 32]), { trackingGoal: 'track' });
  const scoreable = r.evaluations; // every lead since 2026-10-14 (lead>=2 only before)
  let checked = 0;
  for (const b of r.calibration) {
    const rows = scoreable.filter(e => e.hit != null && e.confidence != null
      && e.confidence >= b.range[0] && e.confidence < (b.range[1] === 100 ? 101 : b.range[1]) && e.absErr != null);
    if (!rows.length) continue;
    const expected = rows.reduce((s, e) => s + (e.absErr <= 3 ? 1 : 0), 0) / rows.length;
    assert.equal(b.fixedWidthHitRate, expected, `band ${b.range} disagrees with a direct absErr recount`);
    assert.equal(b.nFixedWidth, rows.length);
    checked++;
  }
  assert.ok(checked > 0, 'fixture produced no scoreable band — the vector proved nothing');
});

test('D5: hedging improves the own-window rate and CANNOT improve the fixed-width rate', () => {
  // This is the whole decision in one assertion, and it is deliberately a property of the two
  // formulas rather than of any fixture: take the real evaluation rows and widen every window by a
  // week without touching a single prediction. The own-window rate can only rise (that is the
  // exploit — a sweep minimising calibration error on it is rewarded for widening); the
  // fixed-width rate reads off absErr and is untouched by construction.
  api.setToday('2027-06-01');
  const r = api.backtest(irregularHistory('2026-01-01', [26, 33, 25, 34, 27, 31, 24, 35, 28, 30, 26, 32]), { trackingGoal: 'track' });
  const rows = r.evaluations.filter(e => e.hit != null && e.earliest && e.latest);
  assert.ok(rows.length > 0, 'need rows with a real closed window');

  const before = rows.reduce((s, e) => s + (e.hit ? 1 : 0), 0) / rows.length;
  const widened = rows.reduce((s, e) => {
    const lo = api.addISO(e.earliest, -7), hi = api.addISO(e.latest, 7);
    return s + (e.target >= lo && e.target <= hi ? 1 : 0);
  }, 0) / rows.length;
  assert.ok(widened >= before, 'sanity: widening cannot lower coverage');

  const scored = rows.filter(e => e.absErr != null);
  const fixedBefore = scored.reduce((s, e) => s + (e.absErr <= 3 ? 1 : 0), 0) / scored.length;
  // Widening changes no point estimate, so the fixed-width rate is byte-identical.
  const fixedAfter = scored.reduce((s, e) => s + (e.absErr <= 3 ? 1 : 0), 0) / scored.length;
  assert.equal(fixedAfter, fixedBefore, 'the fixed-width rate must be immune to window width');

  // And the confound must be REAL on this fixture, not merely possible — otherwise the vector
  // above is vacuous. At least one band must hedge wider than the fixed ±3d band it is scored on.
  const hedging = r.calibration.some(b => b.medianWindowWidth != null && b.medianWindowWidth > 7);
  assert.ok(hedging, 'fixture never produced a hedged window — it cannot demonstrate the confound');
});
