// Regression test for the daily-log reminder (src/notifications.js's 'daily_log' push,
// src/feed.js's 'dailyLogAlert' in-app card) and its shared basis, engine.js's hasLoggedDay().
//
// Bug (reported 2026-08-18): both call sites independently defined "logged today" as
// `days[today].flow != null`. flow is only ever set on bleeding days, but a symptothermal user
// (trackingGoal 'prevent'/'conceive') is expected to log BBT + mucus EVERY day regardless of
// period status — for her, the reminder claimed "you haven't logged anything today" every single
// non-period day, even on a day she'd already logged BBT and mucus that morning. Fixed by
// replacing both copies with a shared hasLoggedDay() that recognizes every field sanitizeEntry
// treats as real per-day data, not just flow.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');

const engine = loadEngine();

async function loadModules() {
  const entry = `
    import { notifEngine } from '../src/notifications.js';
    import { generateAlertItems } from '../src/feed.js';
    globalThis.__mods = { notifEngine, generateAlertItems };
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
  return globalThis.__mods;
}

// --- hasLoggedDay() unit coverage ---------------------------------------------------------

test('hasLoggedDay: no entry / empty entry is NOT logged', () => {
  assert.equal(engine.hasLoggedDay(null), false);
  assert.equal(engine.hasLoggedDay(undefined), false);
  assert.equal(engine.hasLoggedDay({}), false);
});

test('hasLoggedDay: sanitizeEntry-style empty containers (symptoms:[], notes:\'\') do NOT count as logged', () => {
  // sanitizeEntry keeps these keys even when empty (see its own comment) -- hasLoggedDay must not
  // be fooled by mere key presence, only by a genuinely non-empty value.
  assert.equal(engine.hasLoggedDay({ symptoms: [], pmsSymptoms: [], notes: '' }), false);
  assert.equal(engine.hasLoggedDay({ notes: '   ' }), false, 'whitespace-only notes is not a real log');
});

test('hasLoggedDay: flow alone is logged (the pre-fix definition, still valid)', () => {
  assert.equal(engine.hasLoggedDay({ flow: 'medium' }), true);
});

test('hasLoggedDay: BBT/mucus/LH alone are logged -- this is the actual regression', () => {
  assert.equal(engine.hasLoggedDay({ bbt: 36.5 }), true);
  assert.equal(engine.hasLoggedDay({ mucus: 'egg-white' }), true);
  assert.equal(engine.hasLoggedDay({ lh: 'positive' }), true);
});

test('hasLoggedDay: symptoms/pain/DRSP/PBAC/sex/notes/energy each independently count as logged', () => {
  assert.equal(engine.hasLoggedDay({ symptoms: ['cramp'] }), true);
  assert.equal(engine.hasLoggedDay({ pain: { side: 'left' } }), true);
  assert.equal(engine.hasLoggedDay({ drsp: { '1': 3 } }), true);
  assert.equal(engine.hasLoggedDay({ pbac: { pads: { light: 1, moderate: 0, soaked: 0 }, tampons: { light: 0, moderate: 0, soaked: 0 }, clots: { small: 0, large: 0 }, flooding: 0 } }), true);
  assert.equal(engine.hasLoggedDay({ sex: { happened: false, protected: null } }), true, 'an explicit "no" answer is still a logged answer');
  assert.equal(engine.hasLoggedDay({ notes: 'felt tired' }), true);
  assert.equal(engine.hasLoggedDay({ energy: 3 }), true);
});

// --- End-to-end: the reminder itself must not misfire for a BBT/mucus-only day -------------

let M;
test('load notifications.js + feed.js', async () => {
  M = await loadModules();
  assert.equal(typeof M.notifEngine.check, 'function');
  assert.equal(typeof M.generateAlertItems, 'function');
});

test('feed.js dailyLogAlert: does NOT fire when only BBT/mucus were logged today (past 20:00) -- regression for the 2026-08-18 report', () => {
  const realDate = Date;
  class FixedDate extends realDate {
    constructor(...args) { if (args.length) super(...args); else super('2026-08-18T21:00:00'); }
    getHours() { return 21; }
  }
  global.Date = FixedDate;
  try {
    const today = '2026-08-18';
    const days = { [today]: { bbt: 36.4, mucus: 'creamy' } };
    const items = M.generateAlertItems({}, days, today, false, 'jalali', null);
    assert.ok(!items.some(i => i.id === 'dailyLogAlert'), 'BBT+mucus logged today must count as logged -- no nag');
  } finally {
    global.Date = realDate;
  }
});

test('feed.js dailyLogAlert: STILL fires when nothing at all was logged today (past 20:00) -- not silently disabled by the fix', () => {
  const realDate = Date;
  class FixedDate extends realDate {
    constructor(...args) { if (args.length) super(...args); else super('2026-08-18T21:00:00'); }
    getHours() { return 21; }
  }
  global.Date = FixedDate;
  try {
    const today = '2026-08-18';
    const days = {};
    const items = M.generateAlertItems({}, days, today, false, 'jalali', null);
    assert.ok(items.some(i => i.id === 'dailyLogAlert'), 'genuinely empty day past 20:00 must still nag');
  } finally {
    global.Date = realDate;
  }
});
