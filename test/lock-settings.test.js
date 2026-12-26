// Regression coverage for LockSettings after the 2026-08-30 design pass. The important behavioural
// change: the DECOY pin is now entered through the same masked <input type="password"> flow as the
// main pin, instead of a native cleartext prompt(). These tests prove the masked flow renders and
// that no prompt() is invoked. Same mounting technique as lock-screen.test.js / bbt-chart.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountLockSettings(props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  // Fail loudly if any code path still reaches for a native prompt() — the whole point of the change.
  let promptCalls = 0;
  dom.window.prompt = () => { promptCalls++; return null; };
  global.promptCalls = () => promptCalls;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { LockSettings } from '../src/LockSettings.jsx';
    globalThis.__probe = { React, act, createRoot, LockSettings };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, LockSettings } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(LockSettings, props)); });
  return { root, act };
}

const clickText = async (act, text) => {
  const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes(text));
  assert.ok(b, `button not found: ${text}`);
  await act(async () => { b.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
};

const noop = () => {};

test('LockSettings: disabled state shows the enable action, and enabling reveals two masked PIN inputs', async () => {
  await mountLockSettings({ lock: null, setLock: noop, ping: noop, isDecoy: false, onClose: noop });
  const { act } = globalThis.__probe;
  assert.equal(document.querySelectorAll('input[type=password]').length, 0, 'no PIN fields before enabling');
  await clickText(act, 'روشن کردن قفل');
  assert.equal(document.querySelectorAll('input[type=password]').length, 2, 'enable flow shows PIN + repeat, masked');
});

test('LockSettings: the decoy PIN uses masked inputs, not a native prompt()', async () => {
  await mountLockSettings({ lock: { enabled: true, hash: 'x', salt: 'y' }, setLock: noop, ping: noop, isDecoy: false, onClose: noop });
  const { act } = globalThis.__probe;
  // The distinct decoy card is present for an enabled lock.
  assert.ok(document.querySelector('.lock-card-decoy'), 'the decoy card renders when the lock is enabled');
  assert.ok(document.querySelector('.lock-status-icon.is-on'), 'the status icon reflects the enabled state');
  await clickText(act, 'گذاشتن رمز فریب');
  assert.equal(document.querySelectorAll('input[type=password]').length, 2, 'decoy flow shows two masked inputs');
  assert.equal(global.promptCalls(), 0, 'the decoy flow must never call the native prompt()');
});

test('LockSettings: renders nothing under decoy mode', async () => {
  await mountLockSettings({ lock: { enabled: true, hash: 'x', salt: 'y' }, setLock: noop, ping: noop, isDecoy: true, onClose: noop });
  assert.equal(document.getElementById('root').innerHTML, '', 'LockSettings is hidden entirely under decoy');
});

// --- 2026-09-24 ---------------------------------------------------------------------------------
const typeInto = async (act, input, value) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
};

test('LockSettings: a decoy PIN equal to the real PIN is refused; a different one is saved', async () => {
  // LockScreen checks the real hash first, so a decoy equal to the real PIN always opened the REAL
  // data — silently the opposite of what she set it up for. Negative control: removing the equality
  // check in setDecoy makes setLock receive a decoyHash for '1234' here.
  const { hashPin } = await import('../src/lib.js');
  const salt = 'fixedsalt';
  const lock = { enabled: true, hash: await hashPin('1234', salt), salt };
  const pings = [], saved = [];
  await mountLockSettings({ lock, setLock: l => saved.push(l), ping: m => pings.push(m), isDecoy: false, onClose: noop });
  const { act } = globalThis.__probe;
  await clickText(act, 'گذاشتن رمز فریب');
  const [d1, d2] = document.querySelectorAll('input[type=password]');
  await typeInto(act, d1, '1234'); await typeInto(act, d2, '1234');
  await act(async () => { await clickText(act, 'ذخیره'); await new Promise(r => setTimeout(r, 1500)); });
  assert.equal(saved.length, 0, 'a decoy identical to the real PIN must not be saved');
  assert.ok(pings.some(m => m.includes('رمز فریب باید با رمز اصلی فرق')), `she must be told why; pings: ${pings.join(' | ')}`);

  await typeInto(act, d1, '5678'); await typeInto(act, d2, '5678');
  await act(async () => { await clickText(act, 'ذخیره'); await new Promise(r => setTimeout(r, 2500)); });
  assert.equal(saved.length, 1, 'a different decoy PIN is saved');
  assert.ok(saved[0].decoyHash && saved[0].hash === lock.hash, 'as a decoy, leaving the real PIN untouched');
});

test('LockSettings: Persian and Arabic-Indic digits are converted, not dropped', async () => {
  // `\D` treats ۱۲۳۴ as non-digits, so a Persian-numeral keyboard produced an empty PIN field.
  // Negative control: the pre-fix onlyDigits leaves this field empty.
  await mountLockSettings({ lock: null, setLock: noop, ping: noop, isDecoy: false, onClose: noop });
  const { act } = globalThis.__probe;
  await clickText(act, 'روشن کردن قفل');
  const [p1, p2] = document.querySelectorAll('input[type=password]');
  await typeInto(act, p1, '۱۲۳۴');
  await typeInto(act, p2, '١٢٣٤');
  assert.equal(p1.value, '1234');
  assert.equal(p2.value, '1234', 'Arabic-Indic too — both hash to the same PIN');
});

test('LockSettings: while a PIN is hashing the save button is disabled, so a second tap cannot save twice', async () => {
  // PBKDF2 at 600k iterations takes seconds on a low-end phone and the screen did not change, so a
  // second tap ran a second hash and a second setLock. Negative control: dropping `guarded(...)`
  // from the decoy save button makes setLock run twice here.
  const { hashPin } = await import('../src/lib.js');
  const lock = { enabled: true, hash: await hashPin('1234', 's'), salt: 's' };
  const saved = [];
  await mountLockSettings({ lock, setLock: l => saved.push(l), ping: noop, isDecoy: false, onClose: noop });
  const { act } = globalThis.__probe;
  await clickText(act, 'گذاشتن رمز فریب');
  const [d1, d2] = document.querySelectorAll('input[type=password]');
  await typeInto(act, d1, '5678'); await typeInto(act, d2, '5678');
  const save = [...document.querySelectorAll('button')].find(b => b.textContent.includes('ذخیره'));
  await act(async () => { save.click(); });
  assert.equal(save.disabled, true, 'disabled as soon as hashing starts');
  await act(async () => { save.click(); await new Promise(r => setTimeout(r, 4000)); });
  assert.equal(saved.length, 1, 'exactly one save for two taps');
});
