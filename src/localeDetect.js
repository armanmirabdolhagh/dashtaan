// The interface language a CLEAN first run starts in (2026-12-13).
//
// Only Root.jsx's clean-first-run branch calls this, and that branch runs only when NOTHING is
// stored — so a stored locale (a returning user, a restored backup, a wiped vault, which keeps its
// locale on purpose) always wins without this file having to know about storage at all.
//
// Matched by BASE language against the bundles this build ships: `ar-SY` → `ar`, `en-GB` → `en`.
// The phone's list is walked in ITS order, so `['de-DE', 'fr-FR']` gives French rather than
// falling straight back. Anything unmatched falls back to Persian, the source language and the
// app's audience. Nothing is persisted here: she sees a switch on the same screen, and what she
// ends up with reaches storage only through App.jsx's setAppLocale.
import { availableLocales } from './i18n.js';

export const FIRST_RUN_FALLBACK_LOCALE = 'fa';

export function detectLocale(languages, available = availableLocales()) {
  const list = Array.isArray(languages) ? languages : (languages ? [languages] : []);
  for (const tag of list) {
    if (typeof tag !== 'string') continue;
    const base = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (base && available.includes(base)) return base;
  }
  return FIRST_RUN_FALLBACK_LOCALE;
}

// What the browser says she reads, defensively: older WebViews have `navigator.language` only, and
// a test or a locked-down browser may have neither.
export function browserLanguages(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return [];
  if (Array.isArray(nav.languages) && nav.languages.length) return [...nav.languages];
  return nav.language ? [nav.language] : [];
}
