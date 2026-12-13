// The native breast-check page shows the PWA's three drawings as images
// (scripts/native-breastcheck-illustrations.mjs). A missing file renders as nothing at all — no
// error — so a new locale shipped without re-running the generator would silently lose them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');

test('every breast-check illustration exists in each native app, for every locale and theme', async () => {
  const { NAMES, DIRS } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-breastcheck-illustrations.mjs')).href);
  const { LOCALES } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-i18n.mjs')).href);
  const missing = DIRS.flatMap(dir => NAMES.flatMap(n => LOCALES.flatMap(l => ['light', 'dark'].map(t => `${dir}/${n}-${l}-${t}.webp`))))
    .filter(f => !existsSync(path.join(ROOT, f)));
  assert.deepEqual(missing, [], 'Run `node scripts/native-breastcheck-illustrations.mjs`.');
});
