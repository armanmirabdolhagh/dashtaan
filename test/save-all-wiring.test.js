// Structural guard for App.jsx's saveAll() (added 2026-08-16 after the third instance of the same
// bug). Persisting one field in App.jsx means editing FIVE separate places in this function, and
// missing any one of them fails silently in a different, confusing way:
//
//   1. the destructured parameter        omit -> the field is ignored outright
//   2. the `cur`-fallback chain          omit -> ReferenceError, or a stale value overwrites
//   3. the savedStateRef write           omit -> a later saveAll() for a DIFFERENT field clobbers
//                                                this one back to undefined (App.jsx's own comment
//                                                at ~line 188 records this happening to
//                                                contraceptionHistory)
//   4. the setState call                 omit -> IT SAVES CORRECTLY AND THE UI NEVER UPDATES until
//                                                the next app load. This is the nastiest of the
//                                                five, and it is the one that shipped: `profile`
//                                                had 1,2,3,5 and not 4, so the «مرحلهٔ زندگی»
//                                                dropdown snapped back to its old value on every
//                                                change while storage was perfectly correct.
//   5. the store.set payload             omit -> nothing survives a reload
//
// Every test in this repo that touched profile writes probed `store.get()` — storage, not rendered
// state — so all of them passed while the app was visibly broken. That blind spot is the reason
// this file reads the source instead: it checks the WIRING, which no behavioural test was watching.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');

// The whole saveAll body, from its declaration to its dependency array.
const bodyMatch = SRC.match(/const saveAll=useCallback\(async\(\{([\s\S]*?)\}\)=>\{([\s\S]*?)\n  \},\[/);
assert.ok(bodyMatch, 'could not locate saveAll in App.jsx — if it was refactored, update this guard');
const [, paramSrc, body] = bodyMatch;

// `{days:nd, theme:nt, ...}` -> [['days','nd'], ['theme','nt'], ...]
const FIELDS = [...paramSrc.matchAll(/([A-Za-z_][\w]*)\s*:\s*([A-Za-z_][\w]*)/g)].map(m => [m[1], m[2]]);

// The render-scope ref line, which is a separate statement outside saveAll.
const refLine = SRC.match(/savedStateRef\.current=\{days,[^}]*\}/);
assert.ok(refLine, 'could not locate the render-scope savedStateRef.current assignment');

// `field:` preceded by a brace, comma or whitespace. The whitespace case matters: several of these
// object literals are multi-line, so the first key on a continuation line follows a newline+indent
// rather than a comma. Requiring the colon keeps `profile` from matching `profileName`.
const hasKey = (src, field) => new RegExp(`[\\s{,]${field}\\s*:`).test(src);
// The render-scope line uses shorthand (`{days,theme,...}`), not `key:value`.
const hasShorthand = (src, field) => new RegExp(`[{,]${field}[,}]`).test(src);

test('saveAll: the guard itself is alive — it found a plausible field list', () => {
  // Without this, a refactor that broke the regexes would make every assertion below vacuously pass.
  assert.ok(FIELDS.length > 20, `expected >20 destructured fields, found ${FIELDS.length}`);
  assert.ok(FIELDS.some(([f]) => f === 'profile'), 'profile should be one of them');
  assert.ok(FIELDS.some(([f]) => f === 'days'), 'days should be one of them');
});

test('saveAll: every destructured field has a setState call — the omission that breaks the UI while storage stays correct', () => {
  const missing = FIELDS.filter(([, alias]) =>
    !new RegExp(`if\\(${alias}(!==undefined|!=null)\\)set`).test(body));
  assert.deepEqual(missing.map(([f]) => f), [],
    'these fields save to storage but never reach React state, so the UI silently ignores the change until reload');
});

test('saveAll: every destructured field is written back to savedStateRef, in BOTH places', () => {
  // The render-scope line rebuilds the whole ref object from scratch every render (it is not a
  // merge), so a field absent there resets to undefined after any render — and the next saveAll for
  // an unrelated field then writes that undefined over the real value.
  const missingRender = FIELDS.filter(([f]) => !hasShorthand(refLine[0], f));
  assert.deepEqual(missingRender.map(([f]) => f), [], 'missing from the render-scope savedStateRef.current line');

  const refWrite = body.match(/savedStateRef\.current=\{days:D,[^}]*\}/);
  assert.ok(refWrite, "could not locate saveAll's own savedStateRef write");
  const missingWrite = FIELDS.filter(([f]) => !hasKey(refWrite[0], f));
  assert.deepEqual(missingWrite.map(([f]) => f), [], "missing from saveAll's own savedStateRef write");
});

test('saveAll: every destructured field is in the store.set payload, or it does not survive a reload', () => {
  const setCall = body.match(/await store\.set\(\{[^;]*?\}\)/);
  assert.ok(setCall, 'could not locate the store.set call');
  const missing = FIELDS.filter(([f]) => !hasKey(setCall[0], f));
  assert.deepEqual(missing.map(([f]) => f), [], 'these fields are never persisted');
});

test('wipeAll: every destructured field is reset, or "delete all my data" leaves it behind', () => {
  // Under this app's threat model a survivor here is a security failure, not a cosmetic one — see
  // the storage-durability section of AGENTS.md. `keep` is the explicit allowlist of things that
  // are meant to survive (theme, calendar system), so those are excluded rather than flagged.
  const fresh = SRC.match(/const fresh=\{[\s\S]*?\.\.\.keep\};/);
  assert.ok(fresh, 'could not locate wipeAll\'s `fresh` object');
  const keep = SRC.match(/const keep=\{([^}]*)\}/);
  const kept = [...keep[1].matchAll(/(\w+):savedStateRef/g)].map(m => m[1]);
  const exempt = new Set([...kept,
    // Not user data and not reset by design: `lock` IS in fresh, `days` IS in fresh; anything left
    // out here would be a real finding, so this list is deliberately tiny.
  ]);
  const missing = FIELDS.filter(([f]) => !exempt.has(f) && !hasKey(fresh[0], f));
  assert.deepEqual(missing.map(([f]) => f), [],
    'these survive a full data wipe — under this app\'s coercion threat model that is a security failure');
});

test('wipeAll: every reset field\'s React setter runs too, or the wiped value stays ON SCREEN', () => {
  // Added 2026-12-16. The `fresh` vector above checks STORAGE: a field left out of the setter run
  // is wiped from disk and from savedStateRef, yet React keeps rendering the old value until the
  // next load — and the next saveAll for that field writes it straight back from the screen's
  // state. The setter for each field is read from saveAll itself (`if(alias!==undefined)setX(`),
  // so a renamed setter is followed, not guessed. Found when a hand check showed that deleting
  // `setScreeningResults([])` from wipeAll passed every vector in this file.
  const wipe = SRC.match(/const wipeAll=useCallback\(async\(\)=>\{([\s\S]*?)await store\.waitForPendingWrites\(\)/);
  assert.ok(wipe, 'could not locate wipeAll\'s setter run (it ends at store.waitForPendingWrites)');
  const keep = SRC.match(/const keep=\{([^}]*)\}/);
  const kept = new Set([...keep[1].matchAll(/(\w+):savedStateRef/g)].map(m => m[1]));
  const setterOf = alias => (body.match(new RegExp(`if\\(${alias}(?:!==undefined|!=null)\\)(set\\w+)\\(`)) || [])[1];
  const pairs = FIELDS.filter(([f]) => !kept.has(f)).map(([f, alias]) => [f, setterOf(alias)]);
  // Guard on the guard: every field resolved to a setter, and the run is non-trivial.
  assert.deepEqual(pairs.filter(([, s]) => !s).map(([f]) => f), [], 'could not read a setter from saveAll for these');
  assert.ok(pairs.length > 20, `expected >20 reset fields, found ${pairs.length}`);
  const missing = pairs.filter(([, s]) => !new RegExp(`[;{\\s]${s}\\(`).test(wipe[1]));
  assert.deepEqual(missing.map(([f, s]) => `${f} (${s})`), [],
    'wiped from storage but never reset in React state: the old value stays on screen and the next save restores it');
});
