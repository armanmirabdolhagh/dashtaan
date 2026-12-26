// The cultural actions must be CULTURAL, and each locale's must be its own.
//
// ACTION_CATALOG's four `cultural_*` entries exist to suggest something a woman in that culture
// would actually reach for: Persian offers nabat-and-saffron tea and a bowl of adasi. The clone
// substituted a generic "Ginger or Peppermint Tea" for the non-Persian locales — and then wrote
// that same ENGLISH string into es, fr, ar, ur and ps, so five locales were showing English in a
// non-English UI. Nothing caught it: i18n.test.js checks that every fa key HAS a value in each
// bundle, never that the value is in that bundle's language, and a copied string is present.
//
// This guard is deliberately narrow — only the cultural keys. A general "no two locales share a
// string" rule across the whole bundle would fire on proper nouns and units and would be deleted
// within a week.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const LOCALES = ['ar', 'en', 'es', 'fr', 'ps', 'ur', 'hy'];
const load = loc => JSON.parse(fs.readFileSync(path.join(SRC, 'messages', `${loc}.json`), 'utf8'));

// Derived from the catalog, not hardcoded: a fifth cultural action added tomorrow is covered
// automatically, which is the difference between a guard and a snapshot.
const CATALOG = fs.readFileSync(path.join(SRC, 'daily-actions.js'), 'utf8');
const CULTURAL_KEYS = [...new Set(
  [...CATALOG.matchAll(/'(twin\.action\.cultural_[a-z]+\.(?:title|desc|why))'/g)].map(m => m[1])
)];

test('control: the cultural keys were actually derived from the catalog', () => {
  // Without this, a regex broken by a refactor would yield an empty list and every vector below
  // would pass by iterating over nothing.
  assert.ok(CULTURAL_KEYS.length >= 12,
    `expected at least the four cultural actions' title/desc/why keys, derived ${CULTURAL_KEYS.length}. The catalog's shape changed — rewrite this, do not delete it.`);
  assert.ok(CULTURAL_KEYS.every(k => k.startsWith('twin.action.cultural_')));
});

test('every locale has its own cultural copy — no locale is reading another one’s', () => {
  const bundles = Object.fromEntries(LOCALES.map(l => [l, load(l)]));
  const shared = [];
  for (const key of CULTURAL_KEYS) {
    const seen = new Map();
    for (const loc of LOCALES) {
      const value = bundles[loc][key];
      assert.ok(value, `${loc} has no value for ${key}`);
      if (seen.has(value)) shared.push(`${key}: ${seen.get(value)} and ${loc} share "${value}"`);
      else seen.set(value, loc);
    }
  }
  assert.deepEqual(shared, [],
    'two or more locales carry an identical cultural string. These four actions exist to name ' +
    'something a woman in that culture would actually reach for, so a shared string means one ' +
    'locale is reading another one\'s culture — or, as in the 2026-09-21 case, five locales were ' +
    'showing English:\n  ' + shared.join('\n  '));
});

test('the Persian cultural copy was not flattened into the generic version', () => {
  // The point of the feature. If fa ever matches en here, someone "unified" the catalog and the
  // saffron-and-nabat tea that made this feature worth having is gone.
  const en = load('en');
  const fa = fs.readFileSync(path.join(SRC, 'messages.fa.js'), 'utf8');
  for (const key of CULTURAL_KEYS) {
    const m = fa.match(new RegExp(`'${escapeRe(key)}':\\s*'([^']*)'`));
    assert.ok(m, `${key} is missing from messages.fa.js`);
    assert.notEqual(m[1], en[key], `fa and en share ${key} — the Persian cultural copy has been flattened`);
  }
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
