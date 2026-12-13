// Regression test for the 2026-08-17 bleed-classification header bug (see components.jsx's
// BleedClassificationCard, the headerText comment directly above it).
//
// headerText — the always-visible line on the collapsed card — used to be ONE flat string,
// 'به‌عنوان لکه‌بینی وسط سیکل در نظر گرفته شده' ("treated as mid-cycle spotting"), for every
// non-period, non-lochia bleed episode, regardless of `episode.reason`. That's wrong for most
// reasons the classifier actually produces (engine.js's classifyRuns): 'premenstrual-precursor'
// is explicitly the OPPOSITE end of the cycle (spotting right before a heavier flow, not
// mid-cycle); 'personal-baseline'/'personal-baseline-coldstart' and 'spotting-only' are about
// duration/volume relative to her own history, not cycle timing, and can fire on any cycle day;
// 'manual' is an explicit user override, not a clinical claim at all. Only 'ovulation-anchored'
// and 'fertile-signal' are genuinely mid-cycle/periovulatory. The always-visible header was
// silently contradicting the correct, per-reason `reasonText` shown on expand.
//
// Mounts BleedClassificationCard directly (same technique as drsp-card.test.js) rather than
// driving the full app + calendar navigation — the header text is a pure function of `episode`,
// so there's no need to seed real day data or click through months to reach it.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountBleedCard(episode, iso) {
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
    import { BleedClassificationCard } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, BleedClassificationCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, BleedClassificationCard } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(BleedClassificationCard, { iso: iso || episode.start, episode, onLog: () => {} }));
  });
  // The header row has three spans: the colored status dot and the chevron are both
  // aria-hidden; the headerText span is the only one that isn't — select on that rather than
  // on span order/index, which would silently break if the markup is ever reordered.
  const spans = [...document.querySelectorAll('[role="button"] span')];
  const headerText = spans.find(s => !s.hasAttribute('aria-hidden')).textContent;
  await act(async () => { root.unmount(); });
  return headerText;
}

const MID_CYCLE_LABEL = 'لکه‌بینی وسط سیکل حساب شد';

test('bleed header: premenstrual-precursor is labeled as pre-period spotting, NOT mid-cycle', async () => {
  const header = await mountBleedCard({ start: '2026-05-25', end: '2026-05-29', len: 5, classification: 'spotting', reason: 'premenstrual-precursor' });
  assert.equal(header, 'لکه‌بینی پیش از پریود حساب شد');
  assert.notEqual(header, MID_CYCLE_LABEL, 'premenstrual (pre-period) spotting must not be mislabeled mid-cycle');
});

test('bleed header: personal-baseline (shorter/lighter than her own periods) is not labeled mid-cycle', async () => {
  const header = await mountBleedCard({ start: '2026-06-10', end: '2026-06-10', len: 1, classification: 'spotting', reason: 'personal-baseline' });
  assert.notEqual(header, MID_CYCLE_LABEL, 'a run classified purely on duration has no cycle-timing claim to make');
  assert.ok(!header.includes('وسط سیکل'), `header must not claim mid-cycle timing, got: ${header}`);
});

test('bleed header: personal-baseline-coldstart is not labeled mid-cycle', async () => {
  const header = await mountBleedCard({ start: '2026-04-10', end: '2026-04-10', len: 1, classification: 'spotting', reason: 'personal-baseline-coldstart' });
  assert.ok(!header.includes('وسط سیکل'), `header must not claim mid-cycle timing, got: ${header}`);
});

test('bleed header: spotting-only (no real flow) is not labeled mid-cycle', async () => {
  const header = await mountBleedCard({ start: '2026-06-20', end: '2026-06-20', len: 1, classification: 'spotting', reason: 'spotting-only' });
  assert.ok(!header.includes('وسط سیکل'), `header must not claim mid-cycle timing, got: ${header}`);
});

test('bleed header: manually-excluded run is labeled as an override, not a mid-cycle claim', async () => {
  const header = await mountBleedCard({ start: '2026-06-01', end: '2026-06-05', len: 5, classification: 'spotting', reason: 'manual', manual: true });
  assert.equal(header, 'به خواست تو از محاسبه کنار رفت');
  assert.ok(!header.includes('وسط سیکل'), `header must not claim mid-cycle timing, got: ${header}`);
});

test('bleed header: ovulation-anchored spotting keeps the mid-cycle label (this one is genuinely mid-cycle)', async () => {
  const header = await mountBleedCard({ start: '2026-06-14', end: '2026-06-14', len: 1, classification: 'spotting', reason: 'ovulation-anchored' });
  assert.equal(header, MID_CYCLE_LABEL);
});

test('bleed header: fertile-signal spotting keeps the mid-cycle label (this one is genuinely mid-cycle)', async () => {
  const header = await mountBleedCard({ start: '2026-06-15', end: '2026-06-15', len: 1, classification: 'spotting', reason: 'fertile-signal' });
  assert.equal(header, MID_CYCLE_LABEL);
});

test('bleed header: postpartum-lochia is unaffected by the reason-branching fix', async () => {
  const header = await mountBleedCard({ start: '2026-06-01', end: '2026-06-05', len: 5, classification: 'spotting', reason: 'postpartum-lochia' });
  assert.equal(header, 'خونریزی پس از زایمان حساب شد');
});

test('bleed header: real period start/continuation text is unaffected by the reason-branching fix', async () => {
  const episode = { start: '2026-06-01', end: '2026-06-05', len: 5, classification: 'period', reason: 'flow' };
  assert.equal(await mountBleedCard(episode, '2026-06-01'), 'شروع پریود حساب شد');
  assert.equal(await mountBleedCard(episode, '2026-06-03'), 'جزو همین پریود حساب شد');
});
