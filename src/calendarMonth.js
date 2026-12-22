// Which month the calendar grid shows, and where prev/next go — for all three calendars.
// Pure: no React, no DOM, no i18n. Moved out of tabs/Calendar.jsx on 2026-09-25 so it can be unit-
// tested without mounting the app (three bugs lived here: Hijri cells wired to Jalali dates,
// Gregorian/Hijri opening on the wrong month, Hijri prev/next skipping months) and so the native
// Android/iOS calendars have one written-down rule to port instead of re-deriving it.
//
// THE MODEL. `vy`/`vm` is always a JALALI year/month cursor — the single source of truth for
// navigation, so switching calendar mid-navigation lands on a nearby month. Gregorian and Hijri
// PROJECT their month from it, sampling TODAY when the cursor is today's Jalali month (so the grid
// opens on the month holding today) and the Jalali 15th otherwise. After Gregorian/Hijri prev/next,
// the month is carried natively in `vNative` ({cal,y,m}): a projection alone cannot enumerate every
// Hijri month (a Hijri month is shorter than a Jalali one, so some contain no Jalali 15th). Any other
// cursor move passes no `native`, which clears it.
//
// `today` is an explicit input (never read from a clock here).
import { addISO, pad } from './date-core.js';
import { jalali } from './format.js';
import * as hijri from './hijri.js';

/**
 * @param {{calSystem:string, vy:number, vm:number, vNative:({cal:string,y:number,m:number}|null), today:string}} opts
 * @returns {{kind:'jalali'|'gregorian'|'hijri', year:number, month:number, total:number,
 *   firstDow:number, firstIso:string, cellIso:(d:number)=>string}}
 *   `year`/`month` are in the calendar shown. `firstDow` is the column (0..6) of day 1, counted from the
 *   grid's first weekday: `weekStart(kind)`.
 */
export function monthView({ calSystem, vy, vm, vNative, today }) {
  const todayParts = today.split('-').map(Number);
  const [tjy, tjm] = jalali.g2j(...todayParts);
  const sample = (vy === tjy && vm === tjm) ? todayParts : jalali.j2g(vy, vm, 15);
  const nativeOf = cal => (vNative && vNative.cal === cal) ? [vNative.y, vNative.m] : null;

  let kind = 'jalali', year = vy, month = vm, first = jalali.j2g(vy, vm, 1), total = jalali.daysIn(vy, vm);
  if (calSystem === 'hijri' && hijri.isAvailable()) {
    const cur = nativeOf('hijri') || hijri.g2h(...sample);
    const start = cur ? hijri.h2g(cur[0], cur[1], 1) : null;
    const len = cur ? hijri.daysIn(cur[0], cur[1]) : null;
    // A conversion this ICU cannot do drops to the Jalali grid rather than a broken month. The
    // isAvailable() guard is here, not only on the Settings toggle: a stored 'hijri' can outlive the
    // build that offered it (a backup restored onto a small-ICU phone, a WebView update).
    if (start && len) { kind = 'hijri'; [year, month] = cur; first = start; total = len; }
  } else if (calSystem === 'gregorian') {
    const [gy, gm] = nativeOf('gregorian') || sample;
    kind = 'gregorian'; year = gy; month = gm; first = [gy, gm, 1]; total = new Date(gy, gm, 0).getDate();
  }
  const firstIso = `${first[0]}-${pad(first[1])}-${pad(first[2])}`;
  const firstDow = (new Date(first[0], first[1] - 1, first[2]).getDay() - weekStart(kind) + 7) % 7;
  // Every month is a run of consecutive days, so ONE mapping serves every calendar — the per-branch
  // mapping this replaced had no Hijri case and wired Hijri cells to Jalali dates.
  const cellIso = d => addISO(firstIso, d - 1);
  return { kind, year, month, total, firstDow, firstIso, cellIso };
}

/**
 * The grid's first weekday, as a JS getDay() number (0 = Sunday, 6 = Saturday). Gregorian is
 * Sunday-first (a maintainers' decision, 2026-12-22: an English Gregorian month read S S M T W T F, which looks wrong
 * to anyone who uses that calendar). Jalali and Hijri stay Saturday-first. Twin of the native apps'
 * CalendarMonth.weekStart.
 */
export function weekStart(kind) {
  return kind === 'gregorian' ? 0 : 6;
}

/**
 * The seven column labels in grid order (`weekStart(kind)` first). format.js's weekdayNames() lists
 * Jalali names Saturday-first and Gregorian/Hijri names Sunday-first (ICU's order), so only Hijri,
 * a Sunday-ordered list on a Saturday-first grid, is rotated; unrotated, every Saturday column was
 * labelled Sunday (2026-10-31). Twin of the native apps' CalendarMonth.weekdayLabels.
 */
export function toGridWeekdays(kind, names) {
  return kind === 'hijri' ? [names[6], ...names.slice(0, 6)] : names;
}

/**
 * The cursor one month away from `view`, in the calendar on screen: `{vy, vm, native}` to pass to
 * setV. The Jalali cursor follows to the month holding the target's 15th.
 */
export function stepMonth(view, { vy, vm }, dir) {
  let y = view.year, m = view.month + dir;
  if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
  if (view.kind === 'hijri') {
    const mid = hijri.h2g(y, m, 15);
    if (mid) { const [jy, jm] = jalali.g2j(...mid); return { vy: jy, vm: jm, native: { cal: 'hijri', y, m } }; }
  } else if (view.kind === 'gregorian') {
    const [jy, jm] = jalali.g2j(y, m, 15);
    return { vy: jy, vm: jm, native: { cal: 'gregorian', y, m } };
  }
  if (dir < 0) return vm === 1 ? { vy: vy - 1, vm: 12, native: null } : { vy, vm: vm - 1, native: null };
  return vm === 12 ? { vy: vy + 1, vm: 1, native: null } : { vy, vm: vm + 1, native: null };
}

/**
 * The previous and next month's day numbers that fill the grid's first and last week rows
 * (2026-10-11 — the design Figma frame shows them; until then those cells were blank). `lead` are
 * the last `firstDow` days of the previous month, `trail` the first days of the next month up to
 * the end of the last row. Numbers only: these cells are not dates she can log on.
 */
export function adjacentDays(view, { vy, vm, calSystem, today }) {
  const p = stepMonth(view, { vy, vm }, -1);
  const prev = monthView({ calSystem, vy: p.vy, vm: p.vm, vNative: p.native, today });
  const lead = Array.from({ length: view.firstDow }, (_, i) => prev.total - view.firstDow + 1 + i);
  const trail = Array.from({ length: (7 - (view.firstDow + view.total) % 7) % 7 }, (_, i) => i + 1);
  return { lead, trail };
}
