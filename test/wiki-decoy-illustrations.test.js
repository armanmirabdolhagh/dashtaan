// The Wiki illustration layer is OFF under decoy mode (added 2026-09-12).
//
// WHY. The 2026-09-11/12 illustration work added ~2,100 lines of SVG to the wiki: labia variants,
// full clitoral anatomy, the hymenal ring, cervical-mucus texture, bleeding volume. `<Wiki/>` was
// rendered with no props at all — neither Wiki.jsx nor wikiIllustrations.jsx contained the string
// `isDecoy` — so under a decoy session, with someone else holding the phone, the app was two taps
// from a labelled anatomical diagram. On a screen that may be under observation a diagram is the
// loudest tell this app can produce, louder than any sentence beside it.
//
// This is the same call decision D2 made five days earlier when it shipped the PBAC staining
// anchors as TEXT rather than diagrams: "soaked-pad diagrams are a far louder tell than a number
// under this threat model."
//
// WHAT MUST STAY TRUE, and why each half needs its own vector:
//   1. Under decoy, no illustration renders. The obvious property.
//   2. Under decoy the ARTICLES still render. Blanking the tab would be its own tell — the same
//      "a blank-looking app is itself a tell" rule that keeps period data visible in displayDays.
//      A fix that hid the whole tab would satisfy (1) and be a worse bug.
//   3. NOT under decoy, illustrations DO render. Without this the feature could be dead for
//      everyone and these tests would still pass — the classic guard that can only ever succeed.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function renderWiki({ isDecoy }) {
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
    import { Wiki } from '../src/tabs/Wiki.jsx';
    globalThis.__probe = { React, act, createRoot, Wiki };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Wiki } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Wiki, { isDecoy })); });
  // The article data is a dynamic import (one chunk per locale), so the first paint is a loading
  // state. Flush microtasks until the rows exist rather than guessing at a timeout.
  for (let i = 0; i < 30 && !document.querySelector('.wiki-row-head'); i++) {
    await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  }
  const rows = [...document.querySelectorAll('.wiki-row')];
  assert.ok(rows.length > 0, 'the wiki article list never rendered — the harness is broken, not the gate');

  // Open the illustrated article. Rows carry no id attribute, so find it by position in the same
  // order the component renders them; the component's own `key` is the article id.
  const target = rows.find(r => r.querySelector('.wiki-row-head'));
  assert.ok(target, 'no expandable article row found');

  // Open each article in turn and tally what it renders. ONE AT A TIME because the list is an
  // accordion — `onToggle` sets `openId` to a single id, so clicking every row in a loop and then
  // counting would measure only the last one. (That is what the first draft of this test did, and
  // its control vector failed: zero illustrations, for a feature that was working fine.)
  //
  // Every row rather than a pinned index: which position the anatomy article sits at depends on
  // the group ordering, and hardcoding it would make this fail on a content reshuffle, which is
  // not a threat-model change.
  let illustrations = 0;
  let bodies = 0;
  let text = '';
  for (const row of rows) {
    const head = row.querySelector('.wiki-row-head');
    if (!head) continue;
    await act(async () => { head.click(); });
    illustrations += document.querySelectorAll('.wiki-illustration-wrap').length;
    bodies += document.querySelectorAll('.wiki-row-body').length;
    text += document.getElementById('root').textContent;
    await act(async () => { head.click(); }); // collapse again so the next row starts clean
  }

  const result = { articleCount: rows.length, bodies, illustrations, text };
  await act(async () => { root.unmount(); });
  return result;
}

test('NOT under decoy: the wiki renders its illustrations (the control that makes the rest mean something)', async () => {
  const r = await renderWiki({ isDecoy: false });
  assert.ok(r.articleCount > 0, 'articles must render');
  assert.ok(r.illustrations > 0,
    'at least one illustration must render for a normal user — if this is 0 the feature is dead ' +
    'for everyone and the decoy vectors below would pass for the wrong reason');
});

test('under decoy: no illustration renders anywhere in the wiki', async () => {
  const r = await renderWiki({ isDecoy: true });
  assert.equal(r.illustrations, 0,
    'an anatomical diagram on a screen someone else may be holding is the loudest tell this app ' +
    'can produce — the illustration layer must be entirely absent under decoy');
});

test('under decoy: the ARTICLES still render — hiding the tab would be its own tell', async () => {
  // The failure this guards against is an over-correction, and it is a real temptation: returning
  // null from Wiki under decoy passes the vector above and is a worse bug. A period tracker
  // containing a health encyclopedia is not itself incriminating; a tab that mysteriously empties
  // when a particular PIN is used is.
  const decoy = await renderWiki({ isDecoy: true });
  const normal = await renderWiki({ isDecoy: false });
  assert.equal(decoy.articleCount, normal.articleCount,
    'decoy mode must not change how many articles exist — only whether they are illustrated');
  assert.equal(decoy.bodies, normal.bodies, 'article bodies must still open under decoy');
  assert.ok(decoy.text.length > 1000,
    'the wiki must still be full of readable text under decoy, not an empty shell');
});

test('the gate sits at the single getWikiIllustration call site, so a new illustration cannot forget it', async () => {
  // Source-reading, deliberately: this is a claim about WHERE the check lives, and no rendered
  // assertion can make it. The point is structural — one call site means a future illustration is
  // decoy-aware by construction rather than by whoever adds it remembering. If someone adds a
  // second call site, this fails and they have to make the same decision consciously.
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Wiki.jsx'), 'utf8');
  const code = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const calls = [...code.matchAll(/getWikiIllustration\s*\(/g)];
  assert.equal(calls.length, 1,
    `getWikiIllustration must have exactly one call site (found ${calls.length}) — a second one is ` +
    'a second place to forget the decoy check');
  const line = code.split('\n').find(l => l.includes('getWikiIllustration('));
  assert.match(line, /isDecoy/,
    'the single call site must be gated on isDecoy on the same line, where it cannot drift apart');
});
