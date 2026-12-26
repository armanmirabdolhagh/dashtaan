// scripts/wiki-groups.cjs — how scripts/extract-wiki.cjs merges group headings (2026-11-01).
// Node builtins only; never reads website/ (see the note at the top of test/wiki-content.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mergeGroupTitles, LOCALES } = require('../scripts/wiki-groups.cjs');

const ROOT = path.join(__dirname, '..');
const SHIPPED = (() => {
  const s = fs.readFileSync(path.join(ROOT, 'src', 'wiki', 'wiki.groups.js'), 'utf8');
  return JSON.parse(s.slice(s.indexOf('['), s.lastIndexOf(']') + 1));
})();
const all = (prefix) => Object.fromEntries(LOCALES.map(l => [l, `${prefix}-${l}`]));

test('a re-run with an unchanged index keeps every locale heading (the 2026-10-31 bug)', () => {
  // Simulate the index pages the shipped groups came from: fa sections in order, ar sections too.
  const fa = SHIPPED.map(g => ({ ids: g.ids, title: g.title.fa }));
  const ar = SHIPPED.map(g => ({ ids: g.ids, title: g.title.ar }));
  assert.deepEqual(mergeGroupTitles(fa, ar, SHIPPED), SHIPPED);
});

test('a new fa section does NOT shift the ar headings of the sections after it', () => {
  const previous = [{ ids: ['a1', 'a2'], title: all('A') }, { ids: ['c1'], title: all('C') }];
  const fa = [{ ids: ['a1', 'a2'], title: 'A-fa' }, { ids: ['b1'], title: 'B-fa' }, { ids: ['c1'], title: 'C-fa' }];
  // The ar index has not got the new section yet: positionally, C's heading sits where B's would.
  const ar = [{ ids: ['a1', 'a2'], title: 'A-ar' }, { ids: ['c1'], title: 'C-ar' }];
  const prevWithB = [...previous, { ids: ['b1'], title: all('B') }];
  const out = mergeGroupTitles(fa, ar, prevWithB);
  assert.equal(out[1].title.ar, 'B-ar', 'B keeps its own ar heading');
  assert.equal(out[2].title.ar, 'C-ar', 'C is matched by its articles, not by position');
});

test('the fa heading and the ar index heading come from the site; other locales are preserved', () => {
  const previous = [{ ids: ['x'], title: all('old') }];
  const out = mergeGroupTitles([{ ids: ['x'], title: 'new-fa' }], [{ ids: ['x'], title: 'new-ar' }], previous);
  assert.deepEqual(out[0].title, { ...all('old'), fa: 'new-fa', ar: 'new-ar' });
});

test('a group is recognised by its articles even when its first article changes', () => {
  const previous = [{ ids: ['a', 'b', 'c'], title: all('G') }];
  const out = mergeGroupTitles([{ ids: ['z', 'b', 'c', 'a'], title: 'G-fa' }], [], previous);
  assert.equal(out[0].title.en, 'G-en');
  assert.equal(out[0].title.ar, 'G-ar', 'no ar section on the site: the previous ar heading stays');
});

test('a brand-new group with no headings fails loudly, naming the locales — no silent Persian fallback', () => {
  assert.throws(
    () => mergeGroupTitles([{ ids: ['new'], title: 'تازه' }], [], []),
    err => /تازه/.test(err.message) && /ar, ur, ps, en, es, fr, hy/.test(err.message),
  );
});
