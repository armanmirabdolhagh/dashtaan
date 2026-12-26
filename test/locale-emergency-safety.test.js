// Locale safety of the emergency number and the help lines (2026-12-10, clinical pre-review G2).
//
// 115 is Iran's ambulance. The danger check used to show it and dial it in every locale (in Iraq
// 115 is the fire service, Saudi Arabia's ambulance is 997), and an Arabic reader got four Iranian
// help lines under a Persian heading. Now: the number and the tel: button only for Persian; every
// other locale reads "your country's emergency number". The help lines likewise render only for
// Persian, with one generic line elsewhere.
//
// Negative controls (run 2026-12-10): adding 'ar' to EMERGENCY_NUMBER_LOCALES fails the rule vector
// and the Arabic render vector (a tel:115 link appears); making CrisisLines ignore crisisLinesShown
// fails the English privacy-page vector.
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
const OTHER_LOCALES = ['ar', 'en', 'es', 'fr', 'ur', 'ps', 'hy'];

test('the emergency number belongs to Persian alone; every other locale gets none', async () => {
  const { emergencyNumberFor, EMERGENCY_NUMBER } = await import(path.join(ROOT, 'src', 'dangerCheck.js'));
  assert.equal(emergencyNumberFor('fa'), EMERGENCY_NUMBER);
  assert.equal(emergencyNumberFor('fa-IR'), EMERGENCY_NUMBER);
  for (const l of [...OTHER_LOCALES, 'ar-SA', 'xx', '', null]) assert.equal(emergencyNumberFor(l), null, String(l));
});

test('the help lines belong to Persian alone', async () => {
  const { crisisLinesShown } = await import(path.join(ROOT, 'src', 'crisisLines.js'));
  assert.equal(crisisLinesShown('fa'), true);
  for (const l of [...OTHER_LOCALES, 'xx', null]) assert.equal(crisisLinesShown(l), false, String(l));
});

test('the no-number texts name no number, in every locale', async () => {
  const fa = (await import(path.join(ROOT, 'src', 'messages.fa.js'))).MESSAGES_FA;
  const bundles = { fa, ...Object.fromEntries(OTHER_LOCALES.map(l => [l, JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'messages', l + '.json'), 'utf8'))])) };
  for (const [l, b] of Object.entries(bundles)) {
    for (const k of ['dangerCheck.result.emergency.textNoNumber', 'dangerCheck.result.today.textNoNumber', 'crisisLines.generic.line']) {
      assert.ok(b[k], `${l} missing ${k}`);
      assert.ok(!/\{number\}|115|۱۱۵|١١٥/.test(b[k]), `${l} ${k} names a number`);
    }
  }
});

async function mount() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  if (!globalThis.__les) {
    const out = await esbuild.build({
      stdin: { contents: `import React, { act } from 'react'; import { createRoot } from 'react-dom/client';
        import { DangerCheck } from '../src/DangerCheck.jsx';
        import { PrivacyPolicy } from '../src/components.jsx';
        import { registerBundle } from '../src/i18n.js';
        import { setLocale } from '../src/format.js';
        globalThis.__les = { React, act, createRoot, DangerCheck, PrivacyPolicy, registerBundle, setLocale };`, resolveDir: ROOT + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    for (const l of OTHER_LOCALES) globalThis.__les.registerBundle(l, JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'messages', l + '.json'), 'utf8')));
  }
  return globalThis.__les;
}

async function emergencyResult(locale) {
  const { React, act, createRoot, DangerCheck, setLocale } = await mount();
  setLocale(locale);
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(DangerCheck, { initialPath: 'pregnancyEnded' })); });
  const box = document.querySelector('.danger-check-sign input');
  await act(async () => { box.click(); }); // the first sign on this path, heavy bleeding, is an emergency
  await act(async () => { document.querySelector('.danger-check-actions .btn-signal').click(); });
  const res = { tel: [...document.querySelectorAll('a[href^="tel:"]')].map(a => a.getAttribute('href')), text: document.querySelector('.danger-check-result-text').textContent };
  await act(async () => { root.unmount(); });
  setLocale('fa');
  return res;
}

test('Persian: the emergency outcome names 115 and offers the call button', async () => {
  const r = await emergencyResult('fa');
  assert.deepEqual(r.tel, ['tel:115']);
  assert.match(r.text, /۱۱۵/);
});

test('Arabic and every other locale: no number, no call button', async () => {
  for (const l of OTHER_LOCALES) {
    const r = await emergencyResult(l);
    assert.deepEqual(r.tel, [], l);
    assert.ok(!/115|١١٥|۱۱۵/.test(r.text), `${l}: ${r.text}`);
  }
});

test('the privacy page lists the Iranian lines in Persian, and only a generic line in English', async () => {
  const { React, act, createRoot, PrivacyPolicy, setLocale } = await mount();
  for (const [locale, tels] of [['fa', 4], ['en', 0], ['ar', 0]]) {
    setLocale(locale);
    const root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(PrivacyPolicy, { onClose: () => {} })); });
    const lines = document.querySelector('.crisis-lines');
    assert.equal(lines.querySelectorAll('a[href^="tel:"]').length, tels, locale);
    if (locale === 'en') assert.match(lines.textContent, /your country’s emergency number/);
    await act(async () => { root.unmount(); });
  }
  setLocale('fa');
});

// 2026-12-21 (follow-up to pre-review K/L): «آزمایشی» stays on the chooser, the signs and the
// today/watch/none results, but is not rendered above the emergency result, where "experimental" can
// make her discount "go now". Negative control (run 2026-12-21): rendering <ExperimentalBadge/>
// unconditionally again fails the emergency half; hiding it on every result fails the today/none half.
test('the danger check: the experimental badge is shown everywhere except above the emergency result', async () => {
  const { React, act, createRoot, DangerCheck, setLocale } = await mount();
  const { dangerSigns } = await import(path.join(ROOT, 'src', 'dangerCheck.js'));
  const order = dangerSigns('afterBirth');
  for (const locale of ['fa', 'en']) {
    setLocale(locale);
    const badges = () => document.querySelectorAll('.danger-check .experimental-flag').length;
    const root = createRoot(document.getElementById('root'));
    await act(async () => { root.render(React.createElement(DangerCheck, {})); });
    assert.equal(badges(), 1, `${locale}: the path chooser carries it`);
    await act(async () => { root.unmount(); });
    for (const [kind, ticked, want] of [['emergency', ['postpartumWarning.card.signs.bleeding'], 0], ['today', ['postpartumWarning.card.signs.discharge'], 1], ['none', [], 1]]) {
      const r = createRoot(document.getElementById('root'));
      await act(async () => { r.render(React.createElement(DangerCheck, { initialPath: 'afterBirth' })); });
      assert.equal(badges(), 1, `${locale}: the signs step carries it`);
      const boxes = [...document.querySelectorAll('.danger-check-sign input')];
      for (const k of ticked) await act(async () => { boxes[order.indexOf(k)].click(); });
      await act(async () => { document.querySelector('.danger-check-actions .btn-signal').click(); });
      assert.ok(document.querySelector('.danger-check-result-' + kind), `${locale}: reached ${kind}`);
      assert.equal(badges(), want, `${locale} ${kind}`);
      await act(async () => { r.unmount(); });
    }
  }
  setLocale('fa');
});
