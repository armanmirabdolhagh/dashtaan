// Per-cycle dismissals for the Insights notes (2026-10-14, : "she taps «تأیید و بستن», it
// should stay closed until the next cycle — don't keep nagging her").
//
// Until then every Insights note kept its "closed" state in component state, so it came back the
// next time the tab mounted or the app opened. A dismissal is now stored against the cycle it was
// made in (`a.lastStart`); a new period starts a new cycle and every note is eligible again, which
// is the moment her data has actually changed. Same model as the Calendar's
// `fertileNoteDismissedFor`, generalised to a map keyed by note id.
//
// UI state, like `seenTours`: persisted, reset on wipe, NOT in backups.

const NO_CYCLE = 'none'; // a note shown before any period is logged still closes, until one is
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NOTE_ID_LENGTH = 80;

function cycleKeyFor(lastStart) {
  return lastStart || NO_CYCLE;
}

/** Whether `noteId` was closed during the cycle that started on `lastStart`. */
export function isNoteDismissed(dismissedFor, noteId, lastStart) {
  return !!dismissedFor && dismissedFor[noteId] === cycleKeyFor(lastStart);
}

/**
 * The map after closing `noteId` in the current cycle. Entries from earlier cycles are dropped:
 * they can never match again, and dropping them keeps the stored map bounded by the number of notes.
 */
export function withNoteDismissed(dismissedFor, noteId, lastStart) {
  const key = cycleKeyFor(lastStart);
  const current = Object.entries(dismissedFor || {}).filter(([, v]) => v === key);
  return { ...Object.fromEntries(current), [noteId]: key };
}

/** Total: anything that is not a {noteId: cycleKey} map of strings is dropped, never thrown on. */
export function sanitizeNoteDismissals(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, key] of Object.entries(raw)) {
    if (id.length > MAX_NOTE_ID_LENGTH || typeof key !== 'string') continue;
    if (key === NO_CYCLE || ISO_DATE.test(key)) out[id] = key;
  }
  return out;
}
