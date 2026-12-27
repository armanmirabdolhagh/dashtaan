// The calendar a start language brings with it (src/calendarDefault.js, 2026-12-26).
// The end-to-end half (picked on the first screen → parked → stored by App.jsx) is in
// first-run-locale.test.js; the wiring of both onboarding paths is pinned by source here.
//
// Negative controls, run before committing (each made the named vector fail, then was reverted):
//   - ar mapped to 'gregorian'                       -> "each shipped language" fails
//   - the hasHijri fallback removed                  -> "no Hijri table" fails
//   - App.jsx passing setAppLocale straight through  -> "App.jsx's onboarding" fails
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const load = () => import(path.join(__dirname, '..', 'src', 'calendarDefault.js'));
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

test('each shipped language gets its calendar: European Gregorian, Arabic Hijri, Persian/Pashto Jalali, Urdu Gregorian', async () => {
  const { defaultCalSystemFor } = await load();
  const yes = () => true;
  const want = { fa: 'jalali', ps: 'jalali', ar: 'hijri', ur: 'gregorian', en: 'gregorian', es: 'gregorian', fr: 'gregorian', hy: 'gregorian' };
  for (const [l, cal] of Object.entries(want)) assert.equal(defaultCalSystemFor(l, yes), cal, l);
  assert.equal(defaultCalSystemFor('ar-SY', yes), 'hijri', 'a region subtag reads by base language');
  assert.equal(defaultCalSystemFor('EN_gb', yes), 'gregorian');
  assert.equal(defaultCalSystemFor('de', yes), 'jalali', 'an unknown language keeps the long-standing default');
  assert.equal(defaultCalSystemFor(null, yes), 'jalali');
});

test('the mapping covers every shipped locale, and nothing else', async () => {
  const { LOCALE_CALENDARS } = await load();
  const names = src('languageNames.js').match(/LANGUAGE_LABELS = Object\.freeze\(\{([^}]*)\}/)[1];
  const codes = [...names.matchAll(/(\w+):/g)].map(m => m[1]).sort();
  assert.deepEqual(Object.keys(LOCALE_CALENDARS).sort(), codes);
});

test('no Hijri table on the phone: Arabic falls back to Gregorian, and onboarding types Hijri in Gregorian', async () => {
  const { defaultCalSystemFor, typingCalFor } = await load();
  assert.equal(defaultCalSystemFor('ar', () => false), 'gregorian');
  assert.equal(typingCalFor('ar', () => true), 'gregorian', 'the onboarding toggle has no Hijri option');
  assert.equal(typingCalFor('fa', () => true), 'jalali');
  assert.equal(typingCalFor('fr', () => true), 'gregorian');
});

test('both onboarding paths apply it, and Settings\' language row does not', () => {
  assert.match(src('Root.jsx'), /writes:\s*\{\s*\.\.\.result\.writes,\s*locale,\s*calSystem:\s*defaultCalSystemFor\(locale\)\s*\}/,
    'Root.jsx: a clean first run parks the language\'s calendar');
  const app = src('App.jsx');
  assert.match(app, /pickOnboardingLocale=useCallback\(\(next\)=>\{ setAppLocale\(next\); saveAll\(\{calSystem:defaultCalSystemFor\(next\)\}\); \}/,
    'App.jsx\'s onboarding: the switch saves the calendar with the language');
  assert.match(app, /<Onboarding [^>]*onLocaleChange=\{pickOnboardingLocale\}/, 'App.jsx\'s onboarding uses it');
  assert.doesNotMatch(src('tabs/Settings.jsx'), /calendarDefault|defaultCalSystemFor/,
    'Settings must not change a calendar she chose when she changes the words');
});
