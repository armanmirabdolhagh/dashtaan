// The swipe track must stay a compositing layer at rest (2026-09-23, iPhone 13 report). See the
// comment on `.swipe-track` in index.css: without a resting transform, iOS WebKit painted the
// calendar's day circles and range pills cut flat, and they looked right only while a finger was
// down. Asserted against the SOURCE because jsdom does no layout or paint and ui-smoke never loads
// index.css — a mounted test would pass in exactly the broken state.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('swipe track: carries an identity 3D transform at rest', () => {
  const css = read('src/index.css');
  const rule = css.match(/\.swipe-track\{([^}]*)\}/);
  assert.ok(rule, 'no .swipe-track rule in index.css — if it was renamed, this guard is dead');
  assert.match(rule[1], /transform:\s*translate3d\(0,\s*0,\s*0\)/);
});

test('swipe track: releasing a drag clears the INLINE transform, falling back to the CSS layer', () => {
  // If SwipeArea ever writes `transform:none` at rest, the inline value beats the stylesheet and
  // the layer is dropped again — the original bug, reintroduced from the JS side.
  const src = read('src/SwipeArea.jsx');
  assert.match(src, /el\.style\.transform\s*=\s*px\s*\?[^:]+:\s*''/);
  assert.doesNotMatch(src, /style\.transform\s*=\s*['"]none['"]/);
});

test('swipe area: clips horizontally ONLY, and not with overflow:clip', () => {
  // overflow:clip is unknown to iOS Safari < 16 and was the second suspect for the flat-cut
  // circles on iOS WebKit. The clip-path's top and bottom insets must stay NEGATIVE, or the clip
  // starts cutting the calendar vertically — the very symptom this replaced.
  const css = read('src/index.css');
  const rules = [...css.matchAll(/\.swipe-area\{([^}]*)\}/g)].map(m => m[1]).join(';');
  assert.doesNotMatch(rules, /overflow(-x)?:\s*clip/);
  const m = rules.match(/(?:^|;)clip-path:\s*inset\(([^)]*)\)/);
  assert.ok(m, '.swipe-area has no unprefixed clip-path inset');
  const [top, right, bottom, left] = m[1].trim().split(/\s+/);
  assert.match(top, /^-/);
  assert.match(bottom, /^-/);
  assert.equal(right, '0');
  assert.equal(left, '0');
});
