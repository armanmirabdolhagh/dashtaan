// Guard: the locale primitives have exactly ONE definition, in src/locale-core.js.
//
// Modelled on test/date-core-single-source.test.js, and it exists for a sharper reason than that
// one did. `date-core.js` was extracted to stop two copies drifting. `locale-core.js` was extracted
// to break a CYCLE: `format.js` needs `t()` to render month names, and `i18n.js` needs
// `getLocale()`/`toLocaleDigits()` to fill messages, so the primitives both sides need had to move
// down into a leaf module that imports nothing. Re-declaring one of them in either file would
// silently restore the cycle — and a cycle in ES modules does not error, it hands one side a
// half-initialised binding, so the symptom would be an intermittent `undefined` rather than a
// build failure.
//
// Negative controls (both verified to fail):
//   - pasting `const toLocaleDigits=...` back into format.js  -> "re-declares" fails
//   - pointing i18n.js's import back at './format.js'          -> "no cycle" fails

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const SHARED = ['DIGIT_SETS', 'LOCALES', 'setLocale', 'getLocale', 'toLocaleDigits'];

test('locale-core: neither format.js nor i18n.js re-declares a locale primitive', () => {
  for (const file of ['format.js', 'i18n.js']) {
    const src = read(file);
    for (const name of SHARED) {
      const decl = new RegExp(`^\\s*(?:export\\s+)?(?:const|let|var)\\s+${name}\\s*=|^\\s*(?:export\\s+)?function\\s+${name}\\s*\\(`, 'm');
      assert.ok(!decl.test(src),
        `${file} declares its own ${name} — it must import it from ./locale-core.js. ` +
        'Two copies of the active locale is two different answers to "what language is this".');
    }
  }
});

test('locale-core: it is a LEAF — it imports nothing, which is the whole point', () => {
  const src = read('locale-core.js');
  const imports = [...src.matchAll(/^\s*import\s.*$/gm)].map(m => m[0].trim());
  assert.deepEqual(imports, [],
    'locale-core.js must import nothing. It sits below both format.js and i18n.js precisely so ' +
    'they can each import it without importing each other:\n' + imports.join('\n'));
});

test('locale-core: i18n.js does NOT import format.js — that is the cycle this prevents', () => {
  const src = read('i18n.js');
  assert.doesNotMatch(src, /from '\.\/format\.js'/,
    'i18n.js must take the locale primitives from ./locale-core.js. format.js imports i18n.js for ' +
    't(), so importing format.js back from here closes a cycle — which ES modules resolve by ' +
    'handing one side a half-initialised binding rather than by failing loudly.');
  assert.match(src, /from '\.\/locale-core\.js'/, 'i18n.js must import from ./locale-core.js');
});

test('format.js still re-exports the primitives, so its ~20 importers are unchanged', () => {
  const src = read('format.js');
  assert.match(src, /import \{[^}]*\} from '\.\/locale-core\.js'/);
  for (const name of SHARED) {
    assert.ok(new RegExp(`export \\{[^}]*\\b${name}\\b`, 's').test(src),
      `format.js must re-export ${name} — the extraction is meant to be invisible to callers`);
  }
});

test('the primitives behave identically whether reached via locale-core or format', async () => {
  // Not just present, but the SAME binding: two module instances would each have their own
  // __LOCALE and setLocale() through one would not be seen by the other.
  const core = await import('../src/locale-core.js');
  const fmt = await import('../src/format.js');
  const original = core.getLocale();
  try {
    core.setLocale('ar');
    assert.equal(fmt.getLocale(), 'ar', 'format.js is looking at a different module instance');
    assert.equal(fmt.toLocaleDigits(5), '٥');
    fmt.setLocale('fa');
    assert.equal(core.getLocale(), 'fa');
  } finally { core.setLocale(original); }
});
