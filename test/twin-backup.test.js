// The 'twin' IndexedDB key was in NEITHER export payload and NEITHER import path.
//
// Section 6 introduced a new persisted store — up to 90 entries each of actionHistory
// and supplementHistory, plus a physiologicalProfile — and nothing carried it
// through a backup. Restoring on a new phone silently dropped all of it and the twin started from
// zero, with no warning and nothing on screen to say so. This is the same failure class as
// enabledTabs (2026-09-12) and the six profile fields before it (2026-08-06); it keeps recurring
// because a new store is easy to add and the backup payload is somewhere else entirely.
//
// Two payloads (plaintext v2, encrypted v3), and — since 2026-09-25 — ONE import path: the
// encrypted restore (restoreEncrypted) decrypts and then calls applyImport(…,'replace'), so the
// twin restore lives in exactly one place. Until then the encrypted path was a hand-copied second
// pipeline, and these vectors demanded a twin restore in each. They now pin the delegation
// instead: if restoreEncrypted ever stops routing through applyImport, the encrypted twin restore
// is gone again and the vector below fails.
//
// DataTab.jsx needs esbuild + jsx to execute, so the wiring vectors read the source. The
// sanitizer, which is what actually decides whether a restored payload is safe to trust, is
// exercised for real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DATATAB = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'DataTab.jsx'), 'utf8');

test('control: DataTab.jsx loaded and still contains both payload builders', () => {
  // Without this, every source vector below would pass by finding nothing in an empty string.
  assert.ok(DATATAB.length > 5000, 'DataTab.jsx did not load — the vectors below are inert');
  assert.equal((DATATAB.match(/app:'dashtan'/g) || []).length, 2,
    'expected exactly two export payload builders (plaintext v2 and encrypted v3); the count changed, so these vectors need rewriting rather than deleting');
});

test('both export payloads carry twin state', () => {
  const plaintext = DATATAB.match(/v:2,exported:[^}]*?\{?[^\n]*/)[0];
  const encrypted = DATATAB.match(/v:3,encrypted:true,exported:[^\n]*/)[0];
  assert.match(plaintext, /\btwin\b/, 'the plaintext v2 payload does not carry twin state — a restore drops the habit history');
  assert.match(encrypted, /\btwin\b/, 'the encrypted v3 payload does not carry twin state — a restore drops the habit history');
});

// The body of `const <name>=` up to the next top-level `const ` declaration in the component.
function bodyOf(name, nextName) {
  const start = DATATAB.indexOf(`const ${name}=`);
  const end = DATATAB.indexOf(`const ${nextName}=`, start);
  assert.ok(start >= 0 && end > start, `could not find ${name} followed by ${nextName} in DataTab.jsx — rewrite this slice, do not delete the vector`);
  return DATATAB.slice(start, end);
}

test('both import paths restore twin state — the encrypted one by delegating to applyImport', () => {
  const restores = DATATAB.match(/setTwinState\(sanitizeTwinState\([^)]*\)\)/g) || [];
  assert.equal(restores.length, 1, `expected ONE twin restore (inside applyImport), found ${restores.length} — a second copy is the drift the 2026-09-25 merge removed`);
  assert.match(bodyOf('applyImport', 'restoreEncrypted'), /setTwinState\(sanitizeTwinState\(/, 'the twin restore is not inside applyImport');
  const encrypted = bodyOf('restoreEncrypted', 'askPassphraseThenRestore');
  assert.match(encrypted, /applyImport\(src,'replace'/, 'the encrypted restore no longer routes through applyImport(…,\'replace\') — it would drop twin state');
  // The v3 payload nests everything under `data`; the restore must hand applyImport that object.
  assert.match(encrypted, /const src=decrypted\.data\|\|decrypted;/, 'the encrypted restore no longer unwraps `data`, so applyImport would not see j.twin');
});

test('a twin restore is replace-only and never runs under decoy', () => {
  const lines = DATATAB.split('\n').filter(l => l.includes('setTwinState(sanitizeTwinState('));
  assert.equal(lines.length, 1);
  for (const line of lines) {
    assert.match(line, /isDecoy===false/,
      `a twin restore is not gated on isDecoy===false:\n  ${line.trim()}\nA coerced session must not be handed a habit history, and !isDecoy would let an undefined prop through.`);
  }
  // The encrypted path reaches this line only as a replace (asserted in the vector above).
  const applyImportLine = lines.find(l => l.includes('j.twin'));
  assert.match(applyImportLine, /mode==='replace'/,
    'the plaintext twin restore is not replace-only. There is no sane merge of two habit histories, and a merge that picked one would misreport the engagement every twin computation is derived from.');
});

test('the export read is decoy-gated, like days already is', () => {
  const reads = DATATAB.match(/applyTwinDecoy\([^)]*\)/g) || [];
  assert.equal(reads.length, 2, 'expected both export builders to read twin state through applyTwinDecoy');
  for (const r of reads) assert.match(r, /isDecoy/, `export reads twin state without the decoy gate: ${r}`);
});

test('sanitizeTwinState: a hostile payload cannot smuggle fields through a restore', async () => {
  const { sanitizeTwinState, defaultTwinState } = await import('../src/twin-storage.js');
  const clean = sanitizeTwinState({ actionHistory: [{ date: '2026-09-10', actions: [{ id: 'x', completed: true }] }], evil: 'payload' });
  assert.equal(clean.actionHistory.length, 1, 'a legitimate history did not survive the sanitizer');
  assert.ok(!('evil' in clean), 'the sanitizer passed an unknown key through from a restored file');
  // Garbage in, valid default out — a corrupt or truncated backup must not produce a twin state
  // the rest of the app then has to defend against.
  assert.deepEqual(sanitizeTwinState(null), defaultTwinState());
  assert.deepEqual(sanitizeTwinState('nonsense'), defaultTwinState());
});
