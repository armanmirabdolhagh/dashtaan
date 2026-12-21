// Arabic and Pashto numeral–noun agreement (added 2026-12-13; Pashto the same day).
//
// Arabic changes the counted noun with the number: «يوم واحد», «يومان», «٣–١٠ أيام», «١١–٩٩ يومًا»,
// «١٠٠ يوم». The bundle used to put the singular «يوم» after every number, so the Calendar read
// «بقي عادةً ٤ يوم من النزيف» — a grammatical error, not a stylistic wobble. The fix uses the
// existing plural machinery (`.zero` … `.other` keys picked by a numeric `count`, i18n.js). This
// file checks the RENDERED text, which is what she reads, rather than the key list:
//   1. a sample of the fixed keys reads correctly at 1, 2, 4, 11 and 100;
//   2. every pluralized key, at every count from 3 to 10, has no singular noun after a numeral;
//   3. no Arabic string can put a number before a counted noun WITHOUT plural forms unless it is
//      on the reviewed exemption list below — so a new string cannot quietly reintroduce the bug.
// Call sites must pass `count` as a NUMBER; that half is checked by the ui tests rendering real
// screens, and by i18n.test.js's own plural vectors.
const test = require('node:test');
const assert = require('node:assert/strict');

let M, F;
const load = async () => {
  M ??= await import('../src/i18n.js');
  F ??= await import('../src/format.js');
  return { ...M, ...F };
};

const CATS = ['zero', 'one', 'two', 'few', 'many', 'other'];
// Singular counted nouns (bare and the 11–99 accusative «يومًا»: both are wrong for 3–10) and
// plural ones. The lookahead stops «يوم» matching inside a longer word such as «يوميًا».
const SINGULAR_NOUN = '(يوم|يومًا|يوماً|دورة|دورةً|شهر|شهرًا|مرة|مرةً|أسبوع|أسبوعًا)(?![ء-ي])';
const PLURAL_NOUN = '(أيام|دورات|أشهر|مرات|أسابيع)(?![ء-ي])';
// A noun after THIS number only: fixed text such as «٢٤ إلى ٣٨ يومًا» is not the count.
const arDigits = n => String(n).replace(/\d/g, d => String.fromCharCode(0x0660 + Number(d)));
const after = (n, noun) => new RegExp(`(^|[^٠-٩])${arDigits(n)}\\s+${noun}`);
const ANY_COUNTED = /\{(\w+)\}\s*(يومًا|يوماً|أيام|يوم|دورةً|دورات|دورة|شهرًا|أشهر|شهر|مرّات|مرةً|مرات|مرة|أسبوعًا|أسابيع|أسبوع)(?![ء-غف-ي])/;

// Keys that keep ONE noun form on purpose. Each has a reason; adding a key here is a review
// decision, not a way to make this file pass.
const EXEMPT = {
  // The number is a constant, and the form shipped is right for it.
  'dangerCheck.heavy.signs.long': 'days is always 8 (few: «أيام»)',
  'dangerCheck.heavy.signs.pregnant': 'weeks is always 6 (few: «أسابيع»)',
  'medicalReport.alert.developmentalOutOfRange': 'max is ADOLESCENT_CYCLE_MAX_DAYS (many: «يومًا»)',
  'notifSettings.toggles.staleAppWarning.desc': 'days is STALE_APP_WARNING_DAYS (many: «يومًا»)',
};

// A spread of nouns (day / cycle / month / time), cases (subject, after a preposition, adverbial)
// and an adjective that has to agree too («يومان مشتركان», «أيام أخرى»).
const SAMPLE = [
  'calendar.phaseRemaining.menstrual.daysLeft',
  'calendar.phaseRemaining.luteal.endsIn',
  'calendar.phaseRemaining.follicular.startsIn',
  'insights.hero.daysUnit',
  'insights.history.days',
  'dataTab.importDrawer.overlapNote',
  'feed.alert.pmsAlert.text',
  'insights.accuracy.title',
  'doctorQuestions.painCyclic.ev',
  'insights.symptomPattern.inCycles',
  'insights.fertilityHelp.time',
  'doctorQuestions.postcoital.ev',
];

const withArabic = async fn => {
  const { registerBundle, setLocale, getLocale } = await load();
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const original = getLocale();
  try { registerBundle('ar', ar); setLocale('ar'); return await fn(ar); }
  finally { setLocale(original); registerBundle('ar', ar); }
};
// Every placeholder gets the same number, so whichever one the noun follows carries the count —
// except where a second counted number is not the selector. highIrregularity's «{max} يومًا» is
// the longest cycle length, which sits in the 11–99 band in practice; `count` there is cycles.
const FIXED = { 'doctorQuestions.highIrregularity.ev': { min: 19, max: 52 } };
const valuesFor = (template, n, key) => {
  const v = { count: n };
  for (const m of String(template).matchAll(/\{(\w+)\}/g)) v[m[1]] = n;
  return { ...v, ...(FIXED[key] || {}) };
};
const pluralBases = ar => [...new Set(Object.keys(ar)
  .filter(k => CATS.includes(k.slice(k.lastIndexOf('.') + 1)))
  .map(k => k.slice(0, k.lastIndexOf('.'))))];

test('Arabic agreement: the sample reads correctly at 1, 2, 4, 11 and 100', async () => {
  const { t } = await load();
  await withArabic(async ar => {
    const bad = [];
    for (const key of SAMPLE) {
      assert.ok(Object.hasOwn(ar, `${key}.few`), `${key} has no plural forms`);
      const at = n => t(key, valuesFor(ar[key], n, key));
      // 1 and 2 name the count in the noun itself («يوم واحد», «يومان»): no bare digit before a noun.
      for (const n of [1, 2]) if (after(n, SINGULAR_NOUN).test(at(n)) || after(n, PLURAL_NOUN).test(at(n))) bad.push(`${key} @${n}: ${at(n)}`);
      if (after(4, SINGULAR_NOUN).test(at(4))) bad.push(`${key} @4 (needs the plural): ${at(4)}`);
      if (!after(4, PLURAL_NOUN).test(at(4))) bad.push(`${key} @4 (no plural noun after the number): ${at(4)}`);
      if (after(11, PLURAL_NOUN).test(at(11))) bad.push(`${key} @11 (11–99 takes the singular): ${at(11)}`);
      if (after(100, PLURAL_NOUN).test(at(100))) bad.push(`${key} @100 (100 takes the singular): ${at(100)}`);
    }
    assert.deepEqual(bad, [], bad.join('\n'));
  });
});

test('Arabic agreement: the bleeding-days sentence, spelled out at every category', async () => {
  const { t } = await load();
  await withArabic(async () => {
    const k = 'calendar.phaseRemaining.menstrual.daysLeft';
    assert.equal(t(k, { days: 1, count: 1 }), 'بقي عادةً يوم واحد من النزيف.');
    assert.equal(t(k, { days: 2, count: 2 }), 'بقي عادةً يومان من النزيف.');
    assert.equal(t(k, { days: 4, count: 4 }), 'بقي عادةً ٤ أيام من النزيف.');
    assert.equal(t(k, { days: 11, count: 11 }), 'بقي عادةً ١١ يومًا من النزيف.');
    assert.equal(t(k, { days: 100, count: 100 }), 'بقي عادةً ١٠٠ يوم من النزيف.');
  });
});

test('Arabic agreement: no pluralized key puts a singular noun after a number from 3 to 10', async () => {
  const { t } = await load();
  await withArabic(async ar => {
    const bad = [];
    for (const key of pluralBases(ar)) {
      for (let n = 3; n <= 10; n++) {
        const s = t(key, valuesFor(ar[key], n, key));
        if (after(n, SINGULAR_NOUN).test(s)) { bad.push(`${key} @${n}: ${s.slice(0, 120)}`); break; }
      }
    }
    assert.deepEqual(bad, [], bad.join('\n'));
  });
});

test('Arabic agreement: a number before a counted noun needs plural forms, or a reviewed exemption', async () => {
  await withArabic(async ar => {
    const bases = new Set(pluralBases(ar));
    const missing = Object.keys(ar)
      .filter(k => !CATS.includes(k.slice(k.lastIndexOf('.') + 1)))
      .filter(k => ANY_COUNTED.test(ar[k]) && !bases.has(k) && !Object.hasOwn(EXEMPT, k));
    assert.deepEqual(missing, [], 'these Arabic strings put one fixed noun form after a number:\n' + missing.join('\n'));
    // An exemption for a key that no longer exists, or that has since been pluralized, is stale.
    const stale = Object.keys(EXEMPT).filter(k => !Object.hasOwn(ar, k) || bases.has(k));
    assert.deepEqual(stale, [], stale.join('\n'));
  });
});

test('Arabic agreement: every call that names a pluralized key passes a `count`', async () => {
  // `t()` selects a form only from a NUMERIC `count`. A call that passes only `{days}` silently
  // renders the base key — the bug this file exists for — while every bundle test stays green.
  // Covers literal calls: t('key', {…}) and <T id="key" values={{…}}/>. Keys chosen at runtime
  // (Insights' painPattern baseKey, the visit brief's vaginal evKey) are checked by hand.
  const fs = require('node:fs');
  const path = require('node:path');
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const bases = [...new Set([...pluralBases(ar), ...pluralBases(ps)])];
  const files = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'messages') walk(p); }
    else if (/\.jsx?$/.test(e.name) && !/^messages\./.test(e.name)) files.push(p);
  } };
  walk(path.join(__dirname, '..', 'src'));
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const key of bases) {
      const esc = escapeRe(key);
      const re = new RegExp(`t\\(\\s*'${esc}'\\s*,\\s*\\{|id="${esc}"\\s+values=\\{\\{`, 'g');
      for (const m of src.matchAll(re)) {
        let i = m.index + m[0].length, depth = 1;
        while (depth && i < src.length) { const c = src[i++]; if (c === '{') depth++; else if (c === '}') depth--; }
        if (!/\bcount\b/.test(src.slice(m.index + m[0].length, i))) bad.push(`${path.basename(f)}: ${key}`);
      }
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

// ---------------------------------------------------------------------------
// Pashto (added 2026-12-13). Pashto has two categories: `one` keeps the singular «ورځ», `other`
// takes the plural «ورځې» / «سایکلونه». The bundle had the singular after every number.
// ---------------------------------------------------------------------------

const PS_COUNTED = /\{(\w+)\}\s*(ورځ|سایکل|کال)(?![\u0621-\u06D3])/;
const PS_EXEMPT = {
  'bbtChart.aria.shiftConfirmed': '«په {day} ورځ» is an ordinal: on day N',
  'bbtChart.aria.mucusPeak': '«په {day} ورځ» is an ordinal: on day N',
  'insights.annualReports.viewYearAria': '«{year} کال» names the year',
  'insights.annualReports.deleteYearAria': '«{year} کال» names the year',
  'insights.annualReports.deleteYearConfirm': '«{year} کال» names the year; the count already takes «ورځو»',
  'medicalBrief.year.summary': '«{year} کال» names the year; its counted nouns are already plural',
};

const withPashto = async fn => {
  const { registerBundle, setLocale, getLocale } = await load();
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const original = getLocale();
  try { registerBundle('ps', ps); setLocale('ps'); return await fn(ps); }
  finally { setLocale(original); registerBundle('ps', ps); }
};

test('Pashto agreement: «ورځ» at 1, «ورځې» from 2 up, in every pluralized key', async () => {
  const { t, toLocaleDigits } = await load();
  await withPashto(async ps => {
    const bad = [];
    for (const key of pluralBases(ps)) {
      for (const n of [2, 4, 11, 100]) {
        const s = t(key, valuesFor(ps[key], n, key));
        const d = toLocaleDigits(n);
        if (new RegExp(`(^|[^\\d\u06F0-\u06F9])${d}\\s+(ورځ|سایکل)(?![\u0621-\u06D3])`).test(s)) { bad.push(`${key} @${n}: ${s.slice(0, 120)}`); break; }
      }
    }
    assert.deepEqual(bad, [], bad.join('\n'));
    assert.equal(t('dataTab.overview.loggedDaysValue', { count: 1 }), `${toLocaleDigits(1)} ورځ`);
    assert.equal(t('dataTab.overview.loggedDaysValue', { count: 5 }), `${toLocaleDigits(5)} ورځې`);
  });
});

test('Pashto agreement: a number before a counted noun needs plural forms, or a reviewed exemption', async () => {
  await withPashto(async ps => {
    const bases = new Set(pluralBases(ps));
    const missing = Object.keys(ps)
      .filter(k => !CATS.includes(k.slice(k.lastIndexOf('.') + 1)))
      .filter(k => PS_COUNTED.test(ps[k]) && !bases.has(k) && !Object.hasOwn(PS_EXEMPT, k));
    assert.deepEqual(missing, [], 'these Pashto strings put a singular noun after a number:\n' + missing.join('\n'));
    const stale = Object.keys(PS_EXEMPT).filter(k => !Object.hasOwn(ps, k) || bases.has(k));
    assert.deepEqual(stale, [], stale.join('\n'));
  });
});

test('agreement: the native apps pass `count` wherever they name a pluralized key', async () => {
  // Same guard as above, for android-native (Kotlin) and ios-native (Swift): both read the same bundle
  // and both select a form only from a numeric `count`. Literal-key calls only; keys chosen at runtime
  // (painPattern's baseKey, the visit brief's "$base.ev", phaseRemaining, trendRuns) were checked by hand.
  const fs = require('node:fs');
  const path = require('node:path');
  const ar = (await import('../src/messages.ar.js')).MESSAGES_AR;
  const ps = (await import('../src/messages.ps.js')).MESSAGES_PS;
  const bases = [...new Set([...pluralBases(ar), ...pluralBases(ps)])];
  const root = path.join(__dirname, '..');
  const files = [];
  const walk = (d, ext) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, ext); else if (e.name.endsWith(ext)) files.push(p);
  } };
  walk(path.join(root, 'android-native/app/src/main/java'), '.kt');
  walk(path.join(root, 'ios-native/Dashtan'), '.swift');
  assert.ok(files.length > 0, 'no native sources found');
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const key of bases) {
      // Kotlin: t("key", "a" to x, …) / tr(…) / mapOf(…)   Swift: t("key", ["a": x, …])
      // The key is followed by its values: a Swift dictionary literal (`["name": …`) or Kotlin pairs
      // (`"name" to …`). A tuple such as `("key", [from, to])` is not a call and is not matched.
      const re = new RegExp(`"${escapeRe(key)}"\\s*,\\s*(\\[\\s*"\\w+"\\s*:|"\\w+"\\s+to\\b)`, 'g');
      for (const m of src.matchAll(re)) {
        // Scan forward to the close of the call the key sits in (depth starts inside it), so a
        // runtime choice like `t(if (c) "a" else "b", …)` reads the same arguments.
        let i = m.index, depth = 1;
        while (depth && i < src.length) { const c = src[i++]; if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; }
        if (!/"count"/.test(src.slice(m.index, i))) bad.push(`${path.basename(f)}: ${key}`);
      }
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

// The four sentences that counted two or three things were reworded (2026-12-13) so that only ONE
// number is followed by a noun: the others became «في N منها» ("in N of them") or follow a noun
// phrase («متوسط عدد أيام الحيض N»). That is what lets one `count` make the whole sentence agree.
test('agreement: the reworded multi-number sentences read right whatever the second number is', async () => {
  const { t } = await load();
  await withArabic(async () => {
    for (const tight of [0, 1, 2, 5, 11]) {
      const s = t('insights.accuracy.sub', { count: 4, tight });
      assert.equal(s, `من آخر ٤ دورات، كنت ضمن يومين في ${arDigits(tight)} منها.`);
    }
    assert.equal(t('insights.accuracy.sub', { count: 2, tight: 1 }), 'من آخر دورتين، كنت ضمن يومين في ١ منهما.');
    assert.equal(t('insights.cycleTrends.priorOvulatorySummary', { prior: 12, ovulatory: 3, count: 12 }),
      'في آخر ١٢ دورةً مسجلة، تم تأكيد الإباضة بالقفزة الحرارية في ٣ منها.');
    const year = t('medicalBrief.year.summary', { year: 1405, count: 8, avgLen: 5, avgCl: 33, firstDate: 'x', lastDate: 'y' });
    assert.match(year, /سُجّلت ٨ دورات؛ متوسط عدد أيام الحيض ٥ ومتوسط عدد أيام الدورة ٣٣\./);
    const basis = t('insights.drsp.noPatternBasis', { premDays: 4, postDays: 11, count: 4 });
    assert.ok(!ANY_COUNTED.test(basis.replace(/[٠-٩]+/g, '{n}')), basis);
  });
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
