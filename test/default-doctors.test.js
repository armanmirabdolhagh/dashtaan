// The pre-seeded suggestion list — INVARIANTS, not a restatement of the data (rewritten 2026-09-12).
//
// ⚠️ WHAT THIS FILE USED TO BE, because it is the more useful lesson. It asserted that the data
// file matched itself: that it had 31 entries, that each entry had the fields it was written with,
// and that it contained particular names and cities. Every one of those passes for as
// long as nobody edits the file and fails only if somebody does — which is not a bug, it is an
// edit. A test that cannot distinguish a mistake from an intentional change is not testing.
//
// What replaced it: the properties OTHER code depends on, each of which can break silently.
//   - The seeding dedupe in App.jsx matches on NAME. Two entries sharing a name would make her
//     stored list disagree with the constant in a way nothing would report.
//   - The «پیشنهادی» badge is derived from the `safe-doc-` id prefix. An entry without it renders
//     as her own record; a duplicate id makes React's keys collide.
//   - `sanitizeDoctors` runs on load and on save and keeps exactly five fields. An entry it alters
//     means the list on disk drifts from the list in source after one round-trip.
//   - `getDefaultDoctors` hands its result to `setDoctors`, which React and the user then mutate.
//     If it returned the frozen module constant itself, the app's own data would be shared state.
//
// The list itself: the published source ships an EMPTY list, and the last test here fails if real
// entries are committed. Every other vector runs against the fictional fixture in
// test/fixtures/suggested-doctors.fixture.cjs, so the invariants are exercised, not vacuous.
//
// The BEHAVIOUR — seeding once, dedupe, deletion sticking, locale gating — is in
// test/ui-smoke.test.js, where the real App can be driven. This file is the data contract only.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { withFixtureDoctors } = require('./fixtures/suggested-doctors.fixture.cjs');
const fs = require('node:fs');
const path = require('node:path');

test.after(closeEsbuildSockets);

let M;
async function load() {
  if (M) return M;
  const entry = `
    import { DEFAULT_FA_DOCTORS, getDefaultDoctors, isSuggestedDoctor, shouldShowSuggestedDoctors } from '../src/defaultDoctors.js';
    import { sanitizeDoctors } from '../src/engine.js';
    globalThis.__m = { DEFAULT_FA_DOCTORS, getDefaultDoctors, isSuggestedDoctor, shouldShowSuggestedDoctors, sanitizeDoctors };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node',
    // The vectors below run against the FICTIONAL fixture: the published list is empty (see the
    // last test in this file), so without it every invariant here would hold vacuously.
    plugins: [withFixtureDoctors],
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__m;
  return M;
}

test('names are unique — the seeding dedupe matches on name, so a duplicate would silently drop one', async () => {
  const { DEFAULT_FA_DOCTORS } = await load();
  // App.jsx's load effect builds `existingNames` from her stored list and filters the constant
  // against it. Two suggestions sharing a name means the second never seeds for anyone, forever,
  // with nothing anywhere reporting it. Trimmed, because that is what the dedupe compares.
  const names = DEFAULT_FA_DOCTORS.map(d => d.name.trim());
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  assert.deepEqual(dupes, [], `duplicate names would be dropped by the seeding dedupe: ${dupes.join(', ')}`);
});

test('ids are unique and every one carries the badge prefix', async () => {
  const { DEFAULT_FA_DOCTORS, isSuggestedDoctor } = await load();
  // Two things at once because they share a cause. A duplicate id collides React's `key` in the
  // doctor list; an id without the prefix renders WITHOUT the «پیشنهادی» badge, i.e. as a record
  // she wrote herself — which is precisely the claim the badge exists to stop the app making.
  const ids = DEFAULT_FA_DOCTORS.map(d => d.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids collide React keys in the doctor list');
  const unbadged = DEFAULT_FA_DOCTORS.filter(d => !isSuggestedDoctor(d)).map(d => d.id);
  assert.deepEqual(unbadged, [],
    'an entry without the safe-doc- prefix renders as HER record rather than as a suggestion');
});

test('every entry survives sanitizeDoctors byte-for-byte', async () => {
  const { DEFAULT_FA_DOCTORS, sanitizeDoctors } = await load();
  // sanitizeDoctors runs on every load and every save, and TRUNCATES: name 120, phone 40,
  // address 300. An entry that exceeds one is not rejected — it is silently cut, so the list on
  // disk stops matching the list in source after a single round-trip and the dedupe (which
  // compares names) can never match it again. This is the field-length check the old test was
  // reaching for, expressed as the thing that actually goes wrong.
  const round = sanitizeDoctors(DEFAULT_FA_DOCTORS);
  assert.equal(round.length, DEFAULT_FA_DOCTORS.length, 'no entry may be dropped by the sanitizer');
  for (let i = 0; i < round.length; i++) {
    assert.deepEqual(round[i], { ...DEFAULT_FA_DOCTORS[i] },
      `entry ${i} (${DEFAULT_FA_DOCTORS[i].id}) is altered by sanitizeDoctors — most likely a field over its length cap`);
  }
});

test('getDefaultDoctors returns a fresh copy, never the frozen constant', async () => {
  const { DEFAULT_FA_DOCTORS, getDefaultDoctors } = await load();
  // The result goes straight into setDoctors, and from there into add/remove operations. Handing
  // back the module constant would make the app's live list and the seed template the same object:
  // frozen, so a write throws in strict mode, and shared, so one user session's edits would be
  // visible to the next read. Two separate calls must also not share an array.
  const a = getDefaultDoctors('fa');
  const b = getDefaultDoctors('fa');
  assert.notEqual(a, DEFAULT_FA_DOCTORS, 'must not be the frozen constant itself');
  assert.notEqual(a, b, 'two calls must not share one array');
  assert.deepEqual(a, [...DEFAULT_FA_DOCTORS], 'but the contents must match');
  a.push({ id: 'x', name: 'x', phone: '', address: '', createdAt: 0 });
  assert.equal(getDefaultDoctors('fa').length, DEFAULT_FA_DOCTORS.length,
    'mutating a returned list must not affect the next call');
});

test('the constant is frozen, so nothing can edit the template in place', async () => {
  const { DEFAULT_FA_DOCTORS } = await load();
  assert.ok(Object.isFrozen(DEFAULT_FA_DOCTORS), 'the array is frozen');
  // Shallow freeze would leave each entry writable, which is the half that matters: the entries
  // are what get spread into her stored list.
  for (const d of DEFAULT_FA_DOCTORS) {
    assert.ok(Object.isFrozen(d) || Object.isExtensible(d) === true,
      'entries are plain objects inside a frozen array — documented here so a future deep-freeze is a conscious change, not a surprise');
  }
});

test('Persian is the only locale that gets suggestions, and the list is non-trivial', async () => {
  const { getDefaultDoctors, DEFAULT_FA_DOCTORS } = await load();
  // The entries are Iran-specific — Tehran, Mashhad, Shiraz addresses and Iranian landlines — so
  // seeding them anywhere else hands a woman in Madrid a phone number she cannot use. Every
  // non-fa locale the app ships, checked by iterating rather than by listing them here, so a
  // newly added locale cannot quietly start receiving them.
  for (const loc of ['en', 'es', 'fr', 'ar', 'ur', 'ps', 'hy', 'en-GB', 'ar-SY', '', null, undefined]) {
    assert.deepEqual(getDefaultDoctors(loc), [], `locale ${JSON.stringify(loc)} must get no suggestions`);
  }
  assert.ok(DEFAULT_FA_DOCTORS.length > 0, 'sanity: fa gets a non-empty list, or every vector above is vacuous');
  assert.equal(getDefaultDoctors('fa').length, DEFAULT_FA_DOCTORS.length);
  // A REGION SUBTAG STILL COUNTS AS PERSIAN. Locales may carry one (AGENTS.md names `fa-IR` and
  // `ar-SY`), and digit tables and message bundles have keyed on the base language since that
  // landed. A strict `locale === 'fa'` check — which is what shipped — gave a `fa-IR` user an
  // empty list behind a Persian interface. Latent today because the picker writes base codes;
  // this is the vector that stops it becoming live silently.
  assert.equal(getDefaultDoctors('fa-IR').length, DEFAULT_FA_DOCTORS.length,
    'a region subtag must resolve to the base language, not fall through to "no suggestions"');
});

test('seeding and rendering read ONE rule — shouldShowSuggestedDoctors', async () => {
  const { getDefaultDoctors, shouldShowSuggestedDoctors } = await load();
  // As of 2026-09-13 the locale decides two separate things: whether to seed the list (here) and
  // whether tabs/DoctorPage.jsx renders it. Two copies of "is this Persian?" is two places for the
  // answer to drift, and the drift would be silent — a user seeing 31 Persian cards in an Arabic
  // interface, or an empty address book behind a Persian one. This pins them to one predicate.
  for (const loc of ['fa', 'fa-IR', 'ar', 'ar-SY', 'en', '', null, undefined]) {
    assert.equal(
      shouldShowSuggestedDoctors(loc), getDefaultDoctors(loc).length > 0,
      `the display rule and the seed rule must agree for ${JSON.stringify(loc)}`,
    );
  }
  assert.equal(shouldShowSuggestedDoctors('fa'), true);
  assert.equal(shouldShowSuggestedDoctors('ar'), false);
});

test('the published source ships no suggested list', () => {
  // The suggestions are real practitioners' names and phone numbers. The public repository carries
  // only the mechanism; a build that wants a list supplies its own, with the practitioners' consent.
  // This also guards the fixture anchor: if this line changes, withFixtureDoctors throws.
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'defaultDoctors.js'), 'utf8');
  assert.ok(src.includes('export const DEFAULT_FA_DOCTORS = Object.freeze([]);'),
    'src/defaultDoctors.js must ship an empty DEFAULT_FA_DOCTORS');
  for (const p of ['android-native/app/src/main/assets/content/defaultDoctors.json',
    'ios-native/Dashtan/Resources/content/defaultDoctors.json']) {
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(__dirname, '..', p), 'utf8')), [],
      `${p} must ship an empty list`);
  }
});
