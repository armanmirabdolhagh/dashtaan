// Render tests for «تحلیل کامل سیکل» (src/tabs/CycleAnalysis.jsx, 2026-10-16).
//
// The page's numbers are checked against the ENGINE's own output (a.cycles, a.cycleLength), never
// against a re-derivation of what the component does, so a component that computes the wrong thing
// fails rather than agreeing with itself. Mounting follows insights-accuracy-row.test.js.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const { loadEngine } = require('./extract-engine.js');
const engine = loadEngine();

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const fa = n => String(n).replace(/\d/g, d => FA_DIGITS[d]);

const CYCLE_LENGTHS = [26, 31, 28, 35, 27];
const FLOWS = ['heavy', 'heavy', 'medium', 'light', 'spotting'];

// Five completed cycles plus the running one. Energy is logged on cycle days 1-10 only, so the
// energy row must keep empty slots for the rest. Headache is logged most, then cramps, then acne.
function fixture({ withEnergy = true } = {}) {
  const days = {};
  let start = '2026-01-03';
  for (let c = 0; c <= CYCLE_LENGTHS.length; c++) {
    FLOWS.forEach((flow, i) => { days[engine.addISO(start, i)] = { flow }; });
    for (let cd = 0; cd < 10 && withEnergy; cd++) {
      const iso = engine.addISO(start, cd);
      days[iso] = { ...days[iso], energy: cd < 5 ? 2 : 4 };
    }
    const sym = (offset, id) => {
      const iso = engine.addISO(start, offset);
      days[iso] = { ...days[iso], symptoms: [...(days[iso]?.symptoms || []), id] };
    };
    sym(0, 'headache'); sym(1, 'headache'); sym(2, 'headache'); sym(0, 'cramps'); sym(1, 'cramps');
    if (c === 0) sym(3, 'acne');
    if (c < CYCLE_LENGTHS.length) start = engine.addISO(start, CYCLE_LENGTHS[c]);
  }
  return days;
}

engine.setToday('2026-06-30');

async function mount(props) {
  const dom = new JSDOM('<!doctype html><html dir="rtl"><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { CycleAnalysis } from '../src/tabs/CycleAnalysis.jsx';
    globalThis.__probe = { React, act, createRoot, CycleAnalysis };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, CycleAnalysis } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(CycleAnalysis, { calSystem: 'jalali', drspEnabled: false, onBack: () => {}, ...props }));
  });
  return { root, act, dom };
}

const tileValue = unitText => {
  const tile = [...document.querySelectorAll('.analysis-tile')].find(el => el.querySelector('.analysis-tile-unit').textContent === unitText);
  assert.ok(tile, `tile «${unitText}» must render`);
  return tile.querySelector('.analysis-tile-val').textContent;
};

test('cycle bars and the shortest/average/longest tiles report the engine\'s own completed cycles', async () => {
  const days = fixture();
  const a = engine.analyze(days, 'track', 'regular');
  const completed = a.cycles.filter(c => c.cycleLen != null).map(c => c.cycleLen);
  assert.ok(completed.length >= 2, 'fixture guard: at least two completed cycles');

  const { root, act, dom } = await mount({ a, days });
  assert.equal(document.querySelectorAll('.cycle-bar').length, completed.length, 'one bar per completed cycle');
  assert.deepEqual([...document.querySelectorAll('.cycle-bars-labels span')].map(s => s.textContent), completed.map(fa));
  assert.equal(tileValue('روز · کوتاه‌ترین'), fa(Math.min(...completed)));
  assert.equal(tileValue('روز · بلندترین'), fa(Math.max(...completed)));
  assert.equal(tileValue('روز · میانگین'), fa(a.cycleLength), 'the average tile is the same number as the red line');

  // Tapping a bar opens that cycle's detail, as the old chart did.
  await act(async () => { document.querySelector('.cycle-bar').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.ok(document.querySelector('.cycle-bars-detail').textContent.includes('روز طول این سیکل'));
  await act(async () => { root.unmount(); });
});

test('energy keeps one slot per cycle day and leaves unlogged days empty; absent with no energy at all', async () => {
  const days = fixture();
  const a = engine.analyze(days, 'track', 'regular');
  const { root, act } = await mount({ a, days });
  const slots = document.querySelectorAll('.energy-bar-slot');
  assert.equal(slots.length, a.cycleLength, 'one slot per day of her cycle length');
  assert.equal(document.querySelectorAll('.energy-bar').length, 10, 'only the ten logged cycle days carry a bar');
  await act(async () => { root.unmount(); });

  // Negative control: the same history with no energy logged has no energy section at all.
  const quiet = fixture({ withEnergy: false });
  const m2 = await mount({ a: engine.analyze(quiet, 'track', 'regular'), days: quiet });
  assert.equal(document.querySelector('.energy-bars'), null);
  await m2.act(async () => { m2.root.unmount(); });
});

test('intensity spans her period days and leaves out a bleed that ended a pregnancy', async () => {
  const days = fixture();
  const a = engine.analyze(days, 'track', 'regular');
  const { root, act } = await mount({ a, days });
  const axis = [...document.querySelectorAll('.intensity-svg + .analysis-axis span')].map(s => s.textContent);
  assert.deepEqual(axis, [fa(1), fa(FLOWS.length)]);
  await act(async () => { root.unmount(); });

  // A nine-day heavy bleed marked as a pregnancy end must not stretch the axis to nine days.
  const longStart = a.starts[a.starts.length - 1];
  const withLoss = { ...days };
  for (let i = 0; i < 9; i++) withLoss[engine.addISO(longStart, i)] = { flow: 'heavy' };
  const a2 = engine.analyze(withLoss, 'track', 'regular');
  const i2 = a2.starts.indexOf(longStart);
  assert.equal(a2.lens[i2], 9, 'fixture guard: the engine counts the long bleed as nine days');
  const m2 = await mount({ a: { ...a2, pregnancyEndBleedStarts: [longStart] }, days: withLoss });
  const axis2 = [...document.querySelectorAll('.intensity-svg + .analysis-axis span')].map(s => s.textContent);
  assert.deepEqual(axis2, [fa(1), fa(FLOWS.length)], 'the pregnancy-end bleed is not a period');
  await m2.act(async () => { m2.root.unmount(); });

  // Control: without the pregnancy-end mark the same bleed does widen the axis.
  const m3 = await mount({ a: a2, days: withLoss });
  const axis3 = [...document.querySelectorAll('.intensity-svg + .analysis-axis span')].map(s => s.textContent);
  assert.deepEqual(axis3, [fa(1), fa(9)]);
  await m3.act(async () => { m3.root.unmount(); });
});

test('most-logged symptoms are chips in frequency order', async () => {
  const days = fixture();
  const { root, act } = await mount({ a: engine.analyze(days, 'track', 'regular'), days });
  const chips = [...document.querySelectorAll('.analysis-chip')].map(c => c.textContent);
  assert.deepEqual(chips, ['سردرد', 'گرفتگی عضلانی', 'آکنه']);
  await act(async () => { root.unmount(); });
});

test('the back button calls onBack', async () => {
  const days = fixture();
  let backs = 0;
  const { root, act, dom } = await mount({ a: engine.analyze(days, 'track', 'regular'), days, onBack: () => { backs++; } });
  await act(async () => { document.querySelector('.analysis-back-btn').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.equal(backs, 1);
  await act(async () => { root.unmount(); });
});

test('the thermal-shift tally shows only for someone who has logged a temperature', async () => {
  const days = fixture();
  const a = engine.analyze(days, 'track', 'regular');
  assert.ok(a.priorCycles >= 2, 'fixture guard: enough prior cycles for the tally');
  const tally = 'تخمک‌گذاری با جهش حرارتی';
  const m1 = await mount({ a, days });
  assert.ok(!document.body.textContent.includes(tally), 'no temperatures logged: no «0 ovulations» line');
  await m1.act(async () => { m1.root.unmount(); });

  // Control: one logged temperature brings the line back.
  const withBbt = { ...days, [a.starts[a.starts.length - 2]]: { ...days[a.starts[a.starts.length - 2]], bbt: 36.4 } };
  const m2 = await mount({ a: engine.analyze(withBbt, 'track', 'regular'), days: withBbt });
  assert.ok(document.body.textContent.includes(tally));
  await m2.act(async () => { m2.root.unmount(); });
});

// The skipped-cycle question (2026-10-28). The engine sets a ~2x cycle aside only until she answers;
// the page must ask, and "no" must write the confirmation onto that cycle's own start.
function skipFixture() {
  const d = {};
  let s = '2026-01-01';
  const starts = [s];
  for (const o of [30, 30, 30, 30, 62]) { s = engine.addISO(s, o); starts.push(s); }
  for (const st of starts) for (let i = 0; i < 5; i++) d[engine.addISO(st, i)] = { flow: 'medium' };
  return d;
}
const clickText = async (act, dom, text) => {
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent === text);
  assert.ok(btn, `button «${text}» must render`);
  await act(async () => { btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
};

test('skipped-cycle question: asks about the engine\'s unconfirmed cycle, and "no" confirms that cycle\'s start', async () => {
  engine.setToday('2026-07-20');
  const days = skipFixture();
  const a = engine.analyze(days, 'track', 'regular');
  assert.equal(a.unconfirmedSkippedCycles.length, 1, 'fixture guard: one cycle is asked about');
  const asked = a.unconfirmedSkippedCycles[0];
  const writes = [];
  const { root, act, dom } = await mount({ a, days, onLogDay: (iso, patch) => writes.push([iso, patch]) });
  const card = document.querySelector('.skipped-cycle-question');
  assert.ok(card, 'the question renders');
  assert.equal(card.getAttribute('data-cycle-start'), asked.start);
  assert.ok(card.textContent.includes(fa(asked.length)), 'the card names the cycle length');
  await clickText(act, dom, 'نه، واقعاً همین‌قدر طول کشید');
  assert.deepEqual(writes, [[asked.start, { noMissedPeriod: true }]]);
  await act(async () => { root.unmount(); });
  engine.setToday('2026-06-30');
});

test('skipped-cycle question: the 3-cycle summary leaves out the unanswered cycle until she answers', async () => {
  engine.setToday('2026-07-20');
  const days = skipFixture();
  const summaryText = () => [...document.querySelectorAll('.analysis-section')]
    .find(s => s.textContent.includes('خلاصه')).textContent;
  const a = engine.analyze(days, 'track', 'regular');
  const m1 = await mount({ a, days, onLogDay: () => {} });
  assert.ok(summaryText().includes(fa(30)), 'unanswered: the 62-day cycle is set aside');
  assert.ok(!summaryText().includes(fa(41)));
  await m1.act(async () => { m1.root.unmount(); });
  const start = a.unconfirmedSkippedCycles[0].start;
  days[start] = { ...days[start], noMissedPeriod: true };
  const m2 = await mount({ a: engine.analyze(days, 'track', 'regular'), days, onLogDay: () => {} });
  assert.ok(summaryText().includes(fa(41)), 'confirmed: (30 + 30 + 62) / 3');
  await m2.act(async () => { m2.root.unmount(); });
  engine.setToday('2026-06-30');
});

test('skipped-cycle question: "yes" writes nothing and explains what to log; no question without the writer', async () => {
  engine.setToday('2026-07-20');
  const days = skipFixture();
  const a = engine.analyze(days, 'track', 'regular');
  const writes = [];
  const m1 = await mount({ a, days, onLogDay: (iso, patch) => writes.push([iso, patch]) });
  await clickText(m1.act, m1.dom, 'آره، یه پریود رو ثبت نکردم');
  assert.deepEqual(writes, [], '"yes" only explains: the split happens when she logs that period');
  assert.ok(document.body.textContent.includes('روز شروع اون پریود رو از تقویم ثبت کن'));
  await m1.act(async () => { m1.root.unmount(); });
  const m2 = await mount({ a, days });
  assert.equal(document.querySelector('.skipped-cycle-question'), null, 'no writer, no question: a button that cannot save is a dead button');
  await m2.act(async () => { m2.root.unmount(); });
  engine.setToday('2026-06-30');
});

test('skipped-cycle question: once confirmed it is gone, and the cycle\'s bar detail offers the undo', async () => {
  engine.setToday('2026-07-20');
  const days = skipFixture();
  const start = engine.analyze(days, 'track', 'regular').unconfirmedSkippedCycles[0].start;
  days[start] = { ...days[start], noMissedPeriod: true };
  const a = engine.analyze(days, 'track', 'regular');
  const writes = [];
  const { root, act, dom } = await mount({ a, days, onLogDay: (iso, patch) => writes.push([iso, patch]) });
  assert.equal(document.querySelector('.skipped-cycle-question'), null);
  const bars = [...document.querySelectorAll('.cycle-bar')];
  const idx = a.cycles.filter(c => c.cycleLen != null).findIndex(c => c.start === start);
  await act(async () => { bars[idx].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.ok(document.querySelector('.cycle-bars-detail-confirmed'), 'the confirmed cycle says so');
  await clickText(act, dom, 'پس بگیر');
  assert.deepEqual(writes, [[start, { noMissedPeriod: false }]]);
  await act(async () => { root.unmount(); });
  engine.setToday('2026-06-30');
});
