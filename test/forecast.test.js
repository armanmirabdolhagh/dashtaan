// Tests for src/forecast.js — the projected period / fertile / PMS windows the calendar paints and
// DayEditor's tab order now reacts to.
//
// This projection used to live inline in tabs/Calendar.jsx, reachable only by mounting a calendar.
// It moved out on 2026-09-14 because a second consumer appeared; these vectors exist so the move
// is provably value-for-value, and so the "predictions are suspended" case can never quietly start
// projecting off stale pre-pregnancy history again.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { forecastWindows, dayForecast, currentFertileWindow, calendarFertileWindow, fertileTintApplies, claimablePhase, measuredIrregularity } = require(path.join(__dirname, '..', 'src', 'forecast.js'));

const { loadEngine } = require('./extract-engine.js');
const api = loadEngine();

// A plain 28/5 cycle whose last period started 2026-09-01, shaped like analyze()'s output, so every
// expected date below is hand-checkable. The engine's calendar-only window for a 28-day cycle is
// start+8 .. start+15 (max(0, 28−14−6) and max(0, 28−14+1)), so: current window 2026-09-09..16,
// next period 2026-09-29, next window 2026-10-07..14.
const REGULAR = {
  hasData: true, predictionsSuspended: false,
  lastStart: '2026-09-01', nextStart: '2026-09-29', cycleLength: 28, periodLength: 5, pmsDays: 4,
  fertileStart: '2026-09-09', fertileEnd: '2026-09-16', calendarFertileOffsets: { from: 8, to: 15 },
};

test('forecastWindows: periods from nextStart, fertile windows from the engine, PMS before each start', () => {
  const { predictedPeriod, fertile, pms } = forecastWindows(REGULAR);
  for (const iso of ['2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03']) {
    assert.ok(predictedPeriod.has(iso), `${iso} should be a predicted period day`);
  }
  assert.ok(!predictedPeriod.has('2026-10-04'), 'periodLength is exclusive at the far end');
  assert.ok(!predictedPeriod.has('2026-09-28'), 'and the prediction starts AT nextStart, not before');
  for (let d = 9; d <= 16; d++) assert.ok(fertile.has(`2026-09-${String(d).padStart(2, '0')}`), `09-${d} is in the current window`);
  assert.ok(!fertile.has('2026-09-08') && !fertile.has('2026-09-17'), 'the current window is exactly fertileStart..fertileEnd');
  for (let d = 7; d <= 14; d++) assert.ok(fertile.has(`2026-10-${String(d).padStart(2, '0')}`), `10-${d} is in the next window`);
  assert.ok(!fertile.has('2026-10-06') && !fertile.has('2026-10-15'), 'future windows use the engine offsets exactly');
  for (const iso of ['2026-09-25', '2026-09-26', '2026-09-27', '2026-09-28']) {
    assert.ok(pms.has(iso), `${iso} should be in the PMS zone`);
  }
  assert.ok(!pms.has('2026-09-29'), 'the predicted start is a period day, not a PMS day');
  // Four cycles are projected, so a user paging several months ahead still sees tinting.
  assert.ok(predictedPeriod.has('2026-12-22'), 'the fourth projected cycle must be present');
});

// The bug this module had until 2026-09-24, on REAL engine output: a late thermal shift moves
// nextStart and the fertile window, and the grid ignored both. Negative control: the old
// lastStart+cycleLength / start−14 projection fails every assertion below (it painted the period
// from 2026-09-27 and the window 2026-09-08..14, leaving 15–19 unpainted for a «prevent» user).
test('forecastWindows: on real analyze() output the grid agrees with the headline and phase card', () => {
  const days = {};
  const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', '2026-08-30']) {
    for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  }
  for (let cd = 6; cd <= 26; cd++) {  // temperature rises late, on cycle day 21
    const iso = add('2026-08-30', cd - 1);
    days[iso] = { ...(days[iso] || {}), bbt: cd < 21 ? 36.30 + (cd % 3) * 0.03 : 36.75, _m: 1 };
  }
  api.setToday('2026-09-24');
  const a = api.analyze(days, 'prevent');
  api.setToday(null);
  assert.equal(a.isOvulationConfirmed, true, 'fixture sanity: the late shift is confirmed');
  assert.notEqual(a.nextStart, add(a.lastStart, a.cycleLength), 'fixture sanity: the shift moved nextStart');
  const { predictedPeriod, fertile } = forecastWindows(a);
  const firstPredicted = [...predictedPeriod].sort()[0];
  assert.equal(firstPredicted, a.nextStart, 'the first painted period day is the date the headline counts down to');
  for (let iso = a.fertileStart; iso <= a.fertileEnd; iso = add(iso, 1)) {
    assert.ok(fertile.has(iso), `${iso} is fertile per the engine and must be painted`);
  }
  assert.ok(!fertile.has(add(a.fertileStart, -1)), 'and the window does not open before the engine says');
});

test('forecastWindows: no data or suspended predictions projects NOTHING — an empty set, not a guess', () => {
  // Calendar.jsx's own comment: projecting a.lastStart/a.cycleLength through a pregnancy paints
  // confident-looking dots off stale pre-pregnancy history. Empty is the honest answer.
  for (const a of [null, undefined, {}, { ...REGULAR, hasData: false },
                   { ...REGULAR, predictionsSuspended: true }]) {
    const { predictedPeriod, fertile, pms } = forecastWindows(a);
    assert.equal(predictedPeriod.size, 0);
    assert.equal(fertile.size, 0);
    assert.equal(pms.size, 0);
  }
});

test('dayForecast: a day is "bleeding" when it is PREDICTED or when she actually logged flow', () => {
  assert.deepEqual(dayForecast(REGULAR, '2026-09-29', null), { bleeding: true, fertile: false, pms: false });
  assert.deepEqual(dayForecast(REGULAR, '2026-09-15', null), { bleeding: false, fertile: true, pms: false });
  assert.deepEqual(dayForecast(REGULAR, '2026-09-20', null), { bleeding: false, fertile: false, pms: false });
  // Real logged flow on a day the app predicted nothing. This is the half that keeps working when
  // predictions are suspended, which is the whole reason it is an OR and not a fallback.
  assert.deepEqual(dayForecast(REGULAR, '2026-09-20', { flow: 'light' }),
    { bleeding: true, fertile: false, pms: false });
  assert.deepEqual(dayForecast({ ...REGULAR, predictionsSuspended: true }, '2026-09-20', { flow: 'heavy' }),
    { bleeding: true, fertile: false, pms: false },
    'a postpartum woman who is actually bleeding is bleeding, whatever the forecast says');
  // A missing entry, and an entry with no flow key, are both "not bleeding" rather than a throw —
  // DayEditor calls this for every day including ones with nothing on them.
  assert.equal(dayForecast(REGULAR, '2026-09-20', undefined).bleeding, false);
  assert.equal(dayForecast(REGULAR, '2026-09-20', { energy: 3 }).bleeding, false);
});

// While fertile signs are seen but ovulation is not yet confirmed (the engine's 'pending' state),
// analyze() reports fertileEnd as TOMORROW, rolling forward daily. Painted as-is, the days after
// tomorrow looked not-fertile to a user avoiding pregnancy (2026-09-25). The window must stay open
// to the day before the predicted period until the shift is confirmed.
// Negative control: dropping the `open` branch of currentFertileWindow fails with the window ending
// the day after "today".
test('forecastWindows: an unconfirmed (pending) fertile window stays open until the predicted period', () => {
  const days = {};
  const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', '2026-08-30']) {
    for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  }
  for (let cd = 6; cd <= 16; cd++) { const iso = add('2026-08-30', cd - 1); days[iso] = { ...(days[iso] || {}), bbt: 36.30 + (cd % 3) * 0.03, _m: 1 }; }
  for (const cd of [13, 14, 15]) { const iso = add('2026-08-30', cd - 1); days[iso] = { ...days[iso], mucus: 'eggwhite', lh: 'positive' }; }
  const today = add('2026-08-30', 15);
  api.setToday(today);
  const a = api.analyze(days, 'prevent');
  api.setToday(null);
  assert.equal(a.ovulationStatus, 'pending', 'fixture sanity: signs seen, no confirmed shift');
  assert.equal(a.fertileEnd, add(today, 1), 'fixture sanity: the engine rolls the end to tomorrow');
  const win = currentFertileWindow(a);
  assert.equal(win.open, true);
  assert.equal(win.end, add(a.nextStart, -1), 'open until the day before the predicted period');
  const { fertile } = forecastWindows(a);
  for (let iso = a.fertileStart; iso < a.nextStart; iso = add(iso, 1)) {
    assert.ok(fertile.has(iso), `${iso} is not known to be infertile and must be painted fertile`);
  }
});

test('currentFertileWindow: a confirmed window is exactly the engine’s, and closed', () => {
  const win = currentFertileWindow({ ...REGULAR, ovulationStatus: 'confirmed' });
  assert.deepEqual(win, { start: '2026-09-09', end: '2026-09-16', estimateStart: '2026-09-09', estimateEnd: '2026-09-16', open: false, mode: 'conservative',
    basis: 'temperature', unconfirmed: false, unconfirmedFrom: null, heldForShift: false });
  assert.equal(currentFertileWindow({ ...REGULAR, predictionsSuspended: true }), null);
});

// Users' report 2026-10-05: DayEditor reorders its tabs in the PMS window, so dayForecast must say
// which days are PMS days (the 4 days before nextStart in REGULAR).
test('dayForecast: pms is true on the days before a predicted start, false on the start itself', () => {
  assert.equal(dayForecast(REGULAR, '2026-09-25', null).pms, true);
  assert.equal(dayForecast(REGULAR, '2026-09-28', null).pms, true);
  assert.equal(dayForecast(REGULAR, '2026-09-24', null).pms, false);
  assert.equal(dayForecast(REGULAR, '2026-09-29', null).pms, false);
});

// 2026-12-05 (worklist item 6): once the expected date has passed with no period, the engine floors
// a pending `nextStart` at TODAY, so cycle 0's PMS band (the pmsDays before nextStart) was painted on
// the days BEFORE TODAY — lived days, sliding backwards one day per night, overlapping whatever she
// actually lived. claimablePhase() already refuses to call that PMS. No cycle-0 band from the day
// after the expected date; future cycles keep theirs; before and on the expected date nothing moves.
// Negative control: drop the `pastExpected` skip in forecastWindows and the first loop fails.
test('forecastWindows: no current-cycle PMS band once the expected date has passed without a period', () => {
  const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const days = {};
  const last = '2026-08-30';
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', last]) {
    for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  }
  const at = cycleDay => { api.setToday(add(last, cycleDay - 1)); const a = api.analyze(days, 'track'); api.setToday(null); return a; };
  const expected = add(last, 28);

  for (const cd of [30, 33, 40]) {
    const a = at(cd), today = add(last, cd - 1);
    assert.equal(a.predictionPending, true, `fixture sanity (cycle day ${cd}): no confirmed shift`);
    assert.equal(a.nextStart, today, `fixture sanity (cycle day ${cd}): nextStart floored at today`);
    const { pms } = forecastWindows(a);
    for (const iso of pms) assert.ok(iso > today, `cycle day ${cd}: ${iso} is a lived day painted PMS`);
    assert.ok(pms.has(add(a.nextStart, a.cycleLength - 1)), `cycle day ${cd}: the NEXT cycle keeps its PMS band`);
  }
  // Before and on the expected date: the band is the pmsDays before it, as always.
  for (const cd of [25, 29]) {
    const a = at(cd);
    assert.equal(a.nextStart, expected, `fixture sanity (cycle day ${cd})`);
    const { pms } = forecastWindows(a);
    for (let i = 1; i <= a.pmsDays; i++) assert.ok(pms.has(add(expected, -i)), `cycle day ${cd}: ${add(expected, -i)} is PMS`);
  }
});

// 2026-12-06: no PMS band on a WORKING hormonal method. There is no natural luteal phase on it,
// and pmsClaimApplies() already keeps the word PMS off every surface, so the band was the one place the
// calendar contradicted the text. A missed dose or emergency contraception brings it back (the method may
// have failed); the fertile tint is NOT touched on any of them (2026-09-25 decision, explainer §14).
// Negative control: drop `pmsBand &&` in forecastWindows and the first assertion fails.
test('forecastWindows: no PMS band on a working hormonal method; back after a missed dose or EC; fertile tint kept', () => {
  const working = { ...REGULAR, contraception: true, contraceptionActive: true };
  const w = forecastWindows(working);
  assert.equal(w.pms.size, 0, 'a working hormonal method draws no PMS band');
  assert.deepEqual([...w.fertile].sort(), [...forecastWindows(REGULAR).fertile].sort(), 'the fertile tint is unchanged');
  assert.deepEqual([...w.predictedPeriod].sort(), [...forecastWindows(REGULAR).predictedPeriod].sort(), 'the predicted bleed is unchanged');
  assert.ok(forecastWindows({ ...working, missedDoseActive: true }).pms.size > 0, 'a missed dose brings the band back');
  assert.ok(forecastWindows({ ...working, emergencyContraceptionActive: true }).pms.size > 0, 'emergency contraception brings the band back');
  // A copper IUD is contraceptionActive but not `contraception` (hormonal-only): her luteal phase is intact.
  assert.ok(forecastWindows({ ...REGULAR, contraception: false, contraceptionActive: true }).pms.size > 0, 'copper IUD keeps the band');
  assert.equal(dayForecast(working, '2026-09-25', null).pms, false, 'dayForecast agrees');
});

test('forecastWindows: the PMS rule reads the real analyze() fields (shortActing, then a missed dose)', () => {
  const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const days = {};
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', '2026-08-30']) {
    for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  }
  api.setToday('2026-09-10');
  const method = { method: 'shortActing', since: '2026-04-01', stoppedAt: null };
  const on = api.analyze(days, 'track', null, false, null, null, method);
  const missed = api.analyze(days, 'track', null, false, null, null, method, { missedDose: { loggedOn: '2026-09-08' } });
  const off = api.analyze(days, 'track');
  api.setToday(null);
  assert.equal(on.contraception, true, 'fixture sanity: shortActing is hormonal');
  assert.equal(missed.missedDoseActive, true, 'fixture sanity: the missed dose is active');
  assert.ok(forecastWindows(off).pms.size > 0, 'fixture sanity: no method, a band');
  assert.equal(forecastWindows(on).pms.size, 0);
  assert.ok(forecastWindows(missed).pms.size > 0);
});

// C3: no fertile tint while the
// injection is late. After a depot shot ovulation's return is unpredictable, so any window implies the
// days outside it are safe; the late-injection alert carries the risk. Everything else is unchanged.
// Negative control (run 2026-12-10): making fertileTintApplies() return true fails the first two.
test('forecastWindows: no fertile window while the injection is late; periods unchanged; other methods keep it', () => {
  const late = { ...REGULAR, contraception: true, contraceptionActive: true, contraceptionMethod: 'injectable', injectableLate: { daysSince: 108 } };
  const w = forecastWindows(late);
  assert.equal(w.fertile.size, 0, 'no fertile day, this cycle or any projected one');
  assert.equal(w.fertileUnconfirmed.size, 0, 'and no dashed tail');
  assert.equal(calendarFertileWindow(late), null, 'so the calendar has no legend item and no note');
  assert.ok(currentFertileWindow(late), 'the engine window itself is untouched: only the calendar stops drawing it');
  assert.deepEqual([...w.predictedPeriod].sort(), [...forecastWindows({ ...REGULAR, contraception: true }).predictedPeriod].sort(), 'predicted bleeds are unchanged');
  assert.equal(dayForecast(late, '2026-09-10', null).fertile, false, 'dayForecast agrees');
  const onTime = { ...late, injectableLate: null };
  assert.equal(fertileTintApplies(onTime), true);
  assert.ok(forecastWindows(onTime).fertile.size > 0, 'an on-time injection keeps the tint (2026-09-25 decision)');
  assert.ok(calendarFertileWindow(onTime), 'and the calendar window');
});

test('forecastWindows: the late-injection rule reads the real analyze() field', () => {
  const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const days = {};
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', '2026-08-30']) {
    for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  }
  api.setToday('2026-09-10');
  const late = api.analyze(days, 'track', null, false, null, null, { method: 'injectable', since: '2026-05-20', stoppedAt: null });
  const onTime = api.analyze(days, 'track', null, false, null, null, { method: 'injectable', since: '2026-08-20', stoppedAt: null });
  api.setToday(null);
  assert.ok(late.injectableLate, 'fixture sanity: more than the threshold since the shot');
  assert.equal(onTime.injectableLate, null, 'fixture sanity: on time');
  assert.equal(forecastWindows(late).fertile.size, 0);
  assert.ok(forecastWindows(onTime).fertile.size > 0, 'control: on time, the tint stays');
});

test('Calendar reads the window through calendarFertileWindow, not currentFertileWindow', () => {
  // The grid's sets come from forecastWindows (gated above); the legend item and the explanation note
  // come from this one call. A direct currentFertileWindow() here would bring the note back while late.
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Calendar.jsx'), 'utf8');
  assert.match(src, /const fertWin=calendarFertileWindow\(a\);/);
  assert.ok(!/currentFertileWindow\(/.test(src), 'Calendar must not read the ungated window');
});

// ---- 2026-12-16: possiblePregnancy never shown beside the PMS phase ----
// analyze() still returns possiblePregnancy:true beside phase:'pms' (V13 pins that), and no screen
// may show the two together. Nothing checks possiblePregnancy for that: it holds because the signal
// needs 18 days of raised temperature while nextStart is firstHigh + personalLuteal, clamped to
// <=17, so she is always overdue and claimablePhase() drops an overdue 'pms'. Two constants in two
// places keep this true; this vector is what notices if either moves.
test('possiblePregnancy never reaches a screen beside a PMS phase (claimablePhase)', () => {
  let rawClashes = 0;
  // luteal 20 with 6 prior cycles is the history that drives personalLuteal onto its 17-day clamp —
  // without it, moving the clamp to 18 left this vector green (measured 2026-12-16).
  for (const prior of [0, 1, 3, 6]) for (const luteal of [10, 12, 14, 16, 17, 20]) {
    const days = {};
    let start = '2026-01-01';
    for (let c = 0; c <= prior; c++) {
      for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
      const firstHigh = 28 - luteal, len = c < prior ? 28 : 60;
      for (let i = 0; i < len; i++) {
        const iso = api.addISO(start, i);
        days[iso] = { ...(days[iso] || {}), bbt: +((i < firstHigh ? 36.3 : 36.78) + (i % 2) * 0.05).toFixed(2) };
      }
      if (c < prior) start = api.addISO(start, 28);
    }
    for (let d = 10; d < 60; d++) {
      const today = api.addISO(start, d);
      api.setToday(today);
      const seen = {};
      for (const k in days) if (k <= today) seen[k] = days[k];
      const a = api.analyze(seen, 'track', null);
      if (!a.possiblePregnancy) continue;
      if (a.phase === 'pms') rawClashes++;
      assert.notEqual(claimablePhase(a), 'pms', `prior ${prior}, luteal ${luteal}, day ${d}: daysToNext ${a.daysToNext}`);
    }
  }
  api.setToday(null);
  assert.ok(rawClashes > 0, 'the raw clash must actually occur, or this vector proves nothing');
});

// ---- 2026-12-16: §1 — her onboarding answer alone is not a measured irregularity ----
test('measuredIrregularity: onboarding-prior alone is not measured; any measured reason is', () => {
  assert.equal(measuredIrregularity({ isHighlyIrregular: false, irregularityReasons: [] }), false);
  assert.equal(measuredIrregularity({ isHighlyIrregular: true, irregularityReasons: ['onboarding-prior'] }), false);
  assert.equal(measuredIrregularity({ isHighlyIrregular: true, irregularityReasons: ['length'] }), true);
  assert.equal(measuredIrregularity({ isHighlyIrregular: true, irregularityReasons: ['variability'] }), true);
  assert.equal(measuredIrregularity({ isHighlyIrregular: true }), true, 'an analysis without reasons keeps the old reading');
  assert.equal(measuredIrregularity(null), false);
});

test('measuredIrregularity reads the real analyze() reasons', () => {
  api.setToday('2026-11-10');
  const days = {};
  for (const s of ['2026-10-01', '2026-10-30']) for (let i = 0; i < 5; i++) days[api.addISO(s, i)] = { flow: 'medium' };
  const told = api.analyze(days, 'track', 'irregular');
  assert.deepEqual(told.irregularityReasons, ['onboarding-prior'], 'precondition');
  assert.equal(told.isHighlyIrregular, true, 'the prior still widens her predictions');
  assert.equal(measuredIrregularity(told), false);
  api.setToday(null);
});
