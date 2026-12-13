// The neighbouring months' days in the Calendar grid (`cell blank adj`, Calendar.jsx) draw like a future day:
// --text-dim at full opacity (the maintainers 2026-11-30; Android DayCell and iOS DayCellView do this). 5a74b37 dropped this rule's own opacity, so
// `.cell.blank{opacity:.2}`, meant for the empty filler cells, applied to them and they nearly vanished on the PWA.
// jsdom does no cascade worth trusting, so this resolves it from index.css itself: every top-level rule whose
// selector is plain classes, all carried by the cell, ordered by specificity (class count), then source order.
// Negative control: removing `opacity:1` from `.cell.blank.adj` fails the first test (opacity .2).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The value `prop` resolves to for an element carrying exactly `classes`, top-level rules only. */
function resolved(classes, prop) {
  const has = new Set(classes);
  const hits = [];
  let order = 0;
  for (const m of css.matchAll(/(?<=^|})\s*([^{}@]+)\{([^{}]*)\}/g)) {
    order++;
    for (const sel of m[1].split(',').map(x => x.trim())) {
      if (!/^(\.[\w-]+)+$/.test(sel)) continue;                 // plain class compounds only
      const need = sel.slice(1).split('.');
      if (!need.every(c => has.has(c))) continue;
      const decl = m[2].split(';').map(d => d.split(':')).find(([k]) => k && k.trim() === prop);
      if (decl) hits.push({ spec: need.length, order, value: decl.slice(1).join(':').trim() });
    }
  }
  hits.sort((a, b) => a.spec - b.spec || a.order - b.order);
  return hits.length ? hits[hits.length - 1].value : undefined;
}

test('a neighbouring month\'s day draws at full opacity, in the future days\' colour', () => {
  assert.equal(resolved(['cell', 'blank', 'adj'], 'opacity'), '1');
  assert.equal(resolved(['cell', 'blank', 'adj'], 'color'), 'var(--text-dim)');
  assert.equal(resolved(['cell', 'blank', 'adj'], 'opacity'), resolved(['cell', 'future'], 'opacity'));
  assert.equal(resolved(['cell', 'blank', 'adj'], 'color'), resolved(['cell', 'future'], 'color'));
});

test('the empty filler cells and future days keep their own rules', () => {
  assert.equal(resolved(['cell', 'blank'], 'opacity'), '.2');
  assert.equal(resolved(['cell', 'future'], 'opacity'), '1');
  assert.equal(resolved(['cell', 'future'], 'color'), 'var(--text-dim)');
});
