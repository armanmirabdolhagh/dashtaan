#!/usr/bin/env node
/* =============================================================================
   Dashtan backtest report — the DEV HARNESS side of the prediction self-validation loop.

   Replays analyze() over historical prefixes (via engine.backtest) and prints, in plain
   text: window hit-rate, median/mean forecast error per lead, and a confidence-calibration
   table. This is how you turn "the tuning constants are hand-chosen and unvalidated" into
   evidence — score them against real outcomes before touching them.

   USAGE
     node scripts/backtest-report.cjs                 # runs built-in synthetic cohorts
     node scripts/backtest-report.cjs backup.json     # scores a real exported Dashtan backup
     node scripts/backtest-report.cjs a.json b.json   # scores several backups, one report each

   A backup is the plaintext profile JSON (the object with a `days` map). Encrypted backups
   must be decrypted in-app first — this script never touches crypto or the network, matching
   the app's own boundary. Everything runs locally; nothing leaves the machine.
   ============================================================================= */
const path = require('path');
const fs = require('fs');
const api = require(path.join(__dirname, '..', 'src', 'engine.js'));
const { dayForecast } = require(path.join(__dirname, '..', 'src', 'forecast.js'));

const pct = x => (x == null ? '  —  ' : (x * 100).toFixed(0).padStart(3) + '%');
const num = (x, d = 1) => (x == null ? '—' : Number(x).toFixed(d));

function reportOne(label, days, opts) {
  const r = api.backtest(days, opts);
  console.log('\n' + '─'.repeat(64));
  console.log('▶ ' + label);
  console.log('─'.repeat(64));
  if (r.insufficient) {
    console.log(`  Not enough history: have ${r.haveCycles} cycle(s), need ${r.neededCycles}.`);
    return;
  }
  console.log(`  cycles scored: ${r.cyclesScored}   goal: ${opts.trackingGoal || 'track'}   stage: ${opts.cycleStage || 'unknown'}`);
  console.log(`  HEADLINE (${r.headlineLead}-day lead): window hit-rate ${pct(r.headline.windowHitRate)}, median error ${num(r.headline.medianAbsErr)} d`);
  console.log('');
  console.log('  lead │ hit-rate │ med err │ mean err │ signed │ floorViol │  late  │ pending');
  console.log('  ─────┼──────────┼─────────┼──────────┼────────┼───────────┼────────┼────────');
  for (const L of r.leads) {
    const p = r.perLead[L];
    // signed: + => period arrived LATER than predicted (app predicts too early); - => too late.
    const s = p.medianSignedErr == null ? '  — ' : (p.medianSignedErr >= 0 ? '+' : '') + num(p.medianSignedErr);
    // Every lead is a real measurement. Until 2026-10-14 the engine floored predictionEarliest at
    // today+2, which made lead<2 rows a guaranteed 100% floor violation and this report starred them
    // as unscoreable; the floor is now today, so the 1-day row means what it says.
    console.log(
      `  ${String(L).padStart(3)}d │  ${pct(p.windowHitRate)}   │  ${num(p.medianAbsErr).padStart(4)} d │  ${num(p.meanAbsErr).padStart(4)} d │ ${String(s).padStart(5)}d │   ${pct(p.floorViolationRate)}   │  ${pct(p.lateRate)} │  ${pct(p.pctPending)}`
    );
  }
  if (r.calibration.length) {
    // Column order is the argument (decision D5, 2026-09-07). "realized hit-rate" used to be the
    // last and therefore the loudest column, and it is the one that CANNOT be compared across
    // bands: it scores the period against a window the engine widened at the same moment it
    // lowered the confidence number beside it. Printing the median window width IMMEDIATELY after
    // it is what stops the misreading — 93% at a 20-day window on a 40-day cycle stops looking
    // like an achievement the instant the 20 is on the same line. The two right-hand columns are
    // the width-independent ones, and a retune argument has to come from those.
    console.log('\n  confidence calibration');
    console.log('  claimed band │  n  │ claimed │ own-window hit │ window │ med err │ hit ±3d');
    console.log('  ─────────────┼─────┼─────────┼────────────────┼────────┼─────────┼─────────');
    for (const b of r.calibration) {
      // The overconfidence flag now keys off the FIXED-width column, not the own-window one. On the
      // old basis it could not fire for a badly-hedging user at all: a wide enough window makes the
      // realized rate ~100% however wrong the prediction is.
      const basis = b.fixedWidthHitRate;
      const flag = (b.claimedConfidence != null && basis != null && b.claimedConfidence / 100 - basis > 0.15) ? '  ⚠ overconfident' : '';
      const w = b.medianWindowWidth == null ? '  —  ' : b.medianWindowWidth.toFixed(0) + ' d';
      const me = b.medianAbsErr == null ? '  —  ' : b.medianAbsErr.toFixed(1) + ' d';
      console.log(`  ${(b.range[0] + '–' + b.range[1] + '%').padStart(11)} │ ${String(b.n).padStart(3)} │  ${pct(b.claimedConfidence / 100)}  │      ${pct(b.realizedHitRate)}     │ ${w.padStart(6)} │ ${me.padStart(7)} │  ${pct(basis)}${flag}`);
    }
    console.log('  own-window hit = did it land in the window the engine drew ITSELF (widens as');
    console.log('  confidence falls, so not comparable across bands — see engine.js). hit ±3d and');
    console.log('  med err are width-independent; argue any confidence change from those.');
  }
}

// --- fertile window (synthetic cohorts only; added 2026-11-14) ---------------
// Period prediction is scored above; the fertile window never was
// (Duane 2016 and Setton 2016 measured fertile-window predictions, not period dates). A `prevent`
// user acts on the days the calendar does NOT paint as fertile, so the number that matters is
// MISSED: days that were truly fertile but shown as not fertile, on the day itself, from only what
// was logged by then.
//
// Truth is the synthetic generator's own ovulation day, and the fertile days are ovulation-5 ..
// ovulation (Wilcox 1995's six-day window). This checks the engine against a MODEL of ovulation,
// not against real women: no real backup holds BBT (the real-data backtest). For the flow-only
// cohorts the model is "ovulation = next start - 14", the same textbook assumption the engine's
// calendar method leans on, so those rows flatter the engine; the BBT cohorts' truth comes from the
// generated temperature shift instead.
const FERTILE_DAYS_BEFORE_OVULATION = 5;
const FERTILE_MIN_PRIOR_CYCLES = 3;
function reportFertileWindow(days, cycles) {
  // A model that puts ovulation inside the bleed (an 18-day cycle minus a 14-day luteal phase) is
  // the model failing, not the engine: those cycles are not scored.
  const scorable = cycles.filter(c => c.length - (api.diff(c.ovulation, api.addISO(c.start, c.length))) > 5);
  if (scorable.length < cycles.length) {
    console.log(`  fertile window: not scored (the ovulation model puts ovulation inside the period in ${cycles.length - scorable.length} cycle(s))`);
    return;
  }
  let fertileTotal = 0, missed = 0, infertileTotal = 0, flagged = 0;
  const missedByCycleDay = [];
  for (let c = FERTILE_MIN_PRIOR_CYCLES; c < cycles.length; c++) {
    const { start, length, ovulation } = cycles[c];
    const truth = new Set();
    for (let k = 0; k <= FERTILE_DAYS_BEFORE_OVULATION; k++) truth.add(api.addISO(ovulation, -k));
    for (let i = 0; i < length; i++) {
      const today = api.addISO(start, i);
      const known = {};
      for (const d of Object.keys(days)) if (d <= today) known[d] = days[d];
      api.setToday(today);
      const shown = dayForecast(api.analyze(known, 'prevent', null), today, known[today]).fertile;
      if (truth.has(today)) { fertileTotal++; if (!shown) { missed++; missedByCycleDay.push(i + 1); } }
      else { infertileTotal++; if (shown) flagged++; }
    }
  }
  api.setToday('2028-01-01');
  const rate = (n, d) => (d ? pct(n / d) : '  —  ');
  console.log(`  fertile window (goal: prevent, cycles ${FERTILE_MIN_PRIOR_CYCLES + 1}+, each day scored on that day)`);
  console.log(`    MISSED  truly fertile, shown NOT fertile: ${missed}/${fertileTotal} = ${rate(missed, fertileTotal)}` +
    (missedByCycleDay.length ? `   (cycle days: ${[...new Set(missedByCycleDay)].sort((x, y) => x - y).join(',')})` : ''));
  console.log(`    over-flagged  not fertile, shown fertile:  ${flagged}/${infertileTotal} = ${rate(flagged, infertileTotal)}`);
}
function cyclesFrom(first, lengths, lutealDays) {
  // lutealDays: days from ovulation to the next start. The BBT generator puts the first high
  // reading `lutealTarget` days before the next start, and ovulation the day before that reading.
  const out = []; let start = first;
  for (const L of lengths) { out.push({ start, length: L, ovulation: api.addISO(start, L - lutealDays) }); start = api.addISO(start, L); }
  return out;
}

// --- synthetic cohorts (used when no backup file is given) -------------------
function buildFromLengths(first, lengths) {
  const days = {};
  let start = first;
  for (const L of lengths) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = api.addISO(start, L);
  }
  return days;
}
function jitter(base, spread, n, seed) {
  // deterministic pseudo-random cycle lengths around `base` ± spread
  const out = []; let s = seed;
  for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; out.push(base + Math.round(((s / 0x7fffffff) * 2 - 1) * spread)); }
  return out;
}

// Added 2026-07-22 alongside the firstHigh/personalLuteal anchor fix (see
// docs/MENSTRUAL_SCIENCE_REFERENCES.md "Luteal phase length variability" addendum). The four
// buildFromLengths() cohorts above log flow only — NEVER BBT — so ovulationConfirmed is always
// false and every prediction runs through the "pending" branch, where cycleLength (not
// personalLuteal/floorE) almost always dominates the nextStart point estimate via laterISO. That
// meant this harness's built-in cohorts could not detect a real regression in the
// firstHigh-anchored/personalized branch, or in the floor-only edge cases — a targeted one-off
// script (not this repeatable harness) was needed to actually verify that fix. These two cohorts
// close that gap so the anchor fix (and anything that touches it later) is exercised by `npm run
// backtest` / this script going forward, not just by ad-hoc verification.
function buildFromLengthsWithBBT(first, lengths, lutealTarget = 12) {
  // Same period-flow logging as buildFromLengths, PLUS a realistic BBT thermal shift each cycle:
  // low baseline through most of the cycle, then a >=0.2C rise starting `lutealTarget` days before
  // the NEXT period start — i.e. the first elevated reading (Sensiplan's 1.hM / this codebase's
  // `firstHigh`) lands lutealTarget days before the next start, so detectThermalShift confirms a
  // real shift most cycles and personalLuteal gets computed from real observations, not the
  // population default. Exercises the ovulationConfirmed branch (nextStart=addISO(shift.firstHigh,
  // personalLuteal)), which the flow-only cohorts above never reach.
  const days = {};
  let start = first;
  for (const L of lengths) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const firstHighOffset = L - lutealTarget; // 0-based day index of the first elevated reading
    for (let i = 0; i < L; i++) {
      const iso = api.addISO(start, i);
      const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
    }
    start = api.addISO(start, L);
  }
  return days;
}

function runSynthetic() {
  console.log('No backup file given — running synthetic cohorts.');
  console.log('(Pass a real exported backup JSON to score your own history: node scripts/backtest-report.cjs backup.json)');
  api.setToday('2028-01-01');
  const LUTEAL_FLOW_ONLY = 14;
  const cohorts = [
    ['Clockwork regular (28d, no variance)', '2026-01-01', Array(10).fill(28), false, 'regular'],
    ['Mildly variable (28d ± 2)', '2026-01-01', jitter(28, 2, 12, 7), false, 'regular'],
    ['Irregular (30d ± 6)', '2026-01-01', jitter(30, 6, 14, 42), false, 'irregular'],
    ['PCOS-like (long & highly variable, 40d ± 14)', '2025-06-01', jitter(40, 14, 14, 99), false, 'irregular'],
    ['BBT-confirmed regular (28d, luteal ~12d, real thermal shift each cycle)', '2026-01-01', Array(10).fill(28), true, 'regular'],
    ['BBT-confirmed, mildly variable (28d ± 2, luteal ~12d)', '2026-01-01', jitter(28, 2, 12, 7), true, 'regular'],
    ['Thin history, short cycles, no BBT (18d x6) — window-inversion-guard regression cohort', '2026-01-01', Array(6).fill(18), false, null],
  ];
  for (const [label, first, lengths, bbt, cycleStage] of cohorts) {
    const days = bbt ? buildFromLengthsWithBBT(first, lengths, 12) : buildFromLengths(first, lengths);
    reportOne(label, days, { trackingGoal: 'track', cycleStage });
    reportFertileWindow(days, cyclesFrom(first, lengths, bbt ? 12 + 1 : LUTEAL_FLOW_ONLY));
  }
}

function runFiles(files) {
  for (const f of files) {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(f, 'utf8')); }
    catch (e) { console.error(`\n✗ ${f}: could not read/parse (${e.message}). If this is an encrypted backup, decrypt it in-app first.`); continue; }
    const migrated = api.migrateBackup(raw);
    const days = api.sanitizeDays(migrated.days || {});
    const opts = { trackingGoal: raw.trackingGoal || raw.goal || 'track', cycleStage: raw.cycleStage || null };
    reportOne(path.basename(f), days, opts);
  }
}

const args = process.argv.slice(2);
if (args.length) runFiles(args); else runSynthetic();
