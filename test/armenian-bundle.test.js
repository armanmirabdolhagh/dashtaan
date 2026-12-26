// Armenian (hy, added 2026-12-23). The shared per-language guards list 'hy' too; this file holds what is
// particular to it: its app name must stay in Latin letters, its question marks sit inside words, and it
// is written by hand from the English text with no native review yet.
//
// Negative controls (run 2026-12-23, each made its vector fail, then was reverted): deleting
// pregnancyWarning.card.signs.bleeding from hy.json -> "every Persian key"; writing the app's name as
// «Դաշտան» in app.banner.persistWarning -> "the app's name". Run 2026-12-24: changing 72 to 71 hours in one wiki
// answer -> "keeps the English one's numbers"; removing the Armenian marks line from wikiSearch.js -> "wiki search";
// removing the hy import from Wiki.jsx -> "gets the Armenian articles".
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const PENDING = new Set(require('./pending-translation.cjs'));

after(closeEsbuildSockets);
const ROOT = path.join(__dirname, '..');
const HY = require('../src/messages/hy.json');
const persian = async () => (await import('../src/messages.fa.js')).MESSAGES_FA;
const placeholders = text => [...new Set(String(text).match(/\{\w+\}/g) || [])].sort();

function* strings(value) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') for (const v of Object.values(value)) yield* strings(v);
}
async function allArmenianText() {
  const modules = await Promise.all(['content.hy.js', 'wiki/wiki.hy.js', 'games/gamesContent.hy.js', 'breastCheck/breastGuide.hy.js', 'screening/screening.hy.js']
    .map(f => import(`../src/${f}`)));
  return [HY, ...modules.map(m => ({ ...m }))].flatMap(source => [...strings(source)]);
}

test('every Persian key has an Armenian value, and Armenian invents none', async () => {
  const fa = await persian();
  assert.deepEqual(Object.keys(fa).filter(k => !Object.hasOwn(HY, k) && !PENDING.has(k)), []);
  assert.deepEqual(Object.keys(HY).filter(k => !Object.hasOwn(fa, k)), []);
});

test('Armenian placeholders match the Persian ones exactly', async () => {
  const fa = await persian();
  const wrong = Object.keys(HY).filter(k => placeholders(HY[k]).join() !== placeholders(fa[k]).join());
  assert.deepEqual(wrong, []);
});

test('one form is right at every count: an Armenian noun stays singular after a number', async () => {
  const { t, registerBundle, setLocale, getLocale } = { ...await import('../src/i18n.js'), ...await import('../src/format.js') };
  const before = getLocale();
  try {
    registerBundle('hy', HY);
    setLocale('hy');
    assert.equal(t('calendar.headline.daysUntil', { count: 1 }), 'Մնաց 1 օր');
    assert.equal(t('calendar.headline.daysUntil', { count: 5 }), 'Մնաց 5 օր');
  } finally { setLocale(before); }
});

test('the app\'s name is never spelled in Armenian: «Դաշտան» there means menstruation', async () => {
  // The common noun is everywhere in the copy, in lower case or opening a sentence. As a NAME it would sit
  // where the English says «Dashtaan», so check those keys instead of banning the word.
  const en = require('../src/messages/en.json');
  const missing = Object.keys(HY).filter(k => /Dashtaan/.test(en[k]) && !/Dashtaan/.test(HY[k]));
  assert.deepEqual(missing, []);
});

test('Armenian text holds no Cyrillic, and Persian letters only in the «د» icon\'s name', async () => {
  const foreign = (await allArmenianText()).filter(s => /[\u0400-\u04FF]/.test(s) || (/[\u0600-\u06FF]/.test(s) && s !== HY['settings.launcherIcon.letterAria']));
  assert.deepEqual(foreign, []);
});

test('Armenian text does not mix look-alike Latin letters into Armenian words', async () => {
  const mixed = (await allArmenianText()).filter(s => /[a-z][\u0561-\u0587]|[\u0561-\u0587][a-z]/i.test(s));
  assert.deepEqual(mixed, []);
});

const wiki = async l => (await import(`../src/wiki/wiki.${l}.js`)).WIKI_ARTICLES;
const numbersIn = text => (text.replace(/(\d)[ ,\u00A0](?=\d{3}(?!\d))/g, '$1').replace(/(\d)[,.](?=\d)/g, '$1.').match(/\d+(?:\.\d+)?/g) || []).sort();
const lineText = line => line.map(run => run.t).join('');

test('every Armenian wiki answer keeps the English one\'s numbers, links, bold parts and sources', async () => {
  const [en, hy] = [await wiki('en'), await wiki('hy')];
  assert.deepEqual(hy.map(a => a.id), en.map(a => a.id));
  const wrong = [];
  en.forEach((article, i) => article.items.forEach((item, j) => {
    const mine = hy[i].items[j];
    if (JSON.stringify(mine.sources) !== JSON.stringify(item.sources)) wrong.push(`${article.id}#${j}: sources`);
    item.a.forEach((block, b) => block.lines.forEach((line, l) => {
      const own = mine.a[b].lines[l];
      const facts = x => JSON.stringify([numbersIn(lineText(x)), x.filter(r => r.b).length, x.flatMap(r => r.href || [])]);
      if (facts(own) !== facts(line)) wrong.push(`${article.id}#${j}.${b}.${l}: ${facts(line)} -> ${facts(own)}`);
    }));
  }));
  assert.deepEqual(wrong, []);
});

test('wiki search finds an Armenian question typed without its mark, which is written inside the word', async () => {
  const { buildSearchIndex, searchWiki, normalizeForSearch } = await import('../src/wiki/wikiSearch.js');
  assert.equal(normalizeForSearch('Նորմա՞լ է'), normalizeForSearch('նորմալ է'));
  const index = buildSearchIndex(await wiki('hy'));
  const first = query => searchWiki(index, query)[0].id;
  assert.equal(first('արյան հետքեր'), 'irregular-periods-spotting', 'the example the search box itself gives');
  assert.equal(first('էնդոմետրիոզ'), 'endometriosis');
  assert.equal(first('հղիության թեստ'), 'pregnancy-tests');
});

test('an Armenian reader gets the Armenian articles', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const out = await esbuild.build({
    stdin: { contents: `import React, { act } from 'react'; import { createRoot } from 'react-dom/client';
      import { Wiki } from '../src/tabs/Wiki.jsx'; import { registerBundle } from '../src/i18n.js'; import { setLocale } from '../src/format.js';
      globalThis.__hyWiki = { React, act, createRoot, Wiki, registerBundle, setLocale };`, resolveDir: path.join(ROOT, 'test'), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Wiki, registerBundle, setLocale } = globalThis.__hyWiki;
  registerBundle('hy', HY);
  setLocale('hy');
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Wiki, { isDecoy: false })); });
  for (let i = 0; i < 50 && !document.querySelector('.wiki-row'); i++) await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  const page = document.querySelector('.tab-content').textContent;
  await act(async () => { root.unmount(); });
  for (const article of await wiki('hy')) assert.ok(page.includes(article.title), article.id);
  assert.doesNotMatch(page, /[\u0600-\u06FF]/, 'no Persian heading is left');
});
