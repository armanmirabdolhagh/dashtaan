// Regression coverage for the components.jsx §4A REMAINDER's final catch-all pass — added
// 2026-08-24.
// Covers scattered leftovers around already-migrated parts: JalaliPicker's select aria-labels,
// FlowPicker's group aria-label, SymptomContextCard, BBTField's range-check warnings, and the
// guide-card chrome (BBTGuideCard/GuideCard/FeverTSSGuide/PainReliefGuide/
// EmergencyContraceptionGuide/BirthControlComparisonGuide). None of these had a dedicated test
// before this pass. Same mounting technique as sex-control.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let mountNonce = 0;
async function mountComponent(componentName, props, _propsExpr) {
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
    import { ${componentName} } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, Component: ${componentName} };
    // A byte-identical bundle would hit import()'s data: URL cache, skip re-running, and leave
    // __probe holding the PREVIOUS component; the nonce is code because esbuild drops comments.
    globalThis.__probeNonce = ${++mountNonce};
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Component } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Component, props)); });
  return { root, act };
}

// --- JalaliPicker -----------------------------------------------------------------------------

test('JalaliPicker: the three selects carry their localized aria-labels', async () => {
  const { root, act } = await mountComponent('JalaliPicker', { valueIso: '2026-08-24', onChangeIso: () => {}, calSystem: 'jalali', bordered: true });
  const labels = [...document.querySelectorAll('select')].map(s => s.getAttribute('aria-label'));
  assert.deepEqual(labels, ['روز', 'ماه', 'سال']);
  await act(async () => { root.unmount(); });
});

// --- FlowPicker ---------------------------------------------------------------------------------

test('FlowPicker: the button group carries the localized aria-label', async () => {
  const { root, act } = await mountComponent('FlowPicker', { value: null, onChange: () => {} });
  const group = document.querySelector('[role="group"]');
  assert.equal(group.getAttribute('aria-label'), 'شدت خونریزی');
  await act(async () => { root.unmount(); });
});

// --- SymptomContextCard --------------------------------------------------------------------------

test('SymptomContextCard: renders nothing for a symptom id with no context entry', async () => {
  const { root, act } = await mountComponent('SymptomContextCard', { sid: '__no_such_symptom__' });
  assert.equal(document.getElementById('root').innerHTML, '');
  await act(async () => { root.unmount(); });
});

test('SymptomContextCard: renders the question and toggles between کمتر/بیشتر, revealing the see-doctor label', async () => {
  const { root, act } = await mountComponent('SymptomContextCard', { sid: 'cramps' });
  assert.ok(document.body.textContent.includes('این علامت طبیعیه؟'), 'header question should render');
  const toggle = [...document.querySelectorAll('button')].find(b => b.textContent === 'بیشتر' || b.textContent === 'کمتر');
  assert.ok(toggle, 'toggle button should render');
  assert.equal(toggle.textContent, 'بیشتر', 'starts collapsed, showing بیشتر');
  await act(async () => { toggle.click(); });
  assert.equal(toggle.textContent, 'کمتر', 'expanding flips the label to کمتر');
  assert.ok(document.body.textContent.includes('کِی با پزشک صحبت کنی؟'), 'see-doctor label should render once expanded');
  await act(async () => { root.unmount(); });
});

test('SymptomContextCard: a passed name replaces the generic question with a named one', async () => {
  const { root, act } = await mountComponent('SymptomContextCard', { sid: 'cramps', name: 'گرفتگی زیر شکم' });
  assert.ok(document.body.textContent.includes('گرفتگی زیر شکم طبیعیه؟'), 'named question should render');
  assert.ok(!document.body.textContent.includes('این علامت طبیعیه؟'), 'generic question should not render alongside it');
  await act(async () => { root.unmount(); });
});

// --- BBTField -------------------------------------------------------------------------------------

test('BBTField: shows the fahrenheit warning for a value >= 45', async () => {
  const { root, act } = await mountComponent('BBTField', { value: null, onChange: () => {} });
  const input = document.querySelector('input.bbt-input');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '98');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  assert.ok(document.body.textContent.includes('انگار این دما فارنهایته؛ به سانتی‌گراد واردش کن.'));
  await act(async () => { root.unmount(); });
});

test('BBTField: shows the out-of-range warning for a plausible-but-unusual value', async () => {
  const { root, act } = await mountComponent('BBTField', { value: null, onChange: () => {} });
  const input = document.querySelector('input.bbt-input');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, '38.5');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  assert.ok(document.body.textContent.includes('از محدودهٔ معمول بدن (۳۵ تا ۳۸) بیرونه؛ مطمئنی؟'));
  await act(async () => { root.unmount(); });
});

// --- BBTGuideCard / GuideCard-based guides ---------------------------------------------------------

test('BBTGuideCard: collapsed trigger names the guide title and suffix; expands to show the how-to label and shared close button', async () => {
  const { root, act } = await mountComponent('BBTGuideCard', {});
  assert.ok(document.body.textContent.includes('(چطور اندازه بگیرم؟)'), 'trigger suffix should render');
  const trigBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('(چطور اندازه بگیرم؟)'));
  await act(async () => { trigBtn.click(); });
  assert.ok(document.body.textContent.includes('چطور اندازه بگیرم؟'), 'how-to section label should render once expanded');
  const closeBtn = document.querySelector('button[aria-label="بستن راهنما"]');
  assert.ok(closeBtn, 'close button should carry the shared aria-label');
  await act(async () => { root.unmount(); });
});

test('FeverTSSGuide: expands to show the red-flags section label', async () => {
  const { root, act } = await mountComponent('FeverTSSGuide', {});
  const trigBtn = document.querySelector('button');
  await act(async () => { trigBtn.click(); });
  assert.ok(document.body.textContent.includes('اگه این نشونه‌ها رو با هم داری، جدی بگیر:'));
  await act(async () => { root.unmount(); });
});

test('PainReliefGuide: collapsed trigger includes the dose/timing suffix', async () => {
  const { root, act } = await mountComponent('PainReliefGuide', {});
  assert.ok(document.body.textContent.includes('چقدر و هر چند ساعت'));
  await act(async () => { root.unmount(); });
});

test('EmergencyContraceptionGuide: expands to show the dos/donts labels', async () => {
  const { root, act } = await mountComponent('EmergencyContraceptionGuide', {});
  const trigBtn = document.querySelector('button');
  await act(async () => { trigBtn.click(); });
  assert.ok(document.body.textContent.includes('این کارها رو بکن:'));
  assert.ok(document.body.textContent.includes('این کارها رو نکن:'));
  await act(async () => { root.unmount(); });
});

test('BirthControlComparisonGuide: expands to show typical/perfect-use labels per method', async () => {
  const { root, act } = await mountComponent('BirthControlComparisonGuide', {});
  const trigBtn = document.querySelector('button');
  await act(async () => { trigBtn.click(); });
  assert.ok(document.body.textContent.includes('معمول'));
  assert.ok(document.body.textContent.includes('استفادهٔ بی‌نقص'));
  await act(async () => { root.unmount(); });
});

// --- PainReliefGuide: adolescent and pregnancy (2026-12-10, clinical pre-review H1.1) -----------
// Negative controls (run 2026-12-10): rendering o.dose regardless of `adolescent` fails the first
// vector; removing the `!a?.pregnantActive &&` guard in DayEditor fails the third.

const ADULT_PARACETAMOL = '۵۰۰ تا ۱۰۰۰ میلی‌گرم';
async function openGuide() {
  const trig = document.querySelector('.collapsed-card-row');
  assert.ok(trig, 'the pain-relief guide trigger is on screen');
  await globalThis.__probe.act(async () => { trig.click(); });
}

test('PainReliefGuide adolescent: no adult dose, one "ask a pharmacist" line instead', async () => {
  const { root, act } = await mountComponent('PainReliefGuide', { adolescent: true });
  await openGuide();
  assert.ok(!document.body.textContent.includes(ADULT_PARACETAMOL), 'an adult dose is shown to an adolescent');
  assert.ok(document.body.textContent.includes('از داروساز بپرس'));
  assert.ok(document.body.textContent.includes('ایبوپروفن'), 'the medicines themselves are still named');
  await act(async () => { root.unmount(); });
});

test('PainReliefGuide adult: the doses stay', async () => {
  const { root, act } = await mountComponent('PainReliefGuide', {});
  await openGuide();
  assert.ok(document.body.textContent.includes(ADULT_PARACETAMOL));
  assert.ok(!document.querySelector('.pain-relief-adolescent-dose'));
  await act(async () => { root.unmount(); });
});

test('DayEditor: the pain-relief guide is hidden while pregnant and shown otherwise', async () => {
  const base = { iso: '2026-12-10', data: {}, entry: {}, profile: null, onLog: () => {}, onSymptom: () => {}, trackingGoal: 'track', openTab: 'symptoms', onTabOpened: () => {} };
  for (const [pregnantActive, shown] of [[true, false], [false, true]]) {
    const { root, act } = await mountComponent('DayEditor', { ...base, a: { hasData: false, pregnantActive } });
    const has = document.body.textContent.includes('چقدر و هر چند ساعت');
    assert.equal(has, shown, `pregnantActive=${pregnantActive}`);
    await act(async () => { root.unmount(); });
  }
});
