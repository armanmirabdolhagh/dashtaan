// Bidi isolation of Latin runs inside RTL text (src/bidi.js, 2026-12-21).
//
// The bug: at 360 px the Urdu EC guide's «(Levonorgestrel / Plan B / NorLevo)» wrapped and rendered as
// "(/ Levonorgestrel / Plan B" + "NorLevo)". The fix isolates each Latin run (FSI…PDI) at RENDER time;
// the source strings are never edited, so no review re-opens.
//
// What must stay true:
//   1. The Latin run, its slashes/spaces and its enclosing parentheses are ONE isolate.
//   2. Neutrals between Latin tokens stay inside that isolate (two isolates with a «—» between them
//      would swap places in an RTL line).
//   3. Text with no Latin letter, and every LTR locale, get the identical string back.
//   4. The data a guide or article carries (href, id, a tier's key and CSS colour) keeps its bytes, and the
//      content object is not mutated.
//   5. The real renderers use it: the opened Urdu EC guide and an Urdu wiki article carry the isolate.
//
// Negative controls (run 2026-12-21, each restored after): making isolateLatin return its input unchanged
// fails vectors 1, 2, 4 and 5; dropping the brackets step in runs() fails 1, 2, 4 and 5; removing
// `NOT_TEXT` from isolateLatinDeep fails 4 and 5; removing isolateLatinDeep from
// EmergencyContraceptionGuide fails 5, and so does removing it from Wiki.jsx's ArticleRow.
// Dropping 'color' from NOT_TEXT fails 4 (a self-check tier's CSS token would be wrapped).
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
const FSI = '\u2068', PDI = '\u2069';
const EC = '(Levonorgestrel / Plan B / NorLevo)';

async function load() {
  if (globalThis.__bidi) return globalThis.__bidi;
  const out = await esbuild.build({
    stdin: { contents: `import React, { act } from 'react'; import { createRoot } from 'react-dom/client';
      import * as bidi from '../src/bidi.js';
      import { Wiki } from '../src/tabs/Wiki.jsx';
      import { EmergencyContraceptionGuide } from '../src/components.jsx';
      import { registerContent } from '../src/content.jsx';
      import { CONTENT_UR } from '../src/content.ur.js';
      import { registerBundle } from '../src/i18n.js';
      import { setLocale } from '../src/format.js';
      globalThis.__bidi = { React, act, createRoot, bidi, Wiki, EmergencyContraceptionGuide, registerContent, CONTENT_UR, registerBundle, setLocale };`,
      resolveDir: ROOT + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const m = globalThis.__bidi;
  m.registerBundle('ur', JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'messages', 'ur.json'), 'utf8')));
  m.registerContent('ur', m.CONTENT_UR);
  return m;
}

test('1. «(Levonorgestrel / Plan B / NorLevo)» is isolated as ONE unit, parentheses and slashes included', async () => {
  const { bidi } = await load();
  for (const l of ['fa', 'ar', 'ur', 'ps', 'ur-PK']) {
    const out = bidi.isolateLatin(`لیوونورجیسٹریل ${EC} — ۱.۵ ملی گرام`, l);
    assert.equal(out, `لیوونورجیسٹریل ${FSI}${EC}${PDI} — ۱.۵ ملی گرام`, l);
  }
  assert.equal(bidi.isolateLatin('دمای پایه (BBT) را', 'fa'), `دمای پایه ${FSI}(BBT)${PDI} را`);
  // A bracket that opens in the RTL text is not pulled in.
  assert.equal(bidi.isolateLatin('(PCOS یا تخمدان)', 'fa'), `(${FSI}PCOS${PDI} یا تخمدان)`);
});

test('2. neutrals between Latin tokens stay inside the one isolate; RTL letters split runs', async () => {
  const { bidi } = await load();
  const src = 'Teede et al. 2023 — International Evidence-based PCOS Guideline (JCEM)';
  assert.equal(bidi.isolateLatin(src, 'ur'), FSI + src + PDI);
  assert.equal(bidi.isolateLatin('STRAW+10 و DSM-5 را', 'fa'), `${FSI}STRAW+10${PDI} و ${FSI}DSM-5${PDI} را`);
  // Sentence punctuation after the run stays in the RTL flow.
  assert.equal(bidi.isolateLatin('سندرم PCOS.', 'fa'), `سندرم ${FSI}PCOS${PDI}.`);
});

test('3. Persian-only text and every LTR locale get the identical string back', async () => {
  const { bidi } = await load();
  const faOnly = 'این متن فقط فارسی است، با ۱۲۳ و «گیومه».';
  for (const l of ['fa', 'ar', 'ur', 'ps']) assert.equal(bidi.isolateLatin(faOnly, l), faOnly, l);
  const mixed = `لیوونورجیسٹریل ${EC}`;
  for (const l of ['en', 'es', 'fr', 'hy', 'en-GB']) {
    assert.equal(bidi.isolateLatin(mixed, l), mixed, l);
    const obj = { a: mixed };
    assert.equal(bidi.isolateLatinDeep(obj, l), obj, `${l}: the same object`);
  }
  // Idempotent: a string that already carries an isolate is left alone.
  const once = bidi.isolateLatin(mixed, 'ur');
  assert.equal(bidi.isolateLatin(once, 'ur'), once);
});

test('4. isolateLatinDeep: links, ids, tier keys and colours keep their bytes, and the content object is not mutated', async () => {
  const { bidi } = await load();
  const article = { id: 'pcos', title: 'سندرم (PCOS)', items: [{ q: 'PCOS چیست؟', sources: [{ t: 'WHO — fact sheet', href: 'https://www.who.int/x' }] }] };
  const before = JSON.stringify(article);
  const shown = bidi.isolateLatinDeep(article, 'fa');
  assert.equal(JSON.stringify(article), before, 'the original is untouched');
  assert.equal(shown.id, 'pcos');
  assert.equal(shown.items[0].sources[0].href, 'https://www.who.int/x');
  assert.equal(shown.title, `سندرم ${FSI}(PCOS)${PDI}`);
  assert.equal(shown.items[0].sources[0].t, `${FSI}WHO — fact sheet${PDI}`);
  // A self-check tier: its key and its CSS colour token are data.
  const tier = bidi.isolateLatinDeep({ key: 'seeDoctor', color: 'var(--warning)', label: 'به پزشک (GP)' }, 'fa');
  assert.deepEqual(tier, { key: 'seeDoctor', color: 'var(--warning)', label: `به پزشک ${FSI}(GP)${PDI}` });
});

test('5. the real renderers: the opened Urdu EC guide and an Urdu wiki article draw the isolate', async () => {
  const m = await load();
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  m.setLocale('ur');
  try {
    let root = m.createRoot(document.getElementById('root'));
    await m.act(async () => { root.render(m.React.createElement(m.EmergencyContraceptionGuide)); });
    await m.act(async () => { document.querySelector('button').click(); });
    const ec = document.getElementById('root').textContent;
    assert.ok(ec.includes(FSI + EC + PDI), 'the EC guide isolates the levonorgestrel names');
    await m.act(async () => { root.unmount(); });

    root = m.createRoot(document.getElementById('root'));
    await m.act(async () => { root.render(m.React.createElement(m.Wiki, { isDecoy: false, initialArticleId: 'pcos' })); });
    for (let i = 0; i < 50 && !document.querySelector('.wiki-row.open .wiki-row-body'); i++) {
      await m.act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    const title = document.querySelector('.wiki-row.open .wiki-row-title');
    assert.ok(title, 'the article opened');
    assert.ok(title.textContent.includes(FSI + '(PCOS)' + PDI), `the article title isolates (PCOS): ${title.textContent}`);
    const link = document.querySelector('.wiki-row.open .wiki-sources a');
    assert.ok(link && !link.getAttribute('href').includes(FSI), 'source links keep their href bytes');
    await m.act(async () => { root.unmount(); });
  } finally {
    m.setLocale('fa');
  }
});
