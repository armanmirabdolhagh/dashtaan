// The bell's push (src/bellPush.js, 2026-12-23): the golden is current, and notifEngine.check() keeps its promises to
// her: hidden when she hides content, silent when switched off, while she is looking at the app, and under decoy (no bell is passed).
// When a card is announced, and when it stops, is the golden's `runs`, asserted here by day.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const esbuild = require('esbuild');
const { pinLocalHour } = require('./pin-local-hour.cjs');

const ROOT = path.join(__dirname, '..');
let restoreHour, notifEngine;
test.before(async () => {
  restoreHour = pinLocalHour(10);
  const out = await esbuild.build({
    stdin: { contents: "import { notifEngine } from '../src/notifications.js'; globalThis.__bell = notifEngine;", resolveDir: __dirname, loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  notifEngine = globalThis.__bell;
});
test.after(() => restoreHour());

const golden = () => JSON.parse(readFileSync(path.join(ROOT, 'test/fixtures/native-parity/bell-push-golden.json'), 'utf8'));

test('the bell-push golden the native apps replay is current', async () => {
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts/native-parity-bell-push-golden.mjs')).href);
  assert.equal(gen.buildBellPushGolden(), readFileSync(gen.BELL_PUSH_GOLDEN_PATH, 'utf8'),
    'Run `node scripts/native-parity-bell-push-golden.mjs`, then BellPushTest.kt and BellPushTests.swift, and port what they report.');
});

test('when each card is announced, and when it stops', () => {
  const days = Object.fromEntries(golden().runs.map(r => [r.name, r.steps.flatMap((s, i) => (s.due.length ? [i] : []))]));
  assert.deepEqual(days, {
    'an unread card: days 0, 3 and 7, then silence': [0, 3, 7],
    'read on day 1: no more': [0],
    'read in the app before it was ever announced: never': [],
    'a tip: once': [0],
    'a prevention card, back with every cycle, in another language: once ever': [0],
    'gone three days and back: the same news': [0, 7],
    'gone eight days and back: new again': [0, 9],
    'a second card later gets its own days': [0, 3, 4, 7, 11],
    'the same id under another title is another card': [0, 1],
  });
});

const CARD = { id: 'noPeriodAsk', tone: 'info', title: 'a card title of its own', text: 'and its text' };
// One reminder switch on, none that fires for these days.
const ONLY_ONE_ON = { period: true, pms: false, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false,
  dailyQuote: false, staleAppWarning: false, coOccurrence: false, habitNudge: false, breastCheck: false };

/** What check() sends for one run, with the send itself replaced. */
async function sent({ settings = {}, bell = { cards: [CARD], read: {} }, visibility } = {}) {
  const out = [], { fire } = notifEngine;
  notifEngine.fire = async (id, title, body) => { out.push({ id, title, body }); return true; };
  if (visibility) Object.assign(globalThis, { window: globalThis, self: globalThis, Notification: { permission: 'granted' }, document: { visibilityState: visibility } });
  try {
    await notifEngine.check({ hasData: true }, {}, { ...ONLY_ONE_ON, ...settings }, [], null, null, null, undefined, undefined, undefined, bell);
  } finally {
    notifEngine.fire = fire;
    if (visibility) for (const k of ['window', 'self', 'Notification', 'document']) delete globalThis[k];
  }
  return out.filter(n => n.id === 'bell_cards');
}

test('a card in its own words, unless she hides notification content', async () => {
  assert.deepEqual(await sent({ settings: { hideContent: false } }), [{ id: 'bell_cards', title: CARD.title, body: CARD.text }]);
  const [hidden] = await sent({ settings: { hideContent: true } });
  assert.ok(hidden, 'control: it is still sent');
  assert.ok(!`${hidden.title} ${hidden.body}`.includes(CARD.title) && !hidden.body.includes(CARD.text));
});

test('silent when every reminder switch is off, when there is no bell (decoy), and when she has read it', async () => {
  const { todayISO } = await import(pathToFileURL(path.join(ROOT, 'src/date-core.js')).href);
  assert.deepEqual(await sent({ settings: { period: false } }), []);
  assert.deepEqual(await sent({ bell: null }), []);
  assert.deepEqual(await sent({ bell: { cards: [{ ...CARD, title: 'read' }], read: { [`${todayISO()}:${CARD.id}`]: { title: 'read' } } } }), []);
});

test('silent while the app is on her screen, sent once it is in the background', async () => {
  assert.deepEqual(await sent({ visibility: 'visible' }), []);
  assert.equal((await sent({ visibility: 'hidden' })).length, 1);
});

test('a girl in her first years gets the blood-colour and cramps tips, and no tip about how she may feel', () => {
  const girl = golden().announce.find(v => v.developmentallyNormal);
  const tips = new Set(golden().cards.filter(c => c.tone === 'plain').map(c => c.id));
  assert.deepEqual(girl.ids.filter(id => tips.has(id)), ['physical_friction', 'blood_color_period', 'blood_color_spotting']);
});
