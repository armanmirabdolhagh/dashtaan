// Care page (2026-10-12; children, nature and women 2026-10-13): which organisations each locale lists,
// in which group, and that every link is a safe outbound link. Persian lists Iranian organisations;
// every other locale the international set.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

const ROOT = path.join(__dirname, '..');
const IRAN = { atena: 'women', vafa: 'animals', rasa: 'animals', mahak: 'children', komak: 'children', cheetah: 'nature' };
const INTERNATIONAL = {
  wap: 'animals', ifaw: 'animals', humaneworld: 'animals', soidog: 'animals',
  unicef: 'children', sos: 'children', tnc: 'nature', rainforest: 'nature', ocean: 'nature',
  unwomen: 'women', w4w: 'women', malala: 'women',
};
const LOCALES = { fa: IRAN, ar: INTERNATIONAL, ur: INTERNATIONAL, ps: INTERNATIONAL, en: INTERNATIONAL, es: INTERNATIONAL, fr: INTERNATIONAL, hy: INTERNATIONAL };

const content = fs.readFileSync(path.join(ROOT, 'src/games/gamesContent.jsx'), 'utf8');
const linksBlock = content.match(/const ORG_LINKS = \{([\s\S]*?)\n\};/)[1];
const LINKS = Object.fromEntries([...linksBlock.matchAll(/^ {2}(\w+): \{ instagram: (null|'[\w.]+'), donate: '([^']+)' \},$/gm)]
  .map(m => [m[1], { instagram: m[2] === 'null' ? null : m[2].slice(1, -1), donate: m[3] }]));

test('each locale lists its organisations in the right groups, every one with a link', () => {
  for (const [loc, expected] of Object.entries(LOCALES)) {
    const src = fs.readFileSync(path.join(ROOT, `src/games/gamesContent.${loc}.js`), 'utf8');
    const block = src.match(/CARE_ORGS: \[([\s\S]*?)\n {2}\]/)[1];
    const rows = Object.fromEntries([...block.matchAll(/id: '(\w+)', group: '(\w+)'/g)].map(m => [m[1], m[2]]));
    assert.deepEqual(rows, expected, `${loc} lists the wrong organisations or groups`);
    for (const id of Object.keys(rows)) assert.ok(LINKS[id], `${loc}: ${id} has no ORG_LINKS entry`);
  }
  assert.deepEqual(Object.keys(LINKS).sort(), [...Object.keys(IRAN), ...Object.keys(INTERNATIONAL)].sort(), 'no orphaned links');
});

test('every donation page is https, and lives on the organisation\'s own domain', () => {
  const OWN_DOMAIN = {
    vafa: 'vafashelter.com', rasa: 'rasaanimalshelter.com', mahak: 'mahak-charity.org', komak: 'komakchild.org',
    cheetah: 'wildlife.ir', wap: 'worldanimalprotection.org', ifaw: 'ifaw.org', humaneworld: 'humaneworld.org',
    soidog: 'soidog.org', unicef: 'unicef.org', sos: 'sos-childrensvillages.org', tnc: 'nature.org',
    rainforest: 'rainforesttrust.org', ocean: 'oceanconservancy.org', atena: 'atena-ngo.com',
    unwomen: 'unwomen.org', w4w: 'womenforwomen.org', malala: 'malala.org',
  };
  for (const [id, { donate }] of Object.entries(LINKS)) {
    const url = new URL(donate);
    assert.equal(url.protocol, 'https:', id);
    assert.ok(url.hostname === OWN_DOMAIN[id] || url.hostname.endsWith('.' + OWN_DOMAIN[id]), `${id}: ${url.hostname} is not ${OWN_DOMAIN[id]}`);
  }
});

test('CarePage: one list in group order, a donate link on every card, Instagram only where verified', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const out = await esbuild.build({
    stdin: { contents: `
      import React from 'react'; import { act } from 'react';
      import { createRoot } from 'react-dom/client';
      import { CarePage } from '../src/games/CarePage.jsx';
      globalThis.__probe = { React, act, createRoot, CarePage };`, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, CarePage } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(CarePage)); });

  // Persian is the default locale: the Iranian set, in animals → women → nature → children order,
  // with no group headings.
  assert.equal(document.querySelector('h3, .care-group-title'), null, 'no group headings');
  const cards = [...document.querySelectorAll('.care-card')];
  assert.deepEqual(cards.map(card => card.querySelector('.care-name').textContent), [
    'پناهگاه حیوانات وفا', 'پناهگاه حیوانات رسا', 'مؤسسهٔ خیریهٔ آتنا', 'انجمن یوزپلنگ ایرانی',
    'مؤسسهٔ خیریهٔ محک', 'مؤسسهٔ حمایت از کودکان بی‌پناه «کمک»',
  ]);
  assert.equal(cards.length, Object.keys(IRAN).length);
  for (const card of cards) {
    const donate = card.querySelector('.care-donate');
    assert.equal(donate.textContent, 'کمک مالی');
    assert.match(donate.getAttribute('href'), /^https:\/\//);
    for (const link of card.querySelectorAll('a')) {
      assert.equal(link.getAttribute('target'), '_blank');
      assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
    }
  }
  const byName = name => cards.find(card => card.querySelector('.care-name').textContent === name);
  assert.equal(byName('مؤسسهٔ خیریهٔ محک').querySelector('.care-donate').getAttribute('href'), 'https://mahak-charity.org/online-payment/');
  assert.equal(byName('مؤسسهٔ خیریهٔ محک').querySelector('.care-handle').getAttribute('href'), 'https://www.instagram.com/mahakcharity/');
  assert.equal(byName('مؤسسهٔ حمایت از کودکان بی‌پناه «کمک»').querySelector('.care-handle'), null, 'no unverified Instagram link');
  await act(async () => { root.unmount(); });
});
