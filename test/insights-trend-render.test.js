// Render test for Insights' four cycle-trend sentences — the JSX pilot of the message layer
// (2026-08-23). Each sentence embeds a bold average MID-SENTENCE, which is the case
// src/i18n.js's `splitMessage`/`<T>` exists for; as plain JSX adjacency the number's position
// was hardcoded Persian word order.
//
// This is a RENDER test rather than a data test on purpose. `<T>` returns an array of React
// nodes, and the specific failure mode of getting that wrong — a template whose placeholder
// never gets substituted, or parts rendered in the wrong order — produces perfectly valid React
// that simply says the wrong thing. Only reading the rendered text catches it.
//
// It also pins the two things the migration could have silently changed: the copy is VERBATIM
// (byte-identical to what shipped before the move), and the `stable` branch still chooses
// between two different sentences on `a.regularity`, the engine enum from the first step of
// this work. That branch exists because cycleTrend and regularity measure different axes and
// can legitimately disagree — see AGENTS.md's 2026-07-28 entry.
//
// Mounting follows drsp-insights-render.test.js exactly, including the esbuild socket cleanup.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

// Real analyze() output, with ONLY `cycleTrend` and `regularity` overridden per case.
//
// A hand-built `a` was the first attempt and was the wrong call: Insights reads far more of the
// analysis object than these four branches do (it crashed on a missing ISO date), so the
// fixture would have had to grow into a fake of the whole engine contract and would rot the
// moment a field was added. Using the engine keeps everything else authentic; overriding the
// two fields under test keeps the test about rendering rather than about the trend detector,
// whose own logic is covered in analyze.test.js.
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

async function renderTrend(cycleTrend, regularity) {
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
      a: { ...baseAnalysis, cycleTrend, regularity },
      days: {}, today: '2026-06-01',
      onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
    }));
  });
  // The trend note lives on the «تحلیل کامل سیکل» page, same as the DRSP
  // section — reveal it before reading the text.
  await act(async () => {
    // Opens «تحلیل کامل سیکل» (2026-10-16). Asserted, not optional: an `if (header)` here let
    // every assertion below run against the summary page if the button ever went missing.
    const button = document.querySelector('.full-analysis-btn');
    assert.ok(button, 'the full-analysis button must render');
    button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });

  const text = document.body.textContent;
  await act(async () => { root.unmount(); });   // see AGENTS.md: an unmounted root leaks timers
  return text;
}

test('trend: shortening renders the full sentence with BOTH averages substituted', async () => {
  const text = await renderTrend({ dir: 'shortening', olderAvg: 34, newerAvg: 29 }, 'regular');
  assert.ok(text.includes('سیکل‌های تو کوتاه‌تر شده‌اند — از میانگین ۳۴ به ۲۹ روز.'),
    'the sentence must render with both averages in place, in Persian digits and in order');
  assert.ok(text.includes('اگر چرخه‌های قبلی بسیار طولانی بوده‌اند'),
    'the trailing clause after the placeholders must survive the split');
  // The placeholder names must never reach the screen. This is the specific failure that a
  // data-level test would miss: a renamed or misspelled key in `values` leaves «{from}» visible.
  assert.ok(!/\{(from|to|avg|days)\}/.test(text), 'an unsubstituted placeholder is showing');
});

test('trend: lengthening renders its own (shorter) sentence', async () => {
  const text = await renderTrend({ dir: 'lengthening', olderAvg: 27, newerAvg: 33 }, 'regular');
  assert.ok(text.includes('سیکل‌های تو بلندتر شده‌اند — از میانگین ۲۷ به ۳۳ روز.'));
  assert.ok(!text.includes('اگر چرخه‌های قبلی بسیار طولانی بوده‌اند'),
    'the shortening branch\'s trailing clause must not leak into lengthening');
  assert.ok(!/\{(from|to|avg|days)\}/.test(text));
});

test('trend: stable + regular reads as "stayed steady"', async () => {
  const text = await renderTrend({ dir: 'stable', olderAvg: 28, newerAvg: 28 }, 'regular');
  assert.ok(text.includes('طول سیکل‌های تو نسبتاً ثابت مانده است؛ در حدود ۲۸ روز.'));
  assert.ok(!text.includes('اما این به معنای منظم بودن سیکل‌ها نیست'),
    'the irregular caveat must not appear for a regular user');
  assert.ok(!/\{(from|to|avg|days)\}/.test(text));
});

test('trend: stable + irregular gets the caveat instead — the branch keys on the engine ENUM', async () => {
  const text = await renderTrend({ dir: 'stable', olderAvg: 28, newerAvg: 28 }, 'irregular');
  assert.ok(text.includes('میانگین طول سیکل‌های تو در این مدت تغییری نکرده — حدود ۲۸ روز —'),
    'the irregular variant must render with its average substituted');
  assert.ok(text.includes('اما این به معنای منظم بودن سیکل‌ها نیست'),
    'the whole point of this branch is the caveat');
  assert.ok(!text.includes('طول سیکل‌های تو نسبتاً ثابت مانده است'),
    'a "stayed steady" sentence must never appear beside an irregular verdict — the 2026-07-28 bug');
  assert.ok(!/\{(from|to|avg|days)\}/.test(text));
});
