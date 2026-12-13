// Guards src/screening/screeningMeta.js — the tool-card metadata overlay added 2026-09-02
// (clinical-code badge, estimated-minutes badge). It is a real ESM module (export/import), so
// every test here loads it via dynamic import() rather than require(), which would throw
// ERR_REQUIRE_ESM.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { TOOLS_READY } = require('./screening-ready.cjs');

const METAJS = path.join(__dirname, '..', 'src', 'screening', 'screeningMeta.js');
const FAJS = path.join(__dirname, '..', 'src', 'screening', 'screening.fa.js');

test('screening meta: clinicalCode is only ever derived or explicitly overridden, never fabricated', async () => {
  const meta = await import(METAJS);
  const fa = await import(FAJS);
  // Expected codes, hand-verified against each tool's own SCREENING_TOOLS title (see
  // screeningMeta.js's comment) — five tools (cvd, breast, uterine, cervical, thyroid) are
  // deliberately null: they are app-authored checklists with no validated instrument name.
  const expected = {
    phq9: 'PHQ-9', gad7: 'GAD-7', iof: 'IOF', breast: null, cvd: null, thyroid: null,
    uterine: null, perinatal: 'Whooley + GAD-2', endo: '4Ds', hmb: 'HMB', isi: 'ISI',
    findrisc: 'FINDRISC', threeiq: '3IQ', psst: 'PSST', cervical: null,
  };
  assert.deepEqual(Object.keys(expected).sort(), [...TOOLS_READY].sort(),
    'this test must cover every TOOLS_READY id, or a new tool ships with an unchecked badge');

  for (const id of TOOLS_READY) {
    const title = fa.SCREENING_TOOLS[id].title;
    const code = meta.CODE_OVERRIDES[id] || meta.deriveClinicalCode(title);
    assert.equal(code, expected[id], `${id}: expected clinicalCode ${JSON.stringify(expected[id])}, got ${JSON.stringify(code)} from title "${title}"`);
  }
});

test('screening meta: deriveClinicalCode does not fabricate a code from an unrelated bare acronym', async () => {
  const { deriveClinicalCode } = await import(METAJS);
  // Negative control for the false-positive this function was rewritten to avoid: a title that
  // mentions a bare Latin acronym (HPV) in passing, with no trailing parenthetical naming the
  // instrument itself, must not be badged with that acronym.
  const cervicalLikeTitle = 'وقتِ تستِ پاپ‌اسمیر/HPV‌ت رسیده؟';
  assert.equal(deriveClinicalCode(cervicalLikeTitle), null,
    'a bare acronym with no trailing parenthetical must not become a clinicalCode badge');
  // Positive control: the same function must still resolve a genuine trailing parenthetical.
  assert.equal(deriveClinicalCode('پرسشنامه سلامت بیمار (PHQ-9)'), 'PHQ-9');
  // A parenthetical with no Latin letters at all (e.g. a stray Persian aside) must not qualify.
  assert.equal(deriveClinicalCode('یک عنوان با پرانتز فارسی (توضیح فارسی)'), null);
});

test('screening meta: estimateMinutes has a 1-minute floor and rounds to the nearest half-minute', async () => {
  const { estimateMinutes } = await import(METAJS);
  assert.equal(estimateMinutes(3), 1, 'a 3-question tool must floor to 1 minute, never round to 0.5');
  assert.equal(estimateMinutes(9), 1.5);
  assert.equal(estimateMinutes(19), 3);
  assert.equal(estimateMinutes(1), 1);
});

test('screening meta: every ready tool gets a non-zero estimatedMinutes from its real question count', async () => {
  const meta = await import(METAJS);
  const fa = await import(FAJS);
  for (const id of TOOLS_READY) {
    const n = meta.estimateMinutes(fa.SCREENING_TOOLS[id].questions.length);
    assert.ok(n >= 1, `${id}: estimateMinutes must be >= 1, got ${n}`);
  }
});

test('screening meta: CARD_OVERRIDES covers every ready tool with a non-empty title and desc', async () => {
  const { CARD_OVERRIDES } = await import(METAJS);
  for (const id of TOOLS_READY) {
    const entry = CARD_OVERRIDES[id];
    assert.ok(entry, `${id}: missing from CARD_OVERRIDES — a new tool must get list-card copy, not silently fall back`);
    assert.ok(entry.title && entry.title.trim(), `${id}: CARD_OVERRIDES title must not be empty`);
    assert.ok(entry.desc && entry.desc.trim(), `${id}: CARD_OVERRIDES desc must not be empty`);
  }
});

test('screening meta: TIMEFRAME only covers the 8 recall-window instruments, not the 7 checklists', async () => {
  const { TIMEFRAME } = await import(METAJS);
  const withTimeframe = ['phq9', 'gad7', 'isi', 'psst', 'perinatal', 'hmb', 'endo', 'threeiq'];
  const withoutTimeframe = TOOLS_READY.filter(id => !withTimeframe.includes(id));
  assert.deepEqual([...TOOLS_READY].sort(), [...withTimeframe, ...withoutTimeframe].sort(),
    'fixture guard: withTimeframe + withoutTimeframe must partition TOOLS_READY exactly');
  for (const id of withTimeframe) {
    assert.ok(TIMEFRAME[id] && TIMEFRAME[id].trim(), `${id}: expected a TIMEFRAME sentence, found none`);
  }
  for (const id of withoutTimeframe) {
    assert.ok(!TIMEFRAME[id], `${id}: is a risk-factor/checklist tool with no recall window — must not get a fabricated timeframe, got "${TIMEFRAME[id]}"`);
  }
});

test('screening meta: isi timeframe says 2 weeks, not the spec draft\'s incorrect 1 month', async () => {
  const { TIMEFRAME } = await import(METAJS);
  const fa = await import(FAJS);
  // The Insomnia Severity Index's own validated recall period is the last 2 weeks, and this app's
  // own already-shipped isi.lead already says so — SCREENING_UI_AND_COPY_SPEC.md §3.4 proposed "۱
  // ماه گذشته" (1 month) instead, which contradicts both. Two things pinned here: TIMEFRAME.isi
  // must say weeks not months, and it must not silently drift from the tool's own shipped lead.
  assert.ok(TIMEFRAME.isi.includes('هفته'), `TIMEFRAME.isi must reference weeks, not months: "${TIMEFRAME.isi}"`);
  assert.ok(!TIMEFRAME.isi.includes('ماه'), `TIMEFRAME.isi must not say "month" — that was the spec draft's error: "${TIMEFRAME.isi}"`);
  assert.ok(fa.SCREENING_TOOLS.isi.lead.includes('۲ هفتهٔ'),
    'fixture guard: isi.lead no longer says 2 weeks — re-check TIMEFRAME.isi against the current source of truth');
});

test('screening meta: perinatal timeframe correctly keeps 1 month (Whooley\'s own recall period, not an error)', async () => {
  const { TIMEFRAME } = await import(METAJS);
  // Negative control for the fix above: perinatal sits right next to isi in TIMEFRAME and must NOT
  // be "corrected" to weeks by a future edit that pattern-matches the isi fix without checking
  // Whooley's own validated recall window, which genuinely is "during the past month".
  assert.ok(TIMEFRAME.perinatal.includes('ماه'), `TIMEFRAME.perinatal must keep "month" — this one is correct as written: "${TIMEFRAME.perinatal}"`);
});

// The timeframe anchor in every language (2026-11-29). Each line must name the same recall window as
// the Persian one; a missing line silently drops the anchor for that reader.
const RECALL_TOKENS = {
  fa: { weeks: '۲ هفته', month: 'ماه', threeMonths: '۳ ماه' },
  en: { weeks: '2 weeks', month: 'month', threeMonths: '3 months' },
  ar: { weeks: 'الأسبوعين', month: 'الشهر', threeMonths: 'الأشهر الثلاثة' },
  ur: { weeks: 'دو ہفتوں', month: null, threeMonths: 'تین مہینوں' },
  ps: { weeks: 'دوو اونیو', month: null, threeMonths: 'دریو میاشتو' },
  es: { weeks: '2 semanas', month: 'mes', threeMonths: '3 meses' },
  fr: { weeks: '2 dernières semaines', month: 'mois', threeMonths: '3 derniers mois' },
};
// Urdu and Pashto ship a different perinatal tool (not Whooley/GAD-2): no recall window to anchor.
const NO_PERINATAL = ['ur', 'ps'];

test('screening meta: every language has the timeframe anchor for the same tools, and only those', async () => {
  const { TIMEFRAME, TIMEFRAME_BY_LANG } = await import(METAJS);
  assert.deepEqual(Object.keys(TIMEFRAME_BY_LANG).sort(), Object.keys(RECALL_TOKENS).sort(),
    'a screening language without a TIMEFRAME_BY_LANG entry loses the anchor');
  assert.equal(TIMEFRAME_BY_LANG.fa, TIMEFRAME, 'the reviewed Persian table is the fa entry, not a copy');
  for (const [lang, table] of Object.entries(TIMEFRAME_BY_LANG)) {
    const expected = Object.keys(TIMEFRAME).filter(id => !(id === 'perinatal' && NO_PERINATAL.includes(lang)));
    assert.deepEqual(Object.keys(table).sort(), expected.sort(), `${lang}: wrong set of tools`);
    for (const id of expected) assert.ok(table[id].trim(), `${lang}.${id}: empty`);
  }
});

test('screening meta: each language\'s line names its tool\'s own recall window', async () => {
  const { TIMEFRAME_BY_LANG } = await import(METAJS);
  for (const [lang, tok] of Object.entries(RECALL_TOKENS)) {
    const table = TIMEFRAME_BY_LANG[lang];
    for (const id of ['phq9', 'gad7', 'isi']) assert.ok(table[id].includes(tok.weeks), `${lang}.${id} must say 2 weeks: "${table[id]}"`);
    assert.ok(table.threeiq.includes(tok.threeMonths), `${lang}.threeiq must say 3 months: "${table.threeiq}"`);
    if (tok.month) assert.ok(table.perinatal.includes(tok.month), `${lang}.perinatal must say month (Whooley): "${table.perinatal}"`);
  }
});

test('screening meta: Urdu and Pashto perinatal have no anchor because their tool names no recall window', async () => {
  const { TIMEFRAME_BY_LANG, toolCard } = await import(METAJS);
  for (const lang of NO_PERINATAL) {
    const mod = await import(METAJS.replace('screeningMeta.js', `screening.${lang}.js`));
    const text = JSON.stringify(mod.SCREENING_TOOLS.perinatal.questions);
    // Fixture guard: if a Whooley version ships for this language, give it its line instead.
    assert.ok(!/ماه|مہین|میاشت|ہفت|اونۍ|اونیو/.test(text), `${lang} perinatal now names a recall window; add its TIMEFRAME_BY_LANG line`);
    assert.equal(TIMEFRAME_BY_LANG[lang].perinatal, undefined);
    assert.equal(toolCard('perinatal', lang, mod).timeframe, null);
  }
  const en = await import(METAJS.replace('screeningMeta.js', 'screening.en.js'));
  assert.equal(toolCard('gad7', 'en', en).timeframe, TIMEFRAME_BY_LANG.en.gad7, 'toolCard reads the reader\'s own language');
});
