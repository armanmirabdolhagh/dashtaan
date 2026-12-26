// "My pregnancy has ended" (added 2026-09-24) — the explicit, neutral exit in PostpartumSettings,
// plus the two static safety cards. The engine side (exclusion, recentPregnancyEnd) is V231-V234 in
// analyze.test.js; the pure writer is endPregnancyPatch in profile-controls.test.js. This file
// drives the real UI path: without it, a correct writer could sit unused behind a button that
// calls something else. Same mounting technique as pain-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(name, props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { PostpartumSettings } from '../src/PostpartumSettings.jsx';
    import { PregnancyEndCard, PregnancyWarningCard, PostpartumWarningCard, VisitPrepCard } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, PostpartumSettings, PregnancyEndCard, PregnancyWarningCard, PostpartumWarningCard, VisitPrepCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const P = globalThis.__probe;
  const root = P.createRoot(document.getElementById('root'));
  await P.act(async () => { root.render(P.React.createElement(P[name], props)); });
  return { root, act: P.act };
}
const click = async (act, el) => act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });

test('PostpartumSettings: «بارداری‌ام تمام شد» needs a second tap, then calls onPregnancyEnd(true)', async () => {
  const calls = [];
  const { root, act } = await mount('PostpartumSettings', {
    inline: true, pregnantSince: '2026-05-01', postpartumSince: null, postpartumBreastfeeding: false,
    a: null, saveAll: () => {}, onPostpartumClear: () => {}, onPregnancyEnd: e => calls.push(e), calSystem: 'jalali',
  });
  await click(act, document.querySelector('.pregnancy-end-btn'));
  assert.deepEqual(calls, [], 'the first tap only asks — a mis-tap must not end a pregnancy');
  await click(act, document.querySelector('.pregnancy-end-confirm'));
  assert.deepEqual(calls, [true]);
  await act(async () => { root.unmount(); });
});

test('PostpartumSettings: unticking «در حال حاضر باردارم» is the implicit exit, onPregnancyEnd(false)', async () => {
  const calls = [];
  const { root, act } = await mount('PostpartumSettings', {
    inline: true, pregnantSince: '2026-05-01', postpartumSince: null, postpartumBreastfeeding: false,
    a: null, saveAll: () => assert.fail('must go through onPregnancyEnd'), onPostpartumClear: () => {},
    onPregnancyEnd: e => calls.push(e), calSystem: 'jalali',
  });
  await click(act, document.querySelector('input[type="checkbox"]'));
  assert.deepEqual(calls, [false]);
  await act(async () => { root.unmount(); });
});

test('PostpartumSettings: no pregnancy on file, no «ended» button', async () => {
  const { root, act } = await mount('PostpartumSettings', {
    inline: true, pregnantSince: null, postpartumSince: null, postpartumBreastfeeding: false,
    a: null, saveAll: () => {}, onPostpartumClear: () => {}, onPregnancyEnd: () => {}, calSystem: 'jalali',
  });
  assert.equal(document.querySelector('.pregnancy-end-btn'), null);
  await act(async () => { root.unmount(); });
});

test('PregnancyEndCard: opens to warning signs that fit a miscarriage and an abortion alike, naming neither', async () => {
  const { root, act } = await mount('PregnancyEndCard', {});
  await click(act, document.querySelector('button'));
  const text = document.body.textContent;
  assert.ok(document.querySelector('.pregnancy-end-card'));
  assert.ok(text.includes('تب یا لرز') && text.includes('نوار بهداشتی'), 'the warning signs render');
  assert.ok(!/سقط|miscarriage|abortion/i.test(text), 'the card must never name an outcome');
  await act(async () => { root.unmount(); });
});

test('PregnancyWarningCard: opens to the early-pregnancy danger signs', async () => {
  const { root, act } = await mount('PregnancyWarningCard', {});
  await click(act, document.querySelector('button'));
  assert.ok(document.querySelector('.pregnancy-warning-card'));
  assert.ok(document.body.textContent.includes('درد نوک شونه'));
  await act(async () => { root.unmount(); });
});

// The card stays on the Calendar for the WHOLE pregnancy, so it must carry the later-pregnancy danger
// signs too, not only the first-trimester ones it launched with (added 2026-09-26).
test('PregnancyWarningCard: lists the later-pregnancy danger signs as well', async () => {
  const { root, act } = await mount('PregnancyWarningCard', {});
  await click(act, document.querySelector('button'));
  const text = document.body.textContent;
  for (const sign of ['تاری دید', 'نشت مایع از واژن', 'حرکات جنین', 'استفراغ شدید']) {
    assert.ok(text.includes(sign), `missing sign: ${sign}`);
  }
  assert.ok(text.includes('توی هر زمانی از بارداری'), 'the intro must not limit the signs to the first trimester');
  await act(async () => { root.unmount(); });
});

// PostpartumWarningCard (added 2026-09-30). The postpartum Calendar card used to tell her every bleed
// in the first weeks "is treated as normal" and show nothing else — in the window where late
// postpartum haemorrhage, infection, postpartum pre-eclampsia and clots present.
test('PostpartumWarningCard: opens to the after-birth danger signs', async () => {
  const { root, act } = await mount('PostpartumWarningCard', {});
  await click(act, document.querySelector('button'));
  assert.ok(document.querySelector('.postpartum-warning-card'));
  const text = document.body.textContent;
  for (const sign of ['در یک ساعت یا کمتر', 'تب یا لرز', 'ترشح بدبو', 'تنگی نفس', 'ساق', 'تاری دید', 'آسیب زدن به خودت یا نوزادت']) {
    assert.ok(text.includes(sign), `missing sign: ${sign}`);
  }
  assert.ok(text.includes('حتی چند هفته بعد'), 'the note must cover bleeding that returns weeks later');
  await act(async () => { root.unmount(); });
});

// The copy around after-birth bleeding must not call it "normal" unconditionally: the app cannot see
// how heavy it is, and "normal" is the one word that tells her not to act.
test('postpartum bleeding copy no longer calls every after-birth bleed normal', async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  for (const k of ['calendar.postpartumActive.text', 'bleed.classification.reason.postpartum_lochia', 'onboarding.postpartumDetails.sub']) {
    assert.ok(!fa[k].includes('طبیعی'), `${k} still says «طبیعی»`);
  }
  assert.ok(fa['bleed.classification.reason.postpartum_lochia'].includes('همین حالا به اورژانس'),
    'the per-bleed card must say when after-birth bleeding is an emergency (2026-12-23, S2)');
});

// VisitPrepCard (added 2026-09-24 with the same batch) — the Doctor page's "how to be heard" guide.
test('VisitPrepCard: opens to the visit-preparation tips', async () => {
  const { root, act } = await mount('VisitPrepCard', {});
  await click(act, document.querySelector('button'));
  assert.ok(document.querySelector('.visit-prep-card'));
  assert.ok(document.body.textContent.includes('نظر یه پزشک دیگه'), 'the second-opinion tip renders');
  await act(async () => { root.unmount(); });
});
