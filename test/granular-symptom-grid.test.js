// Regression coverage for GranularSymptomGrid — added 2026-08-24 alongside the i18n migration of
// this component's leftover prose. Pass 1
// of the original table migrated only its `levelLabels` catalog; this pass covers the «بیشتر»/
// «کمتر» expander and the severity-editing bottom sheet. No dedicated test existed before this
// pass. Same mounting technique as install-banner.test.js/drsp-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const ITEMS = [
  { id: 'cramps', icon: 'cramps', labelKey: 'symptom.label.cramps' },
  { id: 'bloating', icon: 'bloating', labelKey: 'symptom.label.bloating' },
  { id: 'acne', icon: 'acne', labelKey: 'symptom.label.acne' },
];

async function mountGrid(props) {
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
    import { GranularSymptomGrid } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, GranularSymptomGrid };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, GranularSymptomGrid } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(GranularSymptomGrid, props)); });
  return { root, act };
}

test('GranularSymptomGrid: the expander toggles between «بیشتر (N)» and «کمتر»', async () => {
  const { root, act } = await mountGrid({
    items: ITEMS, selected: [], levels: {}, onChange: () => {}, isPms: false,
    disclosureIds: ['cramps'],
  });
  const findByText = txt => [...document.querySelectorAll('button')].find(b => b.textContent.includes(txt));
  const moreBtn = findByText('بیشتر');
  assert.ok(moreBtn, 'more-expander should render with hidden items behind it');
  assert.ok(moreBtn.textContent.includes('۲'), 'hidden count should render localized (2 of 3 items hidden)');
  await act(async () => { moreBtn.click(); });
  const lessBtn = findByText('کمتر');
  assert.ok(lessBtn, 'expanding should flip the label to کمتر');
  await act(async () => { root.unmount(); });
});

test('GranularSymptomGrid: tapping a selected chip opens the severity drawer with its title/subtitle', async () => {
  const { root, act } = await mountGrid({
    items: ITEMS, selected: ['cramps'], levels: { cramps: 2 }, onChange: () => {}, isPms: false,
  });
  const chip = [...document.querySelectorAll('.symp-chip')].find(b => b.textContent.includes('گرفتگی') || b.className.includes('active'));
  assert.ok(chip, 'the already-selected chip should render active');
  await act(async () => { chip.click(); });
  assert.ok(document.body.textContent.includes('تنظیم شدت:'), 'drawer title prefix should render');
  assert.ok(document.body.textContent.includes('میزان شدت این مورد را برای ثبت امروز مشخص کنید'), 'drawer subtitle should render');
  assert.ok(document.body.textContent.includes('سبک (Mild)'));
  assert.ok(document.body.textContent.includes('متوسط (Moderate)'));
  assert.ok(document.body.textContent.includes('شدید (Severe)'));
  assert.ok(document.body.textContent.includes('حذف این علامت'));
  assert.ok(document.body.textContent.includes('بستن'));
  await act(async () => { root.unmount(); });
});

test('GranularSymptomGrid: closing the drawer via «بستن» removes it', async () => {
  const { root, act } = await mountGrid({
    items: ITEMS, selected: ['cramps'], levels: { cramps: 2 }, onChange: () => {}, isPms: false,
  });
  const chip = document.querySelector('.symp-chip.active');
  await act(async () => { chip.click(); });
  assert.ok(document.querySelector('.drawer'), 'drawer should be open');
  const closeBtn = [...document.querySelectorAll('.btn-quiet')].find(b => b.textContent.includes('بستن'));
  await act(async () => { closeBtn.click(); });
  assert.equal(document.querySelector('.drawer'), null, 'drawer should close');
  await act(async () => { root.unmount(); });
});

// --- Context card follows the chip, and only while that chip is logged (added 2026-09-23) --------
// The two vectors below are mutually controlling: the first proves the card DOES follow the last
// tapped chip, the second proves it STOPS following it once that chip is deleted. Before the fix,
// the second failed — the headache card stayed up on a day where only cramps was logged.

const CONTEXT_ITEMS = [
  { id: 'cramps', icon: 'cramps', labelKey: 'symptom.label.cramps' },
  { id: 'headache', icon: 'headache', labelKey: 'symptom.label.headache' },
];

test('GranularSymptomGrid: the context card names the last-tapped logged symptom', async () => {
  const { root, act } = await mountGrid({
    items: CONTEXT_ITEMS, selected: ['headache', 'cramps'], levels: { headache: 2, cramps: 2 },
    onChange: () => {}, isPms: false,
  });
  const headacheChip = [...document.querySelectorAll('.symp-chip')].find(b => b.textContent.includes('سردرد'));
  await act(async () => { headacheChip.click(); });
  assert.ok(document.body.textContent.includes('سردرد طبیعیه؟'), 'card title should name the tapped symptom');
  await act(async () => { root.unmount(); });
});

test('GranularSymptomGrid: deleting the last-tapped symptom moves the card to one that is still logged', async () => {
  let selected = ['cramps', 'headache'];
  const levels = { cramps: 2, headache: 2 };
  const props = () => ({ items: CONTEXT_ITEMS, selected, levels, isPms: false, onChange: (id, lvl) => {
    if (lvl === 0) selected = selected.filter(x => x !== id);
  } });
  const { root, act } = await mountGrid(props());
  const { React, GranularSymptomGrid } = globalThis.__probe;
  const headacheChip = [...document.querySelectorAll('.symp-chip')].find(b => b.textContent.includes('سردرد'));
  await act(async () => { headacheChip.click(); });           // active chip → opens the drawer, marks it last-tapped
  const deleteBtn = [...document.querySelectorAll('.btn-danger')].find(b => b.textContent.includes('حذف این علامت'));
  await act(async () => { deleteBtn.click(); });
  await act(async () => { root.render(React.createElement(GranularSymptomGrid, props())); });
  assert.deepEqual(selected, ['cramps'], 'precondition: headache was deleted');
  assert.ok(!document.body.textContent.includes('سردرد طبیعیه؟'), 'card must not describe a symptom that is no longer logged');
  assert.ok(document.body.textContent.includes('گرفتگی عضلانی طبیعیه؟'), 'card should fall back to the symptom still logged');
  await act(async () => { root.unmount(); });
});

// Users' report 2026-10-05: the grid follows what she logs. `usage` puts her most-logged symptoms
// first and gives them the collapsed slots ahead of the generic defaults.
test('GranularSymptomGrid: usage orders chips by her own counts and un-hides a used non-default', async () => {
  const items = [...ITEMS, { id: 'nausea', icon: 'nausea', labelKey: 'symptom.label.nausea' }];
  const { root, act } = await mountGrid({
    items, selected: [], levels: {}, onChange: () => {}, isPms: false, usage: { nausea: 5, acne: 2 },
  });
  const chips = [...document.querySelectorAll('.symp-chip')].map(b => b.textContent).filter(x => !x.includes('بیشتر'));
  assert.ok(chips[0].includes('تهوع'), 'most-logged first, even though nausea is not a default chip');
  assert.ok(chips[1].includes('آکنه'));
  assert.equal(chips.length, 4);
  await act(async () => { root.unmount(); });
});
test('GranularSymptomGrid: without usage the catalogue order and default disclosure are unchanged', async () => {
  const items = [...ITEMS, { id: 'nausea', icon: 'nausea', labelKey: 'symptom.label.nausea' }];
  const { root, act } = await mountGrid({ items, selected: [], levels: {}, onChange: () => {}, isPms: false });
  const chips = [...document.querySelectorAll('.symp-chip')].map(b => b.textContent).filter(x => !x.includes('بیشتر'));
  assert.equal(chips.length, 3, 'nausea stays behind «بیشتر»');
  assert.ok(chips[0].includes('گرفتگی'));
  await act(async () => { root.unmount(); });
});
