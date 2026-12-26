// Priority 5 ("unexplained spotting" / intermenstrual bleeding) regression vectors — added
// 2026-08-17 alongside the fix for it being DEAD CODE. Its exclusion set previously enumerated
// every reason classifyRuns can attach to a spotting episode, so the filter was always empty and
// the question had never fired for any user.
//
// These vectors exist because the naive fix (just deleting 'spotting-only' from the set) was
// measured and found to fire on benign day-14 ovulation spotting exactly as readily as on erratic
// intermenstrual bleeding — the engine had to learn to tell them apart first. The pairs below are
// the discrimination that fix bought: same bleeding volume, different meaning, different verdict.
//
// components.jsx has no jsdom/React-render dependency for buildDoctorQuestions (it's a plain data
// function), so it's bundled headlessly with esbuild — same approach as drsp-insights.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

// Substring unique to Priority 5's question copy.
const P5 = 'چند بار خارج از زمان پریود لکه‌بینی';

async function loadComponents() {
  const entry = `
    import { buildDoctorQuestions } from '../src/components.jsx';
    globalThis.__M = { buildDoctorQuestions };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  const mod = 'data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64');
  await import(mod);
  return globalThis.__M;
}

let M;
test('load components.jsx (headless)', async () => {
  M = await loadComponents();
  assert.equal(typeof M.buildDoctorQuestions, 'function');
});

// ---- fixtures -------------------------------------------------------------------------------
function cycles(nCycles, withBbt) {
  const days = {};
  for (let c = 0; c < nCycles; c++) {
    const s = api.addISO('2026-01-01', c * 28);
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
// Erratic intermenstrual bleeding: 2-day bleeds at scattered, non-ovulatory cycle days.
function erratic(days) {
  [[1, 6], [2, 21], [3, 24], [4, 8]].forEach(([c, off]) => {
    for (let k = 0; k < 2; k++) {
      const iso = api.addISO('2026-01-01', c * 28 + off + k);
      days[iso] = { ...(days[iso] || {}), flow: 'spotting' };
    }
  });
  return days;
}
// Textbook benign ovulation spotting: one spotting day at cycle day 14.
function midCycle(days) {
  [1, 2, 3].forEach(c => {
    const iso = api.addISO('2026-01-01', c * 28 + 13);
    days[iso] = { ...(days[iso] || {}), flow: 'spotting' };
  });
  return days;
}

function firesP5(days, analyzeArgs = ['track', null]) {
  api.setToday('2026-07-15');
  const a = api.analyze(days, ...analyzeArgs);
  const intervals = (a.cycleHistory || []).map(c => c.cycleLen).filter(Boolean);
  const qs = M.buildDoctorQuestions({
    days, cycleHistory: a.cycleHistory, intervals, bleedEpisodes: a.bleedEpisodes,
    isHighlyIrregular: a.isHighlyIrregular, developmentallyNormal: a.developmentallyNormal,
    minCycle: a.minCycle, maxCycle: a.maxCycle,
    ovulationPatternNote: a.ovulationPatternNote, hotFlashNote: a.hotFlashNote,
    spottingPatternNote: a.spottingPatternNote, vaginalSymptomNote: a.vaginalSymptomNote,
    avgLuteal: a.avgLuteal, drspItems: a.drspItems,
    perimenopauseEarlySignal: a.perimenopauseEarlySignal,
    perimenopauseLateSignal: a.perimenopauseLateSignal,
    ovulatoryCycles: a.ovulatoryCycles, contraception: a.contraception,
  });
  return qs.some(q => q.q.includes(P5));
}

// ---- the question is reachable at all (the actual dead-code regression) ----------------------
test('P5-1: the priority is REACHABLE — erratic intermenstrual bleeding in an adult with ovulation evidence fires it', () => {
  assert.equal(firesP5(erratic(cycles(6, true))), true);
});

// ---- benign patterns must stay silent -------------------------------------------------------
test('P5-2: textbook day-14 ovulation spotting with a confirmed thermal shift does NOT fire (reason resolves to ovulation-anchored)', () => {
  const days = midCycle(cycles(6, true));
  api.setToday('2026-07-15');
  const a = api.analyze(days, 'track', null);
  a.bleedEpisodes.filter(e => e.classification === 'spotting')
    .forEach(e => assert.equal(e.reason, 'ovulation-anchored', 'precondition: the engine must have attributed these'));
  assert.equal(firesP5(days), false);
});

test('P5-3: day-14 spotting corroborated by mucus/LH instead of BBT also does NOT fire (fertile-signal)', () => {
  const days = cycles(6, false);
  [1, 2, 3].forEach(c => {
    days[api.addISO('2026-01-01', c * 28 + 13)] = { flow: 'spotting', mucus: 'eggwhite', lh: 'positive' };
  });
  assert.equal(firesP5(days), false);
});

test('P5-4: COVERAGE GATE — identical day-14 spotting with no BBT/mucus/LH at all does NOT fire; with no ovulation evidence "unexplained" would report the app\'s blind spot as a finding', () => {
  const days = midCycle(cycles(6, false));
  api.setToday('2026-07-15');
  assert.equal(api.analyze(days, 'track', null).ovulatoryCycles, 0, 'precondition: no ovulation evidence');
  assert.equal(firesP5(days), false);
});

test('P5-5: COVERAGE GATE is what suppresses P5-4, not the episode count — the same no-evidence user with ERRATIC bleeding is also silent (documented under-capture, not an oversight)', () => {
  const days = erratic(cycles(6, false));
  api.setToday('2026-07-15');
  const a = api.analyze(days, 'track', null);
  assert.equal(a.ovulatoryCycles, 0);
  assert.ok(a.bleedEpisodes.filter(e => e.classification === 'spotting').length >= 2,
    'precondition: enough episodes that only the coverage gate can be holding it back');
  assert.equal(firesP5(days), false);
});

// ---- confounded populations must stay silent ------------------------------------------------
test('P5-6: SUPPRESSION — the same erratic pattern on hormonal contraception does NOT fire (breakthrough bleeding is an expected effect of the method)', () => {
  const days = erratic(cycles(6, true));
  assert.equal(firesP5(days), true, 'precondition: this fixture fires without a contraception state');
  assert.equal(
    firesP5(days, ['track', null, false, null, null, { method: 'shortActing', since: '2025-06-01' }]),
    false
  );
});

test('P5-7: SUPPRESSION — the same erratic pattern in an adolescent (cycleStage "new") does NOT fire (anovulatory cycles are expected post-menarche)', () => {
  const days = erratic(cycles(6, true));
  assert.equal(firesP5(days, ['track', 'new']), false);
});

// ---- the exclusion set still excludes what it should -----------------------------------------
test('P5-8: every reason the classifier can ATTRIBUTE stays excluded — a user whose only spotting is attributed never fires it', () => {
  // premenstrual-precursor: attributed (impending flow), and covered by Priority 7 instead.
  // Placed 4 and 3 days before onset, NOT immediately adjacent: a spotting day touching the flow
  // run is part of that same bleed (Pass 1 groups adjacent days regardless of tier), which is
  // correct behaviour and would leave no separate spotting episode to test.
  const days = cycles(6, true);
  [1, 2, 3].forEach(c => {
    const s = api.addISO('2026-01-01', c * 28);
    days[api.addISO(s, -4)] = { ...(days[api.addISO(s, -4)] || {}), flow: 'spotting' };
    days[api.addISO(s, -3)] = { ...(days[api.addISO(s, -3)] || {}), flow: 'spotting' };
  });
  api.setToday('2026-07-15');
  const a = api.analyze(days, 'track', null);
  const spots = a.bleedEpisodes.filter(e => e.classification === 'spotting');
  assert.ok(spots.length >= 2, 'precondition: several spotting episodes exist');
  assert.ok(spots.every(e => e.reason === 'premenstrual-precursor'),
    'precondition: all attributed to the precursor mechanism');
  assert.equal(firesP5(days), false);
});

// 2026-09-29: the irregularity evidence line must describe the SAME intervals it counts. It used
// minCycle/maxCycle, whose max is skip-filtered, so «۲۲ تا ۴۲ روز در ۹ سیکل» could sit under a facts
// row reading ۲۲–۵۲. NEGATIVE CONTROL RUN: passing max:maxCycle again makes this read «۴۲».
test('highIrregularity evidence: min/max come from the intervals it counts', () => {
  const qs = M.buildDoctorQuestions({
    days: {}, cycleHistory: [], intervals: [26, 22, 30, 52], bleedEpisodes: [],
    isHighlyIrregular: true, developmentallyNormal: false, minCycle: 22, maxCycle: 42,
  });
  const q = qs.find(x => x.q.includes('نوسان زیادی'));
  assert.ok(q, 'irregularity question fires');
  assert.ok(q.ev.includes('۲۲ تا ۵۲') && q.ev.includes('۴ سیکل'), q.ev);
});

// 2026-09-29: a detected menopausal-transition signal takes the irregularity (FSH/LH) and hot-flash
// slots — one finding, one question. NEGATIVE CONTROL RUN: removing `&&!perimenopauseSignal` from
// Priority 3 makes this fail.
test('perimenopause signal: no separate irregularity or hot-flash question', () => {
  const qs = M.buildDoctorQuestions({
    days: {}, cycleHistory: [], intervals: [26, 22, 30, 52], bleedEpisodes: [],
    isHighlyIrregular: true, developmentallyNormal: false, minCycle: 22, maxCycle: 52,
    hotFlashNote: 'non-cyclic', perimenopauseEarlySignal: true,
  });
  assert.ok(qs.some(x => x.q.includes('پیرایائسگی')), 'the transition question fires');
  assert.ok(!qs.some(x => x.q.includes('FSH')), 'no FSH/LH irregularity question');
  assert.ok(!qs.some(x => x.q.includes('خارج از روزهای پریود هم گرگرفتگی')), 'no separate hot-flash question');
});
