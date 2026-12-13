// Clinical consistency fuzzer — finds the kind of bug the gynecologist case review finds, without a review.
// It generates many random synthetic patients (cycle history × situation), runs the real engine, alerts,
// feed, headline, doctor questions, the doctor report and Insights, and checks clinical invariants
// distilled from past case-review fixes. Each violation prints a seed;
// re-run one patient with:  node scripts/clinical-fuzz.mjs --seed 123 --verbose
// Usage: node scripts/clinical-fuzz.mjs [--n 400] [--seed S] [--verbose]
import { JSDOM } from 'jsdom';
import esbuild from 'esbuild';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const N = Number(arg('--n', 400));
const ONLY_SEED = arg('--seed', null);
const VERBOSE = process.argv.includes('--verbose');
const TODAY = '2026-10-03';

const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  requestAnimationFrame: cb => setTimeout(cb, 0), IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
const origError = console.error; console.error = (...a) => { if (!String(a[0]).includes('act(')) origError(...a); };

const entry = `
  import React, { act } from 'react'; import { createRoot } from 'react-dom/client';
  import { MedicalReport, buildDoctorQuestions } from './src/components.jsx';
  import { Insights } from './src/tabs/Insights.jsx';
  import { generateDailyFeed, generateAlertItems } from './src/feed.js';
  import { nextPeriodHeadline } from './src/cycleHeadline.js';
  import * as E from './src/engine.js';
  globalThis.__M = { React, act, createRoot, MedicalReport, buildDoctorQuestions, Insights, generateDailyFeed, generateAlertItems, nextPeriodHeadline, E };`;
const out = await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'jsx' }, bundle: true, write: false,
  format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl' }, logLevel: 'silent' });
await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const M = globalThis.__M, E = M.E;
E.setToday(TODAY);

// ── seeded random patient ──────────────────────────────────────────────────────────────────────
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const SITUATIONS = ['none', 'none', 'none', 'pill', 'pillStopped', 'injectableOnTime', 'injectableLate', 'larc', 'copperIud',
  'pregnant', 'postpartum', 'postpartumBf', 'loss'];
const FLOWS = ['light', 'medium', 'heavy'];

function makePatient(seed) {
  const r = rng(seed), pick = xs => xs[Math.floor(r() * xs.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const mean = pick([20, 24, 28, 28, 30, 35, 42]), spread = pick([0, 1, 3, 8, 15]);
  const nCycles = int(1, 10), periodLen = int(2, 9), logBbt = r() < 0.4, spotting = r() < 0.3;
  const situation = pick(SITUATIONS);
  const days = {};
  let start = E.addISO(TODAY, -int(0, 40));
  const starts = [start];
  for (let i = 0; i < nCycles; i++) { start = E.addISO(start, -Math.max(12, mean + int(-spread, spread))); starts.unshift(start); }
  for (let c = 0; c < starts.length; c++) {
    const s = starts[c], next = starts[c + 1] || TODAY, len = E.diff(s, next) || 28;
    for (let i = 0; i < periodLen; i++) { const d = E.addISO(s, i); if (d <= TODAY) days[d] = { flow: i === 0 ? 'medium' : pick(FLOWS) }; }
    if (logBbt) {
      const ov = Math.max(periodLen + 1, len - 14 + int(-2, 2)), shift = r() < 0.75;
      for (let i = 0; i < len; i++) { const d = E.addISO(s, i); if (d > TODAY) break;
        days[d] = { ...days[d], bbt: +(36.3 + (shift && i > ov ? 0.35 : 0) + (r() - 0.5) * 0.12).toFixed(2) }; }
    }
    if (spotting && len > periodLen + 6) { const d = E.addISO(s, int(periodLen + 2, len - 3)); if (d <= TODAY) days[d] = { ...days[d], flow: 'spotting' }; }
  }
  const opts = { goal: pick(['track', 'track', 'conceive', 'avoid']) };
  if (situation === 'pill') opts.contraception = { method: 'shortActing', since: starts[0] };
  if (situation === 'pillStopped') opts.contraception = { method: 'shortActing', since: '2022-01-01', stoppedAt: starts[Math.floor(starts.length / 2)] };
  if (situation === 'injectableOnTime') opts.contraception = { method: 'injectable', since: E.addISO(TODAY, -int(5, 80)) };
  if (situation === 'injectableLate') opts.contraception = { method: 'injectable', since: E.addISO(TODAY, -int(100, 160)) };
  if (situation === 'larc') opts.contraception = { method: 'larc', since: starts[0] };
  if (situation === 'copperIud') opts.contraception = { method: 'copperIud', since: starts[0] };
  // Realistic pregnancies: no periods while pregnant (the conception date is in the past).
  const clearFlow = (from, to) => { for (const d of Object.keys(days)) if (d >= from && d <= to && days[d].flow) { const { flow: _flow, ...rest } = days[d]; days[d] = rest; } };
  if (situation === 'pregnant') { opts.pregnantSince = E.addISO(TODAY, -int(14, 70)); clearFlow(opts.pregnantSince, TODAY); }
  if (situation.startsWith('postpartum')) {
    opts.postpartum = { since: E.addISO(TODAY, -int(10, 120)), breastfeeding: situation === 'postpartumBf' };
    clearFlow(E.addISO(opts.postpartum.since, -270), E.addISO(opts.postpartum.since, -1));
  }
  if (situation === 'loss') {
    const s = E.addISO(TODAY, -int(60, 120)), end = E.addISO(s, int(30, 50));
    opts.pregnancyHistory = [{ since: s, endedOn: end }]; clearFlow(s, E.addISO(end, -6));
  }
  return { seed, situation, mean, spread, nCycles, periodLen, logBbt, spotting, days, opts };
}

const analyze = p => E.analyze(p.days, p.opts.goal, null, false, p.opts.postpartum || null, p.opts.pregnantSince || null,
  p.opts.contraception ? { ...p.opts.contraception, history: [] } : null, {}, null, p.opts.pregnancyHistory || []);

async function renderText(Component, props, clickLabel = null) {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = M.createRoot(host);
  await M.act(async () => { root.render(M.React.createElement(Component, props)); });
  const btn = clickLabel && [...host.querySelectorAll('button')].find(b => b.textContent.includes(clickLabel));
  if (btn) await M.act(async () => { btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  const text = host.textContent;
  await M.act(async () => { root.unmount(); }); host.remove();
  return text;
}

// ── invariants (each one = a past case-review bug class) ───────────────────────────────────────
const HORMONAL = ['shortActing', 'larc', 'injectable'];
function invariants(p, a, alerts, feed, headline, questions, report, insights) {
  const v = [], fail = (id, msg) => v.push({ id, msg });
  const method = p.opts.contraception && !p.opts.contraception.stoppedAt ? p.opts.contraception.method : null;
  const hormonal = HORMONAL.includes(method) && !(method === 'injectable' && a.injectableLate);
  const pregnant = !!p.opts.pregnantSince, postpartum = !!a.postpartumActive;
  const noOvulationClaim = hormonal || pregnant || postpartum || a.predictionsSuspended || !!a.injectableLate;
  const ids = alerts.map(x => x.id), feedIds = feed.map(x => x.id);

  if (noOvulationClaim && ids.includes('fertileAlert')) fail('fertile-on-suppression', `fertile alert while ${p.situation}`);
  // A bleeding-day tip is allowed on a hormonal method (forecast.js claimablePhase); any other phase claim is not.
  const phaseClaim = feedIds.includes('phase') && !(hormonal && a.phase === 'menstrual');
  if (noOvulationClaim && (ids.includes('pmsAlert') || phaseClaim)) fail('phase-on-suppression', `PMS/phase "${a.phase}" claim while ${p.situation}`);
  if (a.recentPregnancyEnd && (ids.includes('pmsAlert') || feedIds.includes('phase'))) fail('phase-after-loss', 'PMS/phase claim after pregnancy end');
  // Pregnancy/postpartum dates are hidden by the caller (predictionsSuspended); the pill and LARC keep a bleed date by design.
  if (method === 'injectable' && headline.label) fail('next-period-on-suppression', `next-period date "${headline.label}" while ${p.situation}`);
  if (pregnant && feedIds.includes('bbt_action')) fail('bbt-nudge-pregnant', 'temperature nudge while pregnant');

  const lens = (a.cycleHistory || []).map(c => c.cycleLen).filter(Number.isFinite);
  if (a.cycleLengthMeasured !== false && lens.length && a.cycleLength != null) {
    const lo = Math.min(...lens), hi = Math.max(...lens);
    if (a.cycleLength < lo - 1 || a.cycleLength > hi + 1) fail('avg-outside-range', `avg cycle ${a.cycleLength} outside measured ${lo}–${hi}`);
  }
  // Checked on screen, not on a.ovulation: the engine may hold a date that no surface shows.
  const ovShown = [...insights.matchAll(/تخمک‌گذاری (?:تأیید شده|احتمالی) · روز ([۰-۹]+)|روز تخمک‌گذاریحدود روز ([۰-۹]+)/g)];
  for (const m of ovShown) {
    const day = Number((m[1] || m[2]).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
    if (day <= a.periodLength) fail('ovulation-in-period', `Insights shows ovulation on day ${day} of a ${a.periodLength}-day period`);
    if (noOvulationClaim || a.noPeriodNote) fail('ovulation-on-suppression', `Insights shows an ovulation day (${day}) while ${p.situation}`);
  }
  if (!p.logBbt && a.lutealSamples > 0) fail('luteal-without-bbt', `luteal measured from ${a.lutealSamples} cycles with no temperatures`);
  // Prediction-side counts (a.ovulatoryCycles / a.lutealSamples) are deliberately not checked: the
  // report's own figures are (report-luteal-vs-shifts below), and predictions were left as they are.
  // Year summary (deferredPanels.jsx) must count every period she logged in that year.
  const yearMatch = insights.match(/در سال [۰-۹]+، ([۰-۹]+) دوره ثبت شده/);
  const periodStarts = Object.keys(p.days).filter(d => p.days[d].flow && p.days[d].flow !== 'spotting' && !(p.days[E.addISO(d, -1)]?.flow && p.days[E.addISO(d, -1)].flow !== 'spotting'));
  if (yearMatch && periodStarts.length === 2 && Number(yearMatch[1].replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))) < 2 && !p.opts.contraception && !p.opts.postpartum && !p.opts.pregnancyHistory && !p.opts.pregnantSince)
    fail('year-summary-drops-period', `year summary says ${yearMatch[1]} period(s), she logged ${periodStarts.length}`);

  const fa2n = x => Number(String(x).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
  const realLens = (E.cycleRowsFromStarts(a.starts || [], a.lens || [])).map(r => r.cycleLen).filter(Number.isFinite);
  const s3 = insights.match(/خلاصه ۳ سیکل اخیر([۰-۹]+)روز · سیکل([۰-۹]+)روز · قاعدگی/);
  if (s3 && lens.length) {
    const v = fa2n(s3[1]), lo = Math.min(...lens), hi = Math.max(...lens);
    if (v < lo - 1 || v > hi + 1) fail('insights-3cycle-avg', `"last 3 cycles" average ${v} days, her cycles are ${lo}–${hi}`);
    if (fa2n(s3[2]) === 0) fail('insights-3cycle-avg', 'last-3 period average shows 0 days');
  }
  const reportCount = report.match(/([۰-۹]+)تعداد چرخه‌های ثبت‌شده/);
  const lutealN = report.match(/\(از ([۰-۹]+) سیکل\)/), shifts = report.match(/([۰-۹]+) \/ ([۰-۹]+)جهش حرارتی/);
  if (lutealN && shifts && fa2n(lutealN[1]) > fa2n(shifts[1])) fail('report-luteal-vs-shifts', `luteal "from ${fa2n(lutealN[1])} cycles" but only ${fa2n(shifts[1])} confirmed shifts`);
  if (reportCount && realLens.length && Math.abs(fa2n(reportCount[1]) - realLens.length) > 0 && !p.opts.contraception && !p.opts.pregnancyHistory && !p.opts.postpartum && !p.opts.pregnantSince)
    fail('report-cycle-count', `report says ${fa2n(reportCount[1])} cycles, she completed ${realLens.length}`);
  const longestPeriod = Math.max(0, ...(a.lens || []));
  if (questions.some(q => q.q.includes('۸ روز یا بیشتر')) && longestPeriod < 8) fail('question-unsupported', `"8 days or more" question, longest period ${longestPeriod}`);
  const band = a.cycleLengthBand, irregular = alerts.find(x => x.id === 'highlyIrregular');
  if (irregular && band === 'short' && !irregular.title.includes('پرتکرار')) fail('band-label', `short band but alert "${irregular.title}"`);
  if (irregular && band === 'long' && !irregular.title.includes('فاصلهٔ زیاد')) fail('band-label', `long band but alert "${irregular.title}"`);
  if (questions.length > 3) fail('too-many-questions', `${questions.length} questions`);
  const qs = questions.map(q => q.q); if (new Set(qs).size !== qs.length) fail('duplicate-question', 'same question twice');

  for (const [where, text] of [['report', report], ['insights', insights], ['alerts', alerts.map(x => `${x.title} ${x.text}`).join(' ')],
    ['questions', questions.map(q => `${q.q} ${q.evidence || ''}`).join(' ')], ['feed', feed.map(x => `${x.title || ''} ${x.text || ''}`).join(' ')]]) {
    const bad = text.match(/NaN|undefined|null|Infinity|\{\w+\}|\[object/);
    if (bad) fail('broken-text', `${where}: "…${text.slice(Math.max(0, bad.index - 30), bad.index + 30)}…"`);
    const latin = text.match(/(?<![A-Za-z])\d+(?![A-Za-z])/);
    if (latin) fail('latin-digits', `${where}: "…${text.slice(Math.max(0, latin.index - 25), latin.index + 25)}…"`);
    const neg = text.match(/(?:^|[\s(:])[-−][۰-۹]/);
    if (neg) fail('negative-number', `${where}: "…${text.slice(Math.max(0, neg.index - 25), neg.index + 25)}…"`);
  }
  return v;
}

// ── run ────────────────────────────────────────────────────────────────────────────────────────
const seeds = ONLY_SEED ? [Number(ONLY_SEED)] : Array.from({ length: N }, (_, i) => i + 1);
const byId = new Map(); let crashes = 0;
for (const seed of seeds) {
  const p = makePatient(seed);
  let v;
  try {
    const a = analyze(p);
    const alerts = M.generateAlertItems(a, {}, TODAY, false, 'jalali', Date.parse(TODAY));
    const feed = M.generateDailyFeed(a, {}, TODAY, {});
    const headline = M.nextPeriodHeadline(a, TODAY);
    const questions = M.buildDoctorQuestions({ ...a, days: p.days });
    const report = await renderText(M.MedicalReport, { a, days: p.days, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
    const insights = await renderText(M.Insights, { a, days: p.days, today: TODAY, onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false }, 'نمایش جزئیات');
    if (process.env.DUMP) console.log('REPORT:', report.slice(0, 1400), '\nINSIGHTS:', insights);
    v = invariants(p, a, alerts, feed, headline, questions, report, insights);
    if (VERBOSE) console.log(JSON.stringify({ situation: p.situation, mean: p.mean, spread: p.spread, cycles: p.nCycles, bbt: p.logBbt,
      cycleLength: a.cycleLength, band: a.cycleLengthBand, alerts: alerts.map(x => x.id), feed: feed.map(x => x.id), headline: headline.label,
      questions: questions.map(q => q.q) }, null, 1));
  } catch (err) { v = [{ id: 'crash', msg: String(err.stack || err).split('\n').slice(0, 2).join(' | ') }]; crashes++; }
  for (const x of v) { if (!byId.has(x.id)) byId.set(x.id, []); byId.get(x.id).push({ seed, situation: p.situation, msg: x.msg }); }
}
console.log(`\n${seeds.length} synthetic patients, ${byId.size} invariant(s) violated, ${crashes} crash(es)\n`);
for (const [id, list] of [...byId].sort((x, y) => y[1].length - x[1].length)) {
  const sits = [...new Set(list.map(x => x.situation))].join(', ');
  console.log(`✗ ${id} — ${list.length} patients [${sits}]`);
  for (const x of list.slice(0, 3)) console.log(`    seed ${x.seed} (${x.situation}): ${x.msg}`);
}
process.exit(byId.size ? 1 : 0);
