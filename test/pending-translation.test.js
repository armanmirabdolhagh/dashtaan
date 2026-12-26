// Guards the guard. test/pending-translation.cjs exempts keys from the six "every Persian key has
// an X value" checks in i18n.test.js, so without this file it would rot exactly the way the MRS
// exemption in engine-locale-free.test.js rotted: written as temporary, still there thirteen
// months later, quietly holding 27 Persian strings inside a file whose contract forbade them.
//
// Two properties, and the second is the one that makes the list temporary:
//   1. Every entry must still be a real Persian key (a rename leaves a dead exemption behind).
//   2. An entry that HAS been translated everywhere must be deleted. Translating a key and leaving
//      it listed would silently re-exempt it if it were ever un-translated again.
//
// Negative controls run 2026-09-13, both confirmed failing before this file was committed:
//   - adding 'not.a.real.key' to the list                        -> test 1 fails
//   - giving every bundle a value for mrsScale.v0.label          -> test 2 fails
const test = require('node:test');
const assert = require('node:assert/strict');
const PENDING = require('./pending-translation.cjs');

const BUNDLES = [['ar', 'MESSAGES_AR'], ['ur', 'MESSAGES_UR'], ['ps', 'MESSAGES_PS'],
                 ['en', 'MESSAGES_EN'], ['es', 'MESSAGES_ES'], ['fr', 'MESSAGES_FR'], ['hy', 'MESSAGES_HY']];

const load = async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const others = {};
  for (const [code, exp] of BUNDLES) others[code] = (await import(`../src/messages.${code}.js`))[exp];
  return { fa, others };
};

test('pending-translation: every listed key is still a real Persian key', async () => {
  const { fa } = await load();
  const stale = PENDING.filter(k => !Object.hasOwn(fa, k));
  assert.deepEqual(stale, [],
    'these keys are exempted from the per-locale coverage guards but no longer exist in ' +
    'messages.fa.js — they were renamed or deleted and the exemption was left behind:\n' + stale.join('\n'));
});

test('pending-translation: a key translated everywhere must be REMOVED from the list', async () => {
  const { others } = await load();
  const done = PENDING.filter(k => BUNDLES.every(([code]) => Object.hasOwn(others[code], k)));
  assert.deepEqual(done, [],
    'these keys now have a value in all six bundles, so the exemption is doing nothing except ' +
    'waiting to hide the next gap. Delete them from test/pending-translation.cjs:\n' + done.join('\n'));
});

test('pending-translation: the list has no duplicates', () => {
  assert.equal(new Set(PENDING).size, PENDING.length, 'duplicate entries in pending-translation.cjs');
});
