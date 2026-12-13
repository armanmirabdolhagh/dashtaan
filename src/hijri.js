/* =============================================================================
   Hijri (Islamic) calendar — umm al-Qura, via ICU. Pure, no React.

   WHY THIS DELEGATES TO `Intl` INSTEAD OF HAND-ROLLING ARITHMETIC. `jalali` in format.js is ~20
   lines of integer maths and it is exactly right, because the Jalali calendar is an arithmetic
   solar calendar with one correct answer. The Hijri calendar is not one calendar:

     · islamic-umalqura — the umm al-Qura tables, the civil standard in Saudi Arabia and the Gulf,
       and what phones and operating systems in that region show. a deliberate product decision, 2026-08-24.
     · islamic-civil / islamic-tbla — tabular arithmetic approximations. Off by a day from
       umm al-Qura fairly often.
     · Purely observational local calendars, which no algorithm can reproduce at all.

   Writing our own would mean shipping the umm al-Qura month-length TABLE (1300-1600 AH) and
   maintaining it. ICU already has it and every engine this app runs on carries ICU. So: read the
   answer from `Intl`, and spend the effort on validation instead — test/hijri.test.js checks every
   day across a wide span against `Intl` directly, and round-trips h2g through g2h.

   ⚠️ AVAILABILITY IS NOT GUARANTEED. A small-ICU Android WebView may not know
   `islamic-umalqura`, and this app's audience is exactly those phones. `isAvailable()` probes once;
   every function returns null when it is false, and callers must treat null as "this calendar is
   not offered here" rather than rendering a broken date. That is why the Settings calendar toggle
   must ask `isAvailable()` before showing a Hijri option at all.
   ============================================================================= */

const CAL = 'islamic-umalqura';

// A fixed anchor with a known umm al-Qura answer, used to prove ICU really has this calendar
// rather than silently falling back to Gregorian — which is what a small-ICU build does, and which
// would otherwise look like a working Hijri calendar showing Gregorian dates.
const PROBE_UTC = Date.UTC(2026, 7, 24);   // 2026-08-24
const PROBE_EXPECT_YEAR = 1448;

let _fmt = null;
let _available = null;

function formatter() {
  if (_fmt) return _fmt;
  _fmt = new Intl.DateTimeFormat(`en-u-ca-${CAL}`, {
    day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  return _fmt;
}

export function isAvailable() {
  if (_available !== null) return _available;
  try {
    const parts = formatter().formatToParts(new Date(PROBE_UTC));
    const year = Number(parts.find(p => p.type === 'year')?.value);
    // The year check is the real test. A build without this calendar formats Gregorian instead and
    // would answer 2026 — a plausible-looking number that is not a Hijri year.
    _available = Number.isFinite(year) && Math.abs(year - PROBE_EXPECT_YEAR) <= 1;
  } catch {
    _available = false;
  }
  return _available;
}

// Gregorian -> Hijri. Returns [hy, hm, hd], or null when this build has no umm al-Qura calendar.
export function g2h(gy, gm, gd) {
  if (!isAvailable()) return null;
  try {
    const parts = formatter().formatToParts(new Date(Date.UTC(gy, gm - 1, gd)));
    const get = type => Number(parts.find(p => p.type === type)?.value);
    const out = [get('year'), get('month'), get('day')];
    return out.every(Number.isFinite) ? out : null;
  } catch { return null; }
}

// Hijri -> Gregorian. Returns [gy, gm, gd], or null.
//
// ICU formats one way only, so this inverts by estimate-then-walk. The estimate uses the mean
// Hijri year (~354.367 days) against the epoch 622-07-19 (1 Muharram 1 AH), which lands within a
// few days across the whole supported range; the walk then corrects exactly. Bounded at 60 steps
// so a pathological input can never spin — it returns null instead, same as an unavailable build.
const HIJRI_EPOCH_UTC = Date.UTC(622, 6, 19);
const MEAN_HIJRI_YEAR_MS = 354.36707 * 86400000;
const DAY_MS = 86400000;

export function h2g(hy, hm, hd) {
  if (!isAvailable()) return null;
  if (!Number.isFinite(hy) || !Number.isFinite(hm) || !Number.isFinite(hd)) return null;
  let t = HIJRI_EPOCH_UTC + ((hy - 1) * MEAN_HIJRI_YEAR_MS) + ((hm - 1) * 29.53 * DAY_MS) + ((hd - 1) * DAY_MS);
  t = Math.round(t / DAY_MS) * DAY_MS;
  for (let step = 0; step < 60; step++) {
    const d = new Date(t);
    const got = g2h(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (!got) return null;
    const [gy2, gm2, gd2] = got;
    if (gy2 === hy && gm2 === hm && gd2 === hd) {
      return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
    }
    // Compare as a single ordinal so the step direction is unambiguous across month/year edges.
    const want = hy * 10000 + hm * 100 + hd;
    const have = gy2 * 10000 + gm2 * 100 + gd2;
    t += (want > have ? 1 : -1) * DAY_MS;
  }
  return null;
}

// Length of a Hijri month, measured rather than tabulated: walk to the next month's first day.
// Umm al-Qura months are 29 or 30 days, but WHICH is table-driven and irregular, so anything that
// computes it arithmetically would be guessing.
export function daysIn(hy, hm) {
  const start = h2g(hy, hm, 1);
  if (!start) return null;
  const nextY = hm === 12 ? hy + 1 : hy;
  const nextM = hm === 12 ? 1 : hm + 1;
  const next = h2g(nextY, nextM, 1);
  if (!next) return null;
  return Math.round((Date.UTC(next[0], next[1] - 1, next[2]) - Date.UTC(start[0], start[1] - 1, start[2])) / DAY_MS);
}

// Test hook: forget the cached capability probe so a test can simulate a small-ICU build.
export function _resetAvailability() { _available = null; _fmt = null; }
