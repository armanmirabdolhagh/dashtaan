// Regression coverage for feed.js's i18n migration — added 2026-08-24. feed.js resolves via t() at call time rather than a labelKey catalog (see
// that file's own header comment), so this file exercises generateDailyFeed/generateAlertItems
// directly and checks every branch produces real, non-empty, correctly-interpolated text — not
// just that the module loads.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

let generateDailyFeed, generateAlertItems;

test('load feed.js', async () => {
  const entry = `
    import { generateDailyFeed, generateAlertItems } from '../src/feed.js';
    globalThis.__mods = { generateDailyFeed, generateAlertItems };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  ({ generateDailyFeed, generateAlertItems } = globalThis.__mods);
  assert.ok(typeof generateDailyFeed === 'function');
});

test('generateDailyFeed: phase card renders a real title and tip, not a raw key', () => {
  const a = { phase: 'follicular' };
  const items = generateDailyFeed(a, {}, '2026-08-24', {});
  const phaseItem = items.find(i => i.id === 'phase');
  assert.ok(phaseItem, 'expected a phase item');
  assert.equal(phaseItem.title, 'فاز فولیکولی');
  assert.ok(phaseItem.text.length > 10);
  assert.ok(!phaseItem.text.startsWith('feed.'));
});

test('generateDailyFeed: yesterday-symptom nudges resolve real text', () => {
  const a = { phase: 'luteal' };
  const days = { '2026-08-23': { symptoms: ['insomnia'] } };
  const items = generateDailyFeed(a, days, '2026-08-24', {});
  const nudge = items.find(i => i.id === 'insomnia_nudge');
  assert.equal(nudge.title, 'خواب بهتر برای امشب');
  assert.ok(nudge.text.includes('کافئین'));
});

test('generateDailyFeed: blood-color education picks the right branch and resolves text', () => {
  const a = { phase: 'menstrual', bleedEpisodes: [{ start: '2026-08-24', end: '2026-08-27', classification: 'period' }] };
  const items = generateDailyFeed(a, {}, '2026-08-24', {});
  const item = items.find(i => i.id === 'blood_color_period');
  assert.equal(item.title, 'رنگ خون توی روزهای پریود');
});

test('generateAlertItems: periodAlert interpolates the day count via {days}', () => {
  const a = { daysToNext: 3, predictionPending: false };
  const items = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null);
  const item = items.find(i => i.id === 'periodAlert');
  assert.equal(item.title, 'پریودت احتمالاً ۳ روز دیگه شروع می‌شه');
});

test('generateAlertItems: periodAlert today/tomorrow branches use their own dedicated titles', () => {
  const today = generateAlertItems({ daysToNext: 0, predictionPending: false }, {}, '2026-08-24', false, 'jalali', null)
    .find(i => i.id === 'periodAlert');
  assert.equal(today.title, 'پریودت احتمالاً امروز شروع می‌شه');
  const tomorrow = generateAlertItems({ daysToNext: 1, predictionPending: false }, {}, '2026-08-24', false, 'jalali', null)
    .find(i => i.id === 'periodAlert');
  assert.equal(tomorrow.title, 'پریودت احتمالاً فردا شروع می‌شه');
});

test('generateAlertItems: preventWarning appends the irregular suffix only when isHighlyIrregular', () => {
  const base = generateAlertItems({ trackingGoal: 'prevent', daysToNext: -1 }, {}, '2026-08-24', false, 'jalali', null)
    .find(i => i.id === 'preventWarning');
  assert.ok(base.text.endsWith('روش‌های پزشکی پیشگیری رو نمی‌گیره.'));
  const irregular = generateAlertItems({ trackingGoal: 'prevent', daysToNext: -1, isHighlyIrregular: true }, {}, '2026-08-24', false, 'jalali', null)
    .find(i => i.id === 'preventWarning');
  assert.ok(irregular.text.includes('چون سیکلت نامنظمه'));
});

test('generateAlertItems: possiblePregnancy interpolates {days} and carries a real actionLabel', () => {
  const a = { possiblePregnancy: true, daysSinceShift: 5 };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'possiblePregnancy');
  assert.ok(item.text.includes('۵ روزه'));
  assert.equal(item.actionLabel, 'ثبت وضعیت بارداری');
});

test('generateAlertItems: highlyIrregular picks the developmental-normal branch vs. the warning branch', () => {
  const normal = generateAlertItems({ isHighlyIrregular: true, developmentallyNormal: true }, {}, '2026-08-24', false, 'jalali', null)
    .find(i => i.id === 'highlyIrregular');
  assert.equal(normal.tone, 'info');
  assert.ok(normal.text.includes('پریودت تازه شروع شده'));
  const warning = generateAlertItems({ isHighlyIrregular: true, developmentallyNormal: false }, {}, '2026-08-24', false, 'jalali', null)
    .find(i => i.id === 'highlyIrregular');
  assert.equal(warning.tone, 'signal');
  assert.ok(warning.text.includes('خیلی با هم فرق داره'));
});

// --- IUD + pregnancy-signal escalation (added 2026-08-30, audit item B4) -----------------------
//
// The escalation suffix is the most direction-sensitive string in messages.fa.js: it must ask for
// prompt checking WITHOUT claiming the device raises ectopic risk (it does not — pooled OR 1.06 vs
// non-pregnant controls; what is elevated is the proportion among pregnancies that do occur). The
// vectors below pin both halves, because a rewrite that keeps the urgency and drops the correction
// would read fine and be clinically wrong.

test('generateAlertItems: an IUD escalates the pregnancy alert tone and appends the check-sooner sentence', () => {
  const a = { possiblePregnancy: true, daysSinceShift: 5, pregnancySignalWithIud: true };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'possiblePregnancy');
  assert.equal(item.tone, 'warn', 'this is the one tone change in the function driven by contraception');
  assert.ok(item.text.includes('چون آی‌یودی داری، بهتره این بار زودتر بررسی کنی'));
  assert.ok(item.text.includes('۵ روزه'), 'the base sentence must survive alongside the suffix');
});

test('generateAlertItems: the escalation explicitly DENIES that an IUD raises ectopic risk', () => {
  const a = { possiblePregnancy: true, daysSinceShift: 5, pregnancySignalWithIud: true };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'possiblePregnancy');
  assert.ok(item.text.includes('خود آی‌یودی خطر بارداری خارج‌رحمی رو بالا نمی‌بره'),
    'without this correction the message repeats a common and harmful misconception');
  assert.ok(item.text.includes('به احتمال زیاد چیزی نیست'),
    'and the proportionality clause is what keeps it from reading as an emergency');
});

test('generateAlertItems: the calendar-only alert gets the same escalation', () => {
  const a = { unusuallyLongCycle: true, pregnancySignalWithIud: true };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'unusuallyLongCycle');
  assert.equal(item.tone, 'warn');
  assert.ok(item.text.includes('چون آی‌یودی داری'));
});

// A late period is exactly when a pregnancy test is the first step (added 2026-09-30). The alert used
// to say only "log your pregnancy status in Settings", and — unlike the BBT-based alert — carried no
// line about the signs that cannot wait (one-sided pain, bleeding, dizziness).
test('generateAlertItems: the long-cycle alert says to take a pregnancy test and names the urgent signs', () => {
  const item = generateAlertItems({ unusuallyLongCycle: true }, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'unusuallyLongCycle');
  assert.ok(item.text.includes('تست بارداری خونگی'), 'must tell her to take a home pregnancy test');
  assert.ok(item.text.includes('درد شدید یا یک‌طرفهٔ شکم'), 'must carry the same urgent-signs line as possiblePregnancy');
});

test('generateAlertItems: WITHOUT the flag both alerts stay info-toned and carry no IUD sentence', () => {
  for (const [a, id] of [
    [{ possiblePregnancy: true, daysSinceShift: 5 }, 'possiblePregnancy'],
    [{ unusuallyLongCycle: true }, 'unusuallyLongCycle'],
  ]) {
    const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === id);
    assert.equal(item.tone, 'info', `${id} must not be escalated for a user with no device`);
    assert.ok(!item.text.includes('آی‌یودی'), `${id} must not mention an IUD she does not have`);
  }
});

// --- Personalized phase-entry alerts (added 2026-09-02) --------------------------------------
// In-app mirror of notifications.js's personalized period_alert/pms_alert pushes — same
// personalizedPhaseSymptom() gate (see test/notifications.test.js for the pure-function coverage),
// appended here as a trailing sentence on the pre-existing card text.
const cramps3cycles = { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 3, premMean: 0.8, baseMean: 0.1 }] };
const cramps2cycles = { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 2, premMean: 0.8, baseMean: 0.1 }] };

test('generateAlertItems: periodAlert appends the personalized symptom+tip suffix once the cycle bar is met', () => {
  const a = { ...cramps3cycles, daysToNext: 1, predictionPending: false };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'periodAlert');
  assert.ok(item.text.includes('گرفتگی زیر شکم'), 'must name the recurring symptom');
  assert.ok(item.text.includes('گرم کردن شکم'), 'must include its self-care tip');
});

test('generateAlertItems: periodAlert stays generic below the cycle bar — no trailing sentence at all', () => {
  const a = { ...cramps2cycles, daysToNext: 1, predictionPending: false };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'periodAlert');
  assert.equal(item.text, 'این پیش‌بینی از تخمک‌گذاری تأییدشده‌ت (جهش دمای BBT) حساب شده، نه از میانگین تقویمی.');
});

test('generateAlertItems: pmsAlert appends the personalized symptom+tip suffix once the cycle bar is met', () => {
  const a = { ...cramps3cycles, daysToNext: 5, predictionPending: false, phase: 'pms' };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'pmsAlert');
  assert.ok(item.text.includes('گرفتگی زیر شکم'));
  assert.ok(item.text.includes('گرم کردن شکم'));
  assert.ok(item.text.includes('۵ روز تا پریود'), 'the pre-existing {days} sentence must survive alongside the suffix');
});

test('generateAlertItems: pmsAlert stays generic below the cycle bar', () => {
  const a = { ...cramps2cycles, daysToNext: 5, predictionPending: false, phase: 'pms' };
  const item = generateAlertItems(a, {}, '2026-08-24', false, 'jalali', null).find(i => i.id === 'pmsAlert');
  assert.equal(item.text, '۵ روز تا پریود. خیلی‌ها این روزها نوسان خلق یا علائم جسمی دارن؛ اگه تو هم داری، از همین روزهاست.');
});
