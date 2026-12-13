// Regression test for notifEngine.check's period_alert / pms_alert predictionPending guard
// (src/notifications.js). Found 2026-08-18 while auditing every notification type after the
// daily_log bug fix (see daily-log-reminder.test.js): feed.js's in-app periodAlert/pmsAlert have
// always excluded `a.predictionPending` (ovulation not yet confirmed, so nextStart is only a soft
// calendar guess), but the equivalent PUSH notifications in notifications.js never carried that
// same guard -- a drift between two independently hand-duplicated conditions.
//
// For period_alert (daysToNext === 1) this was unreachable until 2026-10-14, while engine.js floored
// predictionEarliest at today+2; the floor is now today, so pending + daysToNext===1 is real output
// and this guard is load-bearing. For
// pms_alert (daysToNext === a.pmsDays, and pmsDays is clamp(3,7,...) -- always >= 2) it IS
// reachable: a push could announce "you've entered PMS" off an unconfirmed calendar guess.
//
// notifEngine.check() doesn't call analyze() itself -- it takes the analysis object `a` as a
// plain argument -- so these tests feed it a synthetic `a` directly rather than trying to
// reproduce the exact engine.js state that would (or, for period_alert, structurally couldn't)
// produce predictionPending + the matching daysToNext.
const test = require('node:test');
const assert = require('node:assert/strict');
const { before: beforeAllPin, after: afterAllPin } = require('node:test');
const { pinLocalHour } = require('./pin-local-hour.cjs');
// Morning, so date-anchored alerts are past their earliest hour whatever time the suite runs.
let restoreHour;
beforeAllPin(() => { restoreHour = pinLocalHour(10); });
afterAllPin(() => restoreHour());
const esbuild = require('esbuild');

async function loadModule() {
  const entry = `
    import { notifEngine } from '../src/notifications.js';
    globalThis.__notif = { notifEngine };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__notif;
}

let notifEngine;
test('load notifications.js', async () => {
  ({ notifEngine } = await loadModule());
  assert.equal(typeof notifEngine.check, 'function');
});

// Spy on fire() so these tests observe exactly which ids check() attempted to fire, independent
// of storage.js/service-worker plumbing (fire()'s real body is a no-op in plain Node anyway, since
// neither `self.registration` nor `navigator.serviceWorker` exist there -- but overriding it keeps
// the test from depending on that incidental fact).
function withFireSpy(fn) {
  const fired = [];
  const real = notifEngine.fire;
  notifEngine.fire = async (id) => { fired.push(id); };
  return fn(fired).finally(() => { notifEngine.fire = real; });
}

const baseSettings = { period: true, pms: true, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false, dailyQuote: false, hideContent: false };

test('pms_alert: does NOT fire while predictionPending, even when daysToNext === pmsDays -- the actual bug', () =>
  withFireSpy(async (fired) => {
    const a = { predictionsSuspended: false, predictionPending: true, daysToNext: 5, pmsDays: 5, fertileStart: '2099-01-01' };
    await notifEngine.check(a, {}, baseSettings, [], null);
    assert.ok(!fired.includes('pms_alert'), 'pms_alert must not fire off an unconfirmed calendar guess');
  })
);

test('pms_alert: DOES fire once ovulation is confirmed (predictionPending false) with the same daysToNext/pmsDays -- fix is not overzealous', () =>
  withFireSpy(async (fired) => {
    const a = { predictionsSuspended: false, predictionPending: false, daysToNext: 5, pmsDays: 5, fertileStart: '2099-01-01' };
    await notifEngine.check(a, {}, baseSettings, [], null);
    assert.ok(fired.includes('pms_alert'), 'pms_alert must still fire normally once confirmed');
  })
);

test('period_alert: does NOT fire while predictionPending even if daysToNext === 1 -- defensive, matches feed.js', () =>
  withFireSpy(async (fired) => {
    const a = { predictionsSuspended: false, predictionPending: true, daysToNext: 1, pmsDays: 5, fertileStart: '2099-01-01' };
    await notifEngine.check(a, {}, baseSettings, [], null);
    assert.ok(!fired.includes('period_alert'), 'period_alert must not fire off an unconfirmed calendar guess');
  })
);

test('period_alert: DOES fire once confirmed with daysToNext === 1 -- fix is not overzealous', () =>
  withFireSpy(async (fired) => {
    const a = { predictionsSuspended: false, predictionPending: false, daysToNext: 1, pmsDays: 5, fertileStart: '2099-01-01' };
    await notifEngine.check(a, {}, baseSettings, [], null);
    assert.ok(fired.includes('period_alert'), 'period_alert must still fire normally once confirmed');
  })
);
