// Guard tests for tuned magic numbers — the ENFORCEMENT layer under scripts/param-sweep.cjs.
//
// The sweep is a DEV TOOL you choose to run; these tests FAIL `npm test` automatically if a
// tuning constant is changed to a value that scores worse than the reference it cites. That closes
// the gap AGENTS.md flags ("magic numbers, hand-tuned, NONE validated") for at least the one
// constant whose population reference is documented: POP_LUTEAL_DEFAULT (Mitake 2023 => round(11.8)
// = 12). If a future session re-tunes it on real data, that's fine — but the test forces them to
// update the cited reference here CONSCIOUSLY rather than let the number drift silently.
//
// Technique mirrors param-sweep.cjs: patch a THROWAWAY copy of engine.js (never the real file) per
// candidate value, dynamic-import it, and score the one cohort where the constant actually binds —
// a user's very first BBT cycle (lutealSamples=0), the only regime where personalLuteal falls back
// to the default instead of being measured. Any cohort with >=1 completed cycle overwrites it (the
// "false-flat trap" — see AGENTS.md Magic numbers section).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ENGINE_PATH = path.join(__dirname, '..', 'src', 'engine.js');
const SRC = fs.readFileSync(ENGINE_PATH, 'utf8');
const DATE_CORE_SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'date-core.js'), 'utf8');
const FIND = 'const POP_LUTEAL_DEFAULT=Math.round(11.8)';

async function loadWith(v) {
  const patched = SRC.replace(FIND, `const POP_LUTEAL_DEFAULT=(${v})`);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pg-')), 'e.mjs');
  fs.writeFileSync(file, patched);
  // engine.js imports ./date-core.js (the shared date helpers, extracted 2026-08-22), so the
  // throwaway copy needs that sibling beside it or the import resolves to nothing.
  fs.writeFileSync(path.join(path.dirname(file), 'date-core.js'), DATE_CORE_SRC);
  return import('file://' + file);
}

// Cold-start BBT cohort: one period start + a partial current cycle with a real thermal shift, so
// the shift is confirmed but NO completed cycle is banked -> lutealSamples=0. Built with a true
// luteal length of `luteal`, so the true next period start is exactly `first`+`len`, and the
// engine's error on this cohort is |POP_LUTEAL_DEFAULT - luteal| by construction.
function coldStart(api, first, len, luteal) {
  const days = {};
  for (let i = 0; i < 5; i++) days[api.addISO(first, i)] = { flow: i < 2 ? 'medium' : 'light' };
  const fh = len - luteal; // first-high offset
  for (let i = 0; i < len - 3; i++) {
    const iso = api.addISO(first, i);
    const t = i < fh ? 36.30 + (i % 2) * 0.05 : 36.75 + (i % 2) * 0.05;
    days[iso] = { ...(days[iso] || {}), bbt: +t.toFixed(2) };
  }
  return { days, trueNextStart: api.addISO(first, len), today: api.addISO(first, len - 3) };
}

const REF = Math.round(11.8); // 12 — the population luteal reference the default cites (Mitake 2023)

test('param guard: the FIND anchor still matches engine.js exactly once (else the guard is dead)', () => {
  assert.equal(SRC.split(FIND).length - 1, 1,
    `expected "${FIND}" exactly once in engine.js — if POP_LUTEAL_DEFAULT was reworded, update this guard`);
});

test('param guard: shipped POP_LUTEAL_DEFAULT binds on a first BBT cycle and equals the cited reference', async () => {
  // Uses the REAL engine (not a patched copy) to assert the shipped constant itself.
  const api = require('../src/engine.js');
  const c = coldStart(api, '2026-01-01', 28, REF);
  api.setToday(c.today);
  const a = api.analyze(c.days, 'track', 'regular');
  assert.equal(a.lutealSamples, 0, 'cold-start cohort must bank zero luteal samples so the default actually binds');
  assert.equal(a.personalLuteal, REF,
    `shipped POP_LUTEAL_DEFAULT should be ${REF} (=round(11.8), Mitake 2023); got ${a.personalLuteal}. ` +
    'If you re-tuned it on real data, update REF above AND the citation in engine.js and docs/MENSTRUAL_SCIENCE_REFERENCES.md.');
});

test('param guard: POP_LUTEAL_DEFAULT minimizes cold-start prediction error vs its neighbours', async () => {
  const cands = [REF - 2, REF - 1, REF, REF + 1, REF + 2];
  const errs = {};
  for (const v of cands) {
    const api = await loadWith(v);
    const c = coldStart(api, '2026-01-01', 28, REF);
    api.setToday(c.today);
    const a = api.analyze(c.days, 'track', 'regular');
    errs[v] = a.nextStart ? Math.abs(api.diff(a.nextStart, c.trueNextStart)) : Infinity;
  }
  // (1) false-flat guard: the constant must actually move the error, or this test proves nothing.
  const spread = Math.max(...cands.map(v => errs[v])) - Math.min(...cands.map(v => errs[v]));
  assert.ok(spread > 0, `constant must be EXERCISED by this cohort (false-flat guard); errs=${JSON.stringify(errs)}`);
  // (2) optimality guard: no neighbour may score strictly better than the shipped reference value.
  const min = Math.min(...cands.map(v => errs[v]));
  const argmins = cands.filter(v => errs[v] === min);
  assert.ok(argmins.includes(REF),
    `error-minimizing luteal default should be ${REF}; argmin(s)=${argmins} errs=${JSON.stringify(errs)}`);
});
