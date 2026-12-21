// Narengi, the Calendar header character (2026-09-30; redrawn 2026-11-23). Rules: src/narengi.js;
// which drawing is which: src/character/looks.js; drawing and reactions: src/NarengiMascot.jsx;
// motion: index.css (.nr-*). The art build has its own guard: test/character-art.test.js.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);
const load = () => import('../src/narengi.js');
const TODAY = '2026-10-10';
const back = n => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const logged = (...ago) => Object.fromEntries(ago.map(n => [back(n), { bbt: 36.5 }]));
const at = (days, hour = 12) => ({ days, today: TODAY, hour });
const HISTORY = logged(1); // an earlier logged day, so today is not her first

test('clock and today\'s entry: night > rest > logged > nudge', async () => {
  const { narengiState } = await load();
  assert.equal(narengiState(at({})), 'nudge');
  assert.equal(narengiState(at({ ...HISTORY, [TODAY]: { flow: 'medium' } })), 'rest');
  assert.equal(narengiState(at({ ...HISTORY, [TODAY]: { bbt: 36.6 } })), 'logged');
  assert.equal(narengiState(at({ [TODAY]: { flow: 'heavy' } }, 23)), 'night');
  assert.equal(narengiState(at({}, 5)), 'night');
  assert.equal(narengiState(at({}, 6)), 'morning');  // boundary: night ends at 06:00
  assert.equal(narengiState(at({}, 21)), 'evening'); // boundary: night starts at 22:00
  assert.equal(narengiState(at({}, 22)), 'night');
});

test('waiting to be logged follows the time of day: morning, then nudge, then evening', async () => {
  const { narengiState } = await load();
  assert.equal(narengiState(at({}, 10)), 'morning');
  assert.equal(narengiState(at({}, 11)), 'nudge');   // boundary: morning ends at 11:00
  assert.equal(narengiState(at({}, 17)), 'nudge');
  assert.equal(narengiState(at({}, 18)), 'evening'); // boundary: evening starts at 18:00
  // Only the WAITING state splits: once she has logged, the hour no longer picks the look.
  assert.equal(narengiState(at({ ...HISTORY, [TODAY]: { bbt: 36.6 } }, 8)), 'logged');
  assert.equal(narengiState(at({ ...HISTORY, [TODAY]: { bbt: 36.6 } }, 19)), 'logged');
  assert.equal(narengiState(at(logged(10), 8)), 'welcomeBack', 'a welcome outranks the time of day');
});

test('a hard day she logged gets comfort, not a cheer', async () => {
  const { narengiState } = await load();
  const today = entry => narengiState(at({ ...HISTORY, [TODAY]: entry }));
  for (const entry of [
    { pain: { severity: 1 } }, { pain: { location: 'lower_back' } },
    { energy: 1 }, { energy: 2 },
    { disturbances: ['poor_sleep'] }, { disturbances: ['illness'] }, { disturbances: ['stress'] },
    { symptoms: ['cramps'] }, { pmsSymptoms: ['anxiety'] }, { postSymptoms: ['pp_headache'] },
    { sympLevels: { fatigue: 2 } }, { bbt: 36.6, symptoms: ['acne', 'headache'] },
  ]) assert.equal(today(entry), 'comfort', JSON.stringify(entry));
  for (const entry of [
    { energy: 3 }, { symptoms: ['acne'] }, { symptoms: ['food_craving'] }, { disturbances: ['travel'] },
    { symptoms: ['some_future_symptom'] }, // allowlist: unknown ids are an ordinary logged day
  ]) assert.equal(today(entry), 'logged', JSON.stringify(entry));
  assert.equal(today({ flow: 'heavy', symptoms: ['cramps'] }), 'rest', 'a period day stays rest');
  assert.equal(narengiState(at({ [TODAY]: { symptoms: ['cramps'] } }, 23)), 'night');
});

test('good energy (4-5) is a little brighter; a hard signal the same day wins', async () => {
  const { narengiState } = await load();
  const today = entry => narengiState(at({ ...HISTORY, [TODAY]: entry }));
  assert.equal(today({ energy: 4 }), 'bright');
  assert.equal(today({ energy: 5 }), 'bright');
  assert.equal(today({ energy: 3 }), 'logged');
  assert.equal(today({ energy: 5, symptoms: ['headache'] }), 'comfort');
});

test('her very first logged day says hello, once', async () => {
  const { narengiState } = await load();
  assert.equal(narengiState(at({ [TODAY]: { bbt: 36.6 } })), 'firstDay');
  assert.equal(narengiState(at({ [TODAY]: { energy: 5 } })), 'firstDay', 'hello outranks bright');
  assert.equal(narengiState(at({ [TODAY]: { symptoms: ['cramps'] } })), 'comfort', 'comfort outranks hello');
  assert.equal(narengiState(at({ [TODAY]: { flow: 'medium' } })), 'rest');
  assert.equal(narengiState(at({ ...HISTORY, [TODAY]: { bbt: 36.6 } })), 'logged');
  // a break far beyond the 400-day lookback still is not a second "nice to meet you"
  assert.equal(narengiState(at({ '2020-01-01': { bbt: 36.5 }, [TODAY]: { bbt: 36.6 } })), 'logged');
  // a future-dated or bookkeeping-only entry does not make today "not the first"
  assert.equal(narengiState(at({ '2027-01-01': { bbt: 36.5 }, [back(3)]: { _m: 1 }, [TODAY]: { bbt: 36.6 } })), 'firstDay');
});

test('spotting is a logged day, never the period-day "rest" state', async () => {
  const { narengiState } = await load();
  assert.equal(narengiState(at({ ...HISTORY, [TODAY]: { flow: 'spotting' } })), 'logged');
});

test('bookkeeping keys and empty containers do not count as a log', async () => {
  // Same rule as the daily-log reminder (engine.js hasLoggedDay).
  const { narengiState } = await load();
  for (const entry of [{ _m: 1790000000000 }, { symptoms: [] }, { notes: '  ' }, {}]) {
    assert.equal(narengiState(at({ [TODAY]: entry })), 'nudge', JSON.stringify(entry));
  }
});

test('no logging-streak celebration: day 3, 7 and 30 in a row look like any logged day', async () => {
  // Removed 2026-09-30: a party hat could land on the day her period is late, and a
  // streak turns a missed day into guilt. This vector is the tripwire against bringing it back.
  const { narengiState, NARENGI_STATES } = await load();
  const streakOf = n => logged(...Array.from({ length: n }, (_, i) => i));
  // `logged()` writes bbt only, so these are ordinary (not hard, not bright) days.
  for (const n of [3, 7, 14, 30, 60]) assert.equal(narengiState(at(streakOf(n))), 'logged', `day ${n} in a row`);
  for (const s of NARENGI_STATES) assert.doesNotMatch(s, /streak|milestone|party|celebrat/i);
});

test('welcome back after 4+ quiet days, never for a brand-new user and never once she has logged', async () => {
  const { narengiState, daysSinceLastLog } = await load();
  assert.equal(daysSinceLastLog(logged(3), TODAY), 3);
  assert.equal(narengiState(at(logged(3))), 'nudge');         // 3 quiet days: an ordinary weekend
  assert.equal(narengiState(at(logged(4))), 'welcomeBack');   // boundary
  assert.equal(narengiState(at(logged(40))), 'welcomeBack');
  assert.equal(narengiState(at({})), 'nudge');                // no history at all
  assert.equal(narengiState(at({ ...logged(10), [TODAY]: { bbt: 36.5 } })), 'logged');
  assert.equal(narengiState(at(logged(10), 23)), 'night');
});

test('there is no negative state: every state is on the friendly list', async () => {
  const { NARENGI_STATES, NARENGI_VARIANTS } = await load();
  assert.deepEqual([...NARENGI_STATES].sort(), Object.keys(NARENGI_VARIANTS).sort());
  for (const s of NARENGI_STATES) assert.doesNotMatch(s, /sad|worr|late|miss|angry|cry|sick|pain|hurt/i);
});

test('the log reaction fits the day: cheer, a gentle nod on a hard or period day, a sleepy peek at night', async () => {
  const { logReaction } = await load();
  const r = (state, wasLogged = false, isLogged = true) => logReaction({ wasLogged, isLogged, state });
  for (const s of ['logged', 'bright', 'firstDay']) assert.equal(r(s), 'cheer', s);
  assert.equal(r('comfort'), 'nod');
  assert.equal(r('rest'), 'nod');
  assert.equal(r('night'), 'peek', 'a log at night is seen, though the state stays night');
  assert.equal(r('logged', true, true), null, 'already logged: editing is not a new log');
  assert.equal(r('night', false, false), null, 'the clock moving is not a log');
  assert.equal(r('nudge', true, false), null, 'midnight rolling over is not a log');
});

test('impossible input fails fast instead of guessing', async () => {
  const { narengiState, narengiVariant, daysSinceLastLog } = await load();
  for (const hour of [-1, 24, 9.5, undefined, '9']) assert.throws(() => narengiState({ days: {}, today: TODAY, hour }), RangeError);
  for (const bad of [undefined, '2026-10-5', '10/10/2026']) {
    assert.throws(() => narengiState({ days: {}, today: bad, hour: 10 }), RangeError);
    assert.throws(() => daysSinceLastLog({}, bad), RangeError);
    assert.throws(() => narengiVariant({ state: 'nudge', dateIso: bad, decoy: false }), RangeError);
  }
  assert.throws(() => narengiVariant({ state: 'sad', dateIso: TODAY, decoy: false }), RangeError);
  for (const decoy of [undefined, null, 0, 'false']) {
    assert.throws(() => narengiVariant({ state: 'rest', dateIso: TODAY, decoy }), TypeError, `decoy=${decoy} must not default`);
  }
});

test('the daily variant is stable within a day, changes across days, and reaches every look', async () => {
  const { narengiVariant, NARENGI_VARIANTS } = await load();
  const iso = d => new Date(Date.UTC(2026, 9, 1) + d * 864e5).toISOString().slice(0, 10);
  for (const [state, count] of Object.entries(NARENGI_VARIANTS)) {
    assert.equal(narengiVariant({ state, dateIso: '2026-10-05', decoy: false }), narengiVariant({ state, dateIso: '2026-10-05', decoy: false }));
    const seen = new Set(Array.from({ length: 120 }, (_, d) => narengiVariant({ state, dateIso: iso(d), decoy: false })));
    assert.deepEqual([...seen].sort(), Array.from({ length: count }, (_, i) => i), `${state} over 120 days`);
  }
});

test('no look celebrates: no balloon, confetti or party, and no both-arms-up look on a logged day (2026-10-02)', async () => {
  // Removed with the streaks' reasoning: any logged-day look can land on a day her period is late.
  const { DAILY_LOOKS, allLookIds } = await import('../src/character/looks.js');
  for (const id of allLookIds()) assert.doesNotMatch(id, /balloon|confetti|party|crown|medal/, id);
  for (const state of ['logged', 'bright', 'comfort', 'firstDay', 'rest']) {
    for (const id of DAILY_LOOKS[state]) assert.doesNotMatch(id, /^stretch/, `${state}: ${id} has both arms up`);
  }
  const fs = require('node:fs'), path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '../src/NarengiMascot.jsx'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.match(src, /narengiTapStep/, 'sanity: comments stripped, code kept');
  assert.doesNotMatch(src, /<Confetti|nr-confetti|nr-arms-up|party|crown|balloon|medal/i);
});

test('decoy mode never draws a decoy-hidden look (the hot-water bottle), and only those', async () => {
  const { narengiVariant, NARENGI_VARIANTS, NARENGI_DECOY_HIDDEN } = await load();
  const iso = d => new Date(Date.UTC(2026, 9, 1) + d * 864e5).toISOString().slice(0, 10);
  assert.equal(NARENGI_DECOY_HIDDEN.rest, 1);
  for (const [state, count] of Object.entries(NARENGI_VARIANTS)) {
    const hidden = NARENGI_DECOY_HIDDEN[state] || 0;
    const seen = new Set(Array.from({ length: 400 }, (_, d) => narengiVariant({ state, dateIso: iso(d), decoy: true })));
    assert.deepEqual([...seen].sort((x, y) => x - y), Array.from({ length: count - hidden }, (_, i) => i), `${state} under decoy`);
  }
});

test('the hot-water bottle is ONLY the last period-day look, and its tap drawings are reachable only from it', async () => {
  const { DAILY_LOOKS, TAP_LOOKS } = await import('../src/character/looks.js');
  const { NARENGI_DECOY_HIDDEN } = await load();
  const BOTTLE = /hot-water-bottle/;
  for (const [state, looks] of Object.entries(DAILY_LOOKS)) {
    looks.forEach((id, i) => {
      const hiddenUnderDecoy = i >= looks.length - (NARENGI_DECOY_HIDDEN[state] || 0);
      if (BOTTLE.test(id)) assert.ok(state === 'rest' && hiddenUnderDecoy, `${state}[${i}] ${id} must be a decoy-hidden rest look`);
    });
  }
  for (const [from, next] of Object.entries(TAP_LOOKS)) {
    for (const to of [next?.sit, next?.deadpan].filter(Boolean)) {
      if (BOTTLE.test(to)) assert.match(from, BOTTLE, `${to} must be reachable only from the bottle look, not ${from}`);
    }
  }
});

test('the shy face (slanted brows) never appears on a hard day, a period day or at night', async () => {
  const { DAILY_LOOKS } = await import('../src/character/looks.js');
  for (const state of ['comfort', 'rest', 'night']) {
    for (const id of DAILY_LOOKS[state]) assert.doesNotMatch(id, /shy/, `${state}: ${id}`);
  }
  assert.ok(Object.values(DAILY_LOOKS).flat().some(id => /shy/.test(id)), 'sanity: a shy look exists to be guarded');
});

test('every daily look has its tap drawings, and a deadpan exactly where one is allowed', async () => {
  const { DAILY_LOOKS, TAP_LOOKS, allLookIds, precachedLookIds } = await import('../src/character/looks.js');
  const { ART_LOADERS } = await import('../src/character/artIndex.js');
  const NO_DEADPAN = new Set(['comfort', 'rest', 'night']);
  assert.deepEqual(Object.keys(TAP_LOOKS).sort(), precachedLookIds().sort(), 'TAP_LOOKS covers exactly the looks a day can open on');
  void DAILY_LOOKS;
  const SEATED_ALLOWED = new Set(['comfort', 'rest']); // already seated (the blanket): no sequence
  for (const [state, looks] of Object.entries(DAILY_LOOKS)) {
    for (const id of looks) {
      if (TAP_LOOKS[id] === null) { assert.ok(SEATED_ALLOWED.has(state), `${state}: ${id} has no tap sequence`); continue; }
      assert.ok(TAP_LOOKS[id].sit.startsWith('sit'), `${id} sits down`);
      if (!NO_DEADPAN.has(state)) assert.ok(TAP_LOOKS[id].deadpan, `${state}: ${id} needs a deadpan drawing`);
    }
  }
  const statesOf = id => Object.entries(DAILY_LOOKS).filter(([, l]) => l.includes(id)).map(([s]) => s);
  for (const [id, next] of Object.entries(TAP_LOOKS)) {
    if (next?.deadpan) assert.ok(statesOf(id).every(st => !NO_DEADPAN.has(st)), `${id} has a deadpan but appears on a no-deadpan day`);
  }
  assert.deepEqual(Object.keys(ART_LOADERS).sort(), allLookIds().sort(), 'every look has a drawing, and nothing else is built');
});

test('the tap sequence: react, react, sit, deadpan; never deadpan on comfort, rest or night', async () => {
  const { narengiTapStep, narengiLook, NARENGI_VARIANTS, NARENGI_REACTIONS, NIGHT_TAP_REACTION, SEATED_TAP_REACTION } = await load();
  const { TAP_LOOKS } = await import('../src/character/looks.js');
  for (const [state, count] of Object.entries(NARENGI_VARIANTS)) {
    for (let variant = 0; variant < count; variant++) {
      const look = narengiLook({ state, variant });
      const step = tapInRun => narengiTapStep({ state, look, tapInRun });
      const reaction = state === 'night' ? NIGHT_TAP_REACTION : null;
      if (TAP_LOOKS[look] === null) { // already seated in her blanket: every tap only wiggles
        for (const n of [1, 2, 3, 4, 9]) assert.deepEqual(step(n), { pose: 'stand', reaction: SEATED_TAP_REACTION }, `${state}/${look} tap ${n}`);
        continue;
      }
      assert.deepEqual(step(1), { pose: 'stand', reaction: reaction || NARENGI_REACTIONS[0] });
      assert.deepEqual(step(2), { pose: 'stand', reaction: reaction || NARENGI_REACTIONS[1] });
      assert.deepEqual(step(3), { pose: 'sit', look: TAP_LOOKS[look].sit }, `${state}/${look} sits with the same face`);
      const want = ['comfort', 'rest', 'night'].includes(state)
        ? { pose: 'sit', look: TAP_LOOKS[look].sit } : { pose: 'deadpan', look: TAP_LOOKS[look].deadpan };
      assert.deepEqual(step(4), want, `${state}/${look} tap 4`);
      assert.deepEqual(step(9), want, 'later taps do not move her on');
    }
  }
  assert.throws(() => narengiTapStep({ state: 'nudge', look: 'stand-open', tapInRun: 0 }), RangeError);
  assert.throws(() => narengiTapStep({ state: 'sad', look: 'stand-open', tapInRun: 1 }), RangeError);
  assert.throws(() => narengiTapStep({ state: 'nudge', look: 'sit-open', tapInRun: 1 }), RangeError, 'a tap drawing is not a daily look');
});

test('press feedback is on the button and the motion on the svg; reduced motion stops all of it (CSS source)', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/index.css'), 'utf8');
  assert.match(css, /\.narengi-tap:active\{transform:scale\(/, 'she squashes on touch-down');
  const blocks = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([^{}]*\{[^{}]*\})*\s*\}/g)].map(m => m[0]);
  const hit = blocks.find(b => /\.narengi\s*,\s*\.narengi\s+\*\s*\{\s*animation:\s*none\s*!important/.test(b));
  assert.ok(hit, 'a prefers-reduced-motion block must set animation:none on .narengi and all its children');
  assert.match(hit, /\.narengi-tap,\.narengi-tap:active\{transform:none;transition:none\}/, 'and no press squash either');
  assert.match(css, /\.narengi--nudge,[^{]*\{animation:nr-bob/, 'sanity: the loops this guard switches off still exist');
  assert.match(css, /\.nr-burst--sit\{animation:nr-sit/, 'sanity: so do the pose changes');
  assert.match(css, /\.narengi\[data-pose="deadpan"\]\{animation:none\}/, 'the deadpan is perfectly still');
});

test('dark mode outlines her silhouette; light mode does not (CSS source; jsdom loads no CSS)', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/index.css'), 'utf8');
  assert.match(css, /\.narengi-fill\{[^}]*stroke:var\(--narengi-outline\)[^}]*paint-order:stroke/);
  const blocks = sel => [...css.matchAll(new RegExp(`^${escapeRe(sel)}\\{([^}]*)\\}`, 'gm'))].map(b => b[1]).join('\n');
  assert.match(blocks(':root'), /--narengi-outline:var\(--bg\)/, 'light: the page colour, so invisible');
  assert.match(blocks('[data-theme="dark"]'), /--narengi-outline:var\(--text-dim\)/, 'dark: visible, and soft');
});

// Every mounted mascot is unmounted after its test, pass or fail: a look with a blink frame keeps a
// timer running (NarengiMascot.jsx), and a test that failed before its own unmount would otherwise
// hold the process open and hang the run instead of failing it.
const mounted = new Set();
test.afterEach(async () => {
  for (const h of mounted) { try { await h.unmount(); } catch { /* already unmounted */ } }
  mounted.clear();
});

async function mount() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document; global.HTMLElement = dom.window.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const out = await esbuild.build({
    stdin: { contents: `import React from 'react'; import { act } from 'react'; import { createRoot } from 'react-dom/client';
      import { NarengiMascot } from '../src/NarengiMascot.jsx'; import * as N from '../src/narengi.js';
      globalThis.__narengi = { React, act, createRoot, NarengiMascot, N };`, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const probe = globalThis.__narengi;
  const root = probe.createRoot(document.getElementById('root'));
  const settle = (ms = 0) => probe.act(async () => { await new Promise(r => setTimeout(r, ms)); });
  const render = async props => { await probe.act(async () => { root.render(probe.React.createElement(probe.NarengiMascot, props)); }); await settle(); };
  const svg = () => document.querySelector('svg.narengi');
  const tap = () => probe.act(async () => { document.querySelector('button.narengi-tap').dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  let live = true;
  const handle = { ...probe, ...probe.N, root, render, settle, svg, tap, btn: () => document.querySelector('button.narengi-tap'),
    unmount: () => { if (!live) return Promise.resolve(); live = false; mounted.delete(handle); return probe.act(async () => { root.unmount(); }); } };
  mounted.add(handle);
  return handle;
}

test('every state and variant draws its look: decorative, out of the tab order; unknown input is rejected', async () => {
  const m = await mount();
  for (const [state, count] of Object.entries(m.NARENGI_VARIANTS)) {
    for (let variant = 0; variant < count; variant++) {
      await m.render({ state, variant });
      assert.equal(m.svg().getAttribute('data-state'), state);
      assert.equal(m.svg().getAttribute('data-look'), m.narengiLook({ state, variant }));
      assert.ok(m.svg().querySelector('path.narengi-fill') && m.svg().querySelector('path.narengi-ink'), `${state} ${variant} drawn`);
      assert.equal(m.btn().getAttribute('aria-hidden'), 'true');
      assert.equal(m.btn().getAttribute('tabindex'), '-1');
      assert.equal(m.btn().textContent.trim(), '', 'decorative: no text to read or translate');
    }
  }
  assert.throws(() => m.narengiLook({ state: 'sad', variant: 0 }), RangeError);
  assert.throws(() => m.narengiLook({ state: 'rest', variant: 9 }), RangeError);
  await m.unmount();
});

test('tapping: jump, wiggle, she sits, she goes deadpan (taps then do nothing), and she gets up', async () => {
  const m = await mount();
  await m.render({ state: 'nudge', variant: 0 }); // stand-open
  const pose = () => [m.svg().getAttribute('data-pose'), m.svg().getAttribute('data-look')];
  await m.tap(); assert.equal(m.svg().getAttribute('data-burst'), 'jump');
  await m.tap(); assert.equal(m.svg().getAttribute('data-burst'), 'wiggle');
  await m.settle(); // the tap drawings fetched on tap 1
  await m.tap(); assert.equal(m.svg().getAttribute('data-burst'), 'sit', 'the squash starts at once');
  assert.deepEqual(pose(), ['stand', 'stand-open'], 'the drawing has not swapped yet');
  await m.settle(400);
  assert.deepEqual(pose(), ['sit', 'sit-open'], 'seated, same face');
  await m.tap(); await m.settle(400);
  assert.deepEqual(pose(), ['deadpan', 'sit-deadpan']);
  await m.tap(); await m.tap(); await m.settle(100);
  assert.deepEqual(pose(), ['deadpan', 'sit-deadpan'], 'tapping the deadpan does nothing');
  await m.settle(m.DEADPAN_HOLD_MS + 500);
  assert.deepEqual(pose(), ['stand', 'stand-open'], 'and she gets back up into her look for the day');
  await m.tap(); assert.equal(m.svg().getAttribute('data-burst'), 'jump', 'a new run starts from the top');
  await m.unmount();
});

test('on a hard day she sits but never goes deadpan; at night taps only make her yawn until she sits', async () => {
  const m = await mount();
  await m.render({ state: 'comfort', variant: 1 }); // hold-soft-mug
  await m.tap(); await m.settle(); await m.tap(); await m.tap(); await m.settle(400);
  assert.equal(m.svg().getAttribute('data-look'), 'sit-soft-mug', 'the mug is set down in front of her');
  await m.tap(); await m.settle(400);
  assert.equal(m.svg().getAttribute('data-pose'), 'sit', 'no deadpan on a comfort day');
  await m.unmount();
  const n = await mount();
  await n.render({ state: 'night', variant: 0 });
  await n.tap(); assert.equal(n.svg().getAttribute('data-burst'), n.NIGHT_TAP_REACTION);
  await n.settle(); await n.tap(); assert.equal(n.svg().getAttribute('data-burst'), n.NIGHT_TAP_REACTION);
  await n.tap(); await n.settle(400);
  assert.equal(n.svg().getAttribute('data-look'), 'sit-asleep', 'she sits down still asleep');
  await n.tap(); await n.settle(400);
  assert.equal(n.svg().getAttribute('data-pose'), 'sit');
  await n.unmount();
});

test('wrapped in her blanket, taps only wiggle: the drawing never changes', async () => {
  const m = await mount();
  await m.render({ state: 'rest', variant: 0 }); // blanket
  assert.equal(m.svg().getAttribute('data-look'), 'blanket');
  assert.ok(m.svg().querySelector('path.narengi-shade'), 'the blanket folds are drawn as shade, not blush');
  for (let i = 0; i < 5; i++) {
    await m.tap();
    assert.equal(m.svg().getAttribute('data-burst'), m.SEATED_TAP_REACTION);
    await m.settle(400);
    assert.deepEqual([m.svg().getAttribute('data-pose'), m.svg().getAttribute('data-look')], ['stand', 'blanket'], `tap ${i + 1}`);
  }
  await m.unmount();
});

test('occasions follow the date alone: Yalda is 30 Azar; a hard day or a period day keeps her own look', async () => {
  const { narengiOccasion, narengiOccasionLook } = await load();
  assert.equal(narengiOccasion('2026-12-21'), 'yalda', '30 Azar 1405');
  assert.equal(narengiOccasion('2027-12-21'), 'yalda', '30 Azar 1406');
  assert.equal(narengiOccasion('2026-12-20'), null, 'the day before');
  assert.equal(narengiOccasion('2026-12-22'), null, '1 Dey');
  const look = state => narengiOccasionLook({ state, dateIso: '2026-12-21' });
  for (const s of ['nudge', 'morning', 'logged', 'bright', 'firstDay', 'welcomeBack']) assert.equal(look(s), 'hold-happy-pomegranate', s);
  assert.equal(look('evening'), 'hold-open-hafez');
  assert.equal(look('night'), 'hold-open-hafez', 'Yalda night: she stays up reading Hafez');
  assert.equal(look('comfort'), null);
  assert.equal(look('rest'), null);
  assert.equal(narengiOccasionLook({ state: 'nudge', dateIso: '2026-11-23' }), null);
  assert.throws(() => narengiOccasionLook({ state: 'sad', dateIso: '2026-12-21' }), RangeError);
});

test('an occasion look is drawn and plays the tap sequence like any other', async () => {
  const m = await mount();
  await m.render({ state: 'nudge', variant: 0, occasionLook: 'hold-happy-pomegranate' });
  assert.equal(m.svg().getAttribute('data-look'), 'hold-happy-pomegranate');
  await m.tap(); await m.settle(); await m.tap(); await m.tap(); await m.settle(400);
  assert.equal(m.svg().getAttribute('data-look'), 'sit-happy-pomegranate', 'the pomegranate is set down');
  await m.unmount();
});

test('she blinks on a look with open eyes, never under reduced motion', async () => {
  const m = await mount();
  await m.render({ state: 'nudge', variant: 0 }); // stand-open
  // Poll in short act() slices: one long act() batches the blink's open and close into one render.
  const watch = async (h, ms) => { const seen = []; for (let t = 0; t < ms; t += 40) { await h.settle(40); seen.push(h.svg().getAttribute('data-blink')); } return seen; };
  const seen = await watch(m, m.BLINK_EVERY_MS + 600);
  assert.ok(seen.includes('true'), 'a blink frame was shown');
  assert.equal(m.svg().getAttribute('data-blink'), null, 'and only for a moment');
  await m.unmount();
  const r = await mount();
  window.matchMedia = q => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
  await r.render({ state: 'nudge', variant: 0 });
  const seen2 = await watch(r, r.BLINK_EVERY_MS + 600);
  assert.ok(!seen2.includes('true'), 'no blink under prefers-reduced-motion');
  await r.unmount();
});

test('a still figure (the Insights empty state) draws one look, decorative and motionless', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window; global.document = dom.window.document;
  const out = await esbuild.build({
    stdin: { contents: `import React from 'react'; import { act } from 'react'; import { createRoot } from 'react-dom/client';
      import { StillCharacter } from '../src/CharacterFigure.jsx'; globalThis.__still = { React, act, createRoot, StillCharacter };`,
      resolveDir: process.cwd() + '/test', loader: 'jsx' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, StillCharacter } = globalThis.__still;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(StillCharacter, { look: 'thinking', className: 'insights-empty-figure' })); });
  await act(async () => { await new Promise(r => setTimeout(r, 0)); });
  const svg = document.querySelector('svg.narengi-still');
  assert.equal(svg.getAttribute('aria-hidden'), 'true');
  assert.ok(svg.querySelector('path.narengi-ink'), 'drawn');
  assert.doesNotMatch(svg.getAttribute('class'), /narengi--/, 'no state class, so no loop animation');
  const insights = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/tabs/Insights.jsx'), 'utf8');
  assert.match(insights, /<StillCharacter look="thinking" className="insights-empty-figure"\/>/, 'the empty state uses it');
  await act(async () => { root.unmount(); });
});

test('a slow tap starts a new run; a new look mid-sequence (a log, a new day, decoy) puts her back on her feet', async () => {
  const m = await mount();
  await m.render({ state: 'nudge', variant: 0 });
  await m.tap(); await m.settle(); await m.tap();
  await m.settle(m.TAP_RUN_GAP_MS + 100);
  await m.tap(); assert.equal(m.svg().getAttribute('data-burst'), 'jump', 'tap after a long pause is tap 1 again');
  await m.tap(); await m.tap(); await m.settle(400);
  assert.equal(m.svg().getAttribute('data-pose'), 'sit');
  await m.render({ state: 'logged', variant: 0, logged: true });
  assert.deepEqual([m.svg().getAttribute('data-pose'), m.svg().getAttribute('data-look')], ['stand', 'happy']);
  assert.equal(m.svg().getAttribute('data-burst'), 'cheer');
  await m.settle(m.SIT_HOLD_MS + 200);
  assert.equal(m.svg().getAttribute('data-look'), 'happy', 'the abandoned sequence left no timer behind');
  // A new look with no log: midnight's new variant, or decoy hiding the bottle.
  await m.render({ state: 'rest', variant: 3, logged: true }); // the hot-water bottle
  await m.tap(); await m.settle(); await m.tap(); await m.tap(); await m.settle(400);
  assert.equal(m.svg().getAttribute('data-look'), 'sit-resting-hot-water-bottle');
  await m.render({ state: 'rest', variant: 1, logged: true }); // decoy on: the bottle look is hidden
  assert.deepEqual([m.svg().getAttribute('data-pose'), m.svg().getAttribute('data-look')], ['stand', 'stand-resting'],
    'decoy takes the bottle away at once, seated or not');
  await m.unmount();
});

test('Narengi reacts when she logs while it is on screen, and not otherwise', async () => {
  const m = await mount();
  await m.render({ state: 'nudge', variant: 0, logged: false });
  assert.equal(m.svg().getAttribute('data-burst'), null, 'nothing on first render');
  await m.render({ state: 'logged', variant: 0, logged: true });
  assert.equal(m.svg().getAttribute('data-burst'), 'cheer');
  await m.settle(1300);
  await m.render({ state: 'night', variant: 0, logged: true });
  assert.equal(m.svg().getAttribute('data-burst'), null, 'the clock turning to night is not a log');
  await m.unmount();
});

test('a log at night wakes her for a peek; a hard-day log gets a nod', async () => {
  const m = await mount();
  await m.render({ state: 'night', variant: 1, logged: false });
  await m.render({ state: 'night', variant: 1, logged: true });
  assert.equal(m.svg().getAttribute('data-burst'), 'peek');
  await m.settle(1300);
  assert.equal(m.svg().getAttribute('data-burst'), null, 'and she goes back to sleep');
  await m.unmount();
  const second = await mount();
  await second.render({ state: 'morning', variant: 0, logged: false });
  await second.render({ state: 'comfort', variant: 0, logged: true });
  assert.equal(second.svg().getAttribute('data-burst'), 'nod');
  await second.unmount();
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
