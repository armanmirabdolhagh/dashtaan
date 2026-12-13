// Guards engine.js latenessContext / opkStartDay (2026-11-01, plan step 7). Boundary vectors for
// LATE_CONTEXT_MIN_CYCLES, OPK_MIN_CYCLES and OPK_DAYS_BEFORE_PERIOD, plus one real analyze() path.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const E = loadEngine();
const hist = lens => lens.map((cycleLen, i) => ({ start: `2026-0${(i % 9) + 1}-01`, periodLen: 5, cycleLen }));
const base = (lens, extra = {}) => ({ hasData: true, predictionsSuspended: false, lastStart: '2026-10-01', cycleLength: 28,
  regularity: 'regular', contraception: false, cycleHistory: hist(lens), cycleIntervals: [...lens], ...extra });

test('latenessContext: nothing before the usual date, nothing while predictions are suspended', () => {
  const a = base([28, 29, 27]);
  assert.equal(E.latenessContext(a, '2026-10-29'), null, 'day 0 past usual is not late');
  assert.equal(E.latenessContext({ ...a, predictionsSuspended: true }, '2026-11-05'), null);
  assert.equal(E.latenessContext({ ...a, hasData: false }, '2026-11-05'), null);
  assert.equal(E.latenessContext(a, '2026-10-30').daysPast, 1);
});

test('latenessContext: below LATE_CONTEXT_MIN_CYCLES it says only that there are too few cycles', () => {
  assert.equal(E.LATE_CONTEXT_MIN_CYCLES, 3);
  const two = E.latenessContext(base([28, 34]), '2026-11-02');
  assert.deepEqual(two, { daysPast: 4, longestPast: null, verdict: 'tooFewCycles' });
  const three = E.latenessContext(base([28, 34, 27]), '2026-11-02');
  assert.notEqual(three.verdict, 'tooFewCycles', 'exactly at the minimum, it judges');
});

test('latenessContext: within her own longest delay vs beyond it', () => {
  const a = base([27, 28, 33, 29, 28]); // longest is 5 days past a 28-day usual
  assert.equal(E.latenessContext(a, '2026-11-02').verdict, 'withinUsual');   // 4 days past
  assert.equal(E.latenessContext(a, '2026-11-03').verdict, 'withinUsual');   // 5 days past: boundary
  assert.equal(E.latenessContext(a, '2026-11-04').verdict, 'beyondUsual');   // 6 days past
  assert.equal(E.latenessContext(a, '2026-11-04').longestPast, 5);
  // 2026-12-05 (worklist item 5): no `usualShift`. A median absolute deviation hid the spread
  // irregular users have («about 2 days» for a 25–41-day user); the verdict answers the question.
  assert.equal('usualShift' in E.latenessContext(a, '2026-11-04'), false);
});

test('opkStartDay: cycle length minus 17, from the shortest cycle when cycles vary', () => {
  assert.equal(E.OPK_DAYS_BEFORE_PERIOD, 17);
  assert.equal(E.OPK_MIN_CYCLES, 2);
  assert.deepEqual(E.opkStartDay(base([28, 28])), { startCycleDay: 11, startDate: '2026-10-11', basis: 'usual' });
  assert.equal(E.opkStartDay(base([28])), null, 'one cycle is not enough');
  const irregular = E.opkStartDay(base([35, 26, 41], { regularity: 'irregular' }));
  assert.deepEqual(irregular, { startCycleDay: 9, startDate: '2026-10-09', basis: 'shortest' });
  assert.equal(E.opkStartDay(base([21, 18], { regularity: 'irregular' })).startCycleDay, 1, 'never before day 1');
});

test('opkStartDay: absent on hormonal contraception (no surge to find); a copper IUD does not block it', () => {
  assert.equal(E.opkStartDay(base([28, 28], { contraception: true })), null);
  assert.ok(E.opkStartDay(base([28, 28], { contraception: false, contraceptionActive: true, contraceptionMethod: 'copperIud' })));
  assert.equal(E.opkStartDay(base([28, 28], { predictionsSuspended: true })), null);
});

test('real path: analyze() output feeds both functions', () => {
  const days = {};
  for (const start of ['2026-06-01', '2026-06-29', '2026-07-27', '2026-08-24', '2026-09-21']) {
    for (let k = 0; k < 4; k++) days[E.addISO(start, k)] = { flow: 'medium' };
  }
  const a = E.analyze(days, 'track', 'established');
  assert.ok(a.hasData);
  const late = E.latenessContext(a, E.addISO(E.addISO(a.lastStart, a.cycleLength), 3));
  assert.equal(late.daysPast, 3);
  assert.equal(late.verdict, 'beyondUsual', 'perfectly regular 28-day cycles: 3 days past is beyond her own range');
  assert.equal(E.opkStartDay(a).startCycleDay, a.cycleLength - 17);
});

// 2026-12-05 (worklist item 3): the personal answers read the IQR-FILTERED intervals the forecast
// uses (a.cycleIntervals), not raw a.cycleHistory, which keeps bleed-to-bleed splits. A real
// backup's 8-day split made opkStartDay answer "start on cycle day 1" for months.
test('real path: an 8-day bleed-to-bleed split does not drive the OPK day to cycle day 1', () => {
  const days = {};
  let s = '2026-01-01';
  const starts = [s];
  for (const g of [26, 33, 29, 8, 23, 35, 30]) { s = E.addISO(s, g); starts.push(s); }
  for (const st of starts) for (let k = 0; k < 5; k++) days[E.addISO(st, k)] = { flow: 'medium' };
  E.setToday(E.addISO(starts.at(-1), 9));
  const a = E.analyze(days, 'track', null);
  assert.ok(a.cycleHistory.some(c => c.cycleLen === 8), 'fixture: the raw history carries the split');
  assert.ok(!a.cycleIntervals.includes(8), 'fixture: the filtered intervals do not');
  assert.equal(a.regularity, 'irregular', 'fixture: irregular, so the SHORTEST cycle is used');
  const opk = E.opkStartDay(a);
  assert.equal(opk.basis, 'shortest');
  assert.equal(opk.startCycleDay, 23 - E.OPK_DAYS_BEFORE_PERIOD, 'shortest filtered cycle (23) - 17, not day 1');
  const late = E.latenessContext(a, E.addISO(starts.at(-1), 40));
  assert.equal(late.longestPast, 35 - a.cycleLength);
  E.setToday(null);
});

test('recent cycles come from cycleIntervals: a split present only in cycleHistory is ignored', () => {
  const a = base([28, 28, 28], { regularity: 'irregular', cycleHistory: hist([28, 8, 28, 28]) });
  assert.equal(E.opkStartDay(a).startCycleDay, 11);
});
