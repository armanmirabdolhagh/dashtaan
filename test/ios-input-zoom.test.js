// iOS zooms the page when a text field under 16px takes focus, and rapid taps in a game read as a
// double-tap zoom (2026-10-14, reported on an installed iPhone). jsdom loads no CSS and Chromium
// does not match `-webkit-touch-callout`, so the rules are pinned from source.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('iOS: text fields get a 16px floor so focusing one does not zoom the page', () => {
  const block = css.match(/@supports \(-webkit-touch-callout: none\)\{\s*(:is\(input[^{]*)\{font-size:16px\}/);
  assert.ok(block, 'the iOS-only 16px floor for input/textarea/select is missing from index.css');
  assert.match(block[1], /textarea/);
  assert.match(block[1], /select/);
});

test('games: double-tap zoom is disabled inside the games hub', () => {
  assert.match(css, /\.games-hub,\.games-hub \*\{touch-action:manipulation\}/);
});

test('viewport never caps zoom (that would disable pinch-zoom on Android)', () => {
  const viewport = html.match(/<meta name="viewport" content="([^"]*)"/);
  assert.ok(viewport, 'viewport meta not found');
  assert.doesNotMatch(viewport[1], /maximum-scale|user-scalable/);
});
