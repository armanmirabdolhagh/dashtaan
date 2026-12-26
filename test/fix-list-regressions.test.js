// Engine, reminder and calendar fixes from the 2026-12-23 fix list (E1–E15).
// Each vector carries its opposite state. Negative control (run 2026-12-23): against the src/ of commit 98b9b18d every
// vector here fails except the ones named "control".
const test = require('node:test');
const { after, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const esbuild = require('esbuild');
const { JSDOM } = require('jsdom');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { pinLocalHour } = require('./pin-local-hour.cjs');

let M, restoreHour;
before(async () => {
  restoreHour = pinLocalHour(10);
  const entry = `
    import React from 'react'; import { act } from 'react'; import { createRoot } from 'react-dom/client';
    import * as engine from '../src/engine.js';
    import * as forecast from '../src/forecast.js';
    import * as feed from '../src/feed.js';
    import { notifEngine } from '../src/notifications.js';
    import { BleedClassificationCard } from '../src/components.jsx';
    globalThis.__FL = { React, act, createRoot, ...engine, ...forecast, ...feed, notifEngine, BleedClassificationCard };`;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(__dirname), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__FL;
});
after(() => { restoreHour(); closeEsbuildSockets(); });

const FIRST = '2025-01-06';
const add = (iso, n) => M.addISO(iso, n);
// Bleeds from cycle lengths: [28,28] gives three starts. `len`/`flow` describe every bleed.
function periods(lengths, { first = FIRST, len = 5, flow = 'medium' } = {}) {
  const days = {}, starts = [first];
  for (const l of lengths) starts.push(add(starts.at(-1), l));
  for (const s of starts) for (let i = 0; i < len; i++) days[add(s, i)] = { flow };
  return { days, starts, last: starts.at(-1) };
}
const at = (days, today, goal = 'track', ...rest) => { M.setToday(today); return M.analyze(days, goal, null, ...rest); };
const ADULT = [false, null, null, null, null, '2010-01', null, null]; // perimenopause … menarcheApprox … intents
// menarcheApprox is 'YYYY-MM', as onboarding stores it: a full date here hid a NaN comparison in E5.
const adult = (days, today, goal = 'track') => at(days, today, goal, ...ADULT);
const repeat = (n, v) => Array(n).fill(v);
const ids = (a, today, days = {}) => M.generateAlertItems(a, days, today, false, 'jalali', Date.now()).map(i => i.id);
async function pushes(a, days, today) {
  const fired = [], real = M.notifEngine.fire;
  M.setToday(today);
  M.notifEngine.fire = async id => { fired.push(id); };
  const settings = { period: true, pms: true, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false, dailyQuote: false, hideContent: false };
  try { await M.notifEngine.check(a, days, settings, [], null, null); } finally { M.notifEngine.fire = real; }
  return fired;
}

test('E1: ten 28-day cycles and three 40-day ones are not "regular", and are flagged', () => {
  const { days, last } = periods([...repeat(4, 28), 40, ...repeat(3, 28), 40, ...repeat(2, 28), 40, 28]);
  const a = adult(days, add(last, 10));
  assert.equal(a.regularity, 'irregular');
  assert.ok(a.irregularityReasons.includes('variability'));
  assert.ok(a.confidence < 80, `confidence ${a.confidence}`);
});
test('E1: a single long cycle stops the word "regular" but is not flagged', () => {
  const { days, last } = periods([...repeat(6, 28), 40, ...repeat(4, 28)]);
  const a = adult(days, add(last, 10));
  assert.equal(a.regularity, 'fairlyRegular');
  assert.deepEqual(a.irregularityReasons, []);
});
test('E1 control: steady 27–29-day cycles stay regular', () => {
  const { days, last } = periods([28, 27, 29, 28, 28, 29, 27, 28]);
  assert.equal(adult(days, add(last, 10)).regularity, 'regular');
});

test('E2: a woman who logs only periods gets "tomorrow" once and "today" once, and nothing when she is late', async () => {
  const { days, last } = periods(repeat(6, 28));
  const seen = {};
  for (let d = 20; d <= 35; d++) {
    const today = add(last, d), a = adult(days, today);
    for (const id of await pushes(a, days, today)) (seen[id] ||= []).push(d);
  }
  assert.deepEqual(seen.period_alert, [27]);
  assert.deepEqual(seen.period_today, [28]);
  assert.equal(seen.pms_alert?.length, 1);
});
test('E2: the in-app card follows the same rule', () => {
  const { days, last } = periods(repeat(6, 28));
  assert.ok(ids(adult(days, add(last, 27)), add(last, 27)).includes('periodAlert'));
  assert.ok(!ids(adult(days, add(last, 31)), add(last, 31)).includes('periodAlert'), 'late: no "today" every morning');
});
test('E2 control: too few cycles or unsteady ones still name no day', async () => {
  for (const lengths of [[28, 28], [24, 39, 28, 45, 26, 38]]) {
    const { days, last } = periods(lengths);
    for (let d = 20; d <= 50; d++) {
      const today = add(last, d), fired = await pushes(adult(days, today), days, today);
      assert.ok(!fired.some(id => ['period_alert', 'period_today', 'pms_alert'].includes(id)), `${lengths} day ${d}: ${fired}`);
    }
  }
});

test('E3: a shorter light period that comes on time is a period', () => {
  const { days, last } = periods(repeat(3, 28));
  const due = add(last, 28);
  for (const n of [2, 3, 4]) {
    const more = { ...days };
    for (let i = 0; i < n; i++) more[add(due, i)] = { flow: 'light' };
    const a = adult(more, add(due, 12));
    assert.equal(a.bleedEpisodes.at(-1).classification, 'period', `${n} light days`);
    assert.equal(a.lastStart, due);
  }
});
test('E3 control: the same light days mid-cycle, or one light day on time, stay spotting', () => {
  const { days, last } = periods(repeat(3, 28));
  const mid = { ...days, [add(last, 13)]: { flow: 'light' }, [add(last, 14)]: { flow: 'light' } };
  assert.equal(adult(mid, add(last, 20)).bleedEpisodes.at(-1).classification, 'spotting');
  const single = { ...days, [add(last, 28)]: { flow: 'light' } };
  assert.equal(adult(single, add(last, 40)).bleedEpisodes.at(-1).classification, 'spotting');
});
test('E3: «this was my period» wins, can be undone, and survives a backup', () => {
  const { days, last } = periods(repeat(3, 28));
  const start = add(last, 28);
  const said = { ...days, [start]: { flow: 'light', isPeriod: true } };
  const ep = adult(said, add(last, 40)).bleedEpisodes.at(-1);
  assert.deepEqual([ep.classification, ep.reason], ['period', 'confirmed']);
  assert.equal(M.sanitizeEntry({ flow: 'light', isPeriod: true }).isPeriod, true);
  assert.equal(M.sanitizeEntry({ flow: 'light', isPeriod: false }).isPeriod, undefined, 'undo leaves nothing behind');
  assert.equal(M.sanitizeEntry({ flow: 'light', isPeriod: true, notPeriod: true }).isPeriod, undefined, '"not a period" beats it');
});
test('E3: the bleed card offers the button on spotting and undo once she has used it', async () => {
  const click = async episode => {
    const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
    Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
    const calls = [], root = M.createRoot(document.getElementById('root'));
    await M.act(async () => root.render(M.React.createElement(M.BleedClassificationCard, { iso: episode.start, episode, onLog: (...c) => calls.push(c) })));
    const press = el => M.act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
    if (!document.querySelector('.bleed-confirm-btn')) await press(document.querySelector('[aria-expanded]'));
    const button = document.querySelector('.bleed-confirm-btn');
    if (button) await press(button);
    await M.act(async () => root.unmount());
    return calls;
  };
  const base = { start: '2026-05-04', end: '2026-05-05', len: 2, manual: false };
  assert.deepEqual(await click({ ...base, classification: 'spotting', reason: 'personal-baseline' }), [['2026-05-04', { isPeriod: true }]]);
  assert.deepEqual(await click({ ...base, classification: 'period', reason: 'confirmed' }), [['2026-05-04', { isPeriod: false }]]);
  assert.deepEqual(await click({ ...base, classification: 'period', reason: 'flow' }), [], 'an ordinary period needs no button');
});

test('E4: no PMS claim after the expected date, and the gap is asked about at three months', () => {
  const { days, last } = periods([28]);
  assert.equal(M.claimablePhase(adult(days, add(last, 27))), 'pms', 'control: before the date it still is');
  assert.equal(M.claimablePhase(adult(days, add(last, 31))), null);
  const late = adult(days, add(last, 95));
  assert.equal(M.claimablePhase(late), null);
  assert.equal(late.noPeriodNote, null, 'nothing logged since: the stronger note cannot speak');
  assert.equal(late.noPeriodAskNote.daysSince, 95);
  assert.ok(ids(late, add(last, 95)).includes('noPeriodAsk'));
  assert.equal(adult(days, add(last, 80)).noPeriodAskNote, null);
});

test('E5: three 130-day cycles are flagged and stay out of the average', () => {
  const { days, last } = periods([28, 28, 130, 130, 130]);
  const a = adult(days, add(last, 5));
  assert.equal(a.isHighlyIrregular, true);
  assert.equal(a.regularity, 'irregular');
  assert.equal(a.cycleLength, 28);
});
test('E5: one 100-day cycle is irregular for an adult; one unlogged 130-day gap proves nothing', () => {
  const hundred = periods([...repeat(5, 28), 100, 28]);
  assert.equal(adult(hundred.days, add(hundred.last, 5)).isHighlyIrregular, true);
  assert.equal(at(hundred.days, add(hundred.last, 5)).isHighlyIrregular, true, 'no first-period date given');
  const firstYear = [false, null, null, null, null, '2025-01', null, null];
  assert.equal(at(hundred.days, add(hundred.last, 5), 'track', ...firstYear).isHighlyIrregular, false, 'control: within a year of the first period');
  const gap = periods([...repeat(5, 28), 130, 28]);
  assert.equal(adult(gap.days, add(gap.last, 5)).isHighlyIrregular, false, 'control: she may just have stopped logging');
});

test('E6: avoiding pregnancy, every day from day 6 to the period is marked until six cycles are known', () => {
  const { days, last } = periods([28]);
  const a = adult(days, add(last, 8), 'prevent');
  const { fertile, fertileUnconfirmed } = M.forecastWindows(a);
  for (let d = 5; d < 28; d++) assert.ok(fertile.has(add(last, d)), `cycle day ${d + 1}`);
  assert.ok(!fertile.has(add(last, 4)), 'cycle day 5 is not');
  assert.equal(M.fertileDayKind(a, add(last, 22)), 'unconfirmed');
  assert.equal(M.fertileDayKind(a, a.fertileStart), 'likely');
  assert.ok(fertileUnconfirmed.size > 0);
});
test('E6: the headline never counts down to a fertile day the calendar already marks, nor to an unconfirmed end', () => {
  const { days, last } = periods([28]);
  const prevent = adult(days, add(last, 8), 'prevent');
  assert.deepEqual(M.fertileCountdownDates(prevent), { start: add(last, 5), end: null });
  const track = adult(days, add(last, 8), 'track');
  assert.deepEqual(M.fertileCountdownDates(track), { start: track.fertileStart, end: track.fertileEnd }, 'control: other goals keep the estimate');
});
test('E6: overdue, today is still marked', () => {
  const { days, last } = periods([28]);
  const today = add(last, 36);
  assert.ok(M.forecastWindows(adult(days, today, 'prevent')).fertile.has(today));
});
test('E6 control: with other goals the window is the estimate, and a steady history opens it later than day 6', () => {
  const one = periods([28]);
  const track = adult(one.days, add(one.last, 8));
  assert.equal(M.currentFertileWindow(track).end, track.fertileEnd);
  const long = periods(repeat(8, 28));
  const w = M.currentFertileWindow(adult(long.days, add(long.last, 8), 'prevent'));
  assert.ok(w.start > add(long.last, 5), w.start);
});

const LONG_CYCLE_IDS = ['noPeriodLong', 'noPeriodAsk', 'emergencyPillLate', 'periPregnancyTest', 'unusuallyLongCycle'];
test('a long cycle gets one card, the most specific one, and it keeps the danger signs and the pregnancy button', () => {
  const cards = extra => M.generateAlertItems({ unusuallyLongCycle: true, ...extra }, {}, FIRST, false, 'jalali', Date.now());
  const longOnes = extra => cards(extra).filter(i => LONG_CYCLE_IDS.includes(i.id));
  const danger = longOnes({})[0].text.split('. ').at(-1);
  const cases = [[{}, 'unusuallyLongCycle'], [{ emergencyPillLateNote: { daysLate: 9 } }, 'emergencyPillLate'],
    [{ noPeriodAskNote: { daysSince: 95 }, emergencyPillLateNote: { daysLate: 60 } }, 'noPeriodAsk'],
    [{ noPeriodNote: { daysSince: 95, threshold: 90 } }, 'noPeriodLong']];
  for (const [extra, id] of cases) {
    const shown = longOnes(extra);
    assert.deepEqual(shown.map(i => i.id), [id]);
    assert.equal(shown[0].action, 'openPregnancySettings', id);
    assert.ok(shown[0].text.endsWith(danger), `${id}: danger signs`);
  }
  assert.equal(longOnes({ noPeriodAskNote: { daysSince: 95 }, pregnancySignalWithIud: true })[0].tone, 'warn');
  assert.ok(cards({ missedDoseNoBleedNote: { daysSince: 28 }, unusuallyLongCycle: false, contraception: true }).filter(i => ['missedDoseNoBleed', 'contraception'].includes(i.id)).length === 2, 'the missed-dose card stays separate');
});

test('E7: "follicular" is said early in the cycle, never on day 15 or 22 without temperatures', () => {
  const { days, last } = periods(repeat(4, 28));
  assert.equal(M.claimablePhase(adult(days, add(last, 6))), 'follicular', 'control: day 7');
  for (const d of [14, 21]) assert.equal(M.claimablePhase(adult(days, add(last, d))), null, `cycle day ${d + 1}`);
});

const withPill = (takenOn, type = 'upa') => [false, null, null, null, { emergencyContraception: { takenOn, type } }, '2010-01', null, null];
test('E8: confidence stays low until the next period, and a late one suggests a test', () => {
  const { days, last } = periods(repeat(6, 28));
  const pill = withPill(add(last, 11));
  for (const d of [15, 20, 27, 35]) assert.equal(at(days, add(last, d), 'track', ...pill).confidence, 50, `cycle day ${d + 1}`);
  assert.equal(at(days, add(last, 35), 'track', ...pill).emergencyPillLateNote, null, 'control: exactly a week late');
  const late = at(days, add(last, 36), 'track', ...pill);
  assert.equal(late.emergencyPillLateNote.daysLate, 8);
  assert.ok(ids(late, add(last, 36)).includes('emergencyPillLate'));
  const { days: next } = periods(repeat(7, 28));
  assert.equal(at(next, add(last, 36), 'track', ...pill).emergencyContraceptionActive, false, 'her period ended it');
});

test('E9: on the pill, a missed dose and no bleeding for 28 days suggests a test; without a missed dose nothing does', () => {
  const { days, last } = periods(repeat(4, 28));
  const missed = add(last, 10), today = add(missed, 28);
  const onPill = events => at(days, today, 'track', false, null, null, { method: 'shortActing', since: '2025-01-01', stoppedAt: null }, events, '2010-01', null, null);
  const a = onPill({ missedDose: { loggedOn: missed } });
  assert.equal(a.missedDoseNoBleedNote.daysSince, 28);
  assert.ok(ids(a, today).includes('missedDoseNoBleed'));
  assert.equal(onPill(null).missedDoseNoBleedNote, null, 'control');
  days[add(missed, 5)] = { flow: 'light' };
  assert.equal(onPill({ missedDose: { loggedOn: missed } }).missedDoseNoBleedNote, null, 'control: she bled');
});

// Spotting on the given cycle days, one per cycle; sex on days given by `sexOn(offsetFromFirst)`.
function sexAndSpotting(sexOn, spotDays) {
  const { days, starts, last } = periods(repeat(10, 28));
  for (let i = 0; i < 280; i++) { const d = add(FIRST, i); if (sexOn(i)) days[d] = { ...days[d], sex: { happened: true, protected: true } }; }
  spotDays.forEach((day, i) => { const d = add(starts[i * 2], day); days[d] = { ...days[d], flow: 'spotting' }; });
  return adult(days, add(last, 6));
}
test('E10: frequent sex and unrelated spotting gives the neutral note, not "bleeding after sex"', () => {
  const a = sexAndSpotting(i => i % 3 === 0, [12, 13, 12, 13]); // about two thirds of days are "after sex"
  assert.equal(a.postcoitalBleedNote, null);
  assert.ok(a.betweenPeriodsBleedNote.episodes >= 2);
});
test('E10: rare sex with bleeding every time still gives "bleeding after sex"', () => {
  const sexDays = new Set([12, 12 + 56, 12 + 112]);
  const a = sexAndSpotting(i => sexDays.has(i), [12, 12, 12]);
  assert.equal(a.postcoitalBleedNote.episodes, 3);
  assert.equal(a.betweenPeriodsBleedNote, null);
});

test('E11: two light days before a new user’s first real period make no cycle', () => {
  const real = '2026-02-01';
  const days = { [add(real, -25)]: { flow: 'light' }, [add(real, -24)]: { flow: 'light' } };
  for (let i = 0; i < 5; i++) days[add(real, i)] = { flow: 'medium' };
  assert.deepEqual(adult(days, add(real, 8)).starts, [real]);
  const lightOnly = { [real]: { flow: 'light' }, [add(real, 1)]: { flow: 'light' }, [add(real, 28)]: { flow: 'light' }, [add(real, 29)]: { flow: 'light' } };
  assert.equal(adult(lightOnly, add(real, 35)).starts.length, 2, 'control: a light bleeder keeps her periods');
});

test('E15: two 7-day swings nine cycles apart are found', () => {
  const lengths = [28, 36, 36, 36, 36, 36, 36, 36, 28, 28];
  const { days, starts, last } = periods(lengths);
  for (const s of starts.slice(0, -1)) for (const d of [12, 14]) days[add(s, d)] = { symptoms: ['hot_flash'] };
  assert.ok(at(days, add(last, 5), 'track', true, null, null, null, null, '1995-01', null, null).perimenopauseEarlySignal);
});
