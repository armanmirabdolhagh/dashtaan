// The in-app fertile-window card (feed.js 'fertileAlert') and the opt-in 'ovulation_alert' push.
//
// Until 2026-09-25 the card was gated on `a.phase === 'ovulation'`, which analyze() never returns in
// practice: without a confirmed shift the phase is 'follicular', and a shift is confirmed on the 3rd
// high temperature, after the confirmed window has closed. The first vector proves that on real
// engine output, so the reason for the rewrite stays checkable; the rest pin the new gate.
// Negative controls (run 2026-09-25): restoring `a.phase === 'ovulation'` as the card's condition
// fails the open-window and calendar-window vectors; dropping `fertileAlertAllowed` fails the
// contraception and adolescent vectors; dropping the emergency-contraception escape fails its line.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();
let generateAlertItems;
test('load feed.js', async () => {
  const out = await esbuild.build({
    stdin: { contents: `import { generateAlertItems } from '../src/feed.js'; globalThis.__fa = { generateAlertItems };`, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  ({ generateAlertItems } = globalThis.__fa);
});

const add = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const START = '2026-08-30';
function cycleDays({ bbtShiftOn = null, mucusFrom = null, mucusTo = null, logUntil }) {
  const days = {};
  for (const s of ['2026-05-10', '2026-06-07', '2026-07-05', '2026-08-02', START]) for (let i = 0; i < 5; i++) days[add(s, i)] = { flow: 'medium', _m: 1 };
  for (let cd = 6; cd <= logUntil; cd++) {
    const iso = add(START, cd - 1), d = days[iso] || { _m: 1 };
    if (bbtShiftOn) d.bbt = cd < bbtShiftOn ? 36.30 + (cd % 3) * 0.03 : 36.75;
    if (mucusFrom && cd >= mucusFrom && cd <= mucusTo) d.mucus = 'eggwhite';
    days[iso] = d;
  }
  return days;
}
function analyzeOn(cd, days, goal = 'prevent', extra = []) {
  api.setToday(add(START, cd - 1));
  const a = api.analyze(days, goal, ...extra);
  api.setToday(null);
  return a;
}
const cardOn = (a, cd) => !!generateAlertItems(a, {}, add(START, cd - 1), false, 'jalali', null).find(i => i.id === 'fertileAlert');

test('the engine never reports phase "ovulation" across a whole cycle — why the old gate was dead', () => {
  const phases = [];
  for (let cd = 6; cd <= 27; cd++) phases.push(analyzeOn(cd, cycleDays({ bbtShiftOn: 15, mucusFrom: 11, mucusTo: 14, logUntil: cd })).phase);
  assert.ok(!phases.includes('ovulation'), `phases seen: ${[...new Set(phases)].join(',')}`);
});

test('the card shows every day her logged signs keep the window open, and not after the shift confirms', () => {
  const shown = [];
  for (let cd = 8; cd <= 22; cd++) {
    const a = analyzeOn(cd, cycleDays({ bbtShiftOn: 16, mucusFrom: 11, mucusTo: 15, logUntil: cd }));
    shown.push(`${cd}:${a.ovulationStatus[0]}${cardOn(a, cd) ? '+' : '-'}`);
  }
  const pendingDays = shown.filter(s => s.includes(':p'));
  assert.ok(pendingDays.length >= 3, 'fixture sanity: several pending days');
  assert.ok(pendingDays.every(s => s.endsWith('+')), `card missing on a pending day: ${shown.join(' ')}`);
  assert.ok(shown.filter(s => s.includes(':c')).every(s => s.endsWith('-')), `card after confirmation: ${shown.join(' ')}`);
});

test('a calendar-estimate window shows the card for an adult, and not outside the window', () => {
  const days = cycleDays({ logUntil: 5 });
  const a = analyzeOn(12, days, 'track');
  assert.ok(a.fertileStart <= add(START, 11) && add(START, 11) <= a.fertileEnd, 'fixture sanity: day 12 is in the calendar window');
  assert.equal(cardOn(a, 12), true);
  const early = analyzeOn(6, days, 'track');
  assert.equal(cardOn(early, 6), false, 'day 6 is before the window');
});

test('hormonal contraception suppresses the card unless a missed dose or emergency contraception re-opened the risk', () => {
  const days = cycleDays({ logUntil: 5 });
  const base = analyzeOn(12, days, 'track');
  assert.equal(cardOn({ ...base, contraception: true, missedDoseActive: false }, 12), false);
  assert.equal(cardOn({ ...base, contraception: true, missedDoseActive: true }, 12), true);
  assert.equal(cardOn({ ...base, contraception: true, emergencyContraceptionActive: true }, 12), true);
});

test('a developmentally-normal adolescent on «شناخت بدن» gets no unprompted fertility card; her own goal lifts it', () => {
  const days = cycleDays({ logUntil: 5 });
  const base = analyzeOn(12, days, 'track');
  assert.equal(cardOn({ ...base, developmentallyNormal: true, trackingGoal: 'track' }, 12), false);
  assert.equal(cardOn({ ...base, developmentallyNormal: true, trackingGoal: 'prevent' }, 12), true);
});

test('predictions suspended (pregnant/postpartum) → no card', () => {
  const base = analyzeOn(12, cycleDays({ logUntil: 5 }), 'track');
  assert.equal(cardOn({ ...base, predictionsSuspended: true }, 12), false);
});

// 2026-12-05 (the maintainers, after worklist item 2a): when the window opens on a period day — a short cycle — the
// card that day says so (`feed.alert.fertileAlert.textOnPeriod`). The variant says «از امروز», so it is only
// for the window's first day; later days keep the usual text.
test('the fertile card on a short cycle: the bleeding-day text on the first day, the usual text after', () => {
  const L = 18, cur = '2026-08-30', days = {};
  for (let c = 6; c >= 0; c--) for (let i = 0; i < 4; i++) days[add(cur, -c * L + i)] = { flow: 'medium', _m: 1 };
  const on = cd => {
    const today = add(cur, cd - 1);
    api.setToday(today);
    const a = api.analyze(days, 'prevent', null);
    api.setToday(null);
    return { a, card: generateAlertItems(a, {}, today, false, 'jalali', null).find(i => i.id === 'fertileAlert') };
  };
  const d1 = on(1);
  assert.equal(d1.a.fertileStart, cur, 'fixture: the window opens on cycle day 1');
  assert.equal(d1.a.phase, 'menstrual', 'fixture: she is bleeding');
  assert.ok(d1.card, 'the card shows on the first day');
  assert.match(d1.card.text, /^روزهای باروریت از امروز شروع شده، با اینکه پریودی\./);
  const d3 = on(3);
  assert.ok(d3.card, 'the card still shows on day 3');
  assert.match(d3.card.text, /^روزهای باروریت شروع شده؛/, 'not the first day: the usual text');
});

// 2026-12-05 (the maintainers, closing worklist item 2b's open copy line): a user avoiding pregnancy whose cycles are
// irregular and who has logged no sign gets the whole shortest−19 … longest−11 window, often three weeks. The
// card then says WHY it is so long and what would shorten it (`feed.alert.fertileAlert.textIrregular`):
// conservative mode, a 'calendar' basis, `regularity === 'irregular'`. The title is unchanged, and the
// bleeding-day text keeps priority on the window's first day.
const fromIntervals = (ints, cur, extra = {}) => {
  const days = {}; const starts = [cur]; let s = cur;
  for (let k = ints.length - 1; k >= 0; k--) { s = add(s, -ints[k]); starts.unshift(s); }
  for (const st of starts) for (let i = 0; i < 4; i++) days[add(st, i)] = { flow: 'medium', _m: 1 };
  return Object.assign(days, extra);
};
const cardFor = (days, goal, cur, cd) => {
  const today = add(cur, cd - 1);
  api.setToday(today);
  const a = api.analyze(days, goal, null);
  api.setToday(null);
  return { a, card: generateAlertItems(a, {}, today, false, 'jalali', null).find(i => i.id === 'fertileAlert') };
};
const IRREGULAR = [26, 34, 29, 24, 36, 31];
const IRREGULAR_TEXT = /^طول سیکل‌هات خیلی با هم فرق داره، برای همین تقویم به‌تنهایی نمی‌تونه این بازه رو کوتاه‌تر کنه/;
const USUAL_TEXT = /^روزهای باروریت شروع شده؛/;

test('the fertile card: irregular + avoiding + calendar-only → the irregular text, title unchanged', () => {
  const cur = '2026-08-30', days = fromIntervals(IRREGULAR, cur);
  for (const cd of [5, 10]) {
    const { a, card } = cardFor(days, 'prevent', cur, cd);
    assert.equal(a.regularity, 'irregular', 'fixture: irregular');
    assert.equal(a.fertileWindowMode, 'conservative', 'fixture: conservative');
    assert.equal(a.phase === 'menstrual', false, 'fixture: not a period day');
    assert.ok(card, `the card shows on day ${cd}`);
    assert.match(card.text, IRREGULAR_TEXT, `day ${cd}: the irregular text`);
    const usual = cardFor(fromIntervals([28, 28, 29, 28, 27, 28], cur), 'prevent', cur, 9).card;
    assert.ok(usual, 'fixture: a regular user\'s card');
    assert.equal(card.title, usual.title, 'the title does not change');
  }
});

test('the fertile card: the irregular text needs all three — conservative, calendar basis, irregular', () => {
  const cur = '2026-08-30';
  const track = cardFor(fromIntervals(IRREGULAR, cur), 'track', cur, 12);
  assert.equal(track.a.fertileWindowMode, 'estimate', 'fixture: estimate mode');
  assert.ok(track.card, 'fixture: the track card shows');
  assert.match(track.card.text, USUAL_TEXT, 'estimate mode: the usual text');
  const regular = cardFor(fromIntervals([28, 28, 29, 28, 27, 28], cur), 'prevent', cur, 9);
  assert.equal(regular.a.regularity, 'regular', 'fixture: regular');
  assert.ok(regular.card);
  assert.match(regular.card.text, USUAL_TEXT, 'regular cycles: the usual text');
  const signs = cardFor(fromIntervals(IRREGULAR, cur, { [add(cur, 7)]: { mucus: 'eggwhite', _m: 1 } }), 'prevent', cur, 9);
  assert.equal(signs.a.ovulationStatus, 'pending', 'fixture: a logged sign makes the window rest on signs');
  assert.ok(signs.card);
  assert.match(signs.card.text, USUAL_TEXT, 'signs logged: the usual text (mucus does not shorten this window)');
});

test('the fertile card: on an irregular short cycle the bleeding-day text keeps priority on the first day', () => {
  const cur = '2026-08-30', days = fromIntervals([18, 26, 20, 30, 19, 27], cur);
  const d1 = cardFor(days, 'prevent', cur, 1);
  assert.equal(d1.a.regularity, 'irregular', 'fixture: irregular');
  assert.equal(d1.a.fertileStart, cur, 'fixture: opens on day 1');
  assert.equal(d1.a.phase, 'menstrual', 'fixture: bleeding');
  assert.ok(d1.card);
  assert.match(d1.card.text, /^روزهای باروریت از امروز شروع شده، با اینکه پریودی\./, 'day 1: the bleeding-day text');
  const d6 = cardFor(days, 'prevent', cur, 6);
  assert.ok(d6.card);
  assert.match(d6.card.text, IRREGULAR_TEXT, 'later days: the irregular text');
});

// 2026-12-05 fix-up: if she is ALREADY logging temperature this cycle (the window is held open for the
// shift, `heldForShift`), "if you log your morning temperature" is the wrong advice — she does. The card then
// reads `feed.alert.fertileAlert.textIrregularLogging` («… ادامه بده …»), a complete key of its own.
test('the fertile card: irregular calendar-only AND temperature logged this cycle → the keep-logging text', () => {
  const cur = '2026-08-30', days = fromIntervals(IRREGULAR, cur);
  for (let i = 4; i < 9; i++) days[add(cur, i)] = { ...(days[add(cur, i)] || {}), bbt: 36.4, _m: 1 };
  for (const cd of [5, 10]) {
    const { a, card } = cardFor(days, 'prevent', cur, cd);
    assert.ok(a.bbtLoggedThisCycle > 0, 'fixture: temperatures logged this cycle');
    assert.equal(a.ovulationStatus, 'early', 'fixture: no shift yet, the window rests on the calendar');
    assert.ok(card, `the card shows on day ${cd}`);
    assert.match(card.text, /ثبت دمای صبحت رو ادامه بده؛ دشتان بعد از تأیید تخمک‌گذاری بازه رو می‌بنده\.$/, `day ${cd}: keep logging`);
    assert.doesNotMatch(card.text, /اگه دمای صبحت رو ثبت کنی/, 'never "if you log" to a woman who already does');
  }
});
