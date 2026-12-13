// Tests for mergeDays(). Conflict resolution is the highest-stakes correctness requirement
// in the whole storage layer: get the tie-break direction wrong and a sync merge silently
// discards real user data.
// ✅ NEGATIVE-CONTROLLED 2026-09-12. Mutation: made mergeDays ignore tombstones entirely
// (`days[k]=best; delete deleted[k]` unconditionally). Result: four vectors fail across this file
// and data-tab-import-merge.test.js, including "merge-import does NOT resurrect a day she deleted
// after the backup was taken" — the threat-model one — plus the delete-wins-on-tie pair. The split
// across two files is deliberate and is the lesson recorded in AGENTS.md: a unit test of mergeDays
// cannot detect that nothing CALLS mergeDays, which is how it sat unreachable while looking
// covered. Restored and re-run green.

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

test('mergeDays V15a: remote entry newer than local -> remote wins', () => {
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 2000 } },
    { '2026-06-01': { flow: 'light', _m: 1000 } },
    {}, {}
  );
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'medium', _m: 2000 } },
    deleted: {},
  });
});

test('mergeDays V15b: local entry newer than remote -> local wins', () => {
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 1000 } },
    { '2026-06-01': { flow: 'light', _m: 2000 } },
    {}, {}
  );
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'light', _m: 2000 } },
    deleted: {},
  });
});

test('mergeDays: on an EXACT timestamp tie, local wins (verified, not assumed)', () => {
  // The comparison is `(l._m||0) >= (r._m||0)`, so on a tie the local value is kept.
  // This is an easy detail to invert by accident in a port — pin it down.
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 5000 } },
    { '2026-06-01': { flow: 'light', _m: 5000 } },
    {}, {}
  );
  assert.equal(result.days['2026-06-01'].flow, 'light'); // local's value
});

test('mergeDays V15c: tombstone newer than a conflicting edit -> entry stays deleted', () => {
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 1000 } },
    {},
    {}, { '2026-06-01': 2000 }
  );
  assert.deepEqual(result, {
    days: {},
    deleted: { '2026-06-01': 2000 },
  });
});

test('mergeDays V15d: edit newer than an existing tombstone -> entry resurrected, tombstone removed', () => {
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 3000 } },
    {},
    {}, { '2026-06-01': 2000 }
  );
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'medium', _m: 3000 } },
    deleted: {}, // tombstone is actually removed from the map, not just superseded
  });
});

test('mergeDays: entry present on only one side passes through unchanged', () => {
  const result = api.mergeDays(
    {},
    { '2026-06-01': { flow: 'medium', _m: 1000 } },
    {}, {}
  );
  assert.deepEqual(result, {
    days: { '2026-06-01': { flow: 'medium', _m: 1000 } },
    deleted: {},
  });
});

test('mergeDays: tombstone timestamp is the max of both sides when both have one', () => {
  const result = api.mergeDays(
    {}, {},
    { '2026-06-01': 3000 }, { '2026-06-01': 5000 }
  );
  assert.equal(result.deleted['2026-06-01'], 5000);
});

test('mergeDays V15e: tombstone-vs-edit exact timestamp tie -> delete wins (privacy default)', () => {
  // Policy: on an ambiguous merge a user thought they deleted something — don't resurrect it.
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 5000 } },
    {},
    {}, { '2026-06-01': 5000 }
  );
  assert.deepEqual(result, {
    days: {},
    deleted: { '2026-06-01': 5000 },
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// preferLocalOnConflict + the import path (added 2026-09-05, task 5).
//
// Until this date every test above was scoring an implementation NOTHING IN src/ CALLED. mergeDays
// was exported, carefully tested, and imported by no production file; DataTab's applyImport ran a
// second inline algorithm. So this file's opening claim — "conflict resolution is the highest-stakes
// correctness requirement in the whole storage layer" — was true, and was being checked against
// code that never ran. The vectors below cover the flag the real caller passes and the deletion
// case where the two algorithms actually disagreed.

test('mergeDays V16a: preferLocalOnConflict keeps the local entry even when remote is newer', () => {
  // Manual merge-import must never destroy what is already on the device. An entry from a file with
  // no `_m` of its own is stamped `now` by applyImport and would otherwise arrive looking like the
  // newest write in existence.
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 9999 } },   // remote (the file), newer
    { '2026-06-01': { flow: 'light',  _m: 1000 } },   // local (the device), older
    {}, {},
    { preferLocalOnConflict: true }
  );
  assert.deepEqual(result.days['2026-06-01'], { flow: 'light', _m: 1000 });
});

test('mergeDays V16b: preferLocalOnConflict does NOT change tombstone handling', () => {
  // The half that was actually broken. A day deleted yesterday, present in a 30-day-old backup that
  // carries its own older _m: the deletion must stand. The old applyImport cleared the tombstone
  // for every imported date and resurrected it.
  const DELETED_YESTERDAY = 5000, BACKUP_ENTRY = 1000;
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: BACKUP_ENTRY } },
    {},
    {},                                   // the file has no tombstone for it
    { '2026-06-01': DELETED_YESTERDAY },  // the device does
    { preferLocalOnConflict: true }
  );
  assert.equal('2026-06-01' in result.days, false, 'a day she deleted must not come back');
  assert.equal(result.deleted['2026-06-01'], DELETED_YESTERDAY, 'and the tombstone must survive');
});

test('mergeDays V16c: preferLocalOnConflict still adds dates the device does not have', () => {
  // Non-destructive must not mean inert — the whole point of merge-import is gaining days back.
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 1000 }, '2026-06-02': { flow: 'light', _m: 1000 } },
    { '2026-06-01': { flow: 'heavy',  _m: 2000 } },
    {}, {},
    { preferLocalOnConflict: true }
  );
  assert.deepEqual(result.days['2026-06-01'], { flow: 'heavy', _m: 2000 }, 'local kept');
  assert.deepEqual(result.days['2026-06-02'], { flow: 'light', _m: 1000 }, 'new date gained');
});

test('mergeDays V16d: an entry stamped newer than the tombstone is a genuine re-add', () => {
  // The flip side of V16b, and it is why the fix is "use the tested algorithm" rather than "never
  // clear a tombstone": re-logging a day after deleting it must work. applyImport stamps entries
  // with no `_m` as `now`, which lands here.
  const result = api.mergeDays(
    { '2026-06-01': { flow: 'medium', _m: 9000 } },
    {}, {},
    { '2026-06-01': 5000 },
    { preferLocalOnConflict: true }
  );
  assert.deepEqual(result.days['2026-06-01'], { flow: 'medium', _m: 9000 });
  assert.equal('2026-06-01' in result.deleted, false, 'the stale tombstone is dropped');
});

test('mergeDays V16e: omitting opts is byte-identical to the pre-2026-09-05 behaviour', () => {
  // The sync path (and every vector above) must be untouched by the new parameter.
  const args = [
    { '2026-06-01': { flow: 'medium', _m: 2000 } },
    { '2026-06-01': { flow: 'light',  _m: 1000 } },
    { '2026-06-02': 3000 }, { '2026-06-03': 4000 },
  ];
  assert.deepEqual(api.mergeDays(...args), api.mergeDays(...args, {}));
  assert.deepEqual(api.mergeDays(...args).days['2026-06-01'], { flow: 'medium', _m: 2000 },
    'default is still last-write-wins');
});

test('an entry with no `_m` and no tombstone is kept, on either side (2026-11-14)', () => {
  // seedDaysFromOnboarding writes her first period without `_m`. "No tombstone" is not a tombstone
  // at 0; reading it that way dropped those days on every merge-import.
  const r = api.mergeDays({ '2026-06-02': { flow: 'light' } }, { '2026-06-01': { flow: 'medium' } }, {}, {});
  assert.deepEqual(r.days, { '2026-06-01': { flow: 'medium' }, '2026-06-02': { flow: 'light' } });
  const local = api.mergeDays({ '2026-06-01': { flow: 'heavy', _m: 9000 } }, { '2026-06-01': { flow: 'medium' } }, {}, {}, { preferLocalOnConflict: true });
  assert.deepEqual(local.days['2026-06-01'], { flow: 'medium' });
  // Control: a tombstone at any time still beats an entry with no `_m` (delete-wins-on-tie).
  assert.deepEqual(api.mergeDays({}, { '2026-06-01': { flow: 'medium' } }, { '2026-06-01': 1 }, {}).days, {});
});
