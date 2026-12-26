// Unit tests for applyDecoyStrip() — the safety-critical decoy-mode field strip in App.jsx.
//
// §8 classifies drsp as a psychiatric record (daily hopelessness/worthlessness/out-of-control
// ratings) and requires the decoy strip to be release-blocking. These tests exercise the actual
// exported function from App.jsx, not a copy of the logic, so a refactor that removes the field
// from the destructure will break them.
//
// App.jsx is JSX/ESM, so we bundle it with esbuild (same approach as ui-smoke.test.js) and
// extract the named export via a thin probe. No DOM or React APIs are needed — applyDecoyStrip
// is a pure function.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
// The allowlist guard below derives its field list from sanitizeEntry's real output rather than
// from a hand-typed list, so it needs the engine too.
const { loadEngine } = require('./extract-engine.js');
const engine = loadEngine();

// Minimal React stub — App.jsx imports React but applyDecoyStrip never calls it.
// Without this, the bundle would fail trying to resolve 'react'.
async function loadStrip() {
  const entry = `
    import { applyDecoyStrip, applyProfileDecoy, applyArchiveDecoy, DECOY_PROFILE,
             preserveDecoyHiddenNested } from '../src/App.jsx';
    globalThis.__applyDecoyStrip = applyDecoyStrip;
    globalThis.__applyProfileDecoy = applyProfileDecoy;
    globalThis.__applyArchiveDecoy = applyArchiveDecoy;
    globalThis.__DECOY_PROFILE = DECOY_PROFILE;
    globalThis.__preserveDecoyHiddenNested = preserveDecoyHiddenNested;
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    // Stub every React/DOM import — applyDecoyStrip is pure and needs none of them.
    // Without stubs esbuild would still bundle them; we just don't want them to throw.
    external: [],
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__applyDecoyStrip;
}

let strip, preserve;
test('load applyDecoyStrip from App.jsx bundle', async () => {
  strip = await loadStrip();
  preserve = globalThis.__preserveDecoyHiddenNested;
  assert.equal(typeof strip, 'function');
  assert.equal(typeof preserve, 'function');
});

test('applyDecoyStrip: isDecoy=false returns days object unchanged (same reference)', () => {
  const days = { '2026-06-01': { flow: 'medium', drsp: { '1': 5 }, sex: { happened: true, protected: null }, notes: 'private' } };
  const result = strip(false, days);
  assert.equal(result, days, 'should return same reference when not in decoy mode');
});

test('applyDecoyStrip: isDecoy=true strips drsp from every day entry', () => {
  const days = {
    '2026-06-01': { flow: 'medium', drsp: { '1': 5, '4': 4 }, symptoms: ['bloating'] },
    '2026-06-02': { flow: 'light', drsp: { '7': 3 } },
  };
  const result = strip(true, days);
  assert.ok(!Object.prototype.hasOwnProperty.call(result['2026-06-01'], 'drsp'), 'drsp must be absent from day 1');
  assert.ok(!Object.prototype.hasOwnProperty.call(result['2026-06-02'], 'drsp'), 'drsp must be absent from day 2');
});

test('applyDecoyStrip: isDecoy=true strips sex from every day entry', () => {
  const days = { '2026-06-01': { flow: 'medium', sex: { happened: true, protected: false } } };
  const result = strip(true, days);
  assert.ok(!Object.prototype.hasOwnProperty.call(result['2026-06-01'], 'sex'), 'sex must be absent in decoy mode');
});

test('applyDecoyStrip: isDecoy=true strips notes from every day entry', () => {
  const days = { '2026-06-01': { flow: 'medium', notes: 'private diary entry' } };
  const result = strip(true, days);
  assert.ok(!Object.prototype.hasOwnProperty.call(result['2026-06-01'], 'notes'), 'notes must be absent in decoy mode');
});

test('applyDecoyStrip: isDecoy=true preserves the reviewed non-stripped fields', () => {
  // NARROWED 2026-09-05. This test used to be called "preserves ALL non-stripped fields" and was
  // the inverted guard described in DECOY_FIELD_REVIEW below: it asserted survival generically, so
  // for a control whose entire risk is UNDER-stripping, the suite certified the leak and would have
  // FAILED anyone who fixed it. It now names four fields it is genuinely asserting about — the
  // "nothing new slipped in" job belongs to the allowlist guard, which is a different question.
  const days = {
    '2026-06-01': {
      flow: 'medium', energy: 3, symptoms: ['bloating'], bbt: 36.5,
      drsp: { '1': 5 }, sex: { happened: true, protected: null }, notes: 'private',
    },
  };
  const result = strip(true, days);
  const d = result['2026-06-01'];
  assert.equal(d.flow, 'medium');
  assert.equal(d.energy, 3);
  assert.deepEqual(d.symptoms, ['bloating']);
  assert.equal(d.bbt, 36.5);
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// THE ALLOWLIST GUARD (added 2026-09-05, task 3)
//
// Every field below is a deliberate, recorded decision about a per-day field under coercion. A
// field is either STRIPPED or KEPT WITH A STATED REASON — there is no third category, and "nobody
// looked at it yet" is not one of them.
//
// This exists because `pain.note` spent months in that non-existent third category. `days[iso].pain`
// gained a free-text `note` from PainCard long after applyDecoyStrip was written; the strip removes
// top-level `notes` on the explicit ground that free text cannot be sanitised, only removed, and
// nobody ever decided that free text nested inside `pain` was different. It simply was never seen.
//
// The list is checked against sanitizeEntry's ACTUAL output, not typed out from reading the source,
// so adding a field to sanitizeEntry without classifying it here fails this test — the same
// structural posture as test/save-all-wiring.test.js, and the reason that class of bug stopped
// recurring there.
const DECOY_FIELD_REVIEW = {
  // ── stripped ──────────────────────────────────────────────────────────────────────────────
  sex:     { strip: true, why: 'the category the decoy PIN exists for' },
  notes:   { strip: true, why: 'free text: cannot be sanitised, only removed' },
  drsp:    { strip: true, why: 'psychiatric record — daily hopelessness/worthlessness ratings' },
  // ── kept, each for the strip\'s own stated reason: a blank-looking app is itself a tell, and
  //    these disclose nothing a calendar does not ────────────────────────────────────────────
  flow:                  { strip: false, why: 'period data — visible by design' },
  energy:                { strip: false, why: '1–5 scalar, no disclosure' },
  symptoms:              { strip: false, why: 'kept, but DECOY_STRIPPED_SYMPTOM_IDS filters ids that imply a stripped category' },
  pmsSymptoms:           { strip: false, why: 'same, id-filtered' },
  postSymptoms:          { strip: false, why: 'same, id-filtered' },
  sympLevels:            { strip: false, why: 'same, id-filtered — a severity left behind for a removed chip is the same leak' },
  bbt:                   { strip: false, why: 'a temperature reading' },
  lh:                    { strip: false, why: 'ovulation test result' },
  mucus:                 { strip: false, why: 'fertility ladder — same category as flow' },
  discharge:             { strip: false, why: 'pathology axis, closed vocabulary, same category as flow' },
  disturbances:          { strip: false, why: 'closed vocabulary' },
  hormonalContraception: { strip: false, why: 'boolean; the method is separately visible in the UI anyway' },
  notPeriod:             { strip: false, why: 'a reversible flag on bleeding data that is itself visible' },
  isPeriod:              { strip: false, why: 'the reverse flag, on the same visible bleeding data' },
  noMissedPeriod:        { strip: false, why: 'a reversible flag on cycle dates that are themselves visible' },
  pbac:                  { strip: false, why: 'bleeding counts — same category as flow' },
  _m:                    { strip: false, why: 'internal modification timestamp, not user content' },
  // ── kept, but with a nested free-text field removed ────────────────────────────────────────
  pain:    { strip: false, stripNested: ['note'],
             why: 'side/location/severity/duration are structured and same-category as flow; ' +
                  'relief/impact (2026-09-24) are closed vocabularies about the same pain — whether a ' +
                  'painkiller helped and whether it stopped daily activities — and disclose nothing beyond ' +
                  'pain itself; radiatesToLeg (2026-11-18) is a boolean about where the same pain goes, the ' +
                  'same category as location; `note` is arbitrary free text and is removed for the same reason `notes` is' },
};

// A maximal day: every field sanitizeEntry accepts, populated with a value it will keep.
const MAXIMAL_DAY = {
  flow: 'medium', energy: 3,
  symptoms: ['bloating'], pmsSymptoms: ['cramps'], postSymptoms: ['fatigue'],
  sympLevels: { bloating: 2 },
  bbt: 36.5, lh: 'positive', mucus: 'eggwhite',
  discharge: { consistency: 'thin_gray', odor: 'fishy' },
  disturbances: ['alcohol'],
  hormonalContraception: true, notPeriod: true, noMissedPeriod: true,
  sex: { happened: true, protected: false },
  notes: 'TOP LEVEL SECRET', _m: 1725500000000,
  pain: { side: 'left', location: 'pelvic', severity: 3, duration: 'hours', relief: 'not_helped', impact: 'stopped', radiatesToLeg: true, note: 'NESTED SECRET' },
  drsp: { '1': 5, '4': 4 },
  pbac: { pads: { light: 1, moderate: 2, soaked: 0 }, tampons: { light: 0, moderate: 0, soaked: 1 },
          clots: { small: 2, large: 1 }, flooding: 1 },
};

// isPeriod and notPeriod contradict each other, so no real day holds both and sanitizeEntry drops the first.
const maximalEntry = () => ({ ...engine.sanitizeEntry(MAXIMAL_DAY), ...engine.sanitizeEntry({ isPeriod: true }) });

test('decoy allowlist: every field sanitizeEntry keeps has a recorded strip/keep decision', () => {
  const entry = maximalEntry();
  const produced = Object.keys(entry).sort();
  const reviewed = Object.keys(DECOY_FIELD_REVIEW).sort();

  const unreviewed = produced.filter(f => !(f in DECOY_FIELD_REVIEW));
  assert.deepEqual(unreviewed, [],
    'sanitizeEntry now keeps field(s) with no decoy decision on record: ' + unreviewed.join(', ') +
    '\nAdd each to DECOY_FIELD_REVIEW above with a stated reason, and strip it in App.jsx if the ' +
    'reason does not hold. This is the check `pain.note` needed and did not have.');

  // Also fails in the other direction: a reviewed field that sanitizeEntry no longer produces means
  // MAXIMAL_DAY has gone stale and is silently no longer exercising the field it claims to.
  const phantom = reviewed.filter(f => !produced.includes(f));
  assert.deepEqual(phantom, [],
    'DECOY_FIELD_REVIEW lists field(s) sanitizeEntry did not produce from MAXIMAL_DAY: ' +
    phantom.join(', ') + '. Either the field was removed from sanitizeEntry (drop it here too) or ' +
    'MAXIMAL_DAY supplies a value sanitizeEntry rejects, in which case this guard is not actually ' +
    'testing that field.');
});

test('decoy allowlist: the strip agrees with every recorded decision', () => {
  const entry = maximalEntry();
  const out = strip(true, { '2026-06-01': entry })['2026-06-01'];

  for (const [field, rule] of Object.entries(DECOY_FIELD_REVIEW)) {
    const present = Object.prototype.hasOwnProperty.call(out, field);
    if (rule.strip) {
      assert.ok(!present, `"${field}" is recorded as stripped but survived decoy. Reason on file: ${rule.why}`);
    } else {
      assert.ok(present, `"${field}" is recorded as kept but was stripped. Reason on file: ${rule.why}`);
      for (const nested of rule.stripNested || []) {
        assert.ok(!Object.prototype.hasOwnProperty.call(out[field], nested),
          `"${field}.${nested}" is recorded as a stripped nested field but survived decoy. ` +
          `Reason on file: ${rule.why}`);
      }
    }
  }
});

test('decoy allowlist: no stripped free text survives anywhere in the decoyed output', () => {
  // Belt-and-braces, and independent of the field list: search the serialised decoy output for the
  // sentinel strings. This catches a leak through a path the per-field loop above does not model —
  // a field nested two levels deep, say, or one copied into a sibling.
  const entry = maximalEntry();
  const serialised = JSON.stringify(strip(true, { '2026-06-01': entry }));
  assert.ok(!serialised.includes('TOP LEVEL SECRET'), 'notes text leaked into the decoy view');
  assert.ok(!serialised.includes('NESTED SECRET'), 'pain.note text leaked into the decoy view');
});

// ── the other half: hidden data must survive an edit made under decoy ────────────────────────
// Stripping a NESTED field creates a hazard the top-level ones don't have. PainCard rebuilds the
// whole `pain` object from what it can see and hands it over as one value, so once `note` is hidden
// from it, adjusting a severity under decoy would write back a pain object without the note and
// delete it from real storage. That would trade a disclosure bug for a data-loss bug.

test('decoy edit: adjusting a visible pain field under decoy does not delete the hidden note', () => {
  const stored = { pain: { side: 'left', severity: 3, note: 'NESTED SECRET' } };
  // What PainCard would emit under decoy, having never seen the note:
  const patch = { pain: { side: 'left', severity: 1 } };
  const safe = preserve(true, stored, patch);
  assert.equal(safe.pain.severity, 1, 'her visible edit must still apply');
  assert.equal(safe.pain.note, 'NESTED SECRET', 'the note she could not see must survive');
});

test('decoy edit: the same patch outside decoy is passed through untouched', () => {
  // Not in decoy mode the editor CAN see the note, so an absent note is a real deletion and must
  // not be undone. Same reference back, so this is provably a no-op on the normal path.
  const stored = { pain: { side: 'left', severity: 3, note: 'visible note' } };
  const patch = { pain: { side: 'left', severity: 1 } };
  assert.equal(preserve(false, stored, patch), patch);
});

test('decoy edit: clearing the whole pain entry under decoy DOES drop the note', () => {
  // Deliberate exception, recorded in preserveDecoyHiddenNested's comment: `pain: null` is
  // PainCard's "clear pain data" button — an explicit destructive act on that record, not a side
  // effect of adjusting a control. The alternative is a note surviving a clear she performed,
  // invisibly, to resurface on a day whose pain data she believes she deleted.
  const stored = { pain: { side: 'left', note: 'NESTED SECRET' } };
  const safe = preserve(true, stored, { pain: null });
  assert.equal(safe.pain, null);
});

test('decoy edit: a patch that does not touch pain is returned unchanged', () => {
  const stored = { pain: { note: 'NESTED SECRET' } };
  const patch = { flow: 'light' };
  assert.equal(preserve(true, stored, patch), patch, 'no work to do, so no copy');
});

test('decoy allowlist: stripping pain.note does not mutate the caller\'s day object', () => {
  // The strip runs on live app state. Deleting the note in place would remove it from the REAL
  // record, not just the decoy view — a data-loss bug wearing a security fix's clothes.
  const entry = maximalEntry();
  const days = { '2026-06-01': entry };
  strip(true, days);
  assert.equal(days['2026-06-01'].pain.note, 'NESTED SECRET',
    'applyDecoyStrip mutated the source day — pain.note was deleted from real state');
});

test('applyDecoyStrip: strips all three fields together from the same entry', () => {
  // This is the load-bearing regression guard: all three fields — sex, notes, drsp — must be
  // absent from the same entry. A future destructure that removes one would fail this test.
  const days = {
    '2026-06-01': { flow: 'medium', drsp: { '1': 5, '4': 4 }, sex: { happened: true, protected: null }, notes: 'diary' },
  };
  const result = strip(true, days);
  const d = result['2026-06-01'];
  assert.ok(!('drsp' in d), 'drsp absent');
  assert.ok(!('sex'  in d), 'sex absent');
  assert.ok(!('notes' in d), 'notes absent');
  assert.ok('flow' in d, 'flow preserved');
});

test('applyDecoyStrip: days entry without drsp/sex/notes is not mutated (strip is unconditional)', () => {
  // Even entries with none of the three fields should survive the strip intact.
  const days = { '2026-06-01': { flow: 'medium', bbt: 36.5 } };
  const result = strip(true, days);
  assert.deepEqual(result['2026-06-01'], { flow: 'medium', bbt: 36.5 });
});

test('applyDecoyStrip: null/undefined day entries are skipped without throwing', () => {
  const days = { '2026-06-01': null, '2026-06-02': undefined, '2026-06-03': { flow: 'medium', drsp: { '1': 3 } } };
  const result = strip(true, days);
  assert.ok(!result['2026-06-01'], 'null entry skipped');
  assert.ok(!result['2026-06-02'], 'undefined entry skipped');
  assert.ok(!Object.prototype.hasOwnProperty.call(result['2026-06-03'], 'drsp'), 'drsp stripped from valid entry');
});

test('applyDecoyStrip: isDecoy=true does not modify the original days object', () => {
  const day = { flow: 'medium', drsp: { '1': 5 }, notes: 'private' };
  const days = { '2026-06-01': day };
  strip(true, days);
  // Original must be untouched — the strip builds a new filtered object.
  assert.ok('drsp' in day, 'original drsp untouched');
  assert.ok('notes' in day, 'original notes untouched');
});

// --- applyProfileDecoy (added 2026-08-16) -------------------------------------------------------
// `profile` is top-level, not per-day, so applyDecoyStrip above never reaches it — the same gap
// pregnantSince/postpartumSince had until Calendar.jsx's headline special-cased them. Under this
// app's threat model it is arguably the most revealing object stored: lifeStage says «باردارم» in
// one word, intents says whether she is trying to avoid or achieve a pregnancy, and menarcheApprox
// is a birth-year proxy. All three are exactly what a person reading over her shoulder must not see.

test('applyProfileDecoy: isDecoy=false returns the same reference, so the normal path is untouched', () => {
  const p = { lifeStage: 'pregnant', menarcheApprox: '2010-05', intents: ['conceive'], effort: 'full' };
  assert.equal(globalThis.__applyProfileDecoy(false, p), p);
  assert.equal(globalThis.__applyProfileDecoy(false, null), null);
});

test('applyProfileDecoy: isDecoy=true neutralizes every revealing field and never returns null', () => {
  const p = { lifeStage: 'pregnant', menarcheApprox: '2010-05', intents: ['conceive', 'clinical'], effort: 'full',
              version: 1, completedAt: '2026-01-01', lastReviewedAt: '2026-06-01' };
  const d = globalThis.__applyProfileDecoy(true, p);
  assert.equal(d.lifeStage, 'undisclosed', 'the single most revealing field');
  assert.equal(d.menarcheApprox, null, 'a birth-year proxy for a young user');
  assert.deepEqual(d.intents, [], 'avoid-vs-conceive must not leak');
  assert.equal(d.completedAt, null);
  assert.equal(d.lastReviewedAt, null);
  // Returns a neutral DEFAULT, not null, for the same reason applyDecoyStrip keeps period data
  // visible: a blank-looking app is itself a tell. Under decoy she should look like an ordinary
  // user who hasn't answered much — unremarkable, and true of many real users.
  assert.ok(d && typeof d === 'object');
  assert.equal(d.effort, 'minimal');
});

test('applyProfileDecoy: a legacy user under decoy is NEVER asked to complete her profile', () => {
  // The composition that matters, and the one neither function proves alone. A user who predates
  // the profile object stores `profile: null`; needsProfileSetup() is a null test, so on its own she
  // qualifies for the setup nudge — correctly. Under decoy she must not, because that nudge leads
  // to the page listing her life stage and intents, and it would appear for whoever is holding the
  // phone. applyProfileDecoy returning a frozen OBJECT rather than null is what makes that true,
  // and it is true by construction rather than by a guard someone has to remember to add.
  const { needsProfileSetup } = require('../src/profileControls.js');
  assert.equal(needsProfileSetup(null), true, 'sanity: she does qualify in the clear');
  assert.equal(needsProfileSetup(globalThis.__applyProfileDecoy(true, null)), false);
  assert.equal(needsProfileSetup(globalThis.__applyProfileDecoy(false, null)), true, 'and back again on unlock');
});

test('applyProfileDecoy: does not mutate the original profile, and the decoy default is frozen', () => {
  const p = { lifeStage: 'pregnant', menarcheApprox: '2010-05', intents: ['conceive'], effort: 'full' };
  globalThis.__applyProfileDecoy(true, p);
  assert.equal(p.lifeStage, 'pregnant', 'original untouched');
  assert.deepEqual(p.intents, ['conceive']);
  // Frozen because a single shared object is handed to every consumer under decoy; one component
  // mutating it in place would silently poison the decoy for the rest of the session.
  assert.equal(Object.isFrozen(globalThis.__DECOY_PROFILE), true);
});

// --- applyArchiveDecoy (added 2026-08-22, IA review) -------------------------------------------
// The six archive-style fields (doctors/visitRecords/tests/mrsAssessments/contraceptionHistory/
// postpartumHistory) went through NO decoy transform at all until this date — TestsPage's own
// TEST_CATEGORIES includes `pregnancy`/`sti`, and doctor-visit notes are unrestricted free text.
// a deliberate product decision: hide the HISTORY, not the whole Doctor/Tests/MRS section — these tests
// cover only the pure display-value transform; the write-safety guarantee (an add-form under decoy
// must never spread a decoy-emptied array and discard real history) is covered end-to-end in
// ui-smoke.test.js, since it depends on each page keeping the REAL array as its own separate prop.

test('applyArchiveDecoy: isDecoy=false returns the same reference, so the normal path is untouched', () => {
  const arr = [{ id: 'd1', name: 'Dr. X' }];
  assert.equal(globalThis.__applyArchiveDecoy(false, arr), arr);
});

test('applyArchiveDecoy: isDecoy=true returns an empty array regardless of content', () => {
  const arr = [{ id: 'd1', name: 'Dr. X' }, { id: 'd2', name: 'Dr. Y' }];
  const out = globalThis.__applyArchiveDecoy(true, arr);
  assert.deepEqual(out, []);
  assert.notEqual(out, arr, 'must be a fresh array, not the original with a length lie');
});

test('applyArchiveDecoy: non-array or missing input never throws, in either decoy state', () => {
  assert.deepEqual(globalThis.__applyArchiveDecoy(false, null), []);
  assert.deepEqual(globalThis.__applyArchiveDecoy(false, undefined), []);
  assert.deepEqual(globalThis.__applyArchiveDecoy(true, null), []);
});

test('applyArchiveDecoy: does not mutate the original array', () => {
  const arr = [{ id: 'd1' }];
  globalThis.__applyArchiveDecoy(true, arr);
  assert.equal(arr.length, 1, 'original untouched');
});

// --- Decoy-stripped symptom ids (added 2026-08-30 with the dyspareunia chip) -------------------
//
// Symptoms are deliberately NOT stripped in general — a blank-looking app is itself a tell, and
// cramps/headache/fatigue reveal nothing a visible calendar doesn't. The exception is a chip whose
// MEANING discloses one of the three stripped categories: `dyspareunia` means "pain during sex",
// so leaving it in place would re-leak sexual activity through the back door on a day whose `sex`
// object was correctly removed. These vectors exist because that is a security failure under this
// app's threat model, not a cosmetic gap.

test('decoy strip: dyspareunia is removed from every chip array, while ordinary symptoms survive', () => {
  const days = {
    '2026-05-01': {
      flow: 'medium',
      symptoms: ['cramps', 'dyspareunia', 'headache'],
      pmsSymptoms: ['dyspareunia', 'bloating'],
      postSymptoms: ['dyspareunia'],
      sex: { happened: true, protected: false },
    },
  };
  const out = globalThis.__applyDecoyStrip(true, days);
  const d = out['2026-05-01'];
  assert.deepEqual(d.symptoms, ['cramps', 'headache'], 'the implicating chip goes, the ordinary ones stay');
  assert.deepEqual(d.pmsSymptoms, ['bloating']);
  assert.deepEqual(d.postSymptoms, []);
  assert.equal(d.sex, undefined, 'fixture guard: sex itself must still be stripped, or this test proves nothing');
  assert.equal(d.flow, 'medium', 'period data stays visible under decoy — that is the existing posture');
});

test('decoy strip: a severity entry for a stripped chip is removed too — same leak, different field', () => {
  const days = {
    '2026-05-01': { symptoms: ['dyspareunia', 'cramps'], sympLevels: { dyspareunia: 3, cramps: 2 } },
  };
  const out = globalThis.__applyDecoyStrip(true, days);
  assert.deepEqual(out['2026-05-01'].sympLevels, { cramps: 2 },
    'a stray severity keyed by the stripped id would disclose exactly what removing the chip hid');
});

test('decoy strip: OFF, dyspareunia and its severity are untouched', () => {
  const days = {
    '2026-05-01': { symptoms: ['dyspareunia'], sympLevels: { dyspareunia: 3 } },
  };
  const out = globalThis.__applyDecoyStrip(false, days);
  assert.deepEqual(out['2026-05-01'].symptoms, ['dyspareunia'], 'the strip must only apply in decoy mode');
  assert.deepEqual(out['2026-05-01'].sympLevels, { dyspareunia: 3 });
});

test('decoy strip: a day with no symptom arrays at all does not throw', () => {
  const out = globalThis.__applyDecoyStrip(true, { '2026-05-01': { flow: 'light' } });
  assert.deepEqual(out['2026-05-01'], { flow: 'light' });
});

// pregnancyHistory (added 2026-09-24) reaches analyze() ONLY through its decoy-emptied display copy.
// analyze()'s recentPregnancyEnd drives Calendar's «بعد از تمام شدن بارداری» card, so feeding it
// the raw archive would put that card in front of whoever is holding the phone under decoy.
// Source-reading on purpose: the claim is about which variable App.jsx wires in.
test('decoy: analyze() is fed displayPregnancyHistory, never the raw pregnancyHistory', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  const call = src.match(/const a=useMemo\(\(\)=>analyze\(([^)]*)\)/);
  assert.ok(call, 'the analyze() memo in App.jsx should be findable');
  const args = call[1].split(',').map(s => s.trim());
  // Positional, not "the last argument": `intents` became the 11th on 2026-10-08.
  assert.equal(args[9], 'displayPregnancyHistory');
  assert.match(src, /displayPregnancyHistory = useMemo\(\(\) => applyArchiveDecoy\(isDecoy, pregnancyHistory\)/);
});

// intents (added 2026-10-08) reach analyze() only from displayProfile. The `avoid` tick keeps an
// unconfirmed fertile window open and dashed; read from the raw profile, that dashed tail would tell
// whoever is holding the phone under decoy that she ticked «شناختن روزهای پرخطر بارداری برام مهمه».
test('decoy: analyze() is fed intents from displayProfile, never the raw profile', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  const call = src.match(/const a=useMemo\(\(\)=>analyze\(([^)]*)\)/);
  assert.ok(call, 'the analyze() memo in App.jsx should be findable');
  assert.equal(call[1].split(',').map(s => s.trim())[10], 'intents');
  assert.match(src, /const intents = displayProfile\?\.intents \?\? null;/);
});

// onSetGoal (added 2026-09-24) writes profile.conceiveSince alongside a tracking-goal change. Under
// decoy the profile on screen is DECOY_PROFILE, so a writer built from it would overwrite her real
// profile. Pin that App's writer reads the RAW profile, skips the profile write under decoy, and is
// what BOTH goal controls (Data tab and «پروفایل من») actually call.
test('decoy: tracking-goal changes go through onSetGoal, which never writes a profile under decoy', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  const body = app.slice(app.indexOf('const onSetGoal=useCallback'), app.indexOf('const toggleDay=useCallback'));
  assert.match(body, /savedStateRef\.current/);
  assert.match(body, /if\(!decoyRef\.current\)\{ const prof=withConceiveSince\(cur\.profile/);
  // The Data tab no longer changes the goal at all (2026-09-25): importing a backup with BBT used to
  // switch «شناخت بدن» to «بارداری» silently; it now tells her instead. So it gets no setter.
  assert.doesNotMatch(app, /setGoal=\{/, 'the Data tab must not be handed a goal setter');
  assert.match(app, /onSetGoal=\{onSetGoal\}/, '«پروفایل من» goal control');
  const ps = fs.readFileSync(path.join(__dirname, '..', 'src', 'ProfileSettings.jsx'), 'utf8');
  assert.match(ps, /if \(onSetGoal\) onSetGoal\(g\)/);
});

// «پروفایل من» under decoy (fixed 2026-09-24): it got displayProfile but the RAW pregnancy and
// delivery dates, so its «بارداری و پس از زایمان» row announced a recorded pregnancy and opened to a
// ticked «باردارم», its date, and the «بارداری‌ام تمام شد» button. Pin the blanking at the call site.
test('decoy: ProfileSettings receives blanked pregnancy/postpartum dates under decoy', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  const tag = src.slice(src.indexOf('<ProfileSettings'), src.indexOf('/>', src.indexOf('<ProfileSettings')));
  assert.match(tag, /pregnantSince=\{isDecoy\?null:pregnantSince\}/);
  assert.match(tag, /postpartumSince=\{isDecoy\?null:postpartumSince\}/);
  assert.match(tag, /postpartumBreastfeeding=\{isDecoy\?false:postpartumBreastfeeding\}/);
  assert.match(tag, /perimenopauseFlag=\{isDecoy\?false:perimenopauseFlag\}/, 'the MRS row is gated on this flag and says «یائسگی»');
});

// The goal and the contraception record reach the engine, the day editor, «پروفایل من» and the
// export through display copies (2026-10-14). The behavioural half is ui-smoke's notification-centre
// vector; this pins the call sites a behavioural test of the bell cannot see.
test('decoy: goal and contraception go through display copies at every consumer', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  assert.match(src, /const displayTrackingGoal = isDecoy \? 'track' : trackingGoal;/);
  assert.match(src, /const displayContraception = isDecoy \? null : contraception;/);
  assert.match(src, /analyze\(displayDays, displayTrackingGoal,/);
  assert.match(src, /const displayPerimenopauseFlag = isDecoy \? false : perimenopauseFlag;/);
  assert.match(src, /analyze\(displayDays, displayTrackingGoal, cycleStage, displayPerimenopauseFlag,/, 'the hot-flash card says «پیرایائسگی» off this flag');
  assert.match(src, /contraceptionEvents=useMemo\(\(\)=>isDecoy\?\{emergencyContraception:null,missedDose:null\}/);
  assert.match(src, /\.\.\.\(displayContraception\|\|\{\}\),history:displayContraceptionHistory/);
  assert.match(src, /notifItemsForToday\(notifAnalysis,/);
  assert.doesNotMatch(src, /trackingGoal=\{trackingGoal\}/, 'no consumer gets the raw goal');
  assert.doesNotMatch(src, /contraception=\{contraception\}/, 'no consumer gets the raw method');
  const tag = src.slice(src.indexOf('<DataTab'), src.indexOf('/>', src.indexOf('<DataTab')));
  for (const re of [/emergencyContraception=\{isDecoy\?null:emergencyContraception\}/, /missedContraceptionDose=\{isDecoy\?null:missedContraceptionDose\}/,
    /pregnantSince=\{isDecoy\?null:pregnantSince\}/, /postpartumSince=\{isDecoy\?null:postpartumSince\}/]) assert.match(tag, re, 'export payload: ' + re);
});

// A decoy export carries empty tests/visitRecords; the attachments map is keyed by THEIR files, so
// it must be empty too, or her lab PDFs and photos ride along in the backup (2026-10-14).
test('decoy: the export reads no attachments under decoy', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'tabs', 'DataTab.jsx'), 'utf8');
  assert.equal(src.split('isDecoy?{}:await loadAttachmentsForExport()').length - 1, 2, 'plaintext and encrypted export');
  assert.equal(src.split('await loadAttachmentsForExport()').length - 1, 2, 'no unguarded read');
});

// ── top-level hidden fields edited under decoy (2026-11-14) ──────────────────────────────────────
// The day editor shows the note field, the sex row and the DRSP card under decoy, each empty. Typing
// a note replaced her stored note, and one DRSP tap replaced the day's whole DRSP record (reproduced
// in Chromium on the real build). What the decoy view cannot see, it cannot replace.
test('decoy edit: a note typed under decoy does not replace the stored note', () => {
  const stored = { flow: 'light', notes: 'SECRET NOTE' };
  const safe = preserve(true, stored, { notes: 'hi' });
  assert.equal('notes' in safe, false, 'the patch must not carry notes over a stored note');
  assert.equal({ ...stored, ...safe }.notes, 'SECRET NOTE');
});

test('decoy edit: a DRSP rating or a sex answer under decoy does not replace the stored record', () => {
  const stored = { drsp: { 1: 5, 2: 4, 10: 2 }, sex: { happened: true, protected: false } };
  const merged = { ...stored, ...preserve(true, stored, { drsp: { 1: 1 }, sex: { happened: false, protected: null } }) };
  assert.deepEqual(merged.drsp, { 1: 5, 2: 4, 10: 2 });
  assert.deepEqual(merged.sex, { happened: true, protected: false });
});

test('decoy edit: where the stored day holds none, the decoy edit goes through (control)', () => {
  const patch = { notes: 'hi', drsp: { 1: 2 } };
  assert.deepEqual(preserve(true, { flow: 'light' }, patch), patch);
  assert.deepEqual(preserve(true, { notes: '', drsp: {} }, patch), patch, 'an empty stored value hides nothing');
  assert.equal(preserve(false, { notes: 'SECRET NOTE' }, patch), patch, 'outside decoy nothing changes');
});
