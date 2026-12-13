// Guards against developer placeholders shipping as user-facing copy.
//
// Why this exists (2026-09-24): the daily-action `mindful_eating` shipped for weeks with every string
// set to «رفع باگ» ("fix bug") in Persian and "Twin Translation Fallback" in the other six locales.
// It was eligible in every phase at the lowest energy level, so it could render as a Today card AND
// be named inside a habit-nudge push. Nothing caught it: i18n.test.js checks that keys EXIST, not
// that their values are real copy. Bundles are DERIVED from the directory plus the Persian source.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// Case-SENSITIVE for TODO/FIXME: Spanish «todo» ("everything") is real copy.
const PLACEHOLDER = /Translation Fallback|رفع باگ|\bTODO\b|\bFIXME\b|\bTBD\b|lorem ipsum/;

function loadBundles() {
  const dir = path.join(ROOT, 'src', 'messages');
  const bundles = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => [f, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]);
  // messages.fa.js is a JS object literal, not JSON — read its "key": "value" / 'key': 'value' pairs.
  const fa = {};
  const src = fs.readFileSync(path.join(ROOT, 'src', 'messages.fa.js'), 'utf8');
  for (const m of src.matchAll(/^\s*(["'])([\w.]+)\1\s*:\s*(["'`])((?:\\.|(?!\3).)*)\3/gm)) fa[m[2]] = m[4];
  bundles.push(['messages.fa.js', fa]);
  return bundles;
}

test('no message bundle ships a developer placeholder as copy', () => {
  const bundles = loadBundles();
  assert.ok(bundles.length >= 7, 'sanity: bundles were found');
  assert.ok(Object.keys(bundles.at(-1)[1]).length > 1000, 'sanity: the Persian source was parsed');
  const hits = [];
  for (const [file, msgs] of bundles) {
    for (const [key, value] of Object.entries(msgs)) {
      if (typeof value === 'string' && PLACEHOLDER.test(value)) hits.push(`${file} ${key}: ${value.slice(0, 60)}`);
    }
  }
  assert.deepEqual(hits, []);
});
