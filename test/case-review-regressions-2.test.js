// Fixes from a simulated case review of survey cases 20-25.
// Each block pins one change and carries a vector for the opposite state, so the pair controls itself.
//   G  pregnancy danger signs: an alert, the card opens, no temperature nudge, no ovulation day,
//      no exertion suggestion while pregnant or after logged pain
//   L  the bleed ending a pregnancy is not a period, the pregnancy is not a cycle, no long-cycle alert
//   W  withdrawal bleeds of a closed hormonal episode stay out of cycle statistics
//   F  short but steady cycles are "frequent", not "irregular"; no ovulation day inside her period
//   J  a late contraceptive injection: an alert, no fertile window, no next-period date
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { loadEngine } = require('./extract-engine.js');

after(closeEsbuildSockets);

let M;
test('load modules (headless)', async () => {
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { MedicalReport, buildDoctorQuestions, PregnancyWarningCard } from '../src/components.jsx';
    import { Insights } from '../src/tabs/Insights.jsx';
    import { generateDailyFeed, generateAlertItems } from '../src/feed.js';
    import { notifEngine } from '../src/notifications.js';
    import { nextPeriodHeadline } from '../src/cycleHeadline.js';
    import { isActionWithheld, SAFETY_WITHHELD_FROM } from '../src/daily-actions.js';
    import { painLoggedRecently } from '../src/digital-twin.js';
    globalThis.__M = { React, act, createRoot, MedicalReport, buildDoctorQuestions, PregnancyWarningCard, Insights, generateDailyFeed, generateAlertItems, notifEngine, nextPeriodHeadline, isActionWithheld, SAFETY_WITHHELD_FROM, painLoggedRecently };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__M;
});

function setupDom() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
}
async function render(Component, props, inspect) {
  setupDom();
  const root = M.createRoot(document.getElementById('root'));
  await M.act(async () => { root.render(M.React.createElement(Component, props)); });
  const result = inspect(document);
  await M.act(async () => { root.unmount(); });
  return result;
}

const e = loadEngine();
const TODAY = '2026-10-03';
e.setToday(TODAY);
const flowDays = (start, n, flow = 'medium') => Object.fromEntries(Array.from({ length: n }, (_, i) => [e.addISO(start, i), { flow }]));
function regularHistory(lastStart, intervals, len = 5) {
  const days = {};
  let start = lastStart;
  for (let i = intervals.length - 1; i >= 0; i--) start = e.addISO(start, -intervals[i]);
  for (const step of [...intervals, 0]) { Object.assign(days, flowDays(start, len)); start = e.addISO(start, step); }
  return days;
}
const analyze = (days, opts = {}) => e.analyze(days, opts.goal || 'track', null, false, null, opts.pregnantSince || null,
  opts.contraception ? { ...opts.contraception, history: [] } : null, {}, null, opts.pregnancyHistory || []);
const alertIds = a => M.generateAlertItems(a, {}, TODAY, false, 'jalali', Date.now()).map(x => x.id);

// ── G: pregnancy danger signs ──────────────────────────────────────────────────────────────────
const pregnantBase = regularHistory('2026-08-15', [28, 29, 28]);
const RIGHT_PAIN = { location: 'lower_abdomen', side: 'right', severity: 2 };
test('G: pregnant + spotting + one-sided pain yesterday -> urgent; spotting alone -> "tell your doctor"', () => {
  const urgent = analyze({ ...pregnantBase, '2026-10-02': { flow: 'spotting', pain: RIGHT_PAIN } }, { pregnantSince: '2026-09-20' });
  assert.deepEqual(urgent.pregnancyDangerSign, { level: 'urgent', lastOn: '2026-10-02' });
  const spot = analyze({ ...pregnantBase, '2026-10-02': { flow: 'spotting' } }, { pregnantSince: '2026-09-20' });
  assert.equal(spot.pregnancyDangerSign.level, 'spotting');
});
test('G control: the same logs without pregnancy, or older than the lookback, raise nothing', () => {
  assert.equal(analyze({ ...pregnantBase, '2026-10-02': { flow: 'spotting', pain: RIGHT_PAIN } }).pregnancyDangerSign, null);
  assert.equal(analyze({ ...pregnantBase, '2026-09-28': { flow: 'spotting', pain: RIGHT_PAIN } }, { pregnantSince: '2026-09-20' }).pregnancyDangerSign, null);
});
test('G boundary: PREGNANCY_DANGER_LOOKBACK_DAYS = 2 — a sign two days ago counts, three days ago does not', () => {
  const at = iso => analyze({ ...pregnantBase, [iso]: { flow: 'spotting', pain: RIGHT_PAIN } }, { pregnantSince: '2026-09-20' }).pregnancyDangerSign;
  assert.equal(at('2026-10-01').level, 'urgent');
  assert.equal(at('2026-09-30'), null);
});
test('G: dizziness alone does not fire; with bleeding it is urgent', () => {
  const dizzy = s => analyze({ ...pregnantBase, '2026-10-03': s }, { pregnantSince: '2026-09-20' }).pregnancyDangerSign;
  assert.equal(dizzy({ symptoms: ['dizziness'] }), null);
  assert.equal(dizzy({ symptoms: ['dizziness'], flow: 'spotting' }).level, 'urgent');
});
test('G: the alert list leads with the urgent pregnancy alert; the spotting level reuses the card line', () => {
  const items = M.generateAlertItems({ pregnancyDangerSign: { level: 'urgent' }, predictionsSuspended: true }, {}, TODAY, false, 'jalali', Date.now());
  assert.equal(items[0].id, 'pregnancyDanger');
  assert.equal(items[0].tone, 'warn');
  assert.ok(items[0].text.includes('همین حالا'), 'urgent means now, not today (2026-12-26)');
  const tell = M.generateAlertItems({ pregnancyDangerSign: { level: 'spotting' }, predictionsSuspended: true }, {}, TODAY, false, 'jalali', Date.now())[0];
  // The card's footnote, verbatim; since 2026-12-10 (pre-review B2) it asks for a call TODAY.
  assert.ok(tell.text.startsWith('هر لکه‌بینی یا خونریزی خفیف'), tell.text);
  assert.ok(tell.text.includes('همین امروز'), tell.text);
  assert.ok(!alertIds({ predictionsSuspended: true }).includes('pregnancyDanger'), 'control');
});
test('G: the danger-sign card renders open when asked, collapsed otherwise', async () => {
  const listItems = open => render(M.PregnancyWarningCard, { open }, doc => doc.querySelectorAll('li').length);
  assert.ok(await listItems(true) > 0);
  assert.equal(await listItems(false), 0, 'control');
});
const feedIds = a => M.generateDailyFeed(a, {}, TODAY, {}).map(x => x.id);
test('G: no "log your temperature" nudge while pregnant even with goal conceive', () => {
  const a = { trackingGoal: 'conceive', cycleDay: 49, periodLength: 5, phase: 'pms' };
  assert.ok(feedIds(a).includes('bbt_action'), 'control');
  assert.ok(!feedIds({ ...a, predictionsSuspended: true }).includes('bbt_action'));
});
test('no "log your temperature" nudge on a hormonal method (2026-11-29)', () => {
  // The contraception alert beside it says BBT is not reliable on one; the fast log no longer asks.
  const a = { trackingGoal: 'conceive', cycleDay: 20, periodLength: 5, phase: 'luteal' };
  assert.ok(feedIds(a).includes('bbt_action'), 'control');
  assert.ok(!feedIds({ ...a, contraception: true }).includes('bbt_action'));
});
test('G: no exertion suggestion while pregnant or within two days of logged pain', () => {
  const grip = { safety: 'exertion' };
  assert.ok(M.isActionWithheld(grip, ['pregnant']));
  assert.ok(M.isActionWithheld(grip, ['inPain']));
  assert.ok(!M.isActionWithheld(grip, []), 'control');
  assert.ok(M.painLoggedRecently({ '2026-10-01': { pain: RIGHT_PAIN } }, TODAY));
  assert.ok(!M.painLoggedRecently({ '2026-09-30': { pain: RIGHT_PAIN } }, TODAY), 'control: three days ago');
});

// ── Insights ovulation day ─────────────────────────────────────────────────────────────────────
const insightsA = analyze(regularHistory('2026-09-10', [28, 28, 28, 28]));
const ovDayTile = overrides => render(M.Insights, {
  a: { ...insightsA, ...overrides }, days: {}, today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
}, doc => [...doc.querySelectorAll('.cycle-tile-val')].map(n => n.textContent)[2]);
test('G/F: no ovulation day while pregnant, or one that falls inside her period', async () => {
  assert.notEqual(await ovDayTile({}), 'نامشخص', 'control');
  assert.equal(await ovDayTile({ predictionsSuspended: true }), 'نامشخص');
  assert.equal(await ovDayTile({ ovulation: e.addISO(insightsA.lastStart, 5), periodLength: 6 }), 'نامشخص');
});

// ── L: pregnancy loss ──────────────────────────────────────────────────────────────────────────
const lossDays = { ...regularHistory('2026-06-10', [28, 27, 28, 29]), ...flowDays('2026-08-20', 9, 'heavy') };
const loss = analyze(lossDays, { pregnancyHistory: [{ since: '2026-07-12', endedOn: '2026-08-28' }] });
const noLoss = analyze(lossDays);
test('L: the bleed ending a pregnancy is not a period and the pregnancy is not a cycle', () => {
  assert.deepEqual(loss.pregnancyEndBleedStarts, ['2026-08-20']);
  const last = loss.cycleHistory[loss.cycleHistory.length - 1];
  assert.deepEqual([last.cycleLen, last.periodLen], [null, null]);
  assert.equal(loss.periodLength, 5);
  assert.ok(!M.buildDoctorQuestions({ days: lossDays, cycleHistory: loss.cycleHistory, intervals: [], bleedEpisodes: [], ovulatoryCycles: 0 }).some(q => q.q.includes('۸ روز')));
});
test('L control: without the recorded pregnancy the same bleed is a 9-day period and a 71-day cycle', () => {
  const last = noLoss.cycleHistory[noLoss.cycleHistory.length - 1];
  assert.deepEqual([last.cycleLen, last.periodLen], [71, 9]);
  assert.ok(M.buildDoctorQuestions({ days: lossDays, cycleHistory: noLoss.cycleHistory, intervals: [], bleedEpisodes: [], ovulatoryCycles: 0 }).some(q => q.q.includes('۸ روز')));
});
test('L: no "unusually long cycle" alert while the after-pregnancy card applies (42 days)', () => {
  const ended = { pregnancyHistory: [{ since: '2026-07-12', endedOn: '2026-08-28' }] };
  assert.equal(analyze(lossDays, ended).unusuallyLongCycle, false, 'day 36 after the end: the card applies');
  try {
    e.setToday('2026-10-20');
    assert.equal(analyze(lossDays, ended).unusuallyLongCycle, true, 'control: day 53, the card has expired');
  } finally { e.setToday(TODAY); }
});
const reportFor = a => ({ a, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
test('L: no PMS claim while the after-pregnancy card applies (phase tip, PMS alert)', () => {
  const a = { phase: 'pms', cycleDay: 45, periodLength: 5, trackingGoal: 'track', predictionPending: false, daysToNext: 4, pmsDays: 5 };
  assert.ok(feedIds(a).includes('phase') && alertIds(a).includes('pmsAlert'), 'control');
  const after = { ...a, recentPregnancyEnd: { endedOn: '2026-08-28', daysSince: 36 } };
  assert.ok(!feedIds(after).includes('phase'));
  assert.ok(!alertIds(after).includes('pmsAlert'));
});
test('L: Insights does not describe the loss bleed as "this period"', async () => {
  const intensity = a => render(M.Insights, { a, days: lossDays, today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false },
    doc => [...doc.querySelectorAll('.cycle-tile-val')].map(n => n.textContent)[0]);
  assert.equal(await intensity(loss), '—');
  assert.notEqual(await intensity(noLoss), '—', 'control');
});

const historyCells = doc => [...doc.querySelectorAll('.med-table tbody tr td:nth-child(2)')].map(n => n.textContent);
test('L: the report names the pregnancy and the bleed that ended it', async () => {
  const cells = await render(M.MedicalReport, reportFor(loss), historyCells);
  assert.equal(cells[0], 'خونریزی پایان بارداری');
  assert.equal(cells[1], 'بارداری');
  const plain = await render(M.MedicalReport, reportFor(noLoss), historyCells);
  assert.deepEqual(plain.slice(0, 2), ['در جریان', '۷۱'], 'control');
});

// ── W: withdrawal bleeds of a closed hormonal episode ──────────────────────────────────────────
const pillDays = { ...regularHistory('2026-05-06', [28, 28, 28, 28], 4), ...flowDays('2026-06-03', 4, 'light'), ...flowDays('2026-07-27', 5) };
test('W: after stopping the pill only the post-pill cycle counts, and it is named "long", not "varying"', async () => {
  const a = analyze(pillDays, { contraception: { method: 'shortActing', since: '2022-03-01', stoppedAt: '2026-06-01' } });
  assert.deepEqual(a.cycleHistory.map(c => c.cycleLen).filter(Boolean), [54]);
  assert.equal(a.cycleLength, 54);
  assert.equal(a.cycleLengthBand, 'long');
  const alert = M.generateAlertItems(a, {}, TODAY, false, 'jalali', Date.now()).find(x => x.id === 'highlyIrregular');
  assert.equal(alert.title, 'فاصلهٔ زیاد بین پریودها');
  const q = M.buildDoctorQuestions({ days: {}, cycleHistory: [], intervals: [54], bleedEpisodes: [], ovulatoryCycles: 0, isHighlyIrregular: true, cycleLengthBand: 'long' })[0].q;
  assert.ok(q.includes('بیشتر از ۳۸ روز'), q);
  const body = await render(M.MedicalReport, reportFor(a), doc => doc.body.textContent);
  assert.ok(body.includes('با فاصلهٔ زیاد (Infrequent)') && body.includes('بیشتر از ۳۸ روز'));
});
test('W boundary: WITHDRAWAL_BLEED_DAYS = 7 — a bleed 7 days after stopping is a withdrawal bleed, 8 days is a period', () => {
  const base = regularHistory('2026-05-06', [28, 28, 28, 28], 4);
  const lenOf = start => analyze({ ...base, ...flowDays(start, 9, 'light'), ...flowDays('2026-07-27', 5) },
    { contraception: { method: 'shortActing', since: '2022-03-01', stoppedAt: '2026-06-01' } }).cycleHistory.find(c => c.start === start).periodLen;
  assert.equal(lenOf('2026-06-08'), null);
  assert.equal(lenOf('2026-06-09'), 9);
});
test('W control: a copper IUD (non-hormonal) keeps every interval', () => {
  const a = analyze(pillDays, { contraception: { method: 'copperIud', since: '2022-03-01', stoppedAt: '2026-06-01' } });
  assert.ok(a.cycleHistory.filter(c => c.cycleLen === 28).length >= 3);
});

// ── F: frequent cycles ─────────────────────────────────────────────────────────────────────────
const frequent = analyze(regularHistory('2026-09-24', [24, 22, 21, 20, 22, 19, 20, 18], 6));
test('F: short steady cycles are frequent, and every surface says so', async () => {
  assert.equal(frequent.cycleLengthBand, 'short');
  const alert = M.generateAlertItems(frequent, {}, TODAY, false, 'jalali', Date.now()).find(x => x.id === 'highlyIrregular');
  assert.equal(alert.title, 'پریودهای نزدیک به هم');
  const intervals = frequent.cycleHistory.map(c => c.cycleLen).filter(Boolean);
  const q = M.buildDoctorQuestions({ days: {}, cycleHistory: [], intervals, bleedEpisodes: [], ovulatoryCycles: 0, isHighlyIrregular: true, cycleLengthBand: 'short' })[0].q;
  assert.ok(q.includes('کمتر از ۲۴ روز'), q);
  const body = await render(M.MedicalReport, reportFor(frequent), doc => doc.body.textContent);
  assert.ok(body.includes('پرتکرار (Frequent)') && body.includes('کوتاه‌تر از ۲۴ روز'));
});
test('F control: short cycles that also vary widely stay "irregular", not "frequent"', () => {
  const varied = analyze(regularHistory('2026-09-20', [15, 26, 15, 16, 27, 15, 16]));
  assert.ok(varied.cycleLength < 24, String(varied.cycleLength));
  assert.ok(varied.irregularityReasons.includes('variability'), varied.irregularityReasons.join());
  assert.equal(varied.cycleLengthBand, null);
});

// ── J: late injection ──────────────────────────────────────────────────────────────────────────
const injDays = { ...flowDays('2026-04-20', 3, 'light'), ...flowDays('2026-07-25', 4, 'light'), ...flowDays('2026-10-01', 2, 'spotting') };
const late = analyze(injDays, { contraception: { method: 'injectable', since: '2026-06-17' } });
const onTime = analyze(injDays, { contraception: { method: 'injectable', since: '2026-08-01' } });
test('J: 108 days after the last injection she is told it is late; 63 days after, nothing', () => {
  assert.deepEqual(late.injectableLate, { daysSince: 108 });
  assert.equal(onTime.injectableLate, null);
  assert.ok(alertIds(late).includes('injectableLate'));
  assert.ok(!alertIds(onTime).includes('injectableLate'), 'control');
});
test('J: no fertile-window alert during a late injection', () => {
  const a = { ...late, fertileStart: TODAY, fertileEnd: e.addISO(TODAY, 3), nextStart: e.addISO(TODAY, 20), noPeriodNote: null };
  assert.ok(!alertIds(a).includes('fertileAlert'));
  assert.ok(alertIds({ ...a, injectableLate: null }).includes('fertileAlert'), 'control: missed dose re-opens the window claim');
});
test('J: no next-period date on the injection; a plain user keeps hers', () => {
  assert.equal(M.nextPeriodHeadline(late, TODAY).label, null);
  assert.equal(M.nextPeriodHeadline(onTime, TODAY).label, null);
  assert.notEqual(M.nextPeriodHeadline(insightsA, TODAY).label, null, 'control');
});
test('J: the engine reports a late injection even with no bleeding logged at all', () => {
  assert.deepEqual(analyze({}, { contraception: { method: 'injectable', since: '2026-06-17' } }).injectableLate, { daysSince: 108 });
});

// ── 2026-12-16: her onboarding answer alone is not a measured irregularity ─────────────────────
// One 29-day cycle and «نامنظم» at onboarding:
// the engine still flags her (the prior keeps her early windows wide), but the doctor brief asked
// about a hormone workup for cycles that "fluctuate a lot" beside «۲۹ تا ۲۹ روز در ۱ سیکل», and
// the report stated "high variance". Each surface is checked against a measured control.
const toldIrregular = e.analyze({ ...flowDays('2026-08-15', 5), ...flowDays('2026-09-13', 5) }, 'track', 'irregular');
const measuredIrregular = analyze(regularHistory('2026-09-20', [22, 35, 24, 37, 23]));
const briefFor = a => M.buildDoctorQuestions({ days: {}, cycleHistory: [], intervals: a.cycleHistory.map(c => c.cycleLen).filter(Boolean),
  bleedEpisodes: [], ovulatoryCycles: 0, isHighlyIrregular: a.isHighlyIrregular, irregularityReasons: a.irregularityReasons,
  cycleLengthBand: a.cycleLengthBand, developmentallyNormal: a.developmentallyNormal, minCycle: a.minCycle, maxCycle: a.maxCycle });
test('onboarding-prior: preconditions — flagged by her answer alone; the control is measured', () => {
  assert.deepEqual(toldIrregular.irregularityReasons, ['onboarding-prior']);
  assert.equal(toldIrregular.isHighlyIrregular, true);
  assert.ok(measuredIrregular.irregularityReasons.includes('variability'), measuredIrregular.irregularityReasons.join());
});
test('onboarding-prior: no "my cycles fluctuate a lot" question in the doctor brief', () => {
  const asks = a => briefFor(a).some(q => q.q.includes('نوسان زیادی'));
  assert.equal(asks(toldIrregular), false);
  assert.equal(asks(measuredIrregular), true, 'control: a measured variability still asks');
});
test('onboarding-prior: no "very irregular" feed alert', () => {
  assert.ok(!alertIds(toldIrregular).includes('highlyIrregular'));
  assert.ok(alertIds(measuredIrregular).includes('highlyIrregular'), 'control');
});
test('onboarding-prior: the medical report claims no variance', async () => {
  const text = a => render(M.MedicalReport, reportFor(a), doc => doc.body.textContent);
  const told = await text(toldIrregular);
  assert.ok(!told.includes('نوسان زیاد (Irregular)') && !told.includes('نوسان زیادی'), 'no irregular stat or alert');
  const measured = await text(measuredIrregular);
  assert.ok(measured.includes('نوسان زیاد (Irregular)') && measured.includes('نوسان زیادی'), 'control');
});
test('onboarding-prior: the Insights confidence reason does not say her cycles fluctuated', async () => {
  const reason = async a => {
    setupDom();
    const root = M.createRoot(document.getElementById('root'));
    await M.act(async () => { root.render(M.React.createElement(M.Insights, { a, days: {}, today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false })); });
    const badge = document.querySelector('.conf-badge-btn');
    assert.ok(badge, 'the confidence badge renders');
    await M.act(async () => { badge.click(); }); // the reason is behind the badge
    const says = document.body.textContent.includes('طول سیکل‌های اخیرت خیلی با هم فرق داشته');
    await M.act(async () => { root.unmount(); });
    return says;
  };
  assert.equal(await reason(toldIrregular), false);
  assert.equal(await reason(measuredIrregular), true, 'control');
});
