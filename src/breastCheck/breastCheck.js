// Breast self-check («خودآزمایی سینه», added 2026-09-26) — the pure half: when the check is due,
// who the monthly reminder is offered to, and what a stored record may contain. No React, no
// storage, no display strings, so sw.js can reach it through notifications.js and node tests can
// load it directly. The page is tabs/BreastCheckPage.jsx; the guide prose is breastGuide.<locale>.js
// beside this file (designed 2026-09-26).
//
// FRAMING, which every constant below serves. A formal monthly self-exam has not been shown to
// lower breast-cancer mortality (Shanghai, ~266,000 women; the WHO/St Petersburg trial), so the
// feature is built as breast AWARENESS: know what is normal for you, notice a change, get it seen.
// Two consequences for this file: the reminder is opt-in and fires at most once per window (a
// ritual she is nagged into adds nothing the evidence supports), and nothing here ever produces an
// "all clear" state — `done` means "you checked", never "you are fine".
import { addISO, diff } from '../date-core.js';
import { genRecordId, MAX_ARCHIVE_RECORDS } from '../engine.js';

// ── Timing ─────────────────────────────────────────────────────────────────────────────────────
// Breast tissue is least swollen and tender a few days after a period ends, so that is when a
// change is easiest to feel — the "3 to 5 days after it ends" the Screening tab's breast tool
// already tells her. The window opens at the LATER of two anchors:
//   · period end + 3 — the guidance itself;
//   · period start + 7 — a floor for a period logged short. If she logs day 1 and day 2 and then
//     stops logging, `end` is day 2 and end+3 alone would open the window on day 5, likely still
//     mid-bleed. start+7 (cycle day 8) keeps it after a typical 5-day period either way.
// ⚠️ Both offsets implement published guidance; the exact day counts are a judgment call, not a
// measured optimum. See the constants provenance record's breast-check rows.
const DAYS_AFTER_PERIOD_END = 3;
const MIN_DAYS_AFTER_PERIOD_START = 7;
// A week: long enough that a reminder she misses on a busy day is still actionable, short enough
// to end before the premenstrual days when breasts swell again in a typical cycle.
const WINDOW_LENGTH_DAYS = 7;
// Past this many days since the last period STARTED, the cycle anchor is stale — a long PCOS
// cycle, amenorrhoea, a hormonal method that stops bleeding, menopause — and the schedule falls
// back to a fixed monthly rhythm. 45 bounds the longest stretch without a reminder to roughly a
// month and a half. ❌ Judgment call; no source gives a number for this.
const CYCLE_ANCHOR_MAX_DAYS = 45;
// "Once a month" when there is no cycle to follow.
const MONTHLY_INTERVAL_DAYS = 30;
// A check this recent satisfies the current window even if it predates the period, so a check on
// the last day of one cycle is not asked for again a week later. Short enough that a 21-day cycle
// (check on day 8, next window on day 8 of the next cycle) still gets its reminder.
const MIN_DAYS_BETWEEN_CHECKS = 20;

/** The most recent check date on or before `today`, or null. */
function latestCheckDate(checks, today) {
  let latest = null;
  for (const c of checks || []) {
    if (c && c.date && c.date <= today && (!latest || c.date > latest)) latest = c.date;
  }
  return latest;
}

/** The most recent bleed episode the engine classified as a PERIOD (spotting never anchors). */
function latestPeriodEpisode(bleedEpisodes, today) {
  let latest = null;
  for (const ep of bleedEpisodes || []) {
    if (ep && ep.classification === 'period' && ep.start <= today && (!latest || ep.start > latest.start)) latest = ep;
  }
  return latest;
}

const laterIso = (x, y) => (x > y ? x : y);

function cycleSchedule(period, lastCheck, today) {
  const base = { mode: 'cycle', lastCheck, nextDate: null, key: `cycle:${period.start}` };
  // Still bleeding (or logged bleeding today): the window cannot be placed until the period ends.
  if (today <= period.end) return { ...base, state: 'bleeding', windowStart: null, windowEnd: null };
  const windowStart = laterIso(addISO(period.end, DAYS_AFTER_PERIOD_END), addISO(period.start, MIN_DAYS_AFTER_PERIOD_START));
  const windowEnd = addISO(windowStart, WINDOW_LENGTH_DAYS - 1);
  const checkedThisCycle = !!lastCheck
    && (lastCheck >= period.start || diff(lastCheck, today) < MIN_DAYS_BETWEEN_CHECKS);
  let state;
  if (checkedThisCycle) state = 'done';
  else if (today < windowStart) state = 'upcoming';
  else if (today <= windowEnd) state = 'due';
  else state = 'missed';
  return { ...base, state, windowStart, windowEnd };
}

function monthlySchedule(lastCheck, since, today) {
  const anchor = lastCheck || since || null;
  // Never checked and no reminder date to count from: any day is as good as another.
  if (!anchor) return { mode: 'monthly', state: 'anytime', lastCheck, windowStart: null, windowEnd: null, nextDate: null, key: 'monthly:none' };
  const age = diff(anchor, today);
  // `since` in the future (a clock change, a restored backup): wait for it rather than guess.
  if (age < 0) return { mode: 'monthly', state: 'upcoming', lastCheck, windowStart: anchor, windowEnd: addISO(anchor, WINDOW_LENGTH_DAYS - 1), nextDate: anchor, key: `monthly:${anchor}` };
  if (lastCheck && age < MONTHLY_INTERVAL_DAYS) {
    const next = addISO(lastCheck, MONTHLY_INTERVAL_DAYS);
    return { mode: 'monthly', state: 'done', lastCheck, windowStart: next, windowEnd: addISO(next, WINDOW_LENGTH_DAYS - 1), nextDate: next, key: `monthly:${next}` };
  }
  // Windows repeat every MONTHLY_INTERVAL_DAYS from the anchor. With no check yet the anchor is
  // the day she switched the reminder on, so the first window opens that same day.
  const windowStart = addISO(anchor, Math.floor(age / MONTHLY_INTERVAL_DAYS) * MONTHLY_INTERVAL_DAYS);
  const windowEnd = addISO(windowStart, WINDOW_LENGTH_DAYS - 1);
  const due = today <= windowEnd;
  return {
    mode: 'monthly', state: due ? 'due' : 'missed', lastCheck, windowStart, windowEnd,
    nextDate: due ? windowStart : addISO(windowStart, MONTHLY_INTERVAL_DAYS), key: `monthly:${windowStart}`,
  };
}

/**
 * Where she is in the breast-check rhythm today.
 *
 * @param {object} input
 * @param {Array}  input.bleedEpisodes        analyze()'s classified bleed episodes
 * @param {boolean} input.predictionsSuspended analyze()'s pregnancy/postpartum flag
 * @param {Array}  input.checks               breast-check records (sanitized)
 * @param {?string} input.since               ISO date the reminder was switched on, or null
 * @param {string} input.today                ISO date
 * @returns {{mode:'cycle'|'monthly', state:'bleeding'|'upcoming'|'due'|'done'|'missed'|'anytime',
 *   windowStart:?string, windowEnd:?string, nextDate:?string, lastCheck:?string, key:string}}
 *   `key` names the current window; the reminder fires at most once per key.
 */
function breastCheckSchedule({ bleedEpisodes, predictionsSuspended, checks, since, today }) {
  if (typeof today !== 'string') throw new TypeError('breastCheckSchedule: today must be an ISO date string');
  const lastCheck = latestCheckDate(checks, today);
  const period = latestPeriodEpisode(bleedEpisodes, today);
  // Pregnancy and postpartum follow the monthly rhythm even with a period on file: the engine
  // suspends cycle predictions for exactly this stretch, and lochia is not a period.
  const cycleAnchored = !predictionsSuspended && period && diff(period.start, today) <= CYCLE_ANCHOR_MAX_DAYS;
  return cycleAnchored ? cycleSchedule(period, lastCheck, today) : monthlySchedule(lastCheck, since, today);
}

// ── Reminder ───────────────────────────────────────────────────────────────────────────────────
// Namespaced store key for the push's de-dupe, same category and reasoning as notifications.js's
// CO_OCCURRENCE_KEY: sw.js must read and write it without the main thread, a backup has no reason
// to carry it, and store.clear() already removes it on a wipe.
const BREAST_CHECK_ALERT_KEY = 'breastCheckAlert';
// Daytime only. A reminder to examine herself arriving at night is the wrong moment on every
// count, and the relay's evening wake-up (~20:30 Iran) still falls inside this range.
const BREAST_CHECK_ALERT_HOURS = [9, 21];

/**
 * Pure cadence decision for the push: ONE ping per window, never a repeat. The in-app item in the
 * notification center stays for the whole window; the lock screen hears about it once.
 */
function breastCheckAlertStep(state, schedule) {
  if (!schedule || schedule.state !== 'due') return { fire: false, write: false, state };
  if (state && state.key === schedule.key) return { fire: false, write: false, state };
  return { fire: true, write: true, state: { key: schedule.key } };
}

// ── Who the reminder is offered to ────────────────────────────────────────────────────────────
// An ALLOWLIST, so a life stage added later is excluded until someone decides otherwise.
// `menarche` is left out on purpose: developing breasts are lumpy, tender and uneven, breast cancer
// at that age is vanishingly rare, and a monthly prompt to hunt for lumps is how a normal body
// becomes a source of fear. She still gets the guide, with its adolescent section.
// `undisclosed` is IN, unlike the DRSP auto-start's allowlist, because this is not an automatic
// behaviour: nothing switches on unless she switches it on, and an adult who declined to state a
// life stage should not lose a reminder she asks for. It is also DECOY_PROFILE's value, so the
// decoy view shows the same switch a real profile does rather than a telltale gap.
const BREAST_CHECK_LIFE_STAGES = ['reproductive', 'perimenopause', 'pregnant', 'postpartum', 'undisclosed'];

/** Whether the monthly-reminder switch is shown. Needs a profile; fails closed on anything else. */
function breastCheckReminderOffered(profile, a) {
  if (!profile || !a) return false;
  if (a.developmentallyNormal) return false;
  return BREAST_CHECK_LIFE_STAGES.includes(profile.lifeStage);
}

/** Whether the adolescent framing applies: the same signals that withhold the reminder. */
function breastCheckAdolescent(profile, a) {
  return !!((a && a.developmentallyNormal) || (profile && profile.lifeStage === 'menarche'));
}

/**
 * The one way the reminder is switched on or off, shared by the page and Notification settings so
 * the two can never disagree about `breastCheckSince` — the anchor the monthly rhythm counts from.
 */
function withBreastCheckReminder(notifSettings, enabled, today) {
  return {
    ...notifSettings,
    breastCheck: !!enabled,
    breastCheckSince: enabled ? (notifSettings.breastCheckSince || today) : null,
  };
}

// ── Records ────────────────────────────────────────────────────────────────────────────────────
const BREAST_CHECK_RESULTS = ['usual', 'changed'];
const BREAST_CHECK_SIDES = ['right', 'left', 'both'];
// Order is display order. Mirrors the Screening tab's breast checklist, plus the armpit/collarbone
// and "something else" entries that checklist folds into other questions.
const BREAST_CHECK_SIGNS = ['lump', 'armpit', 'shape', 'skin', 'redness', 'nipple', 'discharge', 'pain', 'other'];
const BREAST_CHECK_NOTE_MAX = 280;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Keeps what this build understands and drops the rest PER RECORD, never the whole archive: a
 * backup from a later build with a new result value loses that one record, not her history. An
 * unknown sign id is dropped from its record the same way. Only a `changed` record may carry
 * signs, a side or a note.
 */
function sanitizeBreastChecks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    if (typeof r.date !== 'string' || !ISO_DATE_RE.test(r.date)) continue;
    if (!BREAST_CHECK_RESULTS.includes(r.result)) continue;
    const changed = r.result === 'changed';
    const signs = changed && Array.isArray(r.signs)
      ? BREAST_CHECK_SIGNS.filter(s => r.signs.includes(s))
      : [];
    out.push({
      id: (typeof r.id === 'string' && r.id) ? r.id : genRecordId(),
      date: r.date,
      result: r.result,
      signs,
      side: changed && BREAST_CHECK_SIDES.includes(r.side) ? r.side : null,
      note: changed && typeof r.note === 'string' ? r.note.trim().slice(0, BREAST_CHECK_NOTE_MAX) : '',
      // She has told the app she raised this change with a doctor. Clears the "next step" card for
      // this record only; it is not a verdict and nothing else reads it.
      followedUp: changed && r.followedUp === true,
      createdAt: (typeof r.createdAt === 'number' && isFinite(r.createdAt)) ? r.createdAt : Date.now(),
    });
  }
  return out.slice(-MAX_ARCHIVE_RECORDS);
}

/**
 * Adds today's record. One record per day: a second tap replaces the first (she tapped "as usual",
 * then noticed something). `replaceSameDay` is false under decoy, because a record the decoy view
 * cannot see must not be overwritten from it — the same rule as preserveDecoyHiddenNested.
 */
function addBreastCheck(records, entry, { today, replaceSameDay }) {
  const record = { ...entry, id: genRecordId(), date: today, createdAt: Date.now() };
  const kept = replaceSameDay ? records.filter(r => r.date !== today) : records;
  return sanitizeBreastChecks([...kept, record]);
}

/**
 * The reminder's state as it travels in a backup: `{enabled, since}`. Notification settings are
 * otherwise NOT in backups; this one is, because the archive it serves is, and a restored history
 * with its reminder silently off is the "I switched phones and it stopped reminding me" failure.
 * Returns undefined for anything unusable, which tells the restore to leave the device alone.
 */
function sanitizeBreastCheckReminder(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.enabled !== 'boolean') return undefined;
  const since = typeof raw.since === 'string' && ISO_DATE_RE.test(raw.since) ? raw.since : null;
  return { enabled: raw.enabled, since: raw.enabled ? since : null };
}

/** Applies a restored reminder state to this device's notification settings. */
function withRestoredBreastCheckReminder(notifSettings, reminder, today) {
  return { ...notifSettings, breastCheck: reminder.enabled, breastCheckSince: reminder.enabled ? (reminder.since || today) : null };
}

/** Marks one `changed` record as raised with a doctor. Unknown ids leave the archive unchanged. */
function markBreastCheckFollowedUp(records, id) {
  return sanitizeBreastChecks(records.map(r => (r.id === id && r.result === 'changed' ? { ...r, followedUp: true } : r)));
}

export {
  sanitizeBreastCheckReminder, withRestoredBreastCheckReminder,
  markBreastCheckFollowedUp,
  breastCheckSchedule, breastCheckAlertStep, breastCheckReminderOffered, breastCheckAdolescent,
  withBreastCheckReminder, sanitizeBreastChecks, addBreastCheck,
  BREAST_CHECK_ALERT_KEY, BREAST_CHECK_ALERT_HOURS, BREAST_CHECK_LIFE_STAGES,
  BREAST_CHECK_RESULTS, BREAST_CHECK_SIDES, BREAST_CHECK_SIGNS, BREAST_CHECK_NOTE_MAX,
  DAYS_AFTER_PERIOD_END, MIN_DAYS_AFTER_PERIOD_START, WINDOW_LENGTH_DAYS, CYCLE_ANCHOR_MAX_DAYS,
  MONTHLY_INTERVAL_DAYS, MIN_DAYS_BETWEEN_CHECKS,
};
