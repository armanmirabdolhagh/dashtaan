// test/strip-comments.cjs — the string-aware comment stripper the source-reading guards share.
//
// It has its own test because the naive version it replaced caused a real, confusing failure:
// `accept="image/*,.pdf"` in tabs/DoctorPage.jsx looked like the start of a block comment, so
// 3,440 characters of real code were blanked and i18n.test.js's orphan guard reported nine
// genuinely-used message keys as unused. A helper that silently eats source is worse than no
// helper at all, because every guard built on it starts lying in the same direction.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stripComments } = require('./strip-comments.cjs');

test('strips line and block comments', () => {
  assert.equal(stripComments('a // gone\nb'), 'a \nb');
  assert.equal(stripComments('a /* gone */ b'), 'a  b');
  assert.equal(stripComments('a /* line1\nline2 */ b'), 'a \n b');
});

test('does NOT treat /* inside a string as a comment — the bug this file exists for', () => {
  // The exact shape from DoctorPage.jsx. Everything after it must survive.
  const src = `<input accept="image/*,.pdf" />\n{t('doctorPage.subtab.doctors')}`;
  const out = stripComments(src);
  assert.match(out, /doctorPage\.subtab\.doctors/,
    'code after a string containing /* was swallowed — the naive regex failure');
  assert.match(out, /image\/\*,\.pdf/, 'the string itself must be left intact');
});

test('does NOT treat // inside a string as a line comment', () => {
  const out = stripComments(`const u = 'https://example.com'; const k = 'a.b.c';`);
  assert.match(out, /https:\/\/example\.com/);
  assert.match(out, /a\.b\.c/, 'the rest of the line was dropped');
});

test('handles all three quote styles, and escapes inside them', () => {
  assert.match(stripComments(`x = "a/*b"; y = 1;`), /y = 1/);
  assert.match(stripComments("x = 'a//b'; y = 1;"), /y = 1/);
  assert.match(stripComments('x = `a/*b`; y = 1;'), /y = 1/);
  // An escaped quote must not be read as closing the string, or everything after desynchronises.
  assert.match(stripComments(`x = 'it\\'s //not a comment'; y = 1;`), /y = 1/);
});

test('preserves line numbering', () => {
  const out = stripComments('one\n/* two\nthree */\nfour');
  assert.equal(out.split('\n').length, 4, 'a multi-line comment must leave its newlines behind');
});

test('leaves the real source files intact where the guards read them', () => {
  // The regression in situ: strip each file a guard actually scans and assert a known code token
  // still survives. DoctorPage.jsx is the one that broke.
  const SRC = path.join(__dirname, '..', 'src');
  const probes = [
    ['tabs/DoctorPage.jsx', "doctorPage.subtab.doctors"],
    ['App.jsx', 'setAppLocale'],
    ['sw.js', 'setLocale(profile.locale)'],
    ['tabs/Settings.jsx', 'availableLocales()'],
    ['i18n.js', 'pluralCategory'],
  ];
  for (const [file, token] of probes) {
    const out = stripComments(fs.readFileSync(path.join(SRC, file), 'utf8'));
    assert.ok(out.includes(token), `${file}: stripping removed real code containing ${token}`);
  }
});

test('the example keys in i18n.js\'s own header ARE removed', () => {
  // The other direction, and the reason the guards strip at all: i18n.js documents the plural
  // shape using example keys that exist only in Arabic. Left in, they made the key guard demand
  // them in Persian.
  const out = stripComments(fs.readFileSync(path.join(__dirname, '..', 'src', 'i18n.js'), 'utf8'));
  assert.ok(!out.includes("'calendar.headline.daysUntil.few'"),
    "i18n.js's documentation example survived stripping and will be read as a call site");
});
