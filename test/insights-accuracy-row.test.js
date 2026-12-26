// Render test for Insights' prediction-accuracy row (2026-09-21).
//
// WHY A RENDER TEST. The bug this file exists to prevent was not arithmetic — summarizeCycleAccuracy
// was correct and unit-tested. It was that `canPredict` had exactly two readers, both inside
// Insights.jsx, both choosing a STRING, so the app told her "I am not showing an exact date yet"
// while the Calendar went on printing «حدود N روز دیگه». A claim can render perfectly and be false;
// only reading the rendered text, on both surfaces, catches that. The Calendar half is
// test/next-period-headline.test.js's AF-* vectors, and the two files pin the same condition from
// opposite ends deliberately — if one is ever relaxed, the other fails.
//
// Mounting follows insights-trend-render.test.js exactly, including the esbuild socket cleanup.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const { loadEngine } = require('./extract-engine.js');
const engine = loadEngine();

function sixRegularCycles() {
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 6; c++) {
    for (let i = 0; i < 5; i++) days[engine.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = engine.addISO(start, 28);
  }
  return days;
}

engine.setToday('2026-06-01');
const baseAnalysis = engine.analyze(sixRegularCycles(), 'track', 'regular');

// Leave-one-out scored by summarizeCycleAccuracy. Same two fixtures as the Calendar vectors, so the
// two surfaces are demonstrably being asked about the same user.
const WILD = [21, 45, 26, 52, 24, 48];   // mean abs error ~14.8 -> canPredict false
const TIGHT = [28, 28, 29, 27, 28];      // mean abs error ~0.5  -> canPredict true

async function renderAccuracy(overrides) {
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
      a: { ...baseAnalysis, ...overrides },
      days: {}, today: '2026-06-01',
      onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
    }));
  });
  await act(async () => {
    // Opens «تحلیل کامل سیکل» (2026-10-16). Asserted, not optional: an `if (header)` here let
    // every assertion below run against the summary page if the button ever went missing.
    const button = document.querySelector('.full-analysis-btn');
    assert.ok(button, 'the full-analysis button must render');
    button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  const text = document.body.textContent;
  await act(async () => { root.unmount(); });
  return text;
}

const ANCHORED   = 'این سیکل از روی تخمک‌گذاری تأییدشده پیش‌بینی می‌شه';
const UNRELIABLE = 'فعلاً تاریخ دقیقی نشون نمی‌دم';
const ACCURATE   = 'پیش‌بینی‌هام به‌طور میانگین';
const LEARNING   = 'هنوز دارم سیکلت رو یاد می‌گیرم';

test('AR-1: interval-based prediction, error over the floor -> the app says it is withholding the date', async () => {
  const text = await renderAccuracy({ predictionPending: true, cycleIntervals: WILD });
  assert.ok(text.includes(UNRELIABLE), 'expected the over-the-floor row');
  assert.ok(!text.includes(ANCHORED));
  assert.ok(!/\{(days|count|tight|from|to)\}/.test(text), 'an unsubstituted placeholder is showing');
});

test('AR-2: interval-based prediction, error under the floor -> it reports its own accuracy', async () => {
  const text = await renderAccuracy({ predictionPending: true, cycleIntervals: TIGHT });
  assert.ok(text.includes(ACCURATE), 'expected the accuracy figure');
  assert.ok(!text.includes(UNRELIABLE));
  assert.ok(!/\{(days|count|tight|from|to)\}/.test(text));
});

test('AR-3: with ovulation CONFIRMED the figure must not be reported as prediction error', async () => {
  // The estimator is shift.firstHigh + personalLuteal here, not her mean interval, so her interval
  // spread is not this prediction's error — and the Calendar deliberately keeps showing the date
  // (next-period-headline AF-3). If this row said "I am not showing an exact date yet" the two
  // surfaces would contradict each other again, which is the whole bug.
  const text = await renderAccuracy({ predictionPending: false, cycleIntervals: WILD });
  assert.ok(text.includes(ANCHORED), 'expected the anchored row');
  assert.ok(!text.includes(UNRELIABLE),
    'the app must not promise to withhold a date it is in fact still showing');
  assert.ok(!text.includes(ACCURATE),
    'nor claim an accuracy figure for an estimator this number does not score');
  assert.ok(!/\{(days|count|tight|from|to)\}/.test(text));
});

test('AR-4: too little history reads as still learning, on either estimator', async () => {
  for (const pending of [true, false]) {
    const text = await renderAccuracy({ predictionPending: pending, cycleIntervals: [28] });
    assert.ok(text.includes(LEARNING), `expected the learning row (predictionPending=${pending})`);
    assert.ok(!text.includes(UNRELIABLE), 'no measured error is not the same as a large one');
  }
});
