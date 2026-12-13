// The habit-nudge was the first notification in this app sourced from UNSTRIPPED data.
//
// Every other notification is decoy-safe by accident of its input: App.jsx's heartbeat passes
// notifEngine.check() `displayDays`, which applyDecoyStrip has already emptied, so a stripped day
// produces no alert. Section 6's habit-nudge read getTwinState() raw, with no isDecoy anywhere in
// the path, so a woman in decoy mode under coercion with the nudge opted in could receive a
// notification naming a pelvic-floor exercise or a cramp routine — on the lock screen, where the
// decoy view she is showing cannot help her. TwinTab already rendered a generic wellness card
// under decoy, which is what made this look handled when only the screen had been covered.
//
// Fixed 2026-09-21 with applyTwinDecoy, which gates the WHOLE twin state rather than the one
// consumer that existed on the day, so the next thing to read that key inherits the gate instead
// of having to remember it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { applyTwinDecoy, pickHabitNudgeCandidate } = require('../src/digital-twin.js');

// A history where one habit was completed and then repeatedly skipped, i.e. exactly the shape that
// PRODUCES a candidate. A fixture with no candidate would make every vector below pass for the
// wrong reason.
const HISTORY = [
  { date: '2026-09-10', actions: [{ id: 'pelvic_floor_quick_tap', completed: true }] },
  { date: '2026-09-11', actions: [{ id: 'pelvic_floor_quick_tap', completed: false }] },
  { date: '2026-09-12', actions: [{ id: 'pelvic_floor_quick_tap', completed: false }] },
  { date: '2026-09-13', actions: [{ id: 'pelvic_floor_quick_tap', completed: false }] },
];
const TWIN_STATE = { actionHistory: HISTORY, graceModeActive: false };

test('fixture guard: this history really does produce a nudge candidate', () => {
  // Without this, every suppression vector below would pass against a fixture that could never
  // have leaked anything in the first place.
  assert.ok(pickHabitNudgeCandidate(HISTORY), 'fixture produces no candidate — the vectors below prove nothing');
});

test('applyTwinDecoy: not in decoy, the state passes through untouched', () => {
  assert.equal(applyTwinDecoy(false, TWIN_STATE), TWIN_STATE);
  assert.ok(pickHabitNudgeCandidate(applyTwinDecoy(false, TWIN_STATE)?.actionHistory));
});

test('applyTwinDecoy: in decoy, there is no state and therefore no candidate', () => {
  assert.equal(applyTwinDecoy(true, TWIN_STATE), null);
  assert.equal(pickHabitNudgeCandidate(applyTwinDecoy(true, TWIN_STATE)?.actionHistory), null);
});

test('applyTwinDecoy: the gate fails CLOSED on anything that is not an explicit false', () => {
  // undefined is the case that actually happens: a ref read before it populates. The others are
  // the shapes a future refactor could hand it. A wrong `false` discloses a health habit under
  // coercion; a wrong `true` costs one missed reminder. The asymmetry is the whole design.
  for (const bad of [undefined, null, 0, '', 'false', NaN]) {
    assert.equal(applyTwinDecoy(bad, TWIN_STATE), null, `applyTwinDecoy(${String(bad)}) must suppress`);
  }
});

// A unit test of a function cannot detect that nothing calls it. The real consumer is App.jsx's
// notification heartbeat, which needs esbuild + jsdom to drive — so this reads the source instead,
// and anchors on the two properties that matter rather than on an exact line.
test('App.jsx: the heartbeat gates its twin read, and reads the ref not the captured value', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  const call = app.match(/applyTwinDecoy\([^)]*\)/);
  assert.ok(call, 'App.jsx never calls applyTwinDecoy — the twin key is being read raw again');
  assert.match(call[0], /decoyRef\.current/,
    'applyTwinDecoy is being passed something other than decoyRef.current. The heartbeat effect has ' +
    'stable deps, so a captured isDecoy holds the mount-time value — always false — forever.');
  assert.ok(!/getTwinState\(\)\s*;/.test(app),
    'App.jsx has a getTwinState() result that is not being passed through applyTwinDecoy');
});

test('control: the source anchor above still matches something', () => {
  // A source-reading guard decays silently when a refactor breaks its pattern — it then passes by
  // finding nothing. This asserts the file really was read and really does contain the call site.
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  assert.ok(app.length > 1000, 'App.jsx did not load — the path is wrong and the guard above is inert');
  assert.ok(app.includes('getTwinState'), 'App.jsx no longer reads the twin key at all; this guard needs rewriting, not deleting');
});

// ── Added 2026-09-21, when the partner surface was removed ────────────────────────────────────
// generatePartnerVibeCheck rendered a battery percentage and a household task for a PARTNER,
// computed from cycle phase alone — nothing she reported entered it. Deleted on two grounds: it
// encoded the stereotype this app exists to refuse, and under this app's own threat model it was
// a readout of her cycle built for someone else to look at. Decoy mode, the second PIN, Grace
// Mode and the no-guilt copy rule all exist because of that person.
//
// This guard exists because a partner-facing screen is the kind of feature that comes back as a
// "sharing" request without the threat model being re-read. It is not about the function name.
test('the Twin tab has no partner-facing surface', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  // Moved to src/DailyHabit.jsx 2026-09-22 with the habit engine. The gate got STRONGER in the
  // move: it now stops the twin key being READ under decoy, not merely rendered.
  const twinTab = fs.readFileSync(path.join(__dirname, '..', 'src', 'DailyHabit.jsx'), 'utf8');
  assert.ok(twinTab.length > 3000, 'control: DailyHabit.jsx did not load, so the assertion below is inert');
  // Comments stripped first: the file explains WHY the partner surface was removed, and a guard
  // that forbids documenting itself gets deleted by the next person who trips over it.
  const code = twinTab.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(code.includes('function DailyHabitCard'), 'control: comment stripping ate the code too');
  const hits = [...code.matchAll(/partner/gi)].map(m => m[0]);
  assert.deepEqual(hits, [],
    'the habit card mentions a partner again. If a partner-facing surface is being reintroduced, it ' +
    'must be built from what she explicitly chooses to share — never computed from her cycle ' +
    'phase behind her — and it needs the decoy gate and a threat-model review before it ships.');
});

test('no composite wellness score has come back', () => {
  // computeVitalityScore was deleted because 30% of its cycle-harmony term was how often she had
  // opened the app: an engagement metric presented as a health figure. The bar for any replacement
  // is a concrete answer to "what does she do differently at 61 rather than 74?".
  const twin = require('../src/digital-twin.js');
  const exported = Object.keys(twin);
  assert.ok(exported.length > 3, 'control: digital-twin.js exported almost nothing, so this proves little');
  const scores = exported.filter(n => /vitality|cognitiveCapacity|biomechanical|partnerVibe/i.test(n));
  assert.deepEqual(scores, [], `digital-twin.js exports a removed score again: ${scores.join(', ')}`);
});
