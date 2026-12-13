// Guard: the app asks its own yes/no questions; native confirm() is banned like prompt()
// (2026-11-15, product decision). A system dialog is unstyled, ignores the app's language and theme,
// and on some phones names the site above the question.
//
// Negative controls (each verified to fail when applied):
//   - putting `if(!confirm(t('dataTab.wipe.confirm')))return;` back in DataTab.jsx  -> the source guard fails
//   - making askConfirm() resolve true when no host is mounted                       -> "no host" fails
//   - dropping the unmount cleanup's resolve(false) in ConfirmHost                    -> "unmount" hangs/fails

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

function srcFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return srcFiles(p);
    return /\.(js|jsx)$/.test(e.name) ? [p] : [];
  });
}

test('no source file calls the native confirm()', () => {
  const offenders = [];
  for (const file of srcFiles(path.join(__dirname, '..', 'src'))) {
    // Block comments (JSX ones included) blanked line-for-line, so line numbers stay true.
    const text = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '));
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/(^|[^\w.$])(window\.|globalThis\.)?confirm\s*\(/.test(code)) offenders.push(`${path.relative(process.cwd(), file)}:${i + 1}`);
    });
  }
  assert.deepEqual(offenders, [], 'use askConfirm() from src/ConfirmDialog.jsx');
});

let mods = null;
async function setup() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.confirm = () => { throw new Error('native confirm() was called'); };
  if (!mods) {
    const entry = `
      import React, { act } from 'react';
      import { createRoot } from 'react-dom/client';
      import { ConfirmHost, askConfirm } from '../src/ConfirmDialog.jsx';
      globalThis.__cd = { React, act, createRoot, ConfirmHost, askConfirm };
    `;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    mods = globalThis.__cd;
  }
  return { ...mods, root: mods.createRoot(document.getElementById('root')) };
}

const click = (act, el) => act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });

test('with no host mounted (locked app, a lone component) the answer is no', async () => {
  const { askConfirm } = await setup();
  assert.equal(await askConfirm('wipe?'), false);
});

test('the question renders in the app, and yes / no / Escape answer it', async () => {
  const { React, act, root, ConfirmHost, askConfirm } = await setup();
  await act(async () => { root.render(React.createElement(ConfirmHost)); });
  let p;
  await act(async () => { p = askConfirm('Delete 2025?'); });
  const dlg = document.querySelector('[role=alertdialog]');
  assert.ok(dlg, 'the dialog rendered');
  assert.equal(document.getElementById('confirm-dialog-text').textContent, 'Delete 2025?');
  await click(act, document.querySelector('.confirm-dialog-yes'));
  assert.equal(await p, true);
  assert.equal(document.querySelector('[role=alertdialog]'), null, 'and closed');

  await act(async () => { p = askConfirm('again?'); });
  await click(act, document.querySelector('.confirm-dialog-no'));
  assert.equal(await p, false);

  await act(async () => { p = askConfirm('escape?'); });
  await act(async () => {
    document.querySelector('.confirm-overlay .drawer').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(await p, false);
  await act(async () => { root.unmount(); });
});

test('the buttons can name the action and draw it as destructive, as Android\'s drawer does', async () => {
  const { React, act, root, ConfirmHost, askConfirm } = await setup();
  await act(async () => { root.render(React.createElement(ConfirmHost)); });
  let p;
  await act(async () => { p = askConfirm('Wipe?', { confirmLabel: 'Delete everything', cancelLabel: 'Never mind', danger: true }); });
  const yes = document.querySelector('.confirm-dialog-yes');
  assert.equal(yes.textContent.trim(), 'Delete everything');
  assert.ok(yes.classList.contains('btn-danger'));
  assert.equal(document.querySelector('.confirm-dialog-no').textContent.trim(), 'Never mind');
  await click(act, document.querySelector('.confirm-dialog-no'));
  assert.equal(await p, false);
  await act(async () => { root.unmount(); });
});

test('locking the app (the host unmounts) answers an open question with no', async () => {
  const { React, act, root, ConfirmHost, askConfirm } = await setup();
  await act(async () => { root.render(React.createElement(ConfirmHost)); });
  let p;
  await act(async () => { p = askConfirm('replace?'); });
  await act(async () => { root.unmount(); });
  assert.equal(await p, false);
  assert.equal(await askConfirm('after?'), false);
});
