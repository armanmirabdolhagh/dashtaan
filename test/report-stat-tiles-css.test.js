// The doctor report's stat tiles must not split a label or a number (2026-11-15, product decision; the
// printed/PDF report must be clean single lines). jsdom does no layout, so this reads the CSS; the
// layout itself was measured in Chromium at 360px and A4 (see the comment above `.med-grid`).
// Negative control: restoring `repeat(4, 1fr)` fails the first assertion.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
const rule = sel => {
  const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

test('stat tiles: two columns that a long word cannot widen, numbers kept on one line', () => {
  assert.match(rule('.med-grid'), /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(rule('.med-stat-v.num'), /white-space:\s*nowrap/);
  assert.match(rule('.med-stat-v:not(.num)'), /font-size:\s*14px/);
});
