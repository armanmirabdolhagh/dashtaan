// The screening instruments in src/screening/ are GENERATED from the website's own
// assets/screening-tools{,-ar}.js by scripts/extract-screening.cjs. These vectors guard the
// extraction and the one behaviour in the whole tab that is genuinely safety-critical.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function load(loc) {
  const s = read(`src/screening/screening.${loc}.js`);
  const i = s.indexOf('SCREENING_TOOLS = ');
  return JSON.parse(s.slice(i + 'SCREENING_TOOLS = '.length, s.lastIndexOf('};') + 1));
}
const noteOf = loc => /SELF_HARM_NOTE = "([\s\S]*?)";/.exec(read(`src/screening/screening.${loc}.js`))[1];

test('all 16 website instruments are extracted, in both locales', () => {
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const ids = Object.keys(load(loc));
    assert.equal(ids.length, 16, `${loc}: expected 16 tools, got ${ids.length}`);
    for (const id of ['phq9', 'gad7', 'findrisc', 'psst', 'isi', 'threeiq', 'iof', 'endo', 'hmb', 'mrs']) {
      assert.ok(ids.includes(id), `${loc} is missing ${id}`);
    }
  }
});

// The "every question matches website/assets verbatim" vector was removed 2026-08-30 (the maintainers:
// content changes are announced, not detected). Replaced by a snapshot of the shipped data, which
// catches silent loss without reading the website on every run.
const EXPECTED_QUESTIONS = 144;

test('the shipped instruments have not silently shrunk', () => {
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const tools = load(loc);
    const n = Object.values(tools).reduce((acc, c) => acc + (c.questions ? c.questions.length : 0), 0);
    assert.equal(n, EXPECTED_QUESTIONS, `${loc}: question count changed — update this only if content really changed`);
  }
});

test('PHQ-9 keeps its self-harm item index and its support note', () => {
  // selfHarmIndex 8 is item 9, the suicidal-ideation question. If this were lost the quiz would
  // auto-advance past a positive answer like any other, which is the single worst thing this tab
  // could do. The note itself must be real text, not an empty string.
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const phq9 = load(loc).phq9;
    assert.equal(phq9.selfHarmIndex, 8, `${loc}: PHQ-9 self-harm index must be item 9 (index 8)`);
    assert.equal(phq9.questions.length, 9, `${loc}: PHQ-9 must have 9 items`);
    assert.ok(noteOf(loc).length > 50, `${loc}: the support note must carry real text`);
  }
});

test('every ready tool carries the data its own shape needs to be scored', () => {
  // Shape-aware since the yes/no family landed: likert tools score by band, yes/no tools by
  // counting «بله» answers and have NO options/max/cutoff/bands at all. Asserting the likert
  // fields across the whole ready list is what made this vector fail the moment yes/no shipped —
  // and reading cfg.bands.length unguarded is what actually crashed the tab.
  const LIKERT = ['phq9', 'gad7'];
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const tools = load(loc);
    const src = read(`src/screening/screening.${loc}.js`);
    const rules = JSON.parse(/YESNO_RESULT = (\{[\s\S]*?\n\});/.exec(src)[1]);
    const perAll = JSON.parse(/PER_TOOL_RESULT = (\{[\s\S]*?\n\});/.exec(src)[1]);
    // Per-locale readiness: iterate what THIS bundle can render, not a global list.
    //
    // A WEIGHTED tool needs no per-locale extracted copy — its band labels and paragraphs are
    // already inside SCREENING_TOOLS, in both locales — so it appears in none of the three lookups
    // above and has to be admitted on its own terms. Without this clause findrisc was simply not
    // iterated, and the weighted branch below passed by never running.
    const { TOOLS_READY: READY } = require('./screening-ready.cjs');
    const readyHere = Object.keys(tools).filter(id => perAll[id] || rules[id] || LIKERT.includes(id)
      || (READY.includes(id) && tools[id].type === 'weighted'));
    for (const id of readyHere) {
      const cfg = tools[id];
      assert.ok(cfg, `${loc}: ${id} is listed as ready but is not in the extract`);
      assert.ok(Array.isArray(cfg.questions) && cfg.questions.length, `${loc}/${id}: no questions`);

      // COPY QUALITY, for every tool with extracted copy — not only the yes/no ones. This block used
      // to sit inside the `type === 'yesno'` branch, which meant isi, threeiq, psst and cervical
      // never got the code-and-markup guard at all despite being extracted the same way.
      //
      // Walks nested structures: endo's copy is branches each holding a steps array, and cervical's
      // is a nine-entry chain, so a flat Object.entries check would call those "empty string fields".
      if (perAll[id]) {
        const walk = (node, path) => {
          if (typeof node === 'string') return [[path, node]];
          if (Array.isArray(node)) return node.flatMap((x, i) => walk(x, `${path}[${i}]`));
          if (node && typeof node === 'object') {
            return Object.entries(node).flatMap(([k2, v2]) => walk(v2, `${path}.${k2}`));
          }
          return [];
        };
        for (const [k, v] of walk(perAll[id], id)) {
          // NON-EMPTY IS NOT ENOUGH, and this is the lesson from this pass: two successive
          // extraction bugs produced the GROUP IDENTIFIER ('hypo', 'override_menopause') and then
          // raw code ('+ band +') as "display labels", and a non-empty check passed both times.
          // Real user-facing copy is Arabic-script (or Latin for en); identifiers and code are not.
          // `flaggedHeading` is the one field whose EMPTINESS is meaningful: isi, threeiq and psst
          // render no flagged list at all, and BranchedResult gates on exactly this being empty.
          // Filling it in would be the bug, not leaving it blank.
          if (/\.flaggedHeading$/.test(k) && v === '') continue;
          assert.ok(v.trim(), `${loc}/${k}: empty copy field`);
          // `cls` values are deliberately ASCII identifiers ('high'/'moderate'/'low'); everything
          // else must be user-facing text.
          if (/\.cls$/.test(k)) continue;
          const scriptRe = loc === 'hy' ? /[\u0531-\u0587]/ : ['en', 'es', 'fr'].includes(loc) ? /[A-Za-z]/ : /[\u0600-\u06FF]/;
          assert.match(v, scriptRe, `${loc}/${k} is not user-facing text: ${JSON.stringify(v)}`);
          // Targets JS concatenation specifically — a PLUS FOLLOWED BY AN IDENTIFIER, as in the
          // "'+ band +'" values an earlier extractor bug produced. A bare '+' is legitimate copy:
          // hmb's high-band title really is «خونریزی شدید قاعدگی + ریسک بالای کم‌خونی فقر آهن»,
          // and in English «Heavy Menstrual Bleeding Pattern + Elevated Anemia Risk».
          const codeRe = ['en', 'es', 'fr'].includes(loc)
            ? /'\s*\+|\+\s*'|\+\s*(?:band|score|result|res)\b|[{}]|=>|toFa\(|toAr\(|toEn\(|qz-band/
            : /\+\s*[a-zA-Z_$]|[;{}]|=>|toFa\(|toAr\(|toEn\(|qz-band/;
          assert.ok(!codeRe.test(v),
            `${loc}/${k} contains code or markup: ${JSON.stringify(v)}`);
        }
      }

      if (cfg.type === 'yesno') {
        // thyroid and uterine are ported as explicit functions, not as a data shape — only their
        // copy is extracted, and it was just checked above.
        if (perAll[id]) continue;
        const rule = rules[id];
        assert.ok(rule, `${loc}/${id}: listed as ready but has no extracted result rule`);
        assert.ok(['anyYes', 'countBands'].includes(rule.shape), `${loc}/${id}: unknown shape ${rule.shape}`);
        if (rule.shape === 'countBands') {
          assert.ok(rule.bands.length, `${loc}/${id}: no bands`);
          for (const b of rule.bands) assert.ok(b.msg && b.msg.length > 20, `${loc}/${id}: a band has no message`);
        } else {
          assert.ok(rule.emptyMsg && rule.emptyMsg.length > 20, `${loc}/${id}: no empty-state message`);
          assert.ok(rule.overrideNote || rule.flaggedMsg, `${loc}/${id}: nothing to say when items are flagged`);
        }
        continue;
      }

      // The scale may live on the TOOL or on each QUESTION — the website resolves both, and isi
      // is the first ported tool that carries its own per-question options. A tool-only check
      // would report isi as unscoreable while it renders perfectly.
      const perQuestionScale = cfg.questions.every(q => q && typeof q === 'object'
        && Array.isArray(q.options) && q.options.length);
      assert.ok((Array.isArray(cfg.options) && cfg.options.length) || perQuestionScale,
        `${loc}/${id}: no option scale, on the tool or on its questions`);
      // `max` is required only where a score is actually rendered, and that is NOT every tool with
      // ported copy: threeiq CLASSIFIES (stress / urge / mixed / atypical) and shows no number at
      // all, so demanding a max there rejects a perfectly complete instrument.
      assert.ok(cfg.max === undefined || typeof cfg.max === 'number', `${loc}/${id}: max is not a number`);

      // Beyond that there are two ways a scored tool gets its verdict, and only the first needs
      // thresholds ON the tool:
      //   * the likert family reads cfg.cutoff and cfg.bands directly, so both must be present and
      //     the bands must actually cover the top of the scale — a band list stopping short leaves
      //     the highest scores with no verdict at all;
      //   * isi and anything else with ported per-tool copy carries its cutoffs in the app, beside
      //     the source they were read from, and legitimately has neither field here.
      if (perAll[id]) {
        // Two ported shapes: `branches` (pick one of N by rule) and `chain` (cervical's ordered
        // priority overrides). Named explicitly so a third shape has to be added deliberately
        // rather than slipping through as an empty object that renders nothing.
        const outcomes = perAll[id].branches || perAll[id].chain;
        assert.ok(Array.isArray(outcomes) && outcomes.length,
          `${loc}/${id}: scored by a ported function but has no outcomes to show`);
      } else if (cfg.type === 'weighted') {
        assert.ok(typeof cfg.max === 'number', `${loc}/${id}: a weighted tool renders "X of MAX"`);
        // Weighted tools band off cfg.bands and have no cutoff at all. Every option must carry
        // points: a missing one scores as zero, which is not a crash and not visibly wrong — it
        // just quietly lowers her risk band.
        assert.ok(Array.isArray(cfg.bands) && cfg.bands.length, `${loc}/${id}: no bands`);
        for (const b of cfg.bands) {
          assert.ok(b.label, `${loc}/${id}: a band has no label`);
          assert.ok(b.msg && b.msg.length > 20, `${loc}/${id}: a band has no message`);
        }
        assert.equal(cfg.bands[cfg.bands.length - 1].max, cfg.max, `${loc}/${id}: bands do not reach max`);
        for (const q of cfg.questions) {
          for (const o of q.options) {
            assert.equal(typeof o.points, 'number', `${loc}/${id}: an option carries no points`);
          }
        }
      } else {
        assert.ok(typeof cfg.max === 'number', `${loc}/${id}: a likert tool renders "X of MAX"`);
        assert.ok(typeof cfg.cutoff === 'number', `${loc}/${id}: no cutoff`);
        assert.ok(Array.isArray(cfg.bands) && cfg.bands.length, `${loc}/${id}: no bands`);
        assert.equal(cfg.bands[cfg.bands.length - 1].max, cfg.max, `${loc}/${id}: bands do not reach max`);
      }
    }
  }
});

test('the yes/no scale itself is exported — the field the tools do not carry', () => {
  // Yes/no tools have no `options`; the site resolves the scale by type. Without this export the
  // app renders a question with no answer buttons.
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const m = /YESNO_SCALE = (\[[^\]]*\])/.exec(read(`src/screening/screening.${loc}.js`));
    assert.ok(m, `${loc}: YESNO_SCALE missing`);
    assert.equal(JSON.parse(m[1]).length, 2, `${loc}: the yes/no scale must have exactly two options`);
  }
});

test('the ready list is a strict subset of what was extracted — nothing half-ported is exposed', () => {
  const { TOOLS_READY } = require('./screening-ready.cjs');
  const ids = Object.keys(load('fa'));
  for (const id of TOOLS_READY) assert.ok(ids.includes(id), `${id} is not a real tool`);
  assert.ok(TOOLS_READY.length < ids.length,
    'if every tool is ready, remove the gate rather than leaving it as decoration');
});

// --- Copy fidelity (added 2026-08-30, after a first pass paraphrased the result text) -----------
//
// The instruments' wording — picker titles, questions, option scales, band labels and the result
// sentences — is the WEBSITE's reviewed copy. Rewording a screening result is a clinical edit, not
// a style choice, so none of it may be re-authored in the app's message bundle.

test('the likert4 result sentences travel with the data, in both locales', () => {
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const s = read(`src/screening/screening.${loc}.js`);
    const m = /LIKERT4_RESULT = (\{[\s\S]*?\n\});/.exec(s);
    assert.ok(m, `${loc}: LIKERT4_RESULT missing`);
    const r = JSON.parse(m[1]);
    assert.ok(r.aboveCutoff.length > 30, `${loc}: above-cutoff sentence looks empty`);
    assert.ok(r.belowCutoff.length > 30, `${loc}: below-cutoff sentence looks empty`);
    assert.notEqual(r.aboveCutoff, r.belowCutoff, `${loc}: the two branches must differ`);
  }
});

test('every ready tool has picker copy from the website, and the tab renders no invented strings', () => {
  const { TOOLS_READY } = require('./screening-ready.cjs');
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const s = read(`src/screening/screening.${loc}.js`);
    const cards = JSON.parse(/SCREENING_CARDS = (\{[\s\S]*?\n\});/.exec(s)[1]);
    for (const id of TOOLS_READY) {
      assert.ok(cards[id] && cards[id].title && cards[id].desc, `${loc}: no picker card for ${id}`);
    }
  }
  // The app must not carry its own wording for any of this: no result/verdict/question keys.
  const bundle = read('src/messages.fa.js');
  for (const k of ['screening.result.aboveCutoff', 'screening.result.belowCutoff',
                   'screening.result.disclaimer', 'screening.list.questionCount']) {
    assert.ok(!bundle.includes(`'${k}'`), `${k} re-authors website copy in the app — remove it`);
  }
});

test('the group-based tools have questions tagged with the groups their logic reads', () => {
  // thyroid splits hypo/hyper; uterine has two override groups whose messages are deliberately
  // different in urgency. If a question lost its `group` tag the logic would silently mis-sort it
  // — a postmenopausal-bleeding answer would become an ordinary risk factor, which is the exact
  // softening the website's comment warns against.
  const NEEDED = { thyroid: ['hypo', 'hyper'],
                   uterine: ['override_menopause', 'override_intermenstrual'] };
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const tools = load(loc);
    for (const [id, groups] of Object.entries(NEEDED)) {
      const seen = new Set((tools[id].questions || [])
        .filter(q => q && typeof q === 'object').map(q => q.group));
      for (const g of groups) assert.ok(seen.has(g), `${loc}/${id}: no question tagged "${g}"`);
    }
  }
});

test('readiness is PER LOCALE — a tool is listed only where its copy exists', () => {
  // Persian carries result copy the Arabic bundle does not, because the website's own builders
  // diverge structurally there (perinatal: 7 paragraphs fa, 5 ar). Rather than block Persian, the
  // app derives the list from the LOADED bundle. This asserts the derivation, so a tool can never
  // be listed in a locale that has nothing to say about its result.
  const LIKERT = ['phq9', 'gad7'];
  const seen = {};
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const src = read(`src/screening/screening.${loc}.js`);
    const per = JSON.parse(/PER_TOOL_RESULT = (\{[\s\S]*?\n\});/.exec(src)[1]);
    const yn = JSON.parse(/YESNO_RESULT = (\{[\s\S]*?\n\});/.exec(src)[1]);
    seen[loc] = Object.keys(load(loc)).filter(id => per[id] || yn[id] || LIKERT.includes(id));
    for (const id of seen[loc]) {
      assert.ok(per[id] || yn[id] || LIKERT.includes(id), `${loc}/${id} listed with no result copy`);
    }
  }
  assert.ok(seen.fa.length >= seen.ar.length,
    'Persian should be at least as complete as Arabic — it is the locale the copy is written in');
  assert.ok(seen.ar.every(id => seen.fa.includes(id)),
    'Arabic must not list a tool Persian cannot render');
  assert.ok(seen.fa.length >= seen.ur.length,
    'Persian should be at least as complete as Urdu');
  assert.ok(seen.ur.every(id => seen.fa.includes(id)),
    'Urdu must not list a tool Persian cannot render');
  assert.ok(seen.fa.length >= seen.ps.length,
    'Persian should be at least as complete as Pashto');
  assert.ok(seen.ps.every(id => seen.fa.includes(id)),
    'Pashto must not list a tool Persian cannot render');
  assert.ok(seen.fa.length >= seen.en.length,
    'Persian should be at least as complete as English');
  assert.ok(seen.en.every(id => seen.fa.includes(id)),
    'English must not list a tool Persian cannot render');
  assert.ok(seen.fa.length >= seen.es.length,
    'Persian should be at least as complete as Spanish');
  assert.ok(seen.es.every(id => seen.fa.includes(id)),
    'Spanish must not list a tool Persian cannot render');
});

test('perinatal: mapped by hand in fa/ar/ps/ur, still withheld in en/es', () => {
  // The concrete case the per-locale rule exists for. The structural hazard is REAL but specific:
  // the website these instruments came from builds perinatal differently per language (7 paragraphs
  // in its Persian, 5 in its Arabic), so a MECHANICAL port mis-maps the branches silently.
  //
  // ar and ps cleared that hazard on 2026-09-13 and are no longer withheld. They were not ported
  // from the website — they are hand translations of the PERSIAN, and they carry the Persian's own
  // 12-leaf shape rather than the website's 5-paragraph Arabic one. The assertion below pins that:
  // identical key sets across fa/ar/ps is what "mapped by hand" means here, and it would fail
  // immediately if anyone dropped a mechanical 5-paragraph port back in.
  //
  // ur joined on 2026-12-23 with the Whooley + GAD-2 questions, also from the Persian.
  //
  // en and es stay withheld and keep the original tripwire. If one of them gains the copy this
  // should fail — that is the signal to re-check the mapping, not to relax the test.
  const per = loc => JSON.parse(/PER_TOOL_RESULT = (\{[\s\S]*?\n\});/
    .exec(read(`src/screening/screening.${loc}.js`))[1]);
  const fa = per('fa').perinatal;
  assert.ok(fa, 'Persian perinatal copy should be extracted');
  const faKeys = Object.keys(fa).sort();
  assert.equal(faKeys.length, 12, 'Persian perinatal should have 12 leaves — update this if it moves');
  for (const loc of ['ar', 'ps', 'ur']) {
    const got = per(loc).perinatal;
    assert.ok(got, `${loc} perinatal copy should be present — it was mapped by hand`);
    assert.deepEqual(Object.keys(got).sort(), faKeys,
      `${loc} perinatal must carry the PERSIAN shape, not the source website's own ${loc} builder ` +
      'shape — a key-set mismatch here is the mechanical-port mis-mapping this test exists to catch');
  }
  assert.ok(!per('en').perinatal, 'English perinatal copy must stay withheld until mapped by hand');
  assert.ok(!per('es').perinatal, 'Spanish perinatal copy must stay withheld until mapped by hand');
});

test('the tools whose locales diverge structurally stay unlisted', () => {
  const { TOOLS_READY } = require('./screening-ready.cjs');
  // mrs is absent from this list on purpose and is NOT pending: the app has its own MRS already
  // (MrsSettings.jsx + engine.js's MRS_ITEMS + the persisted mrsAssessments archive), so a second
  // stateless copy here would be two instruments sharing one name. See Screening.jsx's header.
  // Only mrs is left out now, and it is DECLINED rather than pending — the app has its own MRS
  // with a persisted archive, so a second stateless copy would be two instruments sharing a name.
  assert.ok(!TOOLS_READY.includes('mrs'), 'mrs must not be listed here — see Screening.jsx');
  assert.equal(TOOLS_READY.length, 15, 'every other instrument should be ported');
});

test('cervical keeps its override chain intact, bands and all', () => {
  // This tool is a PRIORITY CHAIN, not a band ladder: eleven outcomes evaluated in order, each a hard
  // override on the ones below. Two things are checked that no other tool needs.
  const per = JSON.parse(/PER_TOOL_RESULT = (\{[\s\S]*?\n\});/
    .exec(read('src/screening/screening.fa.js'))[1]);
  const c = per.cervical;
  assert.ok(c, 'cervical copy should be extracted');

  // LENGTH, because a branch lost from the middle does not look like a loss — every remaining
  // outcome simply shifts up one and starts answering the question above it.
  assert.equal(c.chain.length, 11, 'the chain must keep all eleven outcomes, in order');
  const msgs = c.chain.map(x => x.msg);
  assert.equal(new Set(msgs).size, 11, 'two outcomes carry the same text');
  for (const m of msgs) assert.match(m, /[\u0600-\u06FF]/, 'an outcome is not user-facing text');

  // BAND PLACEMENT, because the label says «الان تست لازم نداری» and only some outcomes mean
  // it. Pinned by index: these are the hysterectomy exemption and the pregnancy deferral.
  assert.match(c.bandLabel, /الان تست لازم نداری/, 'the band label should be the website\'s');
  const banded = c.chain.map((x, i) => (x.cls ? i : -1)).filter(i => i >= 0);
  // 2026-09-30: the two under-30 steps (3 and 8) joined them — Iran's national guidance starts
  // routine screening at 30, so "no test needed now" is exactly what they say (Persian tool only).
  // Step 9 ("you are probably due") must stay unbanded: that is the contradiction this pins.
  assert.deepEqual(banded, [0, 2, 3, 8],
    'only the hysterectomy exemption, the pregnancy deferral and the two under-30 steps may carry «no test needed now»');
  assert.match(c.chain[3].msg, /۳۰ سالگی/, 'under 21: the Iranian start age');
  assert.match(c.chain[8].msg, /۳۰ سالگی/, '21-29: the Iranian start age');
  assert.doesNotMatch(c.chain[8].msg, /هر ۳ سال یک‌باره‌ست/, 'the US 21-29 cytology schedule must be gone from the Persian tool');
});

test('Persian PHQ-9 self-harm note carries Iran\'s 24-hour social-emergency line (123), other locales do not', () => {
  const fa = /SELF_HARM_NOTE = "([^"]*)"/.exec(read('src/screening/screening.fa.js'))[1];
  assert.match(fa, /۱۲۳/, 'the Persian note must give 123');
  for (const l of ['en', 'ar', 'es', 'fr', 'ps', 'ur', 'hy']) {
    const m = /SELF_HARM_NOTE = "([^"]*)"/.exec(read(`src/screening/screening.${l}.js`));
    if (m) assert.doesNotMatch(m[1], /123|۱۲۳|١٢٣/, `${l}: an Iranian number must not reach users in other countries`);
  }
});

test('the branched tools keep complete branches with their own next-steps', () => {
  // Sliced per branch during extraction so a sentence cannot migrate between bands. If a branch
  // lost its steps the tool would still render — just with an empty roadmap under a heading that
  // promises one.
  //
  // The expected branch classes are written out per tool rather than counted, because the count is
  // the thing most likely to go wrong: the extractor discovers classes from the source, so a
  // dropped branch would leave a shorter list that still looks internally consistent. isi has FOUR
  // and uses a different vocabulary ('mild'), which is what the discovery step exists to handle.
  const expected = {
    endo: ['high', 'moderate', 'low'],
    // hmb's second 'moderate' is anaemia symptoms with no sign of heavy bleeding (2026-12-26).
    hmb: ['high', 'moderate', 'low', 'moderate'],
    isi: ['low', 'mild', 'moderate', 'high'],
    // threeiq repeats 'moderate': stress and urge incontinence are different outcomes that happen
    // to share a colour. The repeat is the point, not a typo — see BranchedResult.
    threeiq: ['low', 'moderate', 'moderate', 'high', 'mild'],
    psst: ['high', 'moderate', 'low'],
  };
  // Only tools whose website builder renders a flagged list have a heading for one.
  const HAS_FLAGGED = ['endo', 'hmb'];
  const per = JSON.parse(/PER_TOOL_RESULT = (\{[\s\S]*?\n\});/
    .exec(read('src/screening/screening.fa.js'))[1]);
  for (const id of Object.keys(expected)) {
    const e = per[id];
    assert.ok(e, `fa ${id} copy should be extracted`);
    assert.deepEqual(e.branches.map(b => b.cls), expected[id], `${id}: branch classes`);
    for (const b of e.branches) {
      assert.ok(b.title && b.lead, `${id}/${b.cls}: missing title or lead`);
      assert.ok(b.steps.length > 0, `${id}/${b.cls}: no next-steps`);
      for (const st of b.steps) assert.match(st, /[؀-ۿ]/, `${id}/${b.cls}: a step is not text`);
    }
    // A steps heading is always needed; a flagged heading only where the website renders that
    // list. isi's is empty ON PURPOSE — its index 0 is «اصلاً», so a flagged list there would be
    // reporting the answers she gave to say a symptom was ABSENT. See BranchedResult.
    assert.ok(e.stepsHeading, `${id}: the next-steps heading is required`);
    assert.equal(!!e.flaggedHeading, HAS_FLAGGED.includes(id), `${id}: unexpected flagged-heading state`);

    // Every branch within a tool must be DISTINCT. The extractor used to locate each branch by
    // looking its class up again, which returned the first match twice for threeiq and silently
    // replaced urge incontinence with a second copy of stress incontinence — five branches, four
    // outcomes, and nothing visibly wrong in the generated file.
    const titles = e.branches.map(b => b.title);
    assert.equal(new Set(titles).size, titles.length, `${id}: two branches carry the same title`);
    const leads = e.branches.map(b => b.lead);
    assert.equal(new Set(leads).size, leads.length, `${id}: two branches carry the same lead`);
    // The two tools must not end up sharing copy — they are different instruments that merely
    // share a layout, and a slicing bug could silently give one the other's branches.
    for (const other of Object.keys(expected)) {
      if (other === id) continue;
      assert.notEqual(e.branches[0].title, (per[other] || {}).branches?.[0]?.title,
        `${id}: first-band title is identical to ${other}'s — a slicing bug could hand one tool `
        + 'the branches of another');
    }
  }
});
