// Unit tests for the new digital-twin.js engine functions.
//
// These tests verify LOGIC, not just i18n key presence.
// Every function tested here has no tests elsewhere in the suite.
//
// Coverage:
//   - computeOvarianHorizon: signal corroboration approach (not hard cutoffs)

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  computeOvarianHorizon,
} = require('../src/digital-twin.js');

// ---------------------------------------------------------------------------
// computeOvarianHorizon
// ---------------------------------------------------------------------------

test('computeOvarianHorizon: no data at all → optimal, 0 signals', () => {
  const result = computeOvarianHorizon({ twinState: null, analyzeResult: null });
  assert.equal(result.statusKey, 'twin.horizon.status.optimal');
  assert.equal(result.isTransition, false);
  assert.equal(result.signals, 0);
});

test('computeOvarianHorizon: regular cycle, no labs → optimal', () => {
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: null, fsh: null } },
    analyzeResult: { regularity: 'regular', cycleStage: 'reproductive' },
  });
  assert.equal(result.statusKey, 'twin.horizon.status.optimal');
  assert.equal(result.signals, 0);
});

test('computeOvarianHorizon: irregular cycle alone → 1 signal → early_shift', () => {
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: null, fsh: null } },
    analyzeResult: { regularity: 'irregular', cycleStage: 'reproductive' },
  });
  assert.equal(result.statusKey, 'twin.horizon.status.early_shift');
  assert.equal(result.signals, 1);
  assert.equal(result.isTransition, false);
});

test('computeOvarianHorizon: elevated FSH alone → 1 signal → early_shift (NOT a hard cutoff)', () => {
  // A single lab value alone should NOT produce late_transition; needs corroboration
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: null, fsh: 30 } },
    analyzeResult: { regularity: 'regular', cycleStage: 'reproductive' },
  });
  assert.equal(result.statusKey, 'twin.horizon.status.early_shift');
  assert.equal(result.signals, 1);
  assert.equal(result.isTransition, false);
});

test('computeOvarianHorizon: perimenopause stage → 2 signals → early_shift', () => {
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: null, fsh: null } },
    analyzeResult: { regularity: 'regular', cycleStage: 'perimenopause' },
  });
  assert.equal(result.statusKey, 'twin.horizon.status.early_shift');
  assert.equal(result.signals, 2);
});

test('computeOvarianHorizon: perimenopause + elevated FSH → 3 signals → late_transition', () => {
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: null, fsh: 28 } },
    analyzeResult: { regularity: 'regular', cycleStage: 'perimenopause' },
  });
  assert.equal(result.statusKey, 'twin.horizon.status.late_transition');
  assert.equal(result.isTransition, true);
  assert.ok(result.signals >= 3);
});

test('computeOvarianHorizon: both labs elevated + irregular → multiple signals → late_transition', () => {
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: 0.5, fsh: 30 } },
    analyzeResult: { regularity: 'irregular', cycleStage: 'reproductive' },
  });
  // signals: +1 irregular, +1 FSH, +1 AMH, +1 both labs = 4
  assert.equal(result.statusKey, 'twin.horizon.status.late_transition');
  assert.ok(result.signals >= 3);
});

test('computeOvarianHorizon: FSH just under threshold (24) does not add a signal', () => {
  const result = computeOvarianHorizon({
    twinState: { clinicalLabs: { amh: null, fsh: 24 } },
    analyzeResult: { regularity: 'regular', cycleStage: 'reproductive' },
  });
  assert.equal(result.signals, 0);
  assert.equal(result.statusKey, 'twin.horizon.status.optimal');
});

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

