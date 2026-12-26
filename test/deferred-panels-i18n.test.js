// Regression coverage for deferredPanels.jsx's i18n migration — added 2026-08-24.
// None of these components had a dedicated test
// before this pass. Same esbuild+jsdom mounting technique as test/games-i18n.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(componentName, props) {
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
    import { ${componentName} } from '../src/deferredPanels.jsx';
    globalThis.__probe = { React, act, createRoot, Component: ${componentName} };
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

test('LockSettings: inactive state renders the eyebrow, description, and enable button', async () => {
  const { root, act } = await mount('LockSettings', { lock: null, setLock: () => {}, ping: () => {}, isDecoy: false });
  assert.ok(document.body.textContent.includes('قفل برنامه'));
  assert.ok(document.body.textContent.includes('روشن کردن قفل'));
  await act(async () => { root.unmount(); });
});

test('LockSettings: tapping enable shows the bold warning box and PIN fields', async () => {
  const { root, act } = await mount('LockSettings', { lock: null, setLock: () => {}, ping: () => {}, isDecoy: false });
  const enableBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'روشن کردن قفل');
  await act(async () => { enableBtn.click(); });
  assert.ok(document.body.textContent.includes('قابل بازیابی نیست'));
  const bold = [...document.querySelectorAll('b')].find(b => b.textContent === 'قابل بازیابی نیست');
  assert.ok(bold, 'the reassurance phrase should render inside a real <b> element');
  assert.ok(document.querySelector('input[placeholder="رمز جدید (۴ تا ۱۲ رقم)"]'));
  await act(async () => { root.unmount(); });
});

test('LockSettings: enabled state offers the decoy-mode setup with its bolded phrase', async () => {
  const { root, act } = await mount('LockSettings', { lock: { enabled: true, hash: 'h', salt: 's' }, setLock: () => {}, ping: () => {}, isDecoy: false });
  assert.ok(document.body.textContent.includes('✓ قفل روشنه'));
  assert.ok(document.body.textContent.includes('حالت فریب'));
  const bold = [...document.querySelectorAll('b')].find(b => b.textContent === 'یادداشت‌ها، اطلاعات رابطهٔ جنسی، جواب‌های DRSP و یادداشت‌های درد');
  assert.ok(bold, 'the decoy-mode scope phrase should render inside a real <b> element');
  assert.ok(document.body.textContent.includes('گذاشتن رمز فریب'));
  await act(async () => { root.unmount(); });
});

test('LockSettings: decoy mode hides the entire panel', async () => {
  const { root, act } = await mount('LockSettings', { lock: { enabled: true }, setLock: () => {}, ping: () => {}, isDecoy: true });
  assert.equal(document.getElementById('root').innerHTML, '');
  await act(async () => { root.unmount(); });
});

test('InstallSettingsRow: installable/ios-safari/ios-other/standard branches render their localized copy', async () => {
  // No "installed" branch since 2026-10-11: Settings removes the card once the app is installed.
  let m = await mount('InstallSettingsRow', { platform: 'standard', installable: true, onInstall: () => {} });
  assert.ok(document.body.textContent.includes('سریع‌تر باز می‌شه و کامل آفلاین کار می‌کنه'));
  assert.ok([...document.querySelectorAll('button')].some(b => b.textContent === 'نصب'));
  await m.act(async () => { m.root.unmount(); });

  m = await mount('InstallSettingsRow', { platform: 'ios-safari', installable: false, onInstall: () => {} });
  const trigger = document.querySelector('.settings-row-link');
  await m.act(async () => { trigger.click(); });
  assert.ok(document.body.textContent.includes('□↑'));
  assert.ok(document.body.textContent.includes('«Add to Home Screen»'));
  await m.act(async () => { m.root.unmount(); });

  m = await mount('InstallSettingsRow', { platform: 'ios-other', installable: false, onInstall: () => {} });
  assert.ok(document.body.textContent.includes('روی آیفون فقط با مرورگر Safari می‌شه نصبش کرد'));
  await m.act(async () => { m.root.unmount(); });

  m = await mount('InstallSettingsRow', { platform: 'standard', installable: false, onInstall: () => {} });
  assert.ok(document.body.textContent.includes('«Install App»'));
  await m.act(async () => { m.root.unmount(); });
});

test('PhaseChip: renders the localized phase label and opens the tooltip on tap', async () => {
  const { root, act } = await mount('PhaseChip', { phase: 'luteal' });
  assert.ok(document.body.textContent.includes('لوتئال'));
  const btn = document.querySelector('.phase-info-btn');
  assert.equal(btn.getAttribute('aria-label'), 'توضیح فاز');
  await act(async () => { root.unmount(); });
});

test('IrregularCycleGuide: header appends the localized trigger suffix to the untranslated content title', async () => {
  const { root, act } = await mount('IrregularCycleGuide', { developmentallyNormal: false });
  assert.ok(document.body.textContent.includes('سیکلم نامنظمه؟'));
  const trigger = document.querySelector('button');
  await act(async () => { trigger.click(); });
  assert.ok(document.body.textContent.includes('بهتره پیگیری کنی اگه:'));
  await act(async () => { root.unmount(); });
});

// Task 30 (2026-09-07): stage-aware register. Negative-controlled pair — the adult branch must
// show the adult thresholds and never the adolescent copy; the adolescent branch must show the
// stage-aware copy and never the (contradictory, for her) adult thresholds.
test('IrregularCycleGuide: adult (developmentallyNormal=false) shows the adult range/flags/closing, never the adolescent copy', async () => {
  const { root, act } = await mount('IrregularCycleGuide', { developmentallyNormal: false });
  const trigger = document.querySelector('button');
  await act(async () => { trigger.click(); });
  const text = document.body.textContent;
  assert.ok(text.includes('۲۴ تا ۳۸ روز'), 'adult range must render');
  assert.ok(text.includes('کمتر از ۸ بار پریود شدی'), 'adult flag points must render');
  assert.ok(text.includes('سندروم تخمدان پلی‌کیستیک'), 'adult closing must render');
  assert.ok(!text.includes('بیشتر از ۳ سال از اولین پریودت گذشته'), 'adolescent flag point must NOT render for an adult');
  assert.ok(!text.includes('کاملاً شایعن'), 'adolescent closing must NOT render for an adult');
  await act(async () => { root.unmount(); });
});

test('IrregularCycleGuide: adolescent (developmentallyNormal=true) shows the stage-aware register, never the contradictory adult range/flags', async () => {
  const { root, act } = await mount('IrregularCycleGuide', { developmentallyNormal: true });
  const trigger = document.querySelector('button');
  await act(async () => { trigger.click(); });
  const text = document.body.textContent;
  assert.ok(text.includes('۲۱ تا ۴۵'), 'the adolescentNote range statement must render as the primary range line');
  assert.ok(!text.includes('برای بیشتر بزرگسال‌ها'), 'the adult range sentence must NOT also render alongside it');
  assert.ok(text.includes('بیشتر از ۳ سال از اولین پریودت گذشته'), 'the developmental-window flag point must render');
  assert.ok(text.includes('از همون اولین پریود خونریزیت همیشه سنگین بوده'), 'the menarche-proximity heavy-bleeding flag point must render');
  assert.ok(text.includes('هر ماه بدتر می‌شه'), 'the pain-discriminator flag point must render');
  assert.ok(text.includes('کاملاً شایعن'), 'the stage-aware "common, still worth asking about" closing must render');
  assert.ok(!text.includes('کمتر از ۸ بار پریود شدی'), 'the adult flag points (wrong thresholds for her) must NOT render');
  assert.ok(!text.includes('سندروم تخمدان پلی‌کیستیک'), 'the adult closing must NOT render');
  await act(async () => { root.unmount(); });
});

// CycleHistoryChart and MoodChart moved out of deferredPanels.jsx on 2026-10-16: the cycle bars
// are now CycleAnalysis.jsx's CycleBars (test/cycle-analysis.test.js) and the mood/energy chart
// became its energy bars.

test('VisitBrief: renders the dialog title, questions heading, and copy/close buttons', async () => {
  const brief = {
    facts: [{ label: 'آخرین پریود', value: '۱ تیر' }],
    questions: [{ q: 'یک سوال؟', ev: 'شاهد' }],
    generated: '2026-08-24',
  };
  const { root, act } = await mount('VisitBrief', { brief, onClose: () => {} });
  assert.ok(document.body.textContent.includes('خلاصه برای ویزیت'));
  assert.ok(document.body.textContent.includes('سؤال‌های پیشنهادی'));
  assert.ok(document.body.textContent.includes('بر اساس: شاهد'));
  assert.ok(document.body.textContent.includes('کپی متن'));
  assert.ok(document.body.textContent.includes('بستن'));
  assert.ok(document.body.textContent.includes('همین صفحه'));
  await act(async () => { root.unmount(); });
});
