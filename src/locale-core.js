/* =============================================================================
   Dashtan locale core — the SINGLE source for the active locale and digit rendering.
   Pure, dependency-free, framework-free: imports nothing.

   WHY THIS FILE EXISTS (extracted from format.js 2026-08-23). `format.js` needs `t()` to render
   month and weekday names, and `i18n.js` needs `getLocale()`/`toLocaleDigits()` to resolve and
   fill messages. Left where they were, those two would import each other — a cycle. Exactly the
   same shape as the `date-core.js` extraction, and resolved the same way: the primitives both
   sides need move down into a leaf module that imports nothing.

   `format.js` re-exports everything here, so its ~20 importers are unchanged and there is still
   only one place to reach for `toLocaleDigits`. Guarded by test/locale-core-single-source.test.js,
   which fails if format.js or i18n.js re-declares one of these locally.
   ============================================================================= */

// ---------------------------------------------------------------------------
// DIGIT RENDERING — one chokepoint for every number the app displays.
//
// Renamed from `toFa` 2026-08-23 (fa/ar/en work). It was a single Persian table and the name was
// honest about that; it now picks a table, so a name meaning "to Farsi" would have become a lie
// the moment Arabic shipped. All ~204 call sites moved in one mechanical pass — this function is
// the ONLY digit conversion in the codebase (no other `replace(/\d/g…)`, no `toLocaleString`, no
// `Intl.` anywhere in src/), which is what made a locale-aware digit layer a small change.
//
// The three tables are genuinely different code points, and this is the whole reason Arabic could
// not just reuse the Persian one: fa is U+06F0–U+06F9, ar is U+0660–U+0669, and they render
// differently for 4/5/6 in particular (۴۵۶ vs ٤٥٦).
//
// ⚠️ `ar` IS PROVISIONAL — it is a product decision, not a technical one, and it is not yet
// verified with an Arabic-speaking user. Arabic-Indic digits are standard in Egypt, the Gulf and
// the Levant; the Maghreb uses Western digits, and plenty of modern Arabic apps do too. If that
// call changes, THIS LINE is the only thing to edit: point `ar` at the same array as `en`.
export const DIGIT_SETS=Object.freeze({
  fa:Object.freeze(['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹']),
  ar:Object.freeze(['٠','١','٢','٣','٤','٥','٦','٧','٨','٩']),
  en:Object.freeze(['0','1','2','3','4','5','6','7','8','9']),
  es:Object.freeze(['0','1','2','3','4','5','6','7','8','9']),
  fr:Object.freeze(['0','1','2','3','4','5','6','7','8','9']),
  hy:Object.freeze(['0','1','2','3','4','5','6','7','8','9']),
  ur:Object.freeze(['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹']),
  ps:Object.freeze(['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹']),
});
export const LOCALES=Object.freeze(['fa','ar','en','ur','ps','es','fr','hy']);

// ---------------------------------------------------------------------------
// THE ACTIVE LOCALE — module-level, deliberately, and there is one rule attached to it.
//
// Why module state rather than a prop or a React context: `sw.js` and `notifications.js` render
// numbers through this function and neither is React. A context reaches only the React tree; a
// module variable reaches the service worker too. The same
// reasoning already produced `setToday()` in date-core.js.
//
// 🔴 THE RULE: `setLocale()` alone does NOT redraw the screen. React re-renders on STATE change,
// and this is not state — so flipping the locale without also updating a piece of React state
// leaves every already-rendered number in the old script until something else happens to trigger
// a render. That is the exact failure AGENTS.md records for `profile` ("it saves correctly and the
// UI never updates until the next app load"). Whoever adds the language preference must write
// BOTH, in App.jsx, together — and must add the paired-write guard to
// `test/save-all-wiring.test.js`'s style of source-reading assertion at the same time.
//
// There is no production caller yet: the language preference itself is the next step. This is the
// seam it plugs into, and it is exercised by test/format.test.js rather than being unreachable.
let __LOCALE='fa';

// Fail fast HERE, be forgiving at render time (see toLocaleDigits). Different boundaries deserve
// different answers: an unknown locale passed to the setter is a programming error and should stop
// the build/test that introduced it, whereas throwing inside a render would take the whole screen
// down through the ErrorBoundary over a cosmetic problem.
// A locale may carry a REGION subtag — 'ar-SY', 'ar-EG' — while the digit tables and message
// bundles are keyed on the base language. Added 2026-08-24 with the Intl month names: Levantine
// Arabic wants كانون الثاني where Gulf/Egyptian Arabic wants يناير, and `Intl` already knows that
// given the full tag. Nothing in the UI offers a regional locale yet; this is the seam it needs.
export const baseLanguage = locale => String(locale || '').split('-')[0];

export function setLocale(locale){
  if(!LOCALES.includes(baseLanguage(locale))) throw new Error(`setLocale: unknown locale ${JSON.stringify(locale)} (expected one of ${LOCALES.join(', ')}, optionally with a region subtag)`);
  __LOCALE=locale;
}
export const getLocale=()=>__LOCALE;
export const RTL_LOCALES=Object.freeze(['fa','ar','ur','ps']);
export const isRtl=loc=>RTL_LOCALES.includes(baseLanguage(loc??__LOCALE));
export const getDirection=loc=>isRtl(loc)?'rtl':'ltr';

// Which way a Left/Right arrow key steps through a sequence (tour steps, guide pages). "Forward"
// is the reading direction: ArrowLeft in an RTL locale, ArrowRight in an LTR one. Both tours
// hardcoded the RTL mapping until 2026-10-06, so an English or Spanish user pressing → went BACK.
// Returns 'next' | 'prev' | null (not an arrow key). `loc` defaults to the active locale.
export const arrowKeyStep=(key,loc)=>{
  if(key!=='ArrowLeft'&&key!=='ArrowRight') return null;
  const forwardKey=isRtl(loc)?'ArrowLeft':'ArrowRight';
  return key===forwardKey?'next':'prev';
};

// Which way a horizontal drag of `dx` px steps (SwipeArea: calendar months, yoga poses). The next
// item sits on the reading-forward side, so it is pulled in FROM that side: in RTL the finger
// moves RIGHT for next, in LTR it moves LEFT. Until 2026-10-06 SwipeArea hardcoded "left = next"
// for every locale, which is the LTR habit and was reversed for every Persian user (the maintainers'
// report on the yoga flow). Returns 'next' | 'prev' | null (no movement).
export const swipeStep=(dx,loc)=>{
  if(!dx) return null;
  const forwardIsRight=isRtl(loc);
  return (dx>0)===forwardIsRight?'next':'prev';
};

// `locale` is an explicit override, mainly for tests and for any caller that must render in a
// locale other than the active one. Omitted, it follows __LOCALE.
//
// Known limitation, deliberate: this converts ASCII digits only. Persian digits already baked into
// a hardcoded Persian string literal stay Persian under `ar`/`en`. That is a copy problem, not a
// number problem, and it disappears when the strings themselves are extracted — converting them
// here would corrupt any string that legitimately mixes scripts.
export const toLocaleDigits=(v,locale)=>{
  if(v===null||v===undefined) return '';
  const table=DIGIT_SETS[baseLanguage(locale??__LOCALE)]??DIGIT_SETS.fa;
  return String(v).replace(/\d/g,d=>table[+d]);
};

// The INVERSE of toLocaleDigits, for COMPARING rather than displaying. Every digit in any script
// this app writes — Persian/Urdu/Pashto U+06F0-9, Arabic-Indic U+0660-9, ASCII — collapses to
// ASCII, so a string typed in one script can be matched against one stored in another.
//
// Added 2026-09-12 for the doctor search, which could not match the numbers it was displaying:
// every seeded phone number is stored in Persian digits («۰۲۱-۵۵۵۵۰۱۰۱»), so typing `021` on a
// Latin keyboard — or «۰۲۱» against an Arabic-script entry — returned nothing. A user searching
// for a number she is looking straight at and getting "not found" reads as the data being gone.
//
// DISPLAY CODE MUST NOT USE THIS. Rendering through it would hardcode ASCII digits into a Persian
// interface, the exact mirror of the mistake toLocaleDigits' own call sites avoid by passing raw
// numbers. It is for search keys, sort keys and equality checks only.
//
// Unlike toLocaleDigits this is script-wide rather than locale-keyed on purpose: the point is to
// erase the script distinction, so which locale is active is irrelevant to the answer.
export const toLatinDigits=v=>{
  if(v===null||v===undefined) return '';
  return String(v).replace(/[\u06F0-\u06F9\u0660-\u0669]/g,d=>{
    const c=d.charCodeAt(0);
    return String(c>=0x06F0 ? c-0x06F0 : c-0x0660);
  });
};
