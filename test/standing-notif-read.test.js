// Standing alerts stay read for a week (2026-10-14). Read state is keyed per day, so an alert whose
// condition lasts for months used to come back as a new, unread card every morning — a pill user
// ticked the same «ovulation detection is paused» card daily. feed.js's isNotifRead carries a read
// across days for four INFORMATIONAL ids only; safety reminders keep their daily cadence.
// Negative controls (run 2026-10-14): making isNotifRead return only `!!read[item.key]` fails the
// carry-over vector; dropping the title check fails the band-change line; adding preventWarning to
// the list fails the safety vector; dropping the window check fails the re-arm line.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

let M;
async function load() {
  if (M) return M;
  const entry = `import * as F from '../src/feed.js'; globalThis.__feed = F;`;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__feed;
  return M;
}

const item = (day, id, title = 'T') => ({ key: `${day}:${id}`, id, title });
const readOn = (day, id, title = 'T') => ({ [`${day}:${id}`]: { t: 1, title, text: 'x', icon: 'insight', tone: 'signal' } });

test('a standing alert read yesterday is still read today, and re-arms after the window', async () => {
  const { isNotifRead, STANDING_REARM_DAYS } = await load();
  const read = readOn('2026-10-10', 'contraception');
  assert.equal(isNotifRead(item('2026-10-10', 'contraception'), read), true, 'same day: the plain key');
  assert.equal(isNotifRead(item('2026-10-11', 'contraception'), read), true, 'next day: carried over');
  assert.equal(isNotifRead(item('2026-10-16', 'contraception'), read), true, 'last day of the window');
  assert.equal(STANDING_REARM_DAYS, 7);
  assert.equal(isNotifRead(item('2026-10-17', 'contraception'), read), false, 'a week on: shown again');
  assert.equal(isNotifRead(item('2026-10-09', 'contraception'), read), false, 'a read never reaches backwards');
});

test('a different title is a different card, even with the same id', async () => {
  const { isNotifRead } = await load();
  const read = readOn('2026-10-10', 'highlyIrregular', 'variable');
  assert.equal(isNotifRead(item('2026-10-11', 'highlyIrregular', 'infrequent'), read), false);
});

test('safety reminders and everything not on the list keep their daily cadence', async () => {
  const { isNotifRead, STANDING_NOTIF_IDS } = await load();
  assert.deepEqual([...STANDING_NOTIF_IDS].sort(), ['backupNudgeAlert', 'contraception', 'fertileUnconfirmed', 'highlyIrregular', 'lowAdherence', 'missedDoseNoBleed']);
  for (const id of ['preventWarning', 'missingData', 'injectableLate', 'possiblePregnancy', 'emergencyPillLate', 'noPeriodAsk', 'pregnancyDanger', 'periodAlert']) {
    assert.equal(isNotifRead(item('2026-10-11', id), readOn('2026-10-10', id)), false, `${id} must come back daily`);
  }
});

test('both the bell badge and the notification centre use it', () => {
  const read = rel => fs.readFileSync(path.join(__dirname, '..', 'src', rel), 'utf8');
  assert.match(read('App.jsx'), /const unreadNotifs=notifItems\.filter\(it=>!isNotifRead\(it, notifRead\)\)\.length;/);
  assert.match(read('NotifCenter.jsx'), /const unread = items\.filter\(it => !isNotifRead\(it, notifRead\)\);/);
});
