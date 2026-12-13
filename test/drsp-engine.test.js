// Phase 4 engine vectors — DRSP_ITEM_LEVEL_SPEC.md §5, §6.4, §11.
//
// engine.js's DRSP_SCORED_NS/DRSP_CORE_NS are a DELIBERATE duplicate of src/drsp.jsx's DRSP_ITEMS
// catalog (n/scored/core fields only) rather than an import — engine.js stays dependency-free
// (AGENTS.md: "no React, no JSX"; it has zero imports). The first test below cross-checks the two
// so a future catalog edit can't silently desync the engine's math from the shipped item set.
//
// All dimension/adherence vectors below use a SINGLE cold-start span (no BBT, no prior history) so
// premA = onset-7, premB = onset+1 (a fixed 9-day premenstrual window) and postA/postB = onset+3
// .. onset+9 (always a fixed 7-day postmenstrual window). This keeps expected values easy to check
// by hand: premRequired = ceil(5/7*9) = 7, postRequired = ceil(5/7*7) = 5. Every scenario here was
// also verified by direct execution against the real engine before being written down.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const api = require('./extract-engine.js').loadEngine();

const addISO = api.addISO;

function baseDays(eStart) {
  const days = {};
  for (let i = 0; i < 5; i++) days[addISO(eStart, i)] = { flow: i < 2 ? 'medium' : 'light' };
  return days;
}
function windows(eStart) {
  const prem = []; for (let i = -7; i <= 1; i++) prem.push(addISO(eStart, i)); // 9 days
  const post = []; for (let i = 3; i <= 9; i++) post.push(addISO(eStart, i));  // 7 days
  return { prem, post };
}
function setDrsp(days, d, n, v) {
  days[d] = { ...(days[d] || {}), drsp: { ...((days[d] || {}).drsp || {}), [String(n)]: v } };
}
function itemVerdict(r, n) {
  const item = r.drspItems.find(x => x.n === n);
  return item && item.spans[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// Sync guard — engine.js's local DRSP sets vs. the real drsp.jsx catalog
// ─────────────────────────────────────────────────────────────────────────────

test('engine.js DRSP_SCORED_NS/DRSP_CORE_NS match src/drsp.jsx DRSP_ITEMS exactly', async () => {
  const entry = `
    import { DRSP_ITEMS, DRSP_CORE_IDS } from '../src/drsp.jsx';
    globalThis.__drspCatalog = { DRSP_ITEMS, DRSP_CORE_IDS };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { DRSP_ITEMS, DRSP_CORE_IDS } = globalThis.__drspCatalog;

  const catalogScored = new Set(DRSP_ITEMS.filter(i => i.scored).map(i => i.n));
  assert.deepEqual([...api.DRSP_SCORED_NS].sort((a, b) => a - b), [...catalogScored].sort((a, b) => a - b),
    'engine.js DRSP_SCORED_NS has drifted from drsp.jsx DRSP_ITEMS scored flags');

  // CORRECTED 2026-09-05. This used to compare DRSP_CORE_NS against DRSP_CORE_IDS — and that is
  // why the defect was invisible for as long as it was: DRSP_CORE_IDS is drsp.jsx's own SCREEN-1
  // grouping ("the 4 core items shown on screen 1"), so the guard was checking the screen-1 set
  // against itself and could never report the thing that was wrong. The adherence gate's question
  // is "did she rate a core-DOMAIN item", and `core: true` is the field that answers it.
  const catalogCore = new Set(DRSP_ITEMS.filter(i => i.core).map(i => i.n));
  assert.deepEqual([...api.DRSP_CORE_NS].sort((a, b) => a - b), [...catalogCore].sort((a, b) => a - b),
    'engine.js DRSP_CORE_NS has drifted from drsp.jsx DRSP_ITEMS core flags');
  assert.equal(catalogCore.size, 8, 'all four DSM-5 core domains contribute two items except anxiety');

  // And pin the distinction itself, so a future edit cannot quietly re-collapse the two concepts.
  assert.ok([...DRSP_CORE_IDS].every(n => catalogCore.has(n)),
    'the screen-1 fast path must be a SUBSET of the core-domain items');
  assert.notDeepEqual([...api.DRSP_CORE_NS].sort((a, b) => a - b), [...DRSP_CORE_IDS].sort((a, b) => a - b),
    'the adherence gate is a scoring rule and DRSP_CORE_IDS is a screen grouping — they are not the same set');
});

test('DRSP adherence: a user who only ever rates screen-2 core items is still scored', () => {
  // The regression this whole change exists for. Before 2026-09-05 this produced zero adherent
  // spans: she filled in the form every single day, on items her own app labels core, and got
  // nothing back — with no message explaining why, because the span is silently `continue`d.
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const { prem, post } = windows(eStart);

  const screen2Only = baseDays(eStart);
  const screen1Only = baseDays(eStart);
  [...prem, ...post].forEach(d => {
    [2, 3, 6, 8].forEach(n => setDrsp(screen2Only, d, n, 4));   // hopelessness, guilt, rejection, conflict
    [1, 4, 5, 7].forEach(n => setDrsp(screen1Only, d, n, 4));   // the old fast-path set
  });

  const r2 = api.analyze(screen2Only, 'track', null);
  const r1 = api.analyze(screen1Only, 'track', null);
  const rated2 = r2.drspItems.find(x => x.n === 2);
  const rated1 = r1.drspItems.find(x => x.n === 1);

  assert.ok(rated2 && rated2.spans.length > 0,
    'rating only screen-2 core items must produce a scored span');
  assert.equal(rated2.spans[0].premRatedDays, rated1.spans[0].premRatedDays,
    'the two core-item sets must be treated identically by the adherence gate');
});

// ─────────────────────────────────────────────────────────────────────────────
// Four C-PASS dimensions (§1, §6.4)
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP span: all four dimensions pass', () => {
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  prem.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 5); }); // item 1 = core, rated for adherence
  post.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 1); });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.drspSpans[0].adherent, true);
  const v = itemVerdict(r, 11);
  assert.equal(v.verdict, 'pass');
  assert.deepEqual(v.dims, { severity: true, duration: true, change: true, clearance: true });
});

test('DRSP span: fails ONLY dimension 4 (no clearance) — one high postmenstrual day', () => {
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  prem.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 5); });
  post.forEach((d, i) => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, i === 0 ? 4 : 1); });

  const r = api.analyze(days, 'track', null);
  const v = itemVerdict(r, 11);
  assert.equal(v.verdict, 'fail');
  assert.deepEqual(v.dims, { severity: true, duration: true, change: true, clearance: false });
});

test('DRSP span: fails ONLY dimension 3 (relative change ~29%, just under the 30% boundary)', () => {
  // premMean=4.44 (4,4,4,4,4,5,5,5,5), postMean=3 (all 3s, so dimension 4 clearance still passes),
  // userMaxRatingEver forced to 6 (denom=5) via one core-item rating of 6 -> change ~28.9% < 30.
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  const premVals = [4, 4, 4, 4, 4, 5, 5, 5, 5];
  prem.forEach((d, i) => { setDrsp(days, d, 1, i === 0 ? 6 : 2); setDrsp(days, d, 11, premVals[i]); });
  post.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 3); });

  const r = api.analyze(days, 'track', null);
  const v = itemVerdict(r, 11);
  assert.equal(v.verdict, 'fail');
  assert.deepEqual(v.dims, { severity: true, duration: true, change: false, clearance: true });
  assert.ok(v.premMean > v.postMean); // sanity: there IS a drop, just not a big enough one
});

test('DRSP span: denom=0 (nothing ever rated above 1) never throws and never NaN-passes dimension 3', () => {
  // Every drsp rating anywhere in this dataset is exactly 1 -> userMaxRatingEver=1 -> denom=0.
  // NOTE: because userMaxRatingEver's scope includes this item's own values, denom=0 forces
  // premMean===postMean here regardless (0/0 would already be NaN, and NaN>=30 is already false
  // in JS) — mutation-tested, and the explicit denom>0 guard doesn't change this test's outcome.
  // It's kept in engine.js anyway as a defensive, self-documenting guard rather than a reliance on
  // NaN-comparison semantics for a clinical decision (see the comment at the guard). This vector
  // exists to pin the observable behavior (no throw, no accidental pass) regardless of which code
  // path produces it.
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  prem.forEach(d => { setDrsp(days, d, 1, 1); setDrsp(days, d, 11, 1); });
  post.forEach(d => { setDrsp(days, d, 1, 1); setDrsp(days, d, 11, 1); });

  const r = api.analyze(days, 'track', null);
  const v = itemVerdict(r, 11);
  assert.equal(v.verdict, 'fail');
  assert.equal(v.dims.change, false);
  assert.equal(Number.isFinite(v.premMean), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Per-item sufficiency — the mandatory fail-open guard (§6.4)
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP item: rated fully premenstrually but NEVER postmenstrually -> insufficient, not a dimension-4 pass', () => {
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  prem.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 5); });
  post.forEach(d => { setDrsp(days, d, 1, 2); }); // core rated (span stays adherent); item 11 untouched

  const r = api.analyze(days, 'track', null);
  assert.equal(r.drspSpans[0].adherent, true, 'span itself must still be adherent (core-item based)');
  const v = itemVerdict(r, 11);
  assert.equal(v.verdict, 'insufficient', 'an unrated postmenstrual window must NOT read as perfect clearance');
});

test('DRSP item: 4-of-7 postmenstrual coverage yields insufficient (below the 5-of-7 threshold)', () => {
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  prem.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 5); });
  post.forEach(d => setDrsp(days, d, 1, 2));
  post.slice(0, 4).forEach(d => setDrsp(days, d, 11, 1)); // only 4 of 7

  const r = api.analyze(days, 'track', null);
  assert.equal(itemVerdict(r, 11).verdict, 'insufficient');
});

// ─────────────────────────────────────────────────────────────────────────────
// Span-level adherence gate (§6.4) — exclude entirely, never partially score
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP span: 4-of-9 premenstrual core-rated days (below the 7-of-9 threshold) excludes the span entirely', () => {
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  prem.slice(0, 4).forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 5); });
  post.forEach(d => { setDrsp(days, d, 1, 2); setDrsp(days, d, 11, 1); });

  const r = api.analyze(days, 'track', null);
  assert.equal(r.drspSpans[0].adherent, false);
  assert.equal(r.drspSpans[0].premRatedDays, 4);
  assert.equal(r.drspSpans[0].premRequired, 7);
  const item11 = r.drspItems.find(x => x.n === 11);
  assert.deepEqual(item11.spans, [], 'excluded span must not partially score any item');
});

// ─────────────────────────────────────────────────────────────────────────────
// Fast-path fixture (§7.2a) — the hybrid's realistic daily-use shape
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP fast-path fixture: core four rated daily, everything else blank -> 4 scored verdicts + 16 insufficient', () => {
  api.setToday('2026-04-01');
  const eStart = '2026-03-08';
  const days = baseDays(eStart);
  const { prem, post } = windows(eStart);
  const core = [1, 4, 5, 7];
  prem.forEach(d => core.forEach(n => setDrsp(days, d, n, 5)));
  post.forEach(d => core.forEach(n => setDrsp(days, d, n, 1)));

  const r = api.analyze(days, 'track', null);
  assert.equal(r.drspSpans[0].adherent, true);
  assert.equal(r.drspItems.length, 20, 'all 20 scored items always appear, even with no data');
  const scoredVerdicts = r.drspItems.map(x => x.spans[0].verdict);
  const definitive = scoredVerdicts.filter(v => v === 'pass' || v === 'fail');
  const insufficient = scoredVerdicts.filter(v => v === 'insufficient');
  assert.equal(definitive.length, 4, 'exactly the 4 core items get a real verdict');
  assert.equal(insufficient.length, 16, 'the other 16 scored items are honestly insufficient, not silently passed/failed');
  core.forEach(n => assert.equal(itemVerdict(r, n).verdict, 'pass'));
});

// ─────────────────────────────────────────────────────────────────────────────
// Long-luteal overlap clamp (§5) — the bug most likely to ship silently
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP span: premA is clamped to prev.start+10 when a measured long luteal phase would reach into the prior span\'s postmenstrual window', () => {
  api.setToday('2026-06-01');
  const prevStart = '2026-01-01';
  const days = {};
  for (let i = 0; i < 5; i++) days[addISO(prevStart, i)] = { flow: i < 2 ? 'medium' : 'light' };
  // Short follicular (firstHigh at day 9) + long luteal (17 days) -> firstHigh sits INSIDE the
  // previous span's own day-4-10 postmenstrual window (day 4..10), which is exactly the overlap
  // hazard §5 describes: a short-follicular, long-luteal cycle.
  for (let i = 0; i < 27; i++) {
    const iso = addISO(prevStart, i);
    const temp = i < 9 ? 36.30 + (i % 2) * 0.05 : 36.78 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
  }
  const eStart = addISO(prevStart, 26);
  for (let i = 0; i < 5; i++) days[addISO(eStart, i)] = { ...(days[addISO(eStart, i)] || {}), flow: i < 2 ? 'medium' : 'light' };

  const shift = api.detectThermalShift(days, prevStart, eStart);
  assert.ok(shift, 'fixture must actually produce a measured shift, or this vector tests nothing');
  // diff(a,b) = b - a in days (see engine.js), so a positive result means firstHigh is BEFORE prev.start+10.
  assert.ok(api.diff(shift.firstHigh, addISO(prevStart, 10)) > 0, 'firstHigh must fall BEFORE prev.start+10 for the clamp to be exercised');

  const r = api.analyze(days, 'track', null);
  const span2 = r.drspSpans.find(s => s.onset === eStart);
  assert.equal(span2.premA, addISO(prevStart, 10), 'clamp must raise premA to exactly prev.start+10');
  assert.notEqual(span2.premA, shift.firstHigh, 'the raw measured firstHigh must have been overridden, not coincidentally equal');

  // "the day is counted once": the previous span's postB and this span's (clamped) premA must be
  // adjacent with no gap and no overlap — postB=prev.start+9, premA=prev.start+10.
  const span1 = r.drspSpans.find(s => s.onset === prevStart);
  assert.equal(api.diff(span1.postB, span2.premA), 1, 'no day may feed both spans\' windows');
});

// ─────────────────────────────────────────────────────────────────────────────
// symptomPatterns non-interference (§7.3, §5) — DRSP data must not contaminate the tap-log classifier
// ─────────────────────────────────────────────────────────────────────────────

test('a user with a full DRSP history produces byte-identical symptomPatterns to the same user without one', () => {
  function buildLutealCohort(lutealTarget) {
    const days = {};
    let start = '2025-01-01';
    const L = 24;
    for (let c = 0; c < 4; c++) {
      for (let i = 0; i < 5; i++) days[addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
      const firstHighOffset = L - lutealTarget;
      for (let i = 0; i < L; i++) {
        const iso = addISO(start, i);
        const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
        days[iso] = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
      }
      start = addISO(start, L);
    }
    return { days, lastStart: start };
  }

  api.setToday('2026-01-01');
  const { days, lastStart } = buildLutealCohort(9);
  [15, 39, 63].forEach(off => {
    const iso = addISO('2025-01-01', off);
    days[iso] = { ...(days[iso] || {}), symptoms: [...((days[iso] || {}).symptoms || []), 'bloating'] };
  });
  api.setToday(addISO(lastStart, 5));
  const r1 = api.analyze(days, 'track', null);
  assert.ok(r1.symptomPatterns.some(p => p.id === 'bloating' && p.pattern === 'premenstrual'), 'fixture sanity check');

  const days2 = JSON.parse(JSON.stringify(days));
  Object.keys(days2).forEach(iso => { days2[iso].drsp = { 1: 4, 4: 3, 5: 2, 7: 5, 11: 6 }; });
  const r2 = api.analyze(days2, 'track', null);

  assert.deepEqual(r2.symptomPatterns, r1.symptomPatterns);
  // and DRSP itself DID produce real output on this data, so this isn't a vacuous "both empty" pass
  assert.ok(r2.drspItems.some(x => x.spans.some(s => s.verdict === 'pass' || s.verdict === 'fail')));
});

// ─────────────────────────────────────────────────────────────────────────────
// No data / no periods — must not throw, must produce empty-but-well-shaped output
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP: a user with no drsp data at all gets 20 scored items with empty spans, no throw', () => {
  api.setToday('2026-04-01');
  const days = baseDays('2026-03-08');
  const r = api.analyze(days, 'track', null);
  assert.equal(r.drspItems.length, 20);
  r.drspItems.forEach(item => assert.deepEqual(item.spans, []));
  assert.equal(r.drspSpans[0].adherent, false);
  assert.equal(r.drspSpans[0].premRatedDays, 0);
});
