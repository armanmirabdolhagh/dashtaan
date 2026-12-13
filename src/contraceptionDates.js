// Correcting when the CURRENT contraception episode began (added 2026-11-18, user report: «فقط توی
// پروفایل می‌تونم بزنم که روزش میشه امروز»). A method button means "as of today"
// (App.jsx onContraceptionSet), so a user who records her method late had no way to say when she
// really started. `since` is not cosmetic: engine.js uses it to tell withdrawal bleeds from cycle
// bleeds and to exclude post-stop intervals, so a late entry misreads the days in between.
//
// Pure, no React — same posture as profileControls.js, so node:test can load it directly.
import { addISO } from './date-core.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// The window a corrected start date may fall in. The upper bound is today (a start date in the
// future is a plan, not a record). The lower bound is the day after the PREVIOUS episode began:
// earlier than that and the new method would have started before the old one did.
export function contraceptionSinceBounds(history, today) {
  const prev = Array.isArray(history) && history.length ? history[history.length - 1] : null;
  return { min: prev?.since ? addISO(prev.since, 1) : null, max: today };
}

// The saveAll patch for moving the current episode's start to `iso`, or null when refused.
// Refused: no active method, a malformed date, or a date outside contraceptionSinceBounds.
// If the previous episode is recorded as ending AFTER the corrected start, its end moves back to
// that start: the app models one method at a time, and the switch is what ended the old one.
export function contraceptionSincePatch({ contraception, history }, iso, today) {
  if (!contraception?.method || contraception.stoppedAt) return null;
  if (typeof iso !== 'string' || !ISO_DATE_RE.test(iso)) return null;
  const { min, max } = contraceptionSinceBounds(history, today);
  if (iso > max || (min && iso < min)) return null;
  const patch = { contraception: { ...contraception, since: iso } };
  const prev = Array.isArray(history) && history.length ? history[history.length - 1] : null;
  if (prev?.stoppedAt && prev.stoppedAt > iso) {
    patch.contraceptionHistory = [...history.slice(0, -1), { ...prev, stoppedAt: iso }];
  }
  return patch;
}
