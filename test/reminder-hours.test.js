// Her notification hours (2026-10-29, competitor review item 5): reminderFrom, reminderUntil and
// dailyLogHour in notifSettings. Each pair of vectors below controls the other: same inputs, one
// setting changed, opposite outcome. Mutations that must fail this file:
//   - dropping check()'s quiet-hours return              -> "nothing fires after reminderUntil" fails
//   - dated alerts back on a fixed 09:00                  -> "an earlier start brings ... forward" fails
//   - the daily-log push back on a fixed 20:00            -> "the daily-log reminder follows her hour" fails
//   - reminderHours() no longer clamping dailyLog         -> "pulled inside the window" fails
//   - the settings page not saving a picked hour          -> "the page saves" fails
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { after } = require('node:test');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { pinLocalHour } = require('./pin-local-hour.cjs');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const BASE = { period: true, pms: false, ovulation: false, dailyLog: true, doctorVisit: false, backupNudge: false,
  dailyQuote: false, hideContent: true, staleAppWarning: false, coOccurrence: false, habitNudge: false, breastCheck: false };
const A = { predictionsSuspended: false, predictionPending: false, daysToNext: 0, pmsDays: 5, hasData: true };
const load = () => import(path.join(__dirname, '..', 'src', 'notifications.js'));

// Bundles an entry that sets globalThis.__probe (src/ imports .jsx, which node cannot load bare).
async function loadBundled(entry) {
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__probe;
}

async function firedAt(hour, extra = {}) {
  const M = await load();
  const restore = pinLocalHour(hour);
  const fired = [];
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async id => { fired.push(id); };
  try { await M.notifEngine.check(A, {}, { ...BASE, ...extra }, [], null, null); }
  finally { M.notifEngine.fire = real; restore(); }
  return fired;
}

test('defaults: 09:00 to 22:00, daily log at 20:00; a value the pickers never offer reads as the default', async () => {
  const { reminderHours } = await load();
  assert.deepEqual(reminderHours(undefined), { from: 9, until: 22, dailyLog: 20 });
  assert.deepEqual(reminderHours({ reminderFrom: 7.5, reminderUntil: '23', dailyLogHour: 30 }), { from: 9, until: 22, dailyLog: 20 });
  assert.deepEqual(reminderHours({ reminderFrom: 6, reminderUntil: 24, dailyLogHour: 23 }), { from: 6, until: 24, dailyLog: 23 });
});

test('the daily-log hour is pulled inside the window, so it can never be silenced by her own end time', async () => {
  const { reminderHours } = await load();
  assert.equal(reminderHours({ reminderUntil: 20, dailyLogHour: 22 }).dailyLog, 19);
  assert.ok((await firedAt(19, { reminderUntil: 20, dailyLogHour: 22 })).includes('daily_log'));
});

test('nothing fires after reminderUntil; with no limit the same check fires', async () => {
  assert.deepEqual(await firedAt(23), []);
  const open = await firedAt(23, { reminderUntil: 24 });
  assert.ok(open.includes('period_today') && open.includes('daily_log'), String(open));
});

test('nothing fires before reminderFrom, including pushes that used to have no hour gate', async () => {
  // staleAppWarning: a background check (node has no window) after seven days away (a send day:
  // the warning goes out on days 5, 7, 14, 21, 28 only, since 2026-11-15).
  const stale = { staleAppWarning: true, period: false, dailyLog: false };
  const M = await load();
  const run = async (hour, extra) => {
    const restore = pinLocalHour(hour);
    const fired = [];
    const real = M.notifEngine.fire;
    M.notifEngine.fire = async id => { fired.push(id); };
    try { await M.notifEngine.check(A, { '2026-01-01': { flow: 'medium' } }, { ...BASE, ...stale, ...extra }, [], null, Date.now() - 7 * 864e5 - 36e5); }
    finally { M.notifEngine.fire = real; restore(); }
    return fired;
  };
  assert.deepEqual(await run(3, {}), []);
  assert.deepEqual(await run(10, {}), ['stale_app_warning']);
});

test('an earlier start brings the dated alerts forward', async () => {
  assert.ok(!(await firedAt(7)).includes('period_today'));
  assert.ok((await firedAt(7, { reminderFrom: 7 })).includes('period_today'));
});

test('the daily-log reminder follows her hour', async () => {
  assert.ok(!(await firedAt(18)).includes('daily_log'));
  assert.ok((await firedAt(18, { dailyLogHour: 18 })).includes('daily_log'));
  assert.ok(!(await firedAt(17, { dailyLogHour: 18 })).includes('daily_log'));
});

test('the daily quote keeps its old hours at the defaults and stays inside a narrower window', async () => {
  const { dailyQuoteHour, reminderHours, seededDailyHash } = await load();
  for (let i = 0; i < 400; i++) {
    const seed = seededDailyHash('2026-' + i);
    assert.equal(dailyQuoteHour(seed, reminderHours({})), 9 + (seed % 12));
    const h = dailyQuoteHour(seed, reminderHours({ reminderFrom: 12, reminderUntil: 20 }));
    assert.ok(h >= 12 && h < 20, String(h));
  }
});

test('the in-app daily-log card appears at her hour, as the push does', async () => {
  const { generateAlertItems, reminderHours } = await loadBundled(`
    import { generateAlertItems } from '../src/feed.js';
    import { reminderHours } from '../src/notifications.js';
    globalThis.__probe = { generateAlertItems, reminderHours };
  `);
  const restore = pinLocalHour(18);
  try {
    const ids = hours => generateAlertItems({ hasData: true }, {}, '2026-01-10', null, 'jalali', Date.now(), hours).map(i => i.id);
    assert.ok(!ids(reminderHours({})).includes('dailyLogAlert'));
    assert.ok(ids(reminderHours({ dailyLogHour: 18 })).includes('dailyLogAlert'));
  } finally { restore(); }
});

test('the page offers the three hours and saves a picked one', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { NotificationSettings } from '../src/NotificationSettings.jsx';
    globalThis.__probe = { React, act, createRoot, NotificationSettings };
  `;
  const { React, act, createRoot, NotificationSettings } = await loadBundled(entry);
  let saved = null;
  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(NotificationSettings, {
      notifSettings: { ...BASE }, setNotifSettings: () => {}, saveAll: x => { saved = x; }, ping: () => {}, inline: true,
    }));
  });
  const selects = [...document.querySelectorAll('select.notif-hour-select')];
  assert.deepEqual(selects.map(s => s.closest('[data-notif-key]').dataset.notifKey), ['reminderFrom', 'dailyLogHour', 'reminderUntil']);
  assert.deepEqual(selects.map(s => Number(s.value)), [9, 20, 22]);
  const until = selects[2];
  await act(async () => {
    until.value = '24';
    until.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  assert.equal(saved.notifSettings.reminderUntil, 24);
  await act(async () => { root.unmount(); });
});
