// DailyHabitCard under decoy (2026-09-22).
//
// The habit engine moved onto the Calendar, which is PINNED — so unlike the opt-in tab it replaced,
// this card is on screen for every user, including a session someone else opened with the decoy PIN.
// The gate therefore has to do more than hide the list: it must stop the twin key being READ at all.
// An hourly pattern of her habits, and three months of what she has been doing about her cycle, are
// exactly the inferences that must not exist on screen while decoy mode is showing.
//
// ui-smoke cannot reach this — that harness has no way to enter decoy mode (it needs an unlock with
// the decoy PIN), and seeding a decoyHash does not put the app in it. So this mounts the component.

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const { loadEngine } = require('./extract-engine.js');
const engine = loadEngine();

function fourCycles() {
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 5; c++) {
    for (let i = 0; i < 4; i++) days[engine.addISO(start, i)] = { flow: i < 2 ? 'medium' : 'light' };
    start = engine.addISO(start, 28);
  }
  return days;
}
engine.setToday('2026-05-10');
const DAYS = fourCycles();
const A = engine.analyze(DAYS, 'track', 'regular');

async function render(isDecoy) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  global.localStorage = dom.window.localStorage;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { DailyHabitCard } from '../src/DailyHabit.jsx';
    globalThis.__probe = { React, act, createRoot, DailyHabitCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, DailyHabitCard } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(DailyHabitCard, {
      a: A, days: DAYS, today: '2026-05-10', isDecoy,
    }));
  });
  // Two flushes: the twin state arrives from a promise, so one act() can settle the mount while the
  // state that produces the actions has not landed yet — which would make the decoy case pass for
  // the wrong reason.
  await act(async () => { await new Promise(r => setTimeout(r, 0)); });
  const html = document.getElementById('root').innerHTML;
  await act(async () => { root.unmount(); });
  return html;
}

test('control: with decoy OFF the card actually renders something', async () => {
  // Without this, the decoy vector below passes whenever the card is broken for everyone.
  const html = await render(false);
  assert.ok(html.length > 0, 'the habit card rendered nothing at all with decoy off');
  assert.ok(html.includes('پیشنهادهای امروز'), `expected the habits heading, got: ${html.slice(0, 200)}`);
});

test('with decoy ON the card renders nothing — no heading, no actions, no empty state', async () => {
  const html = await render(true);
  assert.equal(html, '',
    `the habit card rendered under decoy: ${html.slice(0, 300)}\n` +
    'It must render NOTHING — not an empty state and not a placeholder. A visible "no suggestions ' +
    'today" is itself a tell that there is something to suggest when she is alone.');
});

test('the decoy gate covers the LOAD, not only the render', async () => {
  // Source-level, because the absence of a read is not observable from the DOM. The effect must
  // return before getTwinState() when isDecoy is set — a version that loads and then renders null
  // still pulls her habit history into memory on a coerced session.
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'DailyHabit.jsx'), 'utf8');
  const effect = src.slice(src.indexOf('useEffect(() => {'), src.indexOf('getTwinState()'));
  assert.match(effect, /if \(isDecoy\)/,
    'getTwinState() is reached without an isDecoy early return ahead of it');
});
