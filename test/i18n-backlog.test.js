// Guard on the i18n backlog MEASUREMENT (added 2026-09-14).
//
// WHY THIS FILE EXISTS
// --------------------
// the i18n migration plan recorded 156 remaining lines on 2026-09-05 and published the
// shell pipeline to reproduce it. That pipeline carried a HARDCODED exclusion regex. Six locale
// modules landed afterwards that it did not know about — content.ur.js, content.ps.js,
// screening.ps.js, screening.ur.js, gamesContent.ur|ps.js, src/messages/*.json — so by 2026-09-14
// the documented command returned 2,091 and read as catastrophic regression against a recorded 156.
// The real number was 80. The measuring instrument decayed exactly the way §8 was written to catch
// the CODE decaying.
//
// scripts/i18n-backlog.cjs replaced it and DERIVES its exclusions instead of listing them. This
// test is the guard on that guard — because the first version of rule 3 was itself wrong in the most
// instructive way available: it excluded any file with a DO-NOT-EDIT marker in its header, and
// src/screening/screeningMeta.js's header DESCRIBES its generated siblings («see their own "DO NOT
// EDIT" header») while being the hand-edited app-side file where additions belong. The rule matched
// prose ABOUT the rule and silently hid 23 real backlog lines — the same shape as a guard that
// passes on its own input. Rule 3 now asks the GENERATORS what they write.
//
// I2 and I3 are the mutually-controlling pair: a file that only describes generation must be
// counted, a file a generator actually writes must not be.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { measure, GENERATED_BASENAMES } = require('../scripts/i18n-backlog.cjs');

const ROOT = path.join(__dirname, '..');
const result = measure();
const counted = new Set(result.rows.map(r => r.file));

test('I1: the instrument runs and its rows sum to its total', () => {
  assert.ok(Array.isArray(result.rows) && result.rows.length > 0, 'no rows — did the walk break?');
  assert.equal(result.rows.reduce((s, r) => s + r.lines, 0), result.total);
  assert.ok(result.excluded > 10, 'suspiciously few exclusions — is the locale-suffix rule matching?');
});

test('I2: screeningMeta.js IS counted — it only DESCRIBES generated files', () => {
  const p = path.join(ROOT, 'src/screening/screeningMeta.js');
  assert.ok(fs.existsSync(p), 'file moved — update this test');
  assert.match(fs.readFileSync(p, 'utf8'), /DO NOT EDIT/i,
    'the header no longer mentions DO NOT EDIT, so this vector no longer controls anything — ' +
    'pick another file that describes generation without being generated, or drop the vector.');
  assert.ok(
    counted.has('src/screening/screeningMeta.js'),
    'screeningMeta.js is excluded from the backlog. It is the HAND-EDITED app-side file; its header\n' +
    'merely points at its generated siblings. An exclusion rule that reads a file\'s own prose will\n' +
    'make this mistake — ask the generator what it writes instead.'
  );
});

test('I3: a file a generator actually writes is excluded', () => {
  assert.ok(GENERATED_BASENAMES.has('wiki.groups.js'),
    'scripts/extract-wiki.cjs writes src/wiki/wiki.groups.js — the writeFileSync parse missed it');
  assert.ok(!counted.has('src/wiki/wiki.groups.js'), 'generated file counted as backlog');
});

test('I4: every locale bundle present today is excluded', () => {
  const bundles = [
    'src/content.fa.js', 'src/content.ar.js', 'src/content.ps.js', 'src/content.ur.js',
    'src/screening/screening.fa.js', 'src/screening/screening.ps.js', 'src/screening/screening.ur.js',
    'src/games/gamesContent.ar.js', 'src/games/gamesContent.ur.js',
  ].filter(f => fs.existsSync(path.join(ROOT, f)));
  assert.ok(bundles.length >= 6, 'expected several locale bundles — has the layout changed?');
  const leaked = bundles.filter(f => counted.has(f));
  assert.deepEqual(leaked, [],
    'locale bundle(s) counted as backlog: ' + leaked.join(', ') +
    '\nThis is the 2026-09-05 decay repeating. The exclusion is derived from the filename\'s locale\n' +
    'suffix, so a bundle leaking through means the naming convention changed — fix the rule, do not\n' +
    'add a name to a list.'
  );
});

test('I5: no file under src/messages/ is counted', () => {
  const leaked = [...counted].filter(f => f.startsWith('src/messages/'));
  assert.deepEqual(leaked, [], 'message bundles counted as backlog: ' + leaked.join(', '));
});

test('I6: Persian inside a comment — JSX, block continuation or trailing — is not backlog', () => {
  // Until 2026-09-27 a line-start regex decided what a comment was, so `{/* «پروفایل من» … */}` and
  // every continuation line of a block comment were counted: about half the reported backlog was
  // prose ABOUT Persian strings. Negative control: swapping stripComments for the identity makes
  // this fail on all three comment lines.
  const { backlogLines } = require('../scripts/i18n-backlog.cjs');
  const body = [
    "const a = 1; // «یک» trailing comment",
    "{/* «پروفایل من» in a JSX comment",
    "   continuation line «دوم» */}",
    "const url = 'https://example.com/فارسی';",
    "const b = t('x.y.z'); /* «سه» */",
  ].join('\n');
  const hits = backlogLines(body).map(l => l.line);
  assert.deepEqual(hits, [4], 'only the string literal on line 4 is a real Persian string in code');
});
