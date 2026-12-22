// nextPeriodHeadline (src/cycleHeadline.js) — the sub-line under «روزِ N سیکل» on the Calendar tab.
//
// Written 2026-08-18 during the review of fd38ec7, which had never had a human review pass. That
// commit was sound — it correctly stopped the app claiming "late" without a confirmed ovulation —
// but its soft state had NO LOWER BOUND: the condition is
// `diff(today, addISO(lastStart, cycleLength)) <= 1`, and diff(a,b) is b-a, so once past the
// projected date it stays true forever. A calendar-only user (80-90% of sessions) 60+ days out
// kept reading «ممکنه همین روزها شروع بشه» indefinitely, while the engine had already set
// unusuallyLongCycle and was already feeding it into the low-confidence branch.
//
// Pure function, so this bundles the module directly — no jsdom, no mounting Calendar (which would
// pull components.jsx and the whole DayEditor tree to test four string branches).
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

let headline;
async function load() {
  if (headline) return headline;
  const out = await esbuild.build({
    stdin: {
      contents: "import { nextPeriodHeadline } from '../src/cycleHeadline.js';\nglobalThis.__h = nextPeriodHeadline;",
      resolveDir: process.cwd() + '/test',
      loader: 'js',
    },
    bundle: true, write: false, format: 'esm', platform: 'node',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  headline = globalThis.__h;
  return headline;
}

// A confirmed-ovulation user 5 days out. lastStart+cycleLength = 2026-08-29.
const base = { hasData: true, predictionPending: false, daysToNext: 5,
  lastStart: '2026-08-01', cycleLength: 28, unusuallyLongCycle: false };

test('no data yields no label', async () => {
  const h = await load();
  assert.deepEqual(h({ hasData: false }, '2026-08-18'), { label: null, overdue: false, soft: false });
  assert.deepEqual(h(undefined, '2026-08-18'), { label: null, overdue: false, soft: false });
});

test('confirmed ovulation past the projected date reads as overdue', async () => {
  const h = await load();
  const r = h({ ...base, daysToNext: -3 }, '2026-09-01');
  assert.equal(r.overdue, true);
  assert.equal(r.soft, false);
  assert.ok(r.label.includes('گذشته'));
});

test('"late" is never claimed while predictionPending — there is no luteal clock to be late against', async () => {
  const h = await load();
  const r = h({ ...base, predictionPending: true, daysToNext: -3 }, '2026-09-01');
  assert.equal(r.overdue, false, 'overdue must stay gated on !predictionPending');
  assert.equal(r.soft, true);
  assert.ok(!r.label.includes('گذشته'));
});

test('ESC-1: pending, at the projected date, engine has not flagged the cycle → soft phrase', async () => {
  const h = await load();
  const r = h({ ...base, predictionPending: true, daysToNext: 2 }, '2026-08-29');
  assert.equal(r.soft, true);
  assert.equal(r.label, 'ممکنه همین روزها شروع بشه');
});

test('ESC-2: pending, long past the date, unusuallyLongCycle set → ESCALATES', async () => {
  const h = await load();
  const r = h({ ...base, predictionPending: true, daysToNext: 2, unusuallyLongCycle: true }, '2026-10-20');
  assert.equal(r.soft, true, 'still the soft slot — escalating must not turn it into "overdue"');
  assert.equal(r.label, 'این سیکل از حالت معمولِ خودت طولانی‌تر شده');
  assert.ok(!r.label.includes('گذشته'), 'the escalated line must still not claim lateness');
});

test('ESC-3 regression: escalation keys on the engine flag, never on elapsed days', async () => {
  const h = await load();
  // 50+ days past the projected date, but the engine has NOT set unusuallyLongCycle. The UI must
  // not invent a judgement the engine declined to make — and since 2026-12-21 (rule 5, prereview K2)
  // it no longer says "any day now" this far out either: no second line at all.
  const r = h({ ...base, predictionPending: true, daysToNext: 2, unusuallyLongCycle: false }, '2026-10-20');
  assert.equal(r.label, null);
  assert.equal(r.soft, true, 'withholding the line is still the soft state: nothing may restate a date');
});

// ---------------------------------------------------------------------------------------------
// RULE 5 (2026-12-21, clinical pre-review K2 Finding A): mayStartSoon has
// limits. `pend` is pending and on the projected date (lastStart 2026-08-01 + 28 = 2026-08-29).
const MAY = 'ممکنه همین روزها شروع بشه';
const pend = { ...base, predictionPending: true, daysToNext: 0 };

test('MSS-1: no mayStartSoon on a working hormonal IUD/implant or pill/patch/ring', async () => {
  const h = await load();
  for (const m of ['larc', 'shortActing']) {
    const r = h({ ...pend, contraceptionActive: true, contraceptionMethod: m, contraception: true }, '2026-08-29');
    assert.equal(r.label, null, m);
    assert.equal(r.soft, true, m);
  }
  // Controls: a copper IUD (ovulation intact) and a method she has stopped keep the line.
  assert.equal(h({ ...pend, contraceptionActive: true, contraceptionMethod: 'copperIud' }, '2026-08-29').label, MAY);
  assert.equal(h({ ...pend, contraceptionActive: false, contraceptionMethod: 'larc' }, '2026-08-29').label, MAY);
});

test('MSS-2: no mayStartSoon beside noPeriodNote, perimenopausePregnancyNote or possiblePregnancy', async () => {
  const h = await load();
  for (const extra of [{ noPeriodNote: { daysSince: 70, threshold: 60 } },
                       { perimenopausePregnancyNote: { daysSince: 62 } },
                       { possiblePregnancy: true }]) {
    assert.equal(h({ ...pend, ...extra }, '2026-08-29').label, null, JSON.stringify(extra));
  }
  assert.equal(h(pend, '2026-08-29').label, MAY, 'control: none of the three set');
});

test('MSS-3: capped at her longest logged cycle + 5 (the unusuallyLongCycle anchor and buffer)', async () => {
  const h = await load();
  const a = { ...pend, cycleIntervals: [27, 28, 34] };   // longest 34 -> last day shown is cycle day 39
  assert.equal(h(a, addDays('2026-08-01', 38)).label, MAY, 'cycle day 39 = 34 + 5: still shown');
  assert.equal(h(a, addDays('2026-08-01', 39)).label, null, 'cycle day 40: gone');
  // The longest cycle, not the mean: 28 + 5 = 33 would already have dropped it at day 39.
  assert.equal(h({ ...a, cycleLength: 28 }, addDays('2026-08-01', 38)).label, MAY);
});

test('MSS-4: with no completed cycle the cap is cycleLength + 5', async () => {
  const h = await load();
  const a = { ...pend, cycleIntervals: [], cycleLength: 30 };
  assert.equal(h(a, addDays('2026-08-01', 34)).label, MAY, 'cycle day 35 = 30 + 5');
  assert.equal(h(a, addDays('2026-08-01', 35)).label, null, 'cycle day 36');
});

test('MSS-5: unusuallyLongCycle still escalates past the cap, and wins over every rule-5 gate', async () => {
  const h = await load();
  const r = h({ ...pend, cycleIntervals: [28, 28, 28], unusuallyLongCycle: true, noPeriodNote: { daysSince: 70, threshold: 60 } },
    addDays('2026-08-01', 80));
  assert.equal(r.label, 'این سیکل از حالت معمولِ خودت طولانی‌تر شده');
});

test('MSS-6: the headline buffer is engine.js LONG_CYCLE_BUFFER_DAYS', () => {
  const fs = require('node:fs');
  const eng = fs.readFileSync(__dirname + '/../src/engine.js', 'utf8').match(/LONG_CYCLE_BUFFER_DAYS\s*=\s*(\d+)/);
  const hl = fs.readFileSync(__dirname + '/../src/cycleHeadline.js', 'utf8').match(/MAY_START_SOON_BUFFER_DAYS\s*=\s*(\d+)/);
  assert.ok(eng && hl, 'both anchors must match');
  assert.equal(hl[1], eng[1]);
});

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}

test('before the projected date the countdown is used, hedged only while pending', async () => {
  const h = await load();
  const pending = h({ ...base, predictionPending: true, daysToNext: 9 }, '2026-08-10');
  assert.equal(pending.soft, false);
  assert.ok(pending.label.startsWith('حدود '), 'a pending countdown is hedged with «حدود»');
  const firm = h({ ...base, daysToNext: 9 }, '2026-08-10');
  assert.ok(!firm.label.startsWith('حدود '), 'a confirmed countdown is not hedged');
  const today = h({ ...base, daysToNext: 0 }, '2026-08-29');
  assert.equal(today.label, 'طبق پیش‌بینی، پریودت امروز شروع می‌شه');
  assert.equal(today.soft, true, 'the due-day label is a full sentence: Calendar must not append «تا پریود بعدی»');
});

// ---------------------------------------------------------------------------------------------
// THE ACCURACY FLOOR (2026-09-21). Insights had promised, in copy, that past a mean error of
// ACCURACY_STOP_PREDICTING_DAYS the app stops offering a date and shows her real range instead —
// and `canPredict` had exactly two readers, both inside Insights.jsx, both picking a string. The
// Calendar kept printing «حدود N روز دیگه». These vectors pin the promise on the surface that
// makes it visible, and pin the ONE case where the floor must NOT fire.
//
// `intervals` below are leave-one-out scored by summarizeCycleAccuracy: WILD means a mean absolute
// error well over the 7-day floor, TIGHT means well under it. Anything between them is untested on
// purpose — the boundary itself is cycle-accuracy.test.js's job, not this file's.
const WILD = [21, 45, 26, 52, 24, 48];   // mean abs error ~14.8 -> canPredict false
const TIGHT = [28, 28, 29, 27, 28];      // mean abs error ~0.5  -> canPredict true

// lastStart+cycleLength = 2026-09-17, comfortably past `today`, so rule 2's soft state is not what
// is being measured here.
const pendingBase = { hasData: true, predictionPending: true, daysToNext: 16,
  lastStart: '2026-08-20', cycleLength: 28, unusuallyLongCycle: false,
  predictionEarliest: '2026-09-05', predictionLatest: '2026-09-25' };

test('AF-1: over the accuracy floor, the Calendar shows the range instead of a date', async () => {
  const h = await load();
  const r = h({ ...pendingBase, cycleIntervals: WILD }, '2026-09-01');
  assert.ok(r.label.includes('احتمالاً بین'), `expected the range phrase, got: ${r.label}`);
  assert.ok(!r.label.includes('حدود'), 'must not still be the approximate-countdown line');
  assert.equal(r.overdue, false);
  assert.equal(r.soft, true,
    'soft is load-bearing: Calendar renders the soft slot as a whole sentence with no «تا پریود بعدی» suffix');
});

test('AF-2: under the floor, nothing changes — the approximate countdown still shows', async () => {
  const h = await load();
  const r = h({ ...pendingBase, cycleIntervals: TIGHT }, '2026-09-01');
  assert.ok(r.label.includes('حدود'), `expected the approximate countdown, got: ${r.label}`);
  assert.equal(r.soft, false);
});

test('AF-3: a CONFIRMED-ovulation prediction keeps its date however much her cycle length varies', async () => {
  const h = await load();
  // The estimator here is shift.firstHigh + personalLuteal, not her mean interval, so her interval
  // spread is not this prediction's error. Suppressing a good anchored date because her cycles are
  // irregular is the exact inversion this gate exists to prevent.
  const r = h({ ...pendingBase, predictionPending: false, cycleIntervals: WILD }, '2026-09-01');
  assert.ok(!r.label.includes('احتمالاً بین'), 'the floor must not reach the anchored branch');
  assert.equal(r.soft, false);
  assert.equal(r.overdue, false);
});

test('AF-4: too little history to measure error is not a licence to withhold the date', async () => {
  const h = await load();
  // enoughData false must fall through, not fail closed into the range: a new user has no measured
  // error, and showing her a range on that basis would read as "your cycle is unpredictable".
  const r = h({ ...pendingBase, cycleIntervals: [28] }, '2026-09-01');
  assert.ok(r.label.includes('حدود'), `expected the approximate countdown, got: ${r.label}`);
});

test('AF-5: the floor needs the engine own window — no window, no invented range', async () => {
  const h = await load();
  const r = h({ ...pendingBase, predictionLatest: null, cycleIntervals: WILD }, '2026-09-01');
  assert.ok(!r.label.includes('احتمالاً بین'),
    'the range must come from predictionEarliest/predictionLatest, never from UI-side math');
});

// AF-6 (2026-10-14): the engine's pending floor moved from today+2 to today, so the window can open
// TODAY. «احتمالاً بین ۰ تا N روز دیگه» is not a sentence anyone says; it reads «احتمالاً تا N روز دیگه».
test('AF-6: a range that opens today reads "within N days", never "between 0 and N"', async () => {
  const h = await load();
  const r = h({ ...pendingBase, predictionEarliest: '2026-09-01', cycleIntervals: WILD }, '2026-09-01');
  assert.equal(r.label, 'احتمالاً تا ۲۴ روز دیگه');
  assert.equal(r.soft, true);
  const later = h({ ...pendingBase, cycleIntervals: WILD }, '2026-09-01');
  assert.ok(later.label.includes('احتمالاً بین'), 'a window opening later still shows the from-to range');
});
