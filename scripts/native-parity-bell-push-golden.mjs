// Golden vectors for the bell's push (src/bellPush.js), replayed by BellPushTest.kt and BellPushTests.swift.
//   node scripts/native-parity-bell-push-golden.mjs
// writes test/fixtures/native-parity/bell-push-golden.json. Each run is a sequence of days: the cards in the bell, what
// she has read, and what bellPushStep answers, its state carried forward.
import { writeFileSync } from 'node:fs';
import { bellPushStep, bellPushText, cardsToAnnounce } from '../src/bellPush.js';
import { addISO } from '../src/date-core.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const BELL_PUSH_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/bell-push-golden.json`;
const START = '2026-03-01';
const card = (id, tone = 'info', title = id) => ({ id, tone, title, text: `${title}: text` });
const LONG = card('unusuallyLongCycle', 'info', 'این سیکل غیرمعمول طولانی شده');
const TIP = card('phase', 'plain', 'فاز فولیکولار');
const readOn = (offset, c) => ({ [`${addISO(START, offset)}:${c.id}`]: { title: c.title } });
const every = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

const RUNS = {
  'an unread card: days 0, 3 and 7, then silence': every(20, () => ({ cards: [LONG] })),
  'read on day 1: no more': every(10, i => ({ cards: [LONG], read: i >= 1 ? readOn(1, LONG) : {} })),
  'read in the app before it was ever announced: never': every(8, () => ({ cards: [LONG], read: readOn(-1, LONG) })),
  'a tip: once': every(10, () => ({ cards: [TIP] })),
  'a prevention card, back with every cycle, in another language: once ever': every(60, i => ({
    cards: i % 28 < 14 ? [card('preventWarning', 'signal', i < 28 ? 'یادآوری' : 'Reminder')] : [] })),
  'gone three days and back: the same news': every(9, i => ({ cards: i >= 1 && i <= 3 ? [] : [LONG] })),
  'gone eight days and back: new again': every(12, i => ({ cards: i >= 1 && i <= 8 ? [] : [LONG] })),
  'a second card later gets its own days': every(12, i => ({ cards: i < 4 ? [LONG] : [LONG, card('missedDoseNoBleed')] })),
  'the same id under another title is another card': every(3, i => ({ cards: [card('highlyIrregular', 'signal', i ? 'b' : 'a')] })),
};

export function buildBellPushGolden() {
  const runs = Object.entries(RUNS).map(([name, days]) => {
    let state = {};
    return { name, steps: days.map((d, i) => {
      const input = { cards: d.cards, read: d.read || {}, today: addISO(START, i) };
      const out = bellPushStep(state, input);
      state = out.state;
      return { ...input, due: out.due.map(c => c.id), state: out.state };
    }) };
  });
  const cards = [...['periodAlert', 'pmsAlert', 'fertileAlert', 'fertileUnconfirmed', 'dailyLogAlert', 'backupNudgeAlert', 'doctorVisit',
    'breastCheck', 'noPeriodAsk', 'preventWarning', 'profileMissing'].map(id => card(id)),
  ...['phase', 'insomnia_nudge', 'cognitive_load', 'physical_friction', 'bbt_action', 'blood_color_period', 'blood_color_spotting',
    'daily_quote'].map(id => card(id, 'plain'))];
  const announceCase = (on, phase, developmentallyNormal = false) => ({ on, phase, developmentallyNormal,
    ids: cardsToAnnounce(cards, { hasData: true, phase, developmentallyNormal }, Object.fromEntries(on.map(key => [key, true]))).map(c => c.id) });
  const announce = [announceCase([], 'luteal'),
    ...['menstrual', 'follicular', 'ovulation', 'luteal', 'pms'].flatMap(phase => ['period', 'pms', 'ovulation', 'coOccurrence'].map(key => announceCase([key], phase))),
    announceCase(['period', 'pms', 'ovulation', 'coOccurrence'], 'luteal', true)];
  const texts = [[LONG], [LONG, TIP]].map(due => ({ due, ...bellPushText(due) }));
  return JSON.stringify({ generatedBy: 'scripts/native-parity-bell-push-golden.mjs', cards, announce, texts, runs }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(BELL_PUSH_GOLDEN_PATH, buildBellPushGolden());
  console.log(`wrote ${BELL_PUSH_GOLDEN_PATH}`);
}
