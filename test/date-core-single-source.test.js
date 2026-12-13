// Guard: the ISO date helpers have exactly ONE definition, in src/date-core.js.
//
// Until 2026-08-22 `pad/dISO/isoTime/addISO/diff/todayISO` were copy-pasted into both
// src/engine.js and src/format.js, and AGENTS.md carried a standing "any date fix goes
// in BOTH" gotcha. Nothing enforced it. This file is that enforcement — it is the
// structural guard the duplication never had, modelled on the same posture as
// test/save-all-wiring.test.js (read the source, assert the wiring).
//
// Negative controls (both verified to fail when applied):
//   - pasting `const addISO=...` back into engine.js  -> "re-declares" test fails
//   - giving format.js its own `todayISO` again        -> setToday-agreement test fails

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const SHARED = ['pad', 'dISO', 'isoTime', 'addISO', 'diff', 'todayISO'];

const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');

test('date-core: neither engine.js nor format.js re-declares a shared date helper', () => {
  for (const file of ['engine.js', 'format.js']) {
    const src = read(file);
    for (const name of SHARED) {
      // `const x=`, `let x=`, `var x=`, or `function x(` at the start of a line
      const decl = new RegExp(`^\\s*(?:const|let|var)\\s+${name}\\s*=|^\\s*function\\s+${name}\\s*\\(`, 'm');
      assert.ok(
        !decl.test(src),
        `${file} declares its own ${name}() — it must import it from ./date-core.js instead. ` +
        `That duplication is exactly what this test exists to prevent.`
      );
    }
    assert.match(
      src, /from '\.\/date-core\.js'/,
      `${file} must import its date helpers from ./date-core.js`
    );
  }
});

test('date-core: engine.js and format.js expose the SAME function objects', async () => {
  const engine = await import(path.join(SRC, 'engine.js'));
  const format = await import(path.join(SRC, 'format.js'));
  const core = await import(path.join(SRC, 'date-core.js'));

  for (const name of SHARED) {
    assert.strictEqual(typeof core[name], 'function', `date-core.js must export ${name}`);
    // Identity, not just equivalence: two behaviourally-identical copies are the bug.
    assert.strictEqual(engine[name], core[name], `engine.js's ${name} must BE date-core's ${name}`);
    assert.strictEqual(format[name], core[name], `format.js's ${name} must BE date-core's ${name}`);
  }
});

test('date-core: setToday() pins today for format.js as well as engine.js', async () => {
  const engine = await import(path.join(SRC, 'engine.js'));
  const format = await import(path.join(SRC, 'format.js'));

  const raw = engine._getRawToday();
  try {
    engine.setToday('2026-03-09');
    // The pre-2026-08-22 split let format.js return the REAL date here while the engine
    // was pinned — the two would then disagree about "today" on the same screen.
    assert.strictEqual(engine.todayISO(), '2026-03-09');
    assert.strictEqual(format.todayISO(), '2026-03-09');
  } finally {
    engine.setToday(raw);
  }
  // and unpinning restores real-date behaviour for both
  assert.strictEqual(engine.todayISO(), format.todayISO());
});

test('date-core: addISO stays UTC-anchored across a DST transition (the original bug)', async () => {
  const core = await import(path.join(SRC, 'date-core.js'));
  // Iran's abolished DST sprang forward on 22 March. A local-time addISO repeated a day.
  assert.strictEqual(core.addISO('2020-03-21', 1), '2020-03-22');
  assert.strictEqual(core.addISO('2020-03-22', 1), '2020-03-23');
  assert.strictEqual(core.diff('2020-03-21', '2020-03-23'), 2);
});
