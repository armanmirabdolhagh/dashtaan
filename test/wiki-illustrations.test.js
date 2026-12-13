// Tests for Wiki illustrations — minimalist inline SVGs matching the design system.
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

async function mount(Component, props) {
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
    import {
      CyclePhasesIllustration,
      BleedingVolumeIllustration,
      FertileWindowIllustration,
      OvulationVariabilityIllustration,
      VaginalPhIllustration,
      ContraceptionEfficacyIllustration,
      PolyvagalLadderIllustration,
      HymenVariantsIllustration,
      CycleEnergyIllustration,
      DualControlIllustration,
      ToyMaterialsIllustration,
      LabiaVariantsIllustration,
      ClitoralAnatomyIllustration,
      CervicalMucusIllustration,
      ConceptionJourneyIllustration,
      getWikiIllustration
    } from '../src/wiki/wikiIllustrations.jsx';
    globalThis.__probe = {
      React, act, createRoot,
      CyclePhasesIllustration,
      BleedingVolumeIllustration,
      FertileWindowIllustration,
      OvulationVariabilityIllustration,
      VaginalPhIllustration,
      ContraceptionEfficacyIllustration,
      PolyvagalLadderIllustration,
      HymenVariantsIllustration,
      CycleEnergyIllustration,
      DualControlIllustration,
      ToyMaterialsIllustration,
      LabiaVariantsIllustration,
      ClitoralAnatomyIllustration,
      CervicalMucusIllustration,
      ConceptionJourneyIllustration,
      getWikiIllustration
    };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, getWikiIllustration } = globalThis.__probe;
  const TargetComponent = typeof Component === 'string' ? globalThis.__probe[Component] : Component;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(TargetComponent, props)); });
  return { root, act, getWikiIllustration };
}

test('wiki illustrations: getWikiIllustration resolves for all illustrated topics', async () => {
  const { root, act, getWikiIllustration } = await mount('CyclePhasesIllustration', { lang: 'en' });
  assert.ok(getWikiIllustration('cycle-fundamentals', 1, 'en'));
  assert.ok(getWikiIllustration('bleeding-volume', 0, 'en'));
  assert.ok(getWikiIllustration('conception', 0, 'en'));
  assert.ok(getWikiIllustration('conception', 1, 'en'));
  assert.ok(getWikiIllustration('conception', 2, 'en'));
  assert.ok(getWikiIllustration('conception', 5, 'en'));
  assert.ok(getWikiIllustration('vaginal-microbiome', 1, 'en'));
  assert.ok(getWikiIllustration('contraception', 0, 'en'));
  assert.ok(getWikiIllustration('freeze-grounding', 0, 'en'));
  assert.ok(getWikiIllustration('first-time', 1, 'en'));
  assert.ok(getWikiIllustration('cycle-exercise', 0, 'en'));
  assert.ok(getWikiIllustration('healthy-sexual-dynamics', 1, 'en'));
  assert.ok(getWikiIllustration('toy-safety', 0, 'en'));
  assert.ok(getWikiIllustration('anatomy', 2, 'en'));
  assert.ok(getWikiIllustration('anatomy', 0, 'en'));

  assert.equal(getWikiIllustration('cycle-fundamentals', 0, 'en'), null);
  assert.equal(getWikiIllustration('bleeding-volume', 1, 'en'), null);
  await act(async () => { root.unmount(); });
});

test('wiki illustrations: CyclePhasesIllustration renders accessible vector SVG with localized labels', async () => {
  const { root, act } = await mount('CyclePhasesIllustration', { lang: 'fr' });
  const wrap = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrap, 'illustration wrapper must render');
  assert.equal(wrap.getAttribute('role'), 'img');
  const svg = wrap.querySelector('svg');
  assert.ok(svg, 'SVG element must be present');
  const text = wrap.textContent;
  assert.ok(text.includes('Règles'));
  assert.ok(text.includes('Folliculaire'));
  assert.ok(text.includes('Lutéale'));
  assert.ok(text.includes('Œstrogène'));
  assert.ok(text.includes('Progestérone'));
  await act(async () => { root.unmount(); });
});

test('wiki illustrations: CyclePhasesIllustration renders in Persian (RTL)', async () => {
  const { root, act } = await mount('CyclePhasesIllustration', { lang: 'fa' });
  const wrap = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrap);
  const text = wrap.textContent;
  assert.ok(text.includes('خونریزی'));
  assert.ok(text.includes('فولیکولی'));
  assert.ok(text.includes('لوتئال'));
  assert.ok(text.includes('استروژن'));
  assert.ok(text.includes('پروژسترون'));
  await act(async () => { root.unmount(); });
});

test('wiki illustrations: BleedingVolumeIllustration renders FIGO spectrum in Persian and English', async () => {
  const { root, act } = await mount('BleedingVolumeIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('طبیعی'));
  assert.ok(wrapFa.textContent.includes('میانگین معمول'));
  assert.ok(wrapFa.textContent.includes('هشدار کم‌خونی'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('BleedingVolumeIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Normal'));
  assert.ok(wrapEn.textContent.includes('Typical average'));
  assert.ok(wrapEn.textContent.includes('Anemia risk'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: FertileWindowIllustration renders 6-day window and viability in Persian and English', async () => {
  const { root, act } = await mount('FertileWindowIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('پنجرهٔ ۶ روزهٔ باروری'));
  assert.ok(wrapFa.textContent.includes('بقای اسپرم'));
  assert.ok(wrapFa.textContent.includes('بقای تخمک'));
  assert.ok(wrapFa.textContent.includes('تخمک‌گذاری'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('FertileWindowIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('6-day fertile window'));
  assert.ok(wrapEn.textContent.includes('Sperm lifespan'));
  assert.ok(wrapEn.textContent.includes('Egg lifespan'));
  assert.ok(wrapEn.textContent.includes('Ovulation'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: OvulationVariabilityIllustration renders cycle comparison', async () => {
  const { root, act } = await mount('OvulationVariabilityIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('چرخهٔ ۲۶ روزه'));
  assert.ok(wrapFa.textContent.includes('چرخهٔ ۳۴ روزه'));
  assert.ok(wrapFa.textContent.includes('فاز فولیکولی'));
  assert.ok(wrapFa.textContent.includes('فاز لوتئال'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('OvulationVariabilityIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('26-day cycle'));
  assert.ok(wrapEn.textContent.includes('34-day cycle'));
  assert.ok(wrapEn.textContent.includes('Follicular phase'));
  assert.ok(wrapEn.textContent.includes('Luteal phase'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: ConceptionJourneyIllustration renders 4 conception stages', async () => {
  const { root, act } = await mount('ConceptionJourneyIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('تخمک‌گذاری'));
  assert.ok(wrapFa.textContent.includes('فعال‌سازی اسپرم'));
  assert.ok(wrapFa.textContent.includes('لقاح'));
  assert.ok(wrapFa.textContent.includes('لانه‌گزینی'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('ConceptionJourneyIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Ovulation'));
  assert.ok(wrapEn.textContent.includes('Capacitation'));
  assert.ok(wrapEn.textContent.includes('Fertilization'));
  assert.ok(wrapEn.textContent.includes('Implantation'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: VaginalPhIllustration renders pH scale and protective barrier', async () => {
  const { root, act } = await mount('VaginalPhIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('اسیدی محافظ'));
  assert.ok(wrapFa.textContent.includes('لاکتوباسیل‌ها'));
  assert.ok(wrapFa.textContent.includes('مستعد اختلال'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('VaginalPhIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Protective acidic'));
  assert.ok(wrapEn.textContent.includes('Lactobacilli'));
  assert.ok(wrapEn.textContent.includes('Dysbiosis'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: ContraceptionEfficacyIllustration renders tiers and failure rates', async () => {
  const { root, act } = await mount('ContraceptionEfficacyIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('استفادهٔ بی‌نقص'));
  assert.ok(wrapFa.textContent.includes('استفادهٔ معمول'));
  assert.ok(wrapFa.textContent.includes('آی‌یودی'));
  assert.ok(wrapFa.textContent.includes('کاندوم'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('ContraceptionEfficacyIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Perfect use'));
  assert.ok(wrapEn.textContent.includes('Typical use'));
  assert.ok(wrapEn.textContent.includes('IUD'));
  assert.ok(wrapEn.textContent.includes('condom'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: PolyvagalLadderIllustration renders autonomic ladder states', async () => {
  const { root, act } = await mount('PolyvagalLadderIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('واگ قدامی'));
  assert.ok(wrapFa.textContent.includes('سمپاتیک'));
  assert.ok(wrapFa.textContent.includes('واگ خلفی'));
  assert.ok(wrapFa.textContent.includes('فریز'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('PolyvagalLadderIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Ventral Vagal'));
  assert.ok(wrapEn.textContent.includes('Sympathetic'));
  assert.ok(wrapEn.textContent.includes('Dorsal Vagal'));
  assert.ok(wrapEn.textContent.includes('Freeze'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: HymenVariantsIllustration renders 4 anatomical variants', async () => {
  const { root, act } = await mount('HymenVariantsIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('حلقه‌ای'));
  assert.ok(wrapFa.textContent.includes('تیغه‌دار'));
  assert.ok(wrapFa.textContent.includes('غربالی'));
  assert.ok(wrapFa.textContent.includes('مسدود'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('HymenVariantsIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Annular'));
  assert.ok(wrapEn.textContent.includes('Septate'));
  assert.ok(wrapEn.textContent.includes('Cribriform'));
  assert.ok(wrapEn.textContent.includes('Imperforate'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: LabiaVariantsIllustration renders natural variations', async () => {
  const { root, act } = await mount('LabiaVariantsIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('لابیای داخلی نمایان'));
  assert.ok(wrapFa.textContent.includes('نامتقارن'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('LabiaVariantsIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Inner prominent'));
  assert.ok(wrapEn.textContent.includes('Asymmetric'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: ClitoralAnatomyIllustration renders external glans vs internal crura and bulbs', async () => {
  const { root, act } = await mount('ClitoralAnatomyIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('نوک بیرونی'));
  assert.ok(wrapFa.textContent.includes('کرورا'));
  assert.ok(wrapFa.textContent.includes('پیازهای دهلیزی'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('ClitoralAnatomyIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('External glans'));
  assert.ok(wrapEn.textContent.includes('crura'));
  assert.ok(wrapEn.textContent.includes('bulbs'));
  await act(async () => { rootEn.unmount(); });
});

test('wiki illustrations: CervicalMucusIllustration renders 4 mucus stages', async () => {
  const { root, act } = await mount('CervicalMucusIllustration', { lang: 'fa' });
  const wrapFa = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapFa);
  assert.equal(wrapFa.getAttribute('role'), 'img');
  assert.ok(wrapFa.textContent.includes('خشک / چسبناک'));
  assert.ok(wrapFa.textContent.includes('سفیدهٔ تخم‌مرغ'));
  await act(async () => { root.unmount(); });

  const { root: rootEn } = await mount('CervicalMucusIllustration', { lang: 'en' });
  const wrapEn = document.querySelector('.wiki-illustration-wrap');
  assert.ok(wrapEn);
  assert.ok(wrapEn.textContent.includes('Dry / Sticky'));
  assert.ok(wrapEn.textContent.includes('Egg-white'));
  await act(async () => { rootEn.unmount(); });
});
