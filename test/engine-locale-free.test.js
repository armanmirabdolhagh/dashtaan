// Guard: engine.js never returns a localized string as a semantic value, and never grows a new
// Persian literal in code.
//
// Why this file exists (2026-08-23). `analyze()` used to return `regularity` as one of four Persian
// labels — 'نامشخص'/'منظم'/'نسبتاً منظم'/'نامنظم' — and `tabs/Insights.jsx` compared against
// 'نامنظم' directly to choose which cycle-trend sentence to show. So a *rendered display label*
// was load-bearing for control flow inside the one module whose stated contract is purity. Nothing
// caught it, because the engine tests asserted the Persian strings too: the suite and the app
// agreed with each other and were both wrong about the boundary. `regularity` is now an enum and
// the labels live in content.jsx's REGULARITY_LABELS.
//
// This is the first step of the fa/ar/en work, and it is deliberately a STRUCTURAL guard rather
// than four more value assertions: the point is not that these particular strings are gone, it is
// that the next one cannot be added without someone deciding to.
//
// Negative controls (both verified to fail before this file was committed):
//   - reverting engine.js to `regularity='نامنظم'`        -> both tests below fail
//   - adding `const FOO='سلام';` anywhere in engine.js    -> the literal-inventory test fails
//
// Scope note: there is NO allowlist any more. MRS_ITEMS / MRS_SEVERITY_SCALE used to hold 27
// Persian display strings (11 item labels + descriptions, 5 severity labels) under a line-range
// exemption, described here as waiting for "the string-extraction phase". That phase happened on
// 2026-09-13: they now carry `labelKey`/`descKey` and MrsSettings.jsx renders them through t().
// EVERY Arabic-script run in engine.js code is now an offender, which is the contract this file
// always claimed to enforce and only now actually does. Do not re-add an exemption — a string a
// user can read must not also be a value the engine computes with.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

const ARABIC_SCRIPT = /[؀-ۿ]/;
const REGULARITY_ENUM = ['unknown', 'regular', 'fairlyRegular', 'irregular'];

// Deliberately NOT a full JS parse — a regex over `//` and `/* */` is enough here because the only
// thing that matters is whether an Arabic-script run sits in code or in prose, and a false
// POSITIVE (flagging a comment as code) fails loudly rather than silently letting a string
// through. Strips block comments first so a `//` inside one can't confuse the line scan.
const stripBlockComments = src => src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
const stripLineComment = line => line.replace(/\/\/.*$/, '');

test('engine: regularity is a locale-free enum, never a display label', () => {
  // Three fixtures spanning all the reachable grades: no data at all (the early-return stub),
  // enough intervals to grade as consistent, and enough to grade as irregular. The stub is
  // included on purpose — it used to omit the field entirely.
  api.setToday('2026-06-17');
  const results = [
    api.analyze({}, 'track', null),
    api.analyze(periodStarts(['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26']), 'track', null),
    api.analyze(periodStarts(['2026-01-01', '2026-02-10', '2026-02-28', '2026-04-15']), 'track', null),
  ];

  for (const r of results) {
    assert.ok(
      REGULARITY_ENUM.includes(r.regularity),
      `analyze() returned regularity=${JSON.stringify(r.regularity)}, which is not one of ` +
      `${REGULARITY_ENUM.join('|')}. If this is a Persian label, it belongs in content.jsx's ` +
      `REGULARITY_LABELS — the engine must return the enum. See engine.js's own comment there.`
    );
    assert.ok(
      !ARABIC_SCRIPT.test(String(r.regularity)),
      'analyze().regularity contains Arabic-script text — the engine is emitting a display label again.'
    );
  }

  // The grades must actually differ across the fixtures, or the assertions above would pass on an
  // engine that hardcoded one value. This is the negative control for the test itself.
  assert.equal(results[0].regularity, 'unknown');
  assert.notEqual(results[1].regularity, results[2].regularity);
});

test('engine: no Persian string literals in code, anywhere', () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'src', 'engine.js'), 'utf8');
  const lines = stripBlockComments(raw).split('\n');

  const offenders = [];
  lines.forEach((line, i) => {
    if (ARABIC_SCRIPT.test(stripLineComment(line))) offenders.push(`${i + 1}: ${line.trim()}`);
  });

  assert.deepEqual(
    offenders, [],
    'engine.js has Persian text in CODE (not a comment). engine.js is locale-free by contract: a ' +
    'string the user can read must not also be a value the engine computes with. Move it to ' +
    'content.jsx and return a key instead.\n' + offenders.join('\n')
  );
});

// Minimal day-log builder: 5 bleeding days from each start. Local to this file on purpose — it
// asserts a structural property, so it should not break when a shared fixture helper is retuned.
function periodStarts(starts) {
  const days = {};
  for (const iso of starts) {
    for (let k = 0; k < 5; k++) days[api.addISO(iso, k)] = { flow: k < 2 ? 3 : 2 };
  }
  return days;
}
