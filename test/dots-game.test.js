// Dots and boxes against Dashtan (2026-10-12). The rules and Dashtan's move choice are pure
// (src/games/dotsLogic.js), so most of this runs without React; one mount checks the board and the
// turn hand-over end to end.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

async function load(entryExports) {
  const out = await esbuild.build({
    stdin: { contents: entryExports, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__probe;
}

let L;
test.before(async () => {
  L = await load(`import * as logic from '../src/games/dotsLogic.js'; globalThis.__probe = logic;`);
});

// Draws the given lines without turn checks, for setting up positions.
function position(edges) {
  return new Map(edges.map(edge => [edge, 'you']));
}

test('board: 8×10 dots, every line borders one or two boxes, and the gap meets the 44px floor', () => {
  assert.equal(L.COLS, 8);
  assert.equal(L.ROWS, 10);
  assert.equal(L.EDGES.length, L.ROWS * (L.COLS - 1) + (L.ROWS - 1) * L.COLS);
  assert.equal(new Set(L.EDGES).size, L.EDGES.length, 'no duplicate lines');
  // The Rest tab leaves 328px on a 360px phone; the board scales to that width.
  const gapPx = L.GAP * 328 / L.BOARD_W;
  assert.ok(gapPx >= 44, `gap between dots is ${gapPx.toFixed(1)}px, under the 44px touch floor`);
});

test('applyMove: drawing the fourth side closes the box, the closer keeps the turn', () => {
  const [top, bottom, left, right] = L.boxSides(0, 0);
  let state = { ...L.newGame(), drawn: position([top, bottom, left]) };
  state = L.applyMove(state, right, 'you');
  assert.equal(state.owners.get('0-0'), 'you');
  assert.equal(state.turn, 'you', 'closing a box earns another move');
});

test('applyMove: a line that closes nothing passes the turn; illegal moves change nothing', () => {
  const start = L.newGame();
  const after = L.applyMove(start, 'h-0-0', 'you');
  assert.equal(after.turn, 'dashtan');
  assert.equal(after.drawn.get('h-0-0'), 'you');
  assert.equal(L.applyMove(after, 'h-0-0', 'dashtan'), after, 'a line already drawn');
  assert.equal(L.applyMove(after, 'h-1-0', 'you'), after, 'not her turn');
});

test('applyMove: one line can close two boxes at once', () => {
  // Boxes (0,0) and (0,1) share v-0-1; draw every other side of both.
  const sides = [...L.boxSides(0, 0), ...L.boxSides(0, 1)].filter(edge => edge !== 'v-0-1');
  const state = L.applyMove({ ...L.newGame(), drawn: position(sides) }, 'v-0-1', 'you');
  assert.equal(state.owners.size, 2);
});

test('Dashtan takes a box when one is open', () => {
  const [top, bottom, left, right] = L.boxSides(3, 4);
  const drawn = position([top, bottom, left]);
  for (let trial = 0; trial < 20; trial++) assert.equal(L.chooseAiEdge(drawn), right);
});

test('Dashtan never hands her a box while a safe line exists', () => {
  // Box (0,0) has two sides drawn: its other two lines are unsafe; plenty of safe ones remain.
  const [top, , left] = L.boxSides(0, 0);
  const drawn = position([top, left]);
  const unsafe = new Set(['h-1-0', 'v-0-1']);
  for (let trial = 0; trial < 50; trial++) assert.ok(!unsafe.has(L.chooseAiEdge(drawn)));
});

test('a whole game between two Dashtans terminates with every box owned', () => {
  let state = L.newGame();
  state = { ...state, turn: 'dashtan' };
  let guard = 0;
  while (state.owners.size < (L.ROWS - 1) * (L.COLS - 1) && guard++ < 1000) {
    const player = state.turn;
    state = L.applyMove(state, L.chooseAiEdge(state.drawn), player);
    if (state.turn === 'you') state = { ...state, turn: 'dashtan' }; // let one strategy play both sides
  }
  assert.equal(state.drawn.size, L.EDGES.length);
  assert.equal(state.owners.size, (L.ROWS - 1) * (L.COLS - 1));
});

test('DotsGame: tapping a line draws it, hands the turn to Dashtan, and Dashtan answers', async (t) => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { React, act, createRoot, DotsGame } = await load(`
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { DotsGame } from '../src/games/DotsGame.jsx';
    globalThis.__probe = { React, act, createRoot, DotsGame };
  `);
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(DotsGame, { stats: { wins: 0, losses: 0, draws: 0 }, onResult: () => {} })); });

  assert.equal(document.querySelector('.dots-board').getAttribute('aria-label'), 'بازی نقطه‌ها');
  assert.equal(document.querySelectorAll('.dots-dot').length, 80);
  assert.equal(document.querySelector('.dots-status').textContent, 'نوبت توست — یک خط بکش');
  assert.equal(document.querySelectorAll('.dots-score dd')[0].textContent, '۰');

  await act(async () => { document.querySelector('.dots-hit').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.equal(document.querySelectorAll('.dots-line.you').length, 1);
  assert.equal(document.querySelector('.dots-status').textContent, 'نوبت دشتان…');

  await act(async () => { t.mock.timers.tick(500); });
  assert.equal(document.querySelectorAll('.dots-line.dashtan').length, 1, 'Dashtan drew one line');
  assert.equal(document.querySelector('.dots-status').textContent, 'نوبت توست — یک خط بکش');
  await act(async () => { root.unmount(); });
});
