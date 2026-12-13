// Regression coverage for DischargeCharacterCard — added 2026-09-07 after a report that the
// discharge appearance («ظاهر ترشحات») and odour («بوی ترشحات») rows "are not clickable".
//
// They were clickable, and every tap saved. The buttons carried `seg-btn`/`active`, two class
// names index.css defines NOWHERE, while the stylesheet's selected state for a
// `.seg-toggle.seg-grid` button is `.on` — so a tap wrote correctly and changed nothing on
// screen, which is indistinguishable from a dead control.
//
// That is why V1 reads index.css rather than asserting `className === 'on'`: pinning the literal
// name would guard the fix and not the property, and the property here spans two files — the
// class the JSX emits has to be one the stylesheet actually styles. jsdom does no layout and
// never loads index.css, so a render-only assertion cannot see this class of bug at all (same
// reasoning as notif-page-stacking.test.js).
//
// Mounting technique: pain-card.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountCard(props) {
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
    import { DischargeCharacterCard } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, DischargeCharacterCard };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, DischargeCharacterCard } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(DischargeCharacterCard, props)); });
  return { root, act };
}

const groupButtons = ariaLabel =>
  [...document.querySelector(`[aria-label="${ariaLabel}"]`).querySelectorAll('button')];

// V1 — the selected button's class must be one index.css actually styles for these rows.
test('DischargeCharacterCard: the selected option carries a class index.css styles', async () => {
  const { root, act } = await mountCard({
    iso: '2026-09-07',
    value: { consistency: 'thin_gray', odor: 'fishy' },
    onLog: () => {},
  });

  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
  for (const aria of ['ظاهر ترشحات', 'بوی ترشحات']) {
    const selected = groupButtons(aria).find(b => b.getAttribute('aria-pressed') === 'true');
    assert.ok(selected, `${aria}: a selected button should render`);
    // Since 2026-10-13 the rows are glyph pickers (.glyph-row/.glyph-btn); the selected state is
    // whatever class the selected button has BEYOND its base class, and index.css must style it.
    const classes = [...selected.classList].filter(c => c !== 'glyph-btn');
    assert.ok(classes.length, `${aria}: the selected button carries no state class — nothing can style it`);
    const styled = classes.some(c => new RegExp(`\\.glyph-btn\\.${c}\\b[^{]*\\{`).test(css));
    assert.ok(styled, `${aria}: selected class "${classes.join(' ')}" has no .glyph-btn rule in index.css`);
  }
  await act(async () => { root.unmount(); });
});

// V2 — the unselected buttons must NOT carry it, or every option reads as selected.
test('DischargeCharacterCard: only the selected option is marked', async () => {
  const { root, act } = await mountCard({
    iso: '2026-09-07', value: { consistency: 'normal' }, onLog: () => {},
  });
  const pressed = groupButtons('ظاهر ترشحات').filter(b => b.getAttribute('aria-pressed') === 'true');
  assert.equal(pressed.length, 1, 'exactly one appearance option should be marked selected');
  const unmarked = groupButtons('بوی ترشحات').every(b => [...b.classList].every(c => c === 'glyph-btn'));
  assert.ok(unmarked, 'with no odour logged, no odour option should carry a selected class');
  await act(async () => { root.unmount(); });
});

// V3 — the write itself: tap sets, tap-again clears, and the two rows stay independent.
test('DischargeCharacterCard: tapping sets the field, tapping again clears it', async () => {
  let logged = null;
  const onLog = (iso, patch) => { logged = patch; };

  const { root, act } = await mountCard({ iso: '2026-09-07', value: null, onLog });
  await act(async () => { groupButtons('بوی ترشحات')[0].click(); });
  assert.equal(logged.discharge.odor, 'fishy', 'tapping an odour option should log it');
  await act(async () => { root.unmount(); });

  // Tap-again-to-clear, and the other row survives it (they are independent fields).
  const { root: r2, act: a2 } = await mountCard({
    iso: '2026-09-07', value: { consistency: 'normal', odor: 'fishy' }, onLog,
  });
  await a2(async () => { groupButtons('بوی ترشحات')[0].click(); });
  assert.equal(logged.discharge.odor, undefined, 'tapping the selected odour again should clear it');
  assert.equal(logged.discharge.consistency, 'normal', 'clearing odour must not disturb consistency');
  await a2(async () => { r2.unmount(); });
});
