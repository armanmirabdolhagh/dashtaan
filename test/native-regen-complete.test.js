// `npm run native:regen` must run EVERY native-parity golden generator (2026-12-16).
//
// Why this exists: two generators (`native-parity-insights-extras-golden.mjs`,
// `native-parity-merge-decoy-golden.mjs`) were missing from the script, and nothing noticed. A golden
// whose generator is skipped does not fail anything: it just keeps the old expected output, so the
// native ports are compared against a stale PWA. Found when a rich-golden change reached every other
// golden but not those two (December 2026). Adding the names fixed it once; this test
// is what stops the NEXT new generator being skipped the same way.
//
// The file pattern includes `native-parity-golden.mjs` itself (no middle segment): a plain
// `native-parity-*-golden.mjs` glob misses it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const GENERATOR = /^native-parity-(?:.+-)?golden\.mjs$/;

// Generators deliberately left out of native:regen, each with its reason. Empty on purpose: add an
// entry only with a reason a reviewer can check, never to make this test pass.
const NOT_IN_REGEN = {};

function regenSteps() {
  const script = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts['native:regen'];
  assert.ok(script, 'package.json has a native:regen script');
  return script.split('&&').map(s => s.trim()).map(s => {
    const m = /^node scripts\/(\S+)$/.exec(s);
    assert.ok(m, `every native:regen step is "node scripts/<file>", got: ${s}`);
    return m[1];
  });
}

function generators(dir = path.join(ROOT, 'scripts')) {
  return fs.readdirSync(dir).filter(f => GENERATOR.test(f)).sort();
}

test('native:regen runs every native-parity golden generator in scripts/', () => {
  const steps = new Set(regenSteps());
  const all = generators();
  assert.ok(all.includes('native-parity-golden.mjs') && all.includes('native-parity-rich-golden.mjs'),
    'precondition: the pattern finds the core and rich generators');
  const missing = all.filter(f => !steps.has(f) && !(f in NOT_IN_REGEN));
  assert.deepEqual(missing, [], `generators missing from native:regen (add them, or to NOT_IN_REGEN with a reason): ${missing.join(', ')}`);
});

test('every NOT_IN_REGEN exception is a real generator that is really absent, with a reason', () => {
  const steps = new Set(regenSteps());
  const all = new Set(generators());
  for (const [f, reason] of Object.entries(NOT_IN_REGEN)) {
    assert.ok(all.has(f), `${f} is not a generator in scripts/ (stale exception)`);
    assert.ok(!steps.has(f), `${f} is in native:regen, so its exception is stale`);
    assert.ok(typeof reason === 'string' && reason.trim().length >= 20, `${f} needs a stated reason`);
  }
});

test('every native:regen step names a script that exists', () => {
  for (const f of regenSteps()) assert.ok(fs.existsSync(path.join(ROOT, 'scripts', f)), `native:regen runs scripts/${f}, which does not exist`);
});

test('generators that read the rich golden run after it is written', () => {
  // Out of order, a generator reads the PREVIOUS rich golden and writes a snapshot one step stale.
  const steps = regenSteps();
  const richAt = steps.indexOf('native-parity-rich-golden.mjs');
  assert.ok(richAt >= 0, 'native:regen writes the rich golden');
  for (const [i, f] of steps.entries()) {
    if (f === 'native-parity-rich-golden.mjs' || !GENERATOR.test(f)) continue;
    const src = fs.readFileSync(path.join(ROOT, 'scripts', f), 'utf8');
    if (/analyze-rich-golden|native-parity-rich-golden/.test(src)) assert.ok(i > richAt, `${f} reads the rich golden but runs before it is written`);
  }
});

test('the pattern itself: matches the core and middle-named generators, not look-alikes', () => {
  for (const f of ['native-parity-golden.mjs', 'native-parity-rich-golden.mjs', 'native-parity-merge-decoy-golden.mjs']) assert.ok(GENERATOR.test(f), f);
  for (const f of ['native-parity-golden.mjs.bak', 'native-i18n.mjs', 'native-parity-golden.cjs', 'xnative-parity-golden.mjs']) assert.ok(!GENERATOR.test(f), f);
});
