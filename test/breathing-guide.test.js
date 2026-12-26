// BreathingGuide (2026-10-12 redesign): the six-petal flower, its phase states, the five-round
// counter, and the stop/finish behaviour. Timers are driven by node:test's mock timers.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

async function mountBreathingGuide(props = { pattern: 'box', onPatternChange: () => {} }) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react';
    import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { BreathingGuide } from '../src/games/BreathingGuide.jsx';
    globalThis.__probe = { React, act, createRoot, BreathingGuide };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, BreathingGuide } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(BreathingGuide, props)); });
  return { root, act, dom };
}

const flower = () => document.querySelector('.breathe-circle');
const label = () => document.querySelector('.breathe-label').textContent;
const roundsDone = () => document.querySelectorAll('.breathe-round.done').length;

test('BreathingGuide: idle flower has six petals, is the start control, and shows five empty rounds', async () => {
  const { root, act } = await mountBreathingGuide();
  assert.equal(flower().getAttribute('data-phase'), 'idle');
  assert.equal(flower().getAttribute('role'), 'button');
  assert.equal(document.querySelectorAll('.breathe-petal').length, 6);
  assert.equal(label(), 'برای شروع، گل رو لمس کن');
  assert.equal(document.querySelectorAll('.breathe-round').length, 5);
  assert.equal(roundsDone(), 0);
  assert.equal(document.querySelector('.breathe-btn'), null, 'no stop button while idle');
  assert.equal(document.querySelector('.breathe-count'), null, 'no countdown number: the motion is the timer');
  await act(async () => { root.unmount(); });
});

test('BreathingGuide: tapping starts the in-breath, the petal transition lasts the phase, stop returns to idle', async () => {
  const { root, act } = await mountBreathingGuide();
  await act(async () => { flower().click(); });
  assert.equal(flower().getAttribute('data-phase'), 'in');
  assert.equal(label(), 'دم');
  assert.equal(flower().style.getPropertyValue('--phase-dur'), '4000ms');
  assert.equal(flower().getAttribute('role'), null, 'tapping mid-session must not restart it');

  const stop = document.querySelector('.breathe-btn');
  assert.equal(stop.textContent, 'توقف');
  await act(async () => { stop.click(); });
  assert.equal(flower().getAttribute('data-phase'), 'idle');
  assert.equal(label(), 'برای شروع، گل رو لمس کن');
  await act(async () => { root.unmount(); });
});

test('BreathingGuide: rounds fill as cycles complete, and after five it stops by itself', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { root, act } = await mountBreathingGuide({ pattern: '478', onPatternChange: () => {} });
  await act(async () => { flower().click(); });
  // one phase at a time, so each effect re-arms its timer before the next tick
  const advance = async (ms) => { await act(async () => { t.mock.timers.tick(ms); }); };
  await advance(4000); await advance(7000);
  assert.equal(flower().getAttribute('data-phase'), 'out');
  assert.equal(roundsDone(), 0);
  await advance(8000);
  assert.equal(roundsDone(), 1, 'one full cycle = one round');
  for (let round = 1; round < 5; round++) { await advance(4000); await advance(7000); await advance(8000); }
  assert.equal(roundsDone(), 5);
  assert.equal(flower().getAttribute('data-phase'), 'idle', 'stops on its own after five rounds');
  assert.equal(label(), 'پنج دور کامل شد. آفرین.');
  assert.equal(document.querySelector('.breathe-btn'), null);
  await act(async () => { root.unmount(); });
});
