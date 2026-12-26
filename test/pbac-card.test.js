// Regression coverage for PbacCard / PbacScoreBar / PbacCounterRow — added 2026-08-23 alongside
// the i18n migration of these three components.
// There was no dedicated test before this pass; a region without one gets one
// written as part of the pass so the t()-key move has something asserting rendered behaviour,
// same technique as drsp-card.test.js (mount with esbuild+jsdom, not a headless data-function
// test, since this needs real click handlers and render output).
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountPbacCard(props) {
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
    import { PbacCard } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, PbacCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, PbacCard } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(PbacCard, props)); });
  return { dom, root, React, act };
}

test('PbacCard: starts collapsed with no data and shows the collapsed label, no total suffix', async () => {
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: null });
  const btn = document.querySelector('button');
  assert.ok(btn.textContent.includes('شمارش پد و لخته'));
  assert.ok(!btn.textContent.includes('مجموع این پریود'), 'no period total yet, so no suffix should render');
  await act(async () => { root.unmount(); });
});

test('PbacCard: auto-opens when the episode already carries a running pbacTotal, and shows it', async () => {
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 42 } });
  assert.ok(document.querySelector('.pbac-row'), 'card should already be open (counter rows visible)');
  const totalLine = [...document.querySelectorAll('span')].find(s => s.textContent.includes('مجموع این پریود'));
  assert.ok(totalLine, 'period total line should be present');
  assert.ok(totalLine.textContent.includes('۴۲'), 'total must be rendered with Persian digits, got: ' + totalLine.textContent);
  await act(async () => { root.unmount(); });
});

test('PbacCard: tapping a counter stepper saves the incremented value', async () => {
  const saves = [];
  const { act } = await mountPbacCard({ pbac: null, onSave: p => saves.push(p), episode: null });
  // Open the card first (starts collapsed with no data).
  const openBtn = document.querySelector('button');
  await act(async () => { openBtn.click(); });
  const incBtn = document.querySelectorAll('.pbac-stepper-btn')[1]; // first row's "+" button
  await act(async () => { incBtn.click(); });
  assert.equal(saves.length, 1, 'tapping + must save immediately, no separate save step');
  assert.equal(saves[0].pbac.pads.light, 1);
});

// PbacScoreBar's own always-visible threshold label also contains «منوراژی» (it's in the
// instrument's name, "Higham/PBAC menorrhagia threshold"), so these two vectors must not just
// substring-search document.body — that would pass even if the conditional note itself never
// rendered. Assert on the specific note's own distinguishing sentence instead.
const MENORRHAGIA_NOTE_PHRASE = 'مجموع این پریود به حدی رسیده';

test('PbacCard: the menorrhagia note only renders when the episode flags pbacPossibleMenorrhagia', async () => {
  const { act, root } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 120, pbacPossibleMenorrhagia: true } });
  assert.ok(document.body.textContent.includes(MENORRHAGIA_NOTE_PHRASE), 'menorrhagia note should render when the episode flags it');
  await act(async () => { root.unmount(); });
});

test('PbacCard: the menorrhagia note is absent when the episode does not flag it', async () => {
  const { act, root } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 20, pbacPossibleMenorrhagia: false } });
  assert.ok(!document.body.textContent.includes(MENORRHAGIA_NOTE_PHRASE), 'menorrhagia note must not render when the episode does not flag it');
  await act(async () => { root.unmount(); });
});

// --- Urgent red-flag guidance (added 2026-08-30, audit item B3) --------------------------------
//
// This block exists BECAUSE the criterion it describes is undetectable: safetyGate's
// heavyBleedingSoakingPadsTwoHours is a rate, and days[iso] has no timestamps, so the card cannot
// tell six pads over twelve hours from six over three. A surface that counts, scores and compares
// against a medical threshold reads as "the app is watching this for me" — so if the one pattern
// meaning GO NOW is invisible to it, the card must say so or its implied promise is false.
//
// These vectors pin the parts a well-meaning edit would remove: the rate (not "heavy bleeding"),
// the can't-detect disclosure, and the urgency of the instruction.

// The card must be OPEN for the block to render, so each vector opens it the same way the
// counter-tap vector above does.
async function openCardText() {
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 10 } });
  const text = document.body.textContent;
  await act(async () => { root.unmount(); });
  return text;
}

test('pbac red flag: states the RATE, not a vague "very heavy" — the rate is the whole criterion', async () => {
  const text = await openCardText();
  assert.ok(text.includes('بیشتر از دو ساعت پشت سر هم'), 'the two-consecutive-hours window must survive');
  assert.ok(text.includes('هر ساعت یک پد یا تامپون کاملاً خیس'),
    '"very heavy" is exactly what she cannot judge — that is why she is counting');
});

test('pbac red flag: names the blood-loss symptoms that accompany it', async () => {
  const text = await openCardText();
  for (const sign of ['سرگیجه', 'ضعف', 'تپش قلب', 'غش']) {
    assert.ok(text.includes(sign), `the ${sign} warning sign must be listed`);
  }
});

test('pbac red flag: DISCLOSES that Dashtan cannot detect this — the safety argument for the whole block', async () => {
  const text = await openCardText();
  assert.ok(text.includes('دشتان نمی‌تونه این وضعیت رو خودش تشخیص بده'),
    'without this the card implies it is monitoring for the one thing it cannot see');
  assert.ok(text.includes('ساعت ثبت نمی‌شه'), 'and it must say WHY — no timestamps, not a tuning problem');
});

test('pbac red flag: tells her to act NOW, not to mention it at her next appointment', async () => {
  const text = await openCardText();
  assert.ok(text.includes('همون موقع به پزشک یا اورژانس مراجعه کن'),
    'every other clinical string in this app is deliberately non-urgent; this one is the exception');
  assert.ok(text.includes('منتظر تموم شدن پریود نمون'));
});

test('pbac red flag: renders as an ALERT, not as another dim explanatory note', async () => {
  // The first version of this block was 12px --text-dim in a plain --line box — visually identical
  // to the intro paragraph directly above it, so it read as more intro (the maintainers' report). jsdom
  // cannot check pixels, but it can check that the block claims the design system's alert
  // treatment rather than the ordinary-prose one, which is the part a restyle would silently undo.
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 10 } });
  const banner = document.querySelector('.alert-banner.alert-warning');
  assert.ok(banner, 'the red flag must use the alert treatment, not a plain bordered div');
  assert.ok(banner.textContent.includes('بیشتر از دو ساعت پشت سر هم'),
    'and it must be the red-flag block that carries it, not some other banner');
  assert.ok(banner.querySelector('.alert-title'), 'the heading must be a full-contrast alert title, not 12px dim text');
  await act(async () => { root.unmount(); });
});

test('pbac red flag: triggers render as a SCANNABLE LIST, not one run-on sentence', async () => {
  // The second half of the redesign ("the whole section is like other guide texts").
  // Alert styling alone did not fix it — three triggers welded into a single sentence is guide
  // prose whatever colour the box is, and a criterion that has to be parsed is not usable at the
  // moment it applies.
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 10 } });
  const items = [...document.querySelectorAll('.pbac-redflag-list li')];
  assert.equal(items.length, 3, 'the rate, the clots and the blood-loss symptoms are three separate triggers');
  assert.ok(items[0].textContent.includes('بیشتر از دو ساعت پشت سر هم'), 'the rate must be its own item');
  assert.ok(items[2].textContent.includes('سرگیجه'), 'the symptoms must be their own item');
  await act(async () => { root.unmount(); });
});

test('pbac red flag: the instruction is its own emphasised line, not buried at the end of a clause', async () => {
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 10 } });
  const action = document.querySelector('.pbac-redflag-action');
  assert.ok(action, 'the "what to do" line must be structurally distinct — it is the point of the block');
  assert.ok(action.textContent.includes('همون موقع به پزشک یا اورژانس مراجعه کن'));
  await act(async () => { root.unmount(); });
});

test('pbac red flag: uses the warning glyph, not the lightning bolt it first shipped with', async () => {
  // IcoBolt reads as energy, not danger, and the app had no warning glyph at all until IcoWarning
  // was added. Asserted via the exclamation strokes, which the bolt (a single closed path) has
  // none of — a structural property rather than a brittle path-data string.
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 10 } });
  const icon = document.querySelector('.alert-banner.alert-warning .alert-icon');
  assert.ok(icon, 'the banner must carry an icon');
  assert.equal(icon.querySelectorAll('line').length, 2,
    'the warning glyph is a triangle plus an exclamation (two line strokes); the bolt has none');
  await act(async () => { root.unmount(); });
});

test('pbac counters carry the staining anchors that stand in for the missing pictorial chart', async () => {
  // Decision D2 (2026-09-07). PBAC is the PICTORIAL chart and Dashtan ships no pictures, which is
  // one of the two review-named causes of its 7.5–97% pooled specificity: «متوسط» meant whatever
  // each user decided it meant, while the weights step 5 -> 20 across that guess. The hints are a
  // textual substitute (images are a bundle cost and, under this app's threat model, a much louder
  // tell than a number) — a partial restoration, and the test pins that it reached the screen.
  const { root, act } = await mountPbacCard({ pbac: null, onSave: () => {}, episode: { pbacTotal: 10 } });
  const hints = [...document.querySelectorAll('.pbac-row-hint')].map(h => h.textContent);
  // Three levels, rendered for BOTH the pads group and the tampons group.
  assert.equal(hints.length, 6, 'expected 3 hints on pads + 3 on tampons, got ' + hints.length);
  assert.ok(hints.some(h => h.includes('یک‌چهارم')), 'the light anchor must name a proportion');
  assert.ok(hints.some(h => h.includes('حدود نصفش')), 'the moderate anchor must name a proportion');
  assert.ok(hints.some(h => h.includes('تقریباً همه‌ش')), 'the soaked anchor must name saturation');
  // The clot and flooding rows deliberately take no hint — clotLarge already carries its own size
  // anchor («بزرگ‌تر از یک سکه») and flooding is a count of events, not a degree of staining.
  const rows = document.querySelectorAll('.pbac-row');
  assert.ok(rows.length > 6, 'the clot/flooding rows should still be present');
  await act(async () => { root.unmount(); });
});
