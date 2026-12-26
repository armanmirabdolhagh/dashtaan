// The goal-aware fertile window (2026-10-08): engine.js fertileWindowModeFor + mucusPeakDate/lhSurgeDate,
// forecast.js currentFertileWindow / forecastWindows / fertileDayKind, and the feed cards that read them.
//
// The user report that started it: a «شناخت بدن» user logged fertile mucus once, had no temperature
// readings, and her calendar painted the fertile window from cycle day 11 straight through her PMS
// week to the day before her period, because since 2026-09-25 every unconfirmed window was held open
// for everyone. That rule is right for a user avoiding pregnancy and wrong for everyone else.
//
// Negative controls (run 2026-10-08, each restored afterwards):
//  · forcing currentFertileWindow's mode to 'conservative' fails the three "estimate" vectors;
//  · forcing it to 'estimate' fails the prevent / avoid / EC / unknown-goal / missing-mode vectors;
//  · dropping the `avoid` intent test in fertileWindowModeFor fails the avoid vector;
//  · grading mucus by `!== 'dry'` instead of MUCUS_GRADE (last wet day = peak) fails the luteal vector;
//  · making fertileDayKind call every window day 'likely' (the old inCurrentFertileWindow gate) fails
//    the prevent-window and feed vectors;
//  · turning the goal allowlist into a denylist (anything but 'prevent' → estimate) fails the
//    unknown-goal line;
//  · App.jsx reading `profile?.intents` instead of displayProfile fails the wiring vector here and the
//    decoy vector in decoy-strip.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const esbuild = require('esbuild');
const { currentFertileWindow, forecastWindows, fertileDayKind } = require(path.join(__dirname, '..', 'src', 'forecast.js'));
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();
let generateAlertItems;
test('load feed.js', async () => {
  const out = await esbuild.build({
    stdin: { contents: `import { generateAlertItems } from '../src/feed.js'; globalThis.__fwm = { generateAlertItems };`, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  ({ generateAlertItems } = globalThis.__fwm);
});

const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const START = '2026-08-30';
const cd = n => add(START, n - 1);

// Five regular 28-day cycles, the last starting START. `mucus` maps cycle day → mucus id, `lh` the
// cycle days with a positive test. No temperatures, so ovulation can never be confirmed: the
// reported user's situation.
function cycleDays({ mucus = {}, lh = [] } = {}) {
  const days = {};
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', START]) for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  for (const [day, id] of Object.entries(mucus)) days[cd(+day)] = { ...(days[cd(+day)] || { _m: 1 }), mucus: id };
  for (const day of lh) days[cd(day)] = { ...(days[cd(day)] || { _m: 1 }), lh: 'positive' };
  return days;
}
function analyzeOn(day, days, goal, extra = []) {
  api.setToday(cd(day));
  const a = api.analyze(days, goal, ...extra);
  api.setToday(null);
  return a;
}
// analyze()'s positional arguments up to `intents` (the 11th).
const withIntents = intents => [null, false, null, null, null, null, null, null, intents];
const SIGNS = { mucus: { 11: 'creamy', 13: 'eggwhite', 14: 'eggwhite' } };

test('engine: mucusPeakDate is the last day of the BEST mucus seen, not the last wet day', () => {
  // Luteal sticky/creamy mucus after the peak is common and is not a fertile sign; it must not move Peak Day.
  const a = analyzeOn(20, cycleDays({ mucus: { 11: 'creamy', 13: 'eggwhite', 14: 'eggwhite', 17: 'creamy', 19: 'sticky' } }), 'track');
  assert.equal(a.mucusPeakDate, cd(14));
  // With no egg-white at all, the best quality she did see is the peak.
  const b = analyzeOn(20, cycleDays({ mucus: { 10: 'sticky', 12: 'creamy', 13: 'creamy', 16: 'sticky' } }), 'track');
  assert.equal(b.mucusPeakDate, cd(13));
  assert.equal(analyzeOn(20, cycleDays(), 'track').mucusPeakDate, null, 'no mucus logged, no peak');
});

test('engine: fertileWindowMode — estimate only for track/conceive without the avoid tick, missed dose or EC', () => {
  const days = cycleDays(SIGNS);
  assert.equal(analyzeOn(15, days, 'track').fertileWindowMode, 'estimate');
  assert.equal(analyzeOn(15, days, 'conceive').fertileWindowMode, 'estimate');
  assert.equal(analyzeOn(15, days, 'prevent').fertileWindowMode, 'conservative');
  assert.equal(analyzeOn(15, days, 'track', withIntents(['symptoms', 'avoid'])).fertileWindowMode, 'conservative', '«شناختن روزهای پرخطر بارداری برام مهمه» is ticked');
  assert.equal(analyzeOn(15, days, 'track', withIntents(['symptoms'])).fertileWindowMode, 'estimate');
  assert.equal(analyzeOn(15, days, 'something-new').fertileWindowMode, 'conservative', 'an unknown goal fails closed');
  const ec = analyzeOn(15, days, 'track', [null, false, null, null, null, { emergencyContraception: { takenOn: cd(13), type: 'lng' } }]);
  assert.equal(ec.emergencyContraceptionActive, true, 'fixture sanity');
  assert.equal(ec.fertileWindowMode, 'conservative', 'emergency contraception re-opens the risk whatever the goal');
  const state = { method: 'shortActing', since: '2026-04-01', stoppedAt: null };
  const md = analyzeOn(15, days, 'track', [null, false, null, null, state, { missedDose: { loggedOn: cd(13) } }]);
  assert.equal(md.missedDoseActive, true, 'fixture sanity');
  assert.equal(md.fertileWindowMode, 'conservative', 'a missed dose re-opens the risk whatever the goal');
  assert.equal(api.analyze({}, 'track').fertileWindowMode, 'estimate', 'the no-data stub carries the field too');
});

test('the reported case: «شناخت بدن», mucus on days 11–14, no temperature — the window closes at Peak + 3', () => {
  const a = analyzeOn(15, cycleDays(SIGNS), 'track');
  assert.equal(a.ovulationStatus, 'pending', 'fixture sanity: signs seen, nothing confirmed');
  const w = currentFertileWindow(a);
  assert.equal(w.mode, 'estimate');
  // 2026-12-05 (worklist item 1): was cd(11), the first mucus day. A sign may only move the start
  // EARLIER than the calendar rule (day 9 here), never later — analyze.test.js V270/V271.
  assert.equal(w.start, cd(9));
  assert.equal(w.end, cd(17), 'Peak Day (14) + 3; the 28-day calendar window ends on day 16');
  assert.equal(w.estimateEnd, w.end);
  assert.equal(w.unconfirmed, false);
  const { fertile, fertileUnconfirmed, pms } = forecastWindows(a);
  assert.equal(fertileUnconfirmed.size, 0);
  for (const iso of pms) assert.ok(!fertile.has(iso), `${iso}: a PMS day is no longer painted fertile`);
});

test('estimate: the calendar keeps a window open when her signs ended early, and an LH surge counts +2', () => {
  const early = currentFertileWindow(analyzeOn(15, cycleDays({ mucus: { 9: 'eggwhite', 10: 'eggwhite' } }), 'track'));
  assert.equal(early.end, cd(16), 'Peak + 3 is day 13, but the calendar estimate runs to day 16');
  const surge = currentFertileWindow(analyzeOn(18, cycleDays({ mucus: { 12: 'creamy' }, lh: [17] }), 'conceive'));
  assert.equal(surge.end, cd(19), 'last positive test (17) + 2 beats Peak + 3 (15) and the calendar (16)');
});

test('estimate: never past the day before the predicted period', () => {
  const a = analyzeOn(15, cycleDays(SIGNS), 'track');
  const w = currentFertileWindow({ ...a, mucusPeakDate: add(a.nextStart, 2) });
  assert.equal(w.end, add(a.nextStart, -1));
});

test('conservative (prevent): likely days solid, the rest dashed up to the day before the period', () => {
  const a = analyzeOn(15, cycleDays(SIGNS), 'prevent');
  const w = currentFertileWindow(a);
  assert.equal(w.mode, 'conservative');
  assert.equal(w.estimateEnd, cd(17));
  assert.equal(w.end, add(a.nextStart, -1), 'unchanged from 2026-09-25: open until the predicted period');
  assert.equal(w.unconfirmed, true);
  const { fertile, fertileUnconfirmed } = forecastWindows(a);
  for (let iso = cd(11); iso <= w.end; iso = add(iso, 1)) assert.ok(fertile.has(iso), `${iso} is not known to be infertile`);
  for (let iso = cd(11); iso <= cd(17); iso = add(iso, 1)) assert.ok(!fertileUnconfirmed.has(iso), `${iso} is a likely day, drawn solid`);
  for (let iso = cd(18); iso <= w.end; iso = add(iso, 1)) assert.ok(fertileUnconfirmed.has(iso), `${iso} is only unconfirmed, drawn dashed`);
  assert.equal(fertileDayKind(a, cd(15)), 'likely');
  assert.equal(fertileDayKind(a, cd(25)), 'unconfirmed');
  assert.equal(fertileDayKind(a, cd(9)), 'likely', 'the calendar start, not the later first-mucus day (2026-12-05)');
  assert.equal(fertileDayKind(a, cd(8)), 'unconfirmed', 'fewer than six cycles: open from day 6 (2026-12-23, E6)');
  assert.equal(fertileDayKind(a, cd(6)), 'unconfirmed');
  assert.equal(fertileDayKind(a, cd(5)), null);
});

test('conservative: the avoid tick and a missing mode both keep the window open', () => {
  const avoid = analyzeOn(15, cycleDays(SIGNS), 'track', withIntents(['avoid']));
  assert.equal(currentFertileWindow(avoid).end, add(avoid.nextStart, -1));
  const legacy = { ...analyzeOn(15, cycleDays(SIGNS), 'track') };
  delete legacy.fertileWindowMode;
  assert.equal(currentFertileWindow(legacy).mode, 'conservative', 'an `a` without the field is treated as the wide window');
  assert.equal(currentFertileWindow(legacy).end, add(legacy.nextStart, -1));
});

test('a confirmed or calendar-only window is the engine’s exactly, whatever the mode', () => {
  const a = analyzeOn(8, cycleDays(), 'track');
  assert.equal(a.ovulationStatus, 'early', 'fixture sanity: no signs yet');
  const w = currentFertileWindow(a);
  assert.deepEqual([w.start, w.end, w.estimateEnd, w.open, w.unconfirmed], [a.fertileStart, a.fertileEnd, a.fertileEnd, false, false]);
});

test('feed: «the chance of pregnancy is highest» only on likely days; the dashed tail gets its own card', () => {
  const ids = (a, day) => generateAlertItems(a, {}, cd(day), false, 'jalali', null).map(i => i.id);
  // Prevent user, day 25: inside the window, not a likely day.
  const prevent25 = analyzeOn(25, cycleDays(SIGNS), 'prevent');
  assert.ok(!ids(prevent25, 25).includes('fertileAlert'), 'the high-chance claim is false on day 25');
  assert.ok(ids(prevent25, 25).includes('fertileUnconfirmed'));
  const prevent15 = analyzeOn(15, cycleDays(SIGNS), 'prevent');
  assert.ok(ids(prevent15, 15).includes('fertileAlert'));
  assert.ok(!ids(prevent15, 15).includes('fertileUnconfirmed'));
  // The reported user, day 25: no fertile card of either kind.
  const track25 = analyzeOn(25, cycleDays(SIGNS), 'track');
  assert.ok(!ids(track25, 25).includes('fertileAlert'));
  assert.ok(!ids(track25, 25).includes('fertileUnconfirmed'));
});

test('wiring: App.jsx and sw.js both pass intents as analyze()’s 11th argument, App from displayProfile', () => {
  const fs = require('fs');
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  assert.match(app, /const intents = displayProfile\?\.intents \?\? null;/, 'decoy-safe source: displayProfile, never profile');
  assert.match(app, /analyze\(displayDays,[^)]*displayPregnancyHistory, intents\)/);
  const sw = fs.readFileSync(path.join(__dirname, '..', 'src', 'sw.js'), 'utf8');
  assert.match(sw, /sanitizePregnancyHistory\(profile\.pregnancyHistory \|\| \[\]\),[\s\S]{0,400}profile\.profile\?\.intents/);
});

// Second pass, 2026-10-08: a user avoiding pregnancy who logs NOTHING got the calendar-only
// window drawn solid, with no note — more certain-looking than the window of a user who logs mucus.
// For conservative mode the whole calendar window is now dashed (basis 'calendar'), same width.
// Who gets it is unchanged and was re-confirmed: goal «پیشگیری» OR the avoid tick (or a live missed
// dose / EC); never «شناخت بدن» or «باردار شدن» without the tick.
// Negative controls (run 2026-10-08): dropping `mode === 'conservative'` from the calendar branch
// fails the track/conceive line; dropping the `basis === 'calendar'` test (dashing confirmed and
// contraception windows too) fails the confirmed and contraception lines; calling calendar days
// 'unconfirmed' in fertileDayKind fails the feed line.
// Same width until 2026-12-23 (E6): it now covers every day not known to be infertile. The estimate inside it is unchanged.
test('calendar-only window: dashed whole for a user avoiding pregnancy, day 6 to the day before the period, the high-chance card unchanged', () => {
  for (const [goal, extra] of [['prevent', []], ['track', withIntents(['avoid'])]]) {
    const a = analyzeOn(10, cycleDays(), goal, extra);
    assert.equal(a.ovulationStatus, 'early', 'fixture sanity: nothing logged but periods');
    const w = currentFertileWindow(a);
    assert.equal(w.basis, 'calendar');
    assert.deepEqual([w.start, w.end, w.unconfirmed, w.unconfirmedFrom], [cd(6), add(a.nextStart, -1), true, cd(6)], `${goal}: whole window`);
    assert.deepEqual([w.estimateStart, w.estimateEnd], [a.fertileStart, a.fertileEnd], `${goal}: the estimate is the engine's`);
    const { fertile, fertileUnconfirmed } = forecastWindows(a);
    for (let iso = w.start; iso <= w.end; iso = add(iso, 1)) {
      assert.ok(fertile.has(iso) && fertileUnconfirmed.has(iso), `${goal}: ${iso} drawn dashed`);
    }
    assert.equal(fertileDayKind(a, a.fertileStart), 'likely', 'it IS the estimate — only the estimate is unconfirmed');
    const ids = generateAlertItems(a, {}, a.fertileStart, false, 'jalali', null).map(i => i.id);
    assert.ok(ids.includes('fertileAlert') && !ids.includes('fertileUnconfirmed'), `${goal}: feed unchanged`);
  }
});

test('calendar-only window: solid for «شناخت بدن» / «باردار شدن», after a confirmed shift, and on an intact hormonal method', () => {
  for (const goal of ['track', 'conceive']) {
    const w = currentFertileWindow(analyzeOn(10, cycleDays(), goal));
    assert.equal(w.unconfirmed, false, `${goal}: nothing dashed`);
    assert.equal(forecastWindows(analyzeOn(10, cycleDays(), goal)).fertileUnconfirmed.size, 0);
  }
  const confirmed = currentFertileWindow({ ...analyzeOn(10, cycleDays(), 'prevent'), ovulationStatus: 'confirmed' });
  assert.deepEqual([confirmed.basis, confirmed.unconfirmed], ['temperature', false]);
  const pill = analyzeOn(10, cycleDays(), 'prevent', [null, false, null, null, { method: 'shortActing', since: '2026-04-01', stoppedAt: null }]);
  assert.equal(pill.ovulationStatus, 'contraception', 'fixture sanity');
  assert.equal(currentFertileWindow(pill).unconfirmed, false, 'no natural cycle to confirm — and no temperature advice');
});

// 2026-11-15, a deliberate product decision: avoiding pregnancy and taking her temperature, the window does not close
// on the calendar's estimate; it stays open to the day before the predicted period until a shift
// confirms ovulation. The backtest (the real-data backtest) showed the days around a late ovulation
// painted as not fertile before this.
test('prevent + temperatures this cycle + no shift yet: the window stays open to the day before the period', () => {
  const a = { hasData: true, fertileStart: '2026-03-10', fertileEnd: '2026-03-15', nextStart: '2026-03-29',
    ovulationStatus: 'early', fertileWindowMode: 'conservative', bbtLoggedThisCycle: 4 };
  const w = currentFertileWindow(a);
  assert.equal(w.end, '2026-03-28');
  assert.equal(w.estimateEnd, '2026-03-15', 'the likely days are unchanged');
  assert.equal(w.unconfirmedFrom, '2026-03-10', 'the whole window is still drawn as unconfirmed');
  assert.equal(w.heldForShift, true, 'so the copy can say no shift yet, not "you logged signs"');
});

test('without temperatures it stays open too (E6); outside prevent, or once confirmed, it closes on the calendar (controls)', () => {
  const base = { hasData: true, fertileStart: '2026-03-10', fertileEnd: '2026-03-15', nextStart: '2026-03-29', ovulationStatus: 'early' };
  assert.equal(currentFertileWindow({ ...base, fertileWindowMode: 'conservative', bbtLoggedThisCycle: 0 }).end, '2026-03-28');
  assert.equal(currentFertileWindow({ ...base, fertileWindowMode: 'conservative', bbtLoggedThisCycle: 0 }).heldForShift, false);
  assert.equal(currentFertileWindow({ ...base, fertileWindowMode: 'estimate', bbtLoggedThisCycle: 4 }).end, '2026-03-15');
  assert.equal(currentFertileWindow({ ...base, ovulationStatus: 'confirmed', fertileWindowMode: 'conservative', bbtLoggedThisCycle: 9 }).end, '2026-03-15');
});
