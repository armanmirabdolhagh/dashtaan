// The calendar a START language brings with it (2026-12-26). Picking a language on the first
// question (or a clean first run starting in the phone's language) also picks the calendar a reader of
// that language lives by: European languages read Gregorian, Arabic its Hijri (umm al-Qura), Persian
// and Pashto the solar Hijri (Jalali, Afghanistan's official calendar too), Urdu Gregorian (Pakistan).
//
// ONLY the onboarding language switch and Root.jsx's clean first run call this. Settings' language
// row deliberately does not: once she has chosen a calendar herself, changing the words must not
// change her dates. A wipe keeps calSystem as it keeps locale (App.jsx wipeAll).
//
// Hijri falls back to Gregorian where the phone's ICU has no umm al-Qura (hijri.isAvailable): a
// stored 'hijri' there would draw as Gregorian anyway, and Settings would show no option for it.
// Unknown languages keep the app's long-standing default, Jalali. Android's twin is
// SettingsModel.defaultCalSystemFor, iPhone's SettingsModel.defaultCalSystem(for:).
import { isAvailable as hijriAvailable } from './hijri.js';

export const LOCALE_CALENDARS = Object.freeze({
  fa: 'jalali', ps: 'jalali',
  ar: 'hijri',
  ur: 'gregorian', en: 'gregorian', es: 'gregorian', fr: 'gregorian', hy: 'gregorian',
});

export function defaultCalSystemFor(locale, hasHijri = hijriAvailable) {
  const base = typeof locale === 'string' ? locale.trim().toLowerCase().split(/[-_]/)[0] : '';
  const cal = LOCALE_CALENDARS[base] || 'jalali';
  return cal === 'hijri' && !hasHijri() ? 'gregorian' : cal;
}

// How she TYPES a date in onboarding (obCal): its toggle offers only شمسی/میلادی, so Hijri types in
// Gregorian. It never becomes the app-wide calendar (onboardingFlow.js buildProfileWrites).
export function typingCalFor(locale, hasHijri = hijriAvailable) {
  return defaultCalSystemFor(locale, hasHijri) === 'jalali' ? 'jalali' : 'gregorian';
}
