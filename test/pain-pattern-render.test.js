// Render + doctor-question tests for painPatternNote (added 2026-08-30).
//
// This note exists because `days[iso].pain` was collected and stored for months with nothing
// reading it. The specific way THIS feature could regress back into that state is subtle: the
// engine field can keep computing correctly while the card silently stops rendering (a renamed
// key renders the key itself, a bad branch renders the wrong sentence, a missing `values` entry
// leaves «{cycles}» on screen). All three produce valid React that simply says the wrong thing,
// so only reading rendered text catches them — same reasoning as insights-trend-render.test.js,
// whose mounting harness this copies exactly, including the esbuild socket cleanup.
//
// The engine-side behaviour (when the note fires at all) is covered by V151-V157 + V163-V168 in
// analyze.test.js and is deliberately not re-tested here.
//
// 2026-09-06 (task 11): `painPatternNote` gained a `flags:{intensity,worsening,lingering,
// unilateral}` object — every fixture below now sets it explicitly rather than relying on `||{}`
// defaulting, since a real engine-produced note always carries it.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { loadEngine } = require('./extract-engine.js');

after(closeEsbuildSockets);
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

async function renderPain(painPatternNote) {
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
      a: { ...baseAnalysis, painPatternNote },
      days: {}, today: '2026-06-01',
      onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false,
    }));
  });
  const text = document.body.textContent;
  await act(async () => { root.unmount(); });   // see AGENTS.md: an unmounted root leaks timers
  return text;
}

const INTENSITY_FLAGS = { intensity: true, worsening: false, lingering: false, unilateral: false };
const LOW_INTENSITY_FLAGS = { intensity: false, worsening: false, lingering: false, unilateral: false };

test('pain card: a cyclic note renders the cyclic sentence, with the cycle count substituted', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 3, flags: INTENSITY_FLAGS });
  assert.ok(text.includes('الگوی زمانیِ درد'), 'the card heading must render');
  assert.ok(text.includes('بیشتر روی روزهای پریودت متمرکز بوده'), 'the cyclic branch must be the one shown');
  assert.ok(text.includes('تو ۳ سیکل اخیر'), 'the count must substitute, in Persian digits');
  assert.ok(!/\{(cycles|side)\}/.test(text), 'an unsubstituted placeholder is showing');
});

test('pain card: the cyclic sentence keeps the clause saying period pain is common — without it the card reads as an alarm for most users', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 4, flags: INTENSITY_FLAGS });
  assert.ok(text.includes('درد پریود بسیار شایع است و به‌خودی‌خود نشانهٔ مشکلی نیست'),
    'this clause is the whole reason the card is safe to show to a near-universal population');
  assert.ok(text.includes('این یافته تشخیص نیست'), 'the non-diagnostic disclaimer must survive');
});

test('pain card: neither branch ever names a condition', async () => {
  for (const timing of ['cyclic-with-menses', 'non-cyclic']) {
    const text = await renderPain({ timing, laterality: null, side: null, cycles: 5, flags: INTENSITY_FLAGS });
    assert.ok(!text.includes('اندومتریوز'), `the ${timing} branch must never name endometriosis`);
  }
});

test('pain card: the non-cyclic branch renders its own sentence, not the cyclic one', async () => {
  const text = await renderPain({ timing: 'non-cyclic', laterality: null, side: null, cycles: 3, flags: INTENSITY_FLAGS });
  assert.ok(text.includes('به روزهای پریودت محدود نبوده'));
  assert.ok(!text.includes('بیشتر روی روزهای پریودت متمرکز بوده'),
    'the cyclic sentence must not leak into the non-cyclic branch');
});

test('pain card: laterality appends a side sentence, and resolves the side to a real word rather than the key', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: 'unilateral', side: 'right', cycles: 3, flags: { ...INTENSITY_FLAGS, unilateral: true } });
  assert.ok(text.includes('در سمت راست ثبت کرده‌ای'), 'the right-side label must resolve');
  assert.ok(!text.includes('insights.painPattern.side'), 'a key rendering as itself means t() missed');
});

test('pain card: with no laterality, no side sentence is appended at all', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 3, flags: INTENSITY_FLAGS });
  assert.ok(!text.includes('ثبت کرده‌ای؛ این جزئیات را موقع صحبت با پزشک'),
    'the laterality sentence must be absent, not empty');
});

test('pain card: absent note renders no card at all — the note is the trigger, not a placeholder', async () => {
  const text = await renderPain(null);
  assert.ok(!text.includes('الگوی زمانیِ درد'));
});

// --- discriminator-based redesign (added 2026-09-06, task 11) ---------------------------------
//
// painPatternNote can now fire without a
// moderate-or-worse severity read at all, via `flags.worsening`/`.lingering`/`.unilateral`. The
// card must say something DIFFERENT in that case — it must not claim "شدتش را «متوسط» یا بیشتر
// ثبت کرده‌ای" when that isn't what happened — and it must name the exact bias the redesign exists
// to counter (self-minimized pain still being worth mentioning).

test('pain card: without flags.intensity, the LOW-INTENSITY variant renders — it must not claim moderate-or-worse severity', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 3, flags: LOW_INTENSITY_FLAGS });
  assert.ok(text.includes('حتی اگر معمولاً شدتش را «خفیف» ثبت کرده باشی'),
    'the low-intensity variant must name the exact bias this redesign exists to counter');
  assert.ok(!text.includes('شدتش را «متوسط» یا بیشتر ثبت کرده‌ای'),
    'the moderate-or-worse claim from the intensity variant must not leak into the low-intensity one');
});

test('pain card: with flags.intensity true, the ORIGINAL moderate-or-worse sentence renders, not the low-intensity one (negative control for the branch)', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 3, flags: INTENSITY_FLAGS });
  assert.ok(text.includes('شدتش را «متوسط» یا بیشتر ثبت کرده‌ای'));
  assert.ok(!text.includes('حتی اگر معمولاً شدتش را «خفیف» ثبت کرده باشی'));
});

test('pain card: non-cyclic + low intensity renders the non-cyclic low-intensity variant', async () => {
  const text = await renderPain({ timing: 'non-cyclic', laterality: null, side: null, cycles: 3, flags: LOW_INTENSITY_FLAGS });
  assert.ok(text.includes('به روزهای پریودت محدود نبوده'));
  assert.ok(text.includes('حتی اگر معمولاً شدتش را «خفیف» ثبت کرده باشی'));
});

test('pain card: flags.worsening appends the worsening clause', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 4, flags: { ...LOW_INTENSITY_FLAGS, worsening: true } });
  assert.ok(text.includes('در سیکل‌های اخیرت نسبت به قبل شدیدتر شده'));
});

test('pain card: flags.lingering appends the lingering clause', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 4, flags: { ...LOW_INTENSITY_FLAGS, lingering: true } });
  assert.ok(text.includes('چند روز بعد از تمام‌شدن پریودت هم ادامه پیدا کرده'));
});

test('pain card: with neither worsening nor lingering, neither clause appears', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', laterality: null, side: null, cycles: 4, flags: { ...LOW_INTENSITY_FLAGS, unilateral: true } });
  assert.ok(!text.includes('در سیکل‌های اخیرت نسبت به قبل شدیدتر شده'));
  assert.ok(!text.includes('چند روز بعد از تمام‌شدن پریودت هم ادامه پیدا کرده'));
});

// --- clinicalCoOccurrence card (added 2026-08-30) ----------------------------------------------
//
// Rendered above the single-axis notes it summarizes, because its entire content is triage
// priority. The failure modes worth pinning are about what it must NOT say: a condition name, or
// a bare "see a doctor" with no content. Both would still render as perfectly valid React.

async function renderCo(clinicalCoOccurrence) {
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
    globalThis.__probe2 = { React, act, createRoot, Insights };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Insights } = globalThis.__probe2;

  const switched = [];
  const acks = [];
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(Insights, {
      a: { ...baseAnalysis, clinicalCoOccurrence },
      days: {}, today: '2026-06-01',
      onTabSwitch: tab => switched.push(tab), calSystem: 'jalali', drspEnabled: false,
      onAckCoOccurrence: () => acks.push(1),
    }));
  });
  const text = document.body.textContent;
  const buttons = [...document.querySelectorAll('button')];
  // Scoped to the CARD, not the page. document.body carries the whole Insights tab — including
  // the confidence readout, which legitimately contains «٪» — so a body-wide "must not contain"
  // assertion tests the wrong thing and fails for an unrelated reason. Same trap pbac-card.test.js
  // documents.
  const card = [...document.querySelectorAll('section.card')]
    .find(el => el.textContent.includes('چند الگو هم‌زمان تکرار شده‌اند')) || null;
  return { text, cardText: card ? card.textContent : '', buttons, switched, acks, dom, root, act };
}

test('co-occurrence card: lists one line per axis, in her own words', async () => {
  const { text, root, act } = await renderCo({ axes: ['pain', 'bleedVolume'], count: 2 });
  assert.ok(text.includes('چند الگو هم‌زمان تکرار شده‌اند'), 'the card must render');
  assert.ok(text.includes('دشتان ۲ الگوی جداگانه را دیده'), 'the count must substitute in Persian digits');
  assert.ok(text.includes('دردی که چند سیکل پشت سر هم ثبت کرده‌ای'), 'the pain axis line');
  assert.ok(text.includes('خونریزی سنگین بر اساس شمارشی که خودت ثبت کرده‌ای'), 'the bleed-volume axis line');
  assert.ok(!text.includes('لکه‌بینی تکرارشونده'), 'an axis that is NOT in the list must not render');
  await act(async () => { root.unmount(); });
});

test('co-occurrence card: names no condition and no probability, on any axis combination', async () => {
  const { cardText, root, act } = await renderCo({
    axes: ['pain', 'bleedVolume', 'bleedPattern', 'vulvovaginal', 'ovulation'], count: 5,
  });
  assert.ok(cardText.length > 0, 'fixture guard: the card must have been found, or this passes vacuously');
  for (const banned of ['اندومتریوز', 'عفونت', 'کیست', 'سرطان', 'دیسمنوره', '٪', '%']) {
    assert.ok(!cardText.includes(banned), `the card must never contain «${banned}»`);
  }
  await act(async () => { root.unmount(); });
});

test('co-occurrence card: keeps the "none of these alone" footer — without it the card is an unexplained alarm', async () => {
  const { text, root, act } = await renderCo({ axes: ['pain', 'ovulation'], count: 2 });
  assert.ok(text.includes('هیچ‌کدام از این‌ها به‌تنهایی لزوماً نشانهٔ مشکلی نیست'),
    'this sentence is what distinguishes a triage card from an alarm');
  assert.ok(text.includes('دشتان هم تشخیصی نمی‌دهد'), 'the explicit non-diagnostic clause must survive');
  await act(async () => { root.unmount(); });
});

test('co-occurrence card: routes to the doctor page rather than ending on "see a doctor"', async () => {
  const { buttons, switched, dom, root, act } = await renderCo({ axes: ['pain', 'bleedVolume'], count: 2 });
  const action = buttons.find(b => b.textContent.includes('سؤال‌های پیشنهادی برای پزشک'));
  assert.ok(action, 'the routing button must exist — advice with nowhere to go is the failure mode');
  await act(async () => { action.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(switched, ['doctor'], 'it must land on the page that actually holds the questions');
  await act(async () => { root.unmount(); });
});

test('co-occurrence card: absent when the engine returns null', async () => {
  const { text, root, act } = await renderCo(null);
  assert.ok(!text.includes('چند الگو هم‌زمان تکرار شده‌اند'));
  await act(async () => { root.unmount(); });
});

test('co-occurrence card: acknowledging it also stops the notification, not just the card', async () => {
  const { buttons, acks, dom, root, act } = await renderCo({ axes: ['pain', 'bleedVolume'], count: 2 });
  const ack = buttons.find(b => b.textContent.includes('باشه، فهمیدم'));
  assert.ok(ack, 'the acknowledge button must exist');
  await act(async () => { ack.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(acks, [1],
    'without this the day-0/3/7 alert keeps pinging someone who has already read and dismissed the card');
  assert.ok(!document.body.textContent.includes('چند الگو هم‌زمان تکرار شده‌اند'),
    'and the card itself closes');
  await act(async () => { root.unmount(); });
});

// 2026-09-29: the «period pain is very common and not a problem» reassurance is withheld when
// painkillers fail or the pain stops her usual activities (NICE NG73's discriminators).
// NEGATIVE CONTROL RUN: dropping the severeCyclic branch makes the first test fail.
test('pain card: cyclic pain with failed pain relief does not reassure that period pain is normal', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', cycles: 5, laterality: 'midline',
    flags: { ...INTENSITY_FLAGS, reliefFailed: true } });
  assert.ok(text.includes('نباید طبیعی فرض شود'), 'severe-cyclic sentence renders');
  assert.ok(!text.includes('درد پریود بسیار شایع است'), 'the reassurance must not render');
});

test('pain card: cyclic pain without red-flag discriminators keeps the ordinary sentence', async () => {
  const text = await renderPain({ timing: 'cyclic-with-menses', cycles: 5, laterality: 'midline', flags: INTENSITY_FLAGS });
  assert.ok(text.includes('درد پریود بسیار شایع است'));
});

// 2026-09-30: the MRS card printed raw keys («mrsSettings.domain.somatic ۸») because the domain labels
// were keys never passed through t(). NEGATIVE CONTROL RUN: removing the t() calls fails this.
test('MRS card: domain labels render as words, not i18n keys', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { Insights } from '../src/tabs/Insights.jsx';
    globalThis.__probe = { React, act, createRoot, Insights };
  `;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' } });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Insights } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  const mrsAssessments = [{ id: 'm1', date: '2026-05-01', items: { 1: 3, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 2, 8: 1, 9: 1, 10: 1, 11: 1 }, createdAt: 1 }];
  await act(async () => { root.render(React.createElement(Insights, { a: baseAnalysis, days: {}, today: '2026-06-01',
    onTabSwitch: () => {}, calSystem: 'jalali', drspEnabled: false, mrsAssessments })); });
  const text = document.body.textContent;
  await act(async () => { root.unmount(); });
  assert.ok(text.includes('جسمانی'), 'domain label renders');
  assert.ok(!text.includes('mrsSettings.domain'), 'no raw key');
});

