const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Chrome-tab pull-to-refresh (2026-12-16). In a plain Android Chrome tab, a downward drag at the
// top of the page reloaded the whole app: boot screen, back to Calendar, a half-done screening test
// lost. BODY is the scroller on every tab (html's overflow-x:hidden stops body's overflow being
// propagated to the viewport, so body + height:100% is its own scroll box — measured in Chrome),
// and its overscroll chains to the viewport, which reads HTML's value; the fixed .notif-page
// sub-pages chain there too. So both selectors matter. jsdom loads no CSS: this reads the source.
//
// It asserts on the EFFECTIVE value: the last top-level (unconditional) declaration that reaches
// html/body must be `none`. So it fails if the rule is deleted, weakened to `contain` (which still
// lets the page bounce), moved inside an @media block, or overridden by a later root rule.

const CSS = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');

// Top-level rules only; anything inside an at-rule block is conditional and does not count.
function topLevelRules(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let depth = 0, start = 0, sel = null;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') {
      if (depth === 0) { sel = src.slice(start, i).trim(); start = i + 1; }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        if (sel && !sel.startsWith('@')) rules.push({ selectors: sel.split(',').map(s => s.trim()), body: src.slice(start, i) });
        start = i + 1; sel = null;
      }
    }
  }
  return rules;
}

function effectiveOverscrollY(css, element) {
  let value = null;
  for (const r of topLevelRules(css)) {
    if (!r.selectors.includes(element)) continue;
    for (const decl of r.body.split(';')) {
      const m = decl.match(/^\s*overscroll-behavior(-y)?\s*:\s*([^;!]+)/);
      if (!m) continue;
      // The shorthand's second value is the y-axis; a single value applies to both.
      const parts = m[2].trim().split(/\s+/);
      value = m[1] ? parts[0] : (parts[1] || parts[0]);
    }
  }
  return value;
}

for (const el of ['html', 'body']) {
  test(`overscroll: ${el} disables vertical overscroll (no Chrome pull-to-refresh reload)`, () => {
    assert.equal(effectiveOverscrollY(CSS, el), 'none',
      `${el} needs an unconditional overscroll-behavior-y:none — without it a drag at the top of a Chrome tab reloads the app`);
  });
}

test('overscroll: the parser is not fooled (self-check against crafted CSS)', () => {
  assert.equal(effectiveOverscrollY('html,body{height:100%}', 'html'), null);
  assert.equal(effectiveOverscrollY('html,body{overscroll-behavior-y:contain}', 'html'), 'contain');
  assert.equal(effectiveOverscrollY('@media (x){html{overscroll-behavior-y:none}}', 'html'), null);
  assert.equal(effectiveOverscrollY('html{overscroll-behavior-y:none}html{overscroll-behavior:auto}', 'html'), 'auto');
  assert.equal(effectiveOverscrollY('html{overscroll-behavior:auto none}', 'html'), 'none');
  assert.equal(effectiveOverscrollY('.x html{overscroll-behavior-y:none}', 'html'), null);
});

test('overscroll: .day-sheet-body keeps its own contain (unchanged by the root fix)', () => {
  assert.equal(effectiveOverscrollY(CSS, '.day-sheet-body'), 'contain');
});
