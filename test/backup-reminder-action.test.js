// 🔴 THIS FILE PINS THE CLOCK, and it has to (2026-09-22).
//
// `generateAlertItems` takes `today` as an argument but reads the REAL wall clock for this one
// item: the backup nudge is gated on `new Date().getHours() >= 9`, a deliberate quiet-hours rule
// so the app does not open on a chore before nine in the morning. The original vector called the
// function with no control over that, so it passed from 09:00 to 23:59 local and FAILED from
// midnight to 08:59 — on the same commit, with nothing changed. Verified by running it twice
// minutes apart under different TZ values: `X` under UTC at 07:07, `.` under Asia/Tehran at 11:07.
//
// It had not been noticed because nobody had run the suite before 9am. That is the whole failure
// mode: a guard whose result depends on when you look is not a guard, and this repo's standing
// lesson is that such a thing decays silently.
//
// So the hour is now an input to the test rather than an accident of when it runs, and BOTH sides
// of the rule are asserted — the nudge appears after nine, and is absent before it. The quiet-hours
// rule is now documented by a vector instead of only by a magic number in feed.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

let generateAlertItems;
async function load() {
  if (generateAlertItems) return generateAlertItems;
  const entry = `
    import { generateAlertItems } from '../src/feed.js';
    globalThis.__generateAlertItems = generateAlertItems;
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  generateAlertItems = globalThis.__generateAlertItems;
  return generateAlertItems;
}

// Pin the wall clock to a given local hour for one call. Restores in a finally, so a failing
// assertion inside cannot leave a patched Date behind for every later vector in the run.
function atLocalHour(hour, fn) {
  const RealDate = globalThis.Date;
  const fixedMs = new RealDate(2026, 8, 12, hour, 30, 0).getTime();   // 2026-09-12, local
  // A plain function rather than `class PinnedDate extends Date`: a subclass constructor that
  // returns another object never calls super(), which is a real lint error rather than a nuisance
  // one. A constructor function returning an object legitimately overrides `this`, and delegating
  // the statics keeps anything else in the bundle that touches Date working.
  function PinnedDate(...args) {
    return args.length ? new RealDate(...args) : new RealDate(fixedMs);
  }
  PinnedDate.now = () => fixedMs;
  PinnedDate.parse = RealDate.parse;
  PinnedDate.UTC = RealDate.UTC;
  PinnedDate.prototype = RealDate.prototype;
  globalThis.Date = PinnedDate;
  try { return fn(); } finally { globalThis.Date = RealDate; }
}

const A = { hasData: true };
const DAYS = { '2026-08-01': { flow: 'medium' } };

test('control: the clock pin actually takes effect', () => {
  // Without this, a Date stub broken by a Node change would silently fall back to the real clock
  // and re-create exactly the time-dependent vector this file replaced.
  atLocalHour(11, () => assert.equal(new Date().getHours(), 11, 'the Date pin did not apply'));
  atLocalHour(3, () => assert.equal(new Date().getHours(), 3, 'the Date pin did not apply'));
  assert.notEqual(globalThis.Date.name, 'PinnedDate', 'the pin leaked out of atLocalHour');
});

test('backupNudgeAlert: after 9am, carries action openBackup and localized actionLabel', async () => {
  const gen = await load();
  // lastExport null is "never exported a backup at all" — a different, clearer message than a
  // day count, and the state a new user is in.
  const items = atLocalHour(11, () => gen(A, DAYS, '2026-09-12', false, 'jalali', null));
  const backupItem = items.find(it => it.id === 'backupNudgeAlert');
  assert.ok(backupItem, 'backupNudgeAlert must be generated when stale/never exported');
  assert.equal(backupItem.action, 'openBackup');
  assert.equal(backupItem.actionLabel, 'گرفتن پشتیبان');
});

test('backupNudgeAlert: before 9am it is withheld — the quiet-hours rule, asserted not assumed', async () => {
  const gen = await load();
  const items = atLocalHour(3, () => gen(A, DAYS, '2026-09-12', false, 'jalali', null));
  assert.equal(items.find(it => it.id === 'backupNudgeAlert'), undefined,
    'the backup nudge fired before 9am. The hour gate in feed.js is deliberate: the first thing ' +
    'the app says in the morning should not be a chore.');
});
