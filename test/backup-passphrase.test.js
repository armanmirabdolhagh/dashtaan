// Encrypted-backup passphrase strength (added 2026-09-06, index task 23).
//
// This rule gates the ONE artifact that leaves the device — a complete cycle history for a real
// person, in a threat model where its contents could be used against her, sitting in Telegram or a
// cloud drive indefinitely. The old rule was `length < 6`, no complexity.
//
// Measured (research pass 10 of 2026-09-04), at a conservative ×1000 GPU estimate over the
// app's own 600k PBKDF2 iterations: a 6-digit passphrase falls in about **29 seconds**.
//
// THE POINT OF THESE VECTORS is the second rule, not the first. Length alone would not have fixed
// this: 6 digits and 6 alphanumeric are the SAME LENGTH and four orders of magnitude apart, and a
// user primed by this app's own 4-digit PIN lock types digits. So the all-digit rejection is what
// closes the realistic weak case, and it has to understand Persian and Arabic-Indic digits, which a
// Latin-only /^\d+$/ would wave straight through.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { after } = require('node:test');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

// DataTab.jsx is JSX and pulls in the whole component tree, so bundle it and lift the one pure
// exported predicate — same technique decoy-strip.test.js uses for applyDecoyStrip.
let problem;
test('load backupPassphraseProblem from DataTab.jsx', async () => {
  const entry = `
    import { backupPassphraseProblem } from '../src/tabs/DataTab.jsx';
    globalThis.__bpp = backupPassphraseProblem;
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  problem = globalThis.__bpp;
  assert.equal(typeof problem, 'function');
});

test('backup passphrase: the old 6-character minimum is now rejected', () => {
  // The exact string the previous rule accepted, and the one that falls in ~29 seconds.
  assert.equal(problem('123456'), 'dataTab.encrypted.pingShort');
  assert.equal(problem('abcdef'), 'dataTab.encrypted.pingShort');
  assert.equal(problem('a'.repeat(9)), 'dataTab.encrypted.pingShort', '9 is still short');
});

test('backup passphrase: an ALL-DIGIT string is rejected at any length', () => {
  // The rule that actually does the work. Ten digits clears the length bar and is still only 10^10
  // — about eight days at the same ×1000 estimate — so length alone would have shipped a passphrase
  // that looks compliant and is not.
  assert.equal(problem('1234567890'), 'dataTab.encrypted.pingAllDigits', '10 Latin digits: long enough, wrong keyspace');
  assert.equal(problem('12345678901234'), 'dataTab.encrypted.pingAllDigits', 'still true at 14');
});

test('backup passphrase: Persian and Arabic-Indic digits count as digits', () => {
  // A Persian-speaking user typing on a Persian keypad produces ۱۲۳۴۵۶۷۸۹۰ — the identical 10-digit
  // keyspace. A Latin-only /^\d+$/ returns false here and would accept it. This is the vector that
  // makes the rule true for the app's actual users rather than only for an English one.
  assert.equal(problem('۱۲۳۴۵۶۷۸۹۰'), 'dataTab.encrypted.pingAllDigits', 'Persian (U+06F0–U+06F9)');
  assert.equal(problem('١٢٣٤٥٦٧٨٩٠'), 'dataTab.encrypted.pingAllDigits', 'Arabic-Indic (U+0660–U+0669)');
  // Mixed scripts are still all digits — no keyspace is gained by switching keypad mid-passphrase.
  assert.equal(problem('12345۶۷۸۹۰'), 'dataTab.encrypted.pingAllDigits', 'mixed digit scripts');
});

test('backup passphrase: a real passphrase is accepted', () => {
  assert.equal(problem('correcthorse'), null);
  assert.equal(problem('1234567890a'), null, 'one letter is enough to leave the digit-only keyspace');
  assert.equal(problem('رمزعبورمن۱۲۳'), null, 'Persian letters plus digits');
  assert.equal(problem('a'.repeat(10)), null, 'exactly at the minimum');
});

test('backup passphrase: non-strings and empties fail closed, never throw', () => {
  // `prompt()` returns null on cancel and '' on an empty OK. Neither may reach encryptBackup, and
  // neither may throw — this runs inside a click handler with no error boundary of its own.
  for (const v of [null, undefined, '', 0, {}, []]) {
    assert.equal(problem(v), 'dataTab.encrypted.pingShort', `${JSON.stringify(v)} must be rejected`);
  }
});

test('backup passphrase: RESTORE is not subject to the minimum', () => {
  // Read the source, because this is an absence and absence is what a future "consistency" edit
  // breaks. A backup encrypted last year with a 6-character passphrase must still decrypt — putting
  // the new rule on the restore path would permanently lock her out of her own file, which is a
  // worse outcome than the weak passphrase this task exists to prevent going forward.
  //
  // ⚠️ REWRITTEN 2026-09-07, and the reason is worth more than the vector. This used to anchor on
  // `promptRestorePassphrase` — the KEY of the native prompt() that asked for it. That pinned the
  // MECHANISM, not the property: when the prompt was replaced by the masked dialog (the threat-model
  // fix the prompt's own comment had been asking for), this failed with "the restore prompt must
  // still exist", i.e. it demanded the return of the very thing that needed removing. A guard that
  // names an implementation blocks the fix to that implementation. It now anchors on the branch that
  // actually carries the decision.
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'DataTab.jsx'), 'utf8');

  // The whole rule lives in one guarded block inside PassphraseDialog: strength is consulted only
  // when `isExport`. Assert that the ONLY call to the validator sits under that gate.
  const calls = [...src.matchAll(/backupPassphraseProblem\s*\(/g)].map(m => m.index);
  const defIdx = src.indexOf('export function backupPassphraseProblem');
  const uses = calls.filter(i => i !== src.indexOf('backupPassphraseProblem', defIdx));
  assert.equal(uses.length, 1, 'expected exactly one call site for the strength rule, got ' + uses.length);
  const before = src.slice(Math.max(0, uses[0] - 400), uses[0]);
  assert.ok(/if\s*\(\s*isExport\s*\)/.test(before),
    'the strength check must sit inside the isExport branch — old backups with weak passphrases must still open');

  // And the restore path must reach `decryptBackup` without passing through it at all.
  // Re-anchored 2026-09-25, when the restore became ONE function (`restoreEncrypted`) shared by both
  // restore buttons: the passphrase dialog's restore submit must call it, and it must not validate.
  const restoreIdx = src.indexOf("mode:'restore'");
  assert.ok(restoreIdx > 0, 'the restore flow must exist');
  assert.ok(/mode:'restore',onSubmit:[^\n]*restoreEncrypted\(/.test(src.slice(restoreIdx, restoreIdx + 200)),
    'the restore dialog must hand the passphrase to restoreEncrypted');
  const fnStart = src.indexOf('const restoreEncrypted=');
  const restoreBlock = src.slice(fnStart, src.indexOf('const askPassphraseThenRestore=', fnStart));
  assert.ok(fnStart > 0 && restoreBlock.includes('decryptBackup'), 'sanity: this should be the restore block');
  assert.ok(!restoreBlock.includes('backupPassphraseProblem'),
    'the restore path must NOT validate strength — old backups with weak passphrases must still open');
});
