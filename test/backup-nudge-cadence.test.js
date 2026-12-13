// Guard: the backup-nudge push is paced — day 0, 3 and 7 of an episode, then weekly — instead of
// firing every day with no end (a deliberate product decision, 2026-09-25).
//
// Before: for a user who had logged anything and never exported, the real notifEngine.check()
// fired `backup_nudge` on 90 of 90 simulated days. The vectors below drive that same function, not
// a re-implementation, so they measure what she would actually receive.
//
// Negative controls (each verified to fail when applied):
//   - check() firing on `needsNudge` alone again (bypassing backupNudgeStep) -> "90 days" fails
//   - dropping the weekly branch in backupNudgeStep                           -> "90 days" fails
//   - keying the episode on a constant instead of lastExport                  -> "export ends it" fails

// The simulations below are written in Tehran wall-clock time ("11:30 Tehran", "9–21"); pin it so
// the vectors mean the same on a UTC CI runner as on a developer's Mac. node --test runs each file in its
// own process, so this cannot leak into other files.
process.env.TZ = 'Asia/Tehran';
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let M;
test('load notifications.js', async () => {
  const entry = `
    import { notifEngine, backupNudgeStep, BACKUP_NUDGE_SEND_DAYS, BACKUP_NUDGE_REPEAT_EVERY_DAYS } from '../src/notifications.js';
    import { setToday } from '../src/engine.js';
    import { store, _resetForTests } from '../src/storage.js';
    globalThis.__bn = { notifEngine, backupNudgeStep, BACKUP_NUDGE_SEND_DAYS, BACKUP_NUDGE_REPEAT_EVERY_DAYS, setToday, store, _resetForTests };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__bn;
  assert.equal(typeof M.backupNudgeStep, 'function', 'backupNudgeStep must be exported');
});

const SETTINGS = { period: false, pms: false, ovulation: false, dailyLog: false, doctorVisit: false,
  backupNudge: true, dailyQuote: false, hideContent: true, staleAppWarning: false };
const DAYS = { '2026-01-02': { flow: 'medium' } };
const DAY_MS = 86400000;

// Runs the real check() once per simulated day at 11:30 Tehran; returns the day offsets that fired.
async function simulate({ startUtc, days, lastExportFor }) {
  M._resetForTests();               // each scenario starts from an empty store (no cadence state)
  const RealDate = Date;
  const firedDays = [];
  const realFire = M.notifEngine.fire;
  let firedToday = false;
  M.notifEngine.fire = async (id) => { if (id === 'backup_nudge') firedToday = true; };
  try {
    for (let d = 0; d < days; d++) {
      const now = startUtc + d * DAY_MS;
      global.Date = class extends RealDate {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
      };
      M.setToday(new RealDate(now).toISOString().slice(0, 10));
      firedToday = false;
      await M.notifEngine.check({ hasData: true }, DAYS, SETTINGS, [], lastExportFor(d, now), null);
      if (firedToday) firedDays.push(d);
    }
  } finally {
    global.Date = RealDate;
    M.notifEngine.fire = realFire;
  }
  return firedDays;
}

const START = Date.UTC(2026, 0, 3, 8, 0);

test('never exported, 90 days: fires on day 0, 3, 7, then every 7th day — not daily', async () => {
  const fired = await simulate({ startUtc: START, days: 90, lastExportFor: () => null });
  const expected = [0, 3, 7];
  for (let day = 14; day < 90; day += 7) expected.push(day);
  assert.deepEqual(fired, expected);
});

test('an export ends the episode; when it goes stale again the cadence restarts at day 0', async () => {
  // Episode 1 runs for 10 days with no export, then she exports on day 10. The nudge is silent
  // while the backup is fresh (< 60 days old) and re-arms from day 0 once it goes stale.
  const exportedAt = START + 10 * DAY_MS;
  const fired = await simulate({ startUtc: START, days: 90, lastExportFor: (d) => (d < 10 ? null : exportedAt) });
  // Days 0, 3, 7 from episode 1; then silence until the export is 60 days old (day 70), then day 70, 73, 77, 84.
  assert.deepEqual(fired, [0, 3, 7, 70, 73, 77, 84]);
});

test('backupNudgeStep: a date in the past of the stored anchor re-anchors instead of firing daily', () => {
  const state = { key: 'never', firstSeen: '2026-05-10' };
  const next = M.backupNudgeStep(state, null, '2026-05-01');
  assert.equal(next.fire, false);
  assert.equal(next.write, true);
  assert.equal(next.state.firstSeen, '2026-05-01');
});
