// Pure date/number formatting + Jalali<->Gregorian conversion (the converter: ./jalali-core.js). No React deps.
//
// The month and weekday NAMES moved into the message bundle 2026-08-23 and are reached through
// monthNames()/weekdayNames() below. That is why this file imports i18n.js — and why the locale
// primitives had to come out into locale-core.js first, or the two would import each other.


/* =====================================================================
   4. HELPERS
   ===================================================================== */
// Locale + digits: ONE source, src/locale-core.js (extracted 2026-08-23). They lived here until
// this file needed t() for month names, which would have made format.js and i18n.js import each
// other. Re-exported below so every existing importer of format.js is unchanged — same treatment
// as the date helpers above.
import { DIGIT_SETS, LOCALES, setLocale, getLocale, toLocaleDigits, toLatinDigits, baseLanguage, RTL_LOCALES, isRtl, getDirection } from './locale-core.js';
// Date helpers: ONE source, src/date-core.js (extracted 2026-08-22). These were
// duplicated here and in engine.js; see date-core.js's header for why that stopped
// being justified. Re-exported below so all ~20 importers of format.js are unchanged.
import { pad, dISO, isoTime, addISO, diff, todayISO } from './date-core.js';
import { t } from './i18n.js';
import * as hijri from './hijri.js';
import { jalali } from './jalali-core.js'; // the converter lives in a leaf so pure modules can use it

// ---------------------------------------------------------------------------
// SHARED DATE-LABEL FORMATTER — the single place that turns an ISO ("YYYY-MM-DD")
// date into a human label, branching on calSystem. This is the only thing that
// should know about Jalali-vs-Gregorian display; everywhere else should call
// these instead of touching `jalali`/`monthNames`/`toLocaleDigits` directly for *dates*.
// Numeric stats (cycle length, confidence %, etc.) are NOT date labels: they follow the LOCALE's
// digits like everything else and never branch on calSystem. Since 2026-08-23 date labels do not
// branch on calSystem for their script either — calSystem picks the calendar, the locale picks the
// script — so the only thing calSystem still decides here is which calendar and which month names.
// ---------------------------------------------------------------------------
// Month names 1-12 and weekday names 0-6 for a calendar system, in the ACTIVE locale.
//
// The key lists are written out LITERALLY rather than built as `t(`month.${cal}.${i}`)`. The
// template-literal version was written first and test/i18n.test.js's orphan guard immediately
// caught it: a dynamic key is invisible to the static scanner, so all 38 of these looked unused
// and — more to the point — a typo in one would never have been reported. Same reasoning as
// symptoms.jsx's `labelKey`, and worth the verbosity for the same reason: one rule, no allowlist.
//
// Arrays because every caller renders a whole picker or grid header at once, and because the
// previous exports (J_MONTHS/G_MONTHS/J_WEEK/G_WEEK) were arrays — this keeps those call sites a
// one-word change rather than a restructure.
//
// Weekdays are per-CALENDAR, not merely per-language: the Jalali week starts Saturday and the
// Gregorian week starts Sunday, so which list you take carries ordering as well as wording.
const MONTH_KEYS = {
  jalali: ['month.jalali.1','month.jalali.2','month.jalali.3','month.jalali.4','month.jalali.5','month.jalali.6','month.jalali.7','month.jalali.8','month.jalali.9','month.jalali.10','month.jalali.11','month.jalali.12'],
  gregorian: ['month.gregorian.1','month.gregorian.2','month.gregorian.3','month.gregorian.4','month.gregorian.5','month.gregorian.6','month.gregorian.7','month.gregorian.8','month.gregorian.9','month.gregorian.10','month.gregorian.11','month.gregorian.12'],
};
const WEEKDAY_KEYS = {
  jalali: ['weekday.jalali.0','weekday.jalali.1','weekday.jalali.2','weekday.jalali.3','weekday.jalali.4','weekday.jalali.5','weekday.jalali.6'],
  gregorian: ['weekday.gregorian.0','weekday.gregorian.1','weekday.gregorian.2','weekday.gregorian.3','weekday.gregorian.4','weekday.gregorian.5','weekday.gregorian.6'],
};
const isGregorian = calSystem => calSystem==='gregorian';

// GREGORIAN names come from Intl; JALALI names come from the bundle. (2026-08-24, product decision.)
//
// Why the split. Gregorian month names are a solved problem every engine already ships, and
// delegating gets the REGIONAL variants for free: 'ar' and 'ar-EG' give يناير/فبراير while 'ar-SY'
// gives كانون الثاني/شباط — both correct MSA, differing by audience. Hand-maintaining two Arabic
// sets in the bundle would mean choosing one for everybody. Jalali names are NOT delegated: they
// are the app's own reviewed copy, and Persian users see them on every screen.
//
// ⚠️ `calendar:'gregory'` is not optional. ICU's DEFAULT calendar for the `fa` locale is `persian`,
// so `Intl.DateTimeFormat('fa',{month:'long'})` returns «دی بهمن اسفند…» — Jalali month names where
// Gregorian ones belong. Verified: with the calendar forced, ICU's fa output is byte-identical to
// the twelve names already in messages.fa.js, and its narrow weekdays match the rotated set too.
// That equality is what made this delegation safe to adopt, and test/format.test.js pins it.
//
// The bundle keys remain as the FALLBACK. Small-ICU Android WebViews may lack month names for a
// locale, and this app's audience is exactly those phones; a caught failure quietly returns the
// hand-written names rather than rendering «undefined» in a date.
const GREGORIAN_ANCHOR_YEAR = 2026;   // any year works; a leap year is not required for names
function intlGregorianNames(kind){
  try{
    const fmt = new Intl.DateTimeFormat(getLocale(), kind==='month'
      ? {calendar:'gregory', month:'long', timeZone:'UTC'}
      : {calendar:'gregory', weekday:'narrow', timeZone:'UTC'});
    // 2026-03-01 is a Sunday, so weekday index 0..6 maps to Sun..Sat — the Gregorian week order.
    const out = kind==='month'
      ? Array.from({length:12},(_,i)=>fmt.format(new Date(Date.UTC(GREGORIAN_ANCHOR_YEAR,i,15))))
      : Array.from({length:7},(_,i)=>fmt.format(new Date(Date.UTC(2026,2,1+i))));
    return out.every(v=>v && typeof v==='string') ? out : null;
  }catch{ return null; }
}

const isHijri = calSystem => calSystem==='hijri';

// Hijri names also come from Intl — same reasoning as Gregorian, and more so: the umm al-Qura
// month names are standard and ICU has them in every locale, so there is nothing for the bundle to
// own. Returns null when this build lacks the calendar, which is the signal not to offer it.
function intlHijriNames(kind){
  if(!hijri.isAvailable()) return null;
  try{
    const fmt = new Intl.DateTimeFormat(`${getLocale()}-u-ca-islamic-umalqura`, kind==='month'
      ? {calendar:'islamic-umalqura', month:'long', timeZone:'UTC'}
      : {calendar:'islamic-umalqura', weekday:'narrow', timeZone:'UTC'});
    if(kind==='weekday'){
      // The Islamic week starts on Sunday (al-ahad, "the first"), same index order as Gregorian.
      return Array.from({length:7},(_,i)=>fmt.format(new Date(Date.UTC(2026,2,1+i))));
    }
    // Walk to the 1st of each Hijri month of a real Hijri year rather than stepping Gregorian
    // months, or the twelve samples do not land one per Hijri month.
    const out=[];
    for(let hm=1; hm<=12; hm++){
      const g = hijri.h2g(1448, hm, 1);
      if(!g) return null;
      out.push(fmt.format(new Date(Date.UTC(g[0], g[1]-1, g[2]))));
    }
    return out.every(v=>v && typeof v==='string') ? out : null;
  }catch{ return null; }
}

const monthNames = calSystem => {
  if(isHijri(calSystem)) return intlHijriNames('month') ?? MONTH_KEYS.gregorian.map(t);
  if(!isGregorian(calSystem)) return MONTH_KEYS.jalali.map(t);
  return intlGregorianNames('month') ?? MONTH_KEYS.gregorian.map(t);
};
const weekdayNames = calSystem => {
  if(isHijri(calSystem)) return intlHijriNames('weekday') ?? intlGregorianNames('weekday') ?? WEEKDAY_KEYS.gregorian.map(t);
  if(!isGregorian(calSystem)) return WEEKDAY_KEYS.jalali.map(t);
  return intlGregorianNames('weekday') ?? WEEKDAY_KEYS.gregorian.map(t);
};

function fmtDate(iso, calSystem, opts){
  const withYear = !!(opts&&opts.withYear);
  const [gy,gm,gd]=iso.split('-').map(Number);
  if(isHijri(calSystem)){
    // Falls back to the GREGORIAN label rather than to Jalali when the build has no umm al-Qura
    // calendar: a user who chose Hijri did not choose Jalali, and a wrong-but-familiar calendar is
    // more misleading than the neutral one. The Settings toggle should not offer Hijri at all in
    // that case — see hijri.isAvailable().
    const h = hijri.g2h(gy,gm,gd);
    if(h){
      const d=`${toLocaleDigits(h[2])} ${monthNames('hijri')[h[1]-1]}`;
      return withYear?`${d} ${toLocaleDigits(h[0])}`:d;
    }
    return fmtDate(iso,'gregorian',opts);
  }
  if(isGregorian(calSystem)){
    // Both halves localize (2026-08-23, product decision: "calendar is different from language").
    // Until this change the Gregorian branch was hardcoded Latin — `${gd}` and `${gy}` raw, with
    // English month names — so picking «میلادی» silently switched a Persian user's dates into
    // another script inside an RTL interface. calSystem chooses the CALENDAR; the locale chooses
    // the words and numerals; neither decides the other. It had to change together with the month
    // names in messages.fa.js, because localizing the digits alone gives «۲۱ March ۲۰۲۶».
    const d=`${toLocaleDigits(gd)} ${monthNames('gregorian')[gm-1]}`;
    return withYear?`${d} ${toLocaleDigits(gy)}`:d;
  }
  const [jy,jm,jd]=jalali.g2j(gy,gm,gd);
  const d=`${toLocaleDigits(jd)} ${monthNames('jalali')[jm-1]}`;
  return withYear?`${d} ${toLocaleDigits(jy)}`:d;
}
// The month name alone, in the calendar on screen. Same Hijri fallback as fmtDate.
function fmtMonth(iso, calSystem){
  const [gy,gm,gd]=iso.split('-').map(Number);
  const h = isHijri(calSystem) ? hijri.g2h(gy,gm,gd) : null;
  if(h) return monthNames('hijri')[h[1]-1];
  if(isHijri(calSystem)||isGregorian(calSystem)) return monthNames('gregorian')[gm-1];
  return monthNames('jalali')[jalali.g2j(gy,gm,gd)[1]-1];
}
// Full weekday names, indexed by JS getUTCDay() (0 = Sunday). One set for every calendar system:
// a day's name doesn't depend on which calendar numbers it. Static literals so the i18n scanner
// sees every key.
const WEEKDAY_FULL_KEYS = ['weekday.full.0','weekday.full.1','weekday.full.2','weekday.full.3','weekday.full.4','weekday.full.5','weekday.full.6'];

// Heading for one day: «امروز، ۴ مهر ۱۴۰۵» when `iso` is today, else «شنبه، ۴ مهر ۱۴۰۵».
// Both shapes are single templates (never word + date glued from two keys), so each locale
// orders and punctuates its own sentence.
function fmtDayHeading(iso, todayIso, calSystem){
  const date = fmtDate(iso, calSystem, { withYear: true });
  if(iso === todayIso) return t('calendar.dayHeading.today', { date });
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return t('calendar.dayHeading.weekday', { weekday: t(WEEKDAY_FULL_KEYS[dow]), date });
}

// Day-of-month number for a calendar grid cell, in the active calendar system. `gd` is the
// Gregorian day for that cell; `jd` is its Jalali day-of-month (already computed by the grid loop,
// passed through to avoid recomputing g2j twice per cell).
//
// BOTH branches localize as of 2026-08-23. The Gregorian one used to be a bare String(gd), so a
// Persian user on «میلادی» read a whole month grid of Latin numerals — the calendar system
// deciding the language again.
// `hd` (the Hijri day-of-month) is OPTIONAL and last, so every existing 3-argument call site is
// unchanged. A grid that has not been taught Hijri simply keeps showing Gregorian numbers rather
// than crashing or silently showing Jalali ones.
function fmtDayNum(gd, jd, calSystem, hd){
  if(isHijri(calSystem)) return toLocaleDigits(hd ?? gd);
  return toLocaleDigits(isGregorian(calSystem)?gd:jd);
}

// `FA` was exported here until 2026-08-23 and imported by nobody — replaced by DIGIT_SETS, which
// carries all three tables. Verified dead before removal (no importer anywhere in src/ or test/).
export { monthNames, weekdayNames, jalali, hijri, DIGIT_SETS, LOCALES, setLocale, getLocale, toLocaleDigits, toLatinDigits, baseLanguage, RTL_LOCALES, isRtl, getDirection, pad, dISO, todayISO, isoTime, addISO, diff, fmtDate, fmtMonth, fmtDayHeading, fmtDayNum };
