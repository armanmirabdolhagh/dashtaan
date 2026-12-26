// The bell's cards, announced on the phone (2026-12-23, the maintainers: everything in the bell should also reach her phone).
// Pure, so the cadence is testable without a clock, a worker or a store. Ported to BellPush.kt / BellPush.swift;
// test/fixtures/native-parity/bell-push-golden.json holds the three to the same answers.
//
// ONE notification a day at most, whatever is new, in the cards' own words. `hideContent` (on by default) replaces them
// with the hidden text, as it does for every other notification.
//
// It stops by itself: a card is announced the day it appears, then on days 3 and 7 while she has not read it; an everyday
// tip once. A card that comes back within a week of leaving is the same news, not new news. SEND_ONCE cards are sent once ever. The health, method, cycle and
// profile cards have no switch of their own (the maintainers: these are rare), but with every reminder switch off all is silent.
import { diff } from './date-core.js';
import { claimablePhase } from './forecast.js';
import { t } from './i18n.js';

const ALERT_SEND_DAYS = [0, 3, 7];
const FIRST_DAY_ONLY = [0];
const REARM_AFTER_DAYS = 7;

// These have a notification of their own.
const HAS_OWN_PUSH = ['periodAlert', 'pmsAlert', 'fertileAlert', 'dailyLogAlert', 'backupNudgeAlert', 'doctorVisit', 'daily_quote', 'breastCheck'];

// Every reminder switch she has. All off means she wants no notifications.
const REMINDER_SWITCHES = ['period', 'pms', 'ovulation', 'dailyLog', 'doctorVisit', 'backupNudge', 'staleAppWarning', 'dailyQuote',
  'coOccurrence', 'habitNudge', 'breastCheck'];

// The cards that follow one of her switches (the maintainers, 2026-12-23: the tips belong under the switches she already has).
const SWITCH_OF = {
  fertileUnconfirmed: 'ovulation', bbt_action: 'ovulation',
  blood_color_period: 'period', blood_color_spotting: 'period',
  insomnia_nudge: 'coOccurrence', cognitive_load: 'coOccurrence', physical_friction: 'coOccurrence',
};
// No 'pms': that switch already sends its own notification the day the phase begins.
const PHASE_TIP_SWITCH = { menstrual: 'period', follicular: 'ovulation', luteal: 'ovulation' };

// These return with every cycle in the same words, so a repeat tells her nothing new (the maintainers, 2026-12-24). They stay in the bell.
const SEND_ONCE = ['preventWarning', 'predictionPending', 'missingData', 'lowAdherence', 'blood_color_period', 'blood_color_spotting'];

// The only tips sent to a girl in her first years (developmentallyNormal): one explains what she sees, one answers cramps
// she logged. The others tell her how she may feel, and an unprompted one is never sent to her (personalizedPhaseSymptom).
const TIPS_FOR_GIRLS = ['blood_color_period', 'blood_color_spotting', 'physical_friction'];

const isTip = card => card.tone === 'plain';
const sendDays = card => (isTip(card) || SEND_ONCE.includes(card.id) ? FIRST_DAY_ONLY : ALERT_SEND_DAYS);

export function cardsToAnnounce(cards, a, settings) {
  if (!REMINDER_SWITCHES.some(key => settings[key])) return [];
  return cards.filter(card => {
    if (HAS_OWN_PUSH.includes(card.id)) return false;
    if (isTip(card) && a.developmentallyNormal && !TIPS_FOR_GIRLS.includes(card.id)) return false;
    const key = card.id === 'phase' ? PHASE_TIP_SWITCH[claimablePhase(a)] : SWITCH_OF[card.id];
    return key ? !!settings[key] : !isTip(card);
  });
}

// A hash, not the title: the native apps keep this beside a notification plan that opens without her PIN.
function hashOf(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return String(h);
}

// A SEND_ONCE card goes by its id alone, so a new language does not make it new.
const cardHash = card => hashOf(SEND_ONCE.includes(card.id) ? card.id : `${card.id}|${card.title}`);
const SEND_ONCE_HASHES = SEND_ONCE.map(hashOf);

// She marked this card read on or after the day it was first announced, or in the week before it.
function wasRead(card, read, since) {
  return Object.entries(read || {}).some(([key, entry]) => key.slice(11) === card.id && entry?.title === card.title
    && diff(key.slice(0, 10), since) < REARM_AFTER_DAYS);
}

/** state: { [cardHash]: { since, last, read } }. Returns { due, state }: the cards to announce today. */
export function bellPushStep(state, { cards, read, today }) {
  const next = Object.fromEntries(Object.entries(state || {})
    .filter(([hash, e]) => {
      const gone = diff(e.last, today);
      return SEND_ONCE_HASHES.includes(hash) || (gone >= 0 && gone < REARM_AFTER_DAYS);
    }));
  const due = [];
  for (const card of cards) {
    const hash = cardHash(card);
    const since = next[hash]?.since ?? today;
    const isRead = !!next[hash]?.read || wasRead(card, read, since);
    next[hash] = { since, last: today, read: isRead };
    if (sendDays(card).includes(diff(since, today)) && !isRead) due.push(card);
  }
  return { due, state: next };
}

/** One card in its own words; several as a list of their titles, in the bell's order. */
export function bellPushText(due) {
  if (due.length === 1) return { title: due[0].title, body: due[0].text };
  return { title: t('notif.hideContent.title'), body: due.map(card => card.title).join('\n') };
}
