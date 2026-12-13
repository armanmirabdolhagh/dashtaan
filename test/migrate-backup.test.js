// Tests for migrateBackup().
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

test('SCHEMA_VERSION is 4', () => {
  assert.equal(api.SCHEMA_VERSION, 4);
});

test('migrateBackup: sv<2 legacy cramp field migrates into symptoms array', () => {
  const result = api.migrateBackup({
    days: {
      '2026-06-01': { flow: 'medium', cramp: 2, symptoms: ['bloating'] },
      '2026-06-02': { flow: 'light', cramp: 0 },
    },
    deleted: {},
  });

  assert.deepEqual(result, {
    days: {
      '2026-06-01': { flow: 'medium', symptoms: ['bloating', 'cramps'] },
      '2026-06-02': { flow: 'light' },
    },
    deleted: {},
    schemaVersion: 4,
  });
});

test('migrateBackup: cramp migration deduplicates against an existing "cramps" entry', () => {
  const result = api.migrateBackup({
    days: { '2026-06-01': { flow: 'medium', cramp: 3, symptoms: ['cramps', 'bloating'] } },
    deleted: {},
  });
  assert.deepEqual(result.days['2026-06-01'].symptoms, ['cramps', 'bloating']);
});

test('migrateBackup: v:2 backup is inferred as schema 2 and bumped with no data transform', () => {
  const result = api.migrateBackup({
    v: 2,
    days: { '2026-06-01': { flow: 'medium' } },
    deleted: {},
  });
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'medium' } },
    deleted: {},
    schemaVersion: 4,
  });
});

test('migrateBackup: already-current schemaVersion is a true no-op', () => {
  const input = {
    schemaVersion: api.SCHEMA_VERSION,
    days: { '2026-06-01': { flow: 'medium' } },
    deleted: {},
  };
  const result = api.migrateBackup(input);
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'medium' } },
    deleted: {},
    schemaVersion: 4,
  });
});

test('migrateBackup: is idempotent — running it twice produces the same result as running it once', () => {
  const input = {
    days: { '2026-06-01': { flow: 'medium', cramp: 2 } },
    deleted: {},
  };
  const once = api.migrateBackup(input);
  const twice = api.migrateBackup(once);
  assert.deepEqual(once, twice);
});

// --- sv3 → sv4: drsp field is additive, no existing field is renamed or transformed ---

test('migrateBackup: sv3 backup with drsp field passes through unchanged, schemaVersion bumped to 4', () => {
  // The sv<4 branch is a version-stamp no-op: drsp is purely additive.
  // This vector confirms no existing day-entry field is mutated and drsp is left intact.
  const result = api.migrateBackup({
    schemaVersion: 3,
    days: {
      '2026-06-01': { flow: 'medium', drsp: { '1': 4, '4': 3 } },
      '2026-06-02': { flow: 'light' },
    },
    deleted: {},
  });
  assert.deepEqual(result, {
    days: {
      '2026-06-01': { flow: 'medium', drsp: { '1': 4, '4': 3 } },
      '2026-06-02': { flow: 'light' },
    },
    deleted: {},
    schemaVersion: 4,
  });
});

test('migrateBackup: sv3 backup without drsp field is bumped with no data transform', () => {
  const result = api.migrateBackup({
    schemaVersion: 3,
    days: { '2026-06-01': { flow: 'medium', energy: 3 } },
    deleted: {},
  });
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'medium', energy: 3 } },
    deleted: {},
    schemaVersion: 4,
  });
});
