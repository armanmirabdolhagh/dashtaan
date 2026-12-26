// Regression coverage for the src/games/* i18n migration — added 2026-08-24.
// Scope is the game COMPONENTS' own chrome
// (buttons, statuses, aria-labels) — gamesContent.jsx's BREATH_PATTERNS/YOGA_POSES/
// GROUNDING_STEPS/AMBIENT_TRACKS catalogs are deliberately untouched (see messages.fa.js's own
// header comment for the reasoning) and are exercised here only incidentally, never asserted on.
// None of these components had a dedicated test before this pass. Same mounting technique as
// test/components-remainder-catchall.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountComponent(importPath, componentName, props) {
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
    import { ${componentName} } from '${importPath}';
    import { ConfirmHost } from '../src/ConfirmDialog.jsx';
    globalThis.__probe = { React, act, createRoot, Component: ${componentName}, ConfirmHost };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Component, ConfirmHost } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  // ConfirmHost beside it, as App mounts it (ConfirmDialog.jsx: native confirm() is banned).
  await act(async () => { root.render(React.createElement(React.Fragment, null, React.createElement(Component, props), React.createElement(ConfirmHost))); });
  return { root, act };
}

// --- AmbientPlayer -------------------------------------------------------------------------------

const idleSound = { playing: false, play: () => {}, stop: () => {} };

test('ListenPlayer: shows the track title and tagline, the play toggle, skip buttons and the volume', async () => {
  const { root, act } = await mountComponent('../src/games/AmbientPlayer.jsx', 'ListenPlayer', {
    sound: idleSound, track: null, favorites: [], volume: 0.5,
    onSelect: () => {}, onToggleFavorite: () => {}, onVolumeChange: () => {},
  });
  assert.equal(document.querySelector('.listen-title').textContent, 'باران');
  assert.equal(document.querySelector('.listen-tagline').textContent, 'یه نفس عمیق زیر بارون');
  assert.equal(document.querySelector('.listen-toggle').getAttribute('aria-label'), 'پخش صدای پس‌زمینه');
  const [prev, next] = document.querySelectorAll('.listen-skip');
  assert.equal(prev.getAttribute('aria-label'), 'صدای قبلی');
  assert.equal(next.getAttribute('aria-label'), 'صدای بعدی');
  assert.equal(document.querySelector('.listen-heart').getAttribute('aria-label'), 'اضافه کردن به محبوب‌ها');
  assert.equal(document.querySelector('.listen-volume').getAttribute('aria-label'), 'بلندی صدا');
  await act(async () => { root.unmount(); });
});

test('ListenPlayer: skipping while stopped selects without playing; while playing it plays the next track', async () => {
  const selected = [];
  const played = [];
  const { root, act } = await mountComponent('../src/games/AmbientPlayer.jsx', 'ListenPlayer', {
    sound: idleSound, track: 'rain', favorites: [], volume: 0.5,
    onSelect: id => selected.push(id), onToggleFavorite: () => {}, onVolumeChange: () => {},
  });
  await act(async () => { document.querySelectorAll('.listen-skip')[1].click(); });
  assert.deepEqual(selected, ['waves']);
  await act(async () => { document.querySelectorAll('.listen-skip')[0].click(); });
  assert.deepEqual(selected, ['waves', 'piano'], 'previous from the first track wraps to the last');
  await act(async () => { root.unmount(); });

  const playing = { playing: true, play: id => played.push(id), stop: () => {} };
  const { root: root2, act: act2 } = await mountComponent('../src/games/AmbientPlayer.jsx', 'ListenPlayer', {
    sound: playing, track: 'rain', favorites: [], volume: 0.5,
    onSelect: id => selected.push(id), onToggleFavorite: () => {}, onVolumeChange: () => {},
  });
  assert.equal(document.querySelector('.listen-toggle').getAttribute('aria-label'), 'قطع صدای پس‌زمینه');
  await act2(async () => { document.querySelectorAll('.listen-skip')[1].click(); });
  assert.deepEqual(played, ['waves']);
  assert.deepEqual(selected, ['waves', 'piano'], 'a skip while playing goes through play(), not onSelect');
  await act2(async () => { root2.unmount(); });
});

test('ListenPlayer: hearted tracks come first in skip order, and the heart reports the current track', async () => {
  const selected = [];
  const toggled = [];
  const { root, act } = await mountComponent('../src/games/AmbientPlayer.jsx', 'ListenPlayer', {
    sound: idleSound, track: 'piano', favorites: ['piano', 'waves'], volume: 0.5,
    onSelect: id => selected.push(id), onToggleFavorite: id => toggled.push(id), onVolumeChange: () => {},
  });
  const heart = document.querySelector('.listen-heart');
  assert.equal(heart.getAttribute('aria-pressed'), 'true');
  assert.equal(heart.getAttribute('aria-label'), 'برداشتن از محبوب‌ها');
  await act(async () => { heart.click(); });
  assert.deepEqual(toggled, ['piano']);
  // Order is [waves, piano] (hearted, catalogue order) then [rain, noise]: next after piano is rain.
  await act(async () => { document.querySelectorAll('.listen-skip')[1].click(); });
  assert.deepEqual(selected, ['rain']);
  await act(async () => { root.unmount(); });
});

// --- BreathingGuide -------------------------------------------------------------------------------

test('BreathingGuide: shows برای شروع، گل رو لمس کن before starting, tapping it starts, then توقف renders', async () => {
  const { root, act } = await mountComponent('../src/games/BreathingGuide.jsx', 'BreathingGuide', {
    pattern: 'box', onPatternChange: () => {},
  });
  assert.ok(document.body.textContent.includes('برای شروع، گل رو لمس کن'));
  // The برای شروع، گل رو لمس کن orb is the start control (2026-09-23) — there is no separate شروع button.
  assert.equal([...document.querySelectorAll('button')].find(b => b.textContent === 'شروع'), undefined);
  const orb = document.querySelector('.breathe-circle[role="button"]');
  assert.ok(orb, 'idle orb should be the start control');
  await act(async () => { orb.click(); });
  const stopBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'توقف');
  assert.ok(stopBtn, 'stop button should render once running');
  await act(async () => { root.unmount(); });
});

// --- GamesHub -------------------------------------------------------------------------------------

function makeGamesState(overrides = {}) {
  return {
    breathing: { pattern: 'box', lastUsedAt: null },
    ticTacToe: { wins: 0, losses: 0, draws: 0, difficulty: 'normal' },
    memory: { best: null },
    simon: { best: 0 },
    ambient: { lastTrack: null, volume: 0.5, favorites: [] },
    dots: { wins: 0, losses: 0, draws: 0 },
    ...overrides,
  };
}

test('GamesHub: renders the Peace Time header and the eight mockup tiles, none tangerine until one is chosen', async () => {
  const { root, act } = await mountComponent('../src/games/GamesHub.jsx', 'GamesHub', {
    games: makeGamesState(), onUpdate: () => {},
  });
  assert.equal(document.querySelector('.games-hub-title').textContent, 'وقت آرامش');
  const tiles = [...document.querySelectorAll('.games-grid .game-card')];
  assert.deepEqual(tiles.map(tile => tile.dataset.game),
    ['breathing', 'yoga', 'grounding', 'listen', 'versus', 'simon', 'memory', 'care']);
  assert.deepEqual(tiles.map(tile => tile.textContent),
    ['تنفس', 'کشش', 'حس کن', 'گوش بده', 'رقابت', 'به خاطر بسپار', 'کارت‌ها', 'مراقبت']);
  assert.equal(document.querySelectorAll('.game-card.accent').length, 0, 'no tile is tangerine on a fresh hub (Listen no longer is)');
  assert.equal(document.querySelector('.game-card.wide'), null, 'no wide tile since the redesign');
  assert.equal(document.querySelector('.ambient-pill'), null, 'the always-visible player pill is gone');
  await act(async () => { root.unmount(); });
});

test('GamesHub: every tile opens its page under a × close control, and close returns to the hub', async () => {
  const { root, act } = await mountComponent('../src/games/GamesHub.jsx', 'GamesHub', {
    games: makeGamesState(), onUpdate: () => {},
  });
  const expect = {
    breathing: '.breathe-circle', yoga: '.yoga-wrap', grounding: '.ground-wrap', listen: '.listen-wrap',
    versus: '.dots-board', simon: '.simon-pads', memory: '.memory-grid', care: '.care-list',
  };
  for (const [id, selector] of Object.entries(expect)) {
    await act(async () => { document.querySelector(`[data-game="${id}"]`).click(); });
    assert.ok(document.querySelector(selector), `${id} should open ${selector}`);
    const close = document.querySelector('.game-close');
    assert.equal(close.getAttribute('aria-label'), 'بستن');
    await act(async () => { close.click(); });
    assert.ok(document.querySelector('.games-grid'), `closing ${id} returns to the hub`);
    // The tile she chose stays tangerine on the way back (2026-11-29), and only that one.
    assert.deepEqual([...document.querySelectorAll('.game-card.accent')].map(tile => tile.dataset.game), [id],
      `${id} is the one tangerine tile after choosing it`);
  }
  await act(async () => { root.unmount(); });
});

test('GamesHub: the Win page switches between dots and tic-tac-toe, keeping both records', async () => {
  const updates = [];
  const { root, act } = await mountComponent('../src/games/GamesHub.jsx', 'GamesHub', {
    games: makeGamesState({ dots: { wins: 3, losses: 1, draws: 0 } }), onUpdate: patch => updates.push(patch),
  });
  await act(async () => { document.querySelector('[data-game="versus"]').click(); });
  assert.ok(document.body.textContent.includes('برد ۳ · باخت ۱ · مساوی ۰'));
  const tttButton = [...document.querySelectorAll('.versus-toggle button')].find(b => b.textContent === 'دوز');
  await act(async () => { tttButton.click(); });
  assert.ok(document.querySelector('.ttt-board'));
  assert.equal(document.querySelector('.dots-board'), null);
  await act(async () => { root.unmount(); });
});

test('GamesHub: the score reset button only appears with scores, and confirms before resetting', async () => {
  const { root, act } = await mountComponent('../src/games/GamesHub.jsx', 'GamesHub', {
    games: makeGamesState(), onUpdate: () => {},
  });
  assert.equal([...document.querySelectorAll('button')].find(b => b.textContent.includes('صفر کردن امتیازها')), undefined);
  await act(async () => { root.unmount(); });

  let updated = false;
  const { root: root2, act: act2 } = await mountComponent('../src/games/GamesHub.jsx', 'GamesHub', {
    games: makeGamesState({ memory: { best: 12, pairs: 12 } }), onUpdate: () => { updated = true; },
  });
  const resetBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('صفر کردن امتیازها'));
  assert.ok(resetBtn, 'reset button should render once a score exists');
  await act2(async () => { resetBtn.click(); });
  assert.ok(document.getElementById('confirm-dialog-text').textContent.includes('امتیاز همهٔ بازی‌ها'), 'the dialog should carry the localized message');
  await act2(async () => { document.querySelector('.confirm-dialog-no').click(); });
  assert.equal(updated, false, 'declining the confirm should not call onUpdate');
  await act2(async () => { root2.unmount(); });
});

test('GamesHub: confirming the reset clears dots too, and keeps the memory board size', async () => {
  let patch = null;
  const { root, act } = await mountComponent('../src/games/GamesHub.jsx', 'GamesHub', {
    games: makeGamesState({ dots: { wins: 1, losses: 0, draws: 0 } }), onUpdate: p => { patch = p; },
  });
  const resetBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('صفر کردن امتیازها'));
  assert.ok(resetBtn, 'a dots record alone is enough to offer the reset');
  await act(async () => { resetBtn.click(); });
  await act(async () => { document.querySelector('.confirm-dialog-yes').click(); });
  assert.deepEqual(patch.dots, { wins: 0, losses: 0, draws: 0 });
  assert.deepEqual(patch.memory, { best: null, pairs: 12 });
  await act(async () => { root.unmount(); });
});

// --- Grounding -------------------------------------------------------------------------------------

test('Grounding: steps through to the done message and دوباره restart button', async () => {
  const { root, act } = await mountComponent('../src/games/Grounding.jsx', 'Grounding', {});
  for (let n = 0; n < 5; n++) {
    const nextBtn = document.querySelector('.ground-arrow.next');
    assert.equal(nextBtn.getAttribute('aria-label'), 'حس بعدی');
    await act(async () => { nextBtn.click(); });
  }
  assert.ok(document.body.textContent.includes('آفرین! حالا بیشتر توی همین لحظه‌ای.'));
  const restartBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'دوباره');
  assert.ok(restartBtn, 'restart button should render once done');
  await act(async () => { root.unmount(); });
});

// --- MemoryMatch -------------------------------------------------------------------------------------

test('MemoryMatch: renders the moves counter, grid aria-label, and face-down cards', async () => {
  const { root, act } = await mountComponent('../src/games/MemoryMatch.jsx', 'MemoryMatch', { best: 5, onBest: () => {} });
  assert.ok(document.body.textContent.includes('حرکت‌ها:'));
  assert.ok(document.body.textContent.includes('رکورد:'));
  assert.equal(document.querySelector('.memory-grid').getAttribute('aria-label'), 'بازی حافظه با کارت');
  const card = document.querySelector('.memory-card');
  assert.equal(card.getAttribute('aria-label'), 'کارت بسته');
  await act(async () => { root.unmount(); });
});

// --- SimonGame -------------------------------------------------------------------------------------

test('SimonGame: shows the idle status and starts on شروع', async () => {
  const { root, act } = await mountComponent('../src/games/SimonGame.jsx', 'SimonGame', { best: 0, onBest: () => {} });
  assert.ok(document.body.textContent.includes('رنگ‌ها و صداها رو به ترتیب یادت نگه دار و تکرار کن'));
  const startBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'شروع');
  assert.ok(startBtn, 'start button should render');
  assert.equal(document.querySelector('.simon-pads').getAttribute('aria-label'), 'بازی به خاطر بسپار');
  const pad = document.querySelector('.simon-btn');
  assert.equal(pad.getAttribute('aria-label'), 'دکمهٔ ۱');
  assert.equal(document.querySelector('.simon-score-num').textContent, '۰');
  assert.equal(document.querySelector('.simon-score-label').textContent, 'امتیاز');
  await act(async () => { root.unmount(); });
});

test('SimonGame: shows the localized record when a best score exists', async () => {
  const { root, act } = await mountComponent('../src/games/SimonGame.jsx', 'SimonGame', { best: 7, onBest: () => {} });
  assert.ok(document.body.textContent.includes('رکورد: ۷'));
  await act(async () => { root.unmount(); });
});

// --- TicTacToe -------------------------------------------------------------------------------------

test('TicTacToe: renders difficulty toggles, board aria-label, empty-cell labels, and turn status', async () => {
  const { root, act } = await mountComponent('../src/games/TicTacToe.jsx', 'TicTacToe', {
    stats: { wins: 2, losses: 1, draws: 0 }, difficulty: 'normal', onDifficultyChange: () => {}, onResult: () => {},
  });
  assert.ok(document.body.textContent.includes('معمولی'));
  assert.ok(document.body.textContent.includes('سخت'));
  assert.equal(document.querySelector('.ttt-board').getAttribute('aria-label'), 'بازی دوز');
  const cell = document.querySelector('.ttt-cell');
  assert.equal(cell.getAttribute('aria-label'), 'خالی');
  assert.ok(document.body.textContent.includes('نوبت توئه'));
  assert.ok(document.body.textContent.includes('برد ۲ · باخت ۱ · مساوی ۰'));
  await act(async () => { root.unmount(); });
});

// --- YogaFlow -------------------------------------------------------------------------------------

test('YogaFlow: renders the progress label and the previous/next nav buttons', async () => {
  const { root, act } = await mountComponent('../src/games/YogaFlow.jsx', 'YogaFlow', {});
  assert.ok(document.body.textContent.includes('حرکت ۱ از ۵'));
  const prevBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'قبلی');
  assert.ok(prevBtn, 'previous button should render');
  assert.ok(prevBtn.disabled, 'previous should be disabled on the first pose');
  const nextBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'بعدی');
  assert.ok(nextBtn, 'next button should render (not the last pose)');
  await act(async () => { root.unmount(); });
});
