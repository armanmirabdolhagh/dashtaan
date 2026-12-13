// Every clinicalLabs value the engine READS must have an input she can actually fill.
//
// FSH had a message key in all seven bundles, a slot in defaultTwinState, a branch in
// sanitizeTwinState, and a reader in computeOvarianHorizon — and no input field anywhere. So
// `hasElevatedFsh` was permanently false and half of that function's corroboration could never
// fire. Nothing failed, nothing logged, and the output looked like it was weighing two lab values
// when it was weighing one. Same dead-wiring class as the targetSymptoms bug (b856eca), which is
// the second time this repo has shipped a field that only one side of the wire knew about.
//
// This derives BOTH sides from source rather than listing them, so a lab added tomorrow is covered.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const twin = fs.readFileSync(path.join(SRC, 'digital-twin.js'), 'utf8');
const testsPage = fs.readFileSync(path.join(SRC, 'tabs', 'TestsPage.jsx'), 'utf8');

const READ = [...new Set([...twin.matchAll(/clinicalLabs\?\.(\w+)/g)].map(m => m[1]))];
const ENTERABLE = [...new Set([...testsPage.matchAll(/key:\s*'(\w+)'/g)].map(m => m[1]))];

test('control: both sides were actually derived from source', () => {
  // Without this, a regex broken by a refactor yields two empty lists and the vector below passes
  // by comparing nothing to nothing — the exact shape of guard this repo has been bitten by.
  assert.ok(READ.length > 0, 'found no clinicalLabs reader in digital-twin.js — rewrite this guard, do not delete it');
  assert.ok(ENTERABLE.length > 0, 'found no lab input fields in TestsPage.jsx — rewrite this guard, do not delete it');
});

test('every lab the engine reads has an input she can fill', () => {
  const unreachable = READ.filter(k => !ENTERABLE.includes(k));
  assert.deepEqual(unreachable, [],
    `computeOvarianHorizon reads clinicalLabs value(s) with no input anywhere: ${unreachable.join(', ')}. ` +
    'The branch that reads them can never fire, so the output silently weighs fewer signals than it ' +
    'appears to. Either add the field to labFields in TestsPage.jsx, or remove the reader.');
});

test('the clinical panels are decoy-gated and live on the clinical surface', () => {
  assert.match(testsPage, /applyTwinDecoy\(isDecoy/,
    'TestsPage reads twin state without the decoy gate — a coerced session would see her lab values');
  assert.ok(testsPage.includes('<OvarianHorizonCard'),
    'the ovarian horizon is not rendered on TestsPage');
  // The Twin tab was retired 2026-09-22, so the original form of this assertion — "the horizon is
  // not in TwinTab.jsx" — now passes because the file cannot be opened, which is a vector that can
  // only pass. Replaced with the claim that still means something: no surface OTHER than the
  // clinical one renders these panels. The failure it guards against is the same one — the
  // highest-stakes output in the app turning up between a breathing exercise and a cup of tea.
  const OTHER_SURFACES = ['DailyHabit.jsx', 'tabs/Calendar.jsx', 'tabs/Insights.jsx', 'tabs/DataTab.jsx'];
  let checked = 0;
  for (const rel of OTHER_SURFACES) {
    const full = path.join(SRC, rel);
    if (!fs.existsSync(full)) continue;   // a renamed surface must not silently skip the whole guard
    checked += 1;
    const src = fs.readFileSync(full, 'utf8');
    assert.ok(!/<OvarianHorizonCard|<ClinicalLabsPanel/.test(src),
      `${rel} renders a clinical panel. These belong on TestsPage, beside the doctor report, where ` +
      'the surrounding content already reads as clinical and the natural next action is printing it ' +
      'for an appointment.');
  }
  assert.ok(checked >= 3,
    `only ${checked} of the non-clinical surfaces were found on disk — this guard is checking almost ` +
    'nothing. Update the list rather than deleting the vector.');
});

// ---------------------------------------------------------------------------------------------
// The other direction, added 2026-09-22 with the removal of apoB / hbA1c / hsCrp.
//
// The vector above catches a reader with no input. This catches an input with no SLOT — she types
// a number, `updateLab` writes it, `sanitizeTwinState` rebuilds the object without that key on the
// very next save, and it is gone with nothing on screen to say so. Silent, and worse than the
// dead-wiring bug because she watched herself enter it.

test('every lab input she can fill has a slot the sanitizer keeps', async () => {
  const { defaultTwinState } = await import('../src/twin-storage.js');
  const SLOTS = Object.keys(defaultTwinState().clinicalLabs);
  assert.ok(SLOTS.length > 0, 'control: clinicalLabs has no slots at all — rewrite this guard');
  const orphaned = ENTERABLE.filter(k => !SLOTS.includes(k));
  assert.deepEqual(orphaned, [],
    `TestsPage offers input(s) with no clinicalLabs slot: ${orphaned.join(', ')}. sanitizeTwinState ` +
    'rebuilds the object from the keys it names, so anything she types into these is discarded on ' +
    'the next save, silently.');
});

test('the removed longevity markers stay removed, and a legacy backup is cleaned rather than crashing', async () => {
  const { sanitizeTwinState } = await import('../src/twin-storage.js');
  // Exactly what a backup written before 2026-09-22 looks like.
  const legacy = {
    physiologicalProfile: { sleepBaseline: 7, restingHrBaseline: 58, hrvBaseline: 42,
      activityBaseline: 8000, cycleRegularity: 'regular', avgCycleLength: 28, avgPeriodLength: 5 },
    biometricsHistory: [{ date: '2026-09-01', hrv: 44, rhr: 57 }],
    clinicalLabs: { apoB: 90, hbA1c: 5.2, hsCrp: 1.1, amh: 2.4, fsh: 12, estradiol: 60 },
  };
  const clean = sanitizeTwinState(legacy);

  for (const gone of ['apoB', 'hbA1c', 'hsCrp']) {
    assert.ok(!(gone in clean.clinicalLabs),
      `${gone} came back. It has no reader: the app stores a clinical number it cannot interpret, ` +
      'on a device that may be examined, and gives nothing back for it.');
  }
  // physiologicalProfile went entirely later the same day, with updateTwinProfile — the four band
  // baselines first, then the three engine-derived numbers nothing read back either.
  assert.ok(!('physiologicalProfile' in clean),
    'physiologicalProfile came back. It copied three numbers out of analyze() that nothing read, ' +
    'and analyze() is one call away from every consumer.');
  assert.ok(!('biometricsHistory' in clean),
    'biometricsHistory came back. It is the vitalityHistory shape: a buffer with no reader and no ' +
    'writer. Do not re-add it before the thing that fills it.');

  // The half that must NOT be lost: what the engine actually reads, and what she actually logged.
  assert.equal(clean.clinicalLabs.amh, 2.4, 'a value computeOvarianHorizon reads was dropped');
  assert.equal(clean.clinicalLabs.fsh, 12, 'a value computeOvarianHorizon reads was dropped');
  assert.ok(Array.isArray(clean.actionHistory), 'the habit history must survive a legacy restore');
});
