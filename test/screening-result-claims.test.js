// Screening results that said more, or less, than her answers support (fixed 2026-12-22), checked on the
// REAL `Result` in every language that lists the tool. The answers are found by what a question SAYS (its group, its option count), never by a fixed
// position.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const LOCALES = ['fa', 'ar', 'en', 'es', 'fr', 'ur', 'ps', 'hy'];
const YES = 0;
const NO = 1;

let pwa;
test.before(async () => {
  const out = await esbuild.build({
    stdin: {
      contents: `
        import React from 'react';
        import { renderToStaticMarkup } from 'react-dom/server';
        import { Result, readyToolsFor, summarizeResult } from './src/tabs/Screening.jsx';
        globalThis.__screening = { render: props => renderToStaticMarkup(React.createElement(Result, props)), readyToolsFor, summarizeResult };`,
      resolveDir: ROOT, loader: 'jsx',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.opus': 'dataurl', '.m4a': 'dataurl' },
  });
  new Function('require', 'module', 'exports', out.outputFiles[0].text)(require, { exports: {} }, {});
  pwa = globalThis.__screening;
});

const load = locale => import(pathToFileURL(path.join(ROOT, `src/screening/screening.${locale}.js`)));

function render(data, id, values) {
  const cfg = {
    ...data.SCREENING_TOOLS[id], id, __selfHarmNote: '', __result: data.LIKERT4_RESULT,
    __yesno: data.YESNO_RESULT[id] || null, __yesnoScale: data.YESNO_SCALE,
    __perTool: data.PER_TOOL_RESULT[id] || null,
  };
  return pwa.render({ cfg, values }).replace(/&#x27;/g, "'");
}

for (const locale of LOCALES) {
  test(`heart checklist (${locale}): diabetes or high blood pressure alone never reads as low risk`, async () => {
    const data = await load(locale);
    const { questions } = data.SCREENING_TOOLS.cvd;
    const { bands, majorMsg } = data.YESNO_RESULT.cvd;
    const major = questions.flatMap((q, i) => (q.group === 'major' ? [i] : []));
    assert.equal(major.length, 2, 'exactly two questions are major: blood pressure and diabetes');
    assert.ok(majorMsg, 'the one-factor sentence is missing');

    const answersWithYesAt = yesAt => questions.map((_, i) => (yesAt.includes(i) ? YES : NO));
    questions.forEach((_, i) => {
      const html = render(data, 'cvd', answersWithYesAt([i]));
      const isMajor = major.includes(i);
      assert.ok(html.includes(`qz-band-${isMajor ? 'moderate' : 'low'}`), `only question ${i}: wrong band`);
      assert.ok(html.includes(isMajor ? majorMsg : bands[0].msg), `only question ${i}: wrong sentence`);
      if (isMajor) assert.ok(!html.includes(bands[1].msg), `only question ${i}: «several factors» shown for one`);
    });
    // Nothing else moved: none, both major, four, all.
    assert.ok(render(data, 'cvd', answersWithYesAt([])).includes(bands[0].msg));
    assert.ok(render(data, 'cvd', answersWithYesAt(major)).includes(bands[1].msg));
    assert.ok(render(data, 'cvd', answersWithYesAt([0, 1, 2, 3])).includes(bands[2].msg));
  });
}

const OVER_59 = 3;
const LAST_TEST = { never: 0, underOneYear: 1, oneToThreeYears: 2, overThreeYears: 3 };
const over59 = (lastTest, { immunocompromised = NO } = {}) => [OVER_59, YES, NO, NO, lastTest, immunocompromised];

for (const locale of LOCALES) {
  test(`cervical tool (${locale}): over 59 and never tested is told to ask about a test, not that she can stop`, async () => {
    const data = await load(locale);
    const [never, longAgo, recent] = data.PER_TOOL_RESULT.cervical.chain.slice(5, 8).map(step => step.msg);
    assert.equal(new Set([never, longAgo, recent]).size, 3);

    assert.ok(render(data, 'cervical', over59(LAST_TEST.never)).includes(never));
    assert.ok(render(data, 'cervical', over59(LAST_TEST.overThreeYears)).includes(longAgo));
    for (const last of [LAST_TEST.underOneYear, LAST_TEST.oneToThreeYears]) {
      const html = render(data, 'cervical', over59(last));
      assert.ok(html.includes(recent) && !html.includes(longAgo));
    }
    // The step above this one still wins: a weakened immune system has its own advice.
    assert.ok(!render(data, 'cervical', over59(LAST_TEST.never, { immunocompromised: YES })).includes(never));
    for (const last of Object.values(LAST_TEST)) {
      assert.ok(!render(data, 'cervical', over59(last)).includes('qz-band'), '«no test needed now» may not head this advice');
    }
  });
}

// ── wording: no question, score or band changed, only what is said about them ──────────────────────────────
const ENDO = { periodPain: 0, sex: 1, bowel: 2, bloating: 5 };
const endoAnswers = yesAt => [0, 1, 2, 3, 4, 5].map(i => (yesAt.includes(i) ? YES : NO));

for (const locale of LOCALES) {
  test(`endometriosis (${locale}): the lead names period pain only if she reported it, and bloating alone gets a softer one`, async () => {
    const data = await load(locale);
    const [high, moderate] = data.PER_TOOL_RESULT.endo.branches;
    const withPeriodPain = render(data, 'endo', endoAnswers([ENDO.periodPain, ENDO.sex]));
    assert.ok(withPeriodPain.includes(high.lead) && !withPeriodPain.includes(high.leadNoPeriodPain));
    const without = render(data, 'endo', endoAnswers([1, 2, 3]));
    assert.ok(without.includes(high.leadNoPeriodPain) && !without.includes(high.lead));
    assert.ok(without.includes(high.title), 'the band itself is unchanged');

    const onePain = render(data, 'endo', endoAnswers([ENDO.sex]));
    assert.ok(onePain.includes(moderate.lead), 'one pain symptom still advises a visit (NICE QS172)');
    const bloatingOnly = render(data, 'endo', endoAnswers([ENDO.bloating]));
    assert.ok(bloatingOnly.includes(moderate.leadBloatingOnly) && !bloatingOnly.includes(moderate.lead));
    assert.ok(render(data, 'endo', endoAnswers([ENDO.bloating, ENDO.bowel])).includes(moderate.lead), 'bloating with a pain is not «only bloating»');
  });

  test(`thyroid (${locale}): the result says what a TSH test can check, not which thyroid problem it looks like`, async () => {
    const data = await load(locale);
    const { hypoMsg, hyperMsg } = data.PER_TOOL_RESULT.thyroid;
    for (const text of [hypoMsg, hyperMsg]) {
      assert.match(text, /TSH/);
      assert.doesNotMatch(text, /pattern|الگو|نمط|patrón|profil|پیٹرن|پیټرن|hipotiroid|hypothyroid|کم‌کاری|پرکاری/i);
    }
    const { questions } = data.SCREENING_TOOLS.thyroid;
    assert.ok(render(data, 'thyroid', questions.map(q => (q.group === 'hypo' ? YES : NO))).includes(hypoMsg));
    assert.ok(render(data, 'thyroid', questions.map(q => (q.group === 'hyper' ? YES : NO))).includes(hyperMsg));
  });

  test(`GAD-7 (${locale}): 8 and 9 are mild and worth talking about; 7 and 10 read as before; PHQ-9 has no such step`, async () => {
    const data = await load(locale);
    const { aboveCutoff, nearCutoff, belowCutoff } = data.LIKERT4_RESULT;
    const scored = (id, total) => {
      const values = data.SCREENING_TOOLS[id].questions.map(() => 0);
      for (let left = total, i = 0; left > 0; i++) { values[i] = Math.min(3, left); left -= values[i]; }
      return render(data, id, values);
    };
    assert.equal(data.SCREENING_TOOLS.gad7.cutoff, 10, 'the cutoff itself must stay 10');
    assert.ok(scored('gad7', 7).includes(belowCutoff));
    for (const total of [8, 9]) assert.ok(scored('gad7', total).includes(nearCutoff) && !scored('gad7', total).includes(belowCutoff), `total ${total}`);
    assert.ok(scored('gad7', 10).includes(aboveCutoff));
    assert.ok(scored('phq9', 9).includes(belowCutoff));
  });

  test(`bone checklist (${locale}): age over 40 alone does not suggest a scan; any other factor still does`, async () => {
    const data = await load(locale);
    const { questions } = data.SCREENING_TOOLS.iof;
    const { flaggedMsg, ageOnlyMsg } = data.YESNO_RESULT.iof;
    const ageAt = questions.findIndex(q => q.group === 'age');
    assert.ok(ageAt >= 0 && ageOnlyMsg, 'the age question or its sentence is missing');
    questions.forEach((_, i) => {
      const html = render(data, 'iof', questions.map((__, k) => (k === i ? YES : NO)));
      assert.ok(html.includes(i === ageAt ? ageOnlyMsg : flaggedMsg.replace(/"/g, '&quot;')), `only question ${i}`);
    });
    if (ageAt >= 0) {
      const ageAndAnother = render(data, 'iof', questions.map((_, k) => (k === ageAt || k === 0 ? YES : NO)));
      assert.ok(ageAndAnother.includes(flaggedMsg.replace(/"/g, '&quot;')) && !ageAndAnother.includes(ageOnlyMsg));
    }
  });
}

test('the cervical tool is listed only where its questions are the six the rule reads', async () => {
  for (const locale of LOCALES) {
    const data = await load(locale);
    const listed = pwa.readyToolsFor(data).includes('cervical');
    const optionCounts = data.SCREENING_TOOLS.cervical.questions.map(q => q.options.length);
    const asksTheSixQuestions = JSON.stringify(optionCounts) === JSON.stringify([4, 2, 2, 2, 4, 2]);
    assert.equal(listed, asksTheSixQuestions, `${locale}: listed=${listed}, question options=${optionCounts}`);
  }
});

// ---- questions that differ by language (2026-12-23) ----

for (const locale of LOCALES) {
  test(`bladder leakage (${locale}): "yes, I leak" is the first answer, as the rule reads it`, async () => {
    const data = await load(locale);
    assert.deepEqual(data.SCREENING_TOOLS.threeiq.questions[0].options, data.YESNO_SCALE);
    if (!pwa.readyToolsFor(data).includes('threeiq')) return;
    const noSymptoms = data.PER_TOOL_RESULT.threeiq.branches[0].title;
    assert.ok(!render(data, 'threeiq', [YES, 0, 0]).includes(noSymptoms), 'she leaks and is told she has no symptoms');
    assert.ok(render(data, 'threeiq', [NO, 0, 0]).includes(noSymptoms));
  });
}

// By position: 1-3 heavy flow, 4 duration, 5 life impact, 6 anaemia.
for (const locale of LOCALES) {
  test(`heavy bleeding (${locale}): all 64 answer sets take the band their questions mean`, async () => {
    const data = await load(locale);
    const [high, moderate, low, symptomsOnly] = data.PER_TOOL_RESULT.hmb.branches.map(b => b.title);
    for (let set = 0; set < 64; set++) {
      const yes = i => Boolean((set >> i) & 1);
      const heavyFlow = yes(0) || yes(1) || yes(2);
      const expected = heavyFlow && yes(5) ? high : heavyFlow || yes(3) || yes(4) ? moderate : yes(5) ? symptomsOnly : low;
      const html = render(data, 'hmb', [0, 1, 2, 3, 4, 5].map(i => (yes(i) ? YES : NO)));
      assert.ok(html.includes(expected), `answers ${set.toString(2)}: expected "${expected}"`);
    }
  });
}

// Anaemia symptoms alone (2026-12-26): never "normal", and never "your bleeding may be heavy".
for (const locale of LOCALES) {
  test(`heavy bleeding (${locale}): anaemia symptoms alone ask for a blood count and ferritin, and claim nothing about heavy flow`, async () => {
    const data = await load(locale);
    const branches = data.PER_TOOL_RESULT.hmb.branches;
    const html = render(data, 'hmb', [NO, NO, NO, NO, NO, YES]);
    for (const other of branches.slice(0, 3)) assert.ok(!html.includes(other.title), `also shows "${other.title}"`);
    const own = branches[3];
    assert.equal(own.steps.length, 3, 'blood tests, what to do if they are normal, and when not to wait');
    for (const step of own.steps) assert.ok(html.includes(step), `missing step: ${step}`);
    assert.match(own.steps[0], locale === 'es' ? /hemograma/ : locale === 'fr' ? /NFS/ : /CBC/);
  });
}

// The three website pages carry their own copy of the rule; the English one had lost the life-impact route.
// The website is not part of this repository, so these run only where website/ is present.
const haveWebsite = fs.existsSync(path.join(ROOT, 'website/assets'));
for (const [file, locale] of [['screening-tools.js', 'fa'], ['screening-tools-en.js', 'en'], ['screening-tools-ar.js', 'ar']]) {
  test(`heavy bleeding, website (${locale}): every answer set takes the band the app gives`, { skip: !haveWebsite && 'website/ not present' }, async () => {
    const src = fs.readFileSync(path.join(ROOT, 'website/assets', file), 'utf8');
    const start = src.indexOf('function buildHmbResult(');
    const body = src.slice(start, src.indexOf('\n  }\n', start) + 4);
    const build = new Function('listFlagged', 'isYes', 'flaggedListHtml', `${body}; return buildHmbResult;`)(
      (cfg, values) => values.filter(v => v === YES), v => v === YES, items => items.join('|'));
    const data = await load(locale);
    const classes = data.PER_TOOL_RESULT.hmb.branches.map(b => b.cls);
    const bandOf = values => pwa.summarizeResult({ ...data.SCREENING_TOOLS.hmb, id: 'hmb', __yesnoScale: data.YESNO_SCALE }, values).band;
    const KEYS = ['high', 'moderate', 'low', 'symptomsOnly'];
    const titleByKey = {};
    for (let set = 0; set < 64; set++) {
      const values = [0, 1, 2, 3, 4, 5].map(i => ((set >> i) & 1 ? YES : NO));
      const [, cls, title] = /qz-band-(\w+)">([^<]+)</.exec(build({}, values));
      const key = bandOf(values);
      assert.equal(cls, classes[KEYS.indexOf(key)], `answers ${set.toString(2)}`);
      titleByKey[key] ??= title;
      assert.equal(title, titleByKey[key], `answers ${set.toString(2)}: another band's title`);
    }
    assert.equal(new Set(Object.values(titleByKey)).size, 4);
  });
}
