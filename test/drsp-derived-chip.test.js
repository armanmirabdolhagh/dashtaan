// A symptom chip lit ONLY by the day's DRSP rating could not be switched off (user report,
// 2026-12-16): «اضطراب» and «مه مغزی» stayed on for 18–23 Azar and «حذف این علامت» did nothing.
// The chip is a render-time derivation from `drsp` (DRSP_ITEM_LEVEL_SPEC §7.3), so the delete
// button — which edits `symptoms[]` only — had nothing to remove. The fix keeps §7.3's one-way rule
// (a chip tap never edits `drsp`) and instead makes the chip say where it comes from: a dashed
// chip, a sheet naming the DRSP form, and a button that opens the rating.
//
// These vectors drive the real DayEditor in jsdom (same mounting technique as lock-screen.test.js),
// because the bug lived between two components: poolSymptoms was right and the sheet was right, and
// the screen still lied.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let P;
async function load() {
  if (P) return P;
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
    import { DayEditor } from '../src/components.jsx';
    import { poolSymptoms } from '../src/symptoms.jsx';
    import { t } from '../src/i18n.js';
    globalThis.__probe = { React, act, createRoot, DayEditor, poolSymptoms, t };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  P = globalThis.__probe;
  return P;
}

async function mount(entry, { drspEnabled = true } = {}) {
  const { React, act, createRoot, DayEditor } = await load();
  document.body.innerHTML = '<div id="root"></div>';
  const calls = { onSymptom: [], onLog: [] };
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(DayEditor, {
      iso: '2026-12-14', label: '', data: entry, entry,
      onLog: (...a) => calls.onLog.push(a), onSymptom: (...a) => calls.onSymptom.push(a),
      trackingGoal: 'track', enabledSymptoms: null, drspEnabled, a: null, profile: null,
    }));
  });
  return { root, act, calls };
}

const btn = text => [...document.querySelectorAll('button')].find(b => b.textContent.includes(text));
const chip = text => [...document.querySelectorAll('.symp-chip')].find(b => b.textContent.trim() === text);
const tick = () => new Promise(r => setTimeout(r, 5));

async function openSymptoms(act) {
  const { t } = P;
  await act(async () => { btn(t('dayTab.label.symptoms')).click(); });
}

test('poolSymptoms names which chips come from the DRSP rating and which she tapped', async () => {
  const { poolSymptoms } = await load();
  // The reporter's 23 Azar shape: DRSP only, no symptoms[] at all.
  const r = poolSymptoms({ flow: 'spotting', drsp: { '4': 3, '10': 2, '1': 4 } });
  assert.ok(r.fromDrsp.includes('anxiety') && r.fromDrsp.includes('brainfog'));
  assert.deepEqual(r.tapped, [], 'nothing was tapped');
  const both = poolSymptoms({ symptoms: ['anxiety'], drsp: { '4': 3 } });
  assert.deepEqual(both.tapped, ['anxiety']);
  assert.ok(both.fromDrsp.includes('anxiety'));
  assert.deepEqual(poolSymptoms(null), { selected: [], levels: {}, fromDrsp: [], tapped: [] });
});

test('a chip lit only by DRSP is marked, and its sheet points at the rating instead of a dead delete', async () => {
  const { t } = await load();
  const { root, act, calls } = await mount({ flow: 'spotting', drsp: { '4': 3 } });
  await openSymptoms(act);
  const c = chip(t('symptom.label.anxiety'));
  assert.ok(c, 'anxiety chip renders');
  assert.ok(c.classList.contains('active') && c.classList.contains('is-drsp'), 'lit, and marked as DRSP-lit');
  assert.equal(c.getAttribute('aria-label'), t('granularSymptomGrid.chip.drspAria', { name: t('symptom.label.anxiety') }));

  await act(async () => { c.click(); });
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog.textContent.includes(t('granularSymptomGrid.drawer.drspBody')), 'the sheet names the source');
  assert.ok(!dialog.textContent.includes(t('granularSymptomGrid.drawer.deleteButton')),
    'no delete button: it removed nothing and was the reported bug');

  await act(async () => { btn(t('granularSymptomGrid.drawer.openDrspButton')).click(); await tick(); });
  assert.equal(document.querySelector('[role="dialog"]'), null, 'sheet closes');
  const row = document.querySelector('.drsp-card [data-drsp-n="4"]');
  assert.ok(row, 'the DRSP form opened on the anxiety item');
  assert.deepEqual(calls.onSymptom, [], 'a chip tap never writes symptoms[] here');
  assert.deepEqual(calls.onLog, [], '…and never edits drsp (§7.3 one-way)');
  await act(async () => { root.unmount(); });
});

test('with the DRSP form switched off, the sheet explains how to reach it and offers no dead button', async () => {
  const { t } = await load();
  const { root, act } = await mount({ drsp: { '4': 3 } }, { drspEnabled: false });
  await openSymptoms(act);
  await act(async () => { chip(t('symptom.label.anxiety')).click(); });
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog.textContent.includes(t('granularSymptomGrid.drawer.drspBodyOff')));
  assert.equal(btn(t('granularSymptomGrid.drawer.openDrspButton')), undefined);
  await act(async () => { root.unmount(); });
});

test('a chip both tapped and DRSP-rated keeps its delete, with a note that the rating keeps it lit', async () => {
  const { t } = await load();
  const { root, act, calls } = await mount({ symptoms: ['anxiety'], sympLevels: { anxiety: 2 }, drsp: { '4': 3 } });
  await openSymptoms(act);
  const c = chip(t('symptom.label.anxiety'));
  assert.ok(!c.classList.contains('is-drsp'), 'she logged it herself — not marked as DRSP-only');
  await act(async () => { c.click(); });
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog.textContent.includes(t('granularSymptomGrid.drawer.drspAlsoNote')));
  await act(async () => { btn(t('granularSymptomGrid.drawer.deleteButton')).click(); });
  assert.deepEqual(calls.onSymptom, [['2026-12-14', 'anxiety', 0]], 'delete still clears her own tap');
  await act(async () => { root.unmount(); });
});

test('an ordinary tapped chip shows neither the mark nor the note', async () => {
  const { t } = await load();
  const { root, act } = await mount({ symptoms: ['anxiety'], sympLevels: { anxiety: 2 } });
  await openSymptoms(act);
  const c = chip(t('symptom.label.anxiety'));
  assert.ok(!c.classList.contains('is-drsp'));
  await act(async () => { c.click(); });
  assert.ok(!document.querySelector('[role="dialog"]').textContent.includes(t('granularSymptomGrid.drawer.drspAlsoNote')));
  await act(async () => { root.unmount(); });
});
