// The message layer (src/i18n.js, src/messages.fa.js) — third step of the fa/ar/en work.
//
// Two kinds of test here, and the second matters more than the first:
//
//   1. Behaviour of the formatter itself — placeholders, number localization, degradation.
//   2. A STATIC KEY GUARD that reads src/ and fails if any key used in code is missing from the
//      bundle, or any bundle key is orphaned. This is the real protection. `t()` deliberately
//      never throws — a missing key renders as the key rather than taking a screen down through
//      the ErrorBoundary — which means a typo would otherwise ship silently and only be found by
//      a user reading «calendar.headline.dueToday» on her calendar.
//
// Negative controls, run against this file before it was committed:
//   - renaming a key in messages.fa.js but not at its call site  -> key guard fails (3 tests)
//   - adding an unused key to the bundle                         -> orphan guard fails
//   - making renderValue pass numbers through unconverted        -> digit tests fail (4 tests)
//   - dropping the PLACEHOLDER.lastIndex reset in splitMessage   -> NOTHING FAILS. Recorded
//     because it was expected to fail and did not: `exec()` in a loop that runs to null resets
//     lastIndex itself, and formatMessage's `.replace()` does too, so the explicit reset is
//     defence against a future early `break`, not something today's code depends on. The reuse
//     test below is therefore a property pin, not a guard on that line — do not read it as one.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stripComments } = require('./strip-comments.cjs');
// Keys deliberately not yet translated — see that file's header for why a MISSING value beats a
// Persian one pasted in to make these guards green. pending-translation.test.js keeps it shrinking.
const PENDING_TRANSLATION = new Set(require('./pending-translation.cjs'));

// Arabic is a REGISTERED bundle now, so a test that overrides it must put the real one back —
// `registerBundle('ar', {})` in a finally block used to be harmless cleanup and would now blank
// the shipped bundle for every later test in the same process. Found the moment the flag flipped.
const restoreArabic = async (registerBundle) =>
  registerBundle('ar', (await import('../src/messages.ar.js')).MESSAGES_AR);
const restoreUrdu = async (registerBundle) =>
  registerBundle('ur', (await import('../src/messages.ur.js')).MESSAGES_UR);
const restorePashto = async (registerBundle) =>
  registerBundle('ps', (await import('../src/messages.ps.js')).MESSAGES_PS);
const restoreEnglish = async (registerBundle) =>
  registerBundle('en', (await import('../src/messages.en.js')).MESSAGES_EN);
const restoreSpanish = async (registerBundle) =>
  registerBundle('es', (await import('../src/messages.es.js')).MESSAGES_ES);
const restoreFrench = async (registerBundle) =>
  registerBundle('fr', (await import('../src/messages.fr.js')).MESSAGES_FR);

let M, F;
const load = async () => {
  M ??= await import('../src/i18n.js');
  F ??= await import('../src/format.js');
  return { ...M, ...F };
};

// ---------------------------------------------------------------------------
// formatMessage
// ---------------------------------------------------------------------------

test('formatMessage: substitutes named placeholders', async () => {
  const { formatMessage } = await load();
  assert.equal(formatMessage('{days} روز دیگه', { days: '۵' }), '۵ روز دیگه');
  assert.equal(formatMessage('از {from} به {to} روز', { from: '۳۴', to: '۲۹' }), 'از ۳۴ به ۲۹ روز');
});

test('formatMessage: the SAME placeholder can appear more than once', async () => {
  const { formatMessage } = await load();
  // Not currently used by any string, but a translation is free to repeat a value where the
  // source language did not — that is exactly the kind of freedom named placeholders exist to give.
  assert.equal(formatMessage('{n} از {n}', { n: '۳' }), '۳ از ۳');
});

test('formatMessage: numbers get the active locale\'s digits, strings pass through verbatim', async () => {
  const { formatMessage, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    // The one implicit behaviour in i18n.js, and the reason it exists: every interpolated value in
    // this app is a count, each used to carry a hand-written toLocaleDigits() at the call site, and
    // forgetting one produced a lone Latin numeral inside a Persian sentence.
    assert.equal(formatMessage('{days} روز', { days: 5 }), '۵ روز');
    setLocale('ar');
    assert.equal(formatMessage('{days} يوم', { days: 5 }), '٥ يوم');
    setLocale('en');
    assert.equal(formatMessage('{days} days', { days: 5 }), '5 days');
    // A STRING is the documented escape hatch for a value that must not be converted.
    setLocale('fa');
    assert.equal(formatMessage('v{n}', { n: '2.1' }), 'v2.1');
  } finally { setLocale(original); }
});

test('formatMessage: a missing or null value leaves the placeholder visible rather than blank', async () => {
  const { formatMessage } = await load();
  // Deliberate: an obviously-broken string is findable in QA, whereas a silently-empty one reads
  // as finished copy. Neither can throw — see i18n.js's header on why nothing here raises.
  assert.equal(formatMessage('{days} روز', {}), '{days} روز');
  assert.equal(formatMessage('{days} روز', undefined), '{days} روز');
  assert.equal(formatMessage('{days} روز', { days: null }), '{days} روز');
  assert.equal(formatMessage('{days} روز', { days: undefined }), '{days} روز');
});

test('formatMessage: 0 and empty string ARE substituted — only null/undefined are "missing"', async () => {
  const { formatMessage } = await load();
  assert.equal(formatMessage('{days} روز', { days: 0 }), '۰ روز');
  assert.equal(formatMessage('{x}!', { x: '' }), '!');
});

test('formatMessage: a null template yields empty string, not a crash', async () => {
  const { formatMessage } = await load();
  assert.equal(formatMessage(null), '');
  assert.equal(formatMessage(undefined), '');
});

// ---------------------------------------------------------------------------
// splitMessage — the part <T> is built on
// ---------------------------------------------------------------------------

test('splitMessage: returns literal chunks and values in order', async () => {
  const { splitMessage } = await load();
  assert.deepEqual(splitMessage('از {from} به {to} روز', { from: 'A', to: 'B' }),
    ['از ', 'A', ' به ', 'B', ' روز']);
});

test('splitMessage: passes non-string values (React elements) through untouched', async () => {
  const { splitMessage } = await load();
  // The whole point: an element must arrive at the caller as an OBJECT, not stringified into
  // "[object Object]" the way formatMessage would.
  const el = { $$typeof: Symbol.for('react.element'), type: 'b', props: { children: '۲۹' } };
  const parts = splitMessage('حدود {avg} روز', { avg: el });
  assert.equal(parts.length, 3);
  assert.equal(parts[1], el, 'the element must be the identical object, not a copy or a string');
});

test('splitMessage: no empty chunks when a placeholder leads or trails', async () => {
  const { splitMessage } = await load();
  // React renders '' harmlessly but it pollutes the parts array and every snapshot of it.
  assert.deepEqual(splitMessage('{n} روز', { n: 'X' }), ['X', ' روز']);
  assert.deepEqual(splitMessage('روز {n}', { n: 'X' }), ['روز ', 'X']);
  assert.deepEqual(splitMessage('{n}', { n: 'X' }), ['X']);
  assert.deepEqual(splitMessage('بدون جانگهدار'), ['بدون جانگهدار']);
});

test('splitMessage: repeated calls are independent — the shared /g regex is reset', async () => {
  const { splitMessage } = await load();
  // PLACEHOLDER is module-level and /g, so lastIndex is shared state across calls. Today it
  // cannot actually leak — the loop runs until exec() returns null, which resets it — so this
  // pins the PROPERTY (two identical calls agree) rather than guarding the explicit reset line;
  // removing that line was tried and this test still passed. It earns its place because the
  // property would break the moment anyone adds an early `break` to the loop.
  const first = splitMessage('از {from} به {to}', { from: 'A', to: 'B' });
  const second = splitMessage('از {from} به {to}', { from: 'A', to: 'B' });
  assert.deepEqual(second, first);
  assert.deepEqual(second, ['از ', 'A', ' به ', 'B']);
});

test('splitMessage: an unfilled placeholder stays visible, same as formatMessage', async () => {
  const { splitMessage } = await load();
  assert.deepEqual(splitMessage('حدود {avg} روز', {}), ['حدود ', '{avg}', ' روز']);
});

// ---------------------------------------------------------------------------
// t / tParts — lookup, fallback, and the word-order property
// ---------------------------------------------------------------------------

test('t: resolves a real key from the Persian bundle', async () => {
  const { t } = await load();
  assert.equal(t('calendar.headline.dueToday'), 'طبق پیش‌بینی، پریودت امروز شروع می‌شه');
  assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
});

test('t: an unknown key renders the key itself and never throws', async () => {
  const { t, tParts } = await load();
  assert.equal(t('no.such.key'), 'no.such.key');
  assert.deepEqual(tParts('no.such.key'), ['no.such.key']);
});

test('t: falls back to Persian for a key the active locale is missing', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    registerBundle('en', { 'calendar.headline.dueToday': 'Today' });
    setLocale('en');
    assert.equal(t('calendar.headline.dueToday'), 'Today', 'the locale bundle wins when it has the key');
    // Persian is the source language, so a gap in a translation shows a real sentence in the
    // wrong language rather than a raw key.
    assert.equal(t('calendar.headline.mayStartSoon'), 'ممکنه همین روزها شروع بشه');
  } finally { setLocale(original); await restoreEnglish(registerBundle); }
});

test('WORD ORDER: the same call reorders per locale — the reason this layer exists', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    // cycleHeadline.js used to build the hedged countdown as `'حدود ' + n + ' روز دیگه'`.
    // Concatenation fixes the hedge, the number and the noun in one order forever. With a
    // template each locale places them independently — here English puts the number in the
    // middle of a phrase that Persian starts with.
    registerBundle('en', { 'calendar.headline.daysUntilApprox': 'in about {count} days' });
    assert.equal(t('calendar.headline.daysUntilApprox', { count: 5 }), 'حدود ۵ روز دیگه');
    setLocale('en');
    assert.equal(t('calendar.headline.daysUntilApprox', { count: 5 }), 'in about 5 days');
  } finally { setLocale(original); await restoreEnglish(registerBundle); }
});

test('registerBundle: rejects a malformed call', async () => {
  const { registerBundle } = await load();
  assert.throws(() => registerBundle('', {}), /expected/);
  assert.throws(() => registerBundle('en', null), /expected/);
});

// ---------------------------------------------------------------------------
// The draft Arabic bundle
// ---------------------------------------------------------------------------

test('messages.ar.js IS registered, and the picker offers exactly the locales with bundles', async () => {
  const { availableLocales } = await load();
  // availableLocales() drives the Settings language row, so this test is what decides whether a
  // language appears in front of real users.
  //
  // It asserted ['fa'] from 2026-08-23 to 2026-08-24, deliberately failing whenever ENABLE_DRAFT_AR
  // was flipped, to stop a 16-key demo bundle being shipped by accident after someone demoed it.
  // Arabic reached 45% with every unavoidable surface complete, so it is registered now and this
  // assertion moved rather than being deleted — the guard still exists, it just guards a different
  // line. Adding a THIRD locale must be a deliberate edit here too.
  assert.deepEqual(availableLocales().sort(), ['ar', 'en', 'es', 'fa', 'fr', 'hy', 'ps', 'ur']);
});

test('every Arabic key exists in Persian — the draft cannot invent keys nothing reads', async () => {
  const { hasMessage, pluralCategories } = await load();
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  // A plural CATEGORY key is legitimate when Persian has the BASE key: Arabic needs six forms
  // where Persian needs one, so `daysUntil.few` existing only in Arabic is correct, not a stray.
  const cats = new Set(pluralCategories());
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const stray = Object.keys(ar).filter(k => !hasMessage(baseOf(k), 'fa'));
  assert.deepEqual(stray, [],
    'these keys are in the Arabic bundle but not in Persian, so no call site reads them — either ' +
    'a typo, or a key that was renamed on the fa side only:\n' + stray.join('\n'));
  assert.ok(Object.keys(ar).length >= 15, 'sanity: the draft should still have its ~16 keys');
});

// ADDED 2026-09-07, the day the gap was closed, and this is the direction that had no guard.
// The test above catches an Arabic key Persian does not have. NOTHING caught the reverse — a
// Persian key with no Arabic VALUE — because `t()` falls back to Persian and nothing throws, so
// the failure mode is silent by design: an Arabic-locale user reads a Persian sentence mid-screen
// and no test, build or lint notices. It went unnoticed for weeks at 107 keys and then at 79, and
// the count was quoted from an older note more than once instead of measured. A guard that only
// checks one direction of a subset relation is half a guard.
test('every Persian key has an Arabic value — the ar<-fa fallback must not hide a gap', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const missing = Object.keys(fa)
    .filter(k => !Object.hasOwn(ar, k))
    .filter(k => !PENDING_TRANSLATION.has(k));
  assert.deepEqual(missing, [],
    `${missing.length} Persian key(s) have no Arabic value. An ar-locale user sees these in ` +
    'PERSIAN via the fallback — nothing crashes, which is exactly why this needs a test rather ' +
    'than QA. Add them to messages.ar.js.\n' + missing.join('\n'));
});

test('Arabic placeholders match their Persian counterparts exactly', async () => {
  const { pluralCategories } = await load();
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const cats = new Set(pluralCategories());
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  // A translation may reorder placeholders freely — that is the whole point of named ones — but it
  // may not drop or invent them. A dropped {days} renders a sentence with the number missing, which
  // reads as finished copy and is exactly the kind of thing no reviewer notices.
  const names = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const bad = [];
  for (const [key, value] of Object.entries(ar)) {
    // Compare against the Persian BASE key. A plural form may legitimately DROP the placeholder —
    // «يوم واحد متبقٍ» names the count in words rather than digits — so a category key is allowed
    // to use a subset of the base's placeholders, but never to invent one.
    const base = baseOf(key);
    const want = new Set(names(fa[base])), got = names(value);
    const invented = got.filter(g => !want.has(g));
    if (invented.length) bad.push(`${key}: uses [${invented}] which fa's ${base} does not have`);
    if (base === key && names(fa[base]).join(',') !== got.join(',')) {
      bad.push(`${key}: fa has [${[...want]}], ar has [${got}]`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no Arabic string names a medical condition that its Persian source does not', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  // REPLACES an older guard that asserted the Arabic bundle contained NO clinical copy at all.
  // That policy ended 2026-08-24 when a full clinical translation was supplied; the useful
  // question is no longer "is any clinical copy translated" but "did the translation invent a
  // diagnosis". AGENTS.md's vulvovaginal rule is explicit that this copy must never name a
  // condition, however strongly the symptoms suggest one — CDC 2021 found prior clinician-
  // diagnosed VVC does not make self-diagnosis more accurate, and a tracker that names it feeds
  // exactly that failure. Two conditions ARE named (PCOS, endometriosis) and both are named in the
  // Persian, so they are faithful; anything else appearing only on the Arabic side is invented.
  const CONDITIONS = [
    ['المبيضات', 'candidiasis'], ['الفطريات', 'thrush'], ['الكانديدا', 'candida'],
    ['الجرثومي', 'bacterial vaginosis'], ['التهاب المهبل', 'vaginitis'],
    ['بطانة الرحم المهاجرة', 'endometriosis'], ['الانتباذ', 'endometriosis'],
    ['تكيس المبايض', 'PCOS'], ['تكيّس المبايض', 'PCOS'],
    ['الأورام الليفية', 'fibroids'], ['السرطان', 'cancer'], ['الغدة الدرقية', 'thyroid'],
  ];
  // The Persian equivalents, so "does the source name it too" is a real check rather than a guess.
  const FA_EQUIV = {
    'endometriosis': ['اندومتریوز', 'آندومتریوز'],
    'PCOS': ['تخمدان پلی‌کیستیک', 'PCOS'],
    'candidiasis': ['کاندیدا'], 'thrush': ['قارچ'], 'candida': ['کاندیدا'],
    'bacterial vaginosis': ['واژینوز'], 'vaginitis': ['واژینیت'],
    'fibroids': ['فیبروم'], 'cancer': ['سرطان'], 'thyroid': ['تیروئید'],
  };
  // A plural CATEGORY key (`.few`, `.many`, …) has no Persian twin: its source is the BASE key.
  // Reading `fa[key]` there found nothing, so every category form of a key that faithfully names
  // a condition was reported as inventing it (2026-12-13, when the agreement fix pluralized them).
  const { pluralCategories } = await load();
  const cats = new Set(pluralCategories());
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) && !Object.hasOwn(fa, k) ? k.slice(0, i) : k; };
  const invented = [];
  for (const [key, value] of Object.entries(ar)) {
    for (const [needle, name] of CONDITIONS) {
      if (!value.includes(needle)) continue;
      const source = fa[baseOf(key)] || '';
      const namedInSource = (FA_EQUIV[name] || []).some(w => source.includes(w));
      if (!namedInSource) invented.push(`${key}: Arabic names "${name}" but the Persian source does not`);
    }
  }
  assert.deepEqual(invented, [], invented.join('\n'));
});

test('the Arabic bundle renders with Arabic-Indic digits when registered', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const original = getLocale();
  try {
    // The end-to-end proof, exercised here rather than depending on ENABLE_DRAFT_AR: one call,
    // one locale switch, and both the words AND the numerals change.
    registerBundle('ar', ar);
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
    setLocale('ar');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), 'باقٍ ٥ أيام');
    assert.equal(t('phase.label.follicular'), 'الطور الجريبي');
    // Arabic now covers symptom labels, so the fallback is demonstrated on a surface it does NOT
    // cover yet — an untranslated key must still produce a real Persian sentence, never a raw key.
    assert.equal(t('symptom.label.cramps'), 'تقلصات / مغص', 'Arabic covers the symptom catalog');
    // The uncovered key is found at RUNTIME rather than hard-coded. Two hard-coded examples have
    // already rotted here as Arabic coverage grew — first `symptom.label.cramps`, then
    // `dataTab.contraceptionMethod.injectable`. Deriving it means this assertion keeps testing the
    // fallback for as long as a gap exists, and stops testing it only when Arabic is complete.
    const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
    const uncovered = Object.keys(fa).find(k => !Object.hasOwn(ar, k));
    if (uncovered) {
      assert.equal(t(uncovered), fa[uncovered],
        `an uncovered key (${uncovered}) must fall back to Persian, never render the key itself`);
    }
  } finally { setLocale(original); await restoreArabic(registerBundle); }
});

// ---------------------------------------------------------------------------
// The Urdu bundle
// ---------------------------------------------------------------------------

test('every Urdu key exists in Persian — the bundle cannot invent keys nothing reads', async () => {
  const { hasMessage } = await load();
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const stray = Object.keys(ur).filter(k => !hasMessage(baseOf(k), 'fa'));
  assert.deepEqual(stray, [],
    'these keys are in the Urdu bundle but not in Persian:\n' + stray.join('\n'));
});

test('every Persian key has an Urdu value — the ur<-fa fallback must not hide a gap', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const missing = Object.keys(fa)
    .filter(k => !Object.hasOwn(ur, k))
    .filter(k => !PENDING_TRANSLATION.has(k));
  assert.deepEqual(missing, [],
    `${missing.length} Persian key(s) have no Urdu value. Add them to messages.ur.js.\n` + missing.join('\n'));
});

test('Urdu placeholders match their Persian counterparts exactly', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const names = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const bad = [];
  for (const [key, value] of Object.entries(ur)) {
    const base = baseOf(key);
    const want = new Set(names(fa[base])), got = names(value);
    const invented = got.filter(g => !want.has(g));
    if (invented.length) bad.push(`${key}: uses [${invented}] which fa's ${base} does not have`);
    if (base === key && names(fa[base]).join(',') !== got.join(',')) {
      bad.push(`${key}: fa has [${[...want]}], ur has [${got}]`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no Urdu string names a medical condition that its Persian source does not', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const CONDITIONS = [
    ['کینڈائیڈا', 'candidiasis'], ['کینڈیڈیاسس', 'candidiasis'], ['کاندیدا', 'candidiasis'],
    ['پھپھوندی', 'thrush'], ['فنگس', 'thrush'], ['قارچ', 'thrush'],
    ['بیکٹیریل واجینوسس', 'bacterial vaginosis'], ['بیکٹیریل ویجینوسس', 'bacterial vaginosis'], ['واژینوز', 'bacterial vaginosis'],
    ['واجینائٹس', 'vaginitis'], ['وجائنائٹس', 'vaginitis'], ['واژینیت', 'vaginitis'],
    ['اینڈومیٹریوسس', 'endometriosis'], ['اندومتریوز', 'endometriosis'], ['آندومتریوز', 'endometriosis'],
    ['پولی سسٹک', 'PCOS'], ['PCOS', 'PCOS'], ['تخمدان پلی‌کیستیک', 'PCOS'],
    ['فائبرائیڈ', 'fibroids'], ['فیبروم', 'fibroids'],
    ['کینسر', 'cancer'], ['سرطان', 'cancer'],
    ['تھائیرائیڈ', 'thyroid'], ['تھائرائڈ', 'thyroid'], ['تیروئید', 'thyroid'],
  ];
  const FA_EQUIV = {
    'endometriosis': ['اندومتریوز', 'آندومتریوز'],
    'PCOS': ['تخمدان پلی‌کیستیک', 'PCOS'],
    'candidiasis': ['کاندیدا'], 'thrush': ['قارچ'], 'candida': ['کاندیدا'],
    'bacterial vaginosis': ['واژینوز'], 'vaginitis': ['واژینیت'],
    'fibroids': ['فیبروم'], 'cancer': ['سرطان'], 'thyroid': ['تیروئید'],
  };
  const invented = [];
  for (const [key, value] of Object.entries(ur)) {
    const base = baseOf(key);
    for (const [needle, name] of CONDITIONS) {
      if (!value.includes(needle)) continue;
      const source = fa[base] || '';
      const namedInSource = (FA_EQUIV[name] || []).some(w => source.includes(w));
      if (!namedInSource) invented.push(`${key}: Urdu names "${name}" but the Persian source does not`);
    }
  }
  assert.deepEqual(invented, [], invented.join('\n'));
});

test('the Urdu bundle renders with Eastern Arabic-Indic digits when registered', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const original = getLocale();
  try {
    registerBundle('ur', ur);
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
    setLocale('ur');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ دن باقی');
    assert.equal(t('phase.label.follicular'), 'فولیکولر');
  } finally { setLocale(original); await restoreUrdu(registerBundle); }
});

test('plurals: Urdu selects one and other categories, with the right grammar in each', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const original = getLocale();
  try {
    registerBundle('ur', ur);
    setLocale('ur');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), '۱ دن باقی');
    assert.equal(t('calendar.headline.daysUntil', { count: 3 }), '۳ دن باقی');
  } finally { setLocale(original); await restoreUrdu(registerBundle); }
});

// Prereview K2 Finding C (2026-12-21): `daysOverdue` is a plain COUNT and the suffix carries the
// meaning, as in fa/ar/en (the clinical-copy review of 2026-09-27: "a count of days, never a judgement").
// es and fr used to put "de retraso"/"de retard" in the count itself. ur/ps still do: they wait for a
// native speaker.
test('daysOverdue: es and fr render a plain count; the suffix says "after the expected date"', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    for (const [l, restore, one, three, suffix, late] of [
      ['es', restoreSpanish, '1 día', '3 días', 'después de la fecha prevista', /retraso/],
      ['fr', restoreFrench, '1 jour', '3 jours', 'après la date prévue', /retard/],
    ]) {
      await restore(registerBundle);
      setLocale(l);
      assert.equal(t('calendar.headline.daysOverdue', { count: 1 }), one, l);
      assert.equal(t('calendar.headline.daysOverdue', { count: 3 }), three, l);
      assert.equal(t('calendar.headline.overdueSuffix'), suffix, l);
      assert.doesNotMatch(t('calendar.headline.daysOverdue', { count: 3 }), late, `${l}: the count must not say late`);
    }
  } finally { setLocale(original); }
});

test('plurals: the Urdu bundle defines both categories for each pluralized key', async () => {
  const ur = (await import('../src/messages.ur.js')).MESSAGES_UR;
  const cats = ['one', 'other'];
  const bases = [
    'calendar.headline.daysOverdue',
    'calendar.headline.daysUntil',
    'calendar.headline.daysUntilApprox',
    'wiki.search.resultCount',
    'wiki.article.itemCount',
    'notif.coOccurrence.body'
  ];
  const missing = [];
  for (const base of bases) {
    for (const c of cats) if (!Object.hasOwn(ur, `${base}.${c}`)) missing.push(`${base}.${c}`);
    if (!Object.hasOwn(ur, base)) missing.push(`${base} (base key, the no-Intl fallback)`);
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

// ---------------------------------------------------------------------------
// The Pashto bundle
// ---------------------------------------------------------------------------

test('every Pashto key exists in Persian — the bundle cannot invent keys nothing reads', async () => {
  const { hasMessage } = await load();
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const stray = Object.keys(ps).filter(k => !hasMessage(baseOf(k), 'fa'));
  assert.deepEqual(stray, [],
    'these keys are in the Pashto bundle but not in Persian:\n' + stray.join('\n'));
});

test('every Persian key has a Pashto value — the ps<-fa fallback must not hide a gap', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const missing = Object.keys(fa)
    .filter(k => !Object.hasOwn(ps, k))
    .filter(k => !PENDING_TRANSLATION.has(k));
  assert.deepEqual(missing, [],
    `${missing.length} Persian key(s) have no Pashto value. Add them to messages.ps.js.\n` + missing.join('\n'));
});

test('Pashto placeholders match their Persian counterparts exactly', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const names = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const bad = [];
  for (const [key, value] of Object.entries(ps)) {
    const base = baseOf(key);
    const want = new Set(names(fa[base])), got = names(value);
    const invented = got.filter(g => !want.has(g));
    if (invented.length) bad.push(`${key}: uses [${invented}] which fa's ${base} does not have`);
    if (base === key && names(fa[base]).join(',') !== got.join(',')) {
      bad.push(`${key}: fa has [${[...want]}], ps has [${got}]`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no Pashto string names a medical condition that its Persian source does not', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const CONDITIONS = [
    ['کاندیدا', 'candidiasis'], ['کینڈائیډا', 'candidiasis'], ['فنګس', 'thrush'], ['قارچ', 'thrush'],
    ['باکتریایي واژینوز', 'bacterial vaginosis'], ['واژینوز', 'bacterial vaginosis'],
    ['واژینیت', 'vaginitis'],
    ['اندومتریوز', 'endometriosis'], ['انډومیټریوسیس', 'endometriosis'], ['اندومیټریوسیس', 'endometriosis'],
    ['پولی‌کیسټیک', 'PCOS'], ['پولی کیسټیک', 'PCOS'], ['PCOS', 'PCOS'], ['تخمدان پلی‌کیستیک', 'PCOS'],
    ['فیبروم', 'fibroids'], ['فایبرایډ', 'fibroids'], ['فایبروایډ', 'fibroids'],
    ['سرطان', 'cancer'], ['کینسر', 'cancer'],
    ['تیروئید', 'thyroid'], ['تایرایډ', 'thyroid'],
  ];
  const FA_EQUIV = {
    'endometriosis': ['اندومتریوز', 'آندومتریوز'],
    'PCOS': ['تخمدان پلی‌کیستیک', 'PCOS'],
    'candidiasis': ['کاندیدا'], 'thrush': ['قارچ'], 'candida': ['کاندیدا'],
    'bacterial vaginosis': ['واژینوز'], 'vaginitis': ['واژینیت'],
    'fibroids': ['فیبروم'], 'cancer': ['سرطان'], 'thyroid': ['تیروئید'],
  };
  const invented = [];
  for (const [key, value] of Object.entries(ps)) {
    const base = baseOf(key);
    for (const [needle, name] of CONDITIONS) {
      if (!value.includes(needle)) continue;
      const source = fa[base] || '';
      const namedInSource = (FA_EQUIV[name] || []).some(w => source.includes(w));
      if (!namedInSource) invented.push(`${key}: Pashto names "${name}" but the Persian source does not`);
    }
  }
  assert.deepEqual(invented, [], invented.join('\n'));
});

test('the Pashto bundle renders with Eastern Arabic-Indic digits when registered', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const original = getLocale();
  try {
    registerBundle('ps', ps);
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
    setLocale('ps');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ ورځې پاتې');
    assert.equal(t('phase.label.follicular'), 'فولیکولر مرحله');
  } finally { setLocale(original); await restorePashto(registerBundle); }
});

test('plurals: Pashto selects one and other categories, with the right grammar in each', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const original = getLocale();
  try {
    registerBundle('ps', ps);
    setLocale('ps');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), '۱ ورځ پاتې');
    assert.equal(t('calendar.headline.daysUntil', { count: 3 }), '۳ ورځې پاتې');
  } finally { setLocale(original); await restorePashto(registerBundle); }
});

test('plurals: the Pashto bundle defines both categories for each pluralized key', async () => {
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const cats = ['one', 'other'];
  const bases = [
    'calendar.headline.daysOverdue',
    'calendar.headline.daysUntil',
    'calendar.headline.daysUntilApprox',
    'wiki.search.resultCount',
    'wiki.article.itemCount',
    'notif.coOccurrence.body'
  ];
  const missing = [];
  for (const base of bases) {
    for (const c of cats) if (!Object.hasOwn(ps, `${base}.${c}`)) missing.push(`${base}.${c}`);
    if (!Object.hasOwn(ps, base)) missing.push(`${base} (base key, the no-Intl fallback)`);
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

// ---------------------------------------------------------------------------
// The English bundle
// ---------------------------------------------------------------------------

test('every English key exists in Persian — the bundle cannot invent keys nothing reads', async () => {
  const { hasMessage, pluralCategories } = await load();
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const cats = new Set(pluralCategories());
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const stray = Object.keys(en).filter(k => !hasMessage(baseOf(k), 'fa'));
  assert.deepEqual(stray, [],
    'these keys are in the English bundle but not in Persian, so no call site reads them:\n' + stray.join('\n'));
  assert.ok(Object.keys(en).length >= 1700, 'sanity: the bundle should have ~1773 keys');
});

test('every Persian key has an English value — the en<-fa fallback must not hide a gap', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const missing = Object.keys(fa)
    .filter(k => !Object.hasOwn(en, k))
    .filter(k => !PENDING_TRANSLATION.has(k));
  assert.deepEqual(missing, [],
    `${missing.length} Persian key(s) have no English value. Add them to messages.en.js.\n` + missing.join('\n'));
});

test('English placeholders match their Persian counterparts exactly', async () => {
  const { pluralCategories } = await load();
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const cats = new Set(pluralCategories());
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const names = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const bad = [];
  for (const [key, value] of Object.entries(en)) {
    const base = baseOf(key);
    const want = names(fa[base] || '');
    const got = names(value);
    const isCategory = key !== base;
    if (isCategory) {
      if (got.some(n => !want.includes(n))) bad.push(`${key}: en invented placeholders [${got}]`);
    } else if (JSON.stringify(want) !== JSON.stringify(got)) {
      bad.push(`${key}: fa has [${[...want]}], en has [${got}]`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no English string names a medical condition that its Persian source does not', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const CONDITIONS = [
    [/\bcandidiasis\b/i, 'candidiasis'], [/\bthrush\b/i, 'thrush'], [/\bcandida\b/i, 'candidiasis'],
    [/\bbacterial vaginosis\b/i, 'bacterial vaginosis'],
    [/\bvaginitis\b/i, 'vaginitis'],
    [/\bendometriosis\b/i, 'endometriosis'],
    [/\bPCOS\b/i, 'PCOS'], [/\bpolycystic\b/i, 'PCOS'],
    [/\bfibroids?\b/i, 'fibroids'],
    [/\bcancer\b/i, 'cancer'],
    [/\bthyroid\b/i, 'thyroid'],
  ];
  const FA_EQUIV = {
    'endometriosis': ['اندومتریوز', 'آندومتریوز'],
    'PCOS': ['تخمدان پلی‌کیستیک', 'PCOS', 'پلی‌کیستیک', 'پلی کیستیک'],
    'candidiasis': ['کاندیدا'], 'thrush': ['قارچ', 'کاندیدا'],
    'bacterial vaginosis': ['واژینوز'], 'vaginitis': ['واژینیت'],
    'fibroids': ['فیبروم'], 'cancer': ['سرطان'], 'thyroid': ['تیروئید'],
  };
  const invented = [];
  for (const [key, value] of Object.entries(en)) {
    const base = baseOf(key);
    for (const [re, name] of CONDITIONS) {
      if (!re.test(value)) continue;
      const source = fa[base] || '';
      const namedInSource = (FA_EQUIV[name] || []).some(w => source.includes(w));
      if (!namedInSource) invented.push(`${key}: English names "${name}" but the Persian source does not`);
    }
  }
  assert.deepEqual(invented, [], invented.join('\n'));
});

test('the English bundle renders with Latin digits when registered', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const original = getLocale();
  try {
    registerBundle('en', en);
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
    setLocale('en');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '5 days left');
    assert.equal(t('phase.label.follicular'), 'Follicular Phase');
  } finally { setLocale(original); await restoreEnglish(registerBundle); }
});

test('plurals: English selects one and other categories, with the right grammar in each', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const original = getLocale();
  try {
    registerBundle('en', en);
    setLocale('en');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), '1 day left');
    assert.equal(t('calendar.headline.daysUntil', { count: 3 }), '3 days left');
  } finally { setLocale(original); await restoreEnglish(registerBundle); }
});

test('plurals: the English bundle defines both categories for each pluralized key', async () => {
  const en = (await import('../src/messages.en.js')).MESSAGES_EN;
  const cats = ['one', 'other'];
  const bases = [
    'calendar.headline.daysOverdue',
    'calendar.headline.daysUntil',
    'calendar.headline.daysUntilApprox',
    'wiki.search.resultCount',
    'wiki.article.itemCount',
    'notif.coOccurrence.body'
  ];
  const missing = [];
  for (const base of bases) {
    for (const c of cats) if (!Object.hasOwn(en, `${base}.${c}`)) missing.push(`${base}.${c}`);
    if (!Object.hasOwn(en, base)) missing.push(`${base} (base key, the no-Intl fallback)`);
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

// ---------------------------------------------------------------------------
// The Spanish bundle
// ---------------------------------------------------------------------------

test('every Spanish key exists in Persian — the bundle cannot invent keys nothing reads', async () => {
  const { hasMessage, pluralCategories } = await load();
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const cats = new Set(pluralCategories());
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const stray = Object.keys(es).filter(k => !hasMessage(baseOf(k), 'fa'));
  assert.deepEqual(stray, [],
    'these keys are in the Spanish bundle but not in Persian, so no call site reads them:\n' + stray.join('\n'));
  assert.ok(Object.keys(es).length >= 1700, 'sanity: the bundle should have ~1773 keys');
});

test('every Persian key has a Spanish value — the es<-fa fallback must not hide a gap', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const missing = Object.keys(fa)
    .filter(k => !Object.hasOwn(es, k))
    .filter(k => !PENDING_TRANSLATION.has(k));
  assert.deepEqual(missing, [],
    `${missing.length} Persian key(s) have no Spanish value. Add them to messages.es.js.\n` + missing.join('\n'));
});

test('Spanish placeholders match their Persian counterparts exactly', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const names = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const bad = [];
  for (const [key, value] of Object.entries(es)) {
    const base = baseOf(key);
    const want = new Set(names(fa[base])), got = names(value);
    const invented = got.filter(g => !want.has(g));
    if (invented.length) bad.push(`${key}: uses [${invented}] which fa's ${base} does not have`);
    if (base === key && names(fa[base]).join(',') !== got.join(',')) {
      bad.push(`${key}: fa has [${[...want]}], es has [${got}]`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no Spanish string names a medical condition that its Persian source does not', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const CONDITIONS = [
    [/\bcandida\b/i, 'candidiasis'], [/\bcandidiasis\b/i, 'candidiasis'], [/\bhongos\b/i, 'thrush'],
    [/\bvaginosis bacteriana\b/i, 'bacterial vaginosis'], [/\bvaginosis\b/i, 'bacterial vaginosis'],
    [/\bvaginitis\b/i, 'vaginitis'],
    [/\bendometriosis\b/i, 'endometriosis'],
    [/\bovario poliqu[ií]stico\b/i, 'PCOS'], [/\bSOP\b/, 'PCOS'], [/\bPCOS\b/, 'PCOS'],
    [/\bmioma\b/i, 'fibroids'], [/\bmiomas\b/i, 'fibroids'], [/\bfibroma\b/i, 'fibroids'],
    [/\bc[aá]ncer\b/i, 'cancer'],
    [/\btiroides\b/i, 'thyroid'],
  ];
  const FA_EQUIV = {
    'endometriosis': ['اندومتریوز', 'آندومتریوز'],
    'PCOS': ['تخمدان پلی‌کیستیک', 'PCOS', 'پلی‌کیستیک'],
    'candidiasis': ['کاندیدا'], 'thrush': ['قارچ'], 'candida': ['کاندیدا'],
    'bacterial vaginosis': ['واژینوز'], 'vaginitis': ['واژینیت'],
    'fibroids': ['فیبروم'], 'cancer': ['سرطان'], 'thyroid': ['تیروئید'],
  };
  const invented = [];
  for (const [key, value] of Object.entries(es)) {
    const base = baseOf(key);
    for (const [re, name] of CONDITIONS) {
      if (!re.test(value)) continue;
      const source = fa[base] || '';
      const namedInSource = (FA_EQUIV[name] || []).some(w => source.includes(w));
      if (!namedInSource) invented.push(`${key}: Spanish names "${name}" but the Persian source does not`);
    }
  }
  assert.deepEqual(invented, [], invented.join('\n'));
});

test('the Spanish bundle renders with Latin digits when registered', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const original = getLocale();
  try {
    registerBundle('es', es);
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
    setLocale('es');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), 'Faltan 5 días');
    assert.equal(t('phase.label.follicular'), 'Fase folicular');
  } finally { setLocale(original); await restoreSpanish(registerBundle); }
});

test('plurals: Spanish selects one and other categories, with the right grammar in each', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const original = getLocale();
  try {
    registerBundle('es', es);
    setLocale('es');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), 'Falta 1 día');
    assert.equal(t('calendar.headline.daysUntil', { count: 3 }), 'Faltan 3 días');
  } finally { setLocale(original); await restoreSpanish(registerBundle); }
});

test('plurals: the Spanish bundle defines both categories for each pluralized key', async () => {
  const es = (await import('../src/messages.es.js')).MESSAGES_ES;
  const cats = ['one', 'other'];
  const bases = [
    'calendar.headline.daysOverdue',
    'calendar.headline.daysUntil',
    'calendar.headline.daysUntilApprox',
    'wiki.search.resultCount',
    'wiki.article.itemCount',
    'notif.coOccurrence.body'
  ];
  const missing = [];
  for (const base of bases) {
    for (const c of cats) if (!Object.hasOwn(es, `${base}.${c}`)) missing.push(`${base}.${c}`);
    if (!Object.hasOwn(es, base)) missing.push(`${base} (base key, the no-Intl fallback)`);
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

// ---------------------------------------------------------------------------
// The French bundle
// ---------------------------------------------------------------------------

test('every French key exists in Persian — the bundle cannot invent keys nothing reads', async () => {
  const { hasMessage } = await load();
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const stray = Object.keys(fr).filter(k => !hasMessage(baseOf(k), 'fa'));
  assert.deepEqual(stray, [],
    'these keys are in the French bundle but not in Persian, so no call site reads them:\n' + stray.join('\n'));
});

test('every Persian key has a French value — the fr<-fa fallback must not hide a gap', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const missing = Object.keys(fa)
    .filter(k => !Object.hasOwn(fr, k))
    .filter(k => !PENDING_TRANSLATION.has(k));
  assert.deepEqual(missing, [],
    `${missing.length} Persian key(s) have no French value. Add them to messages.fr.js.\n` + missing.join('\n'));
});

test('French placeholders match their Persian counterparts exactly', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const names = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const bad = [];
  for (const [key, value] of Object.entries(fr)) {
    const base = baseOf(key);
    const want = new Set(names(fa[base])), got = names(value);
    const invented = got.filter(g => !want.has(g));
    if (invented.length) bad.push(`${key}: uses [${invented}] which fa's ${base} does not have`);
    if (base === key && names(fa[base]).join(',') !== got.join(',')) {
      bad.push(`${key}: fa has [${[...want]}], fr has [${got}]`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no French string names a medical condition that its Persian source does not', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const cats = new Set(['one', 'other']);
  const baseOf = k => { const i = k.lastIndexOf('.'); return i > 0 && cats.has(k.slice(i + 1)) ? k.slice(0, i) : k; };
  const CONDITIONS = [
    [/\bcandida\b/i, 'candidiasis'], [/\bcandidose\b/i, 'candidiasis'], [/\bmycose\b/i, 'thrush'],
    [/\bvaginose bact[eé]rienne\b/i, 'bacterial vaginosis'], [/\bvaginose\b/i, 'bacterial vaginosis'],
    [/\bvaginite\b/i, 'vaginitis'],
    [/\bendomi[eé]triose\b/i, 'endometriosis'], [/\bendometriose\b/i, 'endometriosis'],
    [/\bovaires? polykystiques?\b/i, 'PCOS'], [/\bSOPK\b/, 'PCOS'], [/\bPCOS\b/, 'PCOS'],
    [/\bmyome\b/i, 'fibroids'], [/\bmyomes\b/i, 'fibroids'], [/\bfibrome\b/i, 'fibroids'],
    [/\bcancer\b/i, 'cancer'],
    [/\bthyro[iï]de\b/i, 'thyroid'],
  ];
  const FA_EQUIV = {
    'endometriosis': ['اندومتریوز', 'آندومتریوز'],
    'PCOS': ['تخمدان پلی‌کیستیک', 'PCOS', 'پلی‌کیستیک'],
    'candidiasis': ['کاندیدا'], 'thrush': ['قارچ'], 'candida': ['کاندیدا'],
    'bacterial vaginosis': ['واژینوز'], 'vaginitis': ['واژینیت'],
    'fibroids': ['فیبروم'], 'cancer': ['سرطان'], 'thyroid': ['تیروئید'],
  };
  const invented = [];
  for (const [key, value] of Object.entries(fr)) {
    const base = baseOf(key);
    for (const [re, name] of CONDITIONS) {
      if (!re.test(value)) continue;
      const source = fa[base] || '';
      const namedInSource = (FA_EQUIV[name] || []).some(w => source.includes(w));
      if (!namedInSource) invented.push(`${key}: French names "${name}" but the Persian source does not`);
    }
  }
  assert.deepEqual(invented, [], invented.join('\n'));
});

test('the French bundle renders with Latin digits when registered', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const original = getLocale();
  try {
    registerBundle('fr', fr);
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '۵ روز دیگه');
    setLocale('fr');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), '5 jours restants');
    assert.equal(t('phase.label.follicular'), 'Phase folliculaire');
  } finally { setLocale(original); await restoreFrench(registerBundle); }
});

test('plurals: French selects one and other categories, with the right grammar in each', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const original = getLocale();
  try {
    registerBundle('fr', fr);
    setLocale('fr');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), '1 jour restant');
    assert.equal(t('calendar.headline.daysUntil', { count: 3 }), '3 jours restants');
  } finally { setLocale(original); await restoreFrench(registerBundle); }
});

test('plurals: the French bundle defines both categories for each pluralized key', async () => {
  const fr = (await import('../src/messages.fr.js')).MESSAGES_FR;
  const cats = ['one', 'other'];
  const bases = [
    'calendar.headline.daysOverdue',
    'calendar.headline.daysUntil',
    'calendar.headline.daysUntilApprox',
    'wiki.search.resultCount',
    'wiki.article.itemCount',
    'notif.coOccurrence.body'
  ];
  const missing = [];
  for (const base of bases) {
    for (const c of cats) if (!Object.hasOwn(fr, `${base}.${c}`)) missing.push(`${base}.${c}`);
    if (!Object.hasOwn(fr, base)) missing.push(`${base} (base key, the no-Intl fallback)`);
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

// ---------------------------------------------------------------------------
// Plurals (added 2026-08-24)
// ---------------------------------------------------------------------------

test('plurals: Arabic selects all six Intl categories, with the right grammar in each', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const original = getLocale();
  try {
    registerBundle('ar', ar);
    setLocale('ar');
    // The whole reason this exists: «باقي ٣ يوم» is a grammatical ERROR, not a stylistic wobble.
    // few takes the broken plural أيام; many takes the singular accusative يومًا; two takes the
    // dual; zero/one/two do not show the numeral at all.
    assert.equal(t('calendar.headline.daysUntil', { count: 0 }), 'لا توجد أيام متبقية');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), 'يوم واحد متبقٍ');
    assert.equal(t('calendar.headline.daysUntil', { count: 2 }), 'يومان متبقيان');
    assert.equal(t('calendar.headline.daysUntil', { count: 3 }), 'باقٍ ٣ أيام');
    assert.equal(t('calendar.headline.daysUntil', { count: 10 }), 'باقٍ ١٠ أيام');
    assert.equal(t('calendar.headline.daysUntil', { count: 11 }), 'باقٍ ١١ يومًا');
    assert.equal(t('calendar.headline.daysUntil', { count: 99 }), 'باقٍ ٩٩ يومًا');
    assert.equal(t('calendar.headline.daysUntil', { count: 100 }), 'باقٍ ١٠٠ يوم');
  } finally { setLocale(original); await restoreArabic(registerBundle); }
});

test('plurals: Persian is completely unaffected — it defines no category keys', async () => {
  const { t } = await load();
  // Persian has effectively one form, so the base key answers every count. This is the property
  // that made per-category KEYS the right shape: a locale opts in, it is not imposed.
  assert.equal(t('calendar.headline.daysUntil', { count: 3 }), '۳ روز دیگه');
  assert.equal(t('calendar.headline.daysUntil', { count: 0 }), '۰ روز دیگه');
  assert.equal(t('calendar.headline.daysUntil', { count: 100 }), '۱۰۰ روز دیگه');
  assert.equal(t('calendar.headline.daysUntil', { count: 1 }), '۱ روز دیگه');
});

test('plurals: only `count` drives selection, and only when it is a real number', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    registerBundle('ar', {
      'test.plural.demo': 'BASE {count}',
      'test.plural.demo.few': 'FEW {count}',
      'test.plural.demo.other': 'OTHER {count}',
    });
    setLocale('ar');
    assert.equal(t('test.plural.demo', { count: 3 }), 'FEW ٣');
    assert.equal(t('test.plural.demo', { count: 100 }), 'OTHER ١٠٠');
    // No count at all, or a non-numeric one, must fall through to the BASE key rather than
    // silently picking 'other' — otherwise a message that simply has no plural forms would start
    // resolving to a category key that happens to exist.
    assert.equal(t('test.plural.demo'), 'BASE {count}');
    assert.equal(t('test.plural.demo', { days: 3 }), 'BASE {count}');
    assert.equal(t('test.plural.demo', { count: 'three' }), 'BASE three');
    assert.equal(t('test.plural.demo', { count: NaN }), 'BASE {count}');
  } finally { setLocale(original); await restoreArabic(registerBundle); }
});

test('plurals: a category the bundle lacks falls back to .other, then to the base key', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const original = getLocale();
  try {
    registerBundle('ar', { 'test.partial.demo': 'BASE', 'test.partial.demo.other': 'OTHER' });
    setLocale('ar');
    assert.equal(t('test.partial.demo', { count: 3 }), 'OTHER', 'few is undefined -> .other');
    registerBundle('ar', { 'test.partial.demo': 'BASE' });
    assert.equal(t('test.partial.demo', { count: 3 }), 'BASE', 'no categories at all -> base key');
  } finally { setLocale(original); await restoreArabic(registerBundle); }
});

test('plurals: the Arabic bundle defines every category for each pluralized key', async () => {
  const { pluralCategories } = await load();
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const cats = pluralCategories();
  // Find every base key that has at least one category form, then require ALL six. A partially
  // pluralized key is worse than an unpluralized one: it reads correctly at some counts and
  // wrongly at others, which is exactly the bug that is hardest to notice.
  const bases = new Set();
  for (const k of Object.keys(ar)) {
    const i = k.lastIndexOf('.');
    if (i > 0 && cats.includes(k.slice(i + 1))) bases.add(k.slice(0, i));
  }
  assert.ok(bases.size >= 3, `expected the three day-count keys to be pluralized, found ${bases.size}`);
  const missing = [];
  for (const base of bases) {
    for (const c of cats) if (!Object.hasOwn(ar, `${base}.${c}`)) missing.push(`${base}.${c}`);
    if (!Object.hasOwn(ar, base)) missing.push(`${base} (base key, the no-Intl fallback)`);
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

// ---------------------------------------------------------------------------
// STATIC KEY GUARD — the part that actually prevents shipped typos
// ---------------------------------------------------------------------------

const SRC = path.join(__dirname, '..', 'src');

// Keys are `surface.section.name` — at least three dot-separated segments. That is a naming rule
// (see messages.fa.js), and it is also what makes this scanner precise: swept across all of src/
// it matches the message keys and nothing else. Anything with a slash ('react-dom/client'), a
// leading dot ('.disclosure-header') or two segments is not a candidate.
//
// Underscores are allowed in a segment because the final segment is very often an existing id
// from the app's own data — `symptom.label.breast_tender`, `symptom.label.pp_cramps` — and those
// ids are snake_case throughout. This is not a cosmetic detail: the first version of this regex
// omitted `_`, which made 22 of the symptom keys invisible to the scanner, and the orphan test
// below reported them as unused rather than as unmatched. Re-swept with `_` allowed, the pattern
// still matches the message keys and nothing else across all of src/.
const KEY_LITERAL = /['"]([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_]+){2,})['"]/g;

const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return walk(p);
  return /\.jsx?$/.test(e.name) ? [p] : [];
});

// Every source file EXCEPT the bundles themselves — a key defined in messages.fa.js does not
// count as a use of that key, which is what makes the orphan check below meaningful. The two
// GENERATED projections of messages.fa.js (`messages.sw.fa.js`, `messages.fa.boot.js`) are bundles
// too: counting them would hide an orphan for as long as the generator still copied it.
const callSiteFiles = () => walk(SRC).filter(p => !/messages\.(?:[a-z]{2}|sw\.fa|fa\.boot)\.js$/.test(p));

// Comments must be stripped before scanning. i18n.js's own header documents the plural shape with
// EXAMPLE keys ('calendar.headline.daysUntil.few') that exist only in the Arabic bundle, and the
// guard read them as real call sites and demanded them in Persian. Third time a source-reading
// guard in this repo has matched its own documentation — see test/locale-wiring.test.js.
//
// The stripper is STRING-AWARE and shared (test/strip-comments.cjs). The naive regex version
// written first was worse than no stripping at all: `accept="image/*,.pdf"` in DoctorPage.jsx
// opened a fake block comment that blanked 3,440 characters of real code, and this guard then
// reported nine genuinely-used keys as orphans. See that file's header.
function keysUsedInSource() {
  const used = new Map();
  for (const file of callSiteFiles()) {
    const src = stripComments(fs.readFileSync(file, 'utf8'));
    for (const m of src.matchAll(KEY_LITERAL)) {
      if (!used.has(m[1])) used.set(m[1], path.relative(SRC, file));
    }
  }
  return used;
}

test('key guard: every message key used in src/ exists in the Persian bundle', async () => {
  const { hasMessage } = await load();
  const used = keysUsedInSource();
  assert.ok(used.size > 0, 'the scanner found no keys at all — it has stopped matching, fix the regex');
  const missing = [...used].filter(([key]) => !hasMessage(key)).map(([key, file]) => `${key}  (${file})`);
  assert.deepEqual(missing, [],
    't() never throws on an unknown key — it renders the key on screen — so this test is the only ' +
    'thing standing between a typo and a user reading a dotted identifier:\n' + missing.join('\n'));
});

// The native apps read the same bundle (scripts/native-i18n.mjs copies it), so a key used only in
// android-native/ or ios-native/ source is not an orphan (2026-10-29: the PWA's widget and Health
// Connect rows were removed with the Capacitor wrapper, while both native apps still show them).
const NATIVE_SRC = ['android-native/app/src/main/java', 'ios-native/Dashtan'].map(d => path.join(__dirname, '..', d));
const walkNative = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return walkNative(p);
  return /\.(kt|swift)$/.test(e.name) ? [p] : [];
});
function keysUsedInNativeSource() {
  const used = new Set();
  for (const file of NATIVE_SRC.filter(d => fs.existsSync(d)).flatMap(walkNative)) {
    for (const m of stripComments(fs.readFileSync(file, 'utf8')).matchAll(KEY_LITERAL)) used.add(m[1]);
  }
  return used;
}

test('key guard: no orphaned keys sit in the bundle unused', async () => {
  const { messageKeys, pluralCategories } = await load();
  const used = keysUsedInSource();
  for (const k of keysUsedInNativeSource()) if (!used.has(k)) used.set(k, 'native');
  // A plural CATEGORY key ('foo.bar.baz.few') is never written at a call site — the call site
  // passes the base key plus a `count`, and i18n.js appends the category. So a category key counts
  // as used exactly when its base key is. This is the one exception the orphan guard makes, and it
  // is narrow on purpose: the suffix must be one of the six Intl categories AND the base must
  // itself be used in source, so a typo'd or stale category key is still reported.
  const cats = new Set(pluralCategories());
  const isUsedPluralForm = k => {
    const i = k.lastIndexOf('.');
    return i > 0 && cats.has(k.slice(i + 1)) && used.has(k.slice(0, i));
  };
  const orphans = messageKeys('fa').filter(k => !used.has(k) && !isUsedPluralForm(k));
  assert.deepEqual(orphans, [],
    'these keys are in messages.fa.js but referenced nowhere in src/ or the native apps. Either a call site was ' +
    'renamed and the key left behind, or a string was migrated and its consumer never switched:\n'
    + orphans.join('\n'));
});

test('key guard: no ordinary key ends in a reserved PLURAL category word', async () => {
  const { messageKeys, pluralCategories } = await load();
  // zero/one/two/few/many/other are how i18n.js forms plural variants, so a key whose last segment
  // is one of them is ambiguous by construction: `pbac.scoreBar.zero` is indistinguishable from the
  // zero-form of `pbac.scoreBar`. That exact key existed and broke two guards the moment Arabic
  // reached full coverage — the Arabic side looked like it had invented a key, and the plural guard
  // demanded five more forms for a base that was never pluralized. Renamed to `zeroLabel`.
  const cats = new Set(pluralCategories());
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const offenders = messageKeys('fa').filter(k => {
    const last = k.split('.').pop();
    if (!cats.has(last)) return false;
    // A genuine plural form is fine — it must have a base key that exists.
    return !Object.hasOwn(fa, k.slice(0, k.lastIndexOf('.')));
  });
  assert.deepEqual(offenders, [],
    'these keys end in a reserved plural category but have no base key, so they are ambiguous:\n'
    + offenders.join('\n'));
});

test('key guard: every bundle key follows the surface.section.name naming rule', async () => {
  const { messageKeys } = await load();
  // Not pedantry — the scanner above depends on this shape, so a two-segment key would be
  // invisible to both guards and could go missing without either failing.
  const bad = messageKeys('fa').filter(k => !/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_]+){2,}$/.test(k));
  assert.deepEqual(bad, [], 'keys must have at least three dot-separated segments:\n' + bad.join('\n'));
});

test('bundle: no message template is empty, and placeholders are well formed', async () => {
  const { messageKeys } = await load();
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const problems = [];
  for (const key of messageKeys('fa')) {
    const v = fa[key];
    if (typeof v !== 'string' || v.trim() === '') { problems.push(`${key}: not a non-empty string`); continue; }
    // A stray '{' that never closes means a placeholder typo the formatter will silently leave
    // in place, which reads as broken copy on screen.
    const opens = (v.match(/\{/g) || []).length;
    const wellFormed = (v.match(/\{\w+\}/g) || []).length;
    if (opens !== wellFormed) problems.push(`${key}: malformed placeholder in ${JSON.stringify(v)}`);
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

// 2026-12-24: eleven `twin.*` strings stood in English in every other language until a Spanish read-through found them.
test('daily suggestions: no language ships the English text', () => {
  const read = l => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', `${l}.json`), 'utf8'));
  const en = read('en');
  // Same word in both languages, not a leftover.
  const SHARED = { es: ['twin.action.omega3.title', 'twin.labs.estradiol'], fr: ['twin.action.omega3.title', 'twin.action.calcium.title', 'twin.labs.estradiol'] };
  for (const l of ['ar', 'ur', 'ps', 'es', 'fr']) {
    const b = read(l);
    const left = Object.keys(b).filter(k => k.startsWith('twin.') && !k.startsWith('twin.labs.unit.') && k !== 'twin.labs.fsh'
      && b[k] === en[k] && !(SHARED[l] || []).includes(k));
    assert.deepEqual(left, [], l);
  }
});

test('no text field is forced right-to-left: it follows the language on <html dir>', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'components.jsx'), 'utf8');
  assert.doesNotMatch(src, /dir="rtl"/);
});

test('Spanish, English and French: a count of one is never plural', async () => {
  const { t, registerBundle, setLocale, getLocale } = await load();
  const CAN_BE_ONE = ['feed.alert.pmsAlert.text', 'calendar.phaseRemaining.menstrual.daysLeft', 'calendar.phaseRemaining.follicular.startsIn',
    'calendar.phaseRemaining.luteal.endsIn', 'dataTab.backup.daysAgo', 'dataTab.overview.subtitle',
    'dataTab.overview.loggedDaysValue', 'dataTab.test.subtitleWithData', 'insights.hero.daysUnit', 'insights.history.days',
    'insights.annualReports.deleteYearConfirm', 'insights.annualReports.deleteYearDone'];
  const before = getLocale();
  const CASES = { fr: [/\b1 (jours|examens)/, /3 (jours|examens)/], es: [/\b1 (días|resultados)/, /3 (días|resultados)/], en: [/\b1 (more |logged |recorded )?(days|tests)/, /3 (more |logged |recorded )?(days|tests)/] };
  try {
    for (const [locale, [wrong, plural]] of Object.entries(CASES)) {
      registerBundle(locale, JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', `${locale}.json`), 'utf8')));
      setLocale(locale);
      for (const k of CAN_BE_ONE) {
        assert.doesNotMatch(t(k, { count: 1, days: 1, year: 2026 }), wrong, `${locale} ${k}`);
        assert.match(t(k, { count: 3, days: 3, year: 2026 }), plural, `${locale} ${k}`);
      }
    }
  } finally { setLocale(before); await restoreSpanish(registerBundle); await restoreEnglish(registerBundle); await restoreFrench(registerBundle); }
});

// The number shown is the days until pmsStart (Calendar.jsx phaseRemaining), not until the luteal phase
// ends. From 2026-08-09 the sentence said the phase lasts that long, and every translation copied it.
test('the luteal countdown names the PMS days in every language, never the end of the phase', async () => {
  const read = l => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', `${l}.json`), 'utf8'));
  const PMS = { ar: /PMS/, ur: /پی ایم ایس/, ps: /PMS/, en: /PMS/, es: /SPM/, fr: /SPM/, hy: /ՆԴՀ/, fa: /PMS/ };
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  for (const [locale, name] of Object.entries(PMS)) {
    const bundle = locale === 'fa' ? MESSAGES_FA : read(locale);
    const lines = Object.keys(bundle).filter(k => k.startsWith('calendar.phaseRemaining.luteal.endsIn'));
    assert.ok(lines.length > 0, locale);
    for (const k of lines) assert.match(bundle[k], name, `${locale} ${k}`);
  }
});

test('facts every language must state the same way: when PMS eases, and what decoy mode hides', async () => {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  for (const locale of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const b = locale === 'fa' ? MESSAGES_FA : JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', `${locale}.json`), 'utf8'));
    assert.doesNotMatch(b['insight.micro.pms.line2'], /\p{Nd}/u, `${locale}: symptoms ease within a few days, not within a fixed number of hours`);
    assert.match(b['lockSettings.decoy.desc.bold'], /DRSP/, `${locale}: decoy mode strips the DRSP form too`);
  }
});

// Checked against sources on 2026-12-24 (review log). A fix that lands in one language only fails here.
test('period cramps are "the first 2 to 3 days", and ovulation pain past 2 days means a doctor, in every language', async () => {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  const digits = x => [...x.matchAll(/[0-9٠-٩۰-۹]+/g)].map(m => [...m[0]].map(c => '0123456789'.includes(c) ? c : String(c.codePointAt(0) & 0xf)).join(''));
  for (const locale of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const b = locale === 'fa' ? MESSAGES_FA : JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', `${locale}.json`), 'utf8'));
    for (const k of ['symptom.context.cramps.normal', 'insight.micro.menstrual.line3']) assert.ok(!digits(b[k]).includes('48'), `${locale} ${k}`);
    assert.ok(!digits(b['symptom.context.ovulation_pain.seeDoctor']).includes('3'), `${locale}: ovulation pain is not left for 3 days`);
  }
});
