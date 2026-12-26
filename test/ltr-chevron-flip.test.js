// Every IcoChevronLeft is drawn pointing LEFT, which is "forward" in Persian/Arabic/Urdu/Pashto (RTL) and
// "back" in English/Spanish/French/Armenian (LTR). Each one must be turned for LTR by an index.css rule, or it
// points backwards there. `.screen-row-chev` had no rule from the day it shipped until 2026-12-26: the Screening
// rows pointed back in four languages while the iPhone app (`.pointing(.end)`) pointed forward.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');

const SRC = join(__dirname, '..', 'src') + '/';
const css = readFileSync(join(SRC, 'index.css'), 'utf8');

// A classless chevron is turned by a rule on its PARENT; each is named here with that rule.
const PARENT_FLIPPED = {
  'tabs/CycleAnalysis.jsx': '.analysis-back-btn',   // back arrow: scaleX(-1) by default, none in LTR
  'games/Grounding.jsx': '.ground-arrow',           // prev/next, flipped per direction
};

function jsxFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) jsxFiles(p, out);
    else if (name.endsWith('.jsx') && name !== 'icons.jsx') out.push(p);
  }
  return out;
}

function chevrons() {
  const found = [];
  for (const file of jsxFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/<IcoChevronLeft\b[^>]*>/g)) {
      const cls = /className="([^"]+)"/.exec(m[0]);
      found.push({ file: file.slice(SRC.length), classes: cls ? cls[1].split(/\s+/) : [] });
    }
  }
  return found;
}

const hasLtrRule = (cls, sheet) => new RegExp(`html\\[dir="ltr"\\][^{]*\\.${cls}\\b[^{]*\\{[^}]*scaleX\\(-1\\)`).test(sheet);

test('every left chevron with a class is turned for LTR by an index.css rule', () => {
  const list = chevrons();
  assert.ok(list.length >= 5, `found only ${list.length} IcoChevronLeft uses: the scan is broken`);
  const missing = list.filter(c => c.classes.length && !c.classes.some(cls => hasLtrRule(cls, css)));
  assert.deepEqual(missing, [], 'add html[dir="ltr"] .<class>{transform:scaleX(-1)} to index.css');
});

test('a classless left chevron is only allowed where its parent rule turns it', () => {
  const classless = chevrons().filter(c => !c.classes.length);
  for (const c of classless) {
    const parent = PARENT_FLIPPED[c.file];
    assert.ok(parent, `${c.file}: IcoChevronLeft with no className and no parent rule recorded`);
    assert.ok(css.includes(`html[dir="ltr"] ${parent}`), `${c.file}: ${parent} has no LTR rule in index.css`);
  }
});

test('negative control: the rule check fails when the Screening row rule is removed', () => {
  const without = css.replace(/html\[dir="ltr"\] \.screen-row-chev\{transform:scaleX\(-1\)\}/, '');
  assert.notEqual(without, css, 'the Screening rule was not found to remove');
  assert.equal(hasLtrRule('screen-row-chev', without), false);
  assert.equal(hasLtrRule('screen-row-chev', css), true);
});
