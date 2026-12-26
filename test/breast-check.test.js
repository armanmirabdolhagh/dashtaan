// Breast self-check (2026-09-26): the schedule, the reminder's cadence and gates, who is offered
// the reminder, the record sanitizer, the neutral notification text, and the guide's shape across
// locales. The page itself is driven end to end in test/ui-smoke.test.js (real and decoy views).
//
// Negative controls (each applied by hand and seen to fail, then reverted):
//   - window opening at end+3 only (dropping the start+7 floor)       -> "short-logged period" fails
//   - classifying spotting as a period anchor                          -> "spotting never anchors" fails
//   - removing the predictionsSuspended branch                         -> "pregnancy → monthly" fails
//   - breastCheckAlertStep firing on every due day (ignoring the key)  -> "ONE ping per window" fails
//   - dropping the developmentallyNormal gate in check()               -> "never pings an adolescent" fails
//   - adding 'menarche' to BREAST_CHECK_LIFE_STAGES                    -> eligibility vector fails
//   - putting the word سینه into notif.breastCheck.body                -> neutrality vector fails
//   - addBreastCheck ignoring replaceSameDay                           -> the decoy vector fails
//   - letting a `usual` record carry followedUp                        -> "followedUp" vector fails
//   - routing breast_check to the notifications tab again             -> "tap opens the page" fails

// The simulations below are written in Tehran wall-clock time ("11:30 Tehran", "9–21"); pin it so
// the vectors mean the same on a UTC CI runner as on a developer's Mac. node --test runs each file in its
// own process, so this cannot leak into other files.
process.env.TZ = 'Asia/Tehran';
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const ROOT = path.join(__dirname, '..');
let M;
test('load the breast-check modules', async () => {
  const entry = `
    import * as BC from '../src/breastCheck/breastCheck.js';
    import { statusCopy } from '../src/breastCheck/statusCopy.js';
    import { notifEngine } from '../src/notifications.js';
    import { breastCheckFeedItem } from '../src/feed.js';
    import { extractProfileFields } from '../src/backupProfile.js';
    import { setToday } from '../src/engine.js';
    import { _resetForTests } from '../src/storage.js';
    import { MESSAGES_FA } from '../src/messages.fa.js';
    globalThis.__bc = { BC, statusCopy, notifEngine, breastCheckFeedItem, extractProfileFields, setToday, _resetForTests, MESSAGES_FA };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(ROOT, 'test'), loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__bc;
  assert.equal(typeof M.BC.breastCheckSchedule, 'function');
});

const period = (start, end) => ({ start, end, classification: 'period' });
const sched = (o) => M.BC.breastCheckSchedule({ bleedEpisodes: [], predictionsSuspended: false, checks: [], since: null, ...o });

// ── schedule ────────────────────────────────────────────────────────────────────────────────────

test('cycle: the window opens 3 days after the period ends and lasts a week', () => {
  const ep = [period('2026-09-01', '2026-09-05')];
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-07' }).state, 'upcoming');
  const s = sched({ bleedEpisodes: ep, today: '2026-09-08' });
  assert.deepEqual([s.mode, s.state, s.windowStart, s.windowEnd], ['cycle', 'due', '2026-09-08', '2026-09-14']);
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-14' }).state, 'due');
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-15' }).state, 'missed');
});

test('cycle: a short-logged period still waits until cycle day 8 (the start+7 floor)', () => {
  // She logged two days and stopped logging: end+3 alone would say day 5, likely mid-bleed.
  const s = sched({ bleedEpisodes: [period('2026-09-01', '2026-09-02')], today: '2026-09-05' });
  assert.equal(s.state, 'upcoming');
  assert.equal(s.windowStart, '2026-09-08');
});

test('cycle: while bleeding (a flow logged today) the window is not placed at all', () => {
  const s = sched({ bleedEpisodes: [period('2026-09-01', '2026-09-03')], today: '2026-09-03' });
  assert.equal(s.state, 'bleeding');
  assert.equal(s.windowStart, null);
});

test('cycle: spotting never anchors the window', () => {
  const s = sched({ bleedEpisodes: [period('2026-08-01', '2026-08-05'), { start: '2026-09-01', end: '2026-09-02', classification: 'spotting' }], today: '2026-09-10' });
  assert.equal(s.key, 'cycle:2026-08-01', 'the anchor is the last PERIOD');
});

test('cycle: a check since the period started — or within 20 days — counts as done', () => {
  const ep = [period('2026-09-01', '2026-09-05')];
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-10', checks: [{ date: '2026-09-09' }] }).state, 'done');
  // Checked late in the previous cycle, 12 days ago: not asked again a week later.
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-10', checks: [{ date: '2026-08-29' }] }).state, 'done');
  // 30 days ago: due.
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-10', checks: [{ date: '2026-08-11' }] }).state, 'due');
  // A future-dated record never counts.
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-09-10', checks: [{ date: '2026-09-20' }] }).state, 'due');
});

test('pregnancy/postpartum (predictionsSuspended) follows the monthly rhythm even with a period on file', () => {
  const s = sched({ bleedEpisodes: [period('2026-09-01', '2026-09-05')], predictionsSuspended: true, since: '2026-09-01', today: '2026-09-10' });
  assert.equal(s.mode, 'monthly');
});

test('no period for more than 45 days (long cycle, amenorrhoea, menopause) falls back to monthly', () => {
  const ep = [period('2026-07-01', '2026-07-05')];
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-08-15' }).mode, 'cycle');   // 45 days
  assert.equal(sched({ bleedEpisodes: ep, today: '2026-08-16' }).mode, 'monthly'); // 46 days
});

test('monthly: first window opens on the day she switched it on, then every 30 days', () => {
  const base = { since: '2026-09-01' };
  assert.deepEqual(['state', 'windowStart'].map(k => sched({ ...base, today: '2026-09-01' })[k]), ['due', '2026-09-01']);
  assert.equal(sched({ ...base, today: '2026-09-07' }).state, 'due');
  const missed = sched({ ...base, today: '2026-09-08' });
  assert.deepEqual([missed.state, missed.nextDate], ['missed', '2026-10-01']);
  assert.equal(sched({ ...base, today: '2026-10-01' }).state, 'due');
});

test('monthly: after a check, the next window is 30 days later', () => {
  const s = sched({ since: '2026-01-01', checks: [{ date: '2026-09-05' }], today: '2026-09-20' });
  assert.deepEqual([s.state, s.nextDate], ['done', '2026-10-05']);
  assert.equal(sched({ since: '2026-01-01', checks: [{ date: '2026-09-05' }], today: '2026-10-05' }).state, 'due');
});

test('monthly with nothing to count from is "anytime"; a future `since` waits instead of guessing', () => {
  assert.equal(sched({ today: '2026-09-10' }).state, 'anytime');
  assert.equal(sched({ since: '2026-09-20', today: '2026-09-10' }).state, 'upcoming');
});

test('no state is ever an "all clear" — done means she checked, nothing more', () => {
  const states = new Set();
  for (let d = 1; d <= 28; d++) {
    const today = `2026-09-${String(d).padStart(2, '0')}`;
    states.add(sched({ bleedEpisodes: [period('2026-09-01', '2026-09-05')], checks: [{ date: '2026-09-09' }], today }).state);
  }
  for (const s of states) assert.ok(['bleeding', 'upcoming', 'due', 'done', 'missed', 'anytime'].includes(s), s);
});

test('statusCopy: every state renders real words, never a raw key', () => {
  const cases = [
    { mode: 'cycle', state: 'bleeding' }, { mode: 'cycle', state: 'upcoming', windowStart: '2026-09-08' },
    { mode: 'monthly', state: 'upcoming', windowStart: '2026-09-08' }, { mode: 'cycle', state: 'due' },
    { mode: 'cycle', state: 'done', lastCheck: '2026-09-09' }, { mode: 'monthly', state: 'done', lastCheck: '2026-09-09', nextDate: '2026-10-09' },
    { mode: 'cycle', state: 'missed' }, { mode: 'monthly', state: 'missed', nextDate: '2026-10-09' }, { mode: 'monthly', state: 'anytime' },
  ];
  for (const c of cases) {
    const { line, sub } = M.statusCopy(c, 'jalali');
    for (const s of [line, sub].filter(Boolean)) {
      assert.ok(!/breastCheck\.|\{\w+\}/.test(s), `${c.mode}/${c.state}: "${s}"`);
    }
  }
});

// ── reminder cadence, through the real check() ─────────────────────────────────────────────────

const SETTINGS = { period: false, pms: false, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false,
  dailyQuote: false, hideContent: true, staleAppWarning: false, coOccurrence: false, habitNudge: false,
  breastCheck: true, breastCheckSince: '2026-01-01' };
const DAY_MS = 86400000;
// Regular 28-day cycles, 5-day periods, starting 2026-01-01.
function cycles(fromIso, n) {
  const out = [];
  let t = Date.parse(fromIso + 'T00:00:00Z');
  for (let i = 0; i < n; i++, t += 28 * DAY_MS) out.push(period(new Date(t).toISOString().slice(0, 10), new Date(t + 4 * DAY_MS).toISOString().slice(0, 10)));
  return out;
}

async function simulate({ days, hourUtc = 8, settings = SETTINGS, a = {}, checksFor = () => [] }) {
  M._resetForTests();
  const RealDate = Date;
  const fired = [];
  const realFire = M.notifEngine.fire;
  const texts = [];
  M.notifEngine.fire = async (id, title, body) => { if (id === 'breast_check') { fired.push(M.__today); texts.push([title, body]); } };
  const start = Date.UTC(2026, 0, 1, hourUtc, 0);
  try {
    for (let d = 0; d < days; d++) {
      const now = start + d * DAY_MS;
      global.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
      const today = new RealDate(now).toISOString().slice(0, 10);
      M.__today = today;
      M.setToday(today);
      const bleedEpisodes = cycles('2026-01-01', 12).filter(ep => ep.start <= today).map(ep => (ep.end > today ? { ...ep, end: today } : ep));
      await M.notifEngine.check({ hasData: true, bleedEpisodes, predictionsSuspended: false, ...a }, {}, settings, [], Date.now(), Date.now(), null, false, checksFor(today));
    }
  } finally {
    global.Date = RealDate;
    M.notifEngine.fire = realFire;
    M.setToday(null);
  }
  return { fired, texts };
}

test('ONE ping per window: 90 days of regular cycles and no checks recorded → exactly one per cycle', async () => {
  const { fired } = await simulate({ days: 90 });
  // Windows open on cycle day 8: Jan 8, Feb 5, Mar 5.
  assert.deepEqual(fired, ['2026-01-08', '2026-02-05', '2026-03-05']);
});

test('a check recorded in the window stops the next ping for that cycle', async () => {
  const { fired } = await simulate({ days: 90, checksFor: today => (today >= '2026-02-06' ? [{ date: '2026-02-06', result: 'usual' }] : []) });
  assert.deepEqual(fired, ['2026-01-08', '2026-02-05', '2026-03-05'], 'Feb pinged before she checked; Mar still pings (a new cycle)');
  const { fired: early } = await simulate({ days: 60, checksFor: today => (today >= '2026-02-04' ? [{ date: '2026-02-04', result: 'usual' }] : []) });
  assert.deepEqual(early, ['2026-01-08'], 'checked on Feb 4 (cycle day 7) — the Feb window is already done');
});

test('never pings at night, never when switched off, never a developmentally-normal adolescent', async () => {
  assert.deepEqual((await simulate({ days: 40, hourUtc: 19 })).fired, [], '22:30 Tehran is outside 9–21');
  assert.deepEqual((await simulate({ days: 40, settings: { ...SETTINGS, breastCheck: false } })).fired, []);
  assert.deepEqual((await simulate({ days: 40, a: { developmentallyNormal: true } })).fired, []);
});

test('the push text never names the body part, in any locale — even with hideContent off', async () => {
  const { texts } = await simulate({ days: 10, settings: { ...SETTINGS, hideContent: false } });
  assert.equal(texts.length, 1);
  const BODY_WORDS = {
    fa: /سینه|پستان/, ar: /ثدي|صدر/, ur: /چھاتی|سینہ|پستان/, ps: /(^|\s)(تي|تی|تيو|تیو|سینه)(\s|$|\.)/,
    en: /breast|chest/i, es: /pecho|mama/i, fr: /sein|poitrine/i, hy: /կուրծք|կրծք/i,
  };
  const bundles = { fa: M.MESSAGES_FA };
  for (const l of ['ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) bundles[l] = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/messages', l + '.json'), 'utf8'));
  for (const [l, re] of Object.entries(BODY_WORDS)) {
    for (const k of ['notif.breastCheck.title', 'notif.breastCheck.body']) {
      assert.ok(bundles[l][k], `${l} ${k} exists`);
      assert.ok(!re.test(bundles[l][k]), `${l} ${k} names the body part: "${bundles[l][k]}"`);
    }
  }
  // The page promises exactly this; the promise and the text must not drift apart.
  assert.match(M.MESSAGES_FA['breastCheck.reminder.desc'], /اسمی از سینه نمیاره/);
});

test('breastCheckAlertStep: nothing to do unless due; one fire per key', () => {
  const due = { state: 'due', key: 'cycle:2026-09-01' };
  assert.equal(M.BC.breastCheckAlertStep(null, { state: 'upcoming', key: 'x' }).fire, false);
  const first = M.BC.breastCheckAlertStep(null, due);
  assert.deepEqual([first.fire, first.write], [true, true]);
  assert.equal(M.BC.breastCheckAlertStep(first.state, due).fire, false);
  assert.equal(M.BC.breastCheckAlertStep(first.state, { ...due, key: 'cycle:2026-09-29' }).fire, true);
});

test('the in-app item: only when switched on and due, never for an adolescent, never under decoy', () => {
  const due = { mode: 'cycle', state: 'due' };
  const on = { enabled: true, adolescent: false, isDecoy: false };
  const item = M.breastCheckFeedItem(due, on);
  assert.equal(item.action, 'openBreastCheck');
  assert.equal(M.breastCheckFeedItem(due, { ...on, enabled: false }), null);
  assert.equal(M.breastCheckFeedItem(due, { ...on, adolescent: true }), null);
  assert.equal(M.breastCheckFeedItem(due, { ...on, isDecoy: true }), null);
  assert.equal(M.breastCheckFeedItem({ ...due, state: 'done' }, on), null);
});

// ── eligibility ───────────────────────────────────────────────────────────────────────────────

test('reminder offer: an allowlist that fails closed', () => {
  const adult = { developmentallyNormal: false };
  for (const s of ['reproductive', 'perimenopause', 'pregnant', 'postpartum', 'undisclosed']) {
    assert.equal(M.BC.breastCheckReminderOffered({ lifeStage: s }, adult), true, s);
  }
  assert.equal(M.BC.breastCheckReminderOffered({ lifeStage: 'menarche' }, adult), false, 'menarche is excluded');
  assert.equal(M.BC.breastCheckReminderOffered({ lifeStage: 'someFutureStage' }, adult), false, 'an unknown stage fails closed');
  assert.equal(M.BC.breastCheckReminderOffered({ lifeStage: 'reproductive' }, { developmentallyNormal: true }), false);
  assert.equal(M.BC.breastCheckReminderOffered(null, adult), false, 'no profile, no offer');
  assert.equal(M.BC.breastCheckAdolescent({ lifeStage: 'menarche' }, adult), true);
  assert.equal(M.BC.breastCheckAdolescent({ lifeStage: 'reproductive' }, { developmentallyNormal: true }), true);
  assert.equal(M.BC.breastCheckAdolescent({ lifeStage: 'reproductive' }, adult), false);
});

test('withBreastCheckReminder: stamps `since` once, keeps it while on, clears it when off', () => {
  const on = M.BC.withBreastCheckReminder({ period: true }, true, '2026-09-26');
  assert.deepEqual([on.breastCheck, on.breastCheckSince, on.period], [true, '2026-09-26', true]);
  assert.equal(M.BC.withBreastCheckReminder(on, true, '2026-10-30').breastCheckSince, '2026-09-26');
  const off = M.BC.withBreastCheckReminder(on, false, '2026-10-30');
  assert.deepEqual([off.breastCheck, off.breastCheckSince], [false, null]);
});

// ── records ───────────────────────────────────────────────────────────────────────────────────

test('sanitizeBreastChecks drops per RECORD, never the whole archive', () => {
  const out = M.BC.sanitizeBreastChecks([
    { id: 'a', date: '2026-09-01', result: 'usual', signs: ['lump'], side: 'left', note: 'x', createdAt: 1 },
    { id: 'b', date: '2026-09-02', result: 'changed', signs: ['pain', 'teleport', 'lump', 'lump'], side: 'middle', note: ' ' + 'n'.repeat(400), createdAt: 2 },
    { id: 'c', date: '2026-09-03', result: 'somethingNewerBuildsHave', createdAt: 3 },
    { date: 'not-a-date', result: 'usual' }, null, 'junk',
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual([out[0].signs, out[0].side, out[0].note], [[], null, ''], 'a usual record carries no change details');
  assert.deepEqual(out[1].signs, ['lump', 'pain'], 'unknown ids dropped, duplicates collapsed, catalog order');
  assert.equal(out[1].side, null);
  assert.equal(out[1].note.length, M.BC.BREAST_CHECK_NOTE_MAX);
  assert.deepEqual(M.BC.sanitizeBreastChecks('nope'), []);
});

test('addBreastCheck: one record per day — but under decoy it never overwrites a hidden one', () => {
  const existing = [{ id: 'real', date: '2026-09-26', result: 'changed', signs: ['lump'], side: 'right', note: 'hers', createdAt: 1 }];
  const replaced = M.BC.addBreastCheck(existing, { result: 'usual' }, { today: '2026-09-26', replaceSameDay: true });
  assert.deepEqual(replaced.map(r => r.result), ['usual']);
  const decoy = M.BC.addBreastCheck(existing, { result: 'usual' }, { today: '2026-09-26', replaceSameDay: false });
  assert.deepEqual(decoy.map(r => r.id === 'real' ? 'real' : r.result), ['real', 'usual']);
});

test('backup restore carries the archive, sanitized; an older backup without it leaves hers alone', () => {
  const f = M.extractProfileFields({ breastChecks: [{ id: 'x', date: '2026-09-01', result: 'usual' }, { result: 'bogus' }] });
  assert.equal(f.breastChecks.length, 1);
  assert.equal(M.extractProfileFields({}).breastChecks, undefined, 'undefined tells saveAll to keep the device value');
});

// ── the guide ─────────────────────────────────────────────────────────────────────────────────

test('the guide has the same shape in every locale (keys, and the length of every list)', async () => {
  const shape = v => Array.isArray(v) ? v.map(shape) : (v && typeof v === 'object')
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, shape(v[k])])) : typeof v;
  const load = async l => {
    const src = fs.readFileSync(path.join(ROOT, `src/breastCheck/breastGuide.${l}.js`), 'utf8');
    return (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).BREAST_GUIDE;
  };
  const fa = await load('fa');
  assert.equal(fa.steps.length, 3, 'three steps; the page pairs illustrations with them by index');
  for (const l of ['en', 'ar', 'ur', 'ps', 'es', 'fr', 'hy']) {
    assert.deepEqual(shape(await load(l)), shape(fa), `${l} must match the Persian guide's shape`);
  }
  // Every locale's guide must be non-empty prose, never a leftover key or placeholder.
  for (const l of ['fa', 'en', 'ar', 'ur', 'ps', 'es', 'fr', 'hy']) {
    const g = await load(l);
    const strings = JSON.stringify(g).match(/"[^"]*"/g);
    assert.ok(strings.every(s => !/\{\w+\}|TODO/.test(s)), l);
  }
});

test('followedUp: only a changed record can carry it, and only the named record is marked', () => {
  const recs = M.BC.sanitizeBreastChecks([
    { id: 'u', date: '2026-09-01', result: 'usual', followedUp: true, createdAt: 1 },
    { id: 'c', date: '2026-09-02', result: 'changed', signs: ['lump'], createdAt: 2 },
    { id: 'd', date: '2026-09-03', result: 'changed', signs: ['pain'], followedUp: 'yes', createdAt: 3 },
  ]);
  assert.deepEqual(recs.map(r => r.followedUp), [false, false, false], 'a usual record never, and only a real `true` counts');
  const marked = M.BC.markBreastCheckFollowedUp(recs, 'c');
  assert.deepEqual(marked.map(r => r.followedUp), [false, true, false]);
  assert.deepEqual(M.BC.markBreastCheckFollowedUp(recs, 'u').map(r => r.followedUp), [false, false, false], 'a usual record cannot be marked');
  assert.deepEqual(M.BC.markBreastCheckFollowedUp(recs, 'nope'), recs);
});

test('tapping the reminder opens the breast-check page, not the notification list', () => {
  // Source-reading: a service worker's notificationclick cannot be run from node. The anchor is the
  // routing expression itself, so a refactor that moves it fails here instead of passing silently.
  const sw = fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8');
  const route = sw.match(/const deepLink = ([\s\S]*?);\n/);
  assert.ok(route, 'the deepLink routing expression must still exist in sw.js');
  assert.match(route[1], /notifTag === 'breast_check'\s*\?\s*\{ tab: 'breastcheck' \}/);
  const app = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8');
  assert.match(app, /const KNOWN_TAB_IDS = \[[^\]]*'breastcheck'/, 'and the app accepts that deep link');
  assert.match(fs.readFileSync(path.join(ROOT, 'src/notifications.js'), 'utf8'), /fire\('breast_check'/,
    'the tag the router matches is the tag the reminder fires with');
});

test('the reminder travels in a backup, sanitized; an unusable or absent value leaves the device alone', () => {
  const f = M.extractProfileFields({ breastCheckReminder: { enabled: true, since: '2026-08-01' } });
  assert.deepEqual(f.breastCheckReminder, { enabled: true, since: '2026-08-01' });
  assert.deepEqual(M.BC.sanitizeBreastCheckReminder({ enabled: false, since: '2026-08-01' }), { enabled: false, since: null });
  assert.deepEqual(M.BC.sanitizeBreastCheckReminder({ enabled: true, since: 'soon' }), { enabled: true, since: null });
  for (const bad of [null, 'on', { enabled: 'yes' }, {}]) assert.equal(M.BC.sanitizeBreastCheckReminder(bad), undefined);
  assert.equal(M.extractProfileFields({}).breastCheckReminder, undefined);
  const on = M.BC.withRestoredBreastCheckReminder({ period: true }, { enabled: true, since: null }, '2026-09-26');
  assert.deepEqual([on.breastCheck, on.breastCheckSince, on.period], [true, '2026-09-26', true], 'no since → counts from the restore day');
  const off = M.BC.withRestoredBreastCheckReminder(on, { enabled: false, since: null }, '2026-09-27');
  assert.deepEqual([off.breastCheck, off.breastCheckSince], [false, null], 'a backup that had it off turns it off');
});
