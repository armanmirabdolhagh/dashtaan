// The three calendars for the native apps, as data, and the month grid's rules as golden vectors.
//   node scripts/native-calendar.mjs
// Writes, from the PWA's own src/hijri.js, src/format.js and src/calendarMonth.js:
//   android-native/app/src/main/assets/calendar.json, ios-native/Dashtan/Resources/calendar.json
//     · hijriMonthStarts: the Gregorian date each umm al-Qura month begins on, for a span of Hijri
//       years, read from ICU exactly as the PWA reads it. The native apps look dates up in this table
//       instead of asking the phone's own calendar, so a Hijri date can never differ between the PWA
//       and a native app (Android's java.time and ICU are separate umm al-Qura implementations).
//     · names[locale]: Gregorian and Hijri month names and narrow weekdays as the PWA's Intl gives
//       them (format.js monthNames/weekdayNames). Jalali names stay bundle keys, as in the PWA.
//   test/fixtures/native-parity/calendar-golden.json — what monthView/stepMonth/adjacentDays and
//     the Calendar title return over two years of prev/next from a few starting days, in each
//     calendar, and fmtDate in every calendar and locale. CalendarMonthGoldenTest.kt and
//     CalendarMonthGoldenTests.swift must agree.
// test/native-parity-golden.test.js fails npm test when any of these is stale.
import { registerBundle } from '../src/i18n.js';
import { bundles, LOCALES } from './native-i18n.mjs';
import * as hijri from '../src/hijri.js';
import { monthNames, weekdayNames, fmtDate, setLocale, jalali, toLocaleDigits } from '../src/format.js';
import { monthView, stepMonth, adjacentDays } from '../src/calendarMonth.js';

export const TARGETS = ['android-native/app/src/main/assets/calendar.json', 'ios-native/Dashtan/Resources/calendar.json'];
export const GOLDEN = 'test/fixtures/native-parity/calendar-golden.json';
// AH 1356 begins in 1937, AH 1501 in 2077: every date this app can plausibly hold.
export const HIJRI_FIRST_YEAR = 1356;
export const HIJRI_LAST_YEAR = 1500;
const iso = ([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function withLocale(l, fn) { setLocale(l); try { return fn(); } finally { setLocale('fa'); } }

export function buildCalendarData() {
  if (!hijri.isAvailable()) throw new Error('this node has no umm al-Qura calendar (needs full ICU)');
  const starts = [];
  for (let y = HIJRI_FIRST_YEAR; y <= HIJRI_LAST_YEAR + 1; y++) {
    for (let m = 1; m <= 12; m++) {
      if (y === HIJRI_LAST_YEAR + 1 && m > 1) break; // the month after the last one, to bound its length
      const g = hijri.h2g(y, m, 1);
      if (!g) throw new Error(`no Gregorian date for ${y}-${m}-1`);
      starts.push(iso(g));
    }
  }
  const b = bundles();
  for (const l of LOCALES.slice(1)) registerBundle(l, b[l]);
  const names = {};
  for (const l of LOCALES) {
    names[l] = withLocale(l, () => ({
      gregorianMonths: monthNames('gregorian'), hijriMonths: monthNames('hijri'),
      gregorianWeekdays: weekdayNames('gregorian'), hijriWeekdays: weekdayNames('hijri'),
    }));
  }
  return { hijriFirstYear: HIJRI_FIRST_YEAR, hijriMonthStarts: starts, names };
}

function title(view) {
  const label = view.kind === 'hijri' ? monthNames('hijri')[view.month - 1]
    : view.kind === 'gregorian' ? `${monthNames('gregorian')[view.month - 1]} ${view.year}` : monthNames('jalali')[view.month - 1];
  const year = view.kind === 'hijri' ? toLocaleDigits(view.year) : view.kind === 'gregorian' ? null : toLocaleDigits(view.year);
  return { label, year };
}

export function buildCalendarGolden() {
  const b = bundles();
  for (const l of LOCALES.slice(1)) registerBundle(l, b[l]);
  const todays = ['2026-10-23', '2026-03-20', '2025-12-31', '2027-02-28'];
  const walks = [];
  for (const calSystem of ['jalali', 'gregorian', 'hijri']) {
    for (const today of todays) {
      const [tjy, tjm] = jalali.g2j(...today.split('-').map(Number));
      for (const dir of [1, -1]) {
        let cur = { vy: tjy, vm: tjm, native: null };
        const steps = [];
        for (let k = 0; k < 26; k++) {
          const v = monthView({ calSystem, vy: cur.vy, vm: cur.vm, vNative: cur.native, today });
          const adj = adjacentDays(v, { vy: cur.vy, vm: cur.vm, calSystem, today });
          steps.push({ cursor: cur, kind: v.kind, year: v.year, month: v.month, total: v.total, firstDow: v.firstDow,
            firstIso: v.firstIso, lead: adj.lead, trail: adj.trail, title: withLocale('fa', () => title(v)) });
          cur = stepMonth(v, { vy: cur.vy, vm: cur.vm }, dir);
        }
        walks.push({ calSystem, today, dir, steps });
      }
    }
  }
  const dates = ['2026-10-23', '2026-03-21', '2025-01-01', '2024-02-29', '2030-07-15', '1999-12-31', '2026-08-24'];
  const formats = [];
  for (const l of LOCALES) for (const cal of ['jalali', 'gregorian', 'hijri']) for (const d of dates) {
    formats.push({ locale: l, calSystem: cal, iso: d,
      plain: withLocale(l, () => fmtDate(d, cal)), withYear: withLocale(l, () => fmtDate(d, cal, { withYear: true })) });
  }
  const titles = [];
  for (const l of LOCALES) {
    const v = withLocale(l, () => monthView({ calSystem: 'gregorian', vy: 1405, vm: 8, vNative: null, today: '2026-10-23' }));
    const h = withLocale(l, () => monthView({ calSystem: 'hijri', vy: 1405, vm: 8, vNative: null, today: '2026-10-23' }));
    titles.push({ locale: l, gregorian: withLocale(l, () => title(v)), hijri: withLocale(l, () => title(h)) });
  }
  return { generatedBy: 'scripts/native-calendar.mjs', walks, formats, titles };
}

export function buildFiles() {
  const data = JSON.stringify(buildCalendarData()) + '\n';
  const files = Object.fromEntries(TARGETS.map(t => [t, data]));
  files[GOLDEN] = JSON.stringify(buildCalendarGolden(), null, 1) + '\n';
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = await import('node:fs');
  for (const [rel, text] of Object.entries(buildFiles())) writeFileSync(new URL(rel, new URL('..', import.meta.url)), text);
  console.log('wrote', [...TARGETS, GOLDEN].join(', '));
}
