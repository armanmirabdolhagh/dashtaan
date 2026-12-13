// The Iranian help lines (src/crisisLines.js, 2026-11-15, a deliberate product decision): rendered as tel: links on
// the privacy page, and the Android twin carries the same numbers in the same order.
// Negative controls: deleting <CrisisLines/> from PrivacyPolicy fails the render vector; changing a
// number in CrisisLines.kt fails the parity vector.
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

test('Android carries the same help lines in the same order', async () => {
  const { CRISIS_LINES } = await import(path.join(ROOT, 'src', 'crisisLines.js'));
  const kt = fs.readFileSync(path.join(ROOT, 'android-native/app/src/main/java/com/dashtan/nativeapp/ui/CrisisLines.kt'), 'utf8');
  const native = [...kt.matchAll(/Line\("(\d+)", "([\w.]+)"\)/g)].map(m => ({ number: m[1], descKey: m[2] }));
  assert.deepEqual(native, CRISIS_LINES.map(l => ({ ...l })));
});

test('the privacy page lists each line as a tel: link', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const out = await esbuild.build({
    stdin: { contents: `import React, { act } from 'react'; import { createRoot } from 'react-dom/client';
      import { PrivacyPolicy } from '../src/components.jsx';
      globalThis.__cl = { React, act, createRoot, PrivacyPolicy };`, resolveDir: ROOT + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, PrivacyPolicy } = globalThis.__cl;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(PrivacyPolicy, { onClose: () => {} })); });
  const hrefs = [...document.querySelectorAll('.crisis-lines a')].map(a => a.getAttribute('href'));
  assert.deepEqual(hrefs, ['tel:123', 'tel:1480', 'tel:115', 'tel:110']);
  assert.ok(document.querySelector('.crisis-lines').textContent.includes('اورژانس اجتماعی'));
  await act(async () => { root.unmount(); });
});
