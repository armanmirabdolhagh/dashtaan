// Regression test for the 2026-08-02 §12.3 additions to Insights.jsx's DRSP section:
// - the per-item descriptive line for 'no-pattern' items (typical level + day counts, §9a)
// - the aggregate coverage nudge for items still stuck at 'insufficient' (§9b, Option B)
//
// Needs a real DOM (actual render output), like drsp-card.test.js — kept as its own file so a
// jsdom failure here doesn't implicate the headless drsp-insights.test.js data-function tests.
// Uses the REAL engine (not hand-built span objects) so the rendered text is checked against
// authentic analyze() output, not an assumption about its shape.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

// See test-harness-leak-fixes.cjs's own header for the full story: this closes the two leaks
// (React's per-act() MessageChannel, esbuild's persistent-service sockets) that used to force
// --test-force-exit in package.json's "test" script.
after(closeEsbuildSockets);

const engine = loadEngine();

// Builds `cycles` complete 28-day BBT-confirmed cycles (luteal=12) starting at `first`, rating
// item 1 (core/depression) severe-premenstrual/clear-postmenstrual (-> 'pattern'), item 9
// (interest) mildly low both windows (-> 'no-pattern', typicalPremLevel~2/'ناچیز',
// typicalPostLevel~1/'اصلاً'), and leaving item 13 (food craving) completely unrated (-> stays
// 'insufficient' every cycle, since premValues.length is always 0). The postmenstrual window is
// always exactly onset+3..onset+9 (7 days) regardless of luteal length — confirmed in the
// §10a/drspAdherence sweep work — so offsets 3-9 are the ones that get "post" values below;
// everything else falls in (or safely outside) the luteal-anchored premenstrual window.
function buildCohort(first, cycles) {
  const days = {};
  let start = first;
  const cycleLen = 28, luteal = 12;
  for (let c = 0; c < cycles; c++) {
    for (let i = 0; i < 5; i++) days[engine.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    const firstHighOffset = cycleLen - luteal;
    for (let i = 0; i < cycleLen; i++) {
      const iso = engine.addISO(start, i);
      const temp = i < firstHighOffset ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
      const entry = { ...(days[iso] || {}), bbt: +temp.toFixed(2) };
      const inPost = i >= 3 && i <= 9;
      entry.drsp = { 1: inPost ? 1 : 5, 9: inPost ? 1 : 2 }; // item 13 never touched
      days[iso] = entry;
    }
    start = engine.addISO(start, cycleLen);
  }
  return days;
}

async function mountInsights(a) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { Insights } from '../src/tabs/Insights.jsx';
    globalThis.__probe = { React, act, createRoot, Insights };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Insights } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(Insights, {
      a, days: {}, today: '2028-01-01',
      onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: true,
    }));
  });

  // The DRSP block lives on the «تحلیل کامل سیکل» page, which the red button under the summary
  // tiles opens (standalone mount: Insights' local fallback state, no App history wiring).
  await act(async () => {
    // Opens «تحلیل کامل سیکل» (2026-10-16). Asserted, not optional: an `if (header)` here let
    // every assertion below run against the summary page if the button ever went missing.
    const button = document.querySelector('.full-analysis-btn');
    assert.ok(button, 'the full-analysis button must render');
    button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });

  return { dom, root };
}

test('Insights DRSP section: no-pattern item gets its own descriptive line, insufficient item triggers the aggregate coverage nudge', async () => {
  engine.setToday('2028-01-01');
  const days = buildCohort('2026-01-01', 5);
  const a = engine.analyze(days, 'track', 'regular');
  assert.ok(a.drspItems && a.drspItems.length > 0, 'sanity: engine actually produced drspItems for this cohort');

  const { root } = await mountInsights(a);
  const text = document.body.textContent;

  // §9a — item 9 ('کاهش علاقه', no-pattern) gets a per-item descriptive line using the reviewed
  // anchor words: premMean=2 -> 'ناچیز', postMean=1 -> 'اصلاً'.
  assert.ok(text.includes('کاهش علاقه'), 'no-pattern item label must appear');
  assert.ok(text.includes('معمولاً پیش از پریود (خونریزی) در حد «ناچیز»'), 'typical premenstrual level must read از the correct anchor word');
  assert.ok(text.includes('بعد از پریود (پایان خونریزی) در حد «اصلاً»'), 'typical postmenstrual level must read the correct anchor word');
  assert.ok(/بر پایهٔ به طور میانگین .+ روز ثبت پیش از پریود \(خونریزی\)/.test(text), 'day-count secondary line must render with the reviewed (non-ZWNJ) spacing');

  // §9b, Option B — item 13 was never rated, so it's permanently 'insufficient'; the aggregate
  // nudge (one line, no item named) must appear.
  assert.ok(text.includes('این چرخه به فرم کامل‌تری نیاز داره'), 'aggregate coverage nudge must appear when at least one item is still insufficient');
  assert.ok(!text.includes('هوس غذایی'), 'Option B is the aggregate framing -- the specific short item must NOT be named');

  // item 1 ('احساس افسردگی') should be a genuine 'pattern' -- sanity check the existing bucket
  // still renders correctly alongside the new additions.
  assert.ok(text.includes('احساس افسردگی'), 'the passing core item must still render in the pattern bucket');

  await act2(root);
});

// Node's test runner doesn't await top-level act imports across tests cleanly without re-importing;
// small helper so the cleanup unmount also runs inside act().
async function act2(root) {
  const { act } = globalThis.__probe;
  await act(async () => { root.unmount(); });
}

// Task 22: the engine already computes premRatedDays/premRequired/postRatedDays/postRequired
// per span (engine.js's drspSpans, the DRSP 5-of-7 sufficiency gate) but nothing rendered them.
// Insights.jsx early-returns below `a.periodsCount<2` (line ~155), so this fixture needs >=2
// logged periods -- but the SECOND (most recent) cycle deliberately carries no `drsp` ratings at
// all, so every item's evaluated-span count stays <2 and drspHasAnyEvaluated is false (the "state
// 1" box renders), while a.drspSpans' latest entry is a genuine 0-of-N insufficient span.
function buildTwoCycleInsufficientCohort(first) {
  const days = buildCohort(first, 1); // cycle 1: rated, same as buildCohort's normal shape
  const cycleLen = 28;
  const start = engine.addISO(first, cycleLen); // cycle 2 onset
  for (let i = 0; i < 5; i++) days[engine.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
  for (let i = 5; i < cycleLen; i++) {
    const iso = engine.addISO(start, i);
    days[iso] = { bbt: +(36.3 + (i % 2) * 0.05).toFixed(2) }; // logged, but no `drsp` field at all
  }
  return days;
}

test('Insights DRSP section: renders premRatedDays/premRequired progress while data is still insufficient', async () => {
  engine.setToday('2026-02-28');
  const days = buildTwoCycleInsufficientCohort('2026-01-01');
  const a = engine.analyze(days, 'track', 'regular');
  assert.ok(a.periodsCount >= 2, 'sanity: fixture clears the periodsCount>=2 early-return gate');
  assert.equal(a.drspItems.every(it => it.spans.filter(s => s.verdict !== 'insufficient').length < 2), true, 'sanity: no item has reached 2 evaluated spans yet, so drspHasAnyEvaluated is false');
  assert.ok(a.drspSpans && a.drspSpans.length > 0, 'sanity: engine produced at least one drspSpans entry');
  const last = a.drspSpans[a.drspSpans.length - 1];
  assert.equal(last.adherent, false, 'sanity: this single-cycle cohort has not reached the sufficiency gate yet');
  assert.ok(typeof last.premRequired === 'number' && typeof last.premRatedDays === 'number', 'sanity: the fields this task renders actually exist on the span');

  const { root } = await mountInsights(a);
  const text = document.body.textContent;
  // t() auto-localizes numeric interpolation values to the active locale's digits (fa, here) --
  // per AGENTS.md's rule that raw numbers are passed to t() rather than pre-wrapped, so the
  // assertion has to expect Persian-Indic digits, not Western ones.
  assert.ok(text.includes(toFaDigits(last.premRatedDays)), 'premRatedDays number must render somewhere in the DRSP progress text');
  assert.ok(text.includes(toFaDigits(last.premRequired)), 'premRequired number must render somewhere in the DRSP progress text');
  await act2(root);
});

// Minimal fa digit converter for test assertions only -- mirrors src/locale-core.js's DIGIT_SETS.fa
// table without needing to bundle that ESM module into this CJS test file.
function toFaDigits(n) {
  const fa = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
  return String(n).replace(/[0-9]/g, d => fa[+d]);
}

test('Insights DRSP section: no progress line once a real verdict exists for at least one item', async () => {
  engine.setToday('2028-01-01');
  const days = buildCohort('2026-01-01', 5);
  const a = engine.analyze(days, 'track', 'regular');
  assert.ok(a.drspItems.some(it => it.spans.some(s => s.verdict !== 'insufficient')), 'sanity: at least one real (non-insufficient) span exists in this cohort');

  const { root } = await mountInsights(a);
  const text = document.body.textContent;
  assert.ok(!text.includes(t_progressPremFragment()), 'the progress line must be absent once a real DRSP verdict is available, not just empty');
  await act2(root);
});

// Small helper: the fixed non-numeric portion of insights.drsp.progressPrem's Persian template,
// used as an absence marker independent of whichever numbers would have been interpolated.
function t_progressPremFragment() {
  return 'روزهای ثبت‌شدهٔ پیش از پریود';
}

test('Insights DRSP section: no coverage nudge when every item has enough data', async () => {
  engine.setToday('2028-01-01');
  const days = buildCohort('2026-01-01', 5);
  // buildCohort only ever rates items 1 and 9 — every OTHER scored item (engine.js's
  // DRSP_SCORED_NS, mirrored here) is left completely unrated and would stay 'insufficient'
  // regardless of item 13 alone, which would make drspAnyInsufficient true no matter what.
  // Give every scored item the same severe-pre/clear-post treatment as item 1 so none of
  // them are left insufficient.
  const SCORED_NS = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,21];
  for (const iso of Object.keys(days)) {
    if (days[iso].drsp) {
      const i = engine.diff('2026-01-01', iso) % 28;
      const val = (i >= 3 && i <= 9) ? 1 : 5;
      const drsp = { ...days[iso].drsp };
      SCORED_NS.forEach(n => { drsp[n] = val; });
      days[iso] = { ...days[iso], drsp };
    }
  }
  const a = engine.analyze(days, 'track', 'regular');
  const { root } = await mountInsights(a);
  const text = document.body.textContent;
  assert.ok(!text.includes('این چرخه به فرم کامل‌تری نیاز داره'), 'no aggregate nudge once every scored item has enough data');
  await act2(root);
});

// 2026-09-29: a premenstrual DRSP pattern shows a self-harm safety line; no verdict, no line.
// NEGATIVE CONTROL RUN: removing the safety block makes the first test fail.
test('Insights DRSP section: a pattern shows the safety line', async () => {
  engine.setToday('2028-01-01');
  const a = engine.analyze(buildCohort('2026-01-01', 5), 'track', 'regular');
  const { root } = await mountInsights(a);
  assert.ok(document.body.textContent.includes('فکر آسیب زدن به خودت'));
  await act2(root);
});

test('Insights DRSP section: no safety line while every item is still insufficient', async () => {
  engine.setToday('2028-01-01');
  const a = engine.analyze(buildTwoCycleInsufficientCohort('2027-10-01'), 'track', 'regular');
  const { root } = await mountInsights(a);
  assert.ok(!document.body.textContent.includes('فکر آسیب زدن به خودت'));
  await act2(root);
});

// 2026-09-30: once DRSP judges a symptom, its quick-log chip pattern is not shown beside it with a
// different count. NEGATIVE CONTROL RUN: rendering from a.symptomPatterns again fails this.
test('Insights: a DRSP-judged symptom does not also appear as a chip pattern', async () => {
  engine.setToday('2028-01-01');
  const days = buildCohort('2026-01-01', 5);
  for (const iso of Object.keys(days)) if (days[iso].drsp) days[iso].drsp[5] = days[iso].drsp[1]; // item 5 = mood_swings, judged
  const a = engine.analyze(days, 'track', 'regular');
  const withChip = { ...a, symptomPatterns: [{ id: 'mood_swings', pattern: 'premenstrual', cycles: 2, premMean: 0.5 }, { id: 'acne', pattern: 'premenstrual', cycles: 2, premMean: 0.5 }] };
  const { root } = await mountInsights(withChip);
  const text = document.body.textContent;
  assert.ok(text.includes('نوسانات خلقی'), 'sanity: DRSP item 5 renders');
  assert.ok(!text.includes('نوسان خلق'.concat('در')) && !/نوسان خلق(?!ی|ات)/.test(text.replace(/نوسانات خلقی/g, '')), 'the chip twin must not render');
  assert.ok(text.includes('آکنه'), 'an unrelated chip pattern still renders');
  await act2(root);
});
