// Tests for split conformal prediction intervals (added 2026-09-06).
//
// `conformalQuantile()`, `CONFORMAL_TARGET_COVERAGE` and `CONFORMAL_MIN_RESIDUALS` were implemented
// in engine.js (2026-09-06) and wired into two analyze() call sites — the
// variance-aware predictionLatest ceiling (replacing the old x1.15 multiplier) and the LH-surge
// floor buffer (replacing lutealSD()*1.5) — but shipped with NO test coverage at all. This file
// closes that gap: direct unit vectors for conformalQuantile() itself, plus one vector per call
// site pinning that the CONFORMAL_MIN_RESIDUALS threshold actually switches behavior between the
// conformal quantile and the pre-existing hand-tuned fallback.
//
// Every "conformal fires" vector here was negative-controlled by hand: temporarily forcing the
// `residuals.length>=CONFORMAL_MIN_RESIDUALS` check in engine.js to always take the null/fallback
// branch, confirming this file fails, then reverting.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

// ---- conformalQuantile() direct unit vectors ----

test('conformalQuantile CQ1: known array, exact rank computation', () => {
  // n=8, coverage=0.8 -> rank=ceil(9*0.8)=ceil(7.2)=8 -> sorted[7] (the max, since 8 is already sorted)
  assert.equal(api.conformalQuantile([1,2,3,4,5,6,7,8], 0.8), 8);
  // n=10, coverage=0.8 -> rank=ceil(11*0.8)=ceil(8.8)=9 -> sorted[8]=90
  assert.equal(api.conformalQuantile([10,20,30,40,50,60,70,80,90,100], 0.8), 90);
  // n=5, coverage=0.6 -> rank=ceil(6*0.6)=4 -> sorted[3]=4 (unsorted input, must sort internally)
  assert.equal(api.conformalQuantile([5,1,3,2,4], 0.6), 4);
});

test('conformalQuantile CQ2: empty/null input returns null, never 0 or NaN', () => {
  assert.equal(api.conformalQuantile([], 0.8), null);
  assert.equal(api.conformalQuantile(null, 0.8), null);
  assert.equal(api.conformalQuantile(undefined, 0.8), null);
});

test('conformalQuantile CQ3: single-element array returns that element regardless of coverage', () => {
  assert.equal(api.conformalQuantile([5], 0.8), 5);
  assert.equal(api.conformalQuantile([5], 0.1), 5);
  assert.equal(api.conformalQuantile([5], 0.99), 5);
});

test('conformalQuantile CQ4: all-identical values return that value (zero-width interval)', () => {
  assert.equal(api.conformalQuantile([3,3,3,3], 0.8), 3);
  assert.equal(api.conformalQuantile([0,0,0,0,0,0,0,0], 0.8), 0);
});

test('conformalQuantile CQ5: rank never exceeds n (clamped to the largest observed residual)', () => {
  // coverage=1 on n=3 -> rank=ceil(4*1)=4, clamped to n=3 -> sorted[2] (the max)
  assert.equal(api.conformalQuantile([1,2,9], 1), 9);
  assert.equal(api.conformalQuantile([1,2,9], 0), 1); // rank floored to 1 (never 0)
});

// ---- Call site 1: the variance-aware predictionLatest ceiling (engine.js ~1823-1835) ----
// Fixture: N confirmed-shift 28-day cycles (period + a Sensiplan 3-over-6 BBT rise at day 13),
// followed by an open current cycle, so `recent`/`filtered` (from rawIntervals) hold N-1 real
// intervals available to conformalQuantile — CONFORMAL_MIN_RESIDUALS=8 needs >=8 of them, hence the
// two fixture sizes below (9 vs 8 total starts -> 8 vs 7 intervals).
function addPeriod(days, s) { for (let i = 0; i < 5; i++) days[api.addISO(s, i)] = { flow: i < 3 ? 'medium' : 'light' }; }

test('analyze V189 (conformal ceiling, >=CONFORMAL_MIN_RESIDUALS): predictionLatest uses the empirical quantile, narrower than the old x1.15 formula would give', () => {
  api.setToday('2026-06-20');
  // 8 intervals, IQR-clean, mild spread (rMean=28.667, rStd=1.11<=2 so the ceiling-narrowing branch
  // is eligible): the old x1.15 formula would give round(28.667*1.15)=33 (lastStart+33); the
  // conformal quantile (residuals.length===8>=CONFORMAL_MIN_RESIDUALS) gives round(28.667+1.667)=30
  // instead (lastStart+30) — a real, measured behavior difference, not just a different code path
  // that happens to land on the same date.
  const starts = [];
  let d = '2026-01-01';
  [45, 27, 29, 28, 30, 27, 29, 28, 30].forEach(delta => { starts.push(d); d = api.addISO(d, delta); });
  starts.push(d);
  const days = {}; starts.forEach(s => addPeriod(days, s));
  const lastStart = starts[starts.length - 1];
  api.setToday(api.addISO(lastStart, 10));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.isHighlyIrregular, false);
  assert.equal(r.predictionLatest, api.addISO(lastStart, 30));       // conformal-quantile ceiling
  assert.notEqual(r.predictionLatest, api.addISO(lastStart, 33));    // NOT the old x1.15 ceiling
});

test('analyze V190 (conformal ceiling, <CONFORMAL_MIN_RESIDUALS): predictionLatest falls back to the old x1.15 formula byte-for-byte', () => {
  api.setToday('2026-06-20');
  // Same shape as V189 minus the last interval -> only 7 usable intervals, below
  // CONFORMAL_MIN_RESIDUALS=8, so this must reproduce the pre-conformal x1.15 formula exactly:
  // round(28.5*1.15)=33 (lastStart+33).
  const starts = [];
  let d = '2026-01-01';
  [45, 27, 29, 28, 30, 27, 29, 28].forEach(delta => { starts.push(d); d = api.addISO(d, delta); });
  starts.push(d);
  const days = {}; starts.forEach(s => addPeriod(days, s));
  const lastStart = starts[starts.length - 1];
  api.setToday(api.addISO(lastStart, 10));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.isHighlyIrregular, false);
  assert.equal(r.predictionLatest, api.addISO(lastStart, 33));       // old x1.15 fallback, unchanged
});

// ---- Call site 2: the LH-surge floor buffer (engine.js ~1873-1891) ----
// Fixture: N confirmed-shift 28-day cycles (13 low-BBT days + a rise, giving personalLuteal=15 and
// N lutealObs entries all equal to 15 -> lutealResiduals all 0, so the conformal buffer is
// ceil(0)=0), then a currently-open cycle with an early LH surge 2 days before "today" (within the
// [0,3]-day tightening window). The old lutealSD()*1.5 fallback buffer for this same data is 1 (see
// the vector's own comment) — a genuine, measured one-day difference in predictionEarliest.
function addShiftBbt(days, s, lowDays, highDays) {
  for (let i = 0; i < lowDays + highDays; i++) {
    const iso = api.addISO(s, i);
    const t = i < lowDays ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
  }
}
function lutealBufferFixture(nCycles) {
  const days = {};
  let s = '2026-01-01';
  for (let c = 0; c < nCycles; c++) {
    addPeriod(days, s);
    addShiftBbt(days, s, 13, 15);
    s = api.addISO(s, 28);
  }
  const lastStart = s;
  addPeriod(days, lastStart);
  const today = api.addISO(lastStart, 12);
  const surgeDate = api.addISO(today, -2);
  days[surgeDate] = { lh: 'peak' };
  return { days, lastStart, today };
}

test('analyze V191 (conformal luteal buffer, >=CONFORMAL_MIN_RESIDUALS): predictionEarliest uses the empirical (zero-width) quantile, not lutealSD()*1.5', () => {
  const { days, lastStart, today } = lutealBufferFixture(10); // 10 confirmed cycles -> lutealObs.length===10
  api.setToday(today);
  const r = api.analyze(days, 'track', null);
  assert.equal(r.pendingTightenedBy, 'lh-surge');
  assert.equal(r.personalLuteal, 15);
  // conformal buffer = ceil(conformalQuantile([0,0,...,0], 0.8)) = ceil(0) = 0
  assert.equal(r.predictionEarliest, api.addISO(lastStart, 26));
  // the old lutealSD()*1.5 fallback would have given buffer=1, one day earlier — must NOT match it
  assert.notEqual(r.predictionEarliest, api.addISO(lastStart, 25));
});

test('analyze V192 (conformal luteal buffer, <CONFORMAL_MIN_RESIDUALS): predictionEarliest falls back to lutealSD()*1.5 byte-for-byte', () => {
  const { days, lastStart, today } = lutealBufferFixture(7); // 7 confirmed cycles -> lutealObs.length===7, below threshold
  api.setToday(today);
  const r = api.analyze(days, 'track', null);
  assert.equal(r.pendingTightenedBy, 'lh-surge');
  assert.equal(r.personalLuteal, 15);
  // lutealSD([15]x7, 28): sampleSD=0, w=7/10=0.7, blended=0.7*0+0.3*1.6=0.48 -> buffer=ceil(0.48*1.5)=ceil(0.72)=1
  assert.equal(r.predictionEarliest, api.addISO(lastStart, 25));
});
