// Phase 5 vectors — DRSP_ITEM_LEVEL_SPEC.md §7.4 (Insights aggregation) and §7.5 (doctor-question
// routing). Both surfaces share one aggregation function (src/drsp.jsx's summarizeDrspItems) so
// they can't silently disagree about what counts as "a pattern" — tested directly here rather than
// through each UI consumer, plus one true end-to-end check through the real engine + components.jsx.
//
// components.jsx has no jsdom/React-render dependency for the functions under test here
// (buildDoctorQuestions, generateMedicalBrief, generateYearMedicalBrief are plain data functions),
// so it's bundled headlessly with esbuild — same approach as drsp-catalog.test.js for drsp.jsx.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

async function loadModules() {
  const entry = `
    import { summarizeDrspItem, summarizeDrspItems, drspDoctorTier, DRSP_DOMAIN_LABEL_KEYS } from '../src/drsp.jsx';
    import { buildDoctorQuestions } from '../src/components.jsx';
    import { generateMedicalBrief, generateYearMedicalBrief } from '../src/deferredPanels.jsx';
    import { t } from '../src/i18n.js';
    globalThis.__M = { summarizeDrspItem, summarizeDrspItems, drspDoctorTier, DRSP_DOMAIN_LABEL_KEYS, buildDoctorQuestions, generateMedicalBrief, generateYearMedicalBrief, t };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__M;
}

let M;
test('load drsp.jsx + components.jsx (headless, no jsdom needed)', async () => {
  M = await loadModules();
  assert.equal(typeof M.summarizeDrspItems, 'function');
  assert.equal(typeof M.buildDoctorQuestions, 'function');
});

// ─────────────────────────────────────────────────────────────────────────────
// summarizeDrspItem — the three aggregate states and the >=2-evaluated-spans gate
// ─────────────────────────────────────────────────────────────────────────────

test('summarizeDrspItem: 0 evaluated spans -> insufficient', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [] });
  assert.equal(r.state, 'insufficient');
  assert.equal(r.evaluated, 0);
  assert.equal(r.passed, 0);
});

test('summarizeDrspItem: 1 evaluated span (below the >=2 gate) -> insufficient even if it passed', () => {
  // Mirrors symptomPatterns' present.length<2 "single coincidence gets no label" rule.
  const r = M.summarizeDrspItem({ n: 11, spans: [{ onset: 'a', verdict: 'pass' }] });
  assert.equal(r.state, 'insufficient');
});

test('summarizeDrspItem: exactly 2 evaluated spans, 1 pass -> pattern (N/M shown honestly, not requiring unanimity)', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'fail' }] });
  assert.equal(r.state, 'pattern');
  assert.equal(r.passed, 1);
  assert.equal(r.evaluated, 2);
});

test('summarizeDrspItem: >=2 evaluated spans, 0 pass -> no-pattern, never conflated with insufficient', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [{ onset: 'a', verdict: 'fail' }, { onset: 'b', verdict: 'fail' }] });
  assert.equal(r.state, 'no-pattern');
  assert.equal(r.passed, 0);
});

// ─────────────────────────────────────────────────────────────────────────────
// summarizeDrspItem — 'persistent' (2026-07-28 fix): the PME-shaped signature (severe, dim 1,
// but never clearing after menses, dim 4) among failing spans. A read of engine.js's existing
// per-span `dims` output, not new math — see the comment above summarizeDrspItem in drsp.jsx.
// ─────────────────────────────────────────────────────────────────────────────

test("summarizeDrspItem: >=2 evaluated, 0 pass, but a failing span is severe-and-never-clears -> persistent, not no-pattern", () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
    { onset: 'b', verdict: 'fail', dims: { severity: false, duration: false, change: false, clearance: true } },
  ] });
  assert.equal(r.state, 'persistent');
  assert.equal(r.persistent, 1, 'only span a matches the severity-without-clearance signature');
  assert.equal(r.passed, 0);
});

test('summarizeDrspItem: a failing span that IS severe but also clears (dims.clearance true) does not count as persistent', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true } },
    { onset: 'b', verdict: 'fail', dims: { severity: false, duration: false, change: false, clearance: true } },
  ] });
  assert.equal(r.state, 'no-pattern', 'severity alone, without a clearance failure, is not the PME signature');
  assert.equal(r.persistent, 0);
});

test('summarizeDrspItem: a passing span takes precedence over a co-occurring persistent-shaped failing span -> pattern wins', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'pass', dims: { severity: true, duration: true, change: true, clearance: true } },
    { onset: 'b', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
  ] });
  assert.equal(r.state, 'pattern', 'a genuine full C-PASS pass is the stronger, more actionable finding');
});

test('summarizeDrspItem: fewer than 2 evaluated spans stays insufficient even if the lone span is persistent-shaped', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
  ] });
  assert.equal(r.state, 'insufficient', 'the >=2-evaluated gate applies before the persistent check, same as pattern');
});

test('summarizeDrspItem: insufficient spans do not count toward the evaluated total', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'insufficient' }, { onset: 'c', verdict: 'insufficient' },
  ] });
  // Only 1 evaluated span (a) -> below the >=2 gate, regardless of how many total spans exist.
  assert.equal(r.state, 'insufficient');
  assert.equal(r.evaluated, 1);
});

test('summarizeDrspItems: joins domain/label from the catalog and drops unknown item numbers defensively', () => {
  const drspItems = [
    { n: 4, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }, // anxiety
    { n: 999, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }, // not a real item
  ];
  const r = M.summarizeDrspItems(drspItems);
  assert.equal(r.length, 1, 'the unknown item number must be dropped, not thrown or fabricated');
  assert.equal(r[0].n, 4);
  assert.equal(r[0].domain, 'anxiety');
  assert.equal(M.t(r[0].labelKey), 'اضطراب و تنش');
});

test('summarizeDrspItems: null/undefined input returns an empty array, never throws', () => {
  assert.deepEqual(M.summarizeDrspItems(null), []);
  assert.deepEqual(M.summarizeDrspItems(undefined), []);
});

// ─────────────────────────────────────────────────────────────────────────────
// drspDoctorTier — the domain precedence for the doctor-question slot
// ─────────────────────────────────────────────────────────────────────────────

test('drspDoctorTier: core emotional < functional/behavioral < physical, unknown domain sorts last', () => {
  assert.ok(M.drspDoctorTier('depression') < M.drspDoctorTier('interest'));
  assert.ok(M.drspDoctorTier('anger') < M.drspDoctorTier('physical'));
  assert.ok(M.drspDoctorTier('sleep') < M.drspDoctorTier('physical'));
  assert.equal(M.drspDoctorTier('depression'), M.drspDoctorTier('anxiety'));
  assert.equal(M.drspDoctorTier('depression'), M.drspDoctorTier('mood_lability'));
  assert.equal(M.drspDoctorTier('depression'), M.drspDoctorTier('anger'));
  assert.equal(M.drspDoctorTier(null), Infinity);
  assert.equal(M.drspDoctorTier(undefined), Infinity);
});

// ─────────────────────────────────────────────────────────────────────────────
// buildDoctorQuestions — trigger, volume cap, precedence, crowd-out
// ─────────────────────────────────────────────────────────────────────────────

const baseArgs = { days: {}, cycleHistory: [], intervals: [], bleedEpisodes: [], isHighlyIrregular: false, developmentallyNormal: false, minCycle: 0, maxCycle: 0 };

test('buildDoctorQuestions: no drspItems -> unaffected, default fallback question still fires', () => {
  const q = M.buildDoctorQuestions({ ...baseArgs });
  assert.equal(q.length, 1);
  assert.ok(!q[0].q.includes('DRSP'));
});

test('buildDoctorQuestions: drspItems present but nothing reaches "pattern" -> no DRSP question added', () => {
  const drspItems = [{ n: 11, spans: [{ onset: 'a', verdict: 'insufficient' }] }];
  const q = M.buildDoctorQuestions({ ...baseArgs, drspItems });
  assert.equal(q.length, 1);
  assert.ok(!q[0].q.includes('DRSP'));
});

test('buildDoctorQuestions: an item that meets all four dimensions in >=2 evaluated spans triggers exactly one DRSP question', () => {
  const drspItems = [{ n: 4, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }, { onset: 'c', verdict: 'fail' }] }];
  const q = M.buildDoctorQuestions({ ...baseArgs, drspItems });
  assert.equal(q.length, 1);
  assert.ok(q[0].q.includes('اضطراب'), 'question must name the anxiety domain');
  assert.ok(q[0].ev.includes('۲') && q[0].ev.includes('۳'), 'evidence must show N of M honestly (2 of 3)');
});

test('buildDoctorQuestions: domain precedence — a core-emotional pattern beats a physical one', () => {
  const drspItems = [
    { n: 18, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }, // physical (breast tenderness)
    { n: 4, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'fail' }] },  // anxiety (core)
  ];
  const q = M.buildDoctorQuestions({ ...baseArgs, drspItems });
  assert.equal(q.length, 1, 'at most one DRSP question, even with two qualifying items');
  assert.ok(q[0].q.includes('اضطراب'), 'core-emotional domain must win the precedence tie');
});

test('buildDoctorQuestions: within the same tier, ties break deterministically (lowest canonical n) — not a severity ranking', () => {
  const drspItems = [
    { n: 4, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }, // anxiety, tier 1
    { n: 1, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }, // depression, tier 1, lower n
  ];
  const q = M.buildDoctorQuestions({ ...baseArgs, drspItems });
  assert.equal(q.length, 1);
  assert.ok(q[0].q.includes('احساسات منفی'), 'depression (n=1) must win the tie over anxiety (n=4)');
});

test('buildDoctorQuestions: does not crowd out higher-priority findings — DRSP is dropped once 3 higher-priority slots are already full', () => {
  const days = { '2026-01-01': { pain: { severity: 3, location: 'pelvic' } }, '2026-01-02': { pain: { severity: 3, location: 'pelvic' } } };
  const drspItems = [{ n: 4, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }];
  const q = M.buildDoctorQuestions({
    days, cycleHistory: [{ periodLen: 9 }], intervals: [20, 40, 20, 40], bleedEpisodes: [],
    isHighlyIrregular: true, developmentallyNormal: false, minCycle: 20, maxCycle: 40,
    drspItems,
  });
  assert.equal(q.length, 3, 'severe pain + prolonged bleeding + irregularity already fill all 3 slots');
  assert.ok(q.every(x => !x.q.includes('DRSP') && !x.q.includes('اضطراب')), 'DRSP must not have displaced any higher-priority question');
});

test("buildDoctorQuestions: an item stuck at 'persistent' (severe, never clears) triggers a DRSP question with full-cycle-framed copy, never naming a condition", () => {
  const drspItems = [{ n: 4, spans: [
    { onset: 'a', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
    { onset: 'b', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
  ] }];
  const q = M.buildDoctorQuestions({ ...baseArgs, drspItems });
  assert.equal(q.length, 1);
  assert.ok(q[0].q.includes('اضطراب'), 'question must name the anxiety domain');
  assert.ok(q[0].q.includes('فقط به روزهای پیش از پریود محدود نباشن'), 'copy must ask about full-cycle-appropriate options, not luteal-only framing');
  assert.ok(!/PMDD|PME|اختلال/.test(q[0].q), 'must never name a diagnosis');
  assert.ok(q[0].ev.includes('۲') && q[0].ev.includes('۲'), 'evidence must show the persistent count honestly (2 of 2)');
});

test("buildDoctorQuestions: precedence — a 'pattern' item beats a co-existing 'persistent' item; still at most one DRSP question", () => {
  const drspItems = [
    { n: 4, spans: [ // anxiety, persistent only
      { onset: 'a', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
      { onset: 'b', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: false } },
    ] },
    { n: 18, spans: [ // physical (breast tenderness), genuine pattern
      { onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' },
    ] },
  ];
  const q = M.buildDoctorQuestions({ ...baseArgs, drspItems });
  assert.equal(q.length, 1, 'never both a pattern and a persistent DRSP question in the same brief');
  assert.ok(q[0].q.includes('روزهای قبل از پریودم') && !q[0].q.includes('فقط به روزهای پیش از پریود محدود نباشن'),
    "the 'pattern' copy (premenstrual framing) must win over the 'persistent' copy, even though persistent's domain (anxiety) outranks physical");
});

test('buildDoctorQuestions: with room to spare, DRSP coexists alongside a higher-priority finding', () => {
  const days = { '2026-01-01': { pain: { severity: 3, location: 'pelvic' } }, '2026-01-02': { pain: { severity: 3, location: 'pelvic' } } };
  const drspItems = [{ n: 4, spans: [{ onset: 'a', verdict: 'pass' }, { onset: 'b', verdict: 'pass' }] }];
  const q = M.buildDoctorQuestions({ ...baseArgs, days, drspItems });
  assert.equal(q.length, 2);
  assert.ok(q.some(x => x.q.includes('اضطراب')));
});

// ─────────────────────────────────────────────────────────────────────────────
// generateMedicalBrief / generateYearMedicalBrief — the real call sites, real engine output
// ─────────────────────────────────────────────────────────────────────────────

function fastPathDrspDays(eStarts) {
  // Reuses the same fast-path fixture shape as test/drsp-engine.test.js: core items rated daily
  // across each cold-start span, producing a genuine 'pass' verdict for the core domains. TWO
  // onsets are required, not one — summarizeDrspItems' aggregate gate needs >=2 EVALUATED spans
  // before a single-span 'pass' can surface as 'pattern' (see the summarizeDrspItem vectors above).
  const addISO = api.addISO;
  const days = {};
  eStarts.forEach(eStart => {
    for (let i = 0; i < 5; i++) days[addISO(eStart, i)] = { ...(days[addISO(eStart, i)] || {}), flow: i < 2 ? 'medium' : 'light' };
    const prem = []; for (let i = -7; i <= 1; i++) prem.push(addISO(eStart, i));
    const post = []; for (let i = 3; i <= 9; i++) post.push(addISO(eStart, i));
    const core = [1, 4, 5, 7];
    prem.forEach(d => core.forEach(n => { days[d] = { ...(days[d] || {}), drsp: { ...((days[d] || {}).drsp || {}), [String(n)]: 5 } }; }));
    post.forEach(d => core.forEach(n => { days[d] = { ...(days[d] || {}), drsp: { ...((days[d] || {}).drsp || {}), [String(n)]: 1 } }; }));
  });
  return days;
}

test('end-to-end: real analyze() output with a genuine DRSP pass (2 spans) flows through generateMedicalBrief into a doctor question', () => {
  api.setToday('2026-06-01');
  const days = fastPathDrspDays(['2026-03-08', '2026-04-08']);
  const a = api.analyze(days, 'track', null);
  const item1 = a.drspItems.find(x => x.n === 1);
  assert.equal(item1.spans.length, 2, 'sanity: real engine output has 2 evaluated spans for the core item');
  assert.ok(item1.spans.every(s => s.verdict === 'pass'));

  const brief = M.generateMedicalBrief(a, days, '2026-06-01', 'jalali');
  assert.ok(brief, 'brief must be generated (>=1 period logged)');
  assert.ok(brief.questions.some(q => q.q.includes('احساسات منفی')), 'depression (core, n=1, lowest tie-break) must produce the DRSP question end-to-end');
});

test('end-to-end: generateYearMedicalBrief passes drspItems:null — the same real pattern produces NO DRSP question in the per-year report', () => {
  api.setToday('2026-06-01');
  const days = fastPathDrspDays(['2026-03-08', '2026-04-08']);
  const a = api.analyze(days, 'track', null);
  const yearOf = iso => Number(iso.slice(0, 4));

  const yearBrief = M.generateYearMedicalBrief(a, days, 2026, yearOf, 'jalali', '2026-06-01');
  assert.ok(yearBrief, 'per-year brief must still be generated');
  assert.ok(!yearBrief.questions.some(q => q.q.includes('DRSP') || q.q.includes('احساسات منفی')),
    'per-year variant must never surface a DRSP question — DRSP spans are whole-history, per §7.5 point 2');
});

// ─────────────────────────────────────────────────────────────────────────────
// buildDoctorQuestions Priority 7b — vulvovaginal recurrence (added 2026-08-17)
// ─────────────────────────────────────────────────────────────────────────────

test('buildDoctorQuestions 7b: each vaginalSymptomNote pattern produces exactly one question, with the count interpolated', () => {
  const cases = [
    ['post-menstrual', 3, 'cycle', 'بعد از پریودم', 'سیکل اخیر'],
    ['premenstrual', 4, 'cycle', 'پیش از پریودم', 'سیکل اخیر'],
    ['persistent', 5, 'cycle', 'محدود نیست', 'سیکل اخیر'],
    ['no-cycle-anchor', 3, 'month', 'وضعیت فعلی‌ام', 'ماه اخیر'],
  ];
  for (const [pattern, count, unit, qNeedle, unitNeedle] of cases) {
    const q = M.buildDoctorQuestions({ ...baseArgs, vaginalSymptomNote: { pattern, count, unit, ids: ['vaginal_burning'], dryMucusContext: false } });
    const hit = q.filter(x => x.q.includes('واژن'));
    assert.equal(hit.length, 1, `${pattern}: expected exactly one vulvovaginal question`);
    assert.ok(hit[0].q.includes(qNeedle), `${pattern}: question text should match its branch`);
    // The evidence line must state the right UNIT. no-cycle-anchor counts calendar months, every
    // other branch counts cycles — printing "3 cycles" to a clinician for a postpartum user whose
    // predictions are suspended would be a fabricated cycle count, not a wording slip.
    assert.ok(hit[0].ev.includes(unitNeedle), `${pattern}: evidence must use the ${unit} unit`);
    // A '${n}' left unreplaced would print the literal placeholder into a clinical brief.
    assert.ok(!hit[0].ev.includes('$'), `${pattern}: placeholder must be interpolated, not printed`);
  }
});

test('buildDoctorQuestions 7b: the evidence line carries the WINDOW and never names a condition', () => {
  // The never-name-a-condition rule is a semantic constraint on this copy, not a tone preference —
  // CDC 2021 finds prior clinician-diagnosed VVC does not improve self-diagnosis, and unnecessary
  // OTC use delays treatment of other causes. See AGENTS.md's clinical-copy list entry.
  const BANNED = ['کاندیدا', 'قارچ', 'واژینوز', 'باکتریال', 'عفونت', 'آتروفی', 'درماتیت'];
  for (const pattern of ['post-menstrual', 'premenstrual', 'persistent', 'no-cycle-anchor']) {
    const q = M.buildDoctorQuestions({ ...baseArgs, vaginalSymptomNote: { pattern, count: 3, unit: 'cycle', ids: ['vaginal_burning'], dryMucusContext: false } });
    const hit = q.find(x => x.q.includes('واژن'));
    for (const word of BANNED) {
      assert.ok(!hit.q.includes(word) && !hit.ev.includes(word), `${pattern}: copy must not contain "${word}"`);
    }
  }
});

test('buildDoctorQuestions 7b: no note -> no vulvovaginal question, and an unknown pattern is ignored rather than crashing', () => {
  assert.equal(M.buildDoctorQuestions({ ...baseArgs }).filter(x => x.q.includes('واژن')).length, 0);
  assert.equal(M.buildDoctorQuestions({ ...baseArgs, vaginalSymptomNote: { pattern: 'something-new', count: 3 } })
    .filter(x => x.q.includes('واژن')).length, 0);
});
