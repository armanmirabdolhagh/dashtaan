// The games' boards fit the screen (2026-11-16, : tic-tac-toe, dots and the memory cards needed a
// scroll on small phones). jsdom does no layout, so this pins the wiring; the fit itself was measured in
// Chromium at 320×568 to 412×915 and on Android by GamesFitTest.kt.
// Negative control: removing data-game-board from MemoryMatch.jsx fails the first vector.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

test('each sized board marks itself for useFitBoard', () => {
  for (const f of ['games/TicTacToe.jsx', 'games/DotsGame.jsx', 'games/MemoryMatch.jsx', 'games/SimonGame.jsx', 'games/BreathingGuide.jsx'])
    assert.match(read(f), /data-game-board/, f);
  const hub = read('games/GamesHub.jsx');
  assert.match(hub, /function useFitBoard\(/);
  assert.match(hub, /--board-max-h/);
  assert.match(hub, /ref=\{detailRef\} className=\{`game-detail/);
});

test('each board turns --board-max-h into its size, with a tappable floor', () => {
  const css = read('index.css');
  assert.match(css, /\.ttt-board\{--ttt-cell:clamp\(44px,calc\(\(var\(--board-max-h,9999px\)/);
  assert.match(css, /\.dots-board\{max-width:max\(200px,calc\(var\(--board-max-h,9999px\)/);
  assert.match(css, /max-width:min\(320px,max\(200px,calc\(\(var\(--board-max-h,9999px\) - 60px\)/);
  assert.match(css, /--simon-pad:clamp\(72px,calc\(\(var\(--board-max-h,9999px\)/);
  assert.match(css, /--breathe-size:clamp\(150px,var\(--board-max-h,9999px\),220px\)/);
});
