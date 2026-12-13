'use strict';
// The BBT field never leaves a number she did not type (2026-12-03). The field saves as she types, and
// until then it saved every prefix bbtEntryVerdict accepted, so a final text it refused left an earlier
// prefix stored: «364» (a slip for 36.4) kept 36; deleting 36.45 back to «3» kept 36. BBT feeds
// detectThermalShift. src/bbtEntry.js bbtFieldState / bbtNextStored is the rule (iOS's BbtEntry has the
// same); components.jsx BBTField applies it. Three layers, each guarded here:
//   1. the rule, against the shared case file test/fixtures/native-parity/bbt-field-cases.json;
//   2. every keystroke of a typed text replayed through bbtNextStored;
//   3. the real BBTField mounted in jsdom, typed into, its last save read back.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const CASES = require('./fixtures/native-parity/bbt-field-cases.json').cases;

after(closeEsbuildSockets);

const loadRule = () => import(pathToFileURL(path.join(__dirname, '../src/bbtEntry.js')).href);

test('bbt field: the shared case file matches what the PWA rule does', async () => {
  const { bbtFieldState } = await loadRule();
  assert.ok(CASES.length > 0);
  for (const c of CASES) {
    const { input, ...expected } = c;
    assert.deepEqual(bbtFieldState(input), expected, `input ${JSON.stringify(input)}`);
  }
  // Every outcome is exercised: cleared, saved, saved with a warning, and each reason for not saving.
  for (const k of ['bbtField.warning.incomplete', 'bbtField.warning.fahrenheit', 'bbtField.warning.tooLow']) {
    assert.ok(CASES.some(c => !c.saves && c.warnKey === k), `no unsaved case with ${k}`);
  }
  assert.ok(CASES.some(c => c.saves && c.value === null), 'no "cleared" case');
  assert.ok(CASES.some(c => c.saves && c.value !== null && c.warnKey), 'no "saved with a warning" case');
  // Whatever the field saves is inside sanitizeEntry's range (30 ≤ bbt ≤ 45).
  for (const c of CASES) if (c.saves && c.value !== null) assert.ok(c.value >= 30 && c.value <= 45, c.input);
});

test('bbt field: no typed text leaves a number she did not type', async () => {
  const { bbtNextStored } = await loadRule();
  const afterTyping = (typed, saved) => {
    let stored = saved, text = '';
    for (const ch of typed) { text += ch; stored = bbtNextStored(text, saved); }
    return stored;
  };
  for (const typed of ['364', '3', '36.', '36.4x', '36,', '25', '98.6', '450', '36..4', 'x']) {
    assert.equal(afterTyping(typed, 36.2), 36.2, `«${typed}» over a stored 36.2`);
    assert.equal(afterTyping(typed, null), null, `«${typed}» with nothing stored`);
  }
  for (const [typed, want] of [['36.45', 36.45], ['36,45', 36.45], ['36.4', 36.4], ['37', 37], ['34.9', 34.9]]) {
    assert.equal(afterTyping(typed, 36.2), want, `«${typed}»`);
  }
  // Deleting back from 36.45: «3» keeps the old value, not the 36 it passed on the way.
  let stored = 36.2;
  for (const text of ['36.45', '36.4', '36.', '36', '3']) stored = bbtNextStored(text, 36.2);
  assert.equal(stored, 36.2);
  assert.equal(bbtNextStored('', 36.2), null, 'clearing removes the value');
  // A Persian or Arabic keyboard: the same rule over her own digits and «٫».
  for (const typed of ['۳۶۴', '۳', '۳۶٫', '٣٦٫٤x', '۲۵']) assert.equal(afterTyping(typed, 36.2), 36.2, `«${typed}»`);
  for (const [typed, want] of [['۳۶٫۴۵', 36.45], ['٣٦٫٤٥', 36.45], ['۳۶,۴', 36.4]]) assert.equal(afterTyping(typed, 36.2), want, `«${typed}»`);
});

// ── The component ─────────────────────────────────────────────────────────────────────────────────

async function mountField(initial) {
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
    import { BBTField } from '../src/components.jsx';
    globalThis.__bbtProbe = { React, act, createRoot, BBTField };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, BBTField } = globalThis.__bbtProbe;

  // The day's stored bbt, as DayEditor/FastLog hold it: each onChange is a save, and the value comes back.
  const saves = [];
  let stored = initial;
  function Host() {
    const [v, setV] = React.useState(initial);
    return React.createElement(BBTField, { value: v, onChange: next => { saves.push(next); stored = next; setV(next); } });
  }
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Host)); });
  const input = document.querySelector('input.bbt-input');
  let typedNow = '';
  const setValue = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
  const typeText = async text => {
    for (let i = 1; i <= text.length; i++) {
      typedNow = text.slice(0, i);
      await act(async () => {
        setValue.call(input, typedNow);
        input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
    }
  };
  const clear = async () => {
    typedNow = '';
    await act(async () => { setValue.call(input, ''); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
  };
  const focus = async () => { await act(async () => { input.focus(); input.dispatchEvent(new dom.window.FocusEvent('focusin', { bubbles: true })); }); };
  const blur = async () => { await act(async () => { input.blur(); input.dispatchEvent(new dom.window.FocusEvent('focusout', { bubbles: true })); }); };
  return { root, act, input, saves, stored: () => stored, typeText, clear, focus, blur, text: () => document.body.textContent };
}

test('BBTField: a text it does not save keeps the value from before the edit, with a warning', async () => {
  for (const typed of ['364', '3', '36.', '36.4x', '25']) {
    const f = await mountField(36.2);
    await f.focus();
    await f.clear();
    await f.typeText(typed);
    await f.blur();
    assert.equal(f.stored(), 36.2, `«${typed}» left ${f.stored()} stored (saves: ${JSON.stringify(f.saves)})`);
    const warned = ['عدد ناقصه', 'فارنهایت', 'خیلی پایین'].some(w => f.text().includes(w));
    assert.ok(warned, `«${typed}»: no warning that it is not saved`);
    await f.act(async () => { f.root.unmount(); });
  }
});

test('BBTField: a complete number is saved as typed, and clearing still removes it', async () => {
  const f = await mountField(36.2);
  await f.focus();
  await f.clear();
  await f.typeText('36.45');
  await f.blur();
  assert.equal(f.stored(), 36.45);
  await f.focus();
  await f.clear();
  await f.blur();
  assert.equal(f.stored(), null, 'clearing the field should remove the value');
  await f.act(async () => { f.root.unmount(); });
});

test('BBTField: reads a Persian or Arabic keyboard, and is a text input so the browser hands it over', async () => {
  // A type="number" input reports ۳۶٫۴۵ as '' and never exposes it; the field must be type="text".
  for (const [typed, want] of [['۳۶٫۴۵', 36.45], ['٣٦٫٤٥', 36.45], ['۳۶,۴', 36.4]]) {
    const f = await mountField(36.2);
    assert.equal(f.input.type, 'text');
    assert.equal(f.input.inputMode, 'decimal');
    await f.focus();
    await f.clear();
    await f.typeText(typed);
    await f.blur();
    assert.equal(f.stored(), want, `«${typed}»`);
    assert.equal(f.input.value, typed, 'her text stays in her digits');
    await f.act(async () => { f.root.unmount(); });
  }
  const f = await mountField(36.2);
  await f.focus();
  await f.clear();
  await f.typeText('۳۶۴');
  await f.blur();
  assert.equal(f.stored(), 36.2, '«۳۶۴» keeps the old value');
  await f.act(async () => { f.root.unmount(); });
});

test('BBTField: mid-edit, putting the old value back does not overwrite what she is typing', async () => {
  const f = await mountField(36.2);
  await f.focus();
  await f.clear();
  await f.typeText('364');
  assert.equal(f.input.value, '364', 'the field must still show what she typed');
  await f.act(async () => { f.root.unmount(); });
});
