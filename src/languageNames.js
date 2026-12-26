// Each language named in ITSELF (an endonym), never translated (moved out of tabs/Settings.jsx
// 2026-12-13, which re-exports it unchanged for scripts/native-catalogs.mjs).
//
// A person looking for Arabic scans for «العربية», not for whatever the current interface language
// calls Arabic — which is also why these are not message keys: they must read the same in every
// locale. They live in this leaf, which imports nothing, because the first-run onboarding screen
// needs them on first paint and Settings.jsx pulls in engine.js and icons.jsx (guardFirstPaint).
// ONE list: the Settings picker and the onboarding switch both read it.
export const LANGUAGE_LABELS = Object.freeze({ fa: 'فارسی', ar: 'العربية', ur: 'اردو', ps: 'پښتو', en: 'English', es: 'Español', fr: 'Français', hy: 'Հայերեն' });
