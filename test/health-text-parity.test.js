// Automatic checks for the four faults the 2026-12-23 fix list found and the suite had missed: a questionnaire
// whose translation asks different questions, an emergency sign missing in some languages, letters from the wrong
// alphabet, and Persian showing up in another language. They find STRUCTURE problems only. A badly translated
// sentence still needs a human reader.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const LOCALES = ['fa', 'en', 'ar', 'es', 'fr', 'ur', 'ps'];
const WITH_ARMENIAN = [...LOCALES, 'hy']; // Armenian (2026-12-23) is not in the native apps yet
const src = p => import(path.join(ROOT, 'src', p));

const messages = async l => l === 'fa' ? (await src('messages.fa.js')).MESSAGES_FA
  : JSON.parse(fs.readFileSync(path.join(ROOT, 'src/messages', `${l}.json`), 'utf8'));
const content = async l => (await src(`content.${l}.js`))[`CONTENT_${l.toUpperCase()}`];
const article = async (l, id) => (await src(`wiki/wiki.${l}.js`)).WIKI_ARTICLES.find(a => a.id === id);

// ── Questionnaires ──
// What the scoring code reads by POSITION: type, question count, each question's group, options and points.
const shapeOf = tool => ({
  type: tool.type, options: (tool.options || []).length, selfHarmIndex: tool.selfHarmIndex ?? null,
  questions: tool.questions.map(q => typeof q === 'string' ? 'text' : {
    group: q.group || null, options: (q.options || []).map(o => (typeof o === 'object' ? o.points ?? null : null)),
  }),
});
const normalized = tool => {
  const s = shapeOf(tool);
  return { ...s, questions: s.questions.map(q => (q === 'text' ? { group: null, options: [] } : q)) };
};

async function structuralDifferences(locale) {
  const fa = (await src('screening/screening.fa.js')).SCREENING_TOOLS;
  const other = (await src(`screening/screening.${locale}.js`)).SCREENING_TOOLS;
  return Object.keys(fa).filter(id => JSON.stringify(normalized(fa[id])) !== JSON.stringify(normalized(other[id])));
}

test('every offered language asks each questionnaire in the shape the Persian one is scored in', async () => {
  const { isScreeningWithheld } = await src('screening/screeningMeta.js');
  for (const l of WITH_ARMENIAN.filter(l => !isScreeningWithheld(l))) {
    assert.deepEqual(await structuralDifferences(l), [], `${l}: tools whose questions, groups or options differ from Persian`);
  }
});

test('no language is withheld, and the native apps say the same', async () => {
  const { WITHHELD_SCREENING_LANGS } = await src('screening/screeningMeta.js');
  assert.deepEqual(WITHHELD_SCREENING_LANGS, []);
  for (const l of LOCALES) {
    for (const dir of ['android-native/app/src/main/assets/content', 'ios-native/Dashtan/Resources/content']) {
      assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, dir, `screening.${l}.json`), 'utf8')).withheld, false, `${dir} ${l}`);
    }
  }
});

test('every question and answer has words on it, in every language', async () => {
  // Urdu's diabetes answers carried `text` where the button reads `label`: seven tools' worth of checks passed over blank buttons.
  for (const l of WITH_ARMENIAN) {
    for (const [id, tool] of Object.entries((await src(`screening/screening.${l}.js`)).SCREENING_TOOLS)) {
      tool.questions.forEach((q, i) => {
        assert.ok((typeof q === 'string' ? q : q.text)?.trim(), `${l} ${id} question ${i + 1}`);
        for (const o of q.options || []) assert.ok((typeof o === 'string' ? o : o.label)?.trim(), `${l} ${id} question ${i + 1}: an empty answer`);
      });
      for (const b of tool.bands || []) assert.ok(b.cls && b.label, `${l} ${id}: a band without a colour or a name`);
    }
  }
});

test('band limits are the same in every language', async () => {
  const limits = tools => Object.entries(tools).map(([id, t]) => [id, (t.bands || []).map(b => [b.max, b.cls]), t.max, t.cutoff, t.nearCutoff]);
  const fa = limits((await src('screening/screening.fa.js')).SCREENING_TOOLS);
  for (const l of WITH_ARMENIAN) assert.deepEqual(Object.fromEntries(limits((await src(`screening/screening.${l}.js`)).SCREENING_TOOLS).map(r => [r[0], r])), Object.fromEntries(fa.map(r => [r[0], r])), l);
});

// ── Emergency signs ──
const EMERGENCY_WORD = { fa: /اورژانس/, en: /emergency/i, ar: /الطوارئ|طارئة/, es: /emergencia|urgencias/i, fr: /urgence/i, ur: /ایمرجنسی|ہنگامی/, ps: /بېړنی|بېړنۍ/, hy: /շտապ/i };
const EGG = { fa: /تخم‌مرغ/, en: /\begg\b/, ar: /البيضة/, es: /huevo/, fr: /œuf/, ur: /انڈے/, ps: /هګۍ/, hy: /ձվից մեծ/ };
// The article's warning holds for a year (CDC, 2026-12-26); it used to stop at 12 weeks.
const ONE_YEAR = { fa: /یک سال بعد از زایمان/, en: /for a year after the birth/, ar: /سنة بعد الولادة/, es: /un año después del parto/, fr: /un an après l’accouchement/, ur: /ایک سال تک/, ps: /یوه کال پورې/, hy: /մեկ տարվա/ };
const TWELVE_WEEKS = /(12|۱۲|١٢) ?(هفته|weeks|أسبوع|semanas|semaines|ہفت|اونیو|շաբաթ)/;

test('heavy bleeding after a birth is an emergency in every language, with the same limits', async () => {
  for (const l of WITH_ARMENIAN) {
    const reason = (await messages(l))['bleed.classification.reason.postpartum_lochia'];
    assert.match(reason, EMERGENCY_WORD[l], `${l}: the per-bleed card`);
    const answer = JSON.stringify((await article(l, 'postpartum-recovery')).items[6].a);
    assert.match(answer, EMERGENCY_WORD[l], `${l}: the after-birth article`);
    assert.match(answer, EGG[l], `${l}: the clot limit`);
    assert.match(answer, ONE_YEAR[l], `${l}: how long the warning applies`);
    assert.doesNotMatch(answer, TWELVE_WEEKS, `${l}: a warning that ends too early`);
  }
});

test('the emergency-pill guide gives all seven languages the same advice', async () => {
  const counts = new Set();
  for (const l of WITH_ARMENIAN) {
    const g = (await content(l)).EMERGENCY_CONTRACEPTION_GUIDE;
    counts.add(g.dos.length);
    const [levonorgestrel, ulipristal] = g.options.map(o => o.note);
    assert.match(levonorgestrel, /70|۷۰|٧٠/, `${l}: weight`);
    assert.match(levonorgestrel, /IUD|DIU|آی‌یودی|اللولب|آئی یو ڈی|ներարգանդային պարույր/, `${l}: the copper IUD beside the weight advice`);
    assert.doesNotMatch(ulipristal, /discard|دور بریز|تخلّصي|deséchala|jetez|پھینک|تویې/, `${l}: breast milk is not discarded`);
    assert.match(g.dos.at(-1), /3 mg|۳ میلی|٣ ملغ|۳ ملی|۳ ملي|3 մգ/, `${l}: medicines that weaken the pill`);
  }
  assert.equal(counts.size, 1, 'a language is missing a line of the guide');
});

test('the painkiller guide warns about pregnancy and the 28-week limit in all seven languages', async () => {
  for (const l of WITH_ARMENIAN) assert.match((await content(l)).PAIN_RELIEF_GUIDE.contraindications, /28|۲۸|٢٨/, l);
});

test('no language allows 100 mg of vitamin B6', async () => {
  for (const l of WITH_ARMENIAN) {
    const text = JSON.stringify((await src(`screening/screening.${l}.js`)).PER_TOOL_RESULT.psst);
    assert.match(text, /B6[^"]*(12|۱۲)/, l);
    assert.doesNotMatch(text, /[^0-9۰-۹](100|۱۰۰) (mg|ملغ|میلی|ملی|ملي|մգ)/, l);
  }
});

// ── Alphabets ──
const FOREIGN = /[\u0400-\u04FF\u0900-\u097F\u0980-\u09FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
const ARABIC_SCRIPT = /[\u0620-\u064A\u0671-\u06D3]/;
const LATIN_LOCALES = ['en', 'es', 'fr'];

function* strings(value, at = '') {
  if (typeof value === 'string') yield [at, value];
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* strings(v, `${at}.${k}`);
}

test('no text holds letters from an alphabet its language does not use', async () => {
  for (const l of WITH_ARMENIAN) {
    const sources = { messages: await messages(l), content: await content(l), wiki: (await src(`wiki/wiki.${l}.js`)).WIKI_ARTICLES,
      screening: { ...(await src(`screening/screening.${l}.js`)) } };
    for (const [name, data] of Object.entries(sources)) {
      for (const [at, text] of strings(data)) assert.ok(!FOREIGN.test(text), `${l} ${name}${at}: ${text.match(FOREIGN)?.[0]} in «${text.slice(0, 80)}»`);
    }
  }
});

test('no Persian sentence stands in for an English, Spanish or French one', async () => {
  // A name shown in its own script is fine (دشتان); a run of several words is a sentence nobody translated.
  const persianRun = /(?:[\u0620-\u064A\u0671-\u06D3\u200c]+\s+){4,}/;
  for (const l of LATIN_LOCALES) {
    for (const [at, text] of strings(await messages(l))) {
      assert.ok(!(ARABIC_SCRIPT.test(text) && persianRun.test(text)), `${l}${at}: «${text.slice(0, 80)}»`);
    }
  }
});

// ── Everywhere, not just the texts named above (2026-12-26) ──
// The tests above pin the faults the fix list found. These sweep every text of every language for the same three kinds
// of fault: app texts, guides, articles and questionnaires alike.
const everyText = async l => ({
  messages: await messages(l), content: await content(l),
  wiki: Object.fromEntries((await src(`wiki/wiki.${l}.js`)).WIKI_ARTICLES.map(a => [a.id, a])),
  screening: { ...(await src(`screening/screening.${l}.js`)) },
});
const flat = data => Object.fromEntries(strings(data));
// A source's title is the title of the page it links to, in that page's language, so it is no fault there.
const isSourceTitle = at => /\.sources\.\d+\.t$/.test(at);

// The Persian sends her to the emergency department with the noun «اورژانس» or the number 115. «اورژانسی» (the
// adjective: emergency contraception, an emergency medicine) is not an instruction to go anywhere, so it is left out.
const SENDS_TO_EMERGENCY = {
  fa: /اورژانس(?!ی)|۱۱۵/, en: /emergenc/i, ar: /طوارئ|طارئ|إسعاف/, es: /emergencia|urgencia/i, fr: /urgence/i,
  ur: /ایمرجنسی|ہنگامی/, ps: /ب[ېیي]ړن/, hy: /շտապ/i,
};
// Articles that are shorter in these languages, so their items cannot be matched one to one (fix list, "Missing
// content"). A new article on this list needs a reason; when one is completed, take it off.
const SHORTER_ARTICLES = ['ur:pregnancy-ended', 'ps:pregnancy-ended', 'ur:myths', 'ps:myths'];
// Texts allowed to lack the emergency sentence. Empty since 2026-12-26: the ar, fr and hy self-harm notes lacked it
// when this test was written, and the sentence was then added at the maintainers' request (unreviewed, the clinical-copy review list).
// Adding an entry needs a reason; the list may only shrink.
const KNOWN_MISSING_EMERGENCY = [];

test('wherever the Persian says go to the emergency department, every language says so too', async () => {
  const fa = await everyText('fa');
  const faFlat = { messages: fa.messages, content: flat(fa.content), screening: flat(fa.screening) };
  const misses = [], unmatched = [];
  let checked = 0;
  for (const l of WITH_ARMENIAN.filter(l => l !== 'fa')) {
    const other = await everyText(l);
    const otherFlat = { messages: other.messages, content: flat(other.content), screening: flat(other.screening) };
    for (const [name, texts] of Object.entries(faFlat)) {
      for (const [at, text] of Object.entries(texts)) {
        if (!SENDS_TO_EMERGENCY.fa.test(text) || !(at in otherFlat[name])) continue; // a missing key is i18n.test.js's job
        checked++;
        if (!SENDS_TO_EMERGENCY[l].test(otherFlat[name][at])) misses.push(`${l} ${name} ${at}`);
      }
    }
    for (const [id, article] of Object.entries(fa.wiki)) {
      const theirs = other.wiki[id];
      if (!theirs) continue; // an article not translated yet is the fix list's "Missing content", not a wrong text
      const urgent = article.items.map((item, i) => (SENDS_TO_EMERGENCY.fa.test(JSON.stringify(item)) ? i : -1)).filter(i => i >= 0);
      if (!urgent.length) continue;
      if (theirs.items.length !== article.items.length) { unmatched.push(`${l}:${id}`); continue; }
      for (const i of urgent) {
        checked++;
        if (!SENDS_TO_EMERGENCY[l].test(JSON.stringify(theirs.items[i]))) misses.push(`${l} wiki ${id} item ${i + 1}`);
      }
    }
  }
  assert.ok(checked > 100, `only ${checked} texts checked: a marker or a file path stopped matching`);
  assert.deepEqual(misses, KNOWN_MISSING_EMERGENCY, 'the Persian sends her to emergency here and this language does not');
  assert.deepEqual(unmatched.sort(), [...SHORTER_ARTICLES].sort(), 'an article with an emergency item is a different length from the Persian');
});

// Letters each language never writes, beyond the foreign alphabets above. Pashto ګ ښ ځ ډ ټ ړ ږ ڼ ې ۍ; Urdu ٹ ڈ ڑ ں ے ھ ۓ ۔;
// Persian پ چ ژ گ ک ی; Arabic ك ي (Persian and Urdu write ک ی; Pashto uses ي as a letter of its own, so it is allowed there).
const PASHTO_ONLY = 'ګښځډټړږڼېۍ', URDU_ONLY = 'ٹڈڑںےھۓ۔', PERSIAN_LETTERS = 'پچژگکی', ARABIC_KAF_YEH = 'كي';
const NOT_THIS_LANGUAGE = {
  fa: new RegExp(`[${PASHTO_ONLY}${URDU_ONLY}${ARABIC_KAF_YEH}]`),
  ar: new RegExp(`[${PASHTO_ONLY}${URDU_ONLY}${PERSIAN_LETTERS}]`),
  ur: new RegExp(`[${PASHTO_ONLY}${ARABIC_KAF_YEH}]`),
  ps: new RegExp(`[${URDU_ONLY}ك]`),
  en: /[\u0530-\u058F\u0590-\u05FF\u0370-\u03FF]/, es: /[\u0530-\u058F\u0590-\u05FF\u0370-\u03FF]/, fr: /[\u0530-\u058F\u0590-\u05FF\u0370-\u03FF]/,
  hy: /[\u0600-\u06FF\u0590-\u05FF\u0370-\u03FF]/,
};
// Texts that name another script's letter on purpose.
const NAMES_A_LETTER = { hy: ['messages.settings.launcherIcon.letterAria'] }; // the icon is the letter «د»

test('no text holds a letter its own language never writes', async () => {
  const bad = [];
  for (const l of WITH_ARMENIAN) {
    for (const [name, data] of Object.entries(await everyText(l))) {
      for (const [at, text] of strings(data)) {
        if (isSourceTitle(at) || (NAMES_A_LETTER[l] || []).includes(`${name}${at}`)) continue;
        const m = text.match(NOT_THIS_LANGUAGE[l]);
        if (m) bad.push(`${l} ${name}${at}: «${m[0]}» in «${text.slice(Math.max(0, m.index - 30), m.index + 20)}»`);
      }
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

// Ordinary words a language shares with Persian, word for word.
const SHARED_WITH_PERSIAN = { ur: ['messages.calendar.greeting.morning'] }; // «صبح بخیر» is everyday Urdu

test('no text in any language is a Persian sentence left untranslated', async () => {
  // Arabic, Urdu and Pashto share the alphabet, so a leftover is found by comparison: the same words, at the same
  // place, as the Persian. Latin and Armenian languages: any run of five Persian words.
  const persianRun = /(?:[\u0620-\u064A\u0671-\u06D3\u200c]+\s+){4,}/;
  const fa = await everyText('fa');
  const faFlat = Object.fromEntries(Object.entries(fa).map(([n, d]) => [n, flat(d)]));
  const bad = [];
  for (const l of WITH_ARMENIAN.filter(l => l !== 'fa')) {
    const sameAlphabet = ['ar', 'ur', 'ps'].includes(l);
    for (const [name, data] of Object.entries(await everyText(l))) {
      for (const [at, text] of strings(data)) {
        if (isSourceTitle(at) || (SHARED_WITH_PERSIAN[l] || []).includes(`${name}${at}`) || !ARABIC_SCRIPT.test(text)) continue;
        const leftover = sameAlphabet ? faFlat[name][at] === text && text.trim().split(/\s+/).length >= 3 : persianRun.test(text);
        if (leftover) bad.push(`${l} ${name}${at}: «${text.slice(0, 80)}»`);
      }
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

// ── The self-harm reminder (S8) and the withheld page (S3), on the real components ──
test('a positive after-birth or PMDD result says what its questions never asked; a clear one does not', async () => {
  const { buildSync } = require('esbuild');
  const out = buildSync({ stdin: { contents: `
    import React from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
    import { Result, Screening } from './src/tabs/Screening.jsx'; import { WITHHELD_SCREENING_LANGS } from './src/screening/screeningMeta.js'; import { t, registerBundle } from './src/i18n.js'; import { setLocale } from './src/locale-core.js';
    export { React, renderToStaticMarkup, Result, Screening, WITHHELD_SCREENING_LANGS, t, registerBundle, setLocale };`, resolveDir: ROOT, loader: 'jsx' },
  bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
  loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.opus': 'dataurl', '.m4a': 'dataurl' } });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, require);
  const P = mod.exports;
  const m = await src('screening/screening.fa.js');
  const render = (id, values) => P.renderToStaticMarkup(P.React.createElement(P.Result, {
    cfg: { ...m.SCREENING_TOOLS[id], id, __perTool: m.PER_TOOL_RESULT[id], __yesno: null, __yesnoScale: m.YESNO_SCALE }, values }));
  const reminder = P.t('screening.result.selfHarmNotAsked');
  const confusion = P.t('screening.result.afterBirthConfusion');
  const YES = 0, NO = 1, SEVERE = 3;
  const clearBirth = [NO, NO, NO, 0, 0];
  assert.ok(render('perinatal', [YES, NO, NO, 0, 0]).includes(reminder), 'depression positive');
  assert.ok(render('perinatal', [NO, NO, NO, 2, 1]).includes(reminder), 'anxiety at the cutoff');
  assert.ok(!render('perinatal', clearBirth).includes(reminder), 'control: nothing raised');
  assert.ok(render('perinatal', clearBirth).includes(confusion), 'the psychosis line is on every after-birth result');
  assert.ok(render('psst', Array(19).fill(SEVERE)).includes(reminder), 'PMDD pattern');
  assert.ok(!render('psst', Array(19).fill(0)).includes(reminder), 'control: mild PMS');

  // Withholding a language still works, for the next one that needs it.
  for (const l of ['ur', 'ps']) {
    P.registerBundle(l, await messages(l)); P.setLocale(l);
    const page = () => P.renderToStaticMarkup(P.React.createElement(P.Screening, { locale: l, results: [] }));
    assert.ok(!page().includes(P.t('screening.page.withheldNote')), `${l}: offered`);
    P.WITHHELD_SCREENING_LANGS.push(l);
    assert.ok(page().includes(P.t('screening.page.withheldNote')), `${l}: the page says why it is empty`);
    P.WITHHELD_SCREENING_LANGS.pop();
  }
  P.setLocale('fa');
});
