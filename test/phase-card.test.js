// The card under the calendar on fertile days (forecast.js phaseCardKey, 2026-12-24). It replaced an 'ovulation' card that
// nobody could see (test/fertile-alert.test.js) and that said the egg had been released.
// Negative controls (run 2026-12-24): dropping `!a.contraception`, `!phaseClaimBlocked(a)` or `fertilityPromptApplies(a)` from
// phaseCardKey each fails the "stays quiet" vector; passing `phase` to <MicroInsight> fails the wiring vector.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const START = '2026-08-30';
const load = async () => ({ E: await import('../src/engine.js'), F: await import('../src/forecast.js') });
const LOCALES = ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];

/** 28-day cycles, 5 bleeding days each; the last starts on START. `extra` holds days of the current cycle by cycle day. */
function cardOn(E, F, cycleDay, { goal = 'track', cycleStage = null, contraception = null, events = null, pregnantSince = null, extra = {} } = {}) {
  const today = E.addISO(START, cycleDay - 1);
  const days = {};
  for (let c = -5; c <= 0; c++) for (let i = 0; i < 5; i++) days[E.addISO(START, c * 28 + i)] = { flow: 'medium' };
  for (const [cd, entry] of Object.entries(extra)) if (+cd <= cycleDay) days[E.addISO(START, cd - 1)] = entry;
  for (const iso of Object.keys(days)) if (iso > today) delete days[iso];
  E.setToday(today);
  try {
    const a = E.analyze(days, goal, cycleStage, false, null, pregnantSince, contraception, events);
    return { a, today, card: F.phaseCardKey(a, today) };
  } finally { E.setToday(null); }
}

test('the fertile card shows on the likely fertile days, and on no other day', async () => {
  const { E, F } = await load();
  const shown = [];
  for (let cd = 1; cd <= 28; cd++) {
    const { a, today, card } = cardOn(E, F, cd);
    assert.equal(card === 'fertile', cd > 5 && F.fertileDayKind(a, today) === 'likely', `cycle day ${cd}: ${card}`);
    if (card === 'fertile') shown.push(cd);
  }
  assert.ok(shown.length >= 5 && shown.includes(13), `days shown: ${shown}`);
  assert.equal(cardOn(E, F, 2).card, 'menstrual', 'a bleeding day keeps the period card');
});

test('once temperatures confirm ovulation the card moves on', async () => {
  const { E, F } = await load();
  const extra = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i + 6, { bbt: i + 6 <= 14 ? 36.4 : 36.8 }]));
  assert.equal(cardOn(E, F, 13, { extra }).card, 'fertile');
  const after = cardOn(E, F, 19, { extra });
  assert.equal(after.a.isOvulationConfirmed, true, 'fixture sanity');
  assert.equal(after.card, 'luteal');
});

test('the fertile card stays quiet where fertility must not be brought up', async () => {
  const { E, F } = await load();
  const pill = { method: 'shortActing', since: '2026-01-01' };
  const quiet = {
    'hormonal method': { contraception: pill },
    'hormonal method after a missed dose': { contraception: pill, events: { emergencyContraception: null, missedDose: { loggedOn: E.addISO(START, 11) } } },
    'pregnant': { pregnantSince: E.addISO(START, 1) },
    'first years of periods, only tracking': { cycleStage: 'new' },
  };
  for (const [who, opts] of Object.entries(quiet)) assert.notEqual(cardOn(E, F, 13, opts).card, 'fertile', who);
  assert.equal(cardOn(E, F, 13, { cycleStage: 'new', goal: 'prevent' }).card, 'fertile', 'her own goal choice lifts the adolescent gate');
  const { a, today } = cardOn(E, F, 13);
  for (const blocked of [{ noPeriodNote: 'x' }, { unusuallyLongCycle: true }, { recentPregnancyEnd: true }, { injectableLate: { daysLate: 3 } }]) {
    assert.notEqual(F.phaseCardKey({ ...a, ...blocked }, today), 'fertile', JSON.stringify(blocked));
  }
});

test('Calendar renders the card the rule picked', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Calendar.jsx'), 'utf8');
  assert.match(src, /<MicroInsight phase=\{phaseCardKey\(a, ?today\)\}\/>/);
});

test('no text tells her she is in an ovulation phase, whatever the engine says', async () => {
  const { E, F } = await load();
  const { a, today } = cardOn(E, F, 20);
  assert.equal(F.claimablePhase({ ...a, phase: 'ovulation' }), null);
  assert.equal(F.claimablePhase({ ...a, phase: 'luteal' }), 'luteal', 'control: other phases still pass');
  assert.equal(F.phaseCardKey({ ...a, phase: 'ovulation' }, today), null);
});

test('the fertile card has its own words in every language, and the ovulation-phase texts are gone', async () => {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  const bundles = LOCALES.map(l => [l, l === 'fa' ? MESSAGES_FA : JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', `${l}.json`), 'utf8'))]);
  const en = bundles.find(([l]) => l === 'en')[1];
  for (const [locale, b] of bundles) {
    for (const k of ['title', 'line1', 'line2', 'line3'].map(p => `insight.micro.fertile.${p}`)) {
      assert.ok(b[k], `${locale} ${k}`);
      if (locale !== 'en') assert.notEqual(b[k], en[k], `${locale} ${k} is still English`);
    }
    const PHASE_TEXTS = /^(insight\.micro|phase\.(label|explain)|phaseChip\.label|share|feed\.phaseT(ip|itle)|calendar\.phaseRemaining)\.ovulation(\.|$)/;
    assert.deepEqual(Object.keys(b).filter(k => PHASE_TEXTS.test(k)), [], locale);
  }
});
