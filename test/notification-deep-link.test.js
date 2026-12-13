// The backup-reminder notification's route into the app (rewritten 2026-09-12).
//
// The original shipped three faults in one commit, and its own test — which asserted that
// feed.js's item carried an `action` field — could not see any of them, because none of them were
// in feed.js. A unit test of a function cannot detect what the function is wired to.
//
//   1. client.navigate() on an ALREADY-OPEN tab is a full page RELOAD. Two separate costs:
//      threat model (AGENTS.md: "no sudden visible state jumps — avoid full-page reloads"; an app
//      that reloads and jumps tabs by itself in front of whoever is holding the phone is the tell
//      that rule exists for) and data (a reload drops whatever DayEditor's 600 ms debounced
//      note-save has not flushed — the note-loss bug fixed on 2026-08-22, arriving by another door).
//   2. replaceState(state, '') takes no URL argument, so the query stayed in location.search for
//      the life of the tab and every reload re-fired the deep link.
//   3. setTab() took the raw query value, and every render guard in App.jsx is a `tab==='…'`
//      equality test, so an unknown id rendered nothing at all.
//
// SOURCE-READING, deliberately. A service worker cannot be mounted from node — there is no
// ServiceWorkerGlobalScope, no clients.matchAll — and the claims here are about which API is
// called and which is not. "navigate() is never called" is exactly the kind of claim a rendered
// test cannot make: the absence looks identical to a passing test. The behavioural half (the URL
// really is stripped, an unknown tab really does not blank the app) lives in ui-smoke.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const strip = src => src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

const SW = strip(read('sw.js'));
const APP = strip(read('App.jsx'));

test('sw.js never calls client.navigate() — the full-page-reload path is gone', () => {
  // Negative control: restoring `client.navigate('/?tab=data&row=backup')` fails this.
  assert.doesNotMatch(SW, /\.navigate\s*\(/,
    'client.navigate() reloads an open tab. Route with postMessage instead — a reload is both a ' +
    'coercion tell and a dropped note-save.');
});

test('sw.js posts the route to an already-open client instead', () => {
  assert.match(SW, /postMessage\s*\(\s*\{[^}]*type:\s*['"]dashtan-navigate['"]/,
    'the open-tab path must hand the route to the page as a message, tagged so App.jsx can ' +
    'recognise it among any other message traffic');
});

test('App.jsx listens for that message and routes in React', () => {
  assert.match(APP, /['"]dashtan-navigate['"]/,
    'App.jsx must handle the message sw.js sends — a message nothing listens for is a dead button, ' +
    'which is worse than the reload it replaced');
  assert.match(APP, /navigator\.serviceWorker\.addEventListener\s*\(\s*['"]message['"]/,
    'the listener has to be on the serviceWorker container, where the message actually arrives');
  assert.match(APP, /removeEventListener\s*\(\s*['"]message['"]/,
    'and it must be torn down — ui-smoke mounts and unmounts App repeatedly, and a listener that ' +
    'outlives its component is the leak class this repo has already spent a session on');
});

test('the message tab id is validated before it reaches setTab', () => {
  // A message is LESS trustworthy than the query string, not more — anything holding a handle to
  // this client can post one. It cannot write data (the handler only routes), but an unvalidated
  // id would still blank the screen, so it gets the same check by a deliberately separate path.
  const handler = APP.slice(APP.indexOf("'dashtan-navigate'"), APP.indexOf("'dashtan-navigate'") + 600);
  assert.match(handler, /KNOWN_TAB_IDS\.includes/,
    'the message handler must check the tab id against KNOWN_TAB_IDS before routing');
});

test('the URL deep link is validated and then STRIPPED', () => {
  assert.match(APP, /KNOWN_TAB_IDS\.includes\(\s*rawTab\s*\)/,
    'the ?tab= value must be validated — an unknown id renders no tab at all, a blank screen');
  assert.match(APP, /replaceState\([^)]*window\.location\.pathname/,
    'replaceState must be given a URL (location.pathname) or the query survives and every reload ' +
    're-opens the deep-linked tab for the life of the app');
});

test('KNOWN_TAB_IDS is built from the engine lists, not hand-written', () => {
  // A hand-written literal drifts from what App.jsx actually renders the moment a tab is added,
  // and the failure is silent: the new tab simply cannot be deep-linked. Building it from the
  // engine's own two lists means the pinned tabs and the optional pool can never disagree with it.
  const m = APP.match(/const KNOWN_TAB_IDS\s*=\s*\[([^\]]*)\]/);
  assert.ok(m, 'KNOWN_TAB_IDS must exist — if it was renamed, update this guard with it');
  assert.match(m[1], /\.\.\.PINNED_TAB_IDS/, 'must spread the engine\'s pinned-tab list');
  assert.match(m[1], /\.\.\.OPTIONAL_TAB_IDS/, 'must spread the engine\'s optional-tab pool');
  for (const headerTab of ['settings', 'notifications', 'doctor', 'tests']) {
    assert.match(m[1], new RegExp(`['"]${headerTab}['"]`),
      `${headerTab} is reached from a header icon or sub-page and has no nav button, so it is not ` +
      'in either engine list and has to be named explicitly or it becomes undeep-linkable');
  }
});

test('the route sw.js sends is one App.jsx can actually serve', () => {
  // The dead-deep-link check: sw.js naming a tab App.jsx cannot render would focus the app and
  // then show nothing, which is the same blank screen the validation above exists to prevent —
  // just reached from the other end. Pins the two halves of the contract against each other.
  const m = SW.match(/deepLink\s*=\s*[^;]*\{\s*tab:\s*['"]([a-z]+)['"]\s*,\s*row:\s*['"]([a-z]+)['"]/);
  assert.ok(m, 'sw.js must declare its deep link as an explicit {tab, row} — if that shape changed, update this guard');
  const [, tab, row] = m;
  const known = APP.match(/const KNOWN_TAB_IDS\s*=\s*\[([^\]]*)\]/)[1];
  const pinned = strip(read('engine.js')).match(/const PINNED_TAB_IDS\s*=\s*\[([^\]]*)\]/)[1];
  assert.ok(new RegExp(`['"]${tab}['"]`).test(known) || new RegExp(`['"]${tab}['"]`).test(pinned),
    `sw.js routes to tab '${tab}', which App.jsx cannot render — a deep link to nowhere`);
  assert.match(APP, new RegExp(`setPendingDataRow`),
    `the row ('${row}') has to reach a consumer; App.jsx must still hand it to setPendingDataRow`);
});
