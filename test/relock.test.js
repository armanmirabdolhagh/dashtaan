// The 60-second re-lock (src/relock.js), 2026-11-12. Date.now() alone could be beaten by setting the
// phone's clock back; performance.now() alone may stop while an Android phone sleeps. Both, failing closed.
// Negative controls run 2026-11-12 (each fails this file): the rule reduced to the wall gap only (the old
// rule); the backwards-clock branch removed; App.jsx's handler back on `Date.now()-hiddenAt.current`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const load = () => import('../src/relock.js');
const at = (wall, mono) => ({ wall, mono });

test('relock: nothing recorded, nothing to do', async () => {
  const { shouldRelock } = await load();
  assert.equal(shouldRelock(null, at(9e12, 9e9)), false);
  assert.equal(shouldRelock(0, at(9e12, 9e9)), false);
});

test('relock: under a minute on both clocks stays open; over a minute on either locks', async () => {
  const { shouldRelock, RELOCK_HIDDEN_MS: M } = await load();
  const h = at(1_000_000, 5_000);
  assert.equal(shouldRelock(h, at(1_000_000 + M, 5_000 + M)), false);
  assert.equal(shouldRelock(h, at(1_000_000 + M + 1, 5_000 + 10)), true, 'wall clock over a minute (the old rule, kept)');
  assert.equal(shouldRelock(h, at(1_000_000 + 10, 5_000 + M + 1)), true, 'monotonic over a minute');
});

test('relock: a clock set back cannot keep the app open', async () => {
  const { shouldRelock, RELOCK_HIDDEN_MS: M } = await load();
  const h = at(1_000_000, 5_000);
  // Hidden for ten real minutes, wall clock set back to just after the hide: the old rule saw 30 s.
  assert.equal(shouldRelock(h, at(1_000_000 + 30_000, 5_000 + 10 * M)), true);
  // Set back to before the hide: the wall gap is negative, which never happens on its own.
  assert.equal(shouldRelock(h, at(1_000_000 - 3_600_000, 5_000 + 20)), true);
});

test('relock: App.jsx stamps both clocks and asks the shared rule', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  assert.match(src, /if\(document\.hidden\)\{ hiddenAt\.current=hideStamp\(\); \}/);
  assert.match(src, /lock\?\.enabled && shouldRelock\(hiddenAt\.current\)/);
  assert.doesNotMatch(src, /Date\.now\(\)\s*-\s*hiddenAt\.current/, 'the wall-clock-only comparison is back');
});
