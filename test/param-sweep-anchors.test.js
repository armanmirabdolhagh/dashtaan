// Structural guard for scripts/param-sweep.cjs's own anchors (added 2026-09-05).
//
// WHY THIS FILE EXISTS
// --------------------
// Every knob in the sweep harness patches engine.js by TEXT SUBSTITUTION: it finds a literal source
// string and replaces it with a parameterized version. That makes the harness's correctness depend
// on ~24 string literals staying byte-identical to source they don't live next to — a coupling with
// no compiler, no linter and, until today, no test behind it.
//
// It broke exactly as you'd expect. A refactor turned
//     const nearExpectedMenses=Math.abs(diff(expectedMenses, start))<=3;
// into a property of a returned object literal
//     nearExpectedMenses: Math.abs(diff(expectedMenses, start))<=3,
// (`=` → `:`, `;` → `,`), and the mensesTol and ovulTol anchors were never updated. Both matched 0×.
// `sweepKnob()` noticed, wrote a line to stderr, and `return`ed — with the process still exiting 0.
// So `npm run sweep` printed 22 sections for 24 knobs across ~1,400 lines of stdout and reported
// success, while AGENTS.md went on telling every session "run npm run sweep before changing any of
// these." For those two constants that instruction was a no-op for weeks, and their engine comments
// cite sweep results that could not be reproduced from the repo.
//
// This test iterates the real KNOBS object and asserts each `find` occurs EXACTLY ONCE in
// engine.js. It generalises to all 24 knobs and to every knob added later — a new knob with a bad
// anchor fails `npm test` immediately rather than silently disarming the harness.
//
// Exactly once, not at-least-once: two matches means the patch would rewrite both sites, so the
// sweep would be measuring something other than the knob it names. Both directions are failures.
//
// NOT ASSERTED, deliberately: that `make(current)` reproduces `find` textually. Tried, and it is a
// false-positive machine — several knobs write the value as an EXPRESSION in source
// (`POP_LUTEAL_DEFAULT=Math.round(11.8)`, `DRSP_ADHERENCE_RATIO=5/7`) where `make` emits the
// evaluated number, so a textual comparison flags two correct knobs and distinguishing them from a
// real mismatch would mean evaluating engine source. The exactly-once anchor check below is the
// guard that carries weight.

const test = require('node:test');
const assert = require('node:assert/strict');

const { KNOBS, ENGINE_SRC } = require('../scripts/param-sweep.cjs');

test('param-sweep: every knob find-string occurs exactly once in engine.js', () => {
  const stale = [];
  for (const [name, knob] of Object.entries(KNOBS)) {
    const occurrences = ENGINE_SRC.split(knob.find).length - 1;
    if (occurrences !== 1) stale.push(`${name}: matched ${occurrences}× (expected 1)`);
  }
  assert.deepEqual(stale, [],
    'Stale sweep anchor(s). engine.js changed but scripts/param-sweep.cjs\'s find-string did not, ' +
    'so `npm run sweep` skips these knobs:\n  ' + stale.join('\n  '));
});

test('param-sweep: every knob declares find, make, values and current', () => {
  for (const [name, knob] of Object.entries(KNOBS)) {
    assert.equal(typeof knob.find, 'string', `${name}.find`);
    assert.equal(typeof knob.make, 'function', `${name}.make`);
    assert.ok(Array.isArray(knob.values) && knob.values.length > 1, `${name}.values`);
    assert.ok(knob.values.includes(knob.current),
      `${name}.current (${knob.current}) is not in its own swept values [${knob.values}] — ` +
      'the sweep would print no "← current" row and you could not tell where you are on the curve.');
  }
});
