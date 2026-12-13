// Regression coverage for PainCard — added 2026-08-24 alongside the i18n migration of this
// component's leftover prose. Pass 1 of
// the original table migrated only its four option arrays (side/location/severity/duration); this
// pass covers the section labels, clear button, and note field around them. No dedicated test
// existed before this pass. Same mounting technique as granular-symptom-grid.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountPainCard(props) {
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
    import { PainCard } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, PainCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, PainCard } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(PainCard, props)); });
  return { root, act };
}

test('PainCard: renders the title and all four section labels', async () => {
  const { root, act } = await mountPainCard({ iso: '2026-08-24', data: {}, onLog: () => {} });
  assert.ok(document.body.textContent.includes('جزئیات درد شکم و لگن'), 'title should render');
  assert.ok(document.body.textContent.includes('سمت درد'), 'side label should render');
  assert.ok(document.body.textContent.includes('محل درد'), 'location label should render');
  assert.ok(document.body.textContent.includes('شدت درد'), 'severity label should render');
  assert.ok(document.body.textContent.includes('تداوم زمانی'), 'duration label should render');
  await act(async () => { root.unmount(); });
});

test('PainCard: the note field carries the label and placeholder', async () => {
  const { root, act } = await mountPainCard({ iso: '2026-08-24', data: {}, onLog: () => {} });
  assert.ok(document.body.textContent.includes('توضیح (اختیاری)'), 'note label should render');
  const input = document.querySelector('input.field-text');
  assert.equal(input.placeholder, 'مثلاً مبهم، تیرکشنده به پا، با تهوع...');
  await act(async () => { root.unmount(); });
});

test('PainCard: the clear button only renders once pain data exists, and clears on tap', async () => {
  let logged = null;
  const { root, act } = await mountPainCard({ iso: '2026-08-24', data: {}, onLog: (iso, patch) => { logged = patch; } });
  const findByText = txt => [...document.querySelectorAll('button')].find(b => b.textContent === txt);
  assert.equal(findByText('پاک کردن داده‌ها'), undefined, 'clear button absent with no pain data logged');
  await act(async () => { root.unmount(); });

  const { root: root2, act: act2 } = await mountPainCard({
    iso: '2026-08-24', data: { pain: { side: 'right' } }, onLog: (iso, patch) => { logged = patch; },
  });
  const clearBtn = findByText('پاک کردن داده‌ها');
  assert.ok(clearBtn, 'clear button should render once pain data exists');
  await act2(async () => { clearBtn.click(); });
  assert.equal(logged.pain, null, 'clearing should log a null pain object');
  await act2(async () => { root2.unmount(); });
});

// relief/impact (added 2026-09-24). Drives the real tap path — a unit test of painPatternNote cannot
// prove the card ever writes the fields it reads.
test('PainCard: the painkiller and daily-activity questions render and write pain.relief / pain.impact', async () => {
  let logged = null;
  const { root, act } = await mountPainCard({ iso: '2026-08-24', data: {}, onLog: (iso, patch) => { logged = patch; } });
  assert.ok(document.body.textContent.includes('مسکن خوردی؟ اثر کرد؟'), 'relief label should render');
  assert.ok(document.body.textContent.includes('جلوی کارهای روزمره‌ات را گرفت؟'), 'impact label should render');
  const findByText = txt => [...document.querySelectorAll('button')].find(b => b.textContent === txt);
  await act(async () => { findByText('اثر نکرد').click(); });
  assert.deepEqual(logged.pain, { relief: 'not_helped' });
  await act(async () => { root.unmount(); });

  const { root: root2, act: act2 } = await mountPainCard({ iso: '2026-08-24', data: { pain: { relief: 'not_helped' } }, onLog: (iso, patch) => { logged = patch; } });
  await act2(async () => { findByText('نتوانستم انجامشان بدهم').click(); });
  assert.deepEqual(logged.pain, { relief: 'not_helped', impact: 'stopped' }, 'impact is added without dropping relief');
  await act2(async () => { findByText('اثر نکرد').click(); });
  assert.equal(logged.pain, null, 'tapping the selected option again clears it; with nothing left the entry is null, as for every other field');
  await act2(async () => { root2.unmount(); });
});

// radiatesToLeg (2026-11-18, user report). Drives the real tap: on, the see-a-doctor note appears; tapping
// again clears it, and with nothing else logged the entry is null.
test('PainCard: «به پا تیر می‌کشه» toggles pain.radiatesToLeg and shows its note only when on', async () => {
  let logged = null;
  const findByText = txt => [...document.querySelectorAll('button')].find(b => b.textContent === txt);
  const { root, act } = await mountPainCard({ iso: '2026-11-18', data: {}, onLog: (iso, patch) => { logged = patch; } });
  assert.ok(!document.body.textContent.includes('به پزشک بگو'), 'the note is hidden until she marks it');
  await act(async () => { findByText('به پا تیر می‌کشه').click(); });
  assert.deepEqual(logged.pain, { radiatesToLeg: true });
  await act(async () => { root.unmount(); });

  const { root: root2, act: act2 } = await mountPainCard({ iso: '2026-11-18', data: { pain: { radiatesToLeg: true } }, onLog: (iso, patch) => { logged = patch; } });
  assert.ok(document.body.textContent.includes('به پزشک بگو'), 'the note shows once it is marked');
  await act2(async () => { findByText('به پا تیر می‌کشه').click(); });
  assert.equal(logged.pain, null);
  await act2(async () => { root2.unmount(); });
});
