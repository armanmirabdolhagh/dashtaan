// Tests for detectThermalShift() — vectors V1-V6, originally defined in
// §3.4 of the original engine spec (2026-06-23, an internal record). That spec's
// §2/§3 vectors still hold; its line numbers and analyze() sections do not — see AGENTS.md.
// These are the highest-risk tests in this suite: the 3-over-6 coverline rule, its two
// official exceptions, the disturbance-exclusion behavior, and the gap guard's actual
// boundary (which does NOT match a literal reading of its own code comment — see V6 below;
// do not "fix" this test to match the comment, the comment is wrong, not the test).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

test('detectThermalShift V1: clear shift (3rd reading >= coverline+0.2)', () => {
  const base = '2026-05-01';
  const temps = [36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95];
  const days = {};
  temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });

  const result = api.detectThermalShift(days, base, api.addISO(base, 15));
  assert.deepEqual(result, {
    shiftConfirmedOn: '2026-05-09',
    ovulationDate: '2026-05-06',
    strength: 'clear',
    coverline: 36.35,
    firstHigh: '2026-05-07',
    rule: 'standard',
    baselineDates: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06'],
  });
});

test('detectThermalShift V2: fewer than 6 clean readings -> null (density gate)', () => {
  const base = '2026-05-01';
  const days = {};
  [36.3, 36.35, 36.9].forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });

  assert.equal(api.detectThermalShift(days, base, api.addISO(base, 10)), null);
});

// 2026-09-29: this vector's EXPECTATION changed. The comment below explains that it used to confirm
// off index 4 (36.33) — one noise reading above a 4-reading coverline — while the intended rise is at
// index 6. Sensiplan's exceptions are defined against the full 6-reading coverline, so they no longer
// fire off a thin baseline; the scan now reaches index 6 and confirms the real rise there via
// exception 1 (36.50 is only +0.17, the 4th reading 36.60 confirms). firstHigh moved 05-05 -> 05-07.
// RENAMED 2026-09-20. This vector was called "exception 1 — low 3rd value" from the day it was
// written and does not test that branch: `rule` (added the same day) reports 'transientDrop'.
// Why the label was wrong: the intended reading of these temps puts the rise at index 6, but the
// coverline lands at 36.32 and index 4 (36.33) already clears it, so the scan reaches exception 2
// at i=4 and returns before exception 1 is ever evaluated. The vector is still worth keeping —
// it pins a real transient-drop path off a THIN (4-reading) baseline, which V4 does not — but it
// left exception 1 with no coverage at all until the vector below was added.
test('detectThermalShift V3: a thin baseline no longer confirms through an exception — the real rise does', () => {
  const base = '2026-05-01';
  const temps = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.55, 36.56, 36.50, 36.60];
  const days = {};
  temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });

  const result = api.detectThermalShift(days, base, api.addISO(base, 15));
  assert.deepEqual(result, {
    shiftConfirmedOn: '2026-05-10',
    ovulationDate: '2026-05-06',
    strength: 'weak',
    coverline: 36.33,
    firstHigh: '2026-05-07',
    rule: 'lowThirdValue',
    baselineDates: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06'],
  });
});

// 2026-09-29. A flat, monophasic cycle: 3 menstrual readings, then noise that happens to sit just above
// their max. Before the fix, exception 1 off the 3-reading baseline confirmed "ovulation" on cycle day
// 3 (firstHigh day 4). No reading anywhere is +0.2 above anything, so nothing may confirm.
// NEGATIVE CONTROL RUN: removing the `!baseWeak &&` guard from exception 1 makes this return
// rule 'lowThirdValue' with firstHigh 2026-05-04.
test('detectThermalShift: a thin baseline cannot confirm through exception 1 on a flat cycle', () => {
  const base = '2026-05-01';
  const temps = [36.30, 36.28, 36.31, 36.33, 36.34, 36.33, 36.35, 36.30, 36.32, 36.31, 36.34, 36.30];
  const days = {};
  temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });
  assert.equal(api.detectThermalShift(days, base, api.addISO(base, 15)), null);
});

// The exception-1 vector V3 was always believed to be. Constructed so the coverline cannot be
// cleared before the intended rise: the six baseline readings peak at 36.30 and none of them
// exceeds it, so the scan reaches i=6 with a=36.55, b=36.55, c=36.45 — above the coverline but
// only +0.15, under the +0.2 the standard rule demands — and the 4th reading (36.55, still above
// the coverline) is what confirms. NEGATIVE CONTROL RUN: raising c to 36.55 makes the standard
// rule fire instead and `rule` becomes 'standard', so this vector genuinely discriminates.
test('detectThermalShift: exception 1 — low 3rd value, confirmed by a 4th reading', () => {
  const base = '2026-05-01';
  const temps = [36.28, 36.30, 36.29, 36.27, 36.30, 36.28, 36.55, 36.55, 36.45, 36.55];
  const days = {};
  temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });

  const result = api.detectThermalShift(days, base, api.addISO(base, 15));
  assert.deepEqual(result, {
    shiftConfirmedOn: '2026-05-10',
    ovulationDate: '2026-05-06',
    strength: 'weak',
    coverline: 36.3,
    firstHigh: '2026-05-07',
    rule: 'lowThirdValue',
    baselineDates: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06'],
  });
});

test('detectThermalShift V4: exception 2 — transient single-day dip', () => {
  const base = '2026-05-01';
  const temps = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.50, 36.28, 36.55, 36.70];
  const days = {};
  temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });

  const result = api.detectThermalShift(days, base, api.addISO(base, 15));
  assert.deepEqual(result, {
    shiftConfirmedOn: '2026-05-10',
    ovulationDate: '2026-05-06',
    strength: 'weak',
    coverline: 36.33,
    firstHigh: '2026-05-07',
    rule: 'transientDrop',
    baselineDates: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06'],
  });
});

// 2026-12-22. Six readings of 36.3, then the four in the vector's name. The published exception lets
// only the 2nd or 3rd elevated reading dip, and the FOURTH reading must itself be 0.2 above the
// coverline. The first two used to confirm: one with its last reading below the coverline, one with its
// fourth only 0.1 above it. NEGATIVE CONTROL RUN: letting any of the three carry the +0.2 brings the
// second back, and counting the 4th as a possible dip as well brings the first back. Counting it alone
// changes nothing: a 4th reading that is 0.2 above cannot also be the dip.
const EXCEPTION_2_CASES = [
  { highs: [36.4, 36.6, 36.4, 36.2], rule: null, why: 'the 4th reading may not be the dip' },
  { highs: [36.4, 36.2, 36.6, 36.4], rule: null, why: 'the 4th reading is only 0.1 above' },
  { highs: [36.4, 36.2, 36.2, 36.6], rule: null, why: 'two dips' },
  { highs: [36.4, 36.2, 36.4, 36.5], rule: 'transientDrop', why: '2nd dips, 4th is 0.2 above' },
  { highs: [36.4, 36.4, 36.2, 36.5], rule: 'transientDrop', why: '3rd dips, 4th is 0.2 above' },
  { highs: [36.4, 36.4, 36.4, 36.4], rule: 'lowThirdValue', why: 'a slow rise still confirms: exception 1 is unchanged' },
];
for (const { highs, rule, why } of EXCEPTION_2_CASES) {
  test(`detectThermalShift exception 2: ${highs.join(' ')} over 36.3 -> ${rule} (${why})`, () => {
    const base = '2026-05-01';
    const days = {};
    [...Array(6).fill(36.3), ...highs].forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });
    const result = api.detectThermalShift(days, base, api.addISO(base, 15));
    assert.equal(result && result.rule, rule);
  });
}

test('detectThermalShift V5: disturbed reading is excluded as missing, not as data', () => {
  const base = '2026-05-01';
  // Same 6 baseline temps as V1/V3 (-> same coverline 36.32 once recombined with V3's
  // high-side temps is NOT what this test does; this reuses V1's high-side temps).
  const baseline = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30];
  const highSide = [36.80, 36.85, 36.90, 36.95];
  const temps = [...baseline, ...highSide];

  const daysClean = {};
  temps.forEach((t, i) => { daysClean[api.addISO(base, i)] = { bbt: t }; });
  const withoutDisturbance = api.detectThermalShift(daysClean, base, api.addISO(base, 15));

  const daysDisturbed = {};
  temps.forEach((t, i) => { daysDisturbed[api.addISO(base, i)] = { bbt: t }; });
  daysDisturbed[api.addISO(base, 6)].disturbances = ['illness']; // first "high" reading

  const withDisturbance = api.detectThermalShift(daysDisturbed, base, api.addISO(base, 15));

  // 2026-09-29: both results moved to the visible rise at index 6 (standard rule, 6-reading
  // coverline) — see V3's comment. The point of this vector is unchanged: dropping the disturbed
  // first-high reading shifts confirmation one reading later.
  assert.deepEqual(withoutDisturbance, {
    shiftConfirmedOn: '2026-05-09',
    ovulationDate: '2026-05-06',
    strength: 'clear',
    coverline: 36.33,
    firstHigh: '2026-05-07',
    rule: 'standard',
    baselineDates: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06'],
  });
  assert.deepEqual(withDisturbance, {
    shiftConfirmedOn: '2026-05-10', // shifted later: the disturbed reading was dropped from reads[]
    ovulationDate: '2026-05-07',
    strength: 'clear',
    coverline: 36.33,
    firstHigh: '2026-05-08',
    rule: 'standard',
    baselineDates: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06'],
  });
});

test('detectThermalShift: hormonalContraception flag also excludes a reading as missing', () => {
  // Same exclusion mechanism as `disturbances` — verify both branches of the OR are actually
  // wired, not just the disturbances one.
  const base = '2026-05-01';
  const baseline = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30];
  const highSide = [36.80, 36.85, 36.90, 36.95];
  const temps = [...baseline, ...highSide];
  const days = {};
  temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });
  days[api.addISO(base, 6)].hormonalContraception = true;

  const result = api.detectThermalShift(days, base, api.addISO(base, 15));
  // Same shifted-by-one-day pattern as the disturbances case in V5 (clean confirms 05-09).
  assert.equal(result.shiftConfirmedOn, '2026-05-10');
});

test('detectThermalShift V6: gap guard boundary — effective max gap is 10 days in this construction, not 12', () => {
  // Verified, intentional finding: the code comment says "12 days" but the
  // actual filter is `diff(baselineReadingDate, candidateDate) <= 12` applied PER baseline
  // reading. With 6 baseline readings spaced 1 day apart, the earliest baseline reading eats
  // into that budget before the candidate gap is even counted, so the *effective* usable gap
  // here is <=10, not <=12. Do not "fix" this test to expect a shift at gap=11 or gap=12 —
  // that would be reverting a verified, intentional finding back to a wrong assumption.
  function buildGapCase(gapDays) {
    const base = '2026-05-01';
    const days = {};
    [36.30, 36.32, 36.31, 36.29, 36.33, 36.30].forEach((t, i) => {
      days[api.addISO(base, i)] = { bbt: t };
    });
    const highStart = 5 + gapDays;
    [36.80, 36.85, 36.90, 36.95].forEach((t, i) => {
      days[api.addISO(base, highStart + i)] = { bbt: t };
    });
    return days;
  }

  const gap10 = buildGapCase(10);
  assert.notEqual(
    api.detectThermalShift(gap10, '2026-05-01', api.addISO('2026-05-01', 30)),
    null,
    'gap of 10 days should still confirm a shift'
  );

  for (const gap of [11, 12, 13, 14]) {
    const days = buildGapCase(gap);
    const result = api.detectThermalShift(days, '2026-05-01', api.addISO('2026-05-01', 30));
    assert.equal(result, null, `gap of ${gap} days should fail the baseline-density filter`);
  }
});

// The contract the chart's baseline band depends on: `baselineDates` is not decoration, it is the
// exact set the coverline was taken as the MAXIMUM of. A band drawn from a re-derived set could
// disagree with the line above it, which is the failure this pins.
test('detectThermalShift: the coverline IS the maximum of baselineDates, in every branch', () => {
  const base = '2026-05-01';
  const cases = [
    [36.30, 36.35, 36.32, 36.28, 36.31, 36.33, 36.80, 36.85, 36.90, 36.95],  // standard
    [36.28, 36.30, 36.29, 36.27, 36.30, 36.28, 36.55, 36.55, 36.45, 36.55],  // exception 1
    [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.50, 36.28, 36.55, 36.70],  // exception 2
  ];
  const seen = new Set();
  for (const temps of cases) {
    const days = {};
    temps.forEach((t, i) => { days[api.addISO(base, i)] = { bbt: t }; });
    const result = api.detectThermalShift(days, base, api.addISO(base, 15));
    assert.ok(result, 'each case must confirm a shift');
    seen.add(result.rule);
    const max = Math.max(...result.baselineDates.map(iso => days[iso].bbt));
    assert.equal(max, result.coverline,
      `${result.rule}: coverline ${result.coverline} is not the max of baselineDates (${max})`);
    assert.ok(result.baselineDates.length >= 3 && result.baselineDates.length <= 6,
      `${result.rule}: baselineDates must hold 3-6 readings, got ${result.baselineDates.length}`);
    assert.ok(result.baselineDates.every(iso => iso < result.firstHigh),
      `${result.rule}: every baseline reading must PRECEDE the first elevated reading`);
  }
  assert.deepEqual([...seen].sort(), ['lowThirdValue', 'standard', 'transientDrop'],
    'all three confirmation paths must be covered, or this test proves less than it claims');
});
