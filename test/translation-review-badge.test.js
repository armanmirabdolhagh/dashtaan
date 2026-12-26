// The «آزمایشی» badge on Urdu and Pashto reference content (2026-12-21, follow-up to
// sections K and L of the 2026-12-10 clinical pre-review). Rule: src/translationReview.js.
//
// What must stay true:
//   1. ur/ps: every opened wiki article and every CONTENT-built guide carries the badge at its top.
//   2. fa/en/ar (and es/fr): none of them does. Without this the badge could be on for everyone.
//   3. Never on the danger check (signs or outcomes) or the pregnancy/postpartum/pregnancy-end warning
//      cards: in Urdu they show exactly what they show in Persian.
//      Nor on a questionnaire's result; its first question has it (2026-12-23).
//   4. An article id on UR_PS_REVIEWED_ARTICLES drops the badge.
//
// Negative controls (run 2026-12-21): adding 'fa' to UNREVIEWED_TRANSLATION_LOCALES fails the rule
// vector and the fa half of the article and guide vectors; passing `experimental` to
// PregnancyWarningCard's GuideCard fails the warning-card vector, and so does putting it back on
// FeverTSSGuide (run 2026-12-21); ignoring the allowlist in
// showsTranslationBadge fails the allowlist vectors; dropping the badge line from Wiki.jsx's article
// body fails the ur article vector.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);
const ROOT = path.join(__dirname, '..');
const BUNDLED = ['ar', 'en', 'es', 'fr', 'ur', 'ps', 'hy'];
const ARTICLE = 'cycle-fundamentals';

async function mount() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.__trb) {
    const out = await esbuild.build({
      stdin: { contents: `import React, { act } from 'react'; import { createRoot } from 'react-dom/client';
        import { Wiki } from '../src/tabs/Wiki.jsx';
        import { Screening } from '../src/tabs/Screening.jsx';
        import { DangerCheck } from '../src/DangerCheck.jsx';
        import { PainReliefGuide, EmergencyContraceptionGuide, BirthControlComparisonGuide, BBTGuideCard, FeverTSSGuide, PregnancyWarningCard, PostpartumWarningCard } from '../src/components.jsx';
        import { registerBundle } from '../src/i18n.js';
        import { setLocale } from '../src/format.js';
        import * as review from '../src/translationReview.js';
        globalThis.__trb = { React, act, createRoot, Wiki, Screening, DangerCheck, PainReliefGuide, EmergencyContraceptionGuide, BirthControlComparisonGuide, BBTGuideCard,
          FeverTSSGuide, PregnancyWarningCard, PostpartumWarningCard, registerBundle, setLocale, review };`, resolveDir: ROOT + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    for (const l of BUNDLED) globalThis.__trb.registerBundle(l, JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'messages', l + '.json'), 'utf8')));
  }
  return globalThis.__trb;
}

// Renders in `locale`, runs `then` (clicks), and returns the container; cleanup() unmounts and
// restores Persian.
async function render(locale, element, then = async () => {}) {
  const m = await mount();
  m.setLocale(locale);
  const root = m.createRoot(document.getElementById('root'));
  globalThis.__trbLast = root;
  await m.act(async () => { root.render(element(m)); });
  await then(m);
  return document.getElementById('root');
}
async function cleanup() {
  const m = await mount();
  if (globalThis.__trbLast) await m.act(async () => { globalThis.__trbLast.unmount(); });
  globalThis.__trbLast = null;
  m.setLocale('fa');
}

async function articleBadges(locale) {
  const el = await render(locale, m => m.React.createElement(m.Wiki, { isDecoy: false, initialArticleId: ARTICLE }), async m => {
    for (let i = 0; i < 50 && !document.querySelector('.wiki-row.open .wiki-row-body'); i++) {
      await m.act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
  });
  const body = el.querySelector('.wiki-row.open .wiki-row-body');
  assert.ok(body, `${locale}: the article did not open`);
  const r = { count: body.querySelectorAll('.experimental-flag').length, first: body.firstElementChild && body.firstElementChild.className };
  await cleanup();
  return r;
}

async function openedGuideBadges(locale, comp, props = {}) {
  const el = await render(locale, m => m.React.createElement(m[comp], props), async m => {
    const row = document.querySelector('button');
    await m.act(async () => { row.click(); }); // the collapsed row opens the guide
  });
  const n = el.querySelectorAll('.experimental-flag').length;
  const opened = !!el.querySelector('.editor-section');
  await cleanup();
  assert.ok(opened, `${locale} ${comp}: the guide did not open`);
  return n;
}

test('the rule: ur and ps carry the badge, every other locale does not', async () => {
  const { review } = await mount();
  for (const l of ['ur', 'ps', 'hy', 'ur-PK', 'ps-AF', 'hy-AM']) assert.equal(review.showsTranslationBadge(null, l), true, l);
  for (const l of ['fa', 'en', 'ar', 'es', 'fr', 'ar-SY', 'xx', '']) assert.equal(review.showsTranslationBadge(null, l), false, l);
  assert.deepEqual(review.UR_PS_REVIEWED_ARTICLES, [], 'nothing has been reviewed yet; an addition is a recorded decision');
});

test('a wiki article: the badge is the first thing in the body in ur/ps, and absent in fa/en/ar', async () => {
  for (const l of ['ur', 'ps']) {
    const r = await articleBadges(l);
    assert.equal(r.count, 1, `${l}: one badge`);
    assert.match(r.first, /experimental-flag/, `${l}: the badge is at the top of the article`);
  }
  for (const l of ['fa', 'en', 'ar']) assert.equal((await articleBadges(l)).count, 0, l);
});

test('a clinical guide (pain relief, emergency contraception, birth-control comparison, BBT): badge in ur/ps, absent in fa/en/ar', async () => {
  for (const comp of ['PainReliefGuide', 'EmergencyContraceptionGuide', 'BirthControlComparisonGuide', 'BBTGuideCard']) {
    for (const l of ['ur', 'ps']) assert.equal(await openedGuideBadges(l, comp), 1, `${l} ${comp}`);
    for (const l of ['fa', 'en', 'ar']) assert.equal(await openedGuideBadges(l, comp), 0, `${l} ${comp}`);
  }
});

// Answers a whole questionnaire with its first option and counts the badges on question 1, question 2 and the result.
async function questionnaireBadges(locale, row) {
  const seen = {};
  await render(locale, m => m.React.createElement(m.Screening, { locale, results: [] }), async m => {
    const settle = ms => m.act(async () => { await new Promise(r => setTimeout(r, ms)); });
    const click = el => m.act(async () => { el.click(); });
    const badges = () => document.querySelectorAll('.experimental-flag').length;
    for (let i = 0; i < 50 && !document.querySelector('.screen-row'); i++) await settle(10);
    await click(document.querySelectorAll('.screen-row')[row]);
    seen.first = badges();
    for (let step = 0; step < 25 && !document.querySelector('.qz-result'); step++) {
      await click(document.querySelector('.qz-option'));
      await settle(140);
      if (step === 0) seen.second = badges();
    }
    assert.ok(document.querySelector('.qz-result'), `${locale}: no result`);
    seen.result = badges();
  });
  await cleanup();
  return seen;
}

test('a questionnaire: badge on its first question in ur/ps, never on the result, absent in the other languages', async () => {
  for (const row of [0, 2]) {
    for (const l of ['ur', 'ps']) assert.deepEqual(await questionnaireBadges(l, row), { first: 1, second: 0, result: 0 }, l);
    for (const l of ['fa', 'en', 'ar', 'es', 'fr']) assert.deepEqual(await questionnaireBadges(l, row), { first: 0, second: 0, result: 0 }, l);
  }
});

// The fever/TSS guide is red flags plus "seek care", so it is treated like the warning cards (2026-12-21).
test('never on the warning cards or the fever/TSS guide: in Urdu and Pashto they carry no badge', async () => {
  for (const comp of ['PregnancyWarningCard', 'PostpartumWarningCard', 'FeverTSSGuide']) {
    for (const l of ['ur', 'ps']) assert.equal(await openedGuideBadges(l, comp), 0, `${l} ${comp}`);
  }
});

test('never added to the danger check: every outcome shows in Urdu exactly the badges it shows in Persian', async () => {
  // One sign per outcome on the afterBirth path: the discharge sign is "today", bleeding "emergency",
  // nothing ticked "none".
  const cases = { none: [], today: ['postpartumWarning.card.signs.discharge'], emergency: ['postpartumWarning.card.signs.bleeding'] };
  const count = async (locale, keys) => {
    const el = await render(locale, m => m.React.createElement(m.DangerCheck, { initialPath: 'afterBirth' }), async m => {
      // Labels are translated, so tick by position in the path's own order.
      const boxes = [...document.querySelectorAll('.danger-check-sign')];
      const { dangerSigns } = await import(path.join(ROOT, 'src', 'dangerCheck.js'));
      const order = dangerSigns('afterBirth');
      for (const k of keys) await m.act(async () => { boxes[order.indexOf(k)].querySelector('input').click(); });
      await m.act(async () => { document.querySelector('.danger-check-actions .btn-signal').click(); });
    });
    const r = { badges: el.querySelectorAll('.experimental-flag').length, kind: el.querySelector('.danger-check-result').className };
    await cleanup();
    return r;
  };
  for (const [kind, keys] of Object.entries(cases)) {
    const fa = await count('fa', keys);
    assert.match(fa.kind, new RegExp('danger-check-result-' + kind), `fa reached ${kind}`);
    for (const l of ['ur', 'ps']) assert.equal((await count(l, keys)).badges, fa.badges, `${l} ${kind}`);
  }
});

test('the allowlist: an article id on UR_PS_REVIEWED_ARTICLES drops the badge in ur and ps', async () => {
  const { review } = await mount();
  review.UR_PS_REVIEWED_ARTICLES.push(ARTICLE);
  try {
    assert.equal(review.showsTranslationBadge(ARTICLE, 'ur'), false);
    assert.equal(review.showsTranslationBadge('some-other-article', 'ur'), true, 'only the listed article');
    for (const l of ['ur', 'ps']) assert.equal((await articleBadges(l)).count, 0, l);
  } finally {
    review.UR_PS_REVIEWED_ARTICLES.length = 0;
  }
});

test('native apps read the same lists (content/translationReview.json, generated)', async () => {
  const { review } = await mount();
  for (const dir of ['android-native/app/src/main/assets/content', 'ios-native/Dashtan/Resources/content']) {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, dir, 'translationReview.json'), 'utf8'));
    assert.deepEqual(j, { locales: review.UNREVIEWED_TRANSLATION_LOCALES, reviewedArticles: review.UR_PS_REVIEWED_ARTICLES }, dir);
  }
});
