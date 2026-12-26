// Guard: the interface locale is written to React state and to format.js's module state TOGETHER,
// always, and the service worker applies it too.
//
// WHY THIS FILE EXISTS. `setLocale()` in format.js sets a module variable, not React state. It is
// module state on purpose — sw.js and notifications.js render user-facing text and neither is
// React, so a context would reach only the React tree and a module variable reaches the service
// worker too. The cost of that choice is precisely this: calling setLocale() alone
// changes what the NEXT render would produce and schedules no render, so every string and numeral
// already on screen keeps the old language until something unrelated re-renders.
//
// That is not a hypothetical. AGENTS.md records the identical failure for `profile`: it had four
// of saveAll's five wiring steps and not the setState call, so «مرحلهٔ زندگی» snapped back on every
// change while storage was perfectly correct, and every test passed because they all probed
// store.get(). save-all-wiring.test.js now guards those five steps generically and covers `locale`
// automatically. It cannot see THIS problem, because from its point of view a setState call is
// present — the missing half would be the module write, which no other test looks at.
//
// Negative controls, verified before committing:
//   - dropping setLocale() from setAppLocale's body      -> "writes both" fails
//   - calling setLocaleState directly from the load effect -> "single writer" fails
//   - removing the setLocale call from sw.js             -> "service worker" fails

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

// Comments in these files DISCUSS the very identifiers these guards count — the paragraph above
// setAppLocale explains what setLocale() does, and the Settings row's comment says why it does not
// use LOCALES. Counting raw text made two of the tests below fail on their own documentation the
// first time they ran.
//
// Uses the shared STRING-AWARE stripper. This file originally had its own naive regex version;
// it happened not to corrupt App.jsx or sw.js, but the same regex silently destroyed 3,440
// characters of tabs/DoctorPage.jsx when i18n.test.js adopted it. See test/strip-comments.cjs.
const { stripComments } = require('./strip-comments.cjs');

const APP = stripComments(read('App.jsx'));

test('App.jsx: setAppLocale writes BOTH the module locale and the React state', () => {
  const body = APP.match(/const setAppLocale=useCallback\(\(next\)=>\{([^}]*)\}/);
  assert.ok(body, 'could not find setAppLocale — if it was renamed, update this guard with it');
  assert.match(body[1], /\bsetLocale\(next\)/,
    'setAppLocale must call format.js\'s setLocale(), or the digits and strings never change');
  assert.match(body[1], /\bsetLocaleState\(next\)/,
    'setAppLocale must call setLocaleState(), or nothing re-renders and the screen keeps the old language');
});

test('App.jsx: setLocaleState has exactly ONE caller, and it is setAppLocale', () => {
  // The pair is only safe if it cannot be half-called. Any other caller of the raw React setter is
  // a locale change that does not reach format.js — the screen would re-render in the new language
  // while every NUMBER stayed in the old script, which is a subtler and more confusing bug than
  // nothing happening at all.
  const calls = [...APP.matchAll(/setLocaleState\(/g)];
  const declaration = [...APP.matchAll(/const\[locale,setLocaleState\]=useState/g)];
  assert.equal(declaration.length, 1, 'expected exactly one useState declaration for locale');
  assert.equal(calls.length, 1,
    `setLocaleState is called ${calls.length} times; it must only ever be called from setAppLocale. ` +
    'Every other locale write goes through setAppLocale.');
});

test('App.jsx: format.js\'s setLocale is never called directly outside setAppLocale either', () => {
  // The mirror of the test above — this catches the other half-write, where the module state moves
  // and React does not.
  const calls = [...APP.matchAll(/(?<!function )\bsetLocale\(/g)];
  assert.equal(calls.length, 1,
    `setLocale( appears ${calls.length} times in App.jsx; only setAppLocale may call it`);
});

test('App.jsx: the locale survives a wipe, like theme and calSystem', () => {
  // A wipe is meant to look like a fresh install. Resetting the LANGUAGE, though, is the one
  // display preference whose reset is loud: the interface visibly changing script in front of
  // whoever prompted the wipe announces that something was wiped, which is exactly what this
  // app's threat model spends everything else avoiding.
  const keep = APP.match(/const keep=\{([^}]*)\}/);
  assert.ok(keep, 'could not locate wipeAll\'s `keep` object');
  assert.match(keep[1], /locale:savedStateRef\.current\.locale/,
    'locale must be in wipeAll\'s keep list');
});

test('App.jsx: lang and dir follow the locale, and en/es are the LTR cases', () => {
  const eff = APP.match(/el\.setAttribute\('lang',locale\);[\s\S]{0,200}/);
  assert.ok(eff, 'no effect sets <html lang> from the locale');
  assert.match(eff[0], /setAttribute\('dir',\s*(?:getDirection\(locale\)|\['en',\s*'es'\]\.includes\(locale\)\s*\?\s*'ltr'\s*:\s*'rtl'\))/,
    'dir must be derived from the locale — fa, ar, ur, ps are RTL, en and es are LTR. This single attribute is ' +
    'what the logical-property CSS exists to make possible.');
});

test('sw.js applies the stored locale — it is a separate JS realm from the page', () => {
  const sw = stripComments(read('sw.js'));
  assert.match(sw, /import \{[^}]*\bsetLocale\b[^}]*\} from '\.\/format\.js'/, 'sw.js must import setLocale');
  assert.match(sw, /setLocale\(profile\.locale\)/,
    'the background notification check must apply the stored locale; the service worker does not ' +
    'inherit the page\'s module state, so without this it always renders in the default language');
  // It must not be able to kill the whole check: an unrecognised stored value makes setLocale throw.
  const line = sw.match(/.*setLocale\(profile\.locale\).*/)[0];
  assert.match(line, /try \{/, 'the setLocale call must be guarded — a throw here would cancel the notification run');
});

test('the language picker is driven by available BUNDLES, not by the digit tables', () => {
  const settings = stripComments(read('tabs/Settings.jsx'));
  assert.match(settings, /availableLocales\(\)/,
    'Settings must use availableLocales() from i18n.js');
  assert.doesNotMatch(settings, /\bLOCALES\b/,
    'format.js\'s LOCALES lists the three DIGIT tables and would offer languages that have no ' +
    'messages yet — the picker must come from the registered bundles instead');
  assert.match(settings, /LANGUAGES\.length > 1/,
    'the row must hide itself while only one bundle exists, rather than offering a no-op switch');
});

test('App.jsx: memos that resolve t() strings list `locale` as a dependency', () => {
  // The other half of the paired write. setAppLocale re-renders, but a useMemo whose LISTED deps
  // are unchanged returns its cached value — so a memo that builds title/text through t() keeps the
  // old language until an unrelated dep moves (or a reload). The notification centre showed exactly
  // this: switching language did nothing to notifItems until the next data change. `locale` is not
  // an argument to these builders — it is read inside t() from module state React cannot see — so it
  // has to be declared explicitly. This guards notifItems and profileProposalItems by name.
  //
  // Negative control: removing `locale` from either dependency array fails this test.
  const memos = [
    ['profileProposalItems', /const profileProposalItems=useMemo\([^;]*?,\[([^\]]*)\]\)/],
    ['notifItems', /const notifItems=useMemo\([^;]*?,\[([^\]]*)\]\)/],
  ];
  for (const [name, re] of memos) {
    const m = APP.match(re);
    assert.ok(m, `could not find the ${name} memo — if it was renamed, update this guard with it`);
    assert.match(m[1], /\blocale\b/,
      `${name} builds its copy through t(), so its useMemo dependency array must include \`locale\` ` +
      'or switching language leaves it showing the old language until an unrelated dependency changes');
  }
});

test('every production setLocale() call site loads the bundle first', () => {
  // THE THIRD HALF OF THE PAIRED WRITE, added 2026-09-12 when the message bundles went lazy
  // (i18n.js's BUNDLE_LOADERS). Before that, setLocale() was sufficient on its own: every bundle
  // was statically imported, so switching the module locale was the whole operation. Now a bundle
  // is not in memory until someone asks for it, and `t()` degrades to the Persian fallback rather
  // than throwing — so a setLocale() without a preceding ensureBundle() renders a silently
  // Persian interface for a user who chose English, with nothing failing anywhere.
  //
  // That is the same shape as the `profile`/`setProfile` bug this file already exists to prevent:
  // correct state, wrong screen, no error. It caught one real instance the day it was written
  // (test/notifications.test.js's own language vector), which is the evidence that it can fail.
  //
  // Source-reading rather than behavioural, deliberately: the failure is the ABSENCE of a call,
  // and no rendered assertion can see an absence — the app looks fine, in Persian.
  //
  // Negative control: dropping `await ensureBundle(...)` from sw.js's runBackgroundNotifCheck, or
  // unwrapping setAppLocale's ensureBundle().then(), fails this test.
  // APP is already comment-stripped by this file's own helper; sw.js gets the same treatment.
  const files = [
    ['src/App.jsx', APP],
    ['src/sw.js', stripComments(read('sw.js'))],
  ];
  let sitesChecked = 0;
  for (const [name, src] of files) {
    const code = src;
    const calls = [...code.matchAll(/(^|[^\w.])setLocale\s*\(/g)];
    for (const m of calls) {
      sitesChecked += 1;
      // "Guarded" means ensureBundle appears within the same statement/expression that reaches
      // setLocale — either `ensureBundle(x).then(() => { setLocale(x) ... })` or
      // `await ensureBundle(x); setLocale(x)`. A 200-char window before the call covers both
      // without needing a parser, and is tight enough that an ensureBundle for some unrelated
      // locale elsewhere in the file cannot accidentally satisfy it.
      const before = code.slice(Math.max(0, m.index - 200), m.index);
      assert.match(before, /ensureBundle\s*\(/,
        `${name}: this setLocale() call is not preceded by ensureBundle() — the locale's messages ` +
        'may not be loaded, and t() will silently fall back to Persian rather than fail');
    }
  }
  assert.ok(sitesChecked >= 2,
    `expected at least the two known setLocale call sites (App.jsx's setAppLocale and sw.js's ` +
    `background run), found ${sitesChecked} — if one was removed, update this guard; if the guard ` +
    'stopped matching them, it is no longer guarding anything');
});
