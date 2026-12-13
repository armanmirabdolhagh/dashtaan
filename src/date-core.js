/* =============================================================================
   Dashtan date core — the SINGLE source for ISO ("YYYY-MM-DD") day arithmetic.
   Pure, dependency-free, framework-free: no React, no JSX, no app imports. Both
   `engine.js` (which must stay standalone-loadable by the unit tests) and
   `format.js` (which ~20 UI modules import) pull their date helpers from here.

   WHY THIS FILE EXISTS. Until 2026-08-22 these six helpers were copy-pasted into
   engine.js AND format.js, and AGENTS.md carried a standing "any date fix goes in
   BOTH" gotcha. Nothing enforced that — unlike the DRSP catalog, which is also
   duplicated into the engine but is pinned by a sync test. The one date bug that
   ever mattered (the addISO DST day-repeat)
   happened to get fixed in both copies; the next one had no such guarantee.

   The original justification for duplicating was that engine.js had to have zero
   imports, back when the tests regex-sliced it out of App.jsx. That stopped being
   true when the engine became a real ES module (see test/extract-engine.js's own
   header) — importing THIS file keeps engine.js exactly as dependency-free as it
   was, since date-core.js imports nothing itself.

   Guarded by test/date-core-single-source.test.js, which fails if either consumer
   re-declares one of these locally.
   ============================================================================= */

export const pad = n => String(n).padStart(2, '0');

// dISO/todayISO stay LOCAL-time on purpose: "what day is it right now" must reflect
// the device's own calendar day, not UTC's. Only the day-STEPPING math below is
// UTC-anchored.
export const dISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// isoTime/addISO use UTC anchoring so day-arithmetic is immune to local DST
// transitions (Iran's now-abolished DST caused a real day to be repeated once a
// year, 2010-2022).
export const isoTime = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

export const addISO = (iso, n) => {
  const t = new Date(isoTime(iso) + n * 86400000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};

export const diff = (a, b) => Math.round((isoTime(b) - isoTime(a)) / 86400000);

// -----------------------------------------------------------------------------
// "Today", and the test hook that pins it.
//
// Unified here 2026-08-22. Previously engine.js's todayISO() honoured setToday()
// while format.js's did NOT — so a test that pinned the engine's today could still
// have a component read the REAL date through format.js and silently disagree with
// the engine on the same screen. No test does that today (setToday is only called
// from pure-engine tests), which is exactly why it was worth closing before one
// did. App behaviour is unchanged: __TODAY starts null and only setToday() ever
// writes it, and the app never calls setToday().
// -----------------------------------------------------------------------------
let __TODAY = null;
export const todayISO = () => __TODAY || dISO(new Date());
export function setToday(t) { __TODAY = t; } // test hook; app never calls this (uses real date)
export const _getRawToday = () => __TODAY; // raw value (may be null) so backtest() can save/restore exactly

// -----------------------------------------------------------------------------
// datesInYear — the day keys belonging to one calendar year, for the per-year
// delete added 2026-09-07 (decision D4).
//
// `yearOf` is INJECTED rather than computed here, and that is the whole reason
// this can live in date-core at all: which year a date falls in depends on the
// active calendar (Jalali vs Gregorian vs Hijri), and this file is deliberately
// calendar-agnostic — it knows ISO day arithmetic and nothing about calendars.
// Insights already has exactly that function (it needs it to label the year
// cards), so it passes its own down and the two can never disagree about which
// days a card represents and which days its trashcan removes. That agreement is
// the point: computing the range a second way here is how a delete ends up
// removing a different set of days than the card it sits on displays.
//
// Returns a SORTED array so the confirm text, the tombstones and any future
// undo all see the same order, and so a test can assert on it without sorting.
// Pure: reads nothing, writes nothing, no `today`.
export function datesInYear(days, year, yearOf) {
  if (!days || typeof days !== 'object' || typeof yearOf !== 'function') return [];
  const out = [];
  for (const iso of Object.keys(days)) {
    let y;
    try { y = yearOf(iso); } catch { continue; } // a malformed key must not take the whole delete down
    if (y === year) out.push(iso);
  }
  return out.sort();
}
