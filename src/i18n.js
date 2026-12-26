/* =============================================================================
   Dashtan message layer — third step of the fa/ar/en work (2026-08-23).

   PURE and REACT-FREE, on purpose and for the same reason `format.js`'s locale is
   module-level: `sw.js` and `notifications.js` both render user-facing text and neither is
   React. Anything in here that needed React would need a second mechanism for those two. The one piece that genuinely cannot avoid React — interpolating
   a JSX element into the MIDDLE of a sentence — lives in `src/T.jsx` and is built on
   `splitMessage()` below, which is itself pure.

   WHY NAMED PLACEHOLDERS AND NOT CONCATENATION. The app's ~1,839 Persian-bearing lines break
   down as roughly 345 plain labels, 78 with `${}` interpolation, and 109 with a JSX element
   sitting inside a Persian sentence. The last two groups are the whole problem: today the
   text is assembled by concatenation and by JSX adjacency, both of which hardcode Persian
   word order. `cycleHeadline.js` had the cleanest example — it built «حدود ۵ روز دیگه» as
   `(pending ? 'حدود ' : '') + n + ' روز دیگه'`. There is no English or Arabic word order that
   the same concatenation produces, because the hedge, the number and the noun do not stay in
   that relative position. Named placeholders let each locale reorder freely, which is the
   entire point; a hedge that changes position becomes a second key, not a second fragment.

   NOT ICU MessageFormat, and not a library. ICU's message syntax would be a dependency and a
   parser, and this app ships to low-end Android phones where the bundle is a real constraint. The
   template syntax is `{name}` and nothing else.

   PLURALS ARE SUPPORTED, via `Intl.PluralRules` and per-category KEYS — see the block above
   `pluralCategory()` below. This file used to say plural rules would be "the point to reconsider";
   writing messages.ar.js reached that point, because «باقي ٣ يوم» is a grammatical error in
   Arabic rather than a stylistic wobble. `Intl.PluralRules` is built into every engine this app
   runs on and costs nothing to ship, so this is still not a half-ICU: no parser, no syntax inside
   the strings, just a key suffix.

   MISSING KEYS AND MISSING VALUES BOTH DEGRADE, THEY NEVER THROW. A missing key renders the
   key itself; a missing value leaves `{name}` visible. Both are ugly and obvious in QA, which
   is what you want, and neither can take a screen down through the ErrorBoundary — under this
   app's threat model a blank or crashed screen is worse than an ugly one. The real protection
   is static, not runtime: `test/i18n.test.js` reads every `t(...)`/`tParts(...)`/`<T id=...>`
   in `src/` and fails if the key is not in the bundle.
   ============================================================================= */

import { getLocale, toLocaleDigits, baseLanguage } from './locale-core.js';
import { MESSAGES_FA } from './messages.fa.js';

// Persian is the ONLY eagerly-imported bundle, and it is eager because it is the fallback: `t()`
// is synchronous and every missing key in every other locale resolves through `fa`, so it has to
// be in memory before the first render. The other six load on demand (2026-09-12).
//
// ⚠️ IN THE APP BUILD THIS IMPORT IS ONLY THE BOOT SUBSET (2026-11-16). vite.config.js's
// `serveFaBootSubsetToTheApp` resolves this one specifier, from this one file, to the generated
// `messages.fa.boot.js`: the keys the first-run onboarding screen can reach, about a sixteenth of
// the bundle. The full bundle then loads as its own chunk through the `fa` loader main.jsx
// registers, which takes ~74 kB gzip off the first-paint critical path (measured: Lighthouse LCP on
// the onboarding screen 3.5 s → 3.1 s, devtools throttling). The boot file carries a marker symbol;
// while it is the Persian bundle, `fa` counts as PARTIAL — `isBundleLoaded('fa')` is false and
// `ensureBundle` fetches the rest. App.jsx keeps every onboarded screen on the splash until that
// has settled, so only the onboarding branch ever renders from the subset. Tests and the service
// worker never see the swap: they get the full bundle, or sw.js's stub, exactly as before.
//
// WHY THIS CHANGED. These were seven static imports, under a comment saying there was "nothing to
// defer" because only one bundle shipped. Six shipped since, and the seven message files total
// 1.55 MB of source: a Persian user in Tehran on a filtered connection was downloading — and
// permanently precaching — the complete Urdu, Pashto, Arabic, English, Spanish and French UI copy
// she will never read. Measured, not estimated: the precache manifest had reached 3,309 KiB
// against master's 1,282 KiB, and the service worker (which reaches this file through
// notifications.js) had gone from 67 KB to 1,705 KB. Same per-locale split `wiki.??-*.js` and
// `screening.??-*.js` already use, and the same reasoning vite.config.js already records for the
// wiki chunks.
//
// Loaders are REGISTERED BY THE ENTRY POINT, not declared here (2026-09-12). This module contains
// no `import()` of its own, and that absence is the whole point.
//
// WHY. `sw.js` reaches this file through `notifications.js`, and vite-plugin-pwa's injectManifest
// build hardcodes `output.inlineDynamicImports: true` (and its types Omit 'output' from user
// rollupOptions, so config cannot reach it). Any `import()` anywhere in the service worker's module
// graph is therefore inlined — which is exactly what happened when the loaders lived here: all
// seven bundles landed inside sw.js at 1.7 MB and ~9,000 keys, parsed on every push and every
// periodic sync, on the low-end Android phones this app targets.
//
// So the two environments load differently and each registers what suits it:
//   - `main.jsx`  -> `import('./messages.en.js')`, so the app keeps bundler-managed chunks and
//                    content hashing, unchanged from the user's point of view.
//   - `sw.js`     -> `fetch(url)` against a `?url` JSON asset, which does not inline.
// Node tests register bundles directly through `registerBundle`, or loaders through
// `registerBundleLoader`, and need neither path.
//
// If nothing registers a loader for a locale, `ensureBundle` resolves false and `t()` falls back to
// Persian — the same degradation a missing key already produces, and never a throw.
const BUNDLE_LOADERS = {};

/**
 * Teach this module how to fetch one locale's bundle. Called once per locale by whichever entry
 * point owns the environment. Re-registering replaces the loader, which is what lets a test swap in
 * a stub without reaching into module internals.
 */
export function registerBundleLoader(locale, loader) {
  if (!locale || typeof loader !== 'function') {
    throw new Error('registerBundleLoader: expected (locale, loaderFunction)');
  }
  BUNDLE_LOADERS[baseLanguage(locale)] = loader;
}

// Every locale this build ships a bundle for. STATIC, and deliberately not derived from
// BUNDLE_LOADERS: `tabs/Settings.jsx` reads `availableLocales()` at module scope, which can run
// before any entry point has registered anything, and a picker that grows as loaders arrive would
// show one language on first paint. This list is the app's answer to "what can I switch to";
// BUNDLE_LOADERS is the answer to "how do I fetch it", and they are different questions.
const SHIPPED_LOCALES = ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];

// Loaded bundles. Starts with Persian only; `ensureBundle()` fills the rest in as they are needed.
//
// ⚠️ THE TERNARY IS NOT DEFENSIVE PROGRAMMING — it has exactly one caller, and dropping it
// silently breaks the service worker (2026-09-13). `MESSAGES_FA` is always a real object in the
// app build and in every test. In the SERVICE-WORKER build only, vite.config.js's
// `buildPlugins.vite` plugin resolves `./messages.fa.js` to a stub exporting `undefined`, so
// sw.js does not inline 292 kB of Persian it re-parses on every push; it registers the 239-key
// `messages.sw.fa.js` subset instead. `{ fa: undefined }` would NOT do — `ensureBundle` and
// `t()` both test `BUNDLES[locale]` for truthiness, and an own-property holding `undefined`
// reads as present to `Object.hasOwn`. So the key must be ABSENT, not empty.
const BUNDLES = MESSAGES_FA ? { fa: MESSAGES_FA } : {};

// Locales whose bundle in BUNDLES is a SUBSET that a registered loader can complete. Only ever
// Persian, and only in the app build (see the import's comment). A plain object here means
// complete: every test and the service worker start with this set empty.
const BOOT_SUBSET = Symbol.for('dashtanFaBootSubset');
const PARTIAL = new Set(MESSAGES_FA && MESSAGES_FA[BOOT_SUBSET] === true ? ['fa'] : []);

// Arabic is REGISTERED as of 2026-08-24 (a deliberate product decision). It was gated behind this flag while the
// bundle was a 16-key demo; the t() key bundle reached 100% (1,194 keys) on 2026-08-24, covering
// every surface. Per-locale content modules (content.fa.js / content.ar.js) for the ~243 prose
// strings that live OUTSIDE the t() system (guides, self-checks, daily quotes — see content.jsx
// header) were added on 2026-08-28.
//
// ✅ REVIEWED on BOTH axes — native speaker AND clinician — 2026-09-05, a deliberate product decision. This line
// said "STILL UNREVIEWED" until then, while content.ar.js's own header had claimed the opposite
// since it shipped; the two sat in the tree contradicting each other with no record
// to arbitrate. Resolved in favour of reviewed, by the owner. See messages.ar.js's header — which,
// note, this comment referred readers to for weeks before that header was actually written.
//
// The flag stays here so registration can still be switched off in one line if something turns up.
// Reviewed does not mean frozen: an EDIT to any ar string re-opens review for that string.
//
// ✅ The 79-key value gap is CLOSED (2026-09-07): `ar ⊆ fa` is complete and every placeholder set
// matches. ⚠️ But the review status is now MIXED, not reviewed — those 79 were written on
// 2026-09-07, after the clearance, and a third of them are clinical. See messages.ar.js's header
// and the dated block at the end of that file; do not read the 2026-09-05 clearance as covering
// them.
//
// Switching it off removes `ar` from SHIPPED_LOCALES, which takes it out of the language picker as
// well as out of `BUNDLES` — one line, same as before, just against the list rather than a loader.
const ENABLE_DRAFT_AR = true;



// In-flight loads, so two callers switching to the same locale share one fetch and a failed load
// can be retried rather than being cached as a permanent failure.
const BUNDLE_PROMISES = new Map();

// Fetch and register a locale's bundle. TOTAL, like the sanitizers in engine.js: it never throws
// and never rejects. `true` means the bundle is in memory; `false` means it is not and `t()` will
// fall back to Persian — which is the SAME degradation a missing key already produces, so a failed
// chunk fetch (offline on a locale she has not visited before) shows Persian text rather than
// taking the screen down. Under this app's threat model a blank or crashed screen is worse than
// one in the wrong language, which is exactly what setLocale's own call site in sw.js already says.
//
// Asking for any locale also completes Persian (2026-11-16): every other bundle falls back to it
// key by key, so an Arabic screen over a Persian boot subset would show raw keys wherever the
// Arabic bundle has a gap. The result is still the requested locale's own.
export function ensureBundle(locale) {
  const base = baseLanguage(locale);
  const own = loadBundle(base);
  if (base === FALLBACK_LOCALE) return own;
  return Promise.all([own, loadBundle(FALLBACK_LOCALE)]).then(([ok]) => ok);
}

// The first-run screen's narrower question (2026-12-13): "can I draw THIS screen in this locale
// yet?" — not ensureBundle's "is everything complete". It loads the locale's OWN bundle only, and a
// boot subset counts as present, so a Persian first run never waits on the full Persian file and an
// English one does not wait on it either. Safe because the boot subset holds every key Root's graph
// uses (scripts/build-sw-messages.cjs), so a gap in the picked bundle still falls back to a real
// Persian sentence there, never a raw key. App.jsx's setAppLocale still calls ensureBundle, which
// completes Persian, before anything past onboarding draws. TOTAL, like ensureBundle.
export function ensureOwnBundle(locale) {
  const base = baseLanguage(locale);
  if (Object.hasOwn(BUNDLES, base)) return Promise.resolve(true);
  return loadBundle(base);
}

function loadBundle(base) {
  if (BUNDLES[base] && !PARTIAL.has(base)) return Promise.resolve(true);
  const load = BUNDLE_LOADERS[base];
  if (!load) return Promise.resolve(false);
  if (!BUNDLE_PROMISES.has(base)) {
    BUNDLE_PROMISES.set(base, Promise.resolve()
      .then(load)
      .then(messages => {
        if (messages && typeof messages === 'object') { BUNDLES[base] = messages; PARTIAL.delete(base); return true; }
        BUNDLE_PROMISES.delete(base);
        return false;
      })
      .catch(() => { BUNDLE_PROMISES.delete(base); return false; }));
  }
  return BUNDLE_PROMISES.get(base);
}

// Whether a locale's bundle is already in memory — the synchronous question `ensureBundle` cannot
// answer. Only `test/i18n.test.js` and the loader itself need this; UI code should await
// `ensureBundle` instead of polling it.
// A boot SUBSET does not count (2026-11-16): the question callers ask is "is it complete".
export const isBundleLoaded = locale => {
  const base = baseLanguage(locale);
  return Object.hasOwn(BUNDLES, base) && !PARTIAL.has(base);
};

// Persian is the source language: it is the locale the copy is written and clinically reviewed
// in, so it is also the fallback. A key missing from `ar` shows Persian rather than a raw key —
// wrong language, but still a real sentence.
const FALLBACK_LOCALE = 'fa';

const PLACEHOLDER = /\{(\w+)\}/g;

export function registerBundle(locale, messages) {
  if (!locale || typeof messages !== 'object' || messages === null) {
    throw new Error('registerBundle: expected (locale, messagesObject)');
  }
  BUNDLES[locale] = messages;
  PARTIAL.delete(locale);
}

// Which locales this build can OFFER. This is what the language picker renders from, NOT
// format.js's LOCALES — that list is the digit tables, which exist for locales that may have no
// words in them.
//
// ⚠️ It used to mean "which bundles are currently in memory", and that stopped being the right
// question when the bundles went lazy (2026-09-12): a locale now has no bundle until someone picks
// it, so the old definition would have shown a one-language picker nobody could use to reach a
// second language. It counts a locale as available when it is Persian, when it has a LOADER, or
// when a bundle was handed in directly through `registerBundle` (which is how the tests inject
// fixtures). Deleting a loader — the `ENABLE_DRAFT_AR` switch — still removes that locale here.
export const availableLocales = () =>
  [...new Set([...SHIPPED_LOCALES.filter(l => l !== 'ar' || ENABLE_DRAFT_AR), ...Object.keys(BUNDLES)])]
    .filter(l => l === 'fa' || SHIPPED_LOCALES.includes(l) || Object.keys(BUNDLES[l] || {}).length > 0);

export const pluralCategories = () => [...PLURAL_CATEGORIES];

export const messageKeys = (locale = FALLBACK_LOCALE) => Object.keys(BUNDLES[locale] || {});
export const hasMessage = (key, locale = FALLBACK_LOCALE) => Object.hasOwn(BUNDLES[locale] || {}, key);

// ---------------------------------------------------------------------------
// PLURALS (added 2026-08-24, a deliberate product decision)
//
// This file's header used to say `{name}` placeholders covered every observed case, and that
// Arabic's plural categories would be "the moment to reconsider". Writing messages.ar.js made the
// problem concrete: Arabic noun agreement after a numeral is NOT uniform, and «باقي ٣ يوم» is not
// a stylistic wobble, it is a grammatical error. Arabic has six categories and Intl knows them:
//
//   zero 0 · one 1 · two 2 · few 3-10 · many 11-99 · other 100+ and decimals
//
// Persian effectively has one form and English two, so both simply do not define category keys and
// nothing changes for them.
//
// SHAPE: per-category KEYS, not a nested object. `foo.bar.baz` may be joined by `.zero`/`.one`/
// `.two`/`.few`/`.many`/`.other`, and `t()` picks one when a `count` value is passed:
//
//   'calendar.headline.daysUntil.few':  'باقٍ {count} أيام'
//   'calendar.headline.daysUntil.many': 'باقٍ {count} يومًا'
//
// Keys rather than a nested value because every guard in test/i18n.test.js — the missing-key
// scanner, the orphan check, the naming rule, the placeholder check — assumes bundle values are
// flat strings. A nested object would have blinded all four at once. The orphan guard instead
// learns one rule: a category key counts as used when its BASE key is used in source.
//
// `count` is a RESERVED value name: it is the only one that drives selection. That is the ICU and
// i18next convention, and picking "whichever number happens to be there" would be unpredictable
// the moment a message carries two numbers.
const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];

// Cached per locale — constructing Intl.PluralRules on every render of every countdown is real
// work on the low-end Android this app targets.
const pluralRulesCache = new Map();
function pluralCategory(locale, count) {
  if (!pluralRulesCache.has(locale)) {
    let rules = null;
    // Small-ICU builds and very old WebViews may not have PluralRules, or may not know this
    // locale. Degrade to 'other' — the base key still resolves, so the sentence is grammatically
    // imperfect rather than missing. Never throw from a render path.
    try { rules = new Intl.PluralRules(locale); } catch { rules = null; }
    pluralRulesCache.set(locale, rules);
  }
  const rules = pluralRulesCache.get(locale);
  if (!rules) return 'other';
  try { return rules.select(count); } catch { return 'other'; }
}

// Given a base key and the values, return the key actually to look up. Falls through
// category -> 'other' -> base, so a bundle that defines no categories behaves exactly as before.
function pluralKeyFor(key, values, locale, bundle) {
  if (!bundle || !values || typeof values.count !== 'number' || !Number.isFinite(values.count)) return null;
  const category = pluralCategory(locale, values.count);
  if (Object.hasOwn(bundle, `${key}.${category}`)) return `${key}.${category}`;
  if (Object.hasOwn(bundle, `${key}.other`)) return `${key}.other`;
  return null;
}

// Resolve a key to a template in the active locale, falling back to Persian, then to null.
// Reads `getLocale()` on every call rather than caching: the locale is module state in
// locale-core.js and can change at runtime, and a cache here would be a second thing to invalidate.
//
// The plural lookup is tried per BUNDLE, not once globally: Arabic may define categories for a key
// that Persian only has in its base form, and the Arabic ones must win while Arabic is active
// without the Persian fallback then landing on a category key it does not have.
function templateFor(key, values) {
  // Bundles are keyed on the base LANGUAGE: 'ar-SY' and 'ar-EG' share one Arabic bundle and differ
  // only in what Intl gives them for month names. Plural rules take the full tag, which is correct —
  // categories are a property of the language but Intl accepts either.
  const locale = baseLanguage(getLocale());
  const active = BUNDLES[locale];
  if (active) {
    const pk = pluralKeyFor(key, values, locale, active);
    if (pk) return active[pk];
    if (Object.hasOwn(active, key)) return active[key];
  }
  const fallback = BUNDLES[FALLBACK_LOCALE];
  if (fallback) {
    const pk = pluralKeyFor(key, values, FALLBACK_LOCALE, fallback);
    if (pk) return fallback[pk];
    if (Object.hasOwn(fallback, key)) return fallback[key];
  }
  return null;
}

// Numbers are localized automatically; everything else is passed through untouched.
//
// This is the one implicit behaviour in the file and it is deliberate: nearly every
// interpolated value in this app is a count of days or cycles, every one of them currently
// carries a hand-written `toLocaleDigits(...)` at the call site, and forgetting one produces
// a single Latin numeral in a Persian sentence — a bug that is easy to make and hard to see.
// Making the type decide removes that whole class. A value that must stay Latin (a version
// string, an ID) is passed as a STRING, which is both the escape hatch and the documentation.
const renderValue = v => (typeof v === 'number' ? toLocaleDigits(v) : v);

// A number that is not finite is treated as MISSING, not rendered. Found 2026-08-24 by the plural
// tests: `{count: NaN}` used to put the literal text "NaN" into a sentence — «NaN روز دیگه» — which
// reads as broken data rather than as a bug marker. Leaving `{count}` visible is the same
// degradation an absent value already gets, and it is consistent with the null/undefined rule.
const isMissing = (values, name) =>
  !values || !Object.hasOwn(values, name) || values[name] == null ||
  (typeof values[name] === 'number' && !Number.isFinite(values[name]));

// Fill `{name}` placeholders and return a STRING. Any non-string value is stringified by the
// concatenation, so this is only correct for strings and numbers — pass a React element and
// you get "[object Object]". `splitMessage` is the one to use for elements.
export function formatMessage(template, values) {
  if (template == null) return '';
  return String(template).replace(PLACEHOLDER, (whole, name) => {
    if (isMissing(values, name)) return whole;
    return String(renderValue(values[name]));
  });
}

// Split a template into an array of literal text chunks and interpolated values, so a caller
// can put a React element in the middle of a sentence without the sentence being cut into
// per-locale fragments. Pure: the parts are returned as-is and it is the caller's job (see
// T.jsx) to give them React keys.
//
// Empty chunks are dropped so a template that starts or ends with a placeholder does not
// produce leading/trailing empty strings for React to render.
export function splitMessage(template, values) {
  if (template == null) return [];
  const parts = [];
  let lastIndex = 0;
  const src = String(template);
  PLACEHOLDER.lastIndex = 0;   // the regex is module-level and /g — reset before every use
  let m;
  while ((m = PLACEHOLDER.exec(src)) !== null) {
    if (m.index > lastIndex) parts.push(src.slice(lastIndex, m.index));
    const name = m[1];
    parts.push(isMissing(values, name) ? m[0] : renderValue(values[name]));   // unfilled stays visible
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < src.length) parts.push(src.slice(lastIndex));
  return parts;
}

// The two public lookups. `t` for text, `tParts` for text with elements in it.
export const t = (key, values) => {
  const template = templateFor(key, values);
  return template == null ? key : formatMessage(template, values);
};

export const tParts = (key, values) => {
  const template = templateFor(key, values);
  return template == null ? [key] : splitMessage(template, values);
};
