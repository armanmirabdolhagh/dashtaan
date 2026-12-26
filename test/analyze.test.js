// Tests for analyze(). Vector numbers: V7-V29 were defined in the original engine spec (the
// 2026-06-23 single-file-era spec — provenance only, its described behavior is superseded);
// V30-V35 in the bleed-classifier redesign;
// V36+ from later fix sessions. THIS FILE is the source of truth for current behavior (AGENTS.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

test('analyze: the no-data stub echoes pregnantSince and postpartumSince (2026-11-29)', () => {
  api.setToday('2026-11-29');
  const preg = api.analyze({}, 'track', null, false, null, '2026-01-01');
  assert.equal(preg.pregnantSince, '2026-01-01');
  const pp = api.analyze({}, 'track', null, false, { since: '2025-10-01', breastfeeding: true, history: [] });
  assert.equal(pp.postpartumSince, '2025-10-01');
  api.setToday(null);
});

test('analyze V7: no data', () => {
  api.setToday('2026-06-17');
  const result = api.analyze({}, 'track', null);
  assert.deepEqual(result, {
    hasData: false, cycleLength: 28, periodLength: 5, cycleLengthMeasured: false, periodLengthMeasured: false,
    pregnancyDangerSign: null, injectableLate: null, cycleLengthBand: null, pregnancyEndBleedStarts: [], starts: [],
    loggedCount: 0, pmsStart: null, pmsDays: 5,
    // regularity/regularityStd added to the stub 2026-08-23 — it previously omitted them, so
    // `a.regularity` was undefined for a zero-data user and components.jsx's medical-summary tile
    // rendered blank. See the stub's own comment in engine.js.
    regularity: 'unknown', regularityStd: null,
    isHighlyIrregular: false, irregularityReasons: [],
    cycleStage: null, developmentallyNormal: false, bleedEpisodes: [],
    // breastfeeding added 2026-09-22: an additive analyze() output so daily-actions.js's
    // life-stage gate stops re-deriving it from the raw profile. Present on the no-data stub too —
    // a woman who is nursing and has logged nothing is exactly the case that must not read as
    // "not nursing" and start being offered herbal teas.
    postpartumActive: false, breastfeeding: false, lamLikelyEffective: null,
    pregnantActive: false, predictionsSuspended: false, unusuallyLongCycle: false,
    // pregnantSince / postpartumSince echoed 2026-11-29: the drift checks read them, and a stub
    // without them silenced «still pregnant?» for every pregnant user who logs no bleeding.
    pregnantSince: null, postpartumSince: null,
    // recentPregnancyEnd added 2026-09-24 — computed before the no-data return on purpose: a woman
    // whose pregnancy just ended may have logged no flow yet, and she is who the card is for.
    recentPregnancyEnd: null,
    // bleedAfterLongGap added 2026-12-22 — no bleed, so no gap before one.
    bleedAfterLongGap: null,
    // noPeriodNote / postcoitalBleedNote added 2026-09-24 — no data, so neither can fire.
    noPeriodAskNote: null, emergencyPillLateNote: null, missedDoseNoBleedNote: null, betweenPeriodsBleedNote: null, noPeriodNote: null, perimenopausePregnancyNote: null, postcoitalBleedNote: null, offPeriodPainNote: null,
    heavyFlowNote: null, // added 2026-09-30
    contraception: false, contraceptionMethod: null, contraceptionActive: false,
    contraceptionSince: null, contraceptionStoppedAt: null, justStoppedContraception: false,
    emergencyContraceptionActive: false, emergencyContraceptionTakenOn: null, emergencyContraceptionType: null,
    missedDoseActive: false, missedDoseManuallyActive: false, missedDoseLoggedOn: null,
    // pbacHeavyBleedContext added 2026-08-16 with the copperIud bucket. This deepEqual is the only
    // assertion in the suite that pins the stub's FULL key set — that is its whole value, so a new
    // engine field is meant to land here deliberately rather than be waved through.
    // pbacMenorrhagiaNearMenarche added 2026-09-06 (index task 12) — false in the stub for the same
    // reason pbacMenorrhagiaSignal is: there is no logged data, so there is no menorrhagia episode
    // to be near or far from menarche, regardless of whether menarcheApprox was ever set.
    pbacMenorrhagiaSignal: false, latestPbacTotal: null, pbacHeavyBleedContext: null,
    pbacMenorrhagiaNearMenarche: false,
    // mucusCorroboratesShift added 2026-09-06 (index task 13): null in the stub for the same reason
    // as everywhere else there is no confirmed thermal shift to corroborate — there is no logged
    // data at all here, so "cannot tell" is the only honest value, not a computed disagreement.
    mucusCorroboratesShift: null,
    // Added 2026-10-08 (goal-aware fertile window, test/fertile-window-mode.test.js): no signs logged,
    // so no peak and no surge; the mode is still computed, from the goal alone ('track' → estimate).
    mucusPeakDate: null, lhSurgeDate: null, fertileWindowMode: 'estimate',
  });
});

test('analyze V8: single period, no BBT, no prior history -> predictionPending', () => {
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) {
    days[api.addISO('2026-06-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  }

  const r = api.analyze(days, 'track', null);
  assert.equal(r.cycleDay, 17);
  assert.equal(r.isOvulationConfirmed, false);
  assert.equal(r.ovulationStatus, 'early');
  assert.equal(r.predictionPending, true);
  // Today, not today+2 (2026-10-14): the pending floor no longer pushes the earliest date ahead.
  assert.equal(r.predictionEarliest, '2026-06-17');
  assert.equal(r.predictionLatest, null); // open-ended: zero cycle-length history
  // 2026-07-22: population default changed 14->12 (Math.round(11.8), Mitake 2023, firstHigh/
  // Sensiplan-anchored — matches this app's own measurement convention; 14 was the LH/OPK-anchored
  // textbook figure, anchored ~2-3 days earlier in the cycle than what this app measures). See
  // docs/MENSTRUAL_SCIENCE_REFERENCES.md "Luteal phase length variability" addendum.
  assert.equal(r.personalLuteal, 12); // default
  assert.equal(r.lutealSamples, 0);
  assert.equal(r.confidence, 45);
  assert.equal(r.phase, 'follicular');
  assert.equal(r.regularity, 'unknown');
});

test('analyze V9: two regular cycles, clear thermal shift confirmed -> high confidence', () => {
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }

  const r = api.analyze(days, 'track', null);
  assert.equal(r.isOvulationConfirmed, true);
  assert.equal(r.shiftStrength, 'clear');
  assert.equal(r.lutealSamples, 1);
  // 2026-07-22 (personalization gate): only 1 confirmed-shift observation exists here, below
  // MIN_LUTEAL_OBS_FOR_PERSONALIZATION (3) — oral BBT's low shift-detection sensitivity (~0.23
  // against an LH reference, Zhu 2021) means a single observation is too noisy to trust, so
  // personalLuteal falls back to POP_LUTEAL_DEFAULT (12) rather than this cycle's raw measured
  // value. personalLutealRaw still carries the raw, ungated value (14) for future distribution
  // analysis — see docs/MENSTRUAL_SCIENCE_REFERENCES.md 2026-07-22 addendum.
  assert.equal(r.personalLuteal, 12);
  assert.equal(r.personalLutealRaw, 14);
  assert.equal(r.predictionPending, false);
  // 05-24/05-26 (were 05-26/05-28 pre-gating, 05-20/05-22 pre-anchor-fix): nextStart now anchors
  // to firstHigh + the GATED personalLuteal (12, the population default, since n=1 < the gate),
  // not the raw single-cycle observation (14).
  assert.equal(r.predictionEarliest, '2026-05-24');
  assert.equal(r.predictionLatest, '2026-05-26');
  assert.equal(r.confidence, 92); // clear shift + lutealObs>=1 branch
  assert.equal(r.phase, 'luteal');
  assert.equal(r.possiblePregnancy, false);
});

test('analyze V10: highly irregular cycle history sets isHighlyIrregular via the variability-range path, not the length path', () => {
  // Three triggers exist: cycleLength outside the clinical band ('length'), FIGO range > threshold
  // ('variability'), or onboarding self-report with <3 intervals ('onboarding-prior'). This vector
  // trips only 'variability' (range 40-20=20 > 7; cycleLength=32 inside the adult [24,38] band).
  // irregularityReasons pins which trigger fired — the cycleLength assertion below is a belt-and-
  // suspenders guard that would catch a weighting change making cycleLength escape the band.
  // 2026-07-23: intervals changed from [20,55,22,60] (cycleLength 44) to [20,40,20,40]
  // (cycleLength 32) after the band tightened from [21,45] to [24,38] for adults. 2026-07-24:
  // trigger switched from std>7 to FIGO longest-minus-shortest range>7; range 20>7 still fires.
  api.setToday('2026-06-17');
  const days = {};
  const intervals = [20, 40, 20, 40];
  let start = '2026-01-01';
  for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  intervals.forEach((intv) => {
    start = api.addISO(start, intv);
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.cycleLength, 32); // inside [24,38] — cycle-length trigger does NOT fire; variability-range fires (range 20 > 7)
  assert.equal(r.isHighlyIrregular, true);
  assert.deepEqual(r.irregularityReasons, ['variability']); // pins that it's the range trigger, not the length trigger
  assert.equal(r.regularity, 'irregular');
  assert.equal(r.minCycle, 20);
  assert.equal(r.maxCycle, 40);
});

test('analyze: hormonal contraception caps confidence at 50 and skips shift detection', () => {
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-06-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 16; i++) {
    const iso = api.addISO('2026-06-01', i);
    days[iso] = { ...(days[iso] || {}), bbt: 36.3 + (i > 10 ? 0.5 : 0), hormonalContraception: true };
  }

  const r = api.analyze(days, 'track', null);
  assert.equal(r.contraception, true);
  assert.equal(r.confidence, 50);
  assert.equal(r.isOvulationConfirmed, false);
  assert.equal(r.ovulationStatus, 'contraception');
});

test('analyze: manual notPeriod override + only-data fallback can coexist (classification=period, manual=true)', () => {
  // Verified, intentional-looking interaction from this test file's own V12 — do not
  // "simplify" this to expect classification==='spotting'; the only-data fallback in
  // analyze() force-reclassifies the run back to 'period' because it's the only run in the
  // dataset, while leaving manual:true in place. A BleedEpisode model that assumes
  // classification and manual always agree will break on this case.
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 3; i++) days[api.addISO('2026-06-01', i)] = { flow: 'medium', notPeriod: true };

  const r = api.analyze(days, 'track', null);
  assert.deepEqual(r.bleedEpisodes, [{
    start: '2026-06-01', end: '2026-06-03', len: 3,
    classification: 'period', reason: 'only-data', manual: true,
    // pbacTotal/pbacPossibleMenorrhagia (added 2026-08-09) — null/false here because this fixture
    // never logs a `pbac` field on any day; see the PBAC test section further down for the
    // scored/flagged cases.
    pbacTotal: null, pbacPossibleMenorrhagia: false,
    // walidd (added 2026-10-10) — null because this fixture logs no pain; see V249-V253.
    walidd: null,
  }]);
});

test('analyze V13: possiblePregnancy can be true while phase is still "pms" (phase calc never reads possiblePregnancy)', () => {
  // Note (Open Question 3): This is documenting real current behavior, not asserting
  // it's correct UX — if this test starts failing because phase logic was changed to consult
  // possiblePregnancy, that's a deliberate behavior change to confirm with the spec's open
  // question, not a regression to silently "fix" back.
  api.setToday('2026-05-20');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }

  const r = api.analyze(days, 'track', null);
  assert.equal(r.possiblePregnancy, true);
  assert.equal(r.daysSinceShift, 35);
  assert.equal(r.phase, 'pms');
  // ovulatoryCycles/lutealSamples count PRIOR completed luteal observations, not the current
  // cycle's own (still-open) shift — both stay 0 here even though this cycle has a confirmed shift.
  assert.equal(r.ovulatoryCycles, 0);
  assert.equal(r.lutealSamples, 0);
});

test('analyze: lutealSamples and ovulatoryCycles agree while every high phase is 7-20 days', () => {
  // They were one value (lutealObs.length) until 2026-12-16 and are now two: ovulatoryCycles
  // counts every completed interval with a detected shift, lutealSamples only the ones whose high
  // phase passes the luteal estimator's [7,20] filter. Inside that band they must still agree; the
  // vector below is where they must not (2026-12-16).
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }

  const r = api.analyze(days, 'track', null);
  assert.equal(r.ovulatoryCycles, r.lutealSamples);
});

test('analyze: ovulatoryCycles counts confirmed shifts whose high phase is too short for the luteal estimate (2026-12-16)', () => {
  // Three confirmed shifts with 5-day high phases. lutealSamples stays 0 (V42: the estimator must
  // not be polluted), but the shifts happened — the very-short-highphase note says so — and the
  // full-analysis sentence «… N بار تخمک‌گذاری با جهش حرارتی تایید شده» used to read 0 here.
  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(5);
  api.setToday(api.addISO(lastStart, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.ovulationPatternNote, 'possible-very-short-highphase');
  assert.equal(r.lutealSamples, 0);
  assert.equal(r.ovulatoryCycles, 3);
  assert.equal(r.ovulatoryCycles, r.ovulationEvaluation.confirmed, 'same three shifts the coverage-gated evaluation confirms');
});

// ===========================================================================
// §4.7 Tier-1 pending-window changes: LH-surge tightening (Change 1) and
// variance-aware predictionLatest ceiling (Change 2). All anchored to a
// no-BBT (pending) cycle so predictionPending === true.
// ===========================================================================
// Helper: build a `days` object with 5-day periods at the given start dates.
function pwStarts(starts){ const d={}; starts.forEach(s=>{ for(let i=0;i<5;i++) d[api.addISO(s,i)]={flow:i<3?'medium':'light'}; }); return d; }

test('analyze V14 Change 1: multi-day LH surge raises predictionEarliest, leaves ceiling untouched', () => {
  api.setToday('2026-06-18');
  const S=['2026-03-09','2026-04-06','2026-05-04','2026-06-01'];
  const base = api.analyze(pwStarts(S),'track',null);
  assert.equal(base.pendingTightenedBy, null);
  assert.equal(base.predictionEarliest, '2026-06-18'); // today (today+2 until 2026-10-14)

  // Surge spans 06-11..06-15(peak). 06-11 is exactly 7 days before today (its verification
  // window has elapsed) AND 4 days before lastSurgeDate — i.e. the same event under the 5-day
  // buffer. This is the exact case the old `sd===lastSurgeDate` exclusion would have miscounted
  // as a prior false wave (priorFalseWaves=1 → gate closed); the diff<5 fix opens the gate.
  const days = pwStarts(S);
  ['2026-06-11','2026-06-12','2026-06-13','2026-06-14'].forEach(d=>days[d]={lh:'positive'});
  days['2026-06-15']={lh:'peak'};
  const r = api.analyze(days,'track',null);
  assert.equal(r.pendingTightenedBy, 'lh-surge');
  // 06-25 (was 06-27 pre-2026-07-22, before that 06-26): Part A: lutealSD(empty, cycleLength 28)
  // -> priorSD 1.6 -> buffer ceil(1.6*1.5)=3, floor sits one day tighter than the original
  // lutealBuffer=4. On top of that, 2026-07-22 moved the population-default personalLuteal 14->12
  // (see the personalLuteal test comments above) — this no-confirmed-shift path uses that default
  // directly as part of the floor calc, so it now lands 2 days earlier than before.
  assert.equal(r.predictionEarliest, '2026-06-25');           // raised
  assert.ok(r.predictionEarliest > base.predictionEarliest);
  assert.equal(r.predictionLatest, base.predictionLatest);    // ceiling unchanged
  assert.equal(r.predictionLatest, '2026-06-29');
  assert.equal(r.confidence, 60);                             // min(60, 60+8) — capped
});

test('analyze V15 Change 1: peak mucus within ±2d corroborates (lh-surge+mucus) but does not change the date math', () => {
  api.setToday('2026-06-18');
  const S=['2026-03-09','2026-04-06','2026-05-04','2026-06-01'];
  const lhOnly = pwStarts(S);
  ['2026-06-11','2026-06-12','2026-06-13','2026-06-14'].forEach(d=>lhOnly[d]={lh:'positive'});
  lhOnly['2026-06-15']={lh:'peak'};
  const a = api.analyze(lhOnly,'track',null);

  const withMucus = pwStarts(S);
  ['2026-06-11','2026-06-12','2026-06-13'].forEach(d=>withMucus[d]={lh:'positive'});
  withMucus['2026-06-14']={lh:'positive', mucus:'eggwhite'};   // peak mucus 1 day before the surge
  withMucus['2026-06-15']={lh:'peak'};
  const b = api.analyze(withMucus,'track',null);

  assert.equal(a.pendingTightenedBy, 'lh-surge');
  assert.equal(b.pendingTightenedBy, 'lh-surge+mucus');
  assert.equal(b.predictionEarliest, a.predictionEarliest);    // mucus is metadata-only
});

test('analyze V16 Change 1: confidence bump is +8, below the 60 cap when base is low', () => {
  api.setToday('2026-06-18');
  const S=['2026-05-04','2026-06-01'];                          // 1 interval -> base confidence 45
  const base = api.analyze(pwStarts(S),'track',null);
  assert.equal(base.confidence, 45);
  const days = pwStarts(S); days['2026-06-17']={lh:'peak'};
  const r = api.analyze(days,'track',null);
  assert.equal(r.pendingTightenedBy, 'lh-surge');
  assert.equal(r.confidence, 53);                              // 45 + 8, below cap
});

test('analyze V17 Change 1: a genuinely separate earlier false surge keeps the gate closed', () => {
  api.setToday('2026-06-18');
  const S=['2026-03-09','2026-04-06','2026-05-04','2026-06-01'];
  const days = pwStarts(S);
  days['2026-06-08']={lh:'positive'};   // 10d before today, 9d before the fresh surge -> distinct, elapsed, no shift
  days['2026-06-17']={lh:'peak'};       // fresh candidate surge
  const r = api.analyze(days,'track',null);
  assert.equal(r.pendingTightenedBy, null);                    // priorFalseWaves>=1 -> no tightening
  assert.equal(r.predictionEarliest, api.analyze(pwStarts(S),'track',null).predictionEarliest);
});

test('analyze V18 Change 1: does not fire — surge >3d old / highly irregular / no LH (graceful degradation)', () => {
  const S=['2026-03-09','2026-04-06','2026-05-04','2026-06-01'];
  api.setToday('2026-06-18');
  const old = pwStarts(S); old['2026-06-13']={lh:'peak'};      // 5 days old (>3)
  assert.equal(api.analyze(old,'track',null).pendingTightenedBy, null);

  // highly irregular at prediction time via short cycles (cycleLength<21 -> isHighlyIrregular)
  api.setToday('2026-06-12');
  const irr = pwStarts(['2026-04-04','2026-04-21','2026-05-08','2026-05-25','2026-06-08']);
  irr['2026-06-11']={lh:'peak'};
  const ri = api.analyze(irr,'track',null);
  assert.equal(ri.isHighlyIrregular, true);
  assert.deepEqual(ri.irregularityReasons, ['length']); // short ~15d cycles, length trigger only (range 3 < 7)
  assert.equal(ri.pendingTightenedBy, null);

  // no LH at all: must not crash (diff(sd,null) guard) and must not tighten
  api.setToday('2026-06-18');
  assert.equal(api.analyze(pwStarts(S),'track',null).pendingTightenedBy, null);
});

test('analyze V19 Change 2: narrows predictionLatest for a regular user when the raw max is an IQR outlier', () => {
  api.setToday('2026-06-20');
  // intervals: 40 (old outlier, IQR-removed), then 28,28,28,28 -> recent tight (std 0)
  const days = pwStarts(['2026-01-01','2026-02-10','2026-03-10','2026-04-07','2026-05-05','2026-06-02']);
  const r = api.analyze(days,'track',null);
  assert.equal(r.isHighlyIrregular, false);
  assert.deepEqual(r.irregularityReasons, []);
  assert.equal(r.predictionLatest, '2026-07-04');             // lastStart + round(28*1.15)=32
  assert.ok(r.predictionLatest < api.addISO('2026-06-02', 40)); // tighter than the raw maxCycle ceiling (2026-07-12)
  assert.ok(r.predictionLatest >= api.addISO('2026-06-02', 28)); // never below the IQR-trusted max (28)
});

test('analyze V20 Change 2: does not narrow — irregular / few samples / non-outlier real max retained', () => {
  // (a) highly irregular (short cycles) -> ceiling stays maxCycle/floor-based
  api.setToday('2026-06-12');
  const irr = api.analyze(pwStarts(['2026-04-04','2026-04-21','2026-05-08','2026-05-25','2026-06-08']),'track',null);
  assert.equal(irr.isHighlyIrregular, true);
  assert.deepEqual(irr.irregularityReasons, ['length']); // ~15d cycles < 24, length trigger only (range 3 < 7)
  // 2026-07-22: 06-29->06-27. Floor-based ceiling (ceilDays=Math.max(maxCycle, floorE+7)) is bound
  // by floorE here, and floorE=Math.max(periodLength+7, personalLuteal) moved 2 days earlier along
  // with the population-default personalLuteal change (14->12 — see the personalLuteal test
  // comments above).
  assert.equal(irr.predictionLatest, '2026-06-27');           // floor-based, not narrowed

  // (b) recent.length < 4 (only 3 intervals) -> iqr() returns raw, cannot fire
  api.setToday('2026-06-20');
  const few = api.analyze(pwStarts(['2026-03-12','2026-04-09','2026-05-07','2026-06-04']),'track',null);
  assert.equal(few.predictionLatest, '2026-07-02');           // lastStart + maxCycle(28)

  // (c) the raw max is a NON-outlier (survives IQR): the real 30-day cycle must be retained,
  //     never tightened past (candidate 33d is wider, so the only-if-tighter guard keeps 30).
  api.setToday('2026-06-25');
  const nonOut = api.analyze(pwStarts(['2026-02-10','2026-03-10','2026-04-07','2026-05-06','2026-06-05']),'track',null);
  assert.equal(nonOut.predictionLatest, '2026-07-05');        // lastStart + 30 (real interval preserved)
});

test('analyze V21 Change 1: irregular via variability-range path (cycleLength in band) blocks tightening', () => {
  // Intervals 20,36,20,36,20,36 -> weighted cycleLength ~30. cycleStage=null, so
  // developmentallyNormal=false and the adult FIGO band [24,38] applies — 30 is inside it, so the
  // cycle-length trigger does NOT fire. But the longest-minus-shortest RANGE is 36-20=16, far past
  // the adult FIGO variability band of 7 (switched 2026-07-24 from the old std>7 trigger — 16>7 the
  // same way std~8>7 did, so this vector still flags irregular, just via the correct statistic).
  // With a fresh otherwise-qualifying surge (1 day ago, priorFalseWaves===0), the gate must see the
  // resolved isHighlyIrregular=true (the trigger runs before the prediction branch) and not tighten.
  const starts=['2026-01-01','2026-01-21','2026-02-26','2026-03-18','2026-04-23','2026-05-13','2026-06-18'];
  api.setToday('2026-06-22');
  const base = api.analyze(pwStarts(starts),'track',null);
  const days = pwStarts(starts); days['2026-06-21']={lh:'peak'};
  const r = api.analyze(days,'track',null);
  assert.equal(r.isHighlyIrregular, true);
  assert.deepEqual(r.irregularityReasons, ['variability']);    // variability-range path only: range 16 > 7; cycleLength in [24,38] so length trigger does NOT fire
  assert.ok(r.cycleLength >= 24 && r.cycleLength <= 38);
  assert.equal(r.pendingTightenedBy, null);                   // gate now sees the resolved flag
  assert.equal(r.predictionEarliest, base.predictionEarliest); // unchanged — no tightening
});

// ===========================================================================
// V22–V25: ovulation-pain exclusion + hot-flash note (see V22-V25 below).
// NOTE: numbered V22+ (not V17–V20 as an external prompt assumed) because the
// prediction-window tests above already occupy V14–V21. All outputs below were
// generated by running the engine, not constructed by hand.
// ===========================================================================
const P_HF = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26']; // 4 regular periods -> 3 completed cycles
function logSym(d, iso, id){ const e = d[iso] || {}; e.symptoms = [...(e.symptoms||[]), id]; d[iso] = e; }

test('analyze V22: ovulation_pain logged mid-cycle across 2 cycles is EXCLUDED from symptomPatterns', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-13','2025-01-15','2025-02-10','2025-02-12'].forEach(x => logSym(d, x, 'ovulation_pain'));
  const r = api.analyze(d, 'track', null);
  // it is logged data, but the premenstrual/recurring classifier must never label it
  assert.ok(!r.symptomPatterns.some(p => p.id === 'ovulation_pain'));
  assert.equal(r.hotFlashNote, null);
});

test('analyze V23: hot_flash premenstrually but NO mid-cycle logging -> insufficient, still no note', () => {
  // CHANGED 2026-09-05 — this asserted `premenstrual`, and that verdict was manufactured. This user
  // opens the app around her period and never mid-cycle, so the app has EIGHT premenstrual
  // observations and ZERO baseline ones. "More common before your period than at other times" is a
  // comparison with one side missing; the old window-length denominator scored every unopened
  // mid-cycle day as a confirmed absence and called it dominance.
  //
  // The second assertion is the one that matters and is why this is not just a relabel: hotFlashNote
  // must STILL be null. It used to be null by accident (a 'premenstrual' verdict suppressed it); it
  // is now null because nonCyclicHotFlashPattern requires a positive 'recurring' finding rather than
  // `!premenstrual`. Without that consumer fix this exact user — textbook premenstrual hot flashes —
  // would be told she may be perimenopausal.
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-01','2025-01-29','2025-02-26'].forEach(s => { logSym(d, api.addISO(s,-3), 'hot_flash'); logSym(d, api.addISO(s,-2), 'hot_flash'); });
  const r = api.analyze(d, 'track', null);
  const p = r.symptomPatterns.find(x => x.id === 'hot_flash');
  assert.ok(p, 'the symptom is still reported — insufficient is a verdict, not absence');
  assert.equal(p.pattern, 'insufficient');
  assert.equal(p.baseObserved, 0, 'and it carries WHY, so the card can say what would change it');
  assert.ok(p.premObserved > 0);
  assert.equal(r.hotFlashNote, null, 'a premenstrual pattern must never route to the perimenopause note');
});

test('analyze V24: hot_flash logged mid-cycle (non-premenstrual) across 2 cycles -> note fires', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-13','2025-01-15','2025-02-10','2025-02-12'].forEach(x => logSym(d, x, 'hot_flash'));
  const r = api.analyze(d, 'track', null);
  assert.ok(!r.symptomPatterns.some(p => p.id === 'hot_flash' && p.pattern === 'premenstrual'));
  assert.equal(r.hotFlashNote, 'general'); // enough anchor via 3 completed cycles
});

test('analyze V25: hot_flash logged in only 1 cycle -> note suppressed (guard holds)', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-13','2025-01-15'].forEach(x => logSym(d, x, 'hot_flash'));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.hotFlashNote, null); // <2 cycles of presence
});

test('analyze V51: same non-premenstrual hot_flash pattern as V24, but with perimenopauseFlag=true -> routes to \'perimenopause\' instead of \'general\'', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-13','2025-01-15','2025-02-10','2025-02-12'].forEach(x => logSym(d, x, 'hot_flash'));
  const r = api.analyze(d, 'track', null, true);
  assert.equal(r.hotFlashNote, 'perimenopause');
});

test('analyze V51b: regression — perimenopauseFlag defaults to false, so an omitted 4th arg still behaves like V24', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-13','2025-01-15','2025-02-10','2025-02-12'].forEach(x => logSym(d, x, 'hot_flash'));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.hotFlashNote, 'general');
});

// ===========================================================================
// §4.x ovulationPatternNote (Tier-2 Part B): stateless, non-diagnostic flag for
// well-logged cycles with no confirmed thermal shift. Derived from `days`, no schema field.
// ===========================================================================
// Build 5 periods (=4 completed cycles), 28d apart, with a per-cycle-day BBT function.
function anovBuild(bbtFn){
  const d={}; const starts=['2026-02-01','2026-03-01','2026-03-29','2026-04-26','2026-05-24'];
  starts.forEach(s=>{ for(let i=0;i<28;i++){ const iso=api.addISO(s,i); const e=i<5?{flow:i<3?'medium':'light'}:{}; const t=bbtFn(i); if(t!=null) e.bbt=t; if(Object.keys(e).length) d[iso]=e; } });
  return d;
}

test('analyze V26 ovulationPatternNote: fires when well-covered cycles show no thermal shift', () => {
  api.setToday('2026-06-10');
  const flat = anovBuild(() => 36.40);                        // full BBT coverage, perfectly flat -> no shift
  assert.equal(api.analyze(flat,'track',null).ovulationPatternNote, 'possible-anovulatory-pattern');
});

test('analyze V27 ovulationPatternNote: does not fire when cycles are ovulatory (clear shift)', () => {
  api.setToday('2026-06-10');
  const shifted = anovBuild(i => i < 14 ? 36.30 + (i%2)*0.03 : 36.75 + (i%2)*0.03); // 3-over-6 rise each cycle
  assert.equal(api.analyze(shifted,'track',null).ovulationPatternNote, null);
});

test('analyze V28 ovulationPatternNote: does not fire without BBT coverage (no false positive for calendar-only users)', () => {
  api.setToday('2026-06-10');
  const noBbt = anovBuild(() => null);
  assert.equal(api.analyze(noBbt,'track',null).ovulationPatternNote, null);
});

test('analyze V29 ovulationPatternNote: suppressed under contraception and developmentally-normal (cycleStage new)', () => {
  api.setToday('2026-06-10');
  const flat = anovBuild(() => 36.40);
  // cycleStage 'new' — anovulation is physiologically expected post-menarche
  assert.equal(api.analyze(flat,'track','new').ovulationPatternNote, null);
  // hormonal contraception — anovulation is expected by design
  const hc = anovBuild(() => 36.40);
  Object.keys(hc).forEach(k => { if(hc[k].bbt!=null) hc[k].hormonalContraception = true; });
  assert.equal(api.analyze(hc,'track',null).ovulationPatternNote, null);
});

// ===========================================================================
// Bleed classification redesign. V30+ are the
// verified regression/fix vectors called out in that spec's "Verify before
// finishing" section — each was run against the real engine, not hand-derived.
// ===========================================================================

test('analyze V30: ordinary ovulation spotting at cycle-day 14 is spotting, NOT a fabricated period start', () => {
  // Old behavior: a single light day landing outside the flat gap<10 window defaulted to
  // 'period', fabricating a cycle start. Fix: classify by proximity to the CONFIRMED thermal
  // shift's ovulation date instead.
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 3 ? 'medium' : 'light' };
  days['2026-05-12'] = { flow: 'light' }; // single light day, day 14 of the 04-29 cycle
  for (let i = 0; i < 20; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 13 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05; // shift confirms ~day 17
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }

  const r = api.analyze(days, 'track', null);
  assert.equal(r.periodsCount, 2); // NOT 3 — the spotting day must not become a fabricated 3rd period
  assert.deepEqual(r.starts, ['2026-04-01', '2026-04-29']);
  const spotEp = r.bleedEpisodes.find(e => e.start === '2026-05-12');
  assert.equal(spotEp.classification, 'spotting');
  assert.equal(spotEp.reason, 'ovulation-anchored');
});

test('analyze V31: multi-day light PCOS breakthrough run is spotting, not forced to period by the old len<=1 cliff', () => {
  // Old behavior: ANY light-only run of 2+ days was forced to 'period' regardless of intensity
  // (the len<=1 cliff). Fix: compare against this user's OWN observed period-length baseline.
  api.setToday('2026-08-01');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 3; i++) days[api.addISO('2026-05-19', i)] = { flow: 'light' }; // 3-day light-only breakthrough run

  const r = api.analyze(days, 'track', null);
  assert.equal(r.periodsCount, 2);
  const bt = r.bleedEpisodes.find(e => e.start === '2026-05-19');
  assert.equal(bt.classification, 'spotting');
  assert.equal(bt.reason, 'personal-baseline');
});

test('analyze V32: PCOS phantom-period isHighlyIrregular flip is fixed — an incidental spotting day no longer fabricates a cycle', () => {
  // Verified regression from the spec: a PCOS-like user (gaps 35/60/40, isHighlyIrregular=true,
  // confidence=40, ovulationStatus resolved not pending) got ONE incidental single-day spotting log
  // 20 days into the 60-day gap, which flipped isHighlyIrregular to false and confidence to 60 under
  // the old gap<10 logic (the IQR outlier filter was structurally too weak to catch the resulting
  // phantom 20-day interval). Confidence value raised 25->40 on 2026-08-03 — see the
  // isHighlyIrregular branch's own comment in engine.js and the real-data backtest's calibration
  // correction; this vector only pins that the value doesn't move when it shouldn't, not the
  // specific number.
  api.setToday('2026-01-01');
  const starts = ['2024-01-01'];
  starts.push(api.addISO(starts[0], 35));
  starts.push(api.addISO(starts[1], 60));
  starts.push(api.addISO(starts[2], 40));
  const days = {};
  starts.forEach(s => { for (let i = 0; i < 5; i++) days[api.addISO(s, i)] = { flow: i < 3 ? 'medium' : 'light' }; });
  const base = api.analyze(days, 'track', null);
  assert.equal(base.isHighlyIrregular, true);
  assert.ok(base.irregularityReasons.includes('length'));       // weighted cycleLength >38 (PCOS-long cycles)
  assert.ok(base.irregularityReasons.includes('variability')); // range 60-35=25 > 7
  assert.equal(base.confidence, 40);

  const withSpot = { ...days, [api.addISO(starts[1], 20)]: { flow: 'light' } };
  const r = api.analyze(withSpot, 'track', null);
  assert.equal(r.isHighlyIrregular, true); // must NOT flip to false
  assert.equal(r.confidence, 40);          // must NOT jump to the non-irregular branch's value
  assert.equal(r.minCycle, 35);            // no fabricated 20-day interval
  const spot = r.bleedEpisodes.find(e => e.start === api.addISO(starts[1], 20));
  assert.equal(spot.classification, 'spotting');
});

test('analyze V33: genuine short 2-day periods are still classified as real periods (the naive len<=2 fix regressed this)', () => {
  // An earlier, rejected proposal (widen len<=1 to len<=2, drop the gap check) misclassified
  // EVERY real period as spotting for a user whose genuine periods are always 2 days. The
  // personal-baseline fallback must compare against the user's OWN typical length, not a literal.
  api.setToday('2026-08-01');
  const starts = [];
  let s = '2026-01-01';
  for (let i = 0; i < 5; i++) { starts.push(s); s = api.addISO(s, 27); }
  const days = {};
  starts.forEach(st => { for (let i = 0; i < 2; i++) days[api.addISO(st, i)] = { flow: 'light' }; });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.periodsCount, starts.length); // all 5 periods recognized as real, none demoted to spotting
  r.bleedEpisodes.forEach(e => assert.equal(e.classification, 'period'));
});

test('analyze V34: cold start — a brand-new user\'s very first bleeding log classifies sensibly with no history', () => {
  api.setToday('2026-08-01');
  const days = {};
  days['2026-07-30'] = { flow: 'light' }; // single light day, first-ever log, no history to compare against
  const r = api.analyze(days, 'track', null);
  assert.equal(r.periodsCount, 1);
  assert.equal(r.bleedEpisodes[0].classification, 'period');
  assert.equal(r.bleedEpisodes[0].reason, 'only-data'); // only-data fallback: can't leave a user with zero real periods
});

// ===========================================================================
// premenstrual-precursor (added 2026-07-29). A light
// run landing near expectedMenses no longer automatically becomes the period start if a
// subsequent run with real flow follows within PRECURSOR_LOOKAHEAD days — it defers to that later
// run instead, closing a fragmentation gap the luteal-anchored rule had (a lone premenstrual spot
// fabricating an extra, too-early "period" while the real, continuous flow a day or two later
// became ANOTHER separately-counted period).
// ===========================================================================

test('analyze V46: a light spot 2 days before expectedMenses, followed 2 days later by real flow, defers to the real flow as the period start', () => {
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 20; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 13 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05; // firstHigh=2026-05-12, expectedMenses=2026-05-24 (POP_LUTEAL_DEFAULT=12, <3 obs)
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  days['2026-05-22'] = { flow: 'light' }; // expectedMenses-2: within mensesTol(3), a single light day
  for (let i = 0; i < 5; i++) days[api.addISO('2026-05-24', i)] = { flow: i < 3 ? 'medium' : 'light' }; // expectedMenses itself: real flow, 2 days after the spot (within PRECURSOR_LOOKAHEAD(3))

  const r = api.analyze(days, 'track', null);
  const spotEp = r.bleedEpisodes.find(e => e.start === '2026-05-22');
  assert.equal(spotEp.classification, 'spotting');
  assert.equal(spotEp.reason, 'premenstrual-precursor');
  const periodEp = r.bleedEpisodes.find(e => e.start === '2026-05-24');
  assert.equal(periodEp.classification, 'period');
  assert.equal(periodEp.reason, 'flow');
  assert.equal(r.periodsCount, 3); // NOT 4 — the precursor spot must not fabricate an extra period
  assert.deepEqual(r.starts, ['2026-04-01', '2026-04-29', '2026-05-24']);
});

test('analyze V47: regression — a light spot near expectedMenses with NO real-flow run following is still the period start (real menses can start light)', () => {
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < 20; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 13 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05; // same shift as V46: firstHigh=2026-05-12, expectedMenses=2026-05-24
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  days['2026-05-24'] = { flow: 'light' }; // lands exactly on expectedMenses, but nothing real-flow follows it anywhere nearby

  const r = api.analyze(days, 'track', null);
  const ep = r.bleedEpisodes.find(e => e.start === '2026-05-24');
  assert.equal(ep.classification, 'period');
  assert.equal(ep.reason, 'luteal-anchored'); // unchanged pre-2026-07-29 behavior when there's no run to defer to
  assert.equal(r.periodsCount, 3);
});

test('analyze V48: premenstrual-precursor also fires with NO BBT data at all (Piece 3 fallback, not just the shift-anchored branch)', () => {
  // No bbt field anywhere in this test — detectThermalShift never confirms a shift, so Piece 1
  // never decides and every run falls through to Piece 3's personal-baseline comparison. A
  // 2-day light run matching the user's own 2-day baseline (not "brief") used to become 'period'
  // unconditionally; it should now defer if real flow follows within days, same as the
  // shift-anchored branch does.
  api.setToday('2026-08-01');
  const days = {};
  for (let i = 0; i < 2; i++) days[api.addISO('2026-01-01', i)] = { flow: 'light' }; // period 1: 2-day light, establishes baseline via 'flow' (len=2 > cold-start floor of 1)
  for (let i = 0; i < 2; i++) days[api.addISO('2026-01-29', i)] = { flow: 'light' }; // period 2: 2-day light, baseline stays 2
  for (let i = 0; i < 2; i++) days[api.addISO('2026-02-24', i)] = { flow: 'light' }; // precursor: 2-day light (2026-02-24/25), len==baseline so NOT "brief" — must reach the new check
  // 2026-02-26 deliberately left unlogged so the precursor and the real period are two SEPARATE
  // runs (gap>1 day) rather than merging into one contiguous run at the grouping step.
  for (let i = 0; i < 5; i++) days[api.addISO('2026-02-27', i)] = { flow: i < 2 ? 'medium' : 'light' }; // real period, starts 2 days after the precursor's end

  const r = api.analyze(days, 'track', null);
  const precursorEp = r.bleedEpisodes.find(e => e.start === '2026-02-24');
  assert.equal(precursorEp.classification, 'spotting');
  assert.equal(precursorEp.reason, 'premenstrual-precursor');
  const periodEp = r.bleedEpisodes.find(e => e.start === '2026-02-27');
  assert.equal(periodEp.classification, 'period');
  assert.equal(periodEp.reason, 'flow');
  assert.equal(r.periodsCount, 3); // NOT 4 — the precursor must not fabricate an extra period
  assert.deepEqual(r.starts, ['2026-01-01', '2026-01-29', '2026-02-27']);
});

test('analyze V49: spottingPatternNote fires after >=2 cycles with recurring premenstrual-precursor spotting', () => {
  api.setToday('2026-12-01');
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 5; c++) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const fh = 18; // 30d BBT cycle -> firstHigh day18, expectedMenses day30
    for (let i = 0; i < 30; i++) {
      const iso = api.addISO(start, i);
      const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
    }
    if (c < 4) { // every cycle but the last gets a 2-day precursor spot at expectedMenses-2/-1
      const d27 = api.addISO(start, 27), d28 = api.addISO(start, 28);
      days[d27] = { ...(days[d27] || {}), flow: 'light' };
      days[d28] = { ...(days[d28] || {}), flow: 'light' };
    }
    start = api.addISO(start, 30);
  }
  const r = api.analyze(days, 'track', null);
  const precursors = r.bleedEpisodes.filter(e => e.reason === 'premenstrual-precursor');
  assert.equal(precursors.length, 4); // 4 qualifying cycles, well over the >=2 bar
  assert.equal(r.spottingPatternNote, 'recurring-premenstrual-spotting');
});

test('analyze V50: regression — spottingPatternNote does NOT fire from a single cycle\'s premenstrual-precursor spotting', () => {
  api.setToday('2026-12-01');
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 5; c++) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const fh = 18;
    for (let i = 0; i < 30; i++) {
      const iso = api.addISO(start, i);
      const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
    }
    if (c === 1) { // exactly ONE cycle gets a precursor spot — recurrence bar (>=2) must not be met
      const d27 = api.addISO(start, 27), d28 = api.addISO(start, 28);
      days[d27] = { ...(days[d27] || {}), flow: 'light' };
      days[d28] = { ...(days[d28] || {}), flow: 'light' };
    }
    start = api.addISO(start, 30);
  }
  const r = api.analyze(days, 'track', null);
  const precursors = r.bleedEpisodes.filter(e => e.reason === 'premenstrual-precursor');
  assert.equal(precursors.length, 1); // the single episode is still correctly classified as spotting...
  assert.equal(r.spottingPatternNote, null); // ...but one cycle alone doesn't count as "recurring"
});

test('analyze V35: cycleStage="irregular" nudges isHighlyIrregular while history is sparse (<3 real intervals), then stops mattering once real data accumulates', () => {
  api.setToday('2026-08-01');
  const sparse = ['2026-05-01', '2026-05-29', '2026-06-26']; // 2 tight intervals, would not trip isHighlyIrregular alone
  const daysSparse = {};
  sparse.forEach(st => { for (let i = 0; i < 5; i++) daysSparse[api.addISO(st, i)] = { flow: i < 3 ? 'medium' : 'light' }; });
  const sparseBase = api.analyze(daysSparse, 'track', null);
  assert.equal(sparseBase.isHighlyIrregular, false);
  assert.deepEqual(sparseBase.irregularityReasons, []);
  const sparseIrregular = api.analyze(daysSparse, 'track', 'irregular');
  assert.equal(sparseIrregular.isHighlyIrregular, true); // self-report trusted ahead of sparse data
  assert.deepEqual(sparseIrregular.irregularityReasons, ['onboarding-prior']); // only prior fires, not measured triggers

  const dense = ['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26']; // 3 real intervals, same tight spacing
  const daysDense = {};
  dense.forEach(st => { for (let i = 0; i < 5; i++) daysDense[api.addISO(st, i)] = { flow: i < 3 ? 'medium' : 'light' }; });
  const denseIrregular = api.analyze(daysDense, 'track', 'irregular');
  assert.equal(denseIrregular.isHighlyIrregular, false); // enough real data now — self-report no longer overrides
  assert.deepEqual(denseIrregular.irregularityReasons, []); // onboarding-prior gate requires <3 rawIntervals; dense has 3
});

// ===========================================================================
// V36 — window-inversion guard (found 2026-07-22 while backtesting the firstHigh anchor fix,
// unrelated to that fix itself — reproduces identically regardless of the personalLuteal default).
// A user with thin history and short logged cycles could get predictionLatest < predictionEarliest
// (e.g. "not before day 19, not after day 17"): the "never earlier than today+2" safety clamp on
// predictionEarliest fires independently of, and after, predictionLatest is computed from
// floorE/maxCycle, and nothing reconciled them. Fixed with a final end-of-block invariant in
// engine.js (collapses to predictionLatest=predictionEarliest rather than leaving an inverted
// window) rather than patching each heuristic that touches earliest/latest individually.
// ===========================================================================

test('analyze V36: predictionLatest is never earlier than predictionEarliest (window-inversion guard)', () => {
  // Reproduces the exact shape that surfaced the bug: no BBT, short (18d) cycles, thin history
  // (3 intervals -> Change 2's narrowing needs recent.length>=4, so it can't mask this), evaluated
  // close enough to "today" that the today+2 safety clamp on predictionEarliest actually engages.
  api.setToday('2026-03-17');
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < 4; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = api.addISO(start, 18);
  }
  const r = api.analyze(days, 'track', null);
  assert.equal(r.predictionPending, true);
  assert.ok(r.predictionLatest != null);
  // The actual invariant this test guards: ceiling must never sit before the floor.
  assert.ok(r.predictionLatest >= r.predictionEarliest,
    `predictionLatest (${r.predictionLatest}) must be >= predictionEarliest (${r.predictionEarliest})`);
});

// ===========================================================================
// V37 — personalLuteal empirical-Bayes shrinkage (2026-07-22, same session as the firstHigh
// anchor fix). V9 above already covers the GATE at n=1 (below MIN_LUTEAL_OBS_FOR_PERSONALIZATION=3,
// falls back to POP_LUTEAL_DEFAULT untouched). This test covers what happens once the gate is
// cleared (n>=3): the raw median is NOT used verbatim — it's shrunk toward POP_LUTEAL_DEFAULT (12)
// by weight n/(n+k), k=(3.0/2.8)^2≈1.148 (within-woman/between-woman SD ratio, not a generic
// default like 4 — see the user's derivation preserved in docs/MENSTRUAL_SCIENCE_REFERENCES.md's
// 2026-07-22 addendum). At n=3: weight=3/4.148≈0.723, so a raw median of 10 shrinks to
// round(0.723*10 + 0.277*12)=11 — distinguishable from both the unshrunk raw value (10) and the
// population default (12), so this test can't pass by accident if shrinkage regresses to either
// extreme. personalLutealRaw keeps carrying the true unshrunk median (10) alongside the shrunk,
// clamped personalLuteal (11) so the raw distribution stays inspectable later.
// ===========================================================================

test('analyze V37: personalLuteal shrinks the raw luteal median toward the population default once the gate is cleared (n=3)', () => {
  api.setToday('2026-01-01');
  const days = {};
  let start = '2025-01-01';
  const L = 26, lutealTarget = 10; // real median luteal length this synthetic user exhibits
  for (let c = 0; c < 4; c++) { // 4 cycles -> 3 confirmed-shift observations
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const firstHighOffset = L - lutealTarget;
    for (let i = 0; i < L; i++) {
      const iso = api.addISO(start, i);
      const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
    }
    start = api.addISO(start, L);
  }
  api.setToday(api.addISO(start, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.lutealSamples, 3); // gate cleared: 3 >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION
  assert.equal(r.personalLutealRaw, 10); // true median of the 3 observations, ungated
  assert.equal(r.personalLuteal, 11); // shrunk: round(0.723*10 + 0.277*12) = 11, not 10 or 12
});

// ===========================================================================
// V38/V39 — personalLuteal/avgLuteal clamp SPLIT (2026-07-23, immediately after the V37 shrinkage
// fix above, same session): personalLuteal keeps its original [9,17] clamp (protects date
// PREDICTIONS from an absurd value on detector misfire) but avgLuteal (the displayed stat and the
// classification-side anchor) now uses a separately-clamped [6,17] value (classificationLuteal in
// engine.js) so a genuinely-short measured luteal phase isn't silently rounded up to 9 before it's
// shown to the user. lutealObsFrom's own [7,20] collection filter plus shrinkage always pulling
// toward POP_LUTEAL_DEFAULT=12 means the floor of 6 can never actually bind in practice (proved in
// engine.js's own comments) — the real newly-visible band is 7-8, which used to vanish under the
// single [9,17] clamp. These two vectors pin exactly that band using the same 4-cycles/3-observations
// construction as V37, just with a shorter target luteal length.
// ===========================================================================

function buildLutealCohort(lutealTarget) {
  const days = {};
  let start = '2025-01-01';
  const L = 24;
  for (let c = 0; c < 4; c++) { // 4 cycles -> 3 confirmed-shift observations, same shape as V37
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const firstHighOffset = L - lutealTarget;
    for (let i = 0; i < L; i++) {
      const iso = api.addISO(start, i);
      const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
    }
    start = api.addISO(start, L);
  }
  return { days, lastStart: start };
}

test('analyze V38: a persistently 7-day measured luteal phase surfaces via avgLuteal (8) even though personalLuteal stays floored at 9, and fires possible-short-luteal-pattern', () => {
  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(7);
  api.setToday(api.addISO(lastStart, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.lutealSamples, 3);
  assert.equal(r.personalLutealRaw, 7); // true median of the 3 observations, ungated
  // personalLuteal: shrunk = round(0.7233*7 + 0.2767*12) = round(8.383) = 8, then clamped to the
  // [9,17] prediction floor -> 9. This is the value that used to be the ONLY luteal figure shown
  // anywhere, silently hiding the true ~7-8 day estimate behind the prediction-safety floor.
  assert.equal(r.personalLuteal, 9);
  // avgLuteal (classificationLuteal, [6,17] clamp): same shrunk 8, but 8 clears the classification
  // floor untouched -> 8. Diverges from personalLuteal (9) by exactly the previously-hidden day.
  assert.equal(r.avgLuteal, 8);
  // 8 <= 8 threshold -> possible-short-luteal-pattern fires.
  assert.equal(r.ovulationPatternNote, 'possible-short-luteal-pattern');
});

test('analyze V39: an 8-day measured luteal phase shrinks to exactly 9 and does NOT fire possible-short-luteal-pattern (boundary just above the <=8 threshold)', () => {
  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(8);
  api.setToday(api.addISO(lastStart, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.lutealSamples, 3);
  assert.equal(r.personalLutealRaw, 8);
  // shrunk = round(0.7233*8 + 0.2767*12) = round(9.107) = 9 -- lands exactly on personalLuteal's
  // own floor, so no divergence in this particular case (both clamps agree on 9).
  assert.equal(r.personalLuteal, 9);
  assert.equal(r.avgLuteal, 9);
  // 9 > 8 threshold -> note does not fire, even though this user's measured luteal phase (8 raw,
  // clearly short of the population default) is only one day above V38's.
  assert.equal(r.ovulationPatternNote, null);
});

// ===========================================================================
// V40 — per-user PROSPECTIVE premenstrual window (rebuilt 2026-07-24). The symptomPatterns
// premenstrual window used to be a fixed [start-7,start+1] slab for every user. DRSP characterises
// symptom timing against THIS user's own luteal phase, so the window is now anchored to each
// cycle's MEASURED luteal phase (detectThermalShift firstHigh on [prevStart..onset]). This vector
// proves the adaptation: a confirmed 9-day-luteal user logs a symptom exactly 9 days before each
// onset (= that cycle's firstHigh). Under the OLD fixed-7 window (start-7..start+1) an onset-9 day
// fell OUTSIDE the premenstrual window entirely — it actually landed in the mid-cycle BASELINE
// window — so it would never have been labelled premenstrual. Under the luteal-anchored window it
// is correctly inside, and clusters to a 'premenstrual' verdict.
// ===========================================================================
test('analyze V40: a symptom logged at onset-9 in a confirmed 9-day-luteal user is premenstrual under the luteal-anchored window (would have been missed by the old fixed-7 slab)', () => {
  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(9); // firstHigh at cycle-day 15, onset at day 24 -> luteal 9
  // log 'bloating' at each cycle's firstHigh (= the NEXT onset minus 9): days 15, 39, 63.
  [15, 39, 63].forEach(off => {
    const iso = api.addISO('2025-01-01', off);
    days[iso] = { ...(days[iso] || {}), symptoms: [...((days[iso] || {}).symptoms || []), 'bloating'] };
  });
  api.setToday(api.addISO(lastStart, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.lutealSamples, 3); // confirmed-shift history exists -> measured anchor is used
  const bloat = r.symptomPatterns.find(p => p.id === 'bloating');
  assert.ok(bloat, 'bloating should be classified now that the window reaches back to firstHigh');
  assert.equal(bloat.pattern, 'premenstrual');
});

// ===========================================================================
// V41 — calendar-only ovulation marker uses the LH-anchored POP_LUTEAL_CALENDAR (14), not the
// firstHigh-anchored POP_LUTEAL_DEFAULT (12) (fixed 2026-07-24). With NO BBT logged there is no
// thermal shift, so the engine places the ovulation POINT estimate by counting back from the
// predicted menses. That count-back must use the ovulation->menses interval (~14, Crawford 2017),
// not the firstHigh->menses interval (12, Mitake 2023) which is only correct when measuring FROM
// firstHigh. Before the fix, ov sat at nextStart-12 (~2 days late) while the fertile window already
// (correctly) centred on cycleLength-14 — an internal inconsistency. This pins them in agreement.
// ===========================================================================
test('analyze V41: with no BBT (calendar-only), the ovulation estimate is 14 days before predicted menses (LH-anchored), not 12', () => {
  const starts = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23']; // 5 regular 28-day cycles, no BBT
  api.setToday('2025-05-10');
  const r = api.analyze(pwStarts(starts), 'track', null);
  assert.equal(r.isOvulationConfirmed, false);          // calendar-only: no thermal shift
  assert.equal(api.diff(r.ovulation, r.nextStart), 14); // ov = nextStart - 14 (was -12 before the fix)
  // and the ovulation marker now falls on/inside the fertile window it should sit in, not after it:
  assert.ok(r.ovulation >= r.fertileStart && r.ovulation <= addDays(r.fertileEnd, 3));
});
function addDays(iso, n){ return api.addISO(iso, n); }

// ===========================================================================
// V42 — below-floor short high-phase (added 2026-07-24). lutealObsFrom's [7,20] collection filter
// deliberately DROPS sub-7 measurements (at oral-BBT sensitivity ~0.23 a lone 4-6 day high-phase is
// more likely a mis-detected shift than a real 4-6 day luteal phase), so they never reach the
// personalLuteal estimator and can't fire the estimator-based possible-short-luteal-pattern branch.
// A SEPARATE 3-of-4 counter surfaces them non-diagnostically instead: confirmed-shift, well-covered
// cycles whose firstHigh->menses interval is <7 increment `shortHigh`, and >=3 of them fires
// possible-very-short-highphase (same count-don't-estimate posture as the anovulatory gate). This
// keeps the clinical signal reachable WITHOUT contaminating the estimator with noise.
// ===========================================================================
test('analyze V42: a persistent below-floor (<7d) high-phase fires possible-very-short-highphase without polluting the luteal estimator (lutealSamples stays 0)', () => {
  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(5); // firstHigh->menses = 5 days, below the [7,20] floor
  api.setToday(api.addISO(lastStart, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.lutealSamples, 0);                 // all 3 sub-7 observations correctly dropped by the filter
  assert.equal(r.ovulationPatternNote, 'possible-very-short-highphase');
});

// ===========================================================================
// V43 — irregularity variability trigger switched SD>7 -> FIGO range>7 (2026-07-24). FIGO 2018
// (Munro, IJGO 10.1002/ijgo.12666) defines regularity by longest-minus-shortest cycle range over
// ~12 months (<=7d adults / <=9d adolescents), NOT standard deviation. SD>7 was the wrong statistic
// AND far too permissive (an SD of 7 implies a range >20d), so it under-flagged irregular adults.
// This vector is the exact case the old trigger missed: intervals 24,32,25,31,26,30 -> range = 8
// (>7, so NOW flagged) but SD ≈ 3 (well under the old >7, so the OLD trigger did NOT flag it), with
// cycleLength ~28 inside the [24,38] band (so the cycle-length trigger doesn't fire either).
// ===========================================================================
test('analyze V43: an adult with cycle range 8 (SD ~3) is flagged irregular under FIGO range>7 — the old SD>7 trigger missed exactly this', () => {
  const starts=['2025-01-01','2025-01-25','2025-02-26','2025-03-23','2025-04-23','2025-05-19','2025-06-18']; // intervals 24,32,25,31,26,30
  api.setToday('2025-07-10');
  const r = api.analyze(pwStarts(starts),'track',null);
  assert.ok(r.cycleLength >= 24 && r.cycleLength <= 38);   // in-band: cycle-length trigger does NOT fire
  assert.notEqual(r.regularity, 'irregular');              // std-based grade still reads consistent (SD ~3) — the documented std-vs-range divergence
  assert.equal(r.isHighlyIrregular, true);                 // flagged purely by the FIGO range trigger (range 8 > 7)
  assert.deepEqual(r.irregularityReasons, ['variability']); // variability only: cycleLength in band, range 8 > 7
});

// ===========================================================================
// V44/V45 — developmentallyNormal expiry. Originally added 2026-07-26 as a dual "whichever comes
// first" expiry (12 completed cycles OR ~548 calendar days). REWRITTEN 2026-09-06 (task 27): that AND made the cycle-count half the binding constraint for essentially every real
// adolescent — a fast-logging girl could graduate into adult-strictness irregularity flagging
// within her first gynecologic year, the window the literature says is dominated by anovulatory
// cycles. developmentallyNormal is now gated on CALENDAR TIME ALONE — DEVELOPMENTAL_CYCLE_COUNT is
// no longer read at all (kept as a declared-but-unused record; see its own comment in engine.js) —
// and DEVELOPMENTAL_DAY_SPAN itself was widened 548 -> 1095 (365*3, the 3rd post-menarche
// gynecologic year, one year past the 2023 PCOS guideline's own 2-year floor). V44 is rewritten to
// pin the REMOVED behaviour (cycle count alone no longer graduates); V45 is updated to the new
// 1095-day boundary.
// ===========================================================================

test('analyze V44: a fast cycle count no longer graduates her early — developmentallyNormal stays true past 12, even past 15, completed cycles while she is still within the calendar window', () => {
  // Build 16 period starts (15 completed cycle intervals), spacing 28d, starting 2024-01-01.
  // Span = 15*28 = 420 days — well under the new 1095-day calendar threshold. Under the OLD rule
  // (rawIntervals.length < 12 ANDed in) this user would have graduated at 12 cycles / day 336,
  // over three cycles before this fixture's end, and lost the widened adolescent band while still
  // well inside her second gynecologic year. Under the new rule the cycle count is irrelevant.
  const starts = [];
  let s = '2024-01-01';
  for (let i = 0; i < 16; i++) { starts.push(s); s = api.addISO(s, 28); }

  const daysData = pwStarts(starts);

  // At 11 completed intervals (below the old 12-cycle threshold too): still developmentallyNormal,
  // unchanged from before.
  const startsMinus5 = starts.slice(0, 12); // 12 starts = 11 completed intervals
  api.setToday(api.addISO(startsMinus5[startsMinus5.length - 1], 10));
  const rBefore = api.analyze(pwStarts(startsMinus5), 'track', 'new');
  assert.equal(rBefore.developmentallyNormal, true, 'still developmentallyNormal at 11 completed cycles');

  // At 15 completed intervals (well past the old 12-cycle threshold, span 420d still under 1095):
  // developmentallyNormal must now STAY true — this is the behaviour that changed.
  api.setToday(api.addISO(starts[starts.length - 1], 10));
  const rAfter = api.analyze(daysData, 'track', 'new');
  assert.equal(rAfter.developmentallyNormal, true, 'a fast cycle count alone must not graduate her while the calendar window is still open');
  assert.equal(rAfter.cycleStage, 'new'); // cycleStage input is unchanged; engine doesn't mutate it
});

test('analyze V45: cycleStage="new" graduates by calendar span alone — developmentallyNormal becomes false once 1095 days elapse since the first period, regardless of cycle count', () => {
  // Build 5 period starts, spacing 300d — only 4 completed intervals, so under the OLD rule the
  // cycle-count guard would have kept this user 'new' regardless of the calendar. 3 completed
  // intervals (900d) stays under the new 1095-day threshold; 4 completed intervals (1200d) crosses
  // it — proving the calendar half fires entirely on its own, with no cycle-count involvement at all.
  const starts = [];
  let s = '2023-01-01';
  for (let i = 0; i < 5; i++) { starts.push(s); s = api.addISO(s, 300); }
  // span from starts[0] to starts[4] = 4*300 = 1200 days.

  // At 4 starts (3 completed, span = 3*300 = 900d < 1095): still 'new'
  const startsShort = starts.slice(0, 4);
  api.setToday(api.addISO(startsShort[startsShort.length - 1], 10));
  const rBefore = api.analyze(pwStarts(startsShort), 'track', 'new');
  assert.equal(rBefore.developmentallyNormal, true, 'should still be developmentallyNormal at 900d span / 3 cycles');

  // At 5 starts (4 completed, span = 1200d > 1095): calendar threshold fires
  api.setToday(api.addISO(starts[starts.length - 1], 10));
  const rAfter = api.analyze(pwStarts(starts), 'track', 'new');
  assert.equal(rAfter.developmentallyNormal, false, 'should graduate at 1200d span');
  assert.equal(rAfter.cycleStage, 'new'); // input unchanged
});

// ===========================================================================
// V52–V57: postpartum entry point (added 2026-07-30) — the `postpartum` param on analyze().
// See the param's own comment on analyze()'s signature in engine.js for the full reasoning.
// ===========================================================================

test('analyze V52: bleeding within 42 days of postpartumSince is reclassified to spotting/\'postpartum-lochia\' and excluded from starts, even though it would otherwise classify as a real period', () => {
  // One pre-pregnancy period, then a delivery date, then a 5-day bleed 5 days later (well
  // inside the 42-day lochia window) that would classify as a normal 'period'/'flow' run on its
  // own (pwStarts' shape + normal spacing) if postpartumSince weren't set.
  const d = pwStarts(['2025-01-01']);
  Object.assign(d, pwStarts(['2025-02-10'])); // lochia-window bleed, 10 days after postpartumSince
  api.setToday('2025-02-20');
  const withoutFlag = api.analyze(d, 'track', null);
  assert.equal(withoutFlag.starts.length, 2, 'sanity check: without the flag this run counts as a real period');

  const r = api.analyze(d, 'track', null, false, { since: '2025-01-31', breastfeeding: false });
  const lochiaEp = r.bleedEpisodes.find(e => e.start === '2025-02-10');
  assert.equal(lochiaEp.classification, 'spotting');
  assert.equal(lochiaEp.reason, 'postpartum-lochia');
  assert.equal(r.starts.length, 1, 'the lochia bleed must not count as a real period start');
  assert.equal(r.postpartumActive, true);
});

test('analyze V53: the interval spanning postpartumSince is excluded from cycle-length stats by DATE, not just because it happens to exceed the pre-existing 120-day filter', () => {
  // Deliberately short (55-day) gap between the last pre-pregnancy start and the first REAL
  // postpartum start (past the 42-day lochia window) — short enough that the pre-existing
  // dd<=120 filter would have accepted it on its own. The explicit postpartumSince check must
  // exclude it anyway, or maxCycle would wrongly show 55 instead of the true 28-day pattern.
  const d = pwStarts(['2025-01-01', '2025-01-29']);        // one 28-day pre-pregnancy interval
  Object.assign(d, pwStarts(['2025-03-25']));               // real postpartum period, 55d after 01-29, past the 42d lochia window from since=02-05
  api.setToday('2025-04-01');
  const r = api.analyze(d, 'track', null, false, { since: '2025-02-05', breastfeeding: false });
  assert.equal(r.starts.length, 3); // lochia window is empty here (no bleed logged 02-05..03-19), so nothing to reclassify
  assert.equal(r.maxCycle, 28, 'the 55-day postpartum-spanning interval must be excluded, leaving only the real 28-day interval');
});

test('analyze V54: postpartumActive graduates once 3 real starts have been logged on/after postpartumSince (2 completed postpartum intervals)', () => {
  const since = '2025-02-05'; // lochia window runs through 2025-03-19 (since+42)
  const postpartumOnly = ['2025-03-25', '2025-04-22', '2025-05-20']; // 3 real postpartum starts, all past the lochia window, 28d apart
  const d = Object.assign(pwStarts(['2025-01-01']), pwStarts(postpartumOnly));
  api.setToday('2025-05-21');
  const r = api.analyze(d, 'track', null, false, { since, breastfeeding: false });
  assert.equal(r.postpartumActive, false, 'should have graduated at 3 real postpartum starts');
});

test('analyze V55: postpartumActive expires by calendar span (365 days) even with fewer than 3 real postpartum starts', () => {
  const since = '2024-01-01';
  const d = pwStarts(['2023-12-01']); // no real postpartum starts logged at all
  api.setToday(api.addISO(since, 366));
  const r = api.analyze(d, 'track', null, false, { since, breastfeeding: false });
  assert.equal(r.postpartumActive, false, 'should have expired by calendar span alone');
});

test('analyze V56: confidence is capped at 50 while postpartumActive and no ovulation is confirmed (no BBT logged)', () => {
  const since = '2025-02-05';
  const d = pwStarts(['2025-01-01']);
  api.setToday('2025-02-20');
  const r = api.analyze(d, 'track', null, false, { since, breastfeeding: false });
  assert.equal(r.postpartumActive, true);
  assert.equal(r.confidence, 50);
});

test('analyze V57: lamLikelyEffective reflects LAM\'s three published conditions (exclusive breastfeeding, <180 days postpartum, no real bleed since postpartumSince) — and is null (not false) when postpartumSince is unset', () => {
  const since = '2025-02-05';
  const d = pwStarts(['2025-01-01']); // no bleed at all since `since` — still "amenorrheic"
  api.setToday('2025-02-20'); // 15 days postpartum, well under 180

  const withBreastfeeding = api.analyze(d, 'track', null, false, { since, breastfeeding: true });
  assert.equal(withBreastfeeding.lamLikelyEffective, true);

  const withoutBreastfeeding = api.analyze(d, 'track', null, false, { since, breastfeeding: false });
  assert.equal(withoutBreastfeeding.lamLikelyEffective, false);

  const noPostpartum = api.analyze(d, 'track', null);
  assert.equal(noPostpartum.lamLikelyEffective, null, 'not applicable, not "checked and failed"');
});

// V58–V66: pregnantSince entry point + unusuallyLongCycle (added 2026-08-01) — the pregnancy-gap
// fixes. pregnantSince is the lighter, undated-by-the-user counterpart to postpartum.since (the
// app stamps todayISO() itself — see PostpartumSettings.jsx), gating the same things
// postpartumActive does via the new consolidated `predictionsSuspended` field, but with NO
// "confirmed shift overrides the cap" exception. unusuallyLongCycle is the calendar-only nudge for
// users possiblePregnancy can never reach (no BBT signal at all). See the `pregnantSince` param
// comment on analyze()'s signature in engine.js for the full reasoning.
// ===========================================================================

test('analyze V58: pregnantSince sets pregnantActive and predictionsSuspended', () => {
  const d = pwStarts(['2026-01-01']);
  api.setToday('2026-02-01');
  const r = api.analyze(d, 'track', null, false, null, '2026-01-20');
  assert.equal(r.pregnantActive, true);
  assert.equal(r.predictionsSuspended, true);
  assert.equal(r.postpartumActive, false);
});

test('analyze V59: confidence is capped at 50 while pregnantActive even with a clear CONFIRMED thermal shift — deliberately no override, unlike postpartumActive', () => {
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const withoutFlag = api.analyze(days, 'track', null);
  assert.equal(withoutFlag.isOvulationConfirmed, true);
  assert.equal(withoutFlag.confidence, 92, 'sanity check: without the flag this is the normal high-confidence branch (V9)');

  const r = api.analyze(days, 'track', null, false, null, '2026-05-01');
  assert.equal(r.pregnantActive, true);
  assert.equal(r.isOvulationConfirmed, true, 'the shift itself is still detected/reported — only confidence and suspension change');
  assert.equal(r.confidence, 50, 'capped, with no override — a BBT elevation during a KNOWN pregnancy is not resumed-cycling signal');
});

test('analyze V60: postpartumSince defensively supersedes pregnantSince when both are set at once', () => {
  const d = pwStarts(['2025-01-01']);
  api.setToday('2025-02-20'); // 15 days after postpartumSince, well inside the postpartum window
  const r = api.analyze(d, 'track', null, false, { since: '2025-02-05', breastfeeding: false }, '2025-02-10');
  assert.equal(r.postpartumActive, true);
  assert.equal(r.pregnantActive, false, 'pregnantSince must not apply once a real delivery date is also set');
  assert.equal(r.predictionsSuspended, true, 'still suspended overall — via postpartumActive, not pregnantActive');
});

test('analyze V61: pregnantActive expires by the 315-day safety net even if she never updates it', () => {
  const since = '2025-01-01';
  const d = pwStarts(['2024-11-01']);
  api.setToday(api.addISO(since, 316));
  const r = api.analyze(d, 'track', null, false, null, since);
  assert.equal(r.pregnantActive, false, 'should have expired by calendar span alone');
});

test('analyze V62: lowAdherence is suppressed while pregnantActive, same reasoning as postpartumActive', () => {
  // Calendar-only, well past periodLength+3 with under 40% BBT coverage — would trip lowAdherence
  // on its own (same shape as the existing lowAdherence-true vectors elsewhere in this file).
  const d = pwStarts(['2026-01-01']);
  api.setToday('2026-01-20');
  const withoutFlag = api.analyze(d, 'track', null);
  assert.equal(withoutFlag.lowAdherence, true, 'sanity check: without the flag this nags to log more BBT');

  const r = api.analyze(d, 'track', null, false, null, '2026-01-10');
  assert.equal(r.pregnantActive, true);
  assert.equal(r.lowAdherence, false, 'nagging a known-pregnant user to log more BBT to "confirm ovulation" is pointless');
});

test('analyze V63: possiblePregnancy is suppressed once predictionsSuspended — redundant once she has already told the app she is pregnant or postpartum', () => {
  // Same fixture as V13 (confirmed shift, 35 days stillElevated -> possiblePregnancy=true unflagged).
  api.setToday('2026-05-20');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const withoutFlag = api.analyze(days, 'track', null);
  assert.equal(withoutFlag.possiblePregnancy, true, 'sanity check (same as V13)');

  const r = api.analyze(days, 'track', null, false, null, '2026-05-01');
  assert.equal(r.pregnantActive, true);
  assert.equal(r.possiblePregnancy, false, 'redundant nudge suppressed — she already told the app she is pregnant');
});

test('analyze V64: unusuallyLongCycle fires for a calendar-only user whose current open cycle has run notably longer than her own historical max', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34)); // cycleDay 35 > maxCycle(28)+LONG_CYCLE_BUFFER_DAYS(5)=33
  const r = api.analyze(d, 'track', null);
  assert.equal(r.maxCycle, 28);
  assert.equal(r.cycleDay, 35);
  assert.equal(r.isOvulationConfirmed, false, 'no BBT logged at all — this is exactly the user possiblePregnancy can never reach');
  assert.equal(r.unusuallyLongCycle, true);
});

test('analyze V65: unusuallyLongCycle does not fire with fewer than 3 real starts, even for a very long open cycle', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const d = pwStarts([s0, s1]); // only 2 starts -> 1 raw interval, not enough personal history
  api.setToday(api.addISO(s1, 60));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.unusuallyLongCycle, false);
});

test('analyze V66: unusuallyLongCycle is suppressed by predictionsSuspended (pregnantActive), same as possiblePregnancy', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34));
  const r = api.analyze(d, 'track', null, false, null, api.addISO(s2, 5));
  assert.equal(r.pregnantActive, true);
  assert.equal(r.unusuallyLongCycle, false);
});

test('analyze V67: unusuallyLongCycle is suppressed under hormonal contraception, same as the other calendar-only-fallback signals', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  d[s2] = { ...d[s2], hormonalContraception: true };
  api.setToday(api.addISO(s2, 34));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.contraception, true);
  assert.equal(r.unusuallyLongCycle, false);
});

// V68–V74: persisted contraceptionState (redesigned 2026-08-02) — replaces the per-day
// hormonalContraception boolean, which required a daily re-tap to stay accurate. See the
// `contraceptionState` param comment on analyze()'s signature in engine.js for the full reasoning.
// ===========================================================================

test('analyze V68: persisted contraceptionState suppresses ovulation detection/confidence the same way the legacy per-day boolean did', () => {
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const withoutFlag = api.analyze(days, 'track', null);
  assert.equal(withoutFlag.isOvulationConfirmed, true, 'sanity check: same shift as V9, unflagged');

  const r = api.analyze(days, 'track', null, false, null, null, { method: 'shortActing', since: '2026-04-20', stoppedAt: null });
  assert.equal(r.contraception, true);
  assert.equal(r.contraceptionActive, true);
  assert.equal(r.isOvulationConfirmed, false, 'detection skipped entirely while contraceptionActive, same as the legacy boolean');
  assert.equal(r.confidence, 50);
});

test('analyze V69: injectable contraception auto-lapses ~16 weeks after the last logged dose, with no explicit stop needed', () => {
  const since = '2025-01-01';
  const d = pwStarts(['2024-11-01']); // one period logged before starting the injectable
  api.setToday(api.addISO(since, 150)); // well past INJECTABLE_LAPSE_DAYS (112)
  const r = api.analyze(d, 'track', null, false, null, null, { method: 'injectable', since, stoppedAt: null });
  assert.equal(r.contraceptionActive, false, 'auto-lapsed — she likely missed her next dose rather than explicitly stopping');
  assert.equal(r.contraceptionStoppedAt, api.addISO(since, 112));
  assert.equal(r.justStoppedContraception, true, 'within the injectable recalibration window (300 days)');
});

test('analyze V70: contraceptionActive AND justStoppedContraception both suppress the isHighlyIrregular length/variability triggers — a real gap found while building this (contraceptionActive was never wired into these before)', () => {
  // Proven irregular fixture from an earlier vector: intervals [20,40,20,40], range 20 > 7 fires
  // the variability trigger with cycleLength staying inside [24,38] (no length trigger).
  api.setToday('2026-06-17');
  const days = {};
  const intervals = [20, 40, 20, 40];
  let start = '2026-01-01';
  for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  intervals.forEach((intv) => {
    start = api.addISO(start, intv);
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  });
  const withoutFlag = api.analyze(days, 'track', null);
  assert.equal(withoutFlag.isHighlyIrregular, true, 'sanity check (same fixture as the unflagged vector)');

  const active = api.analyze(days, 'track', null, false, null, null, { method: 'shortActing', since: '2025-12-01', stoppedAt: null });
  assert.equal(active.isHighlyIrregular, false, 'contraceptionActive suppresses the irregularity flag');
  assert.deepEqual(active.irregularityReasons, []);

  const justStopped = api.analyze(days, 'track', null, false, null, null, { method: 'shortActing', since: '2025-11-01', stoppedAt: '2026-06-01' });
  assert.equal(justStopped.justStoppedContraception, true, 'sanity check: within the 60-day/2-cycle short-acting window');
  assert.equal(justStopped.isHighlyIrregular, false, 'recalibration window suppresses it too — irregularity here is expected, not a real signal');
});

test('analyze V71: a real confirmed thermal shift during justStoppedContraception overrides the confidence cap, same exception as postpartumActive', () => {
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  // Stopped just before this cycle started — still inside the short-acting recal window, but a
  // real shift IS confirmed this cycle, so confidence should NOT be capped at 50.
  const r = api.analyze(days, 'track', null, false, null, null, { method: 'shortActing', since: '2026-03-01', stoppedAt: '2026-04-28' });
  assert.equal(r.justStoppedContraception, true);
  assert.equal(r.isOvulationConfirmed, true);
  assert.equal(r.confidence, 92, 'a real confirmed shift wins — same reasoning as postpartumActive, opposite of pregnantActive');
});

test('analyze V72: justStoppedContraception graduates once enough real cycles have been logged since stopping (short-acting: 2 cycles)', () => {
  const stoppedAt = '2026-01-01';
  const s1 = api.addISO(stoppedAt, 10);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s1, s2]);
  api.setToday(api.addISO(s2, 10));
  const r = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-11-01', stoppedAt });
  assert.equal(r.justStoppedContraception, false, 'graduated at 2 real starts since stopping');
});

test('analyze V73: justStoppedContraception graduates by calendar span (short-acting: 60 days) even with fewer than 2 real starts', () => {
  const stoppedAt = '2026-01-01';
  const d = pwStarts(['2025-12-01']); // no real starts logged on/after stoppedAt at all
  api.setToday(api.addISO(stoppedAt, 61));
  const r = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-11-01', stoppedAt });
  assert.equal(r.justStoppedContraception, false, 'expired by calendar span alone');
});

test('analyze V74: lowAdherence is deliberately NOT suppressed during justStoppedContraception — more BBT logging is exactly what helps catch a resumed shift, opposite of postpartum/pregnancy', () => {
  // stoppedAt predates lastStart (the period starting the cycle under test) so this cycle itself
  // has zero contraception-covered days — contraception must come out false cleanly, isolating
  // justStoppedContraception as the only active state, not a mid-cycle contraception overlap.
  const stoppedAt = '2025-12-20';
  const d = pwStarts(['2026-01-01']);
  api.setToday('2026-01-20'); // well past periodLength+3, no BBT logged this cycle at all
  const r = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-10-01', stoppedAt });
  assert.equal(r.contraception, false, 'sanity check: no contraception-covered days in this cycle');
  assert.equal(r.justStoppedContraception, true);
  assert.equal(r.lowAdherence, true, 'still nags to log more BBT, unlike postpartumActive/pregnantActive which suppress this');
});

// ===========================================================================
// V75–V82: contraceptionEvents (added 2026-08-02) — emergencyContraception + missedDose. Two
// short-lived dated EVENTS, not persisted ongoing state like contraceptionState above. See the
// `contraceptionEvents` param comment on analyze()'s signature in engine.js for the full reasoning.
// ===========================================================================

test('analyze V75: emergencyContraceptionActive caps confidence like contraception does, independently of any ongoing method', () => {
  const starts = ['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26', '2026-04-23'];
  const d = pwStarts(starts);
  api.setToday('2026-05-03'); // 10 days after the last start, no BBT logged — calendar-only
  const baseline = api.analyze(d, 'track', null);
  assert.equal(baseline.isHighlyIrregular, false, 'sanity check: regular 28-day cadence');
  assert.equal(baseline.confidence, 70, 'sanity check: recent.length===4 tier, no EC');

  const r = api.analyze(d, 'track', null, false, null, null, null, { emergencyContraception: { takenOn: '2026-04-30', type: 'lng' } });
  assert.equal(r.contraception, false, 'EC never sets the ongoing contraception boolean');
  assert.equal(r.emergencyContraceptionActive, true, 'takenOn is 3 days before today, inside the 7-day window');
  assert.equal(r.confidence, 50, 'capped the same way contraception is, while no shift is confirmed');
});

// 2026-12-23 (fix list E8): it used to age out after 7 days, and confidence jumped back while a pill-delayed ovulation was
// still likely. Negative control: put the fixed 7-day window back and the first two lines fail.
test('analyze V76: emergencyContraceptionActive lasts until the next period starts, with no stop action needed', () => {
  const starts = ['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26', '2026-04-23'];
  const d = pwStarts(starts);
  api.setToday('2026-05-03');
  const r = api.analyze(d, 'track', null, false, null, null, null, { emergencyContraception: { takenOn: '2026-04-23', type: 'upa' } }); // 10 days before today
  assert.equal(r.emergencyContraceptionActive, true, 'ten days on, no period since');
  assert.equal(r.confidence, 50, 'still capped');
  api.setToday('2026-05-24');
  const after = api.analyze({ ...d, ...pwStarts(['2026-05-20']) }, 'track', null, false, null, null, null, { emergencyContraception: { takenOn: '2026-04-30', type: 'upa' } });
  assert.equal(after.emergencyContraceptionActive, false, 'her next period ended it');
});

test('analyze V77: emergencyContraceptionActive suppresses the isHighlyIrregular length/variability triggers, the same way contraceptionActive/justStoppedContraception already do', () => {
  // Same proven-irregular fixture as V70: intervals [20,40,20,40].
  api.setToday('2026-06-17');
  const days = {};
  const intervals = [20, 40, 20, 40];
  let start = '2026-01-01';
  for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  intervals.forEach((intv) => {
    start = api.addISO(start, intv);
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  });
  const withoutEc = api.analyze(days, 'track', null);
  assert.equal(withoutEc.isHighlyIrregular, true, 'sanity check (same fixture as V70)');

  const r = api.analyze(days, 'track', null, false, null, null, null, { emergencyContraception: { takenOn: api.addISO('2026-06-17', -2), type: 'upa' } });
  assert.equal(r.emergencyContraceptionActive, true);
  assert.equal(r.isHighlyIrregular, false, 'suppressed while the EC window is live');
  assert.deepEqual(r.irregularityReasons, []);
});

test('analyze V78: a real confirmed thermal shift during emergencyContraceptionActive overrides the confidence cap, same exception as justStoppedContraception/postpartumActive', () => {
  // Same confirmed-shift fixture as V68/V71.
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const r = api.analyze(days, 'track', null, false, null, null, null, { emergencyContraception: { takenOn: '2026-05-10', type: 'lng' } });
  assert.equal(r.emergencyContraceptionActive, true);
  assert.equal(r.isOvulationConfirmed, true, 'EC never gates detection at all — unlike an active method, there was nothing to bypass');
  assert.equal(r.confidence, 92, 'a real confirmed shift wins — same reasoning as justStoppedContraception/postpartumActive');
});

test('analyze V79: missedDose is a no-op with no confirmed method, and after an explicit stop — it only ever widens an ALREADY-active method, never substitutes for one', () => {
  const d = pwStarts(['2026-01-01']);
  api.setToday('2026-01-10');
  const noMethod = api.analyze(d, 'track', null, false, null, null, null, { missedDose: { loggedOn: '2026-01-08' } });
  assert.equal(noMethod.missedDoseActive, false, 'no ongoing method — nothing for a missed dose to widen');

  const afterStop = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-11-01', stoppedAt: '2026-01-05' }, { missedDose: { loggedOn: '2026-01-08' } });
  assert.equal(afterStop.contraceptionActive, false, 'sanity check: explicitly stopped');
  assert.equal(afterStop.missedDoseActive, false, 'she already told us she stopped — a missed-dose log after that is a no-op, not an error');
});

test('analyze V80: missedDoseActive is a live 7-day window, same shape as emergencyContraceptionActive', () => {
  const d = pwStarts(['2026-01-01']);
  const state = { method: 'shortActing', since: '2025-11-01', stoppedAt: null };
  api.setToday('2026-01-10');
  const active = api.analyze(d, 'track', null, false, null, null, state, { missedDose: { loggedOn: '2026-01-08' } }); // 2 days ago
  assert.equal(active.contraceptionActive, true);
  assert.equal(active.missedDoseActive, true, 'inside the 7-day window');

  const expired = api.analyze(d, 'track', null, false, null, null, state, { missedDose: { loggedOn: '2025-12-30' } }); // 11 days before today
  assert.equal(expired.missedDoseActive, false, 'outside the 7-day window — ages out with no stop action, same as EC');
});

test('analyze V81: a real confirmed thermal shift during missedDoseActive overrides the confidence cap AND is actually detected in the first place — normally contraception===true skips detection entirely, but missedDoseActive is the one exception, since the whole point is the method may not be intact right now', () => {
  // Same confirmed-shift fixture as V68/V71/V78, but this time under an ACTIVE (never stopped)
  // method — the case that would normally never even attempt detection.
  api.setToday('2026-05-15');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const state = { method: 'shortActing', since: '2026-01-01', stoppedAt: null };

  const withoutMissedDose = api.analyze(days, 'track', null, false, null, null, state);
  assert.equal(withoutMissedDose.contraception, true, 'sanity check: nominally still active');
  assert.equal(withoutMissedDose.isOvulationConfirmed, false, 'detection is skipped entirely under an intact method, unchanged baseline behavior');
  assert.equal(withoutMissedDose.confidence, 50, 'sanity check: unconditional cap, no override, unchanged baseline behavior');

  const r = api.analyze(days, 'track', null, false, null, null, state, { missedDose: { loggedOn: '2026-05-12' } });
  assert.equal(r.contraception, true, 'still nominally active — missedDose does not touch contraceptionState');
  assert.equal(r.missedDoseActive, true);
  assert.equal(r.isOvulationConfirmed, true, 'detection ran despite contraception===true, because of the live missed-dose window');
  assert.equal(r.confidence, 92, 'a real confirmed shift wins here too — the entire point of this window');
});

test('analyze V82: missedDoseActive is excluded for larc — an IUD/implant has nothing to "miss" day-to-day, unlike the pill or the injectable re-dose schedule', () => {
  const d = pwStarts(['2026-01-01']);
  api.setToday('2026-01-10');
  const loggedOn = '2026-01-08'; // 2 days ago, inside the 7-day window for any other method

  const larc = api.analyze(d, 'track', null, false, null, null, { method: 'larc', since: '2025-06-01', stoppedAt: null }, { missedDose: { loggedOn } });
  assert.equal(larc.contraceptionActive, true, 'sanity check: larc is genuinely active');
  assert.equal(larc.missedDoseActive, false, 'excluded regardless of the window — nothing for a missed dose to widen on an IUD/implant');

  const shortActing = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-06-01', stoppedAt: null }, { missedDose: { loggedOn } });
  assert.equal(shortActing.missedDoseActive, true, 'sanity check: same fixture, same window, only the method differs');

  // since is well within INJECTABLE_LAPSE_DAYS (112) of "today" so contraceptionActive is
  // genuinely still true here, not auto-lapsed — isolating the larc-vs-not comparison from that
  // unrelated mechanism.
  const injectable = api.analyze(d, 'track', null, false, null, null, { method: 'injectable', since: '2025-10-01', stoppedAt: null }, { missedDose: { loggedOn } });
  assert.equal(injectable.contraceptionActive, true, 'sanity check: not auto-lapsed yet');
  assert.equal(injectable.missedDoseActive, true, 'injectable keeps it too — its own recurring re-dose schedule has a real "late for my shot" concept, mirrored onto this same mechanism');
});

// V83: unusuallyLongCycle -> confidence (added 2026-08-03) — see the real-data backtest's
// "long-gap confidence" finding. unusuallyLongCycle (V64 above) was computed correctly but never
// reached confidence, so a calendar-only user currently overrunning her own historical max got the
// SAME confidence as a routine cycle — observed directly on a real backup (confidence 80% while
// 657 days into a cycle whose own historical max was 47). Reuses V64's exact fixture.
test('analyze V83: unusuallyLongCycle drops confidence into the same low band as isHighlyIrregular, WITHOUT flipping isHighlyIrregular/regularity itself', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34)); // cycleDay 35 > maxCycle(28)+LONG_CYCLE_BUFFER_DAYS(5)=33 — same as V64
  const r = api.analyze(d, 'track', null);
  assert.equal(r.unusuallyLongCycle, true, 'sanity check, same fixture as V64');
  assert.equal(r.isHighlyIrregular, false, 'three clean 28-day cycles — the STANDING regularity label stays evidence-based, not touched by a single live overrun');
  assert.equal(r.regularity, 'unknown', 'only 2 known intervals — too few for the std-based grade (needs recent.length>=3), same as it would read without this fix; this fix never touches regularity/regularityStd at all');
  assert.equal(r.ovulationStatus, 'early');
  assert.equal(r.confidence, 40, 'same low value isHighlyIrregular+ovulationStatus!=="pending" would get (value raised 25->40 on 2026-08-03, see the real-data backtest\'s calibration correction) — WITHOUT this fix this fixture returned confidence 60 (recent.length===2 branch), silently as confident as a routine day-35-of-45 tracker with no signal that anything was unusual');
});

test('analyze V84: unusuallyLongCycle and isHighlyIrregular combine harmlessly when both are true — no double-penalty, no different value than either alone', () => {
  // Genuinely irregular history (24, 45, 24, 45 -> range 21 > the 7-day adult variability band),
  // PLUS the current open cycle already past its own historical max + buffer.
  const s0 = '2025-01-01';
  const s1 = api.addISO(s0, 24);
  const s2 = api.addISO(s1, 45);
  const s3 = api.addISO(s2, 24);
  const s4 = api.addISO(s3, 45);
  const d = pwStarts([s0, s1, s2, s3, s4]);
  api.setToday(api.addISO(s4, 55)); // maxCycle 45 + LONG_CYCLE_BUFFER_DAYS(5) = 50 < 55
  const r = api.analyze(d, 'track', null);
  assert.equal(r.isHighlyIrregular, true, 'sanity check: genuinely irregular on the data alone');
  assert.equal(r.unusuallyLongCycle, true, 'sanity check: also currently overrunning');
  assert.equal(r.confidence, r.ovulationStatus === 'pending' ? 50 : 40, 'identical to the isHighlyIrregular-alone branch — the OR does not stack a further penalty (values raised 2026-08-03, see engine.js\'s comment)');
});

test('analyze V85: the ONE interval ending at the first real start after contraceptionStoppedAt is excluded from cycle-length stats — narrower than the postpartum exclusion, the maintainers\'s explicit call (2026-08-04)', () => {
  // Two clean 28-day pre-contraception intervals, then a long gap covering the active-contraception
  // window (start 2025-02-01, stop 2025-04-01) before the first real post-stop start — long enough
  // (71d) to badly contaminate maxCycle if left in. A clean 28-day interval resumes right after.
  const d = pwStarts(['2025-01-01', '2025-01-29', '2025-04-10', '2025-05-08']);
  api.setToday('2025-05-09');

  const withoutState = api.analyze(d, 'track', null);
  assert.equal(withoutState.maxCycle, 71, 'sanity check: the transitional gap WOULD contaminate maxCycle without the exclusion');

  const r = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-02-01', stoppedAt: '2025-04-01' });
  assert.equal(r.contraceptionStoppedAt, '2025-04-01');
  assert.deepEqual(r.starts, ['2025-01-01', '2025-01-29', '2025-04-10', '2025-05-08']);
  assert.equal(r.maxCycle, 28, 'only the 01-29 -> 04-10 interval (spans stoppedAt) is excluded; the two real 28-day intervals remain');
});

test('analyze V86: contraceptionStoppedAt does NOT exclude intervals during the active-contraception window itself — only the one transitional interval right after stopping, not "the rest of the cases"', () => {
  // 02-10 -> 03-10: a withdrawal-bleed interval fully INSIDE the active window (since=02-01,
  // stoppedAt=04-01) — must survive. 03-10 -> 06-20: the transitional interval spanning
  // stoppedAt — must be excluded.
  const d = pwStarts(['2025-02-10', '2025-03-10', '2025-06-20']);
  api.setToday('2025-06-21');
  const r = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-02-01', stoppedAt: '2025-04-01' });
  assert.equal(r.maxCycle, 28, 'the in-window withdrawal-bleed interval (28d) survives; only the stoppedAt-spanning 102d interval is excluded');
});

test('analyze V87: injectable excludes up to its own 3-cycle recalibration window, not just the one interval shortActing/larc use — cycles 1-3 dropped, cycle 4 (already normalized) survives', () => {
  // Girum & Wasie 2018 + the DMPA-specific literature (18-month documented irregularity tail) give
  // no reason to expect cycle 2 normalizes for injectable the way it empirically does for
  // shortActing/larc (Natural Cycles, n=14,000+) — so injectable reuses its own existing
  // CONTRACEPTION_RECAL window (3 cycles / 300 days) for this exclusion too, not a flat 1.
  const since = '2025-01-01';
  const stoppedAt = '2025-04-01';
  const d = pwStarts([
    '2025-03-01',  // in-window withdrawal bleed -> interval #1 (03-01->04-20) spans stoppedAt, excluded by the base rule (same as shortActing/larc)
    '2025-04-20',  // post-stop start #1 (index 0)
    '2025-06-15',  // post-stop start #2 (index 1) -> interval #2 (04-20->06-15, 56d) should be excluded (still cycle 2 of 3)
    '2025-08-20',  // post-stop start #3 (index 2) -> interval #3 (06-15->08-20, 66d) should be excluded (still cycle 3 of 3)
    '2025-09-17',  // post-stop start #4 (index 3) -> interval #4 (08-20->09-17, 28d) must survive: past the 3-cycle count, already normalized
  ]);
  api.setToday('2025-09-18');

  const withoutState = api.analyze(d, 'track', null);
  assert.equal(withoutState.maxCycle, 66, 'sanity check: without contraceptionState, the 56d and 66d recovery-phase intervals both count, maxCycle is contaminated');

  const r = api.analyze(d, 'track', null, false, null, null, { method: 'injectable', since, stoppedAt });
  assert.equal(r.maxCycle, 28, 'only the 4th post-stop interval (already-normalized, cycle 4) should remain — cycles 1-3 are all within the injectable recal window');
});

test('analyze V88: injectable\'s dual expiry is "whichever comes first" for the history exclusion too — the day cap (300d) can end it before the cycle count (3) does', () => {
  // Isolates the day-cap half specifically: post-stop start #2 lands past 300 days (still within
  // the 3-cycle count, which alone would say "still excluded") — the day cap must override and let
  // it survive, mirroring justStoppedContraception's own AND-of-both-still-active semantics.
  const stoppedAt = '2025-01-01';
  const postStop0 = api.addISO(stoppedAt, 290); // index 0, within the 300-day cap
  const postStop1 = api.addISO(stoppedAt, 318); // index 1 (still < cycles=3), but past the 300-day cap
  const d = pwStarts([postStop0, postStop1]);
  api.setToday(api.addISO(postStop1, 5));
  const r = api.analyze(d, 'track', null, false, null, null, { method: 'injectable', since: '2024-01-01', stoppedAt });
  assert.equal(r.maxCycle, 28, 'the 28d interval (postStop0 -> postStop1) must survive: past the day cap even though still inside the cycle-count');
});

// --- perimenopauseEarlySignal / perimenopauseLateSignal (2026-08-04) ---
// The automatic STRAW+10 detection deferred on 2026-07-30 (see perimenopauseFlag's own comment in
// engine.js) — implemented now that postpartum/contraception states exist to gate false triggers.

test('analyze V89: perimenopauseEarlySignal fires — persistent >=7d consecutive cycle-length swings (3 qualifying pairs) plus non-cyclic hot flashes across 3 cycles, no confounders active', () => {
  api.setToday('2025-05-10');
  // Intervals: 24, 34, 24, 34 -> consecutive deltas 10, 10, 10 -> all 3 pairs qualify (>=2 needed).
  const d = pwStarts(['2025-01-01', '2025-01-25', '2025-02-28', '2025-03-24', '2025-04-27']);
  // Hot flashes logged mid-cycle, inside each cycle's baseline (non-premenstrual) window.
  ['2025-01-12', '2025-01-14', '2025-02-10', '2025-02-12', '2025-03-12', '2025-03-14']
    .forEach(iso => logSym(d, iso, 'hot_flash'));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.minCycle, 24);
  assert.equal(r.maxCycle, 34);
  assert.ok(!r.symptomPatterns.some(p => p.id === 'hot_flash' && p.pattern === 'premenstrual'));
  assert.equal(r.perimenopauseEarlySignal, true);
  assert.equal(r.perimenopauseLateSignal, false);
  assert.equal(r.perimenopauseSignalDetected, true);
});

test('analyze V90: perimenopauseEarlySignal needs RECURRENCE — one qualifying delta pair is not enough, even with the hot-flash half present', () => {
  api.setToday('2025-04-15');
  // Intervals: 28, 28, 36 -> deltas 0, 8 -> only ONE qualifying pair (>=2 needed to fire).
  const d = pwStarts(['2025-01-01', '2025-01-29', '2025-02-26', '2025-04-03']);
  ['2025-01-15', '2025-02-10'].forEach(iso => logSym(d, iso, 'hot_flash'));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.perimenopauseEarlySignal, false);
});

test('analyze V91: perimenopauseEarlySignal is suppressed while contraceptionActive — same pattern as V89, but on an active method throughout', () => {
  api.setToday('2025-05-10');
  const d = pwStarts(['2025-01-01', '2025-01-25', '2025-02-28', '2025-03-24', '2025-04-27']);
  ['2025-01-12', '2025-01-14', '2025-02-10', '2025-02-12', '2025-03-12', '2025-03-14']
    .forEach(iso => logSym(d, iso, 'hot_flash'));
  const withoutState = api.analyze(d, 'track', null);
  assert.equal(withoutState.perimenopauseEarlySignal, true, 'sanity check: without contraceptionState this fires (V89)');

  const r = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2024-12-01', stoppedAt: null });
  assert.equal(r.contraceptionActive, true);
  assert.equal(r.perimenopauseEarlySignal, false, 'variable withdrawal-bleed timing is a contraception artifact, not a real signal, while a method is active');
});

test('analyze V92: perimenopauseLateSignal fires on two CONSECUTIVE completed >=60d intervals', () => {
  api.setToday('2025-06-10');
  const d = pwStarts(['2025-01-01', '2025-03-15', '2025-06-01']); // intervals: 73d, 78d
  const r = api.analyze(d, 'track', null);
  assert.equal(r.minCycle, 73);
  assert.equal(r.maxCycle, 78);
  assert.equal(r.perimenopauseLateSignal, true);
});

test('analyze V93: perimenopauseLateSignal fires live — one completed >=60d interval plus the CURRENT open cycle already past 60 days', () => {
  const d = pwStarts(['2025-01-01', '2025-03-07']); // interval: 65d
  api.setToday('2025-05-11'); // cycleDay = 66 (65 days since 03-07, +1)
  const r = api.analyze(d, 'track', null);
  assert.equal(r.cycleDay, 66);
  assert.equal(r.perimenopauseLateSignal, true);
});

test('analyze V94: perimenopauseLateSignal requires the two long intervals to be ADJACENT, not just "2 somewhere in history" — a short interval in between resets it', () => {
  // Intervals: 73d (long), 28d (short), 70d (long) -> the two long ones are not consecutive.
  const d = pwStarts(['2025-01-01', '2025-03-15', '2025-04-12', '2025-06-21']);
  api.setToday('2025-06-25'); // current open cycle only 5 days old -> open-cycle path can't fire either
  const r = api.analyze(d, 'track', null);
  assert.equal(r.cycleDay, 5);
  assert.equal(r.perimenopauseLateSignal, false);
});

test('analyze V95: perimenopauseLateSignal is suppressed while pregnantActive — same two-consecutive-long-interval pattern as V92, but with a live pregnancy', () => {
  api.setToday('2025-06-10');
  const d = pwStarts(['2025-01-01', '2025-03-15', '2025-06-01']);
  const withoutState = api.analyze(d, 'track', null);
  assert.equal(withoutState.perimenopauseLateSignal, true, 'sanity check: without pregnantSince this fires (V92)');

  const r = api.analyze(d, 'track', null, false, null, '2025-05-15');
  assert.equal(r.pregnantActive, true);
  assert.equal(r.perimenopauseLateSignal, false, 'a real pregnancy already explains the long gap — not a perimenopause finding');
});

// V96-V100 (added 2026-08-06): injectable's missedDoseActive gains a second, automatic path
// derived from `contraceptionSince` vs. INJECTABLE_LATE_THRESHOLD_DAYS (105d, CDC's US SPR 2024
// late-injection grace period — confirmed directly against cdc.gov/contraception/hcp/usspr/
// injectables.html, see engine.js's INJECTABLE_LAPSE_DAYS comment), alongside the pre-existing
// manual `missedDose` self-report path (unchanged, still covered by V75-V82). See
// AGENTS.md's post-contraceptive section.

test('analyze V96: injectable missedDoseActive activates automatically past the CDC 105-day late-injection threshold — no manual report needed', () => {
  const d = pwStarts(['2026-01-01']);
  const since = '2025-09-01';
  const state = { method: 'injectable', since, stoppedAt: null };

  api.setToday(api.addISO(since, 105)); // exactly the boundary — still inside CDC's no-backup-needed grace period
  const atBoundary = api.analyze(d, 'track', null, false, null, null, state);
  assert.equal(atBoundary.contraceptionActive, true, 'sanity check: nowhere near the 112d auto-lapse');
  assert.equal(atBoundary.missedDoseActive, false, 'day 105 itself has not yet crossed the threshold (strictly >105)');

  api.setToday(api.addISO(since, 106));
  const pastBoundary = api.analyze(d, 'track', null, false, null, null, state);
  assert.equal(pastBoundary.missedDoseActive, true, 'one day past the grace period — automatic, nothing manually logged');
  assert.equal(pastBoundary.missedDoseManuallyActive, false, 'date-derived, not a self-report');
  assert.equal(pastBoundary.missedDoseLoggedOn, null, 'nothing was actually logged');

  api.setToday(api.addISO(since, 111));
  const justBeforeLapse = api.analyze(d, 'track', null, false, null, null, state);
  assert.equal(justBeforeLapse.missedDoseActive, true, 'still active one day before the full auto-lapse at 112');
});

test('analyze V97: past INJECTABLE_LAPSE_DAYS the auto-lapse takes over and missedDoseActive turns back off — the two windows stack in sequence, they do not overlap forever', () => {
  const d = pwStarts(['2026-01-01']);
  const since = '2025-09-01';
  const state = { method: 'injectable', since, stoppedAt: null };

  api.setToday(api.addISO(since, 112));
  const r = api.analyze(d, 'track', null, false, null, null, state);
  assert.equal(r.contraceptionActive, false, 'fully lapsed at 112d — treated as having likely missed the shot entirely, not just running late');
  assert.equal(r.missedDoseActive, false, 'missedDoseActive requires contraceptionActive; the lapse supersedes it rather than stacking with it');
  assert.equal(r.justStoppedContraception, true, 'sanity check: the wider post-stop recalibration state takes over instead');
});

test('analyze V98: the automatic 105-day derivation is injectable-only — shortActing/pill past the same day-count with nothing manually logged stays false', () => {
  const d = pwStarts(['2026-01-01']);
  const since = '2025-09-01';
  const state = { method: 'shortActing', since, stoppedAt: null };

  api.setToday(api.addISO(since, 106));
  const r = api.analyze(d, 'track', null, false, null, null, state);
  assert.equal(r.contraceptionActive, true, 'shortActing has no auto-lapse at all — sanity check');
  assert.equal(r.missedDoseActive, false, 'no equivalent stored "last dose" fact exists for the pill — self-report stays the only path, deliberately unchanged');
});

test('analyze V99: a manual missedDose report on an injectable still works independently of day count, and missedDoseManuallyActive reflects it correctly', () => {
  const d = pwStarts(['2026-01-01']);
  const since = '2025-09-01'; // well under the 105-day auto threshold
  const state = { method: 'injectable', since, stoppedAt: null };

  api.setToday(api.addISO(since, 40));
  const withoutReport = api.analyze(d, 'track', null, false, null, null, state);
  assert.equal(withoutReport.missedDoseActive, false, 'sanity check: nowhere near auto-derivation, nothing manually logged');

  const loggedOn = api.addISO(since, 38); // 2 days before "today"
  const r = api.analyze(d, 'track', null, false, null, null, state, { missedDose: { loggedOn } });
  assert.equal(r.missedDoseActive, true);
  assert.equal(r.missedDoseManuallyActive, true, 'the manual path — distinct from V96\'s auto-derived one — still activates the button/UI-facing flag');
  assert.equal(r.missedDoseLoggedOn, loggedOn);
});

test('analyze V100: a real confirmed thermal shift overrides the confidence cap during the AUTOMATIC injectable late-window too, not just the manual missedDose path V81 already covers', () => {
  // Same confirmed-shift fixture shape as V81 (one period, 25 days of BBT with a day-14 shift).
  // "today" is anchored so it lands exactly 106 days after `since` — past
  // INJECTABLE_LATE_THRESHOLD_DAYS, nothing manually logged.
  api.setToday('2026-05-15');
  const since = api.addISO('2026-05-15', -106);
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-29', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 17; i++) {
    const iso = api.addISO('2026-04-29', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const state = { method: 'injectable', since, stoppedAt: null };

  const r = api.analyze(days, 'track', null, false, null, null, state);
  assert.equal(r.contraceptionActive, true, 'sanity check: not yet auto-lapsed (112d)');
  assert.equal(r.missedDoseActive, true, 'automatic path fired — 106 days since is past the 105-day threshold');
  assert.equal(r.missedDoseManuallyActive, false);
  assert.equal(r.isOvulationConfirmed, true, 'detection ran despite contraception===true, via the automatic missedDoseActive exception');
  assert.equal(r.confidence, 92, 'a real confirmed shift wins here too, same as the manual path in V81');
});

// V101-V105 (added 2026-08-06): contraceptionState.history — generalizes the single-current-episode
// rawIntervals exclusion (V85-V88) to also cover PAST, already-closed episodes. Built after
// confirming that a real, empirically-demonstrated false
// positive on perimenopauseLateSignal was possible without it: contraceptionState only ever held the
// CURRENT episode, so a past episode's own transition interval sat uncorrected in rawIntervals
// indefinitely once it was overwritten by a later one.

test('analyze V101: contraceptionState.history excludes a PAST episode\'s own transition interval from rawIntervals, same as the current episode already does (mirrors V85)', () => {
  const s0 = '2024-01-01';
  const s1 = api.addISO(s0, 28);
  const stoppedAt = api.addISO(s1, 5); // she stopped 5 days into that cycle
  const s2 = api.addISO(s1, 90); // the old, unexcluded transition gap
  const s3 = api.addISO(s2, 28);
  const d = pwStarts([s0, s1, s2, s3]);
  api.setToday(api.addISO(s3, 10));

  const withoutHistory = api.analyze(d, 'track', null);
  assert.equal(withoutHistory.maxCycle, 90, 'sanity check: with no history recorded, the old transition gap contaminates maxCycle');

  const r = api.analyze(d, 'track', null, false, null, null, { history: [{ method: 'shortActing', since: '2023-06-01', stoppedAt }] });
  assert.equal(r.minCycle, 28);
  assert.equal(r.maxCycle, 28, 'the transition interval is excluded once the old episode is recorded in history');
});

test('analyze V102: contraceptionState.history does NOT over-exclude — a real interval fully inside a past episode\'s active window survives, only the transition-spanning interval is dropped (mirrors V86)', () => {
  const since = '2023-01-01';
  const s0 = '2023-02-01';
  const s1 = api.addISO(s0, 28); // fully inside the active window -> must survive
  const stoppedAt = api.addISO(s1, 10);
  const s2 = api.addISO(s1, 95); // transition interval -> excluded
  const s3 = api.addISO(s2, 28);
  const d = pwStarts([s0, s1, s2, s3]);
  api.setToday(api.addISO(s3, 10));

  const r = api.analyze(d, 'track', null, false, null, null, { history: [{ method: 'shortActing', since, stoppedAt }] });
  assert.equal(r.minCycle, 28);
  assert.equal(r.maxCycle, 28, 'only the transition interval (s1->s2) is excluded; the in-window interval (s0->s1) survives');
});

test('analyze V103: an injectable PAST episode in history reuses its own wider recalibration window (3 cycles/300d), not just the single-interval rule (mirrors V87)', () => {
  const since = '2023-01-01';
  const stoppedAt = '2023-04-01';
  const d = pwStarts([
    '2023-03-01',  // spans stoppedAt -> excluded by the base rule
    '2023-04-20',  // post-stop start #1
    '2023-06-15',  // post-stop start #2 -> interval (04-20->06-15, 56d) excluded: cycle 2 of 3
    '2023-08-20',  // post-stop start #3 -> interval (06-15->08-20, 66d) excluded: cycle 3 of 3
    '2023-09-17',  // post-stop start #4 -> interval (08-20->09-17, 28d) survives: past the 3-cycle count
  ]);
  api.setToday('2023-09-18');

  const r = api.analyze(d, 'track', null, false, null, null, { history: [{ method: 'injectable', since, stoppedAt }] });
  assert.equal(r.maxCycle, 28, 'only the 4th post-stop interval remains, same as V87 but sourced from history instead of the current episode');
});

test('analyze V104: MULTIPLE past episodes in history are all excluded simultaneously, not just the most recent one', () => {
  const s0 = '2020-01-01';
  const s1 = api.addISO(s0, 28);
  const stop1 = api.addISO(s1, 5);
  // Gap lengths chosen (2026-09-06, skip-aware-interval fix-up) to fall OUTSIDE the skip-detector's
  // k=2/k=3 tolerance bands around the 28-day median (56+-8.4, 84+-12.6) -- otherwise the new
  // general-purpose skip filter (detectSkippedIntervals) would ALSO exclude these contraception-
  // transition gaps from maxCycle even in the withoutHistory baseline below, for the wrong reason,
  // and silently launder this test's "sanity check" into passing regardless of whether the
  // contraception-history exclusion mechanism under test does anything at all.
  const s2 = api.addISO(s1, 105); // transition #1 -> should be excluded
  const s3 = api.addISO(s2, 28);
  const stop2 = api.addISO(s3, 3);
  const s4 = api.addISO(s3, 100); // transition #2 -> should ALSO be excluded
  const s5 = api.addISO(s4, 28);
  const d = pwStarts([s0, s1, s2, s3, s4, s5]);
  api.setToday(api.addISO(s5, 10));

  const withoutHistory = api.analyze(d, 'track', null);
  assert.equal(withoutHistory.maxCycle, 105, 'sanity check: both transition gaps contaminate maxCycle with no history recorded');

  const r = api.analyze(d, 'track', null, false, null, null, {
    history: [
      { method: 'shortActing', since: '2019-06-01', stoppedAt: stop1 },
      { method: 'larc', since: s2, stoppedAt: stop2 },
    ],
  });
  assert.equal(r.minCycle, 28);
  assert.equal(r.maxCycle, 28, 'both transition intervals are excluded — the loop covers every history entry, not just one');
});

test('analyze V105: regression — an old, historically-unrecorded contraception-stop gap no longer produces a false perimenopauseLateSignal once recorded in contraceptionState.history (the empirical finding from 2026-08-06, formalized)', () => {
  const s0 = '2024-01-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const stoppedAt = api.addISO(s2, 5);
  const s3 = api.addISO(s2, 90); // the old contraception-stop transition gap
  const s4 = api.addISO(s3, 65); // a genuine, real recent long gap
  const d = pwStarts([s0, s1, s2, s3, s4]);
  api.setToday(api.addISO(s4, 10));

  const withoutHistory = api.analyze(d, 'track', null);
  assert.equal(withoutHistory.perimenopauseLateSignal, true, 'reproduces the bug: an old, unrecorded contraception artifact combines with one real long gap to false-fire the signal');

  const withHistory = api.analyze(d, 'track', null, false, null, null,
    { history: [{ method: 'shortActing', since: '2023-06-01', stoppedAt }] });
  assert.equal(withHistory.perimenopauseLateSignal, false, 'fixed: recording the old episode excludes its transition interval, leaving only the single real 65d gap, which correctly does not fire alone');
});

// ---- PBAC / Higham chart (added 2026-08-09) — see PBAC_WEIGHTS' comment in engine.js for the
// citation and the screening questionnaires assessment for the threshold/placement.

test('analyze V106: PBAC per-day score matches the Higham weights exactly', () => {
  assert.equal(api.pbacDayScore({pads:{light:1}}), 1);
  assert.equal(api.pbacDayScore({pads:{moderate:1}}), 5);
  assert.equal(api.pbacDayScore({pads:{soaked:1}}), 20);
  assert.equal(api.pbacDayScore({tampons:{light:1}}), 1);
  assert.equal(api.pbacDayScore({tampons:{moderate:1}}), 5);
  assert.equal(api.pbacDayScore({tampons:{soaked:1}}), 10);
  assert.equal(api.pbacDayScore({clots:{small:1}}), 1);
  assert.equal(api.pbacDayScore({clots:{large:1}}), 5);
  assert.equal(api.pbacDayScore({flooding:1}), 5);
  assert.equal(api.pbacDayScore(null), 0);
  assert.equal(api.pbacDayScore(undefined), 0);
});

test('analyze V107: bleedEpisodes carries a null pbacTotal when no pbac was logged on any day of the run', () => {
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-06-01', i)] = { flow: i < 3 ? 'medium' : 'light' };
  const r = api.analyze(days, 'track', null);
  assert.equal(r.bleedEpisodes.length, 1);
  assert.equal(r.bleedEpisodes[0].pbacTotal, null);
  assert.equal(r.bleedEpisodes[0].pbacPossibleMenorrhagia, false);
  assert.equal(r.pbacMenorrhagiaSignal, false);
  assert.equal(r.latestPbacTotal, null);
});

test('analyze V108: bleedEpisodes sums PBAC across every day of the run, and flags >=100 as possible menorrhagia', () => {
  api.setToday('2026-06-17');
  const days = {};
  // day 1: 20 (one soaked pad). day 2: 20+20=40 (two soaked pads). day 3: 20 (one soaked pad).
  // total 80 -> below threshold.
  days['2026-06-01'] = { flow: 'heavy', pbac: { pads: { soaked: 1 } } };
  days['2026-06-02'] = { flow: 'heavy', pbac: { pads: { soaked: 2 } } };
  days['2026-06-03'] = { flow: 'medium', pbac: { pads: { soaked: 1 } } };
  const below = api.analyze(days, 'track', null);
  assert.equal(below.bleedEpisodes[0].pbacTotal, 80);
  assert.equal(below.bleedEpisodes[0].pbacPossibleMenorrhagia, false);
  assert.equal(below.pbacMenorrhagiaSignal, false);

  // Add one more soaked pad (+20) to push the same episode to exactly 100.
  days['2026-06-03'] = { flow: 'medium', pbac: { pads: { soaked: 2 } } };
  const atThreshold = api.analyze(days, 'track', null);
  assert.equal(atThreshold.bleedEpisodes[0].pbacTotal, 100);
  assert.equal(atThreshold.bleedEpisodes[0].pbacPossibleMenorrhagia, true);
  assert.equal(atThreshold.pbacMenorrhagiaSignal, true);
  assert.equal(atThreshold.latestPbacTotal, 100);
});

test('analyze V109: PBAC menorrhagia signal is NOT suppressed by an active contraception method (unlike the perimenopause signals)', () => {
  api.setToday('2026-06-17');
  const days = {};
  days['2026-06-01'] = { flow: 'heavy', pbac: { pads: { soaked: 6 } } }; // 120 points alone
  const r = api.analyze(days, 'track', null, false, null, null, { method: 'shortActing', since: '2026-01-01', stoppedAt: null });
  assert.equal(r.contraceptionActive, true, 'sanity check: contraception is actually active in this fixture');
  assert.equal(r.pbacMenorrhagiaSignal, true, 'PBAC is a directly measured volume score, not an inferred pattern with a confounder to suppress');
});

test('analyze V110: PBAC headline only promotes classification===\'period\' episodes, not spotting-only runs', () => {
  api.setToday('2026-06-17');
  const days = pwStarts(['2026-01-01', '2026-01-29']); // two real 5-day periods -> personal baseline len=5
  // A single mid-cycle 'spotting'-flow day with heavy self-reported PBAC counts (unusual, but the
  // sanitizer doesn't cross-validate flow level against pbac counts) — classified 'spotting'/
  // 'spotting-only' (no real flow day in the run at all), not 'period'.
  days['2026-02-12'] = { flow: 'spotting', pbac: { pads: { soaked: 6 } } };
  api.setToday('2026-02-22');
  const r = api.analyze(days, 'track', null);
  const shortRun = r.bleedEpisodes.find(e => e.start === '2026-02-12');
  assert.equal(shortRun.classification, 'spotting');
  assert.equal(shortRun.reason, 'spotting-only');
  assert.equal(shortRun.pbacTotal, 120, 'the raw tally is still recorded on the episode itself');
  assert.equal(r.pbacMenorrhagiaSignal, false, 'but not promoted to the headline signal, which is period-only');
});

// V111-V113 (added 2026-08-09): postpartum.history — generalizes the single-current-episode
// rawIntervals exclusion (V53) to also cover PAST, already-superseded postpartum episodes, same
// gap contraceptionState.history (V101-V105) closed for contraception on 2026-08-06. the maintainers'
// explicit "what if she's had several pregnancies" question: postpartumSince is a single field,
// overwritten on a second delivery, so the FIRST pregnancy's own cycle-history gap used to sit
// uncorrected in rawIntervals indefinitely once a second one came along — see engine.js's
// `postpartum.history` param comment for the full reasoning.

test('analyze V111: postpartum.history excludes a PAST episode\'s own transition interval from rawIntervals, same as the current postpartumSince already does (mirrors V101/V53)', () => {
  const s0 = '2024-01-01';
  const s1 = api.addISO(s0, 28);
  const since1 = api.addISO(s1, 5); // delivery date of the first, now-superseded pregnancy
  const s2 = api.addISO(s1, 90); // the old, unexcluded transition gap
  const s3 = api.addISO(s2, 28);
  const d = pwStarts([s0, s1, s2, s3]);
  api.setToday(api.addISO(s3, 10));

  const withoutHistory = api.analyze(d, 'track', null);
  assert.equal(withoutHistory.maxCycle, 90, 'sanity check: with no history recorded, the old pregnancy gap contaminates maxCycle');

  const r = api.analyze(d, 'track', null, false, { since: null, breastfeeding: false, history: [{ since: since1 }] });
  assert.equal(r.minCycle, 28);
  assert.equal(r.maxCycle, 28, 'the transition interval is excluded once the old episode is recorded in postpartum.history');
});

test('analyze V112: MULTIPLE past postpartum episodes in history are all excluded simultaneously, not just the most recent one', () => {
  const s0 = '2020-01-01';
  const s1 = api.addISO(s0, 28);
  const since1 = api.addISO(s1, 5);
  // Gap lengths bumped past the skip-detector's k=2/k=3 tolerance bands -- see the identical note
  // on V104 above (same fixture shape, same reason).
  const s2 = api.addISO(s1, 105); // transition #1 (first pregnancy) -> should be excluded
  const s3 = api.addISO(s2, 28);
  const since2 = api.addISO(s3, 3);
  const s4 = api.addISO(s3, 100); // transition #2 (second pregnancy) -> should ALSO be excluded
  const s5 = api.addISO(s4, 28);
  const d = pwStarts([s0, s1, s2, s3, s4, s5]);
  api.setToday(api.addISO(s5, 10));

  const withoutHistory = api.analyze(d, 'track', null);
  assert.equal(withoutHistory.maxCycle, 105, 'sanity check: both pregnancy gaps contaminate maxCycle with no history recorded');

  const r = api.analyze(d, 'track', null, false, {
    since: null, breastfeeding: false,
    history: [{ since: since1 }, { since: since2 }],
  });
  assert.equal(r.minCycle, 28);
  assert.equal(r.maxCycle, 28, 'both transition intervals are excluded — the loop covers every history entry, not just the current one');
});

test('analyze V113: regression — an old, historically-unrecorded postpartum transition gap no longer produces a false perimenopauseLateSignal once recorded in postpartum.history (same false-positive class as V105, for a second pregnancy instead of a contraception stop)', () => {
  const s0 = '2024-01-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const since1 = api.addISO(s2, 5);
  const s3 = api.addISO(s2, 90); // the old pregnancy transition gap
  const s4 = api.addISO(s3, 65); // a genuine, real recent long gap
  const d = pwStarts([s0, s1, s2, s3, s4]);
  api.setToday(api.addISO(s4, 10));

  const withoutHistory = api.analyze(d, 'track', null);
  assert.equal(withoutHistory.perimenopauseLateSignal, true, 'reproduces the bug: an old, unrecorded pregnancy-transition gap combines with one real long gap to false-fire the signal');

  const withHistory = api.analyze(d, 'track', null, false, { since: null, breastfeeding: false, history: [{ since: since1 }] });
  assert.equal(withHistory.perimenopauseLateSignal, false, 'fixed: recording the old episode excludes its transition interval, leaving only the single real 65d gap, which correctly does not fire alone');
});

// V114-V115 (added 2026-08-10, the maintainers' bug report): periodLength must not fold a still-open bleed
// episode's INCOMPLETE day-count into the average — it should keep reflecting the last CONFIRMED
// episode (for a brand-new user, that's her onboarding-seeded period) until the new one has gone
// PERIOD_LENGTH_CONFIRM_GAP_DAYS (2) days with no further flow logged.
test('analyze V114: a live, still-being-logged second period does not drag periodLength toward its own incomplete length while it is still open', () => {
  // Episode 1 — mirrors Onboarding.finish()'s own seeding shape: a 7-day period, medium first day,
  // heavy through the midpoint, light the rest.
  const days = {};
  const ep1Start = '2026-06-01';
  const ep1Flows = ['medium', 'heavy', 'heavy', 'heavy', 'light', 'light', 'light']; // len 7
  ep1Flows.forEach((flow, i) => { days[api.addISO(ep1Start, i)] = { flow }; });

  // Episode 2 — a real second period, logged live, day by day. On each of its first 3 days
  // (today == that same day, i.e. no gap has passed yet), periodLength must stay anchored to the
  // confirmed 7-day episode 1 — not shift toward 1, 2, then 3.
  const ep2Start = '2026-07-01';
  for (let day = 0; day < 3; day++) {
    days[api.addISO(ep2Start, day)] = { flow: 'medium' };
    api.setToday(api.addISO(ep2Start, day));
    const r = api.analyze(days, 'track', null);
    assert.equal(r.periodLength, 7, `day ${day + 1} of the still-open second period must not move periodLength off the confirmed onboarding value`);
  }

  // One day after the last logged bleeding day — still inside the confirmation gap — same result.
  api.setToday(api.addISO(ep2Start, 3));
  const rOneDayAfter = api.analyze(days, 'track', null);
  assert.equal(rOneDayAfter.periodLength, 7, 'still within the 2-day confirmation gap — episode 2 must stay excluded');
});

test('analyze V115: once the newest period is confirmed ended (2 days with no further flow), its real length joins the average', () => {
  const days = {};
  const ep1Start = '2026-06-01';
  const ep1Flows = ['medium', 'heavy', 'heavy', 'heavy', 'light', 'light', 'light']; // len 7
  ep1Flows.forEach((flow, i) => { days[api.addISO(ep1Start, i)] = { flow }; });

  const ep2Start = '2026-07-01';
  const ep2Flows = ['medium', 'medium', 'medium']; // len 3, ends 2026-07-03
  ep2Flows.forEach((flow, i) => { days[api.addISO(ep2Start, i)] = { flow }; });
  const ep2End = api.addISO(ep2Start, ep2Flows.length - 1);

  // Exactly 2 days after the last bleeding day — now confirmed. periodLength should be the
  // recency-weighted average of [7, 3], i.e. round((7*1 + 3*1.3) / (1 + 1.3)) = 5.
  api.setToday(api.addISO(ep2End, 2));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.periodLength, 5, 'confirmed 3-day second period now folds into the average alongside the confirmed 7-day first period');
});

// V116-V124 (added 2026-08-16): the copperIud bucket and the hormonal/non-hormonal split it
// forced. Until this change engine.js used ONE boolean for two different facts — "a contraception
// method is on file" and "ovulation is hormonally suppressed" — which was harmless only because
// every bucket happened to be hormonal. A copper IUD is a real, ongoing method (contraceptionActive
// must be true: the UI, the backup payload and the stop action all key off it) that suppresses
// nothing. Each vector below pairs the copperIud assertion with a shortActing negative control on
// the SAME fixture, so a regression that flattens the split back into one boolean fails loudly
// rather than passing vacuously. See engine.js's suppressesOvulation()/HORMONAL_CONTRACEPTION_METHODS.

// Shared fixture: one 5-day period followed by 25 days of BBT with a clean Sensiplan 3-over-6
// shift at day 14 — the same shape as V9, which confirms ovulation with no contraception at all.
function copperShiftDays(){
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 0; i < 25; i++) {
    const iso = api.addISO('2026-04-01', i);
    const temp = i < 14 ? 36.3 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  return days;
}
const COPPER = { method: 'copperIud', since: '2026-01-01', stoppedAt: null };
const PILL = { method: 'shortActing', since: '2026-01-01', stoppedAt: null };

test('analyze V116: copperIud leaves thermal-shift detection ON — a real shift is still confirmed, and a.contraception (hormonal suppression) is false while a.contraceptionActive (a method is set) is true', () => {
  api.setToday('2026-04-26');
  const days = copperShiftDays();

  const r = api.analyze(days, 'track', null, false, null, null, COPPER);
  assert.equal(r.contraceptionActive, true, 'a copper IUD IS an active contraception method');
  assert.equal(r.contraception, false, 'but it suppresses nothing — this boolean is hormonal-only as of 2026-08-16');
  assert.equal(r.isOvulationConfirmed, true);
  assert.equal(r.ovulationStatus, 'confirmed');

  // Negative control on the identical fixture: a hormonal method must still switch detection off.
  const pill = api.analyze(days, 'track', null, false, null, null, PILL);
  assert.equal(pill.contraceptionActive, true);
  assert.equal(pill.contraception, true);
  assert.equal(pill.isOvulationConfirmed, false);
  assert.equal(pill.ovulationStatus, 'contraception');
});

test('analyze V117: copperIud does NOT discard her BBT readings — bbtLoggedThisCycle counts them and lowAdherence stays off (the loggedHormonalContraceptionDay split)', () => {
  // This is the vector that catches the subtlest half of the split. loggedContraceptionDay() tested
  // `contraceptionMethod != null`, and three of its four call sites EXCLUDE that day's temperature
  // from the count rather than skipping detection. Under the old test a copper-IUD user's every
  // reading was thrown away: bbtLoggedThisCycle stuck at 0 and lowAdherence nagging forever, for
  // precisely the user whose temperatures are worth the most.
  api.setToday('2026-04-26');
  const days = copperShiftDays();

  const r = api.analyze(days, 'track', null, false, null, null, COPPER);
  assert.ok(r.bbtLoggedThisCycle > 0, 'her temperatures must be visible to the engine');
  assert.equal(r.lowAdherence, false);

  const pill = api.analyze(days, 'track', null, false, null, null, PILL);
  assert.equal(pill.bbtLoggedThisCycle, 0, 'under a hormonal method those same days are correctly excluded');
});

test('analyze V118: copperIud leaves the LH/false-wave path live — a surge with no following shift is counted, instead of the whole loop being skipped', () => {
  api.setToday('2026-04-26');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-04-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  days['2026-04-12'] = { ...(days['2026-04-12'] || {}), lh: 'peak' }; // no shift follows it

  const r = api.analyze(days, 'track', null, false, null, null, COPPER);
  assert.equal(r.falseWaves, 1, 'the surge is read and counted');

  const pill = api.analyze(days, 'track', null, false, null, null, PILL);
  assert.equal(pill.falseWaves, 0, 'under a hormonal method the loop is skipped entirely');
});

test('analyze V119: copperIud is exempt from the confidence cap that hormonal methods trigger', () => {
  api.setToday('2026-04-26');
  const days = copperShiftDays();
  const r = api.analyze(days, 'track', null, false, null, null, COPPER);
  const pill = api.analyze(days, 'track', null, false, null, null, PILL);
  assert.ok(r.confidence > pill.confidence,
    `a confirmed shift under a non-hormonal method must outscore a capped hormonal one (got ${r.confidence} vs ${pill.confidence})`);
});

test('analyze V120: stopping a copperIud excludes ZERO intervals from cycle-length history — no recovery window, because nothing was suppressed (contrast V85)', () => {
  // Same fixture shape as V85, where a shortActing stop correctly drops the one interval spanning
  // stoppedAt. There is no return-to-fertility window after a copper IUD comes out, so the
  // equivalent interval is real data and must survive.
  const d = pwStarts(['2025-01-01', '2025-01-29', '2025-04-10', '2025-05-08']);
  api.setToday('2025-05-09');

  const none = api.analyze(d, 'track', null);
  const copper = api.analyze(d, 'track', null, false, null, null, { method: 'copperIud', since: '2025-02-01', stoppedAt: '2025-04-01' });
  assert.equal(copper.justStoppedContraception, false, 'no CONTRACEPTION_RECAL window exists for a non-hormonal method');
  assert.equal(copper.maxCycle, none.maxCycle, 'cycle-length history is byte-identical to having recorded no method at all');
  assert.equal(copper.minCycle, none.minCycle);
  assert.deepEqual(copper.cycleHistory, none.cycleHistory);

  const pill = api.analyze(d, 'track', null, false, null, null, { method: 'shortActing', since: '2025-02-01', stoppedAt: '2025-04-01' });
  assert.equal(pill.maxCycle, 28, 'the hormonal exclusion still fires (V85 unchanged)');
});

test('analyze V121: a missed dose cannot be logged against a copperIud — there is no dose to miss (hasMissableDose whitelist, generalizing the larc exclusion)', () => {
  api.setToday('2026-04-26');
  const days = copperShiftDays();
  const withMissed = { missedDose: { loggedOn: '2026-04-25' } };

  const copper = api.analyze(days, 'track', null, false, null, null, COPPER, withMissed);
  assert.equal(copper.missedDoseActive, false);
  assert.equal(copper.missedDoseManuallyActive, false);

  const pill = api.analyze(days, 'track', null, false, null, null, PILL, withMissed);
  assert.equal(pill.missedDoseActive, true, 'a daily pill genuinely can be missed');
});

test('analyze V122: the PBAC menorrhagia signal still fires under a copperIud, and pbacHeavyBleedContext names the device so the UI can attribute rather than alarm', () => {
  // Heavier bleeding is the copper IUD's single most common side effect, which makes the score MORE
  // relevant, not less — so this is deliberately attribution, never suppression (same posture the
  // pbacMenorrhagiaSignal comment already takes toward contraception/postpartum/pregnancy, V109).
  api.setToday('2026-06-17');
  const days = {};
  days['2026-06-01'] = { flow: 'heavy', pbac: { pads: { soaked: 6 } } }; // 120 points

  const copper = api.analyze(days, 'track', null, false, null, null, COPPER);
  assert.equal(copper.pbacMenorrhagiaSignal, true);
  assert.equal(copper.pbacHeavyBleedContext, 'copperIud');

  const pill = api.analyze(days, 'track', null, false, null, null, PILL);
  assert.equal(pill.pbacMenorrhagiaSignal, true);
  assert.equal(pill.pbacHeavyBleedContext, null, 'no device to attribute it to');
});

test('analyze V123: DELIBERATE — copperIud still suppresses isHighlyIrregular and the STRAW+10 perimenopause signals, unlike the ovulation-detection gates above', () => {
  // Not an oversight and not laziness: this is the one place the split intentionally does NOT
  // follow "non-hormonal means treat her cycles as untouched." a deliberate product decision, 2026-08-16.
  //   - isHighlyIrregular: heavier/longer/more variable bleeding is the copper IUD's best-documented
  //     effect, so flagging her irregular would attribute a known device effect to her body.
  //   - perimenopauseLateSignal: IUD-induced menorrhagia is a false-positive source for exactly the
  //     regression V105 exists to guard.
  // If a future session decides to reverse either, this vector is the thing that must be changed
  // consciously rather than a silent behavior drift.
  const d = pwStarts(['2025-01-01', '2025-02-20', '2025-03-15', '2025-05-10', '2025-05-31']);
  api.setToday('2025-06-01');

  const none = api.analyze(d, 'track', null);
  assert.equal(none.isHighlyIrregular, true, 'sanity check: this history IS irregular with no method recorded');

  const copper = api.analyze(d, 'track', null, false, null, null, COPPER);
  assert.equal(copper.isHighlyIrregular, false);
  assert.equal(copper.perimenopauseLateSignal, false);
});

test('analyze V124: the no-data early-return stub applies the same hormonal split as the main path, and returns the same key set for every method', () => {
  // The stub at the top of analyze() has silently drifted from the main path three times before
  // (see engine.js's own 2026-08-03 comment and AGENTS.md). Pin it.
  api.setToday('2026-06-17');
  const copper = api.analyze({}, 'track', null, false, null, null, COPPER);
  const pill = api.analyze({}, 'track', null, false, null, null, PILL);

  assert.equal(copper.hasData, false);
  assert.equal(copper.contraceptionActive, true);
  assert.equal(copper.contraception, false, 'the stub must not conflate the two the way it did before 2026-08-16');
  assert.equal(pill.contraception, true);
  assert.deepEqual(Object.keys(copper).sort(), Object.keys(pill).sort());
});

// V125-V128 (added 2026-08-16): menarcheApprox, analyze()'s 9th positional param
// (PROFILE_ONBOARDING_SPEC.md §11.1). developmentallyNormal's calendar half used to anchor on
// starts[0] — the first period start present in LOGGED data, which for anyone who installs the app
// some time after menarche is the install date wearing a disguise. The consequence is not cosmetic:
// developmentallyNormal widens the irregularity band from FIGO's 24-38 to the adolescent 21-45 and
// the variability band from 7 to 9, so a mis-anchored clock suppresses real flags for years.

test('analyze V125: passing menarcheApprox=null is byte-identical to not passing it at all — the entire backward-compatibility contract for the new 9th param', () => {
  // Every user who predates this field, and every user who answers «یادم نیست», lands here. If this
  // ever fails, the new param has changed behaviour for people who never opted into it.
  api.setToday('2026-06-17');
  const d = pwStarts(['2025-01-01', '2025-01-29', '2025-02-26']);
  const eightArgs = api.analyze(d, 'track', 'new', false, null, null, null, null);
  const withNull  = api.analyze(d, 'track', 'new', false, null, null, null, null, null);
  assert.equal(JSON.stringify(withNull), JSON.stringify(eightArgs));
});

test('analyze V126: a menarcheApprox well over 3 years back graduates her out of developmentallyNormal — and the 24-38 adult irregularity band that unlocks is what actually matters', () => {
  // The exact scenario §11.1 describes: she installs today, so starts[0] is recent and the old
  // anchoring would keep her "developmentally normal" for another calendar-window's worth of time.
  // Intervals here are ~21 days — inside the adolescent 21-45 band, OUTSIDE FIGO's adult 24-38.
  // menarcheApprox='2023-01' is ~1184 days before the last logged day, comfortably past
  // DEVELOPMENTAL_DAY_SPAN(1095, as of task 27 — was 548); '2023-04' (the original fixture) is
  // only 1094 days out and would now sit 1 day inside the widened window, so the anchor was moved
  // back three months to keep this test's margin the same shape it always had.
  api.setToday('2026-04-15');
  const d = pwStarts(['2026-01-01', '2026-01-22', '2026-02-12', '2026-03-05', '2026-03-26']);

  const anchoredOnFirstLog = api.analyze(d, 'track', 'new');
  assert.equal(anchoredOnFirstLog.developmentallyNormal, true, 'old behaviour: her clock restarted at install');
  assert.equal(anchoredOnFirstLog.isHighlyIrregular, false, 'and the widened band swallowed the signal');

  const anchoredOnMenarche = api.analyze(d, 'track', 'new', false, null, null, null, null, '2023-01');
  assert.equal(anchoredOnMenarche.developmentallyNormal, false);
  assert.equal(anchoredOnMenarche.isHighlyIrregular, true, 'a real out-of-band cycle length now reaches her');
  assert.ok(anchoredOnMenarche.irregularityReasons.includes('length'));
});

test('analyze V127: menarcheApprox can also keep a user IN the developmental window that starts[0] would have expired her out of', () => {
  // The mirror-image case, and the reason this is an anchor swap rather than a second expiry
  // condition ANDed on: someone who backfilled several years of history but whose menarche was
  // recent (a late-menarche user, or one who imported a friend's export by mistake and corrected
  // it). starts[0] is 1266 days before the last logged day — past DEVELOPMENTAL_DAY_SPAN(1095, as
  // of task 27 — was 548). Widened from the original 88d/8-start fixture (616d span, which no
  // longer clears the new 1095d threshold) to 180d/8-starts.
  const starts = [];
  for (let i = 0; i < 8; i++) starts.push(api.addISO('2024-08-01', i * 180));
  const d = pwStarts(starts);
  api.setToday(api.addISO(starts[starts.length - 1], 6));

  assert.equal(api.analyze(d, 'track', 'new').developmentallyNormal, false, 'starts[0] anchoring expires her on the calendar half');
  const recent = api.analyze(d, 'track', 'new', false, null, null, null, null, '2026-06');
  assert.equal(recent.developmentallyNormal, true, 'a genuinely recent menarche keeps the widened band, which is the clinically correct answer');
});

test('analyze V128: the no-data early-return stub applies the same expiry — a girl 3 years post-menarche is not developmentally normal just because she has logged nothing yet', () => {
  // Before this, the stub returned an unconditional `cycleStage==='new'` with no expiry, because the
  // only anchor available (starts[0]) needs logged data this branch by definition doesn't have.
  // menarcheApprox needs none, so the stub can finally answer honestly. Stub/main-path drift has
  // bitten this file three times (see engine.js's 2026-08-03 comment) — pin it.
  api.setToday('2026-06-17');
  assert.equal(api.analyze({}, 'track', 'new').developmentallyNormal, true, 'no anchor at all: unchanged');
  assert.equal(api.analyze({}, 'track', 'new', false, null, null, null, null, '2026-03').developmentallyNormal, true, 'recent menarche, nothing logged');
  assert.equal(api.analyze({}, 'track', 'new', false, null, null, null, null, '2023-03').developmentallyNormal, false, 'three years post-menarche');
});

// ===========================================================================
// vaginalSymptomNote (added 2026-08-17) — the vulvovaginal trio's own phase-clustering detector.
// These pin the two properties that make it worth having at all: (1) the trio never reaches the
// premenstrual/recurring classifier, whose vocabulary would mislabel a post-menses cluster as
// "not cycle-linked"; (2) the detector needs >=3 completed cycles before it says anything.
// pwStarts builds 5-day periods, so for a start `s` the post-menstrual window is s+5..s+11.
// ===========================================================================
const P_VAG = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26']; // 4 periods -> 3 completed cycles

test('analyze V129: burning clustered after bleeding across 3 cycles -> post-menstrual note, and never in symptomPatterns', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(0, 3).forEach(s => { logSym(d, api.addISO(s, 6), 'vaginal_burning'); logSym(d, api.addISO(s, 7), 'vaginal_burning'); });
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote.pattern, 'post-menstrual');
  assert.deepEqual(r.vaginalSymptomNote.ids, ['vaginal_burning']);
  assert.equal(r.vaginalSymptomNote.count, 3);
  assert.equal(r.vaginalSymptomNote.unit, 'cycle');
  // The whole reason for a separate detector: the two-verdict classifier would have called this
  // 'recurring' (= not cycle-linked), the exact opposite of what the data says.
  assert.ok(!r.symptomPatterns.some(p => p.id === 'vaginal_burning'));
});

test('analyze V130: itching clustered before the next period -> premenstrual note (a different clinical question, not the same chip cramps gets)', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(1).forEach(s => { logSym(d, api.addISO(s, -3), 'vaginal_itching'); logSym(d, api.addISO(s, -2), 'vaginal_itching'); });
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote.pattern, 'premenstrual');
  assert.deepEqual(r.vaginalSymptomNote.ids, ['vaginal_itching']);
  assert.ok(!r.symptomPatterns.some(p => p.id === 'vaginal_itching'));
});

test('analyze V131: dryness logged in every window -> persistent (the not-cycle-driven branch)', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(0, 3).forEach(s => {
    logSym(d, api.addISO(s, 6), 'vaginal_dryness');   // post window  (s+5..s+11)
    logSym(d, api.addISO(s, 15), 'vaginal_dryness');  // mid window   (s+12..s+20)
    logSym(d, api.addISO(s, 24), 'vaginal_dryness');  // prem window  (s+21..s+29)
  });
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote.pattern, 'persistent');
});

test('analyze V132: only 2 completed cycles of data -> silence (the >=3 recurrence bar, stricter than hotFlashNote on purpose)', () => {
  api.setToday('2025-03-14');
  const threePeriods = P_VAG.slice(0, 3); // -> only 2 completed cycles
  const d = pwStarts(threePeriods);
  threePeriods.slice(0, 2).forEach(s => { logSym(d, api.addISO(s, 6), 'vaginal_burning'); logSym(d, api.addISO(s, 7), 'vaginal_burning'); });
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote, null);
});

test('analyze V133: mucus is enrichment, never a precondition — the note fires with no discharge data at all, and dryMucusContext only flips when a dry day coincides', () => {
  api.setToday('2025-04-12');
  const withoutMucus = pwStarts(P_VAG);
  P_VAG.slice(0, 3).forEach(s => { logSym(withoutMucus, api.addISO(s, 6), 'vaginal_dryness'); logSym(withoutMucus, api.addISO(s, 7), 'vaginal_dryness'); });
  const bare = api.analyze(withoutMucus, 'track', null);
  // rankLogControls gates the fast-log mucus control on trackingGoal, so a cycle-tracking user may
  // never log mucus at all. Requiring it here would silently mute the note for the majority.
  assert.equal(bare.vaginalSymptomNote.pattern, 'post-menstrual');
  assert.equal(bare.vaginalSymptomNote.dryMucusContext, false);

  const withMucus = pwStarts(P_VAG);
  P_VAG.slice(0, 3).forEach(s => { logSym(withMucus, api.addISO(s, 6), 'vaginal_dryness'); logSym(withMucus, api.addISO(s, 7), 'vaginal_dryness'); });
  withMucus[api.addISO(P_VAG[0], 6)].mucus = 'dry'; // same day as a logged symptom -> co-occurrence
  const enriched = api.analyze(withMucus, 'track', null);
  assert.equal(enriched.vaginalSymptomNote.pattern, 'post-menstrual');
  assert.equal(enriched.vaginalSymptomNote.dryMucusContext, true);
});

test('analyze V134: every id in VAGINAL_SYMPTOM_IDS is registered in the classifier exclusion set — adding a fourth chip without excluding it should fail loudly here, not mislabel in production', () => {
  api.VAGINAL_SYMPTOM_IDS.forEach(id => {
    assert.ok(api.SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER.has(id), `${id} must be excluded from symptomPatterns`);
  });
});

test('analyze V135: post window ends on a CYCLE DAY, not a fixed count of days past bleeding — a long period shortens the window rather than sliding it past the elevated band', () => {
  // Morison et al. (2005) measured BV prevalence BY CYCLE DAY: highest days <7, still elevated
  // 7-13, lowest from day 14. The first version of this detector used a flat "bleed end + 7 days",
  // which for an 8-day period would have run to cycle day 16 — two days into the band the data
  // says is the QUIET one. This pins the corrected geometry: same symptom days, one cohort with a
  // 5-day period and one with an 8-day period; day 15 must fall OUTSIDE the post window in both.
  api.setToday('2025-04-12');
  const longPeriods = {};
  P_VAG.forEach(s0 => { for (let i = 0; i < 8; i++) longPeriods[api.addISO(s0, i)] = { flow: i < 4 ? 'medium' : 'light' }; });
  // Day 15 (index 14) is past cycle day 13, so it is mid-cycle under the corrected window and
  // would have been "post-menstrual" under the old bleed-end+7 rule (8+7 = cycle day 15).
  P_VAG.slice(0, 3).forEach(s0 => logSym(longPeriods, api.addISO(s0, 14), 'vaginal_burning'));
  const r = api.analyze(longPeriods, 'track', null);
  assert.notEqual(r.vaginalSymptomNote?.pattern, 'post-menstrual',
    'a day past cycle day 13 must not be counted as post-menstrual, however long the period was');
});

test('analyze V136: postpartum users get a recurrence read with NO timing claim — the branch that closes the no-completed-cycles gap', () => {
  // predictionsSuspended means periodEps yields no completed cycles, so every window-based branch
  // is unreachable. Before this branch existed, the cohort with the highest prior for atrophic
  // dryness (lactational hypo-oestrogenism) got silence. Unit is calendar MONTHS, not cycles.
  api.setToday('2026-06-15');
  const d = { '2026-01-05': { flow: 'medium' } }; // one pre-birth bleed so analyze uses the main path
  ['2026-03-04', '2026-04-09', '2026-05-21'].forEach(x => logSym(d, x, 'vaginal_dryness')); // 3 distinct months
  const r = api.analyze(d, 'track', null, false, { since: '2026-02-01', breastfeeding: true });
  assert.equal(r.predictionsSuspended, true, 'fixture must actually be in the suspended state');
  assert.equal(r.vaginalSymptomNote.pattern, 'no-cycle-anchor');
  assert.equal(r.vaginalSymptomNote.unit, 'month');
  assert.equal(r.vaginalSymptomNote.count, 3);
});

test('analyze V137: the no-cycle-anchor branch honours the same >=3 bar and the 365-day lookback', () => {
  api.setToday('2026-06-15');
  const twoMonths = { '2026-01-05': { flow: 'medium' } };
  ['2026-04-09', '2026-05-21'].forEach(x => logSym(twoMonths, x, 'vaginal_dryness'));
  assert.equal(api.analyze(twoMonths, 'track', null, false, { since: '2026-02-01' }).vaginalSymptomNote, null,
    'two months is under the >=3 bar borrowed from the recurrent-VVC/BV definitions');

  // Third month exists but is 14 months old — outside VAGINAL_PATTERN_LOOKBACK_DAYS, so the "per
  // year" in those same definitions is actually enforced rather than decorative.
  const stale = { '2026-01-05': { flow: 'medium' } };
  ['2025-04-02', '2026-04-09', '2026-05-21'].forEach(x => logSym(stale, x, 'vaginal_dryness'));
  assert.equal(api.analyze(stale, 'track', null, false, { since: '2026-02-01' }).vaginalSymptomNote, null,
    'a month outside the 365-day lookback must not count toward the bar');
});

test('analyze V138: a brand-new user with no cycles yet gets silence, not the postpartum fallback', () => {
  // The fallback is gated on predictionsSuspended, not on "no usable cycles". Otherwise it would
  // fire EARLIER than the cycle path it stands in for, for someone who simply has not been using
  // the app long enough.
  api.setToday('2026-06-15');
  const d = { '2026-04-01': { flow: 'medium' } };
  ['2026-04-09', '2026-05-21', '2026-06-02'].forEach(x => logSym(d, x, 'vaginal_burning'));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.predictionsSuspended, false);
  assert.equal(r.vaginalSymptomNote, null);
});

// V139-V141 (added 2026-08-17): run-grouping gap tolerance. See engine.js's Pass 1/Pass 2 comment
// above the run-grouping step. Before
// this fix, `classifyRuns` required two logged bleeding days to be the same or the very next
// calendar day to count as one episode (zero gap tolerance) — stricter than the WHO/Li
// 2020/Apple Women's Health Study convention (all three: exactly one missed-logging day tolerated,
// two or more splits the episode), and unreviewed (no entry in
// the constants provenance record). None of V7-V138 above exercise a gap at all — V48 in fact
// deliberately AVOIDS one ("2026-02-26 deliberately left unlogged so the precursor and the real
// period are two SEPARATE runs... rather than merging into one contiguous run at the grouping
// step") — so this is genuinely new coverage, not a rewrite of an existing vector.
test('analyze V139: a single missed-logging day inside an otherwise real-flow bleed merges into ONE period run, not two', () => {
  api.setToday('2026-06-17');
  const days = {};
  days['2026-03-01'] = { flow: 'medium' };
  days['2026-03-02'] = { flow: 'medium' };
  // 2026-03-03 deliberately left unlogged — a single missed-logging day, not a real gap.
  days['2026-03-04'] = { flow: 'medium' };
  days['2026-03-05'] = { flow: 'light' };

  const r = api.analyze(days, 'track', null);
  assert.equal(r.bleedEpisodes.length, 1, 'the missed-logging day must not fabricate a second episode');
  const ep = r.bleedEpisodes[0];
  assert.equal(ep.start, '2026-03-01');
  assert.equal(ep.end, '2026-03-05');
  assert.equal(ep.len, 5, 'len spans the unlogged gap day via calendar-day arithmetic — unchanged plumbing, just now reachable across a bridged gap');
  assert.equal(ep.classification, 'period');
  assert.equal(ep.reason, 'flow');
});

test('analyze V140: TWO consecutive missed-logging days between two real-flow clusters are NOT bridged — they stay separate episodes', () => {
  api.setToday('2026-06-17');
  const days = {};
  days['2026-03-01'] = { flow: 'medium' };
  days['2026-03-02'] = { flow: 'medium' };
  // 2026-03-03 AND 2026-03-04 both deliberately left unlogged — two gap days, past the tolerance
  // every source above draws the line at.
  days['2026-03-05'] = { flow: 'medium' };
  days['2026-03-06'] = { flow: 'medium' };

  const r = api.analyze(days, 'track', null);
  assert.equal(r.bleedEpisodes.length, 2, 'a 2-day gap exceeds the 1-day tolerance and must stay two episodes');
  assert.equal(r.bleedEpisodes[0].end, '2026-03-02');
  assert.equal(r.bleedEpisodes[1].start, '2026-03-05');
});

test('analyze V141: a light cluster separated from a real-flow cluster by exactly one missed-logging day is NOT bridged into one run (tier-match guard) — premenstrual-precursor still relates them as two runs, same as before this fix', () => {
  api.setToday('2026-06-17');
  const days = {};
  days['2026-03-01'] = { flow: 'light' };
  days['2026-03-02'] = { flow: 'light' };
  // 2026-03-03 deliberately left unlogged. The gap to the next cluster (2 days) is within the
  // general missed-logging tolerance, but the light cluster and the real-flow cluster below must
  // NOT merge — the tier-match guard exists precisely so a case shaped like this keeps resolving
  // through premenstrual-precursor (a distinct, cross-run mechanism, unmodified by this fix), not
  // through raw merging, which would silently erase the distinction (this is exactly the shape
  // that broke V46/V48 in an earlier, tier-blind version of this fix).
  days['2026-03-04'] = { flow: 'medium' };
  days['2026-03-05'] = { flow: 'medium' };

  const r = api.analyze(days, 'track', null);
  assert.equal(r.bleedEpisodes.length, 2, 'tier-match guard must keep the light and real-flow clusters as separate runs');
  const spotEp = r.bleedEpisodes.find(e => e.start === '2026-03-01');
  assert.equal(spotEp.classification, 'spotting');
  assert.equal(spotEp.reason, 'premenstrual-precursor');
  const periodEp = r.bleedEpisodes.find(e => e.start === '2026-03-04');
  assert.equal(periodEp.classification, 'period');
});

// V142-V147 (added 2026-08-17): reason refinement for runs with NO real flow day.
// Before this, classifyRuns short-circuited every pure `spotting`-tier run straight to reason
// 'spotting-only' BEFORE any anchoring logic could run — so 'ovulation-anchored' was unreachable
// for exactly the runs most likely to BE ovulation spotting (light, 1-2 days, mid-cycle), and a
// user who logs spotting-tier for the two days before her period was invisible to
// spottingPatternNote's Heitmann-2014 detection, which counts reason==='premenstrual-precursor'.
// The CLASSIFICATION ('spotting') is unchanged in every case below — only the reason becomes
// informative. See engine.js's !hasReal branch.
function pwSpotCycles(nCycles, cycleLen, withBbt) {
  const days = {};
  for (let c = 0; c < nCycles; c++) {
    const s = api.addISO('2026-01-01', c * cycleLen);
    for (let i = 0; i < 5; i++) days[api.addISO(s, i)] = { flow: i < 3 ? 'medium' : 'light' };
    if (withBbt) {
      for (let i = 0; i < 24; i++) {
        const iso = api.addISO(s, i);
        const t = i < 13 ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
        days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
      }
    }
  }
  return days;
}

test('analyze V142: a pure spotting-tier run at the confirmed ovulation anchor is reason "ovulation-anchored", not the old flat "spotting-only"', () => {
  api.setToday('2026-07-15');
  const days = pwSpotCycles(6, 28, true);
  [1, 2, 3].forEach(c => {
    const iso = api.addISO('2026-01-01', c * 28 + 13);
    days[iso] = { ...(days[iso] || {}), flow: 'spotting' };
  });
  const r = api.analyze(days, 'track', null);
  const spots = r.bleedEpisodes.filter(e => e.classification === 'spotting');
  assert.equal(spots.length, 3);
  spots.forEach(e => assert.equal(e.reason, 'ovulation-anchored'));
});

test('analyze V143: a pure spotting-tier run with fertile-window mucus/LH corroboration is reason "fertile-signal" (no BBT needed)', () => {
  api.setToday('2026-07-15');
  const days = pwSpotCycles(6, 28, false);
  [1, 2, 3].forEach(c => {
    days[api.addISO('2026-01-01', c * 28 + 13)] = { flow: 'spotting', mucus: 'eggwhite', lh: 'positive' };
  });
  const r = api.analyze(days, 'track', null);
  const spots = r.bleedEpisodes.filter(e => e.classification === 'spotting');
  assert.equal(spots.length, 3);
  spots.forEach(e => assert.equal(e.reason, 'fertile-signal'));
});

test('analyze V144: with NO ovulation evidence at all (no BBT, no mucus, no LH) the reason stays "spotting-only" — the engine does not guess', () => {
  api.setToday('2026-07-15');
  const days = pwSpotCycles(6, 28, false);
  [1, 2, 3].forEach(c => { days[api.addISO('2026-01-01', c * 28 + 13)] = { flow: 'spotting' }; });
  const r = api.analyze(days, 'track', null);
  const spots = r.bleedEpisodes.filter(e => e.classification === 'spotting');
  assert.equal(spots.length, 3);
  spots.forEach(e => assert.equal(e.reason, 'spotting-only'));
  assert.equal(r.ovulatoryCycles, 0, 'and no ovulation evidence exists that could justify a stronger claim');
});

test('analyze V145: a pure spotting-tier run followed by real flow within the lookahead is "premenstrual-precursor" — the Heitmann case, previously missed entirely for spotting-tier loggers', () => {
  api.setToday('2026-06-17');
  const days = {};
  days['2026-03-01'] = { flow: 'spotting' };
  days['2026-03-02'] = { flow: 'spotting' };
  // 2-day gap -> a separate run, still within PRECURSOR_LOOKAHEAD of the real flow below
  days['2026-03-05'] = { flow: 'medium' };
  days['2026-03-06'] = { flow: 'medium' };
  days['2026-03-07'] = { flow: 'light' };
  const r = api.analyze(days, 'track', null);
  const spotEp = r.bleedEpisodes.find(e => e.start === '2026-03-01');
  assert.equal(spotEp.classification, 'spotting');
  assert.equal(spotEp.reason, 'premenstrual-precursor');
  const periodEp = r.bleedEpisodes.find(e => e.start === '2026-03-05');
  assert.equal(periodEp.classification, 'period');
});

test('analyze V146: a no-real-flow run near EXPECTED MENSES with no flow following stays spotting — it must never be promoted to a period via luteal-anchored', () => {
  // The real-flow path resolves this shape to classification 'period'/reason 'luteal-anchored'.
  // A run with no light/medium/heavy day must never take that branch, however well it anchors:
  // "no real flow was logged" is not something a cycle-timing anchor gets to override.
  api.setToday('2026-07-15');
  const days = pwSpotCycles(3, 28, true);
  days['2026-03-26'] = { flow: 'spotting' };
  days['2026-03-27'] = { flow: 'spotting' };
  const r = api.analyze(days, 'track', null);
  const ep = r.bleedEpisodes.find(e => e.start === '2026-03-26');
  assert.equal(ep.classification, 'spotting', 'must stay spotting — no real flow day exists in this run');
  assert.notEqual(ep.reason, 'luteal-anchored', 'luteal-anchored is a period verdict, unreachable here by construction');
  assert.ok(!r.starts.includes('2026-03-26'), 'and it must not become a period start');
});

test('analyze V147: the refinement never changes CLASSIFICATION — pure-spotting runs stay "spotting" whichever reason branch resolves them', () => {
  api.setToday('2026-07-15');
  const withShift = pwSpotCycles(6, 28, true);
  [1, 2, 3].forEach(c => {
    const iso = api.addISO('2026-01-01', c * 28 + 13);
    withShift[iso] = { ...(withShift[iso] || {}), flow: 'spotting' };
  });
  const bare = pwSpotCycles(6, 28, false);
  [[1, 6], [2, 21], [3, 24]].forEach(([c, off]) => {
    bare[api.addISO('2026-01-01', c * 28 + off)] = { flow: 'spotting' };
  });
  const SPOTTING_ONLY_REASONS = new Set(['spotting-only', 'ovulation-anchored', 'fertile-signal', 'premenstrual-precursor']);
  for (const days of [withShift, bare]) {
    const r = api.analyze(days, 'track', null);
    r.bleedEpisodes.forEach(ep => {
      if (SPOTTING_ONLY_REASONS.has(ep.reason)) assert.equal(ep.classification, 'spotting');
    });
  }
});

// V148-V150 (added 2026-08-21, from a real report): the STILL-BLEEDING phase override. `phase`
// used to be decided purely by cycleDay<=periodLength, and periodLength is a weighted average of
// her PAST periods — so a real period one day longer than her own average flipped the phase to
// pms/follicular/luteal while she was still logging medium flow, taking the phase chip, the phase
// explanation, feed.js's tips/PMS alert and SHARE_MESSAGES' partner text with it. V149 and V150
// are the negative controls that keep the fix from becoming "any bleeding, forever".
const fourDayPeriodHistory = () => {
  const days = {};
  // Five past cycles, 30 days apart, 4-day periods -> periodLength settles at 4.
  for (let c = 0; c < 5; c++) {
    const start = api.addISO('2026-01-05', c * 30);
    for (let i = 0; i < 4; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  }
  return days;
};

test('analyze V148: a period still bleeding past her own average periodLength stays phase "menstrual"', () => {
  api.setToday('2026-06-09');
  const days = fourDayPeriodHistory();
  // Current period: six real-flow days, the last one today — two days longer than her average.
  for (let i = 0; i < 6; i++) days[api.addISO('2026-06-04', i)] = { flow: i < 3 ? 'medium' : 'light' };

  const r = api.analyze(days, 'track', null);
  assert.equal(r.periodLength, 4, 'fixture guard: the average must be SHORTER than the current bleed, or this vector proves nothing');
  assert.equal(r.cycleDay, 6);
  assert.equal(r.phase, 'menstrual', 'she is logging flow today — the average must not outvote the bleed she is actually having');
});

test('analyze V149: once the bleeding stops the phase leaves menstrual again — the override is not sticky', () => {
  api.setToday('2026-06-13');
  const days = fourDayPeriodHistory();
  for (let i = 0; i < 6; i++) days[api.addISO('2026-06-04', i)] = { flow: i < 3 ? 'medium' : 'light' };
  // Nothing logged after 2026-06-09: today sits four days past the episode's end.

  const r = api.analyze(days, 'track', null);
  assert.notEqual(r.phase, 'menstrual', 'no bleed episode covers today, so the ordinary cycleDay<=periodLength test decides');
});

test('analyze V150: mid-cycle spotting does NOT claim the menstrual phase — the override is keyed on the CLASSIFIED episode, not on days[t].flow', () => {
  api.setToday('2026-06-18');
  const days = fourDayPeriodHistory();
  for (let i = 0; i < 4; i++) days[api.addISO('2026-06-04', i)] = { flow: i < 2 ? 'medium' : 'light' };
  days['2026-06-18'] = { flow: 'spotting' };   // day 15 — nowhere near her period

  const r = api.analyze(days, 'track', null);
  const todayEp = r.bleedEpisodes.find(e => e.start <= '2026-06-18' && e.end >= '2026-06-18');
  assert.equal(todayEp.classification, 'spotting', 'fixture guard: this must classify as spotting, or the vector is testing the wrong thing');
  assert.notEqual(r.phase, 'menstrual');
});

// V151-V157 (added 2026-08-30): painPatternNote. Before this block `days[iso].pain` was collected,
// sanitized and stored but never analyzed — engine.js touched it only in hasData and sanitizeEntry.
// See engine.js's painPatternNote comment for the constants' provenance (one analogy, two unsourced
// judgment calls, all three labelled) and for why contraception is deliberately NOT a suppressor.

// Four 4-day periods, 28 days apart -> three completed cycles, the minimum this note accepts.
function painCycleHistory() {
  const days = {};
  ['2026-03-02', '2026-03-30', '2026-04-27', '2026-05-25'].forEach(start => {
    for (let i = 0; i < 4; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  });
  return days;
}
// Adds a qualifying pain entry (severity>=2) on `offset` days from each of the first three starts.
function addPain(days, offset, extra = {}) {
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    const iso = api.addISO(start, offset);
    days[iso] = { ...(days[iso] || {}), pain: { severity: 2, ...extra } };
  });
  return days;
}

test('analyze V151: moderate pain recurring on bleed days across 3 cycles reads as cyclic-with-menses', () => {
  api.setToday('2026-06-20');
  const days = addPain(painCycleHistory(), 1); // day 2 of each period — inside the bleed window

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote, 'a structured pain log recurring across three cycles must produce a read');
  assert.equal(r.painPatternNote.timing, 'cyclic-with-menses');
  assert.equal(r.painPatternNote.cycles, 3);
});

test('analyze V152: the same pain scattered away from bleeding reads as non-cyclic, not cyclic', () => {
  api.setToday('2026-06-20');
  const days = addPain(painCycleHistory(), 14); // mid-cycle, well clear of every bleed window

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote);
  assert.equal(r.painPatternNote.timing, 'non-cyclic');
});

test('analyze V153: MILD pain (severity 1) is below the floor and produces silence, not a cyclic read — this is what keeps the note off ordinary cramps', () => {
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 1 } };
  });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.painPatternNote, null, 'severity 1 is below PAIN_PATTERN_MIN_SEVERITY, so no day qualifies');
});

test('analyze V154: a pain entry with NO severity recorded is skipped rather than treated as mild', () => {
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { side: 'left' } };
  });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.painPatternNote, null, 'absent severity is not evidence of intensity either way');
});

test('analyze V155: only TWO cycles of qualifying pain is below the recurrence bar -> silence', () => {
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 3 } };
  });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.painPatternNote, null, 'two qualifying cycles must not fire a note that requires three');
});

test('analyze V156: a consistently one-sided pain log reports unilateral laterality and names the side', () => {
  api.setToday('2026-06-20');
  const days = addPain(painCycleHistory(), 1, { side: 'right' });

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote);
  assert.equal(r.painPatternNote.laterality, 'unilateral');
  assert.equal(r.painPatternNote.side, 'right');
});

test('analyze V157: adolescent (developmentallyNormal) users are NO LONGER suppressed (redesigned 2026-09-06, task 11) — the old suppression encoded exactly the under-detection mechanism the adolescent literature identifies as the cause of endometriosis diagnostic delay', () => {
  api.setToday('2026-06-20');
  const days = addPain(painCycleHistory(), 1);

  const r = api.analyze(days, 'track', 'new');
  assert.equal(r.developmentallyNormal, true, 'fixture guard: this vector is meaningless unless developmentallyNormal is actually on');
  assert.ok(r.painPatternNote, 'a moderate-or-worse pain pattern recurring across 3 cycles must fire for adolescents too, same as any other user');
  assert.equal(r.painPatternNote.timing, 'cyclic-with-menses');
  assert.equal(r.painPatternNote.flags.intensity, true);
});

// V163-V168 (added 2026-09-06, task 11): the discriminator-based OR-path: self-reported intensity alone is not a
// reliable gate, so painPatternNote can now fire on worsening / lingering / unilateral pain even
// when severity never reaches the old "moderate" floor.

test('analyze V163: MILD pain (severity 1) with NO discriminator present stays silent — this is what keeps the note off ordinary minimized cramps even without an intensity floor on inclusion', () => {
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 1 } };
  });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.painPatternNote, null, 'mild, non-worsening, non-lingering, non-unilateral, unrecurring-intensity pain must still be silence');
});

// ⚠️ V164 asserted the OPPOSITE of this from 2026-09-06 to 2026-09-07 ("unilateral laterality must
// be able to fire the note on its own"). It was rewritten, not deleted, because the fixture is the
// same and only the expected outcome moved — see the 🔴 block at the fire condition in engine.js.
// The short version: laterality dominance is inert against a zero comparison bucket, so
// `left >= 1.3 * max(right, center)` is `left > 0` for any woman who consistently reports one side,
// and mild one-sided cramps on the first days of a period are ordinary primary dysmenorrhoea. This
// note lights clinicalCoOccurrence's `pain` axis, and two axes arm a lock-screen PUSH, so the cost
// of the false positive was three unprompted "see a clinician" pings, not a card she can ignore.
test('analyze V164: MILD pain (severity 1) that is consistently UNILATERAL does NOT fire on its own — unilateral qualifies a note, it cannot trigger one', () => {
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 1, side: 'left' } };
  });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.painPatternNote, null,
    'one-sided mild cramps with no intensity, worsening or lingering must be silence — this is benign primary dysmenorrhoea and it lights the co-occurrence pain axis');
});

test('analyze V164b: unilateral still STRENGTHENS a note that fired for another reason — the flag stays load-bearing for the copy', () => {
  // Same lingering fixture as V165, plus a consistent side. The note must fire (on `lingering`) and
  // must still carry laterality/side/flags.unilateral, because Insights and buildDoctorQuestions
  // both read them. Removing unilateral from the OR must not make it decorative again.
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 1, side: 'left' } };
    days[api.addISO(start, 4)] = { ...(days[api.addISO(start, 4)] || {}), pain: { severity: 1, side: 'left' } };
  });

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote, 'lingering must still fire with a side recorded');
  assert.equal(r.painPatternNote.flags.lingering, true, 'fixture guard: this is the path it fired on');
  assert.equal(r.painPatternNote.flags.intensity, false, 'fixture guard: not the intensity path');
  assert.equal(r.painPatternNote.laterality, 'unilateral');
  assert.equal(r.painPatternNote.side, 'left');
  assert.equal(r.painPatternNote.flags.unilateral, true);
});

test('analyze V165: MILD pain that LINGERS past the end of menses across 2+ cycles fires the note', () => {
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  // Periods run 4 days (offsets 0-3); log mild pain on day 1 (inside menses, keeps timing cyclic)
  // AND on day 1 past the period's end (lingering window) for every cycle.
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 1 } };
    days[api.addISO(start, 4)] = { ...(days[api.addISO(start, 4)] || {}), pain: { severity: 1 } };
  });

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote, 'lingering pain recurring across cycles must fire the note even at mild severity');
  assert.equal(r.painPatternNote.flags.intensity, false, 'fixture guard: must not be riding on the intensity path');
  assert.equal(r.painPatternNote.flags.lingering, true);
});

test('analyze V166: MILD-STARTING pain that WORSENS across cycles fires the note via the worsening discriminator', () => {
  api.setToday('2026-06-20');
  // 4 periods -> 3 completed (bounded) cycles carrying a pain sample; adding a 5th start gives 4
  // completed cycles so the early/late split has real cycles on both sides.
  const days = painCycleHistory();
  ['2026-06-22'].forEach(start => { for (let i = 0; i < 4; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' }; });
  const severityByStart = { '2026-03-02': 1, '2026-03-30': 1, '2026-04-27': 2, '2026-05-25': 3 };
  Object.entries(severityByStart).forEach(([start, sev]) => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: sev } };
  });

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote, 'a rising severity trend across cycles must fire the note');
  assert.equal(r.painPatternNote.flags.worsening, true);
});

test('analyze V167: flags object always carries all six keys, with the correct true/false values', () => {
  // Fixture changed 2026-09-07 alongside V164: the old one was unilateral-ONLY, which no longer
  // fires at all, so it could no longer demonstrate the flags shape. Lingering + a consistent side
  // exercises the same claim — every key present, exactly two of them true — on a note that fires.
  api.setToday('2026-06-20');
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    days[api.addISO(start, 1)] = { ...days[api.addISO(start, 1)], pain: { severity: 1, side: 'right' } };
    days[api.addISO(start, 4)] = { ...(days[api.addISO(start, 4)] || {}), pain: { severity: 1, side: 'right' } };
  });

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote);
  assert.deepEqual(r.painPatternNote.flags, { intensity: false, worsening: false, lingering: true, unilateral: true,
    reliefFailed: false, dailyLifeImpact: false }); // last two added 2026-09-24 (V225-V229)
});

test('analyze V168: a straightforwardly-reported moderate-or-worse pattern still fires via the intensity path unchanged (negative control for the redesign — the OR is additive, not a replacement)', () => {
  api.setToday('2026-06-20');
  const days = addPain(painCycleHistory(), 1); // severity 2, 3 cycles, as V151

  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote);
  assert.equal(r.painPatternNote.flags.intensity, true);
});

// V158-V162 (added 2026-08-30): clinicalCoOccurrence. This does NOT compute a probability or rank
// hypotheses — it reports that several INDEPENDENT single-axis notes have each recurred. See
// engine.js's block comment for why the expert networks are deliberately not reused here (their
// priors assume a woman who already sought care, and pelvicPain has no "nothing wrong" outcome).

// Pain on bleed days across 3 cycles (trips painPatternNote), optionally with a PBAC tally heavy
// enough to trip pbacMenorrhagiaSignal on the most recent period.
function coOccurrenceDays({ heavyBleed = false } = {}) {
  const days = {};
  ['2026-03-02', '2026-03-30', '2026-04-27', '2026-05-25'].forEach(start => {
    for (let i = 0; i < 4; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  });
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    const iso = api.addISO(start, 1);
    days[iso] = { ...days[iso], pain: { severity: 2 } };
  });
  if (heavyBleed) {
    // >=100 PBAC points over the last episode: 5 soaked pads (20 each) clears it on its own.
    for (let i = 0; i < 4; i++) {
      const iso = api.addISO('2026-05-25', i);
      days[iso] = { ...days[iso], pbac: { pads: { light: 0, moderate: 0, soaked: 5 } } };
    }
  }
  return days;
}

test('analyze V158: two independent axes recurring (pain + measured heavy bleeding) produce a co-occurrence read', () => {
  api.setToday('2026-06-20');
  const r = api.analyze(coOccurrenceDays({ heavyBleed: true }), 'track', null);
  assert.ok(r.painPatternNote, 'fixture guard: the pain axis must actually be on');
  assert.ok(r.pbacMenorrhagiaSignal, 'fixture guard: the bleed-volume axis must actually be on');
  assert.ok(r.clinicalCoOccurrence, 'two independent axes is the whole trigger condition');
  assert.equal(r.clinicalCoOccurrence.count, 2);
  assert.deepEqual(r.clinicalCoOccurrence.axes, ['pain', 'bleedVolume']);
});

test('analyze V159: ONE axis alone is not a co-occurrence, however strong it is', () => {
  api.setToday('2026-06-20');
  const r = api.analyze(coOccurrenceDays({ heavyBleed: false }), 'track', null);
  assert.ok(r.painPatternNote, 'fixture guard: the single axis is on');
  assert.equal(r.clinicalCoOccurrence, null);
});

test('analyze V160: a user with NO notes at all gets null, not an empty-axes object', () => {
  api.setToday('2026-06-20');
  const days = {};
  ['2026-03-02', '2026-03-30', '2026-04-27', '2026-05-25'].forEach(start => {
    for (let i = 0; i < 4; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  });
  const r = api.analyze(days, 'track', null);
  assert.equal(r.clinicalCoOccurrence, null);
});

test('analyze V161: LIFE-STAGE signals do not count as an axis — pain + non-cyclic hot flashes is ONE axis, not two', () => {
  api.setToday('2026-06-20');
  const days = coOccurrenceDays();
  // Hot flashes scattered across every phase of several cycles -> hotFlashNote fires. It must NOT
  // push the pain-only user over the line: a woman in the menopausal transition legitimately has
  // several things at once, all explained by one ordinary process.
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    [3, 9, 15, 21].forEach(off => {
      const iso = api.addISO(start, off);
      days[iso] = { ...(days[iso] || {}), symptoms: ['hot_flash'] };
    });
  });
  const r = api.analyze(days, 'track', null, true);
  assert.ok(r.hotFlashNote, 'fixture guard: the life-stage signal must actually be on, or this proves nothing');
  assert.ok(r.painPatternNote, 'fixture guard: the one real axis is on');
  assert.equal(r.clinicalCoOccurrence, null,
    'a life-stage signal must never be the second axis — that would alert every perimenopausal user');
});

test('analyze V162: the axes list never contains a life-stage signal, even when several fire', () => {
  api.setToday('2026-06-20');
  const days = coOccurrenceDays({ heavyBleed: true });
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    [3, 9, 15, 21].forEach(off => {
      const iso = api.addISO(start, off);
      days[iso] = { ...(days[iso] || {}), symptoms: ['hot_flash'] };
    });
  });
  const r = api.analyze(days, 'track', null, true);
  assert.ok(r.clinicalCoOccurrence, 'fixture guard: the two real axes still fire');
  assert.ok(!r.clinicalCoOccurrence.axes.includes('hotFlash'));
  assert.ok(!r.clinicalCoOccurrence.axes.some(x => /perimenopause/i.test(x)));
  assert.equal(r.clinicalCoOccurrence.count, 2, 'the life-stage signals must not inflate the count');
});

// V163-V167 (added 2026-08-30, audit item B4): pregnancySignalWithIud. The app already knows
// whether a device is in place, so it asks nothing — this is the flag the expert questionnaire's
// IudPresent node was putting to the user. See engine.js for the literature and, in particular,
// for why the direction of the claim must not be inverted.

test('analyze V166: pregnancySignalWithIud fires when a calendar-only pregnancy signal lands with a copper IUD in place', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34));
  const r = api.analyze(d, 'track', null, false, null, null,
    { method: 'copperIud', since: '2025-01-01', stoppedAt: null });
  assert.equal(r.unusuallyLongCycle, true, 'fixture guard: the underlying pregnancy signal must be on');
  assert.equal(r.pregnancySignalWithIud, true);
});

test('analyze V167: a hormonal LARC cannot escalate today, because the underlying pregnancy signal is itself suppressed — the gap, pinned', () => {
  // The rule in engine.js names `larc` as well as `copperIud`, and that rule is right: the
  // mechanism is the device's effect on implantation site, not hormones. This vector exists
  // because the branch is nonetheless UNREACHABLE, and the reason is worth pinning rather than
  // deleting the branch: under hormonal suppression `contraception` is true, which suppresses
  // unusuallyLongCycle and skips thermal-shift detection — both correctly, since an LNG-IUS
  // legitimately causes long or absent cycles.
  //
  // The consequence, stated plainly so it is not mistaken for a passing test: a hormonal-IUD user
  // has NO pregnancy detection in this app at all. Fixing that is upstream of pregnancySignalWithIud
  // and is not attempted here. If a future change makes any pregnancy signal reachable under
  // hormonal suppression, THIS VECTOR SHOULD START FAILING — that is the point of it.
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34));
  const r = api.analyze(d, 'track', null, false, null, null,
    { method: 'larc', since: '2025-01-01', stoppedAt: null });
  assert.equal(r.contraception, true, 'a hormonal LARC suppresses, which is what mutes the signals below');
  assert.equal(r.unusuallyLongCycle, false, 'the calendar signal is muted by design on a hormonal method');
  assert.equal(r.possiblePregnancy, false, 'and the BBT path never runs, so there is no signal to escalate');
  assert.equal(r.pregnancySignalWithIud, false, 'therefore the escalation cannot fire — not because the rule excludes larc');
});

test('analyze V163: the same signal with NO contraception on file does not escalate', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34));
  const r = api.analyze(d, 'track', null);
  assert.equal(r.unusuallyLongCycle, true, 'fixture guard: same underlying signal');
  assert.equal(r.pregnancySignalWithIud, false);
});

test('analyze V164: the pill does not escalate — but note WHY, because the obvious reading of this vector is wrong', () => {
  // This looked like a test of the larc/copperIud whitelist and is not. Caught by negative
  // control: removing the method check entirely leaves this vector passing, because a pill is
  // hormonal, so `contraception` is true and the underlying signal is suppressed before the
  // method is ever consulted.
  //
  // The consequence is worth stating rather than hiding: EVERY non-copper method in this app is
  // hormonal, and hormonal suppression mutes both pregnancy signals — so in practice
  // `pregnancySignalWithIud` can only ever fire for `copperIud`. The whitelist naming `larc` is
  // correct as a RULE (see engine.js) but is not currently distinguishable from "copper IUD only"
  // by any input this engine accepts. V167 pins the same gap from the larc side.
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 34));
  const r = api.analyze(d, 'track', null, false, null, null,
    { method: 'shortActing', since: '2025-01-01', stoppedAt: null });
  assert.equal(r.contraception, true, 'the pill suppresses — this, not the whitelist, is what stops the escalation');
  assert.equal(r.unusuallyLongCycle, false, 'so there is no signal to escalate in the first place');
  assert.equal(r.pregnancySignalWithIud, false);
});

test('analyze V165: an IUD with no pregnancy signal at all does not escalate — the device alone is never the trigger', () => {
  const s0 = '2025-11-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const d = pwStarts([s0, s1, s2]);
  api.setToday(api.addISO(s2, 10)); // ordinary cycle day, nothing unusual
  const r = api.analyze(d, 'track', null, false, null, null,
    { method: 'copperIud', since: '2025-01-01', stoppedAt: null });
  assert.equal(r.unusuallyLongCycle, false, 'fixture guard: no pregnancy signal');
  assert.equal(r.pregnancySignalWithIud, false,
    'having an IUD is not itself news — an alert here would frighten every device user for nothing');
});

// V168-V171 (added 2026-08-30, audit item C3): dischargeContext — the discharge-character field's
// only read. ENRICHMENT on vaginalSymptomNote, never a precondition and never a new detector: a
// standalone "recurring fishy odour" signal has no validated single-user threshold (unlike PBAC's
// published >=100), so inventing a recurrence bar would dress a guess as a finding.

test('analyze V168: a fishy odour logged alongside the symptom is reported as context', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(1).forEach(s => {
    logSym(d, api.addISO(s, -3), 'vaginal_itching');
    logSym(d, api.addISO(s, -2), 'vaginal_itching');
  });
  const iso = api.addISO(P_VAG[1], -3);
  d[iso] = { ...d[iso], discharge: { odor: 'fishy' } };
  const r = api.analyze(d, 'track', null);
  assert.ok(r.vaginalSymptomNote, 'fixture guard: the note itself must fire');
  assert.equal(r.vaginalSymptomNote.dischargeContext, 'odor:fishy');
});

test('analyze V169: odour outranks consistency when both are logged — it is the more informative one', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(1).forEach(s => {
    logSym(d, api.addISO(s, -3), 'vaginal_itching');
    logSym(d, api.addISO(s, -2), 'vaginal_itching');
  });
  const iso = api.addISO(P_VAG[1], -3);
  d[iso] = { ...d[iso], discharge: { odor: 'fishy', consistency: 'thin_gray' } };
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote.dischargeContext, 'odor:fishy',
    'a smell is the strongest discriminator available without a laboratory');
});

test('analyze V170: "normal"/"none" answers are NOT reported as context — they are real information for her, but add nothing to a doctor-facing note', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(1).forEach(s => {
    logSym(d, api.addISO(s, -3), 'vaginal_itching');
    logSym(d, api.addISO(s, -2), 'vaginal_itching');
  });
  const iso = api.addISO(P_VAG[1], -3);
  d[iso] = { ...d[iso], discharge: { odor: 'none', consistency: 'normal' } };
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote.dischargeContext, null);
});

test('analyze V171: discharge logged on a day with NO vaginal symptom contributes no context — it enriches the note, it does not manufacture one', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_VAG);
  P_VAG.slice(1).forEach(s => {
    logSym(d, api.addISO(s, -3), 'vaginal_itching');
    logSym(d, api.addISO(s, -2), 'vaginal_itching');
  });
  const unrelated = api.addISO(P_VAG[1], 10); // mid-cycle, no symptom logged here
  d[unrelated] = { ...(d[unrelated] || {}), discharge: { odor: 'fishy' } };
  const r = api.analyze(d, 'track', null);
  assert.equal(r.vaginalSymptomNote.dischargeContext, null,
    'the pairing with a logged symptom is what makes this worth reporting');
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// V172–V176: POSTPARTUM_GRADUATE_DAYS is skipped while breastfeeding (2026-09-05, task 7).
//
// The 365-day ceiling could ONLY ever bind for a woman with zero logged postpartum starts — the
// cycle-count path graduates everyone else — so for a still-breastfeeding user it fired precisely
// when she genuinely had not menstruated. At day 366 the app resumed predicting from PRE-PREGNANCY
// data and re-armed every period/PMS/ovulation alert.

// Pre-pregnancy history + a delivery date, and nothing logged since. `starts` therefore holds only
// the three old cycles, which is exactly what the app would otherwise predict from.
function postpartumSilent() {
  return pwStarts(['2025-09-01', '2025-09-29', '2025-10-27']);
}

test('analyze V172: still breastfeeding at day 366 — postpartum suspension HOLDS (was the bug)', () => {
  const d = postpartumSilent();
  api.setToday('2027-01-02'); // 366 days after delivery
  const r = api.analyze(d, 'track', null, false, { since: '2026-01-01', breastfeeding: true });
  assert.equal(r.postpartumActive, true,
    'a woman in ongoing lactational amenorrhoea must not be graduated by a calendar day');
  assert.equal(r.predictionsSuspended, true,
    'predictionsSuspended is what Calendar/feed/notifications gate on — the alerts must stay off');
});

test('analyze V173: still breastfeeding at day 364 — unchanged from before the fix', () => {
  const d = postpartumSilent();
  api.setToday('2026-12-31'); // 364 days
  const r = api.analyze(d, 'track', null, false, { since: '2026-01-01', breastfeeding: true });
  assert.equal(r.postpartumActive, true);
});

test('analyze V174: NOT breastfeeding at day 366 — the safety net still fires', () => {
  // The cohort the ceiling was actually written for: someone who stopped breastfeeding and simply
  // does not log. Deliberately unchanged, so this is a narrowing of the rule, not a removal.
  const d = postpartumSilent();
  api.setToday('2027-01-02');
  const r = api.analyze(d, 'track', null, false, { since: '2026-01-01', breastfeeding: false });
  assert.equal(r.postpartumActive, false, 'a rarely-logging non-breastfeeding user still graduates');
});

test('analyze V175: NOT breastfeeding at day 364 — still suspended, so the boundary is intact', () => {
  const d = postpartumSilent();
  api.setToday('2026-12-31');
  const r = api.analyze(d, 'track', null, false, { since: '2026-01-01', breastfeeding: false });
  assert.equal(r.postpartumActive, true, 'the 365-day boundary itself is unmoved');
});

test('analyze V176: breastfeeding does NOT make suspension permanent — 3 real starts still graduate', () => {
  // The half that keeps the unbounded branch honest: the cycle-count path is untouched, so a
  // breastfeeding woman whose cycles DO return graduates on evidence rather than on a calendar.
  const d = pwStarts(['2025-09-01', '2025-09-29', '2025-10-27',
                      '2026-04-01', '2026-05-01', '2026-06-01']); // three real postpartum starts
  api.setToday('2026-06-20'); // only ~170 days post-delivery, so the day ceiling cannot be doing this
  const r = api.analyze(d, 'track', null, false, { since: '2026-01-01', breastfeeding: true });
  assert.equal(r.postpartumActive, false,
    'three logged postpartum starts graduate her regardless of the breastfeeding flag');
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// V177–V182: symptomPatterns' three demonstrated defects (2026-09-05, task 6).
//
// Each vector reproduces a case that was MEASURED as wrong before the rewrite, not a case invented
// to fit it. Downstream of all three: the DRSP auto-enable, the phase-symptom push notification,
// the Insights symptom card and hotFlashNote's POI branch.

// A user who logs `sym` on `premDays` days before each onset and `baseDays` days mid-cycle, every
// cycle, plus one earlier period so the FIRST interval's premenstrual window is observable where
// the test wants it to be.
//
// `baseObserveDays` (added 2026-09-05 with the observed-days denominator) seeds mid-cycle days she
// OPENED THE APP on without logging this symptom — a plain BBT reading. Before the denominator
// change these fixtures needed none, because an unlogged mid-cycle day was silently scored as a
// confirmed absence. It no longer is, and that is the whole point: "this symptom is premenstrual"
// is a COMPARISON, so a fixture that never observes the baseline cannot support it and now
// correctly returns 'insufficient'. Seeding the observation is not making the test pass — it is
// making the fixture describe a user the claim is actually true of.
function cyclicSymptom(starts, sym, premDays, baseDays, baseObserveDays = 6) {
  const d = pwStarts(starts);
  starts.forEach((s, i) => {
    if (i > 0) for (let k = 1; k <= premDays; k++) logSym(d, api.addISO(s, -k - 1), sym);
    for (let k = 0; k < baseDays; k++) logSym(d, api.addISO(s, 10 + k), sym);
    // present mid-cycle, symptom absent — the days that make a baseline density meaningful
    for (let k = baseDays; k < baseObserveDays; k++) {
      const iso = api.addISO(s, 10 + k);
      d[iso] = { ...(d[iso] || {}), bbt: 36.4 };
    }
  });
  return d;
}

test('analyze V177: one unrepresentative cycle no longer vetoes a strong premenstrual pattern', () => {
  // THE headline defect (pass 2). Under unanimity — `premDominant.length === present.length` — a
  // single failing cycle killed the verdict and more evidence could never overcome it: 8 cycles
  // with 7 passing at 5.78x dominance still returned null. The classifier got WORSE as cycles were
  // added, because each was another chance to veto.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23','2025-05-21'];
  const d = cyclicSymptom(S, 'bloating', 4, 0);
  // One deliberately unrepresentative cycle: nothing premenstrual, one mid-cycle hit.
  ['2025-03-20','2025-03-21','2025-03-22','2025-03-23'].forEach(x => { if (d[x]) d[x].symptoms = []; });
  logSym(d, '2025-03-06', 'bloating');
  api.setToday('2025-06-10');
  const r = api.analyze(d, 'track', null);
  const p = r.symptomPatterns.find(x => x.id === 'bloating');
  assert.ok(p, 'a verdict must be reachable at all');
  assert.equal(p.pattern, 'premenstrual', 'one off cycle must not veto five strong ones');
});

test('analyze V178: the first cycle\'s unobservable premenstrual window is not scored as a zero', () => {
  // Pass 2's structural artifact. premWindowFor returns the window BEFORE the onset, so for the
  // FIRST logged period it predates all data — yet its days were still added to the premenstrual
  // denominator, diluting the pooled density with a window the app could never have observed.
  //
  // This fixture is built to DISCRIMINATE, and it has now been rebuilt TWICE for that reason. The
  // first version passed with the guard removed (pooling alone absorbed the dilution); the second
  // stopped discriminating when the denominator changed from window-length to observed-days, since
  // the artifact's contribution changed size. Both times the negative control caught it, which is
  // the argument for running one on every guard rather than trusting the fixture's intent.
  //
  //   guard on  -> premObserved 8,  premMean 0.500 vs baseMean 0.333, ratio 1.50 -> 'insufficient'
  //   guard off -> premObserved 10, premMean 0.400 vs baseMean 0.333, ratio 1.20 -> 'recurring'
  //
  // and 'recurring' is the label meaning "not cycle-linked". The unobservable window does not merely
  // weaken the verdict, it inverts it. (Guard-on read 'premenstrual' until 2026-11-23, when that
  // claim started needing 2x — V269; 1.5x is now "not enough to tell yet", which still discriminates.)
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26'];
  const d = pwStarts(S);
  S.forEach((s, i) => {
    if (i > 0) for (let k = 1; k <= 2; k++) logSym(d, api.addISO(s, -k - 1), 'bloating');
    for (let k = 0; k < 2; k++) logSym(d, api.addISO(s, 10 + k), 'bloating');
    // present mid-cycle without the symptom — what makes the baseline density real
    for (let k = 2; k < 6; k++) {
      const iso = api.addISO(s, 10 + k);
      d[iso] = { ...(d[iso] || {}), bbt: 36.4 };
    }
  });
  api.setToday('2025-04-12');
  const r = api.analyze(d, 'track', null);
  const p = r.symptomPatterns.find(x => x.id === 'bloating');
  assert.ok(p, 'a verdict must exist');
  assert.equal(p.pattern, 'insufficient',
    'a window that predates all logged data must not be scored as an observed zero');
  assert.equal(p.premObserved, 8,
    'the unobservable window contributes NO observed days, not zero-hit ones');
});

test('analyze V179: the observable BASELINE of an unobservable-premenstrual cycle still counts', () => {
  // The correction to V178's own fix. The first attempt skipped the whole interval, which threw
  // away real mid-cycle evidence — caught by V24/V51/V51b/V161, whose hot flashes live exactly
  // there. Only the premenstrual half is unobservable.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26'];
  const d = pwStarts(S);
  ['2025-01-13','2025-01-15'].forEach(x => logSym(d, x, 'hot_flash')); // interval 0's baseline only
  ['2025-02-10','2025-02-12'].forEach(x => logSym(d, x, 'hot_flash')); // interval 1's baseline
  api.setToday('2025-04-12');
  const r = api.analyze(d, 'track', null);
  assert.equal(r.hotFlashNote, 'general',
    'hot flashes seen mid-cycle in the first cycle are real data and must still reach hotFlashNote');
});

test('analyze V180: a 3.47x premenstrual symptom is no longer labelled "not cycle-linked"', () => {
  // Pass 7 §3, measured: 6 prem days + 2 base days per cycle scored baseMean 0.154 -> cleared
  // `baseMean > 0.12` -> 'recurring', whose own comment reads "frequent in both windows -> not
  // cycle-linked", at 3.47x premenstrual density. That threshold was not choosing between a right
  // answer and a wrong one; it was choosing between silence and an actively wrong label.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23'];
  const d = cyclicSymptom(S, 'bloating', 6, 2);
  api.setToday('2025-05-10');
  const r = api.analyze(d, 'track', null);
  const p = r.symptomPatterns.find(x => x.id === 'bloating');
  assert.ok(p, 'this user has a pattern and should hear about it');
  assert.equal(p.pattern, 'premenstrual', 'strongly premenstrual must not read as not-cycle-linked');
  assert.ok(p.premMean >= 1.3 * p.baseMean, 'and the reported means must support the verdict');
});

test('analyze V181: "recurring" now means genuinely frequent in BOTH windows', () => {
  // The other half of V180: the label has to keep being reachable when it is actually true, or the
  // fix would just be "delete the branch". Equal density in both windows is exactly not-cycle-linked.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23'];
  const d = cyclicSymptom(S, 'headache', 4, 5);
  api.setToday('2025-05-10');
  const r = api.analyze(d, 'track', null);
  const p = r.symptomPatterns.find(x => x.id === 'headache');
  assert.ok(p && p.pattern === 'recurring', 'similar density in both windows is "recurring"');
  assert.ok(p.premMean < 1.3 * p.baseMean, 'and it must not be premenstrually dominant');
});

test('analyze V182: thin evidence yields SILENCE, not a label', () => {
  // The genuine "insufficient evidence" state, distinct from "not cycle-linked" — pass 7's closing
  // requirement, and the maintainers' conservative call. A symptom seen once premenstrually and once
  // mid-cycle is neither dominant nor frequent; the honest answer is nothing, because these
  // verdicts drive a DRSP prompt and a lock-screen push.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26'];
  const d = pwStarts(S);
  logSym(d, '2025-02-24', 'nausea');  // one premenstrual day
  logSym(d, '2025-03-08', 'nausea');  // one mid-cycle day
  api.setToday('2025-04-12');
  const r = api.analyze(d, 'track', null);
  assert.equal(r.symptomPatterns.find(x => x.id === 'nausea'), undefined,
    'two isolated logs are not a pattern in either direction');
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// V183–V188: the adherence denominator and the explicit insufficient-evidence state
// (2026-09-05, product decision — task 6 continued). The three defects were fixed earlier; this is
// the sampling confound underneath them, which no threshold could have fixed.

test('analyze V183: a symptom present on EVERY logged day is not "premenstrual" (the confound)', () => {
  // The worked example. She logs 8 of 9 premenstrual days and 3 of 13 baseline days — the shape of
  // any woman who opens a period tracker mainly when she is bleeding — and reports the symptom on
  // every single day she logged. Under window-length denominators that scored prem 0.89 vs base
  // 0.23: a 3.9x "dominance" manufactured entirely from when she opened the app. Under observed
  // days it is 1.0 vs 1.0, which is the truth: no information about cyclicity at all.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26'];
  const d = pwStarts(S);
  S.forEach((s, i) => {
    if (i > 0) for (let k = 1; k <= 8; k++) logSym(d, api.addISO(s, -k), 'bloating');
    for (let k = 0; k < 3; k++) logSym(d, api.addISO(s, 10 + k), 'bloating');
  });
  api.setToday('2025-04-12');
  const p = api.analyze(d, 'track', null).symptomPatterns.find(x => x.id === 'bloating');
  assert.ok(p, 'still reported');
  assert.notEqual(p.pattern, 'premenstrual',
    'equal density on every observed day is not premenstrual dominance, whatever the window widths');
});

test('analyze V184: hotFlashNote needs a POSITIVE non-cyclic finding, not the absence of a positive one', () => {
  // The consumer bug the third state exposed, and the reason this change is not just a relabel.
  // `!hfPremenstrual` conflated "measured, not cycle-linked" with "cannot tell" — and the second is
  // the common case. This user has textbook premenstrual hot flashes and no mid-cycle logging, so
  // she scores 'insufficient'; under the old test she would now be told she may be perimenopausal.
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-01','2025-01-29','2025-02-26'].forEach(s => {
    logSym(d, api.addISO(s, -3), 'hot_flash'); logSym(d, api.addISO(s, -2), 'hot_flash');
  });
  const r = api.analyze(d, 'track', null);
  assert.equal(r.symptomPatterns.find(x => x.id === 'hot_flash').pattern, 'insufficient');
  assert.equal(r.hotFlashNote, null);
  assert.equal(r.perimenopauseEarlySignal, false,
    'and it must not leak through nonCyclicHotFlashPattern into the STRAW+10 signal either');
});

test('analyze V185: insufficient carries WHY, so the card can say what would change the answer', () => {
  api.setToday('2025-04-12');
  const d = pwStarts(P_HF);
  ['2025-01-01','2025-01-29','2025-02-26'].forEach(s => { logSym(d, api.addISO(s, -3), 'hot_flash'); });
  const p = api.analyze(d, 'track', null).symptomPatterns.find(x => x.id === 'hot_flash');
  assert.equal(p.pattern, 'insufficient');
  assert.equal(p.baseObserved, 0, 'the missing side of the comparison is nameable');
  assert.ok(p.cycles >= 2, 'and she still gets told how many cycles it has appeared in');
  assert.equal(p.premMean, null, 'a density with no denominator is null, never 0');
});

test('analyze V186: one observed baseline day cannot carry a 100% baseline density', () => {
  // The small-denominator hazard the observed-days denominator introduces and has to pay for.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26'];
  const d = pwStarts(S);
  S.forEach((s, i) => {
    if (i > 0) for (let k = 1; k <= 3; k++) logSym(d, api.addISO(s, -k - 1), 'bloating');
  });
  logSym(d, '2025-02-08', 'bloating'); // exactly ONE mid-cycle observation, in one cycle
  api.setToday('2025-04-12');
  const p = api.analyze(d, 'track', null).symptomPatterns.find(x => x.id === 'bloating');
  assert.equal(p.pattern, 'insufficient', 'below MIN_OBSERVED the density is noise, not a baseline');
});

test('analyze V187: a genuine premenstrual pattern still gets its verdict', () => {
  // The change must not be "conservative" to the point of never saying anything. A woman who logs
  // mid-cycle AND reports the symptom mostly premenstrually gets the verdict she should.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23'];
  const d = cyclicSymptom(S, 'bloating', 4, 1, 8);
  api.setToday('2025-05-10');
  const p = api.analyze(d, 'track', null).symptomPatterns.find(x => x.id === 'bloating');
  assert.equal(p.pattern, 'premenstrual');
  assert.ok(p.premMean >= 1.3 * p.baseMean);
  assert.ok(p.baseObserved >= 2, 'and it rests on real baseline observation, not on its absence');
});

test('analyze V188: insufficient never outranks a real verdict in the sorted list', () => {
  // profileControls.topSymptomIds slices the head off this array to pick fast-log chips. An
  // insufficient entry sorting above a real one would promote a chip on the strength of a verdict
  // that explicitly declines to make a claim.
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23'];
  const d = cyclicSymptom(S, 'bloating', 4, 1, 8);
  ['2025-02-24','2025-03-24'].forEach(x => logSym(d, x, 'nausea')); // premenstrual only, no baseline
  api.setToday('2025-05-10');
  const list = api.analyze(d, 'track', null).symptomPatterns;
  const ranks = list.map(p => p.pattern === 'insufficient' ? 1 : 0);
  assert.deepEqual(ranks, [...ranks].sort(), 'every real verdict must precede every insufficient one');
});

// V189-V192: skip-aware interval filter (2026-09-06, item 16). An interval near an integer multiple (2x, 3x) of
// her own median interval is almost certainly one or more unlogged starts, not one genuine long
// cycle — it must be excluded from maxCycle/variability/cycleLength (stats only), never from
// rawIntervals/cycleHistory (raw display) or the single-cycle prediction anchor.
test('analyze V189: a genuine skipped-log interval (~2x median) is excluded from maxCycle, not from cycleHistory', () => {
  api.setToday('2025-07-20');
  // 4 clean 30-day intervals, then one 62-day gap (~2x the 30-day median, well inside the +-15%
  // tolerance band of 51-69) standing in for one unlogged start.
  const S = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-01','2025-07-02'];
  const a = api.analyze(pwStarts(S), 'track', null);
  assert.equal(a.maxCycle, 30, 'the 62-day skip interval must not set maxCycle');
  // Raw display (Calendar/history) must still show the true 62-day gap untouched.
  const rawLast = a.cycleHistory[a.cycleHistory.length - 1];
  assert.equal(rawLast.cycleLen, 62, 'cycleHistory (raw display) must still carry the real interval');
});

test('analyze V190: a genuinely long cycle that is NOT a multiple of her median is not excluded (over-firing guard)', () => {
  api.setToday('2025-06-20');
  // 3 clean 30-day intervals, then a 42-day cycle -- 1.4x the 30-day median, outside every k=2/3
  // tolerance band (51-69 / 81-99) -- must be read as a real long cycle, not a skip artifact.
  const S = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-13'];
  const a = api.analyze(pwStarts(S), 'track', null);
  assert.equal(a.maxCycle, 42, 'a non-multiple long cycle must still set maxCycle');
});

test('analyze V191: boundary tolerance -- inside +-15% of 2x median flags, just past it does not', () => {
  // median of the 4 clean intervals is 30; 2x target is 60; +-15% of 60 is +-9, i.e. [51,69].
  api.setToday('2025-09-01');
  const inside = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-01','2025-07-09']; // last gap = 69, boundary-inclusive
  const outside = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-01','2025-07-10']; // last gap = 70, just past it
  const aIn = api.analyze(pwStarts(inside), 'track', null);
  const aOut = api.analyze(pwStarts(outside), 'track', null);
  assert.equal(aIn.maxCycle, 30, 'a 69-day gap (exactly 2x median +15%) is flagged and excluded');
  assert.equal(aOut.maxCycle, 70, 'a 70-day gap (just past the tolerance) is a real interval and must survive');
});

test('analyze V192: mean cycle length reads the skip-filtered intervals, not the raw ones', () => {
  // Intervals [20,25,35,40,62]: spread out enough that the PRE-EXISTING iqr() outlier filter alone
  // does NOT remove 62 (q1=25, q3=40, iqr=15, upper fence 62.5 -- 62 survives it), so this fixture
  // isolates the skip filter's own contribution rather than one iqr() would have made anyway.
  // median=35, k=2 target=70, +-15%=10.5 -> [59.5,80.5]; 62 falls inside and is flagged.
  api.setToday('2025-05-10');
  let s = '2025-01-01';
  const starts = [s];
  for (const o of [20, 25, 35, 40, 62]) { s = api.addISO(s, o); starts.push(s); }
  api.setToday(api.addISO(s, 10));
  const a = api.analyze(pwStarts(starts), 'track', null);
  assert.equal(a.maxCycle, 40, 'the 62-day skip interval must not set maxCycle');
  assert.equal(a.cycleLength, 33, 'cycleLength must be computed from the skip-filtered intervals, not dragged up by the excluded 62-day gap (44 unfiltered)');
});

// V193-V195: unusuallyLongCycle anchored on the IQR-filtered max, not raw maxCycle (2026-09-06,
// item 18). A single old
// genuine-but-atypical long cycle (NOT a skip artifact — task 16's detectSkippedIntervals only
// catches intervals near an integer multiple of the median, and 45/28=1.6 is not) used to raise
// `maxCycle` permanently, delaying this signal for the majority of users who have no BBT signal
// and therefore no other pregnancy-adjacent nudge at all.
test('analyze V193: a stale one-off long cycle no longer suppresses unusuallyLongCycle (the fix)', () => {
  const s0 = '2025-01-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const s3 = api.addISO(s2, 28);
  const s4 = api.addISO(s3, 45); // one genuine old outlier -- not a skip-multiple of 28
  const s5 = api.addISO(s4, 28);
  const s6 = api.addISO(s5, 28); // current, still-open cycle
  const d = pwStarts([s0, s1, s2, s3, s4, s5, s6]);
  api.setToday(api.addISO(s6, 34)); // cycleDay 35
  const a = api.analyze(d, 'track', null);
  assert.equal(a.maxCycle, 45, 'raw maxCycle sanity check -- the outlier is real and must still show in maxCycle/history');
  assert.equal(a.cycleDay, 35);
  // Old behaviour: 35 > 45+5=50 is false -> would NOT have fired (the exact bug research pass 8 of 2026-09-04 measured).
  // Fixed behaviour: anchored on the IQR-filtered max (28, the outlier is excluded), 35 > 28+5=33 -> fires.
  assert.equal(a.unusuallyLongCycle, true, 'must fire against her recent normal pattern, not be suppressed by one stale outlier');
});

test('analyze V194: normal behaviour is unchanged with no outlier in a longer history (>=4 intervals, iqr actually runs)', () => {
  const s0 = '2025-01-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const s3 = api.addISO(s2, 28);
  const s4 = api.addISO(s3, 28);
  const s5 = api.addISO(s4, 28); // current, still-open cycle -- 5 clean 28-day intervals behind it
  const d = pwStarts([s0, s1, s2, s3, s4, s5]);
  api.setToday(api.addISO(s5, 34)); // cycleDay 35 > 28+5=33
  const a = api.analyze(d, 'track', null);
  assert.equal(a.maxCycle, 28);
  assert.equal(a.unusuallyLongCycle, true, 'with no outlier the filtered anchor equals maxCycle -- unchanged from before the fix');
  api.setToday(api.addISO(s5, 27)); // cycleDay 28, not over the buffer
  const aNo = api.analyze(d, 'track', null);
  assert.equal(aNo.unusuallyLongCycle, false, 'and it still does not false-fire for an ordinary still-open cycle');
});

test('analyze V195: boundary -- exactly filteredMax+buffer does not fire, one day past does', () => {
  const s0 = '2025-02-01';
  const s1 = api.addISO(s0, 28);
  const s2 = api.addISO(s1, 28);
  const s3 = api.addISO(s2, 28);
  const s4 = api.addISO(s3, 45); // same stale outlier, excluded by iqr() -> filtered max = 28
  const s5 = api.addISO(s4, 28);
  const s6 = api.addISO(s5, 28); // current, still-open cycle
  const d = pwStarts([s0, s1, s2, s3, s4, s5, s6]);
  api.setToday(api.addISO(s6, 32)); // cycleDay 33 == 28+5, boundary -- must NOT fire (strict >)
  const aBoundary = api.analyze(d, 'track', null);
  assert.equal(aBoundary.cycleDay, 33);
  assert.equal(aBoundary.unusuallyLongCycle, false, 'exactly at filteredMax+buffer must not fire');
  api.setToday(api.addISO(s6, 33)); // cycleDay 34, one day past
  const aPast = api.analyze(d, 'track', null);
  assert.equal(aPast.unusuallyLongCycle, true, 'one day past the boundary fires');
});

// ===========================================================================
// V196-V201 (added 2026-09-06, index task 19): varBand age-banded per FIGO 2018 (Munro et al.,
// IJGO 10.1002/ijgo.12666), via menarcheApprox -> figoVarBand() in engine.js. FIGO's normal
// cycle-VARIABILITY (longest-minus-shortest range) ceiling is <=9 days for ages 18-25, <=7 for
// 26-41, <=9 again for 42-45. Before this,
// the flat `developmentallyNormal ? 9 : 7` split gave every adult 7 regardless of age, contradicting
// FIGO for the 18-25 and 42-45 bands. menarcheApprox=null must stay byte-identical to that flat
// split (the fallback path for the overwhelmingly common case).
// All vectors reuse V43's exact fixture: intervals 24,32,25,31,26,30 -> cycleRange=8 (>7, <=9) and
// cycleLength ~28 (inside the adult [24,38] band, so the length trigger never fires) -- isolating
// the variability trigger as the only thing that can move. cycleStage=null (not 'new') so
// developmentallyNormal is false throughout, isolating figoVarBand's age math from the
// developmentallyNormal-only fallback branch. today is fixed at 2025-07-10 for every vector so the
// same menarcheApprox month always implies the same estimated age.
// ===========================================================================
const V196_STARTS = ['2025-01-01','2025-01-25','2025-02-26','2025-03-23','2025-04-23','2025-05-19','2025-06-18']; // range 8

test('analyze V196: menarcheApprox=null is byte-identical to omitting the 9th arg entirely (the varBand fallback contract)', () => {
  api.setToday('2025-07-10');
  const d = pwStarts(V196_STARTS);
  const omitted = api.analyze(d, 'track', null, false, null, null, null, null);
  const explicitNull = api.analyze(d, 'track', null, false, null, null, null, null, null);
  assert.equal(JSON.stringify(explicitNull), JSON.stringify(omitted));
  // and it must equal the pre-2026-09-06 default (flat 7 for a non-developmentallyNormal adult):
  // range 8 > 7 -> flagged. This is the same fixture V43 already pins; restated here as the
  // null-fallback half of the age-banding contract, not a new claim about V43 itself.
  assert.equal(omitted.isHighlyIrregular, true);
  assert.deepEqual(omitted.irregularityReasons, ['variability']);
});

test('analyze V197: menarcheApprox placing her in FIGO\'s 18-25 band (estimated age ~23) selects varBand=9 -- range 8 no longer flags', () => {
  api.setToday('2025-07-10');
  const d = pwStarts(V196_STARTS);
  const r = api.analyze(d, 'track', null, false, null, null, null, null, '2015-01'); // estimated age ~23.0
  assert.equal(r.developmentallyNormal, false, 'cycleStage is not new -- this is the age-banded path, not the adolescent fallback');
  assert.equal(r.isHighlyIrregular, false, 'varBand=9: range 8 <= 9, no longer flagged');
  assert.deepEqual(r.irregularityReasons, []);
});

test('analyze V198: menarcheApprox placing her in FIGO\'s 26-41 band (estimated age ~30) selects varBand=7 -- range 8 still flags', () => {
  api.setToday('2025-07-10');
  const d = pwStarts(V196_STARTS);
  const r = api.analyze(d, 'track', null, false, null, null, null, null, '2008-01'); // estimated age ~30.0
  assert.equal(r.isHighlyIrregular, true, 'varBand=7: range 8 > 7, flagged -- same number as the null default, now reached via the age band rather than the fallback');
  assert.deepEqual(r.irregularityReasons, ['variability']);
});

test('analyze V199: menarcheApprox placing her in FIGO\'s 42-45 band (estimated age ~44) selects varBand=9 -- range 8 does not flag, same as the 18-25 band', () => {
  api.setToday('2025-07-10');
  const d = pwStarts(V196_STARTS);
  const r = api.analyze(d, 'track', null, false, null, null, null, null, '1994-01'); // estimated age ~44.0
  assert.equal(r.isHighlyIrregular, false, 'varBand=9: range 8 <= 9, not flagged');
  assert.deepEqual(r.irregularityReasons, []);
});

test('analyze V200: boundary at the 25/26 estimated-age cutoff -- age<=25 gets 9, just past it gets 7', () => {
  api.setToday('2025-07-10');
  const d = pwStarts(V196_STARTS);
  const justUnder = api.analyze(d, 'track', null, false, null, null, null, null, '2013-02'); // estimated age ~24.94
  assert.equal(justUnder.isHighlyIrregular, false, 'age <=25: varBand=9, range 8 not flagged');
  const justOver = api.analyze(d, 'track', null, false, null, null, null, null, '2013-01'); // estimated age ~25.02
  assert.equal(justOver.isHighlyIrregular, true, 'age just past 25: varBand=7, range 8 flagged');
});

test('analyze V201: boundary at the 41/42 estimated-age cutoff -- age<=41 gets 7, just past it gets 9', () => {
  api.setToday('2025-07-10');
  const d = pwStarts(V196_STARTS);
  const justUnder = api.analyze(d, 'track', null, false, null, null, null, null, '1997-02'); // estimated age ~40.94
  assert.equal(justUnder.isHighlyIrregular, true, 'age <=41: varBand=7, range 8 flagged');
  const justOver = api.analyze(d, 'track', null, false, null, null, null, null, '1997-01'); // estimated age ~41.02
  assert.equal(justOver.isHighlyIrregular, false, 'age just past 41: varBand=9, range 8 not flagged');
});

// ===========================================================================
// V202-V204 (added 2026-09-06, index task 20): pmsDays luteal-anchor fix, i.e. fixed at ACOG's
// own PMS criterion (Practice Bulletin 15: >=1 symptom in "the 5 days before menses", fixed,
// independent of cycle length) rather than `min(7,max(3,round(cycleLength*0.15)))`.
// The old formula anchored the wrong
// phase: cycle length varies almost entirely in the follicular phase, not the luteal one, so a
// long-cycle user (long follicular, ordinary luteal) got an inflated PMS window and a short-cycle
// user a truncated one. These three vectors pin exactly that: a long cycle no longer scales the
// window UP, a short cycle no longer scales it DOWN, and the modal 28-day cycle -- which the old
// formula under-painted at 4 days -- now matches ACOG's 5. All three would have failed under the
// old formula (round(45*0.15)=7 clamped, round(21*0.15)=3 clamped, round(28*0.15)=4).
// ===========================================================================
test('analyze V202: a long cycle (45-day intervals, long follicular/ordinary luteal) no longer inflates pmsDays', () => {
  api.setToday('2026-06-01');
  const starts = ['2026-01-01','2026-02-15','2026-04-01','2026-05-16']; // 45-day spacing
  const d = pwStarts(starts);
  const r = api.analyze(d, 'track', null);
  assert.equal(r.cycleLength, 45, 'sanity: this fixture really is a long cycle');
  assert.equal(r.pmsDays, 5, 'ACOG flat 5, not round(45*0.15)=7 clamped-to-7');
  assert.equal(r.pmsStart, api.addISO(r.nextStart, -5));
});

test('analyze V203: a short cycle (21-day intervals) no longer truncates pmsDays', () => {
  api.setToday('2026-06-01');
  const starts = ['2026-03-01','2026-03-22','2026-04-12','2026-05-03']; // 21-day spacing
  const d = pwStarts(starts);
  const r = api.analyze(d, 'track', null);
  assert.equal(r.cycleLength, 21, 'sanity: this fixture really is a short cycle');
  assert.equal(r.pmsDays, 5, 'ACOG flat 5, not round(21*0.15)=3 clamped-to-3');
  assert.equal(r.pmsStart, api.addISO(r.nextStart, -5));
});

test('analyze V204: the modal 28-day cycle now paints 5 days, not the old formula\'s 4', () => {
  api.setToday('2026-06-01');
  const starts = ['2026-02-01','2026-03-01','2026-03-29','2026-04-26']; // 28-day spacing
  const d = pwStarts(starts);
  const r = api.analyze(d, 'track', null);
  assert.equal(r.cycleLength, 28, 'sanity: this fixture really is the modal 28-day cycle');
  assert.equal(r.pmsDays, 5, 'ACOG flat 5, not round(28*0.15)=4');
});

// ===========================================================================
// V205-V206: task 21 — lowAdherence's
// coverage threshold raised 0.4 -> 0.7. These two fixtures build a single open cycle with a
// FIXED, known BBT-coverage ratio over its post-menstrual span and pin exactly the band the
// research doc's measurement says used to go silent: 50% coverage now nags (was silent under the
// old 0.4 threshold — barely better than chance at detecting a real thermal shift), while 75%
// coverage — comfortably past the measured ~70% plateau — still does not.
function lowAdherenceCoverageDays(loggedRatio) {
  const start = '2026-01-01';
  const periodLength = 5;
  const postMenstrualSpan = 20;
  const loggedDays = Math.floor(postMenstrualSpan * loggedRatio);
  const days = {};
  for (let i = 0; i < periodLength; i++) days[api.addISO(start, i)] = { flow: i < 3 ? 'medium' : 'light' };
  for (let i = 0; i < loggedDays; i++) days[api.addISO(start, periodLength + i)] = { bbt: 36.4 + (i % 2) * 0.02 };
  return { days, today: api.addISO(start, periodLength + postMenstrualSpan) };
}

test('analyze V205: 50% BBT coverage this cycle now trips lowAdherence — silent under the old 0.4 threshold, and this is exactly the band research pass 8 of 2026-09-04 measured as barely-better-than-chance (~51% detection at 40%, still degraded through 50-60%)', () => {
  const { days, today } = lowAdherenceCoverageDays(0.5);
  api.setToday(today);
  const r = api.analyze(days, 'track', null);
  assert.equal(r.bbtLoggedThisCycle, 10, 'sanity: this fixture really is 10/20 = 50% coverage');
  assert.equal(r.lowAdherence, true, 'raised threshold (0.7) now nags at 50% coverage; the old 0.4 threshold stayed silent here');
});

test('analyze V206: 75% BBT coverage — past the research doc\'s measured ~70% detection plateau — still does not trip lowAdherence, keeping it a real notch below goodAdherence\'s own 0.8 anovulation-detection bar', () => {
  const { days, today } = lowAdherenceCoverageDays(0.75);
  api.setToday(today);
  const r = api.analyze(days, 'track', null);
  assert.equal(r.bbtLoggedThisCycle, 15, 'sanity: this fixture really is 15/20 = 75% coverage');
  assert.equal(r.lowAdherence, false, '75% coverage clears the new 0.7 bar and stays silent, same as it always has above any threshold this constant has held');
});

// ===========================================================================
// V207/V208 — FERTILE_WINDOW_LOOKBACK_DAYS widened 5 -> 6 (fixed 2026-09-06, index task 9). detectThermalShift's ovulationDate anchor
// (firstHigh-1) assumes only a 1-day BBT lag; POP_LUTEAL_CALENDAR's own derivation elsewhere in
// engine.js already assumes ~2. Rather than change the anchor itself (large blast radius — it also
// feeds classification/prediction/LH windowing), the research doc's recommended fix widens the
// FERTILE WINDOW's lookback by one day so it still covers Wilcox's true fertile days at the
// engine's own already-assumed 2-day lag. `ov` itself (the confirmedOvulation/calendar-only
// marker) is UNCHANGED by this fix — only fertileStart's distance from it grew.
// ===========================================================================
test('analyze V207: confirmed-shift fertile window now opens 6 days before the ovulation marker, not 5 (fertileEnd unchanged at +1)', () => {
  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(12); // standard 12-day luteal, 3 confirmed observations
  api.setToday(api.addISO(lastStart, 5));
  const r = api.analyze(days, 'track', null);
  assert.equal(r.isOvulationConfirmed, true, 'sanity: this fixture produces a confirmed thermal shift');
  assert.equal(api.diff(r.fertileStart, r.ovulation), 6, 'fertileStart is now ov-6 (was ov-5)');
  assert.equal(api.diff(r.ovulation, r.fertileEnd), 1, 'fertileEnd is untouched by this fix (ov+1)');
});

test('analyze V208: calendar-only (no BBT) fertile window also opens 6 days before the calendar ovulation estimate, not 5 — both branches must agree with each other', () => {
  const starts = ['2025-01-01', '2025-01-29', '2025-02-26', '2025-03-26', '2025-04-23']; // 5 regular 28-day cycles, no BBT — same fixture as V41
  api.setToday('2025-05-10');
  const r = api.analyze(pwStarts(starts), 'track', null);
  assert.equal(r.isOvulationConfirmed, false, 'sanity: calendar-only, no thermal shift');
  assert.equal(api.diff(r.ovulation, r.nextStart), 14, 'V41 regression: ov is still nextStart-14 (POP_LUTEAL_CALENDAR), unchanged by this fix');
  assert.equal(api.diff(r.fertileStart, r.ovulation), 6, 'fertileStart is now ov-6 in the calendar-only branch too, not just the confirmed-shift one');
});

// ===========================================================================
// V209-V214 (added 2026-09-06, index task 12):
// pbacMenorrhagiaNearMenarche — the timing dimension on top of the existing pbacMenorrhagiaSignal.
// MENARCHE_HMB_WINDOW_DAYS=730 (~2 years, see engine.js's own comment for the full provenance and
// its honest ⚠️ verdict). Three-valued: false (no signal, or a signal that isn't near menarche),
// null (a signal exists but menarcheApprox is unknown — most users), true (both).
// ===========================================================================
test('analyze V209: a heavy PBAC episode well within 2 years of menarche is flagged near-menarche', () => {
  api.setToday('2026-01-15');
  const days = { '2025-12-30': { flow: 'heavy', pbac: { pads: { soaked: 6 } } } }; // 120 points, alone over threshold
  const r = api.analyze(days, 'track', null, false, null, null, null, null, '2024-01');
  assert.equal(r.pbacMenorrhagiaSignal, true, 'sanity: this fixture actually trips the underlying menorrhagia signal');
  assert.equal(api.diff('2024-01-01', '2025-12-30'), 729, 'sanity: fixture is 729 days after the menarche anchor, one day inside the window');
  assert.equal(r.pbacMenorrhagiaNearMenarche, true);
});

test('analyze V210: boundary — exactly MENARCHE_HMB_WINDOW_DAYS (730d) after menarche no longer counts as near, one day earlier still does', () => {
  api.setToday('2026-01-15');
  const justInside = api.analyze({ '2025-12-30': { flow: 'heavy', pbac: { pads: { soaked: 6 } } } }, 'track', null, false, null, null, null, null, '2024-01');
  const justOutside = api.analyze({ '2025-12-31': { flow: 'heavy', pbac: { pads: { soaked: 6 } } } }, 'track', null, false, null, null, null, null, '2024-01');
  assert.equal(api.diff('2024-01-01', '2025-12-31'), 730, 'sanity: fixture is exactly 730 days after the menarche anchor');
  assert.equal(justInside.pbacMenorrhagiaNearMenarche, true);
  assert.equal(justOutside.pbacMenorrhagiaNearMenarche, false, 'the window is a strict less-than, matching every other day-span gate in this file');
});

test('analyze V211: a heavy PBAC episode years after menarche is a real menorrhagia signal but NOT near-menarche', () => {
  api.setToday('2026-06-17');
  const days = { '2026-06-01': { flow: 'heavy', pbac: { pads: { soaked: 6 } } } };
  const r = api.analyze(days, 'track', null, false, null, null, null, null, '2018-01'); // >8 years post-menarche
  assert.equal(r.pbacMenorrhagiaSignal, true);
  assert.equal(r.pbacMenorrhagiaNearMenarche, false);
});

test('analyze V212: pbacMenorrhagiaNearMenarche is null (not false) when there IS a menorrhagia signal but menarcheApprox is unknown — the overwhelming majority of users, and every profile from before 2026-08-16', () => {
  api.setToday('2026-06-17');
  const days = { '2026-06-01': { flow: 'heavy', pbac: { pads: { soaked: 6 } } } };
  const r = api.analyze(days, 'track', null); // no menarcheApprox arg at all
  assert.equal(r.pbacMenorrhagiaSignal, true);
  assert.equal(r.pbacMenorrhagiaNearMenarche, null, 'null means "cannot tell", distinct from false ("checked, not near")');
});

test('analyze V213: pbacMenorrhagiaNearMenarche is false, not null, when there is no menorrhagia signal at all — even with a recent menarcheApprox', () => {
  api.setToday('2026-06-17');
  const days = { '2026-06-01': { flow: 'heavy', pbac: { pads: { soaked: 1 } } } }; // 20 points, well under the 100 threshold
  const r = api.analyze(days, 'track', null, false, null, null, null, null, '2026-01');
  assert.equal(r.pbacMenorrhagiaSignal, false);
  assert.equal(r.pbacMenorrhagiaNearMenarche, false, 'nothing to flag, so this is a known "no" rather than an unknown');
});

test('analyze V214: a small negative gap (the episode logged slightly before the reported menarche month) still counts as near-menarche — menarcheApprox is only YYYY-MM precision', () => {
  api.setToday('2024-03-01');
  const days = { '2024-01-10': { flow: 'heavy', pbac: { pads: { soaked: 6 } } } };
  const r = api.analyze(days, 'track', null, false, null, null, null, null, '2024-02'); // anchor is 2024-02-01, episode is 22 days BEFORE it
  assert.equal(r.pbacMenorrhagiaSignal, true);
  assert.equal(r.pbacMenorrhagiaNearMenarche, true, 'a few weeks of month-level imprecision should not read as "unrelated to menarche"');
});

test('analyze V215: the zero-logged-days stub returns pbacMenorrhagiaNearMenarche:false, matching pbacMenorrhagiaSignal, even with menarcheApprox set', () => {
  api.setToday('2026-06-17');
  const r = api.analyze({}, 'track', 'new', false, null, null, null, null, '2026-01');
  assert.equal(r.hasData, false);
  assert.equal(r.pbacMenorrhagiaSignal, false);
  assert.equal(r.pbacMenorrhagiaNearMenarche, false);
});

// ===========================================================================
// V216-V221 (added 2026-09-06, index task 13):
// mucusCorroboratesShift — the Sensiplan double-check cross-validation of a BBT-confirmed thermal
// shift against the cervical-mucus peak day. Three-valued: null (no eggwhite mucus logged this
// cycle — "cannot tell"), true (peak day within MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS=3 of
// shift.ovulationDate), false (peak day logged but outside that window — a real disagreement, not
// an unknown). Fixtures reuse detect-thermal-shift.test.js's V3 ('weak', 10-reading temps starting
// 2026-05-01, ovulationDate '2026-05-04') and V1 ('clear', same base date, ovulationDate
// '2026-05-06') verbatim, with a period logged over the same span and mucus merged in per-test —
// never replacing an existing day's bbt reading, which would silently break the shift detection
// the whole test depends on.
// ===========================================================================
function buildWeakShiftDays() {
  const base = '2026-05-01';
  const temps = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.55, 36.56, 36.50, 36.60]; // detect-thermal-shift V3
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO(base, i)] = { flow: i < 2 ? 'medium' : 'light' };
  temps.forEach((tv, i) => { const iso = api.addISO(base, i); days[iso] = { ...(days[iso] || {}), bbt: tv }; });
  return days;
}
function buildClearShiftDays() {
  const base = '2026-05-01';
  const temps = [36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95]; // detect-thermal-shift V1
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO(base, i)] = { flow: i < 2 ? 'medium' : 'light' };
  temps.forEach((tv, i) => { const iso = api.addISO(base, i); days[iso] = { ...(days[iso] || {}), bbt: tv }; });
  return days;
}
function withMucus(days, iso, mucus) {
  return { ...days, [iso]: { ...(days[iso] || {}), mucus } };
}

test('analyze V216: mucusCorroboratesShift is null when no eggwhite mucus was logged this cycle — confidence is byte-identical to before this change', () => {
  api.setToday('2026-05-13');
  const r = api.analyze(buildWeakShiftDays(), 'track', null);
  assert.equal(r.isOvulationConfirmed, true);
  assert.equal(r.shiftStrength, 'weak');
  assert.equal(r.mucusCorroboratesShift, null);
  assert.equal(r.confidence, 74, 'unchanged: no mucus data means the new branch is skipped entirely');
});

test('analyze V217: mucus peak day within the corroboration window boosts confidence for a WEAK thermal shift', () => {
  api.setToday('2026-05-13');
  const days = withMucus(buildWeakShiftDays(), '2026-05-05', 'eggwhite'); // 1 day from ovulationDate 2026-05-06 (moved 2026-09-29 with detect-thermal-shift V3)
  const r = api.analyze(days, 'track', null);
  assert.equal(r.shiftStrength, 'weak');
  assert.equal(r.mucusCorroboratesShift, true);
  assert.equal(r.confidence, 84, '74 + MUCUS_CORROBORATION_CONFIDENCE_BOOST_WEAK(10)');
});

test('analyze V218: mucus peak day OUTSIDE the corroboration window is a real disagreement, not "cannot tell" — confidence is penalized', () => {
  api.setToday('2026-05-13');
  const days = withMucus(buildWeakShiftDays(), '2026-05-02', 'eggwhite'); // 4 days from ovulationDate 2026-05-06 (moved 2026-09-29 with detect-thermal-shift V3)
  const r = api.analyze(days, 'track', null);
  assert.equal(r.shiftStrength, 'weak');
  assert.equal(r.mucusCorroboratesShift, false);
  assert.equal(r.confidence, 66, '74 - MUCUS_DISAGREEMENT_CONFIDENCE_PENALTY(8)');
});

test('analyze V219: mucus corroboration also nudges a CLEAR thermal shift, capped at the existing 92 ceiling', () => {
  api.setToday('2026-05-13');
  const days = withMucus(buildClearShiftDays(), '2026-05-05', 'eggwhite'); // 1 day from ovulationDate 2026-05-06
  const r = api.analyze(days, 'track', null);
  assert.equal(r.shiftStrength, 'clear');
  assert.equal(r.lutealSamples, 0, 'sanity: single cycle, no prior confirmed-shift history to personalize from (base confidence is 86, not 92)');
  assert.equal(r.mucusCorroboratesShift, true);
  assert.equal(r.confidence, 89, '86 + MUCUS_CORROBORATION_CONFIDENCE_BOOST_CLEAR(3)');
});

test('analyze V220: boundary — mucus peak exactly MUCUS_SHIFT_CORROBORATION_WINDOW_DAYS(3) away still corroborates, one day further does not', () => {
  api.setToday('2026-05-13');
  const withinWindow = api.analyze(withMucus(buildClearShiftDays(), '2026-05-03', 'eggwhite'), 'track', null); // 3 days from 2026-05-06
  const outsideWindow = api.analyze(withMucus(buildClearShiftDays(), '2026-05-02', 'eggwhite'), 'track', null); // 4 days from 2026-05-06
  assert.equal(withinWindow.mucusCorroboratesShift, true, 'boundary itself (±3) still corroborates');
  assert.equal(outsideWindow.mucusCorroboratesShift, false, 'one day past the boundary is a disagreement');
});

test('analyze V221: mucusCorroboratesShift stays null before any thermal shift is confirmed, even with mucus logged — there is nothing yet to corroborate', () => {
  api.setToday('2026-06-17');
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO('2026-06-01', i)] = { flow: i < 2 ? 'medium' : 'light' };
  days['2026-06-08'] = { mucus: 'eggwhite' };
  const r = api.analyze(days, 'track', null);
  assert.equal(r.isOvulationConfirmed, false);
  assert.equal(r.mucusCorroboratesShift, null);
});

// V222-V224 (2026-09-24): a luteal-phase egg-white patch logged AFTER the shift was confirmed must not
// displace the ovulatory peak. Clear-shift fixture: firstHigh 2026-05-07, ovulationDate 2026-05-06,
// shiftConfirmedOn 2026-05-09 (standard rule). Before the fix V222 read corroborates=false, confidence 78.
test('analyze V222: a luteal egg-white patch after shift confirmation does not overturn a corroborating peak', () => {
  api.setToday('2026-05-13');
  let days = withMucus(buildClearShiftDays(), '2026-05-05', 'eggwhite'); // true peak, 1 day from ovulation
  days = withMucus(days, '2026-05-12', 'eggwhite');                      // mid-luteal patch
  const r = api.analyze(days, 'track', null);
  assert.equal(r.mucusCorroboratesShift, true);
  assert.equal(r.confidence, 89, 'same as V219: the patch changes nothing');
});

test('analyze V223: a peak-type day ON shiftConfirmedOn itself still counts as pre-confirmation', () => {
  api.setToday('2026-05-13');
  // Derive the boundary from the detector rather than hardcoding it, so this vector keeps testing
  // the boundary if the fixture's confirmation day ever moves.
  const { shiftConfirmedOn } = api.detectThermalShift(buildClearShiftDays(), '2026-05-01', '2026-05-13');
  let days = withMucus(buildClearShiftDays(), shiftConfirmedOn, 'eggwhite'); // 3 days from ovulation
  days = withMucus(days, '2026-05-12', 'eggwhite');
  const r = api.analyze(days, 'track', null);
  assert.equal(r.mucusCorroboratesShift, true, 'boundary day is included; the later patch is ignored');
});

test('analyze V224: with NO peak before confirmation, a post-confirmation peak is still a real disagreement (fallback)', () => {
  api.setToday('2026-05-13');
  const days = withMucus(buildClearShiftDays(), '2026-05-12', 'eggwhite');
  const r = api.analyze(days, 'track', null);
  assert.equal(r.mucusCorroboratesShift, false, 'falls back to the cycle\'s last peak, as before the fix');
});

// V225-V230 (2026-09-24): pain.relief / pain.impact — persistence despite treatment and functional
// impact, the two discriminators NICE NG73 §1.3/§1.4 name that Dashtan could not compute before.
// Fixture: mild pain (severity 1) on day 2 of each of three periods — V163 proves that alone is
// silence — plus the new field on day 2 of the first N cycles.
function mildPainWith(extraByStart) {
  const days = painCycleHistory();
  ['2026-03-02', '2026-03-30', '2026-04-27'].forEach(start => {
    const iso = api.addISO(start, 1);
    days[iso] = { ...days[iso], pain: { severity: 1, ...(extraByStart[start] || {}) } };
  });
  return days;
}

test('analyze V225: a painkiller that did not help, recurring in 2 cycles, fires the note even at mild severity', () => {
  api.setToday('2026-06-20');
  const r = api.analyze(mildPainWith({ '2026-03-02': { relief: 'not_helped' }, '2026-03-30': { relief: 'not_helped' } }), 'track', null);
  assert.ok(r.painPatternNote);
  assert.equal(r.painPatternNote.flags.reliefFailed, true);
  assert.equal(r.painPatternNote.flags.intensity, false, 'fixture guard: not the intensity path');
});

test('analyze V226: relief failure in ONE cycle only stays silent — the recurrence bar applies', () => {
  api.setToday('2026-06-20');
  const r = api.analyze(mildPainWith({ '2026-03-02': { relief: 'not_helped' } }), 'track', null);
  assert.equal(r.painPatternNote, null);
});

test('analyze V227: "couldn\'t do my usual activities" in 2 cycles fires via dailyLifeImpact, even on a day with no severity recorded', () => {
  api.setToday('2026-06-20');
  const days = mildPainWith({});
  ['2026-03-02', '2026-03-30'].forEach(start => {
    const iso = api.addISO(start, 2); // a separate day that carries ONLY the impact answer
    days[iso] = { ...days[iso], pain: { impact: 'stopped' } };
  });
  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote);
  assert.equal(r.painPatternNote.flags.dailyLifeImpact, true);
});

test('analyze V228: "helped" and "limited" are not discriminators — the note stays silent', () => {
  api.setToday('2026-06-20');
  const all = { relief: 'helped', impact: 'limited' };
  const r = api.analyze(mildPainWith({ '2026-03-02': all, '2026-03-30': all, '2026-04-27': all }), 'track', null);
  assert.equal(r.painPatternNote, null);
});

test('analyze V229: the two new discriminators do NOT light the co-occurrence pain axis (they cannot arm a push)', () => {
  api.setToday('2026-06-20');
  const days = mildPainWith({ '2026-03-02': { relief: 'not_helped' }, '2026-03-30': { relief: 'not_helped' } });
  for (let i = 0; i < 4; i++) { // + a measured heavy bleed, the second axis V158 uses
    const iso = api.addISO('2026-05-25', i);
    days[iso] = { ...days[iso], pbac: { pads: { light: 0, moderate: 0, soaked: 5 } } };
  }
  const r = api.analyze(days, 'track', null);
  assert.ok(r.painPatternNote, 'fixture guard: the note fired');
  assert.ok(r.pbacMenorrhagiaSignal, 'fixture guard: the bleed-volume axis is on');
  assert.equal(r.painPatternNote.coOccurrenceEligible, false);
  assert.ok(!r.clinicalCoOccurrence || !r.clinicalCoOccurrence.axes.includes('pain'),
    'pain must not count as an axis when only reliefFailed/dailyLifeImpact fired');
});

test('analyze V230: the pre-existing firing paths still light the pain axis (negative control for V229)', () => {
  api.setToday('2026-06-20');
  const r = api.analyze(coOccurrenceDays({ heavyBleed: true }), 'track', null);
  assert.equal(r.painPatternNote.coOccurrenceEligible, true);
  assert.deepEqual(r.clinicalCoOccurrence.axes, ['pain', 'bleedVolume']);
});

test('sanitizeEntry keeps pain.relief/pain.impact and drops unknown values individually', () => {
  const ok = api.sanitizeEntry({ pain: { severity: 2, relief: 'not_helped', impact: 'stopped' } });
  assert.deepEqual(ok.pain, { severity: 2, relief: 'not_helped', impact: 'stopped' });
  const bad = api.sanitizeEntry({ pain: { severity: 2, relief: 'maybe', impact: 7 } });
  assert.deepEqual(bad.pain, { severity: 2 }, 'an unknown value loses only that key, never the entry');
});

// radiatesToLeg (2026-11-18): only a literal `true` is kept; anything else drops that key alone.
test('sanitizeEntry keeps pain.radiatesToLeg only as true', () => {
  assert.deepEqual(api.sanitizeEntry({ pain: { severity: 2, radiatesToLeg: true } }).pain, { severity: 2, radiatesToLeg: true });
  assert.deepEqual(api.sanitizeEntry({ pain: { severity: 2, radiatesToLeg: 'yes' } }).pain, { severity: 2 });
  assert.equal(api.sanitizeEntry({ pain: { radiatesToLeg: false } }), null, 'false alone is not an entry');
  assert.deepEqual(api.sanitizeEntry({ pain: { radiatesToLeg: true } }).pain, { radiatesToLeg: true }, 'true alone is');
});

// V231-V235 (2026-09-24): pregnancyHistory — a pregnancy that ended without a delivery date. Dates
// only; see engine.js's `pregnancyHistory` param comment for why no outcome is ever stored.
// Fixture: four 28-day cycles, a pregnancy recorded 2026-04-20 that ended 2026-05-20 with its bleed
// logged from 2026-05-18, then the first real period on 2026-06-20.
function endedPregnancyDays() {
  const d = pwStarts(['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30', '2026-06-20']);
  for (let i = 0; i < 6; i++) d[api.addISO('2026-05-18', i)] = { flow: i < 3 ? 'heavy' : 'medium' };
  return d;
}
const ENDED = [{ since: '2026-04-20', endedOn: '2026-05-20' }];

test('analyze V231: an ended pregnancy\'s spanning interval and recovery interval leave the cycle statistics', () => {
  api.setToday('2026-06-25');
  const withHist = api.analyze(endedPregnancyDays(), 'track', null, false, null, null, null, null, null, ENDED);
  const without = api.analyze(endedPregnancyDays(), 'track', null, false, null, null, null, null, null, null);
  assert.equal(withHist.cycleLength, 28);
  assert.notEqual(without.cycleLength, 28, 'negative control: without the history the 49- and 33-day intervals distort it');
});

test('analyze V232: recentPregnancyEnd is set within 42 days of endedOn and gone after', () => {
  api.setToday('2026-07-01');
  const r = api.analyze(endedPregnancyDays(), 'track', null, false, null, null, null, null, null, ENDED);
  assert.deepEqual(r.recentPregnancyEnd, { endedOn: '2026-05-20', daysSince: 42 });
  api.setToday('2026-07-02');
  assert.equal(api.analyze(endedPregnancyDays(), 'track', null, false, null, null, null, null, null, ENDED).recentPregnancyEnd, null);
});

test('analyze V233: recentPregnancyEnd is null once a new pregnancy or a delivery is recorded', () => {
  api.setToday('2026-06-01');
  const days = endedPregnancyDays();
  assert.ok(api.analyze(days, 'track', null, false, null, null, null, null, null, ENDED).recentPregnancyEnd);
  assert.equal(api.analyze(days, 'track', null, false, null, '2026-05-30', null, null, null, ENDED).recentPregnancyEnd, null);
  assert.equal(api.analyze(days, 'track', null, false, { since: '2026-05-30' }, null, null, null, null, ENDED).recentPregnancyEnd, null);
});

test('analyze V234: recentPregnancyEnd reaches the no-data stub — the woman who has logged nothing yet', () => {
  api.setToday('2026-06-01');
  const r = api.analyze({}, 'track', null, false, null, null, null, null, null, ENDED);
  assert.equal(r.hasData, false);
  assert.deepEqual(r.recentPregnancyEnd, { endedOn: '2026-05-20', daysSince: 12 });
});

test('sanitizePregnancyHistory keeps only {since, endedOn} — an outcome field can never be persisted', () => {
  assert.deepEqual(api.sanitizePregnancyHistory([
    { since: '2026-01-01', endedOn: '2026-02-01', outcome: 'miscarriage', note: 'x' },
    { since: '2026-03-01', endedOn: '2026-02-01' },
    { since: 'garbage', endedOn: '2026-02-01' },
    null,
  ]), [{ since: '2026-01-01', endedOn: '2026-02-01' }]);
  assert.deepEqual(api.sanitizePregnancyHistory('x'), []);
});

// V235-V238 (2026-09-24): noPeriodNote — no period for 3 months (6 if already irregular), and ONLY
// when she kept logging through the gap, because "nothing logged" is not "no period".
// Fixture: three regular periods, last start 2026-03-02; a light log every `every` days after it.
function noPeriodDays(every, until) {
  const d = pwStarts(['2026-01-05', '2026-02-02', '2026-03-02']);
  for (let iso = api.addISO('2026-03-02', 10); iso <= until; iso = api.addISO(iso, every)) d[iso] = { energy: 3 };
  return d;
}

test('analyze V235: 90 days without a period while she kept logging fires the note', () => {
  api.setToday('2026-06-01');
  const r = api.analyze(noPeriodDays(7, '2026-06-01'), 'track', null);
  assert.deepEqual(r.noPeriodNote, { daysSince: 91, threshold: 90 });
});

test('analyze V236: the same gap with a month of no logging stays silent — she may just have stopped opening the app', () => {
  api.setToday('2026-06-01');
  const d = noPeriodDays(7, '2026-06-01');
  Object.keys(d).filter(iso => iso > '2026-04-05' && iso <= '2026-05-06').forEach(iso => delete d[iso]);
  assert.equal(api.analyze(d, 'track', null).noPeriodNote, null);
});

test('analyze V237: one day short of 90, silent (boundary)', () => {
  api.setToday('2026-05-30');
  assert.equal(api.analyze(noPeriodDays(7, '2026-05-30'), 'track', null).noPeriodNote, null);
});

test('analyze V238: pregnancy, breastfeeding, hormonal contraception and perimenopause all explain the gap', () => {
  api.setToday('2026-06-01');
  const d = noPeriodDays(7, '2026-06-01');
  assert.equal(api.analyze(d, 'track', null, false, null, '2026-03-20').noPeriodNote, null, 'pregnant');
  assert.equal(api.analyze(d, 'track', null, true).noPeriodNote, null, 'perimenopause');
  assert.equal(api.analyze(d, 'track', null, false, null, null, { method: 'larc', since: '2026-02-20', stoppedAt: null }).noPeriodNote, null, 'hormonal LARC');
  assert.ok(api.analyze(d, 'track', null, false, null, null, { method: 'copperIud', since: '2026-02-20', stoppedAt: null }).noPeriodNote, 'a copper IUD does not stop periods, so it does not excuse the gap');
});

// V239-V240 (2026-09-24): postcoitalBleedNote — non-period bleeding starting on or the day after
// logged sex, in two separate episodes.
function postcoitalDays(sexDays) {
  const d = pwStarts(['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30', '2026-04-27']);
  sexDays.forEach(iso => { d[iso] = { ...(d[iso] || {}), sex: { happened: true, protected: null } }; d[api.addISO(iso, 1)] = { flow: 'spotting' }; });
  return d;
}

test('analyze V239: bleeding the day after sex, in two separate cycles, fires the note', () => {
  api.setToday('2026-05-10');
  const r = api.analyze(postcoitalDays(['2026-02-14', '2026-03-14']), 'track', null);
  assert.deepEqual(r.postcoitalBleedNote, { episodes: 2, lastOn: '2026-03-15', adjacentStarts: ['2026-02-15', '2026-03-15'] });
});

test('analyze V240: a single episode is silent; so is the same spotting with no sex logged', () => {
  api.setToday('2026-05-10');
  assert.equal(api.analyze(postcoitalDays(['2026-02-14']), 'track', null).postcoitalBleedNote, null);
  const d = postcoitalDays(['2026-02-14', '2026-03-14']);
  ['2026-02-14', '2026-03-14'].forEach(iso => { delete d[iso].sex; });
  assert.equal(api.analyze(d, 'track', null).postcoitalBleedNote, null, 'negative control: the sex log is what makes it post-coital');
});

// V241-V242 (2026-09-24): offPeriodPainNote — pelvic pain recurring away from her periods.
function offPeriodPainDays(monthsWithPain) {
  const starts = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30', '2026-04-27', '2026-05-25', '2026-06-22'];
  const d = pwStarts(starts);
  monthsWithPain.forEach(m => { d[`2026-${m}-18`] = { pain: { severity: 2 } }; });
  return d;
}

test('analyze V241: off-period pain in 4 different months of the last 6 fires the note', () => {
  api.setToday('2026-06-30');
  assert.deepEqual(api.analyze(offPeriodPainDays(['02', '03', '04', '05']), 'track', null).offPeriodPainNote, { months: 4, allMonths: false });
  // 2026-09-30: every month of the window -> allMonths (copy reads «در هر شش ماه گذشته»).
  assert.deepEqual(api.analyze(offPeriodPainDays(['01', '02', '03', '04', '05', '06']), 'track', null).offPeriodPainNote, { months: 6, allMonths: true });
});

test('analyze V242: 3 months is silent; pain inside the premenstrual/period window never counts; ovulation pain never counts', () => {
  api.setToday('2026-06-30');
  assert.equal(api.analyze(offPeriodPainDays(['02', '03', '04']), 'track', null).offPeriodPainNote, null);
  const d = offPeriodPainDays([]);
  ['2026-01-31', '2026-02-28', '2026-03-28', '2026-04-25', '2026-05-23'].forEach(iso => { d[iso] = { ...(d[iso] || {}), pain: { severity: 3 } }; });
  assert.equal(api.analyze(d, 'track', null).offPeriodPainNote, null, 'the days before each period are cyclic pain, painPatternNote\'s job');
  const ov = offPeriodPainDays(['02', '03', '04', '05']);
  ['02', '03', '04', '05'].forEach(m => { ov[`2026-${m}-18`].symptoms = ['ovulation_pain']; });
  assert.equal(api.analyze(ov, 'track', null).offPeriodPainNote, null);
});

// ---- 2026-09-29: report-correctness fixes ----

// Contiguous premenstrual spotting (no gap day) used to merge into the period: the start moved onto
// the first spotting day and the bleed read 7-8 days. Split off when it is >= 2 days.
function spottingThenPeriod(cycleStarts, spotDays) {
  const days = {};
  cycleStarts.forEach((s) => {
    for (let k = spotDays; k >= 1; k--) days[api.addISO(s, -k)] = { flow: 'spotting' };
    ['heavy', 'heavy', 'medium', 'light', 'light'].forEach((f, i) => { days[api.addISO(s, i)] = { flow: f }; });
  });
  return days;
}
const SPOT_STARTS = ['2026-03-05', '2026-04-04', '2026-05-04', '2026-06-03', '2026-07-03'];

test('analyze V243: two contiguous spotting days before real flow are premenstrual spotting, not the period start', () => {
  api.setToday('2026-07-20');
  const r = api.analyze(spottingThenPeriod(SPOT_STARTS, 2), 'track', null);
  assert.deepEqual(r.starts, SPOT_STARTS, 'cycle day 1 is the first day of real flow');
  assert.equal(r.periodLength, 5, 'the spotting days are not counted as bleeding days of the period');
  assert.equal(r.spottingPatternNote, 'recurring-premenstrual-spotting');
  assert.ok(r.bleedEpisodes.some(ep => ep.reason === 'premenstrual-precursor'));
});

// Boundary: ONE brown day before flow keeps the old behaviour (start on the spotting day).
// NEGATIVE CONTROL RUN: setting PREMENSTRUAL_SPOTTING_MIN_DAYS to 1 moves these starts a day later.
test('analyze V244: a single contiguous spotting day still opens the period (split needs >= 2 days)', () => {
  api.setToday('2026-07-20');
  const r = api.analyze(spottingThenPeriod(SPOT_STARTS, 1), 'track', null);
  assert.deepEqual(r.starts, SPOT_STARTS.map(s => api.addISO(s, -1)));
  assert.equal(r.spottingPatternNote, null);
});

test('cycleRowsFromStarts: each start carries ITS OWN cycle length; the running cycle has none', () => {
  const rows = api.cycleRowsFromStarts(['2026-01-01', '2026-01-29', '2026-03-05'], [5, 6, 4]);
  assert.deepEqual(rows, [
    { start: '2026-01-01', periodLen: 5, cycleLen: 28 },
    { start: '2026-01-29', periodLen: 6, cycleLen: 35 },
    { start: '2026-03-05', periodLen: 4, cycleLen: null },
  ]);
  assert.deepEqual(api.cycleRowsFromStarts(undefined, undefined), []);
});

test('analyze: ovulationEvaluation counts only cycles with enough temperature data', () => {
  api.setToday('2026-07-20');
  const noBbt = api.analyze(spottingThenPeriod(SPOT_STARTS, 0), 'track', null);
  assert.deepEqual(noBbt.ovulationEvaluation, { evaluated: 0, confirmed: 0 }, 'no temperatures => nothing evaluated');

  const days = spottingThenPeriod(SPOT_STARTS, 0);
  for (let i = 0; i < SPOT_STARTS.length - 1; i++) {
    const len = api.diff(SPOT_STARTS[i], SPOT_STARTS[i + 1]);
    for (let d = 0; d < len; d++) {
      const iso = api.addISO(SPOT_STARTS[i], d);
      const temp = i === 0 ? 36.3 + (d % 3) * 0.01 : (d < len - 13 ? 36.3 + (d % 3) * 0.01 : 36.75);
      days[iso] = { ...(days[iso] || {}), bbt: temp };
    }
  }
  const r = api.analyze(days, 'track', null);
  assert.deepEqual(r.ovulationEvaluation, { evaluated: 4, confirmed: 3 }, 'first cycle flat, next three biphasic');
});

// V245-V248 (2026-09-30): heavyFlowNote — flow logged 'heavy' on >=3 days in >=2 of the last 3
// periods (HEAVY_FLOW_MIN_DAYS / _MIN_PERIODS / _WINDOW_PERIODS, a deliberate product decision; provenance entry).
function heavyDays(starts, heavyCounts) {
  const d = {};
  starts.forEach((s, i) => { for (let k = 0; k < 6; k++) d[api.addISO(s, k)] = { flow: k < heavyCounts[i] ? 'heavy' : 'medium' }; });
  return d;
}
const HF_STARTS = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'];

test('analyze V245: 3 heavy days in 2 of the last 3 periods fires the note', () => {
  api.setToday('2026-04-20');
  const r = api.analyze(heavyDays(HF_STARTS, [0, 0, 3, 3]), 'track', null);
  assert.deepEqual(r.heavyFlowNote, { periods: 2, evaluated: 3 });
});

test('analyze V246: 2 heavy days is below the day bar; one heavy period is below the period bar', () => {
  api.setToday('2026-04-20');
  assert.equal(api.analyze(heavyDays(HF_STARTS, [0, 0, 2, 2]), 'track', null).heavyFlowNote, null, 'boundary: 2 days is not enough');
  assert.equal(api.analyze(heavyDays(HF_STARTS, [0, 0, 0, 5]), 'track', null).heavyFlowNote, null, 'boundary: one heavy period is not a pattern');
});

test('analyze V247: only the last 3 periods count — old heavy periods age out', () => {
  api.setToday('2026-04-20');
  assert.equal(api.analyze(heavyDays(HF_STARTS, [4, 4, 0, 0]), 'track', null).heavyFlowNote, null,
    'the heavy periods are 3rd and 4th from last; the window is the last 3');
  assert.deepEqual(api.analyze(heavyDays(HF_STARTS, [0, 4, 0, 4]), 'track', null).heavyFlowNote, { periods: 2, evaluated: 3 },
    'not necessarily consecutive — 2 of the last 3');
});

test('analyze V248: silent while predictions are suspended (pregnancy)', () => {
  api.setToday('2026-04-20');
  const r = api.analyze(heavyDays(HF_STARTS, [0, 0, 3, 3]), 'track', null, false, null, '2026-04-10');
  assert.equal(r.heavyFlowNote, null);
});

// V249-V253 (2026-10-10): bleedEpisodes[].walidd — WaLIDD-style dysmenorrhea summary, computed and
// not rendered (waliddFor in engine.js; the constants provenance record, WaLIDD entry). Four periods of 5 medium days each.
const WD_STARTS = ['2026-01-05', '2026-02-02', '2026-03-02', '2026-03-30'];
function painPeriods(painByStart) {
  const d = {};
  WD_STARTS.forEach(s => { for (let k = 0; k < 5; k++) d[api.addISO(s, k)] = { flow: 'medium' }; });
  for (const [iso, pain] of Object.entries(painByStart)) d[iso] = { ...(d[iso] || {}), pain };
  return d;
}
const periodEpisode = (r, start) => r.bleedEpisodes.find(e => e.start === start);

test('analyze V249: no pain logged => walidd is null, not a zero score', () => {
  api.setToday('2026-04-20');
  const r = api.analyze(painPeriods({}), 'track', null);
  for (const s of WD_STARTS) assert.equal(periodEpisode(r, s).walidd, null, s);
});

test('analyze V250: items and total from a fully answered episode', () => {
  api.setToday('2026-04-20');
  const s = WD_STARTS[2];
  const r = api.analyze(painPeriods({
    [api.addISO(s, -1)]: { severity: 2, location: 'lower_back', impact: 'limited' }, // pre-onset day counts
    [s]: { severity: 3, location: 'pelvic', impact: 'stopped' },
    [api.addISO(s, 1)]: { severity: 3, location: 'lower_abdomen', impact: 'stopped' },
    [api.addISO(s, 2)]: { severity: 1, location: 'upper_abdomen' }, // not a WaLIDD site
  }), 'track', null);
  // W: stopped on 2 days -> 3. L: lumbar + lower abdomen -> 2. I: max severity 3. D: 4 days -> 2.
  assert.deepEqual(periodEpisode(r, s).walidd, { score: 10, w: 3, l: 2, i: 3, d: 2, missing: [] });
});

test('analyze V251: days-of-pain bands are 1-2 / 3-4 / 5+', () => {
  api.setToday('2026-04-20');
  const s = WD_STARTS[1];
  const daysItem = n => {
    const pain = {};
    for (let k = 0; k < n; k++) pain[api.addISO(s, k)] = { severity: 1 };
    return periodEpisode(api.analyze(painPeriods(pain), 'track', null), s).walidd.d;
  };
  assert.deepEqual([1, 2, 3, 4, 5].map(daysItem), [1, 1, 2, 2, 3]);
});

test('analyze V252: work-ability item — limited only 1, stopped once 2, stopped twice 3', () => {
  api.setToday('2026-04-20');
  const s = WD_STARTS[1];
  const workItem = impacts => {
    const pain = {};
    impacts.forEach((impact, k) => { pain[api.addISO(s, k)] = { severity: 1, impact }; });
    return periodEpisode(api.analyze(painPeriods(pain), 'track', null), s).walidd.w;
  };
  assert.equal(workItem(['none']), 0);
  assert.equal(workItem(['limited', 'none']), 1);
  assert.equal(workItem(['stopped', 'limited']), 2);
  assert.equal(workItem(['stopped', 'stopped']), 3);
});

test('analyze V253: unanswered items are listed in missing and score 0; pain outside the window is ignored', () => {
  api.setToday('2026-04-20');
  const s = WD_STARTS[1];
  const r = api.analyze(painPeriods({
    [s]: { severity: 2 },
    [api.addISO(s, -2)]: { severity: 3, location: 'pelvic', impact: 'stopped' }, // 2 days before: outside
    [api.addISO(s, 10)]: { severity: 3, location: 'pelvic', impact: 'stopped' }, // mid-cycle: outside
  }), 'track', null);
  assert.deepEqual(periodEpisode(r, s).walidd, { score: 3, w: 0, l: 0, i: 2, d: 1, missing: ['w', 'l'] });
});

// V254-V255 (2026-10-10): cycles[].ovulationEvidence — which markers backed each completed cycle.
test('analyze V254: no markers => [] for completed cycles, null for the running cycle', () => {
  api.setToday('2026-04-20');
  const r = api.analyze(painPeriods({}), 'track', null);
  assert.deepEqual(r.cycles.map(c => c.ovulationEvidence), [[], [], [], null]);
});

test('analyze V255: bbt, lh and mucus are each detected inside their own cycle only', () => {
  api.setToday('2026-04-20');
  const days = painPeriods({});
  // Cycle 1 (Feb 2 - Mar 1): a clear biphasic shift, same shape as the ovulationEvaluation vector.
  const len = api.diff(WD_STARTS[1], WD_STARTS[2]);
  for (let d = 0; d < len; d++) {
    const iso = api.addISO(WD_STARTS[1], d);
    days[iso] = { ...(days[iso] || {}), bbt: d < len - 13 ? 36.3 + (d % 3) * 0.01 : 36.75 };
  }
  days[api.addISO(WD_STARTS[1], 13)] = { ...days[api.addISO(WD_STARTS[1], 13)], lh: 'positive' };
  // Cycle 2 (Mar 2 - Mar 29): eggwhite mucus only, no temperatures.
  days[api.addISO(WD_STARTS[2], 12)] = { mucus: 'eggwhite' };
  // An LH peak on the NEXT cycle's first day belongs to the running cycle, not to cycle 2.
  days[WD_STARTS[3]] = { ...days[WD_STARTS[3]], lh: 'peak' };
  const r = api.analyze(days, 'track', null);
  assert.deepEqual(r.cycles.map(c => c.ovulationEvidence), [[], ['bbt', 'lh'], ['mucus'], null]);
});

test('analyze V256: a spotting-classified run gets walidd null even with pain logged', () => {
  api.setToday('2026-04-20');
  const spotDay = api.addISO(WD_STARTS[1], 14);
  const days = painPeriods({ [spotDay]: { severity: 3, impact: 'stopped' } });
  days[spotDay] = { ...days[spotDay], flow: 'spotting' };
  const r = api.analyze(days, 'track', null);
  const spot = r.bleedEpisodes.find(e => e.start === spotDay);
  assert.equal(spot.classification, 'spotting');
  assert.equal(spot.walidd, null);
});

// V257: with no ovulation confirmed, the prediction used to be floored at
// today+2, so the predicted start slid forward every morning from two days BEFORE the expected date
// and jumped two days on the expected day itself, before she could log anything. Now the expected
// date holds through the expected day, and only after a day ends with no bleeding does it move —
// by one day, to the new today.
test('analyze V257: the pending prediction holds through the expected day, then moves one day per day', () => {
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 6; c++) {
    for (let i = 0; i < 5; i++) days[api.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = api.addISO(start, 28);
  }
  const expected = start; // 2026-06-18, one 28-day interval after the last logged start
  const at = (offset) => { api.setToday(api.addISO(expected, offset)); return api.analyze(days, 'track', 'regular'); };
  for (const offset of [-2, -1, 0]) {
    const a = at(offset);
    assert.equal(a.predictionPending, true);
    assert.equal(a.nextStart, expected, `day ${offset}: the expected date must not have moved yet`);
    assert.equal(a.daysToNext, 0 - offset + 0); // + 0 turns the offset-0 case's -0 into 0
  }
  for (const offset of [1, 2, 5]) {
    const a = at(offset);
    assert.equal(a.nextStart, api.addISO(expected, offset), `day +${offset}: one day per day, never two`);
    assert.equal(a.daysToNext, 0);
  }
  for (const offset of [-10, -1, 0, 3]) {
    const a = at(offset);
    assert.ok(a.predictionEarliest >= api.addISO(expected, offset), 'the floor is never in the past');
    assert.ok(a.predictionEarliest <= a.nextStart);
  }
});

// V258-V261: the skip filter ASKS instead of deciding (2026-10-28, competitor review of Lunavi's
// `lengthConfirmed`). A cycle near 2x/3x her median is set aside only until she answers;
// `days[cycleStart].noMissedPeriod` is her "no, it really was this long".
test('analyze V258: an unanswered skip-looking cycle is reported as a question, with its multiple', () => {
  api.setToday('2025-07-20');
  const S = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-01','2025-07-02'];
  const a = api.analyze(pwStarts(S), 'track', null);
  assert.deepEqual(a.unconfirmedSkippedCycles,
    [{ start: '2025-05-01', end: '2025-07-02', length: 62, multiple: 2 }]);
  assert.equal(a.maxCycle, 30, 'until she answers, the cycle stays out of the statistics (V189 unchanged)');
});

test('analyze V259: her "no missed period" returns the cycle to the statistics and stops the question', () => {
  api.setToday('2025-07-20');
  const S = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-01','2025-07-02'];
  const d = pwStarts(S);
  d['2025-05-01'] = { ...d['2025-05-01'], noMissedPeriod: true };
  const a = api.analyze(d, 'track', null);
  assert.deepEqual(a.unconfirmedSkippedCycles, []);
  assert.equal(a.maxCycle, 62, 'a confirmed cycle is a real cycle');
});

test('analyze V260: a confirmed PCOS-shaped cluster (30, 60, 30, 60) is flagged irregular; unconfirmed it hid', () => {
  // The case the question exists for. iqr() keeps a cluster on purpose, but the skip filter used to
  // remove every double-length cycle before iqr() saw them, so the pattern read as regular.
  api.setToday('2025-07-15');
  let s = '2025-01-01';
  const starts = [s];
  for (const o of [30, 60, 30, 60, 30]) { s = api.addISO(s, o); starts.push(s); }
  const unanswered = api.analyze(pwStarts(starts), 'track', null);
  assert.equal(unanswered.isHighlyIrregular, false, 'precondition: the cluster is hidden while unanswered');
  assert.equal(unanswered.unconfirmedSkippedCycles.length, 2, 'both 60-day cycles are asked about');
  const d = pwStarts(starts);
  for (const c of unanswered.unconfirmedSkippedCycles) d[c.start] = { ...d[c.start], noMissedPeriod: true };
  const answered = api.analyze(d, 'track', null);
  assert.equal(answered.isHighlyIrregular, true, 'once she says they were real, the irregularity shows');
  assert.ok(answered.irregularityReasons.includes('variability'));
});

test('analyze V262: an unanswered skip-looking cycle stays out of cycleTrend; her "no" returns it', () => {
  // One forgotten period log made the trend say "lengthening" while the question was still open.
  api.setToday('2025-07-20');
  const S = ['2025-01-01','2025-01-31','2025-03-02','2025-04-01','2025-05-01','2025-07-02'];
  const unanswered = api.analyze(pwStarts(S), 'track', null);
  assert.equal(unanswered.unconfirmedSkippedCycles.length, 1, 'fixture guard: one cycle is asked about');
  assert.equal(unanswered.cycleTrend.dir, 'stable');
  assert.equal(unanswered.cycleTrend.newerAvg, 30);
  const d = pwStarts(S);
  d['2025-05-01'] = { ...d['2025-05-01'], noMissedPeriod: true };
  assert.equal(api.analyze(d, 'track', null).cycleTrend.dir, 'lengthening', 'a confirmed cycle is a real cycle');
});

test('analyze V261: sanitizeEntry keeps noMissedPeriod only when exactly true', () => {
  assert.equal(api.sanitizeEntry({ flow: 'medium', noMissedPeriod: true }).noMissedPeriod, true);
  assert.equal('noMissedPeriod' in api.sanitizeEntry({ flow: 'medium', noMissedPeriod: false }), false);
  assert.equal('noMissedPeriod' in api.sanitizeEntry({ flow: 'medium', noMissedPeriod: 'yes' }), false);
});

// ===========================================================================
// In-progress light period (2026-11-03). A run still being logged (ends today or yesterday) has
// no final length, so the personal-baseline "shorter than her periods" test cannot apply yet:
// a light-only 4-day bleeder was told cycle day 36 / PMS on days 1-3 of every period.
function lightBleeder() {
  const days = {};
  let s = '2026-06-24';
  for (let c = 0; c < 4; c++) { for (let i = 0; i < 4; i++) days[api.addISO(s, i)] = { flow: 'light' }; s = api.addISO(s, 31); }
  return days; // last accepted start 2026-09-25, shortest gap 31
}

test('analyze V-ongoing-1: an in-progress light run shorter than her baseline is her period, on time', () => {
  api.setToday('2026-10-30');
  const days = lightBleeder();
  days['2026-10-29'] = { flow: 'light' };
  days['2026-10-30'] = { flow: 'light' };
  const r = api.analyze(days, 'track', null);
  const ep = r.bleedEpisodes.at(-1);
  assert.equal(ep.classification, 'period');
  assert.equal(r.cycleDay, 2);
  assert.equal(r.phase, 'menstrual');
});

test('analyze V-ongoing-2: premenstrual spotting then an in-progress light run — the light run is the period', () => {
  api.setToday('2026-10-30');
  const days = lightBleeder();
  days['2026-10-25'] = { flow: 'spotting' };
  days['2026-10-26'] = { flow: 'spotting' };
  for (const d of ['2026-10-28', '2026-10-29', '2026-10-30']) days[d] = { flow: 'light' };
  const r = api.analyze(days, 'track', null);
  assert.equal(r.bleedEpisodes.find(e => e.start === '2026-10-25').reason, 'premenstrual-precursor');
  assert.equal(r.bleedEpisodes.find(e => e.start === '2026-10-28').classification, 'period');
  assert.equal(r.cycleDay, 3);
  assert.equal(r.phase, 'menstrual');
});

test('analyze V-ongoing-3: an in-progress light run sooner than her shortest cycle stays spotting', () => {
  api.setToday('2026-10-12');
  const days = lightBleeder();
  days['2026-10-11'] = { flow: 'light' };
  days['2026-10-12'] = { flow: 'light' }; // 16 days after 2026-09-25, her shortest gap is 31
  const ep = api.analyze(days, 'track', null).bleedEpisodes.at(-1);
  assert.equal(ep.classification, 'spotting');
  assert.equal(ep.reason, 'personal-baseline');
});

// 2026-12-23 (fix list E3): this vector used to assert 'spotting' and so protected the rule that erased a short, light
// period arriving exactly when it was due. FIGO sets no lower limit for length.
test('analyze V-ongoing-4: a short light run on schedule stays her period once it has ended; off schedule it is spotting', () => {
  api.setToday('2026-11-05');
  const days = lightBleeder();
  days['2026-10-29'] = { flow: 'light' };
  days['2026-10-30'] = { flow: 'light' }; // ended 6 days ago, 2 < baseline 4
  const ep = api.analyze(days, 'track', null).bleedEpisodes.at(-1);
  assert.equal(ep.classification, 'period');
  const early = lightBleeder();
  early['2026-10-14'] = { flow: 'light' };
  early['2026-10-15'] = { flow: 'light' }; // 19 days after 2026-09-25: not due
  assert.equal(api.analyze(early, 'track', null).bleedEpisodes.at(-1).reason, 'personal-baseline');
});


// ===========================================================================
// V263-V267 — the 'midcycle' symptomPatterns verdict (added 2026-11-23). Window: next real start
// minus (luteal+1) +-3 days; with no BBT that is POP_LUTEAL_DEFAULT=12, so nx-16 .. nx-10, inside
// the baseline nx-start+8 .. nx-8. Every fixture: four 28-day periods (3 completed cycles), two
// observed premenstrual days per cycle with no symptom (so the verdict is never 'insufficient' for
// lack of premenstrual observation). `energy` marks a day she was present with no symptom.
// ===========================================================================
const P_MID = ['2025-01-01', '2025-01-29', '2025-02-26', '2025-03-26'];
function midFixture({ midHits, midQuiet, restHits, restQuiet }) {
  // per completed cycle (nx = next start): mid days nx-16..nx-10, rest days nx-20..nx-17 and nx-9..nx-8.
  // Each argument is an array of 3 per-cycle counts.
  const d = pwStarts(P_MID);
  const MID = [-14, -13, -12, -11, -15, -16, -10], REST = [-20, -19, -9, -18, -8, -17];
  P_MID.slice(1).forEach((nx, c) => {
    const at = off => api.addISO(nx, off);
    [-3, -2].forEach(o => { d[at(o)] = { energy: 3 }; });
    MID.slice(0, midHits[c]).forEach(o => { d[at(o)] = { symptoms: ['headache'] }; });
    MID.slice(midHits[c], midHits[c] + midQuiet[c]).forEach(o => { d[at(o)] = { energy: 3 }; });
    REST.slice(0, restHits[c]).forEach(o => { d[at(o)] = { symptoms: ['headache'] }; });
    REST.slice(restHits[c], restHits[c] + restQuiet[c]).forEach(o => { d[at(o)] = { energy: 3 }; });
  });
  api.setToday('2025-04-05');
  return api.analyze(d, 'track', null).symptomPatterns.find(p => p.id === 'headache');
}

test('analyze V263: a symptom logged mid-cycle every cycle is "midcycle", not "recurring" (not cycle-linked)', () => {
  // Before 2026-11-23 this exact history was labelled 'recurring' and she read "not related to any
  // phase of the cycle".
  const p = midFixture({ midHits: [2, 2, 2], midQuiet: [1, 1, 1], restHits: [0, 0, 0], restQuiet: [3, 3, 3] });
  assert.equal(p.pattern, 'midcycle');
  assert.equal(p.cycles, 3);
});

test('analyze V264: the same symptom spread evenly across the cycle stays "recurring"', () => {
  const p = midFixture({ midHits: [2, 2, 2], midQuiet: [2, 2, 2], restHits: [2, 2, 2], restQuiet: [2, 2, 2] });
  assert.equal(p.pattern, 'recurring');
});

test('analyze V265: SYMPTOM_PATTERN_MID_MIN_HITS boundary — 2 mid-cycle symptom days are not enough, 3 are', () => {
  const two = midFixture({ midHits: [1, 1, 0], midQuiet: [2, 2, 3], restHits: [0, 0, 0], restQuiet: [3, 3, 3] });
  assert.notEqual(two.pattern, 'midcycle');
  const three = midFixture({ midHits: [1, 1, 1], midQuiet: [2, 2, 2], restHits: [0, 0, 0], restQuiet: [3, 3, 3] });
  assert.equal(three.pattern, 'midcycle');
});

test('analyze V266: SYMPTOM_PATTERN_MID_DOMINANCE boundary — exactly 2x the rest of the baseline is "midcycle", 1.5x is not', () => {
  // mid 6/12 = 0.5; rest 3/12 = 0.25 -> exactly 2x
  const at2 = midFixture({ midHits: [2, 2, 2], midQuiet: [2, 2, 2], restHits: [1, 1, 1], restQuiet: [3, 3, 3] });
  assert.equal(at2.pattern, 'midcycle');
  // mid 6/12 = 0.5; rest 4/12 = 0.33 -> 1.5x: frequent across the whole baseline, so 'recurring'
  const at15 = midFixture({ midHits: [2, 2, 2], midQuiet: [2, 2, 2], restHits: [2, 1, 1], restQuiet: [2, 3, 3] });
  assert.equal(at15.pattern, 'recurring');
});

test('analyze V267: a mid-cycle cluster seen in only ONE cycle is never "midcycle" (no single-cycle claims)', () => {
  // One cycle with the symptom is below the classifier's own >=2-cycle floor, so it is not listed at all.
  const p = midFixture({ midHits: [3, 0, 0], midQuiet: [0, 3, 3], restHits: [0, 0, 0], restQuiet: [3, 3, 3] });
  assert.equal(p, undefined);
});

test('analyze V268: hot_flash never gets "midcycle" — hotFlashNote still needs its positive "recurring" verdict', () => {
  const d = pwStarts(P_MID);
  P_MID.slice(1).forEach(nx => {
    const at = off => api.addISO(nx, off);
    [-3, -2, -20, -19, -9].forEach(o => { d[at(o)] = { energy: 3 }; });
    [-14, -13, -12].forEach(o => { d[at(o)] = { symptoms: ['hot_flash'] }; });
  });
  api.setToday('2025-04-05');
  const p = api.analyze(d, 'track', null).symptomPatterns.find(x => x.id === 'hot_flash');
  assert.notEqual(p.pattern, 'midcycle');
});


test('analyze V269: SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM boundary — 2x is "premenstrual", 1.56x is "insufficient", never "recurring"', () => {
  // 2026-11-23: the premenstrual claim needs 2x; 1.3x-2x means "ahead, but not enough to say" and must
  // NOT fall through to 'recurring' (= "not cycle-linked"). Per observable cycle: 4 premenstrual
  // symptom days + 2 period days observed -> 0.667; baseline 2 of 6 -> 0.333 (exactly 2x) or 3 of 7
  // -> 0.429 (1.56x).
  const S = ['2025-01-01','2025-01-29','2025-02-26','2025-03-26','2025-04-23','2025-05-21'];
  api.setToday('2025-06-10');
  const at2 = api.analyze(cyclicSymptom(S, 'bloating', 4, 2, 6), 'track', null).symptomPatterns.find(x => x.id === 'bloating');
  assert.equal(at2.pattern, 'premenstrual');
  const below = api.analyze(cyclicSymptom(S, 'bloating', 4, 3, 7), 'track', null).symptomPatterns.find(x => x.id === 'bloating');
  assert.ok(below.premMean / below.baseMean > 1.3 && below.premMean / below.baseMean < 2, 'the fixture must sit inside the band');
  assert.equal(below.pattern, 'insufficient');
});

// 2026-12-05 (worklist item 1): logged mucus / a positive LH may only move the fertile-window START
// EARLIER than the calendar rule, never later. Sensiplan ends the pre-ovulatory infertile phase at the
// calendar rule OR the first non-dry mucus, WHICHEVER COMES FIRST; a "dry" observation outside the
// calendar rule is not evidence of infertility. The engine used to REPLACE the calendar start with the
// first non-dry mucus / positive-LH day, so a user who logged dry days then sticky mucus on day 13 got
// a later start (day 13) than a user who logged nothing (day 9) — in `prevent` too.
const regular28 = () => {
  const d = {};
  ['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26', '2026-04-23'].forEach(s => {
    for (let i = 0; i < 5; i++) d[api.addISO(s, i)] = { flow: 'medium' };
  });
  return d; // today = cycle day 14 of the fifth cycle (2026-05-06)
};
const LAST = '2026-04-23';
const cday = n => api.addISO(LAST, n - 1);

for (const goal of ['track', 'prevent']) {
  test(`analyze V270 (${goal}): dry days then sticky mucus on cycle day 13 keep the calendar start, not day 13`, () => {
    api.setToday(cday(14));
    const base = api.analyze(regular28(), goal, null);
    assert.equal(base.fertileStart, cday(9), 'fixture: the no-signs calendar start is cycle day 9');
    const d = regular28();
    for (let n = 6; n <= 12; n++) d[cday(n)] = { mucus: 'dry' };
    d[cday(13)] = { mucus: 'sticky' };
    const a = api.analyze(d, goal, null);
    assert.equal(a.fertileStart, cday(9));
    assert.ok(a.fertileEnd >= cday(14), 'the sign-opened window still runs to tomorrow');
    api.setToday(null);
  });

  test(`analyze V271 (${goal}): a late positive LH keeps the calendar start; an EARLY sign still moves it earlier`, () => {
    api.setToday(cday(14));
    const late = regular28();
    late[cday(13)] = { lh: 'positive' };
    assert.equal(api.analyze(late, goal, null).fertileStart, cday(9));
    const early = regular28();
    early[cday(7)] = { mucus: 'sticky' };
    assert.equal(api.analyze(early, goal, null).fertileStart, cday(7), 'a sign before the calendar start opens the window earlier');
    api.setToday(null);
  });

  // Worklist 2026-12-05 item 9: «حسِ نم» (Sensiplan's `f`, felt but nothing seen) ends the pre-ovulatory
  // infertile phase like any non-dry value, so a moist day BEFORE the calendar start opens the window there.
  test(`analyze V272 (${goal}): a moist sensation before the calendar start opens the window that day`, () => {
    api.setToday(cday(14));
    const d = regular28();
    for (let n = 5; n <= 6; n++) d[cday(n)] = { mucus: 'dry' };
    d[cday(7)] = { mucus: 'moist' };
    assert.equal(api.analyze(d, goal, null).fertileStart, cday(7));
    api.setToday(null);
  });
}

// Worklist 2026-12-05 item 2a: the calendar window had a floor of cycle day 8 (Math.max(7,…)) with no
// source — the Standard Days Method's day 8, valid only for 26–32-day cycles — so in a short cycle the
// whole window sat AFTER the estimated ovulation. Removing the floor puts the start ≥ 5 days before it.
for (const L of [21, 24]) {
  test(`analyze V274 (${L}-day, prevent): the calendar window starts at least 5 days before estimated ovulation`, () => {
    const start = '2026-03-02', today = api.addISO(start, 5 * L + 2);
    const d = {};
    for (let c = 0; c <= 5; c++) for (let i = 0; i < 4; i++) d[api.addISO(start, c * L + i)] = { flow: 'medium' };
    api.setToday(today);
    const a = api.analyze(d, 'prevent', null);
    api.setToday(null);
    assert.equal(a.cycleLength, L, 'fixture: a regular cycle of this length');
    assert.ok(api.diff(a.fertileStart, a.ovulation) >= 5,
      `window starts ${a.fertileStart}, estimated ovulation ${a.ovulation}: under 5 days before it`);
  });
}

// Worklist 2026-12-05 item 2b (+ addendum): in CONSERVATIVE mode the calendar window is the classic calendar
// rule over her last six filtered intervals — start = shortest − 19, end = longest − 11 (cycle days). The
// average-based window missed early fertile days in ~4 of 10 irregular cycles and could CLOSE before
// ovulation. `track` keeps the average-based estimate.
function fromIntervals(intervals, todayCycleDay = 3) {
  const d = {};
  let start = '2026-01-05';
  const starts = [start];
  for (const L of intervals) { start = api.addISO(start, L); starts.push(start); }
  for (const st of starts) for (let i = 0; i < 4; i++) d[api.addISO(st, i)] = { flow: 'medium' };
  return { days: d, today: api.addISO(start, todayCycleDay - 1), lastStart: start };
}
const cdOf = (lastStart, iso) => api.diff(lastStart, iso) + 1;

test('analyze V275 (prevent, irregular): the calendar window runs from shortest − 19 to longest − 11', () => {
  const intervals = [26, 34, 29, 24, 36, 31];
  const { days, today, lastStart } = fromIntervals(intervals);
  api.setToday(today);
  const a = api.analyze(days, 'prevent', null);
  api.setToday(null);
  assert.deepEqual(a.cycleIntervals.slice(-6), intervals, 'fixture: nothing filtered out');
  assert.equal(cdOf(lastStart, a.fertileStart), 24 - 19, 'start = shortest − 19');
  assert.equal(cdOf(lastStart, a.fertileEnd), 36 - 11, 'end = longest − 11');
  assert.ok(a.fertileEnd >= a.ovulation, 'a calendar-only prevent window never closes before the estimated ovulation');
});

test('analyze V276 (track, irregular): the window stays the average-based estimate', () => {
  const { days, today, lastStart } = fromIntervals([26, 34, 29, 24, 36, 31]);
  api.setToday(today);
  const a = api.analyze(days, 'track', null);
  api.setToday(null);
  assert.equal(a.fertileWindowMode, 'estimate');
  assert.equal(cdOf(lastStart, a.fertileStart), Math.max(0, a.cycleLength - 20) + 1);
  assert.equal(cdOf(lastStart, a.fertileEnd), Math.max(0, a.cycleLength - 13) + 1);
});

test('analyze V277 (prevent): longest − 11 never runs the window into the predicted next period', () => {
  // Fewer than four intervals are not IQR-filtered, so the 40 stays; the weighted average sits near 26.
  const { days, today, lastStart } = fromIntervals([40, 22, 22]);
  api.setToday(today);
  const a = api.analyze(days, 'prevent', null);
  api.setToday(null);
  assert.ok(40 - 11 > a.cycleLength, `fixture: longest − 11 is past the predicted period (cycleLength ${a.cycleLength})`);
  assert.ok(a.fertileEnd < a.nextStart, `window ends ${a.fertileEnd}, predicted period ${a.nextStart}`);
  assert.equal(a.fertileEnd, api.addISO(a.nextStart, -1), 'capped at the day before the predicted period');
  assert.equal(cdOf(lastStart, a.fertileStart), Math.max(1, 22 - 19), 'start still = shortest − 19');
});

// Item 9: moist is the LOWEST quality rung, so it can be Peak Day only when nothing better was seen.
test('analyze V273: moist never becomes Peak Day over a later sticky day', () => {
  api.setToday(cday(14));
  const d = regular28();
  d[cday(10)] = { mucus: 'sticky' };
  d[cday(11)] = { mucus: 'moist' };
  d[cday(12)] = { mucus: 'moist' };
  assert.equal(api.analyze(d, 'track', null).mucusPeakDate, cday(10), 'sticky outranks moist even though moist is later');
  const onlyMoist = regular28();
  onlyMoist[cday(11)] = { mucus: 'moist' };
  onlyMoist[cday(12)] = { mucus: 'moist' };
  assert.equal(api.analyze(onlyMoist, 'track', null).mucusPeakDate, cday(12), 'with nothing better seen, the last moist day is the peak');
  api.setToday(null);
});
