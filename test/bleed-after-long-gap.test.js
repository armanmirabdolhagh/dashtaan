// A bleed after a year or more without one (engine.js bleedAfterLongGapFor, 2026-12-22): one calm in-app
// card, no next-period date while it is recent, and silence whenever something else explains the gap.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { loadEngine } = require('./extract-engine.js');

const ROOT = path.join(__dirname, '..');
const engine = loadEngine();
const { addISO } = engine;
let app;

test.before(async () => {
  const out = await esbuild.build({
    stdin: {
      contents: `
        import * as forecast from './src/forecast.js';
        import { nextPeriodHeadline } from './src/cycleHeadline.js';
        import { generateAlertItems } from './src/feed.js';
        import { t, registerBundle } from './src/i18n.js';
        import { setLocale } from './src/locale-core.js';
        globalThis.__longGap = { forecast, nextPeriodHeadline, generateAlertItems, t, registerBundle, setLocale };`,
      resolveDir: ROOT, loader: 'jsx',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' },
  });
  new Function('require', 'module', 'exports', out.outputFiles[0].text)(require, { exports: {} }, {});
  app = globalThis.__longGap;
});
test.after(closeEsbuildSockets);

const LAST_BLEED = '2025-01-10';
const PERIOD_DAYS = 4;
const GAP = 365;

test.after(() => engine.setToday(null));

function addBleed(days, start, length = PERIOD_DAYS) {
  for (let i = 0; i < length; i++) days[addISO(start, i)] = { flow: 'light' };
}

/** Regular periods ending on LAST_BLEED, then a bleed `gap` days later; a log every `logEvery` days between. */
function history({ gap = GAP, logEvery = 14, bleedLength = PERIOD_DAYS } = {}) {
  const days = {};
  for (const back of [84, 56, 28, 0]) addBleed(days, addISO(LAST_BLEED, -back - PERIOD_DAYS + 1));
  const bleedStart = addISO(LAST_BLEED, gap);
  if (logEvery) for (let d = addISO(LAST_BLEED, logEvery); d < bleedStart; d = addISO(d, logEvery)) days[d] = { energy: 3 };
  addBleed(days, bleedStart, bleedLength);
  return { days, bleedStart };
}

function analyzeOn(today, days, { perimenopause = false, postpartum = null, pregnantSince = null, contraception = null, menarche = null, pregnancies = null, goal = 'track', stage = null } = {}) {
  engine.setToday(today);
  return engine.analyze(days, goal, stage, perimenopause, postpartum, pregnantSince, contraception, null, menarche, pregnancies);
}

const cardOf = (a, days, today) => app.generateAlertItems(a, days, today, false).find(item => item.id === 'bleedAfterLongGap');

test('a year without bleeding, then a bleed: the note fires; one day short of a year it does not', () => {
  const atBoundary = history();
  assert.deepEqual(analyzeOn(addISO(atBoundary.bleedStart, 1), atBoundary.days).bleedAfterLongGap,
    { startedOn: atBoundary.bleedStart, gapDays: GAP, loggedThroughout: true });
  const short = history({ gap: GAP - 1 });
  assert.equal(analyzeOn(addISO(short.bleedStart, 1), short.days).bleedAfterLongGap, null);
});

test('a single light day counts, and so do perimenopause and a teenager: a year-long gap needs a doctor at any age', () => {
  const { days, bleedStart } = history({ bleedLength: 1 });
  const today = addISO(bleedStart, 2);
  assert.ok(analyzeOn(today, days).bleedAfterLongGap, 'one day of light bleeding');
  assert.ok(analyzeOn(today, days, { perimenopause: true }).bleedAfterLongGap, 'perimenopause must not silence it');
  assert.ok(analyzeOn(today, days, { stage: 'new', menarche: '2024-06' }).bleedAfterLongGap, 'periods started recently');
});

test('no next-period date, period or PMS days, phase or push while it is recent; the current fertile window stays', () => {
  const { forecast, nextPeriodHeadline } = app;
  const { days, bleedStart } = history();
  const today = addISO(bleedStart, 1);
  const a = analyzeOn(today, days, { goal: 'prevent' });
  assert.equal(forecast.periodDateApplies(a), false);
  assert.equal(forecast.claimablePhase(a), null);
  assert.equal(forecast.pmsClaimApplies(a), false);
  assert.equal(nextPeriodHeadline(a, today).label, null);
  const windows = forecast.forecastWindows(a);
  assert.equal(windows.predictedPeriod.size, 0);
  assert.equal(windows.pms.size, 0);
  const current = forecast.calendarFertileWindow(a);
  assert.ok(current, 'hiding the fertile days would be the unsafe direction for someone avoiding a pregnancy');
  assert.ok(windows.fertile.has(current.start));
  assert.ok([...windows.fertile].every(d => d >= current.start && d <= current.end), 'no window is projected into later cycles');
});

test('the predicted-date card is held too, and returns once the note is over', () => {
  const { days, bleedStart } = history();
  const today = addISO(bleedStart, 10);
  const a = analyzeOn(today, days, { goal: 'conceive' });
  const ids = note => app.generateAlertItems({ ...a, bleedAfterLongGap: note }, days, today, false).map(i => i.id);
  assert.ok(!ids(a.bleedAfterLongGap).includes('predictionPending'));
  assert.ok(ids(null).includes('predictionPending'), 'negative control: the same day without the note');
});

test('she stopped logging: the card asks first, and her predictions stay', () => {
  const { forecast, t } = app;
  const { days, bleedStart } = history({ logEvery: 0 });
  const today = addISO(bleedStart, 1);
  const a = analyzeOn(today, days);
  assert.equal(a.bleedAfterLongGap.loggedThroughout, false);
  assert.equal(forecast.periodDateApplies(a), true);
  assert.ok(forecast.forecastWindows(a).predictedPeriod.size > 0);
  assert.equal(cardOf(a, days, today).text, t('feed.alert.bleedAfterLongGap.textAsk'));
});

test('one silent month inside the gap is enough to ask instead of advise', () => {
  const { days, bleedStart } = history();
  Object.keys(days).filter(d => d > '2025-05-01' && d < '2025-07-05').forEach(d => delete days[d]);
  assert.equal(analyzeOn(addISO(bleedStart, 1), days).bleedAfterLongGap.loggedThroughout, false);
});

test('pregnancy, birth, breastfeeding and hormonal contraception explain the gap; a copper IUD does not', () => {
  const { days, bleedStart } = history();
  const today = addISO(bleedStart, 1);
  const note = options => analyzeOn(today, days, options).bleedAfterLongGap;
  assert.equal(note({ pregnantSince: '2025-11-01' }), null, 'pregnant now');
  assert.equal(note({ postpartum: { since: '2025-10-01', breastfeeding: false } }), null, 'after birth');
  assert.equal(note({ postpartum: { since: '2024-12-20', breastfeeding: true } }), null, 'breastfeeding for a year');
  assert.equal(note({ postpartum: { since: null, breastfeeding: false, history: [{ since: '2025-06-01' }] } }), null, 'an earlier birth inside the gap');
  assert.equal(note({ pregnancies: [{ since: '2025-02-01', endedOn: '2025-04-01' }] }), null, 'a pregnancy that ended inside the gap');
  for (const method of ['shortActing', 'larc', 'injectable']) {
    assert.equal(note({ contraception: { method, since: '2025-12-01', stoppedAt: null } }), null, `${method}, in use`);
    assert.equal(note({ contraception: { method, since: '2024-06-01', stoppedAt: '2025-08-01' } }), null, `${method}, stopped inside the gap`);
    assert.equal(note({ contraception: { method: null, since: null, stoppedAt: null, history: [{ method, since: '2024-06-01', stoppedAt: '2025-08-01' }] } }), null, `${method}, a past episode`);
  }
  // Its effect ran out before her last period and she logged no new shot: showing the card is the safe side.
  assert.ok(note({ contraception: { method: 'injectable', since: '2024-06-01', stoppedAt: null } }), 'an injection that lapsed before the gap');
  assert.ok(note({ contraception: { method: 'copperIud', since: '2024-06-01', stoppedAt: null } }), 'a copper IUD does not stop periods');
  assert.ok(note({ contraception: { method: 'shortActing', since: '2023-01-01', stoppedAt: '2024-06-01' } }), 'a pill stopped before her last period explains nothing');
});

test('it lasts 90 days, survives a second bleed, and an old gap never comes back', () => {
  const { days, bleedStart } = history();
  assert.ok(analyzeOn(addISO(bleedStart, 90), days).bleedAfterLongGap);
  assert.equal(analyzeOn(addISO(bleedStart, 91), days).bleedAfterLongGap, null);
  addBleed(days, addISO(bleedStart, 28));
  assert.equal(analyzeOn(addISO(bleedStart, 30), days).bleedAfterLongGap.startedOn, bleedStart, 'another bleed does not clear it');
  assert.equal(analyzeOn(addISO(bleedStart, 200), days).bleedAfterLongGap, null);
});

test('ordinary users never see it: first bleed ever, regular cycles, long irregular cycles', () => {
  const first = {};
  addBleed(first, '2026-01-01');
  assert.equal(analyzeOn('2026-01-02', first).bleedAfterLongGap, null);
  const irregular = {};
  for (const start of ['2025-01-01', '2025-04-10', '2025-06-01', '2025-12-20']) addBleed(irregular, start);
  assert.equal(analyzeOn('2025-12-22', irregular).bleedAfterLongGap, null, 'a 200-day gap is noPeriodNote territory');
});

test('the card is calm, in every language, and never names menopause or cancer or says "late"', () => {
  const { registerBundle, setLocale, t } = app;
  const { days, bleedStart } = history();
  const today = addISO(bleedStart, 1);
  const confirmed = cardOf(analyzeOn(today, days), days, today);
  assert.equal(confirmed.tone, 'info');
  assert.equal(confirmed.text, t('feed.alert.bleedAfterLongGap.text'));

  const FORBIDDEN = /یائس|سرطان|menopaus|cancer|cáncer|ménopaus|إياس|سن اليأس|السرطان|مینوپاز|سنِ یاس|کینسر|դաշտանադադար|մենոպաուզ|քաղցկեղ/i;
  const seen = new Set();
  for (const locale of ['fa', 'ar', 'en', 'es', 'fr', 'ur', 'ps', 'hy']) {
    if (locale !== 'fa') registerBundle(locale, JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'messages', `${locale}.json`), 'utf8')));
    setLocale(locale);
    for (const part of ['title', 'text', 'textAsk']) {
      const text = t(`feed.alert.bleedAfterLongGap.${part}`);
      assert.doesNotMatch(text, FORBIDDEN, `${locale}.${part}`);
      assert.ok(!seen.has(text), `${locale}.${part} falls back to another language`);
      seen.add(text);
    }
  }
  setLocale('fa');
});

test('no push, whatever her settings: the note is an in-app card only', () => {
  const read = file => fs.readFileSync(path.join(ROOT, 'src', file), 'utf8');
  assert.doesNotMatch(read('notifications.js'), /bleedAfterLongGap/);
  assert.doesNotMatch(read('sw.js'), /bleedAfterLongGap/);
});
