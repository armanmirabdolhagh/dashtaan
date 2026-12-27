// The visible names over the date fields (2026-12-26, the maintainers' re-check of the 2026-12-25 UI fixes).
// Two faults shipped and were missed because the work was checked in Persian only:
//   1. the names reused the screen-reader keys jalaliPicker.aria.*, so English showed «Select day / Select month /
//      Select year» (French «Choisir le jour», Armenian «Ընտրել օրը»): an instruction where a field name belongs;
//   2. the row was forced right-to-left, so in English, French, Spanish and Armenian the year came first.
// This file fails on either, on the web, and on the native call sites by reading their source.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const LOCALES = ['ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];
const FIELDS = ['day', 'month', 'year'];

// A field name is a noun. These are the imperative openings each bundle's aria keys use or could use.
const VERB_START = /^(select|choose|pick|enter|set|choisir|sélectionner|saisir|seleccionar|elegir|elige|selecciona|ընտրել|ընտրիր|اختر|اختاري|حدد|حددي|انتخاب|منتخب|چنیں|وټاکئ|وټاکه|غوره)/i;

function bundle(locale) {
  if (locale === 'fa') {
    const src = read('src/messages.fa.js');
    const out = {};
    for (const m of src.matchAll(/^\s*'(jalaliPicker\.[a-z.]+)':\s*'([^']*)'/gm)) out[m[1]] = m[2];
    return out;
  }
  return JSON.parse(read(`src/messages/${locale}.json`));
}

test('date fields: every language has a visible name for day, month and year, and none starts with a verb', () => {
  for (const locale of ['fa', ...LOCALES]) {
    const b = bundle(locale);
    for (const f of FIELDS) {
      const v = b[`jalaliPicker.label.${f}`];
      assert.ok(v && v.trim(), `${locale}: jalaliPicker.label.${f} is missing`);
      assert.ok(!VERB_START.test(v.trim()), `${locale}: the visible name «${v}» starts with a verb`);
      assert.ok(v.split(/\s+/).length <= 2, `${locale}: «${v}» is a sentence, not a field name`);
    }
  }
});

// Every PickerColumn, on every platform, takes its name from the label keys, never the aria keys.
test('date fields: every visible field name on web, Android and iPhone uses jalaliPicker.label.*', () => {
  const sites = [
    ['src/pickers.jsx', /<PickerColumn label=\{t\('([a-zA-Z.]+)'\)\}/g],
    ['src/Onboarding.jsx', /<PickerColumn label=\{t\('([a-zA-Z.]+)'\)\}/g],
    ['android-native/app/src/main/java/com/dashtan/nativeapp/ui/OnboardingScreen.kt', /PickerColumn\(tr\("([a-zA-Z.]+)"\)/g],
    ['ios-native/Dashtan/UI/OnboardingView.swift', /PickerColumn\(label: tr\("([a-zA-Z.]+)"\)\)/g],
  ];
  for (const [file, re] of sites) {
    const keys = [...read(file).matchAll(re)].map(m => m[1]);
    assert.ok(keys.length >= 2, `${file}: no PickerColumn found — the anchor no longer matches`);
    for (const k of keys) assert.match(k, /^jalaliPicker\.label\.(day|month|year)$/, `${file}: a field is named by ${k}`);
  }
  // The unit beside the onboarding steppers had the same fault («5 Select day»).
  const shown = [
    ['src/Onboarding.jsx', /(?<!aria-label=\{)t\('jalaliPicker\.aria\./],
    ['src/pickers.jsx', /(?<!aria-label=\{)t\('jalaliPicker\.aria\./],
    ['android-native/app/src/main/java/com/dashtan/nativeapp/ui/OnboardingScreen.kt', /Text\(tr\("jalaliPicker\.aria\./],
    ['ios-native/Dashtan/UI/OnboardingView.swift', /Text\(tr\("jalaliPicker\.aria\./],
  ];
  for (const [file, re] of shown) assert.ok(!re.test(read(file)), `${file}: a jalaliPicker.aria key is shown as visible text`);
});

async function mount(locale) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { JalaliPicker } from '../src/pickers.jsx';
    import { MonthPicker } from '../src/Onboarding.jsx';
    import { registerBundle } from '../src/i18n.js';
    import { setLocale } from '../src/locale-core.js';
    globalThis.__probe = { React, act, createRoot, JalaliPicker, MonthPicker, registerBundle, setLocale };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(root, 'test'), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' },
    logLevel: 'silent',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64') + '#' + locale);
  const p = globalThis.__probe;
  if (locale !== 'fa') p.registerBundle(locale, bundle(locale));
  p.setLocale(locale);
  return p;
}

for (const locale of ['en', 'fa']) {
  test(`date fields (${locale}): day, month, year in that order, named, and no forced direction on the row`, async () => {
    const p = await mount(locale);
    const host = document.getElementById('root');
    const r = p.createRoot(host);
    await p.act(async () => {
      r.render(p.React.createElement(p.JalaliPicker, { valueIso: '', onChangeIso: () => {}, startEmpty: true, maxToday: true }));
    });
    const names = [...host.querySelectorAll('.picker-col-label')].map(n => n.textContent);
    const b = bundle(locale);
    assert.deepEqual(names, FIELDS.map(f => b[`jalaliPicker.label.${f}`]), 'DOM order is day, month, year, each with its name');
    // DOM order is visual order only while nothing overrides the page's own dir. A forced 'rtl' put the year first in English.
    for (let el = host.querySelector('.picker-col'); el && el !== host; el = el.parentElement) {
      assert.equal(el.style.direction, '', `an element of the picker forces direction: ${el.style.direction}`);
    }
    await p.act(async () => {
      r.render(p.React.createElement(p.MonthPicker, { value: '', onChange: () => {}, calSystem: 'jalali' }));
    });
    const mNames = [...host.querySelectorAll('.picker-col-label')].map(n => n.textContent);
    assert.deepEqual(mNames, [b['jalaliPicker.label.month'], b['jalaliPicker.label.year']]);
    for (let el = host.querySelector('.picker-col'); el && el !== host; el = el.parentElement) {
      assert.equal(el.style.direction, '', `the month picker forces direction: ${el.style.direction}`);
    }
    await p.act(async () => { r.unmount(); });
  });
}

// The native rows inherit the layout direction; nothing in the picker may pin it.
test('date fields: the native pickers do not force a layout direction', () => {
  const kt = read('android-native/app/src/main/java/com/dashtan/nativeapp/ui/OnboardingScreen.kt');
  const sw = read('ios-native/Dashtan/UI/OnboardingView.swift');
  const ktPicker = kt.slice(kt.indexOf('fun DatePicker('), kt.indexOf('fun MonthPicker(') + 2000);
  const swPicker = sw.slice(sw.indexOf('struct DatePickerView'), sw.indexOf('struct PickerColumn'));
  assert.ok(ktPicker.length > 200 && swPicker.length > 200, 'anchors for the native pickers no longer match');
  assert.ok(!/LayoutDirection\.(Rtl|Ltr)/.test(ktPicker), 'Android DatePicker/MonthPicker pins a layout direction');
  assert.ok(!/layoutDirection,\s*\.(rightToLeft|leftToRight)/.test(swPicker), 'iPhone DatePickerView/MonthPickerView pins a layout direction');
});
