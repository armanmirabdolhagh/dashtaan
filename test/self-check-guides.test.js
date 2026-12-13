// Regression coverage for DischargeSelfCheck / PainSelfCheck / BleedSelfCheck — added 2026-08-24
// alongside the i18n migration of their renderer chrome. Only the collapsed trigger, panel title, shared close aria-label, and
// intro sentence are in scope here — the tier CONTENT itself (DISCHARGE_SELF_CHECK/PAIN_SELF_CHECK/
// BLEED_SELF_CHECK) stays in content.jsx per §4C and is exercised, not asserted on, by these
// vectors. No dedicated test existed for any of the three before this pass. Same mounting
// technique as lock-screen.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let mountCount = 0;
async function mountSelfCheck(componentName) {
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
    // A data: URL import is cached by content (and esbuild strips comments), so this statement is
    // what makes a second mount of the same component re-run instead of reusing the last __probe.
    globalThis.__mountNonce = ${++mountCount};
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Component } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Component)); });
  return { root, act };
}

const CASES = [
  {
    component: 'DischargeSelfCheck',
    trigger: 'خودبررسی ترشحات — نگران باشم؟',
    title: 'راهنمای خودبررسی ترشحات',
    introSubstring: 'تشخیص نمی‌ده؛ کمک می‌کنه بدونی',
  },
  {
    component: 'PainSelfCheck',
    trigger: 'شدت درد — نگران باشم؟',
    title: 'راهنمای شدت درد پریود',
    introSubstring: 'کجای طیفِ طبیعی تا نیازمند بررسیه',
  },
  {
    component: 'BleedSelfCheck',
    trigger: 'رنگ و مقدار خونریزی — نگران باشم؟',
    title: 'راهنمای رنگ و مقدار خونریزی',
    introSubstring: 'طبیعیه یا بهتره با پزشک',
  },
];

for (const { component, trigger, title, introSubstring } of CASES) {
  test(`${component}: collapsed by default, shows the trigger label`, async () => {
    const { root, act } = await mountSelfCheck(component);
    const trigBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes(trigger));
    assert.ok(trigBtn, 'trigger label should render collapsed');
    // 2026-11-18: a closed card is the drawn «i» mark (SheetHint's «!» style), its label and
    // the day rows' down chevron — not the typed «ⓘ … +».
    assert.ok(trigBtn.querySelector('.collapsed-card-mark'), 'the collapsed row starts with the drawn «i» mark');
    assert.equal(trigBtn.querySelectorAll('svg').length, 2, 'the «i» mark and the chevron icon');
    assert.equal(trigBtn.getAttribute('aria-expanded'), 'false', 'the collapsed row reports itself as closed');
    assert.equal(/[ⓘ+]/.test(trigBtn.textContent), false, 'no ⓘ or + glyph left in the collapsed row');
    assert.equal(document.querySelector('.editor-section-title'), null, 'panel title element should not render while collapsed');
    await act(async () => { root.unmount(); });
  });

  test(`${component}: expands on tap to show the title, intro, tiers, and a shared close button`, async () => {
    const { root, act } = await mountSelfCheck(component);
    const trigBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes(trigger));
    await act(async () => { trigBtn.click(); });
    const titleEl = document.querySelector('.editor-section-title');
    assert.ok(titleEl, 'panel title element should render once expanded');
    assert.equal(titleEl.textContent, title, 'panel title text should match exactly');
    assert.ok(document.body.textContent.includes(introSubstring), 'intro sentence should render');
    const closeBtn = document.querySelector('button[aria-label="بستن راهنما"]');
    assert.ok(closeBtn, 'close button should carry the shared aria-label');
    await act(async () => { closeBtn.click(); });
    assert.equal(document.querySelector('.editor-section-title'), null, 'panel should collapse again after close');
    await act(async () => { root.unmount(); });
  });
}

// 2026-09-26: the open card closes from its whole header row, not only from the 18px ×.
// Clicks the TITLE text — if the title ever moves back out of the close control, this fails.
// Negative control: tapping the card's body must NOT close it (the body is content she is reading).
for (const { component, trigger, title } of CASES) {
  test(`${component}: tapping the title in the header closes the card; tapping the body does not`, async () => {
    const { root, act } = await mountSelfCheck(component);
    const trigBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes(trigger));
    await act(async () => { trigBtn.click(); });
    const bodyEl = document.querySelector('.explain-card-head').nextElementSibling;
    assert.ok(bodyEl, 'fixture guard: the card has body content under its header');
    await act(async () => { bodyEl.click(); });
    assert.ok(document.querySelector('.explain-card-head'), 'a tap on the body must leave the card open');
    const titleEl = document.querySelector('.explain-card-head .editor-section-title');
    assert.equal(titleEl.textContent, title);
    await act(async () => { titleEl.click(); });
    assert.equal(document.querySelector('.editor-section-title'), null, 'tapping the header title must close the card');
    await act(async () => { root.unmount(); });
  });
}

test('every explanation card uses the shared header: no stand-alone × close button is left behind', () => {
  // Source guard for the six cards converted to ExplainCardHead. Anchored on the old shape (a
  // setOpen(false) button whose only content is ×), which is what a new card copied from an old one
  // would reintroduce.
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/components.jsx'), 'utf8');
  assert.ok(src.includes('function ExplainCardHead('), 'fixture guard: the shared header exists');
  assert.equal(/setOpen\(false\)\}[^>]*>×<\/button>/.test(src), false,
    'an explanation card closes only from a bare × again — use <ExplainCardHead> so the whole header closes it');
});

test('closed fold-away cards share CollapsedCardRow: no hand-rolled «+» toggle row is left behind', () => {
  // Anchored on the old shape (a setOpen(true) button ending in an aria-hidden «+»), which a card
  // copied from an old one would reintroduce.
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/components.jsx'), 'utf8');
  assert.ok(src.includes('function CollapsedCardRow('), 'fixture guard: the shared collapsed row exists');
  assert.equal(/<span aria-hidden="true">\+<\/span>/.test(src), false,
    'a closed card is back to a bare «+» — use <CollapsedCardRow> so it shows the down chevron');
  assert.equal(src.includes('ⓘ'), false, 'a card label carries a hand-typed ⓘ again');
});

test('in the day sheet a closed card is drawn as the hint line: no box, the hint text size', () => {
  // 2026-11-19: «no box, no bigger text» — the same as the «!» hint line above it. jsdom
  // loads no CSS, so this reads the rule.
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/index.css'), 'utf8');
  const rule = (css.match(/\.day-row-panel \.collapsed-card-row\{([^}]*)\}/) || [])[1];
  assert.ok(rule, 'fixture guard: the day-sheet rule for the closed card exists');
  for (const decl of ['background:none', 'border:0', 'font-size:var(--fs-xs)', 'padding-inline:var(--hint-inset-start,0px) var(--hint-inset-end,0px)'])
    assert.ok(rule.includes(decl), `the day-sheet closed card is missing «${decl}», which the hint line has`);
  const hint = (css.match(/\.sheet-hint\{([^}]*)\}/) || [])[1];
  assert.ok(hint && hint.includes('font-size:var(--fs-xs)'), 'fixture guard: the hint line is the size this copies');
});
