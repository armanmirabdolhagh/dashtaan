// Tests for src/backupProfile.js — extractProfileFields()/mergeAttachmentsFromImport(), the shared
// "what does a backup restore apply, and how" logic pulled out of tabs/DataTab.jsx on 2026-08-08
// specifically so it could get a real regression test against the actual code path (a React/JSX
// component file can't be require()'d directly the way this plain module can — same reasoning as
// extract-engine.js's own comment). See docs/EXPORT_SCHEMA.md's 2026-08-07 entry for the field
// list and import-semantics contract this file enforces.
//
// Node 22 can require() an ES module with no top-level await (same trick extract-engine.js already
// relies on for engine.js) — backupProfile.js qualifies, so no bundler is needed here.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

// mergeAttachmentsFromImport() goes through attachments.js -> storage.js, which needs a
// localStorage global to reach its mirror/fallback path (indexedDB is left undefined here, same as
// test/storage-mirror.test.js — that drives storage.js down its in-memory-fallback catch path,
// which is all this file needs; it isn't re-testing storage.js's own IDB/mirror behavior).
function installLocalStorage(map = new Map()) {
  globalThis.localStorage = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    key: i => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
  return map;
}
installLocalStorage();

const backupProfile = require(path.join(__dirname, '..', 'src', 'backupProfile.js'));
const attachments = require(path.join(__dirname, '..', 'src', 'attachments.js'));

// --- extractProfileFields() ---------------------------------------------------------------

test('extractProfileFields: a field absent from the source object stays undefined (not defaulted)', () => {
  // This is the whole point of the `'key' in src ? sanitize(...) : undefined` pattern: an OLDER
  // backup file that predates a field must leave the device's current live value untouched, not
  // get treated as if the user explicitly cleared it. `undefined` is what saveAll (App.jsx) reads
  // as "don't touch this field".
  const result = backupProfile.extractProfileFields({});
  assert.equal(result.contraception, undefined);
  assert.equal(result.contraceptionHistory, undefined);
  assert.equal(result.emergencyContraception, undefined);
  assert.equal(result.missedContraceptionDose, undefined);
  assert.equal(result.postpartumSince, undefined);
  assert.equal(result.postpartumBreastfeeding, undefined);
  assert.equal(result.postpartumHistory, undefined);
  assert.equal(result.pregnantSince, undefined);
  assert.equal(result.profileName, undefined);
  assert.equal(result.tests, undefined);
  assert.equal(result.doctors, undefined);
  assert.equal(result.visitRecords, undefined);
  assert.equal(result.profile, undefined);
});

test('extractProfileFields: profile is sanitized through sanitizeProfile, so a v1 object migrates rather than being dropped', () => {
  // The version field exists so a profile written by an older build restores into a later one
  // (PROFILE_ONBOARDING_SPEC.md §11.4). That only works if the import path runs it through the
  // sanitizer — a bare passthrough would carry an unmigrated shape straight into live state.
  const ok = backupProfile.extractProfileFields({
    profile: { lifeStage: 'postpartum', intents: ['literacy'], effort: 'minimal', version: 1 },
  });
  assert.equal(ok.profile.lifeStage, 'postpartum');
  assert.deepEqual(ok.profile.intents, ['literacy']);
  assert.equal(ok.profile.version, 1);
  assert.equal(ok.profile.menarcheApprox, null, 'absent sub-fields are defaulted, not left undefined');

  // Untrusted input must not throw or reach live state half-formed.
  const junk = backupProfile.extractProfileFields({ profile: { lifeStage: 'wizard', intents: 'not-an-array' } });
  assert.equal(junk.profile.lifeStage, 'undisclosed');
  assert.deepEqual(junk.profile.intents, []);
  assert.equal(backupProfile.extractProfileFields({ profile: 'garbage' }).profile, null);
});

test('extractProfileFields: present-but-null/invalid fields are sanitized, not left undefined', () => {
  // A field that IS present (even as an explicit null, e.g. "not on contraception") must apply —
  // only genuine ABSENCE means "leave alone". Distinguishing `'key' in src` from `src.key != null`
  // is exactly what this test guards.
  const result = backupProfile.extractProfileFields({
    contraception: null, pregnantSince: null, tests: 'garbage', doctors: null,
  });
  assert.equal(result.contraception, null);
  assert.equal(result.pregnantSince, null);
  assert.deepEqual(result.tests, []);     // sanitizeTests('garbage') -> []
  assert.deepEqual(result.doctors, []);   // sanitizeDoctors(null) -> []
});

test('extractProfileFields: tests/doctors/visitRecords/profileName are sanitized through their own sanitizers', () => {
  const result = backupProfile.extractProfileFields({
    tests: [{ date: '2026-01-01', label: 'HPV' }],
    doctors: [{ name: 'Dr. Sara' }, { name: '' }], // second entry has no name -> dropped
    visitRecords: [{ date: '2026-01-01', notes: 'ok' }],
    profileName: '  Parastoo  ',
  });
  assert.equal(result.tests.length, 1);
  assert.equal(result.tests[0].label, 'HPV');
  assert.equal(result.doctors.length, 1);
  assert.equal(result.doctors[0].name, 'Dr. Sara');
  assert.equal(result.visitRecords.length, 1);
  assert.equal(result.profileName, 'Parastoo');
});

test('extractProfileFields: postpartum is unpacked into postpartumSince/postpartumBreastfeeding', () => {
  const withPostpartum = backupProfile.extractProfileFields({ postpartum: { since: '2026-01-01', breastfeeding: true } });
  assert.equal(withPostpartum.postpartumSince, '2026-01-01');
  assert.equal(withPostpartum.postpartumBreastfeeding, true);

  // present but null (not postpartum) -> both explicit defaults, not undefined
  const notPostpartum = backupProfile.extractProfileFields({ postpartum: null });
  assert.equal(notPostpartum.postpartumSince, null);
  assert.equal(notPostpartum.postpartumBreastfeeding, false);

  // key absent entirely -> both stay undefined (leave device value alone)
  const absent = backupProfile.extractProfileFields({});
  assert.equal(absent.postpartumSince, undefined);
  assert.equal(absent.postpartumBreastfeeding, undefined);
});

test('extractProfileFields: postpartumHistory is a sibling top-level key, not nested inside postpartum (added 2026-08-09, the multiple-pregnancies fix)', () => {
  const withHistory = backupProfile.extractProfileFields({
    postpartumHistory: [{ since: '2020-01-01' }, { since: 'garbage' }],
  });
  assert.deepEqual(withHistory.postpartumHistory, [{ since: '2020-01-01' }]);

  // key absent entirely -> stays undefined (leave device value alone), same contract as every
  // other field in this file
  const absent = backupProfile.extractProfileFields({});
  assert.equal(absent.postpartumHistory, undefined);
});

// --- mergeAttachmentsFromImport() ---------------------------------------------------------

test('mergeAttachmentsFromImport: replace overwrites the on-device map entirely', async () => {
  await attachments.saveAttachmentsMap({ keep: { name: 'old.pdf' } });
  await backupProfile.mergeAttachmentsFromImport({ fresh: { name: 'new.pdf' } }, 'replace');
  assert.deepEqual(await attachments.loadAttachments(), { fresh: { name: 'new.pdf' } });
});

test('mergeAttachmentsFromImport: merge imports NO attachments (2026-11-14)', async () => {
  // The records that point at attachments (tests, visitRecords) are replace-only, so a merged
  // attachment would sit on the device with nothing referencing it: invisible, undeletable short of a
  // wipe, and carried into every later backup. Until 2026-11-14 this vector asserted the union.
  await attachments.saveAttachmentsMap({ onDevice: { name: 'device.pdf' }, shared: { name: 'device-version.pdf' } });
  await backupProfile.mergeAttachmentsFromImport({ fromFile: { name: 'file.pdf' }, shared: { name: 'file-version.pdf' } }, 'merge');
  assert.deepEqual(await attachments.loadAttachments(), { onDevice: { name: 'device.pdf' }, shared: { name: 'device-version.pdf' } });
});

test('mergeAttachmentsFromImport: non-object/absent file attachments is a no-op, on-device map untouched', async () => {
  await attachments.saveAttachmentsMap({ onDevice: { name: 'device.pdf' } });
  await backupProfile.mergeAttachmentsFromImport(undefined, 'replace');
  await backupProfile.mergeAttachmentsFromImport(null, 'merge');
  await backupProfile.mergeAttachmentsFromImport('garbage', 'replace');
  assert.deepEqual(await attachments.loadAttachments(), { onDevice: { name: 'device.pdf' } });
});
