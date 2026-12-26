// Guards for the 2026-12-25 fixes that came out of the external UI test report
//: CSS calc(), the notification ask, date pickers, multi-select cards,
// cycle bars.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let nonce = 0;
async function load(imports, names) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const out = await esbuild.build({
    stdin: {
      contents: `import React, { act } from 'react'; import { createRoot } from 'react-dom/client'; ${imports}
        globalThis.__probe = { React, act, createRoot, ${names} }; globalThis.__probeNonce = 'report${++nonce}';`,
      resolveDir: __dirname, loader: 'jsx',
    },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const probe = globalThis.__probe;
  const root = probe.createRoot(document.getElementById('root'));
  const render = (C, props) => probe.act(async () => { root.render(probe.React.createElement(C, props)); });
  const unmount = () => probe.act(async () => { root.unmount(); });
  return { ...probe, dom, render, unmount };
}

const change = (probe, select, value) => probe.act(async () => {
  Object.getOwnPropertyDescriptor(probe.dom.window.HTMLSelectElement.prototype, 'value').set.call(select, String(value));
  select.dispatchEvent(new probe.dom.window.Event('change', { bubbles: true }));
});

test('every + inside a calc() has a space on both sides', () => {
  // Without them the browser drops the whole declaration: the toast and the install banner sat at the top.
  const css = fs.readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // One nesting level is enough: calc(env(x) + 1px), calc(var(--a) * 2 + 1px).
  const calcs = css.match(/calc\((?:[^()]|\([^()]*\))*\)/g);
  assert.ok(calcs.length > 5, 'the scan finds the calc()s');
  assert.deepEqual(calcs.filter(c => /[^\s]\+|\+[^\s]/.test(c)), []);
  assert.match(css, /\.toast\{[^}]*bottom:calc\(env\(safe-area-inset-bottom\) \+ 80px\)/, 'the rule this guards is still there');
});

test('the notification ask: once, only while the browser is undecided, never under decoy', async () => {
  const p = await load(`import { notifPermissionAskDue } from '../src/NotifPermissionCard.jsx';`, 'notifPermissionAskDue');
  const due = { permission: 'default', isDecoy: false, relayOn: true, seenTours: {}, tab: 'calendar' };
  assert.equal(p.notifPermissionAskDue(due), true);
  for (const off of [{ permission: 'granted' }, { permission: 'denied' }, { permission: 'unsupported' }, { isDecoy: true },
    { relayOn: false }, { seenTours: { notifPermission: true } }, { tab: 'insights' }]) {
    assert.equal(p.notifPermissionAskDue({ ...due, ...off }), false, JSON.stringify(off));
  }
  await p.unmount();
});

test('App never subscribes while the browser is undecided: that opens its dialog unannounced', () => {
  const app = fs.readFileSync('src/App.jsx', 'utf8');
  const subscribe = app.indexOf('await subscribeToPushRelay()');
  const effect = app.slice(app.lastIndexOf('useEffect(', subscribe), subscribe);
  assert.match(effect, /if \(readNotifPermission\(\) === 'default'\) return;/);
});

test('an empty date picker offers every day and means the most recent one', async () => {
  const p = await load(`import { JalaliPicker } from '../src/pickers.jsx'; import { jalali } from '../src/format.js';`, 'JalaliPicker, jalali');
  const picked = [];
  await p.render(p.JalaliPicker, { valueIso: '', onChangeIso: iso => picked.push(iso), calSystem: 'jalali', startEmpty: true, maxToday: true });
  assert.deepEqual([...document.querySelectorAll('.picker-col-label')].map(e => e.textContent), ['روز', 'ماه', 'سال']);
  const [day, month] = document.querySelectorAll('select');
  assert.equal([...day.options].filter(o => o.value && !o.disabled).length, 31);
  assert.equal([...month.options].filter(o => o.value && !o.disabled).length, 12);

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  for (let d = 1; d <= 31; d++) {
    await change(p, day, d);
    const iso = picked.at(-1);
    assert.equal(p.jalali.g2j(...iso.split('-').map(Number))[2], d, `day ${d} is kept, not clamped`);
    assert.ok(iso <= todayIso, `day ${d} is not in the future`);
    await p.render(p.JalaliPicker, { valueIso: '', onChangeIso: v => picked.push(v), calSystem: 'jalali', startEmpty: true, maxToday: true });
  }
  for (let m = 1; m <= 12; m++) {
    await change(p, month, m);
    assert.ok(picked.at(-1) <= todayIso, `month ${m} is not in the future`);
    assert.equal(p.jalali.g2j(...picked.at(-1).split('-').map(Number))[1], m, `month ${m} is kept`);
  }
  await p.unmount();
});

test('a multi-answer card shows its empty square before she taps; a one-answer card does not', async () => {
  const p = await load(`import { SelectableCard } from '../src/pickers.jsx';`, 'SelectableCard');
  await p.render(p.SelectableCard, { title: 'x', selected: false, multi: true, onClick() {} });
  assert.ok(document.querySelector('[data-mark="checkbox"]'));
  assert.equal(document.querySelector('[data-mark="checkbox"] svg'), null);
  await p.render(p.SelectableCard, { title: 'x', selected: true, multi: true, onClick() {} });
  assert.ok(document.querySelector('[data-mark="checkbox"] svg'));
  await p.render(p.SelectableCard, { title: 'x', selected: false, onClick() {} });
  assert.equal(document.querySelector('[data-mark]'), null);
  await p.unmount();
  assert.match(fs.readFileSync('src/Onboarding.jsx', 'utf8'), /multi selected=\{draft\.intents\.includes/);
});

test('fmtMonth names the month in the calendar on screen', async () => {
  const p = await load(`import { fmtMonth } from '../src/format.js';`, 'fmtMonth');
  assert.equal(p.fmtMonth('2026-12-23', 'jalali'), 'دی');
  assert.equal(p.fmtMonth('2026-12-23', 'gregorian'), 'دسامبر');
  await p.unmount();
});

test('cycle bars stand out from the page by at least 3:1 in both themes', () => {
  const css = fs.readFileSync('src/index.css', 'utf8');
  const lum = hex => { const [r, g, b] = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const light = css.match(/\n\.cycle-bar-fill\{[^}]*background:#(\w{6})/)[1];
  const dark = css.match(/\[data-theme="dark"\] \.cycle-bar-fill\{background:#(\w{6})/)[1];
  assert.ok(ratio(light, 'ffffff') >= 3);
  assert.ok(ratio(dark, '141414') >= 3);
});

test('goals question: the button is fixed in sight and the install banner steps aside, only there', async () => {
  const p = await load(`import { Onboarding } from '../src/Onboarding.jsx';`, 'Onboarding');
  await p.render(p.Onboarding, { onComplete() {}, installBanner: p.React.createElement('i', { id: 'banner' }) });
  const tap = el => p.act(async () => { el.click(); });
  const next = () => tap(document.querySelector('.btn-signal'));
  assert.ok(document.getElementById('banner'));
  assert.equal(document.querySelector('.onboarding-cta-fixed'), null);
  await tap(document.querySelectorAll('button[aria-pressed]')[4]);          // none of these
  await next();                                                              // contraception
  await tap(document.querySelector('.btn-ghost:not(.onboarding-back)'));     // date: I don't remember
  await next();                                                              // cycle length
  assert.ok(document.querySelector('[data-mark="checkbox"]'), 'this is the goals question');
  assert.ok(document.querySelector('.onboarding-cta-fixed .btn-signal'));
  assert.equal(document.getElementById('banner'), null);
  await tap(document.querySelector('.onboarding-back'));
  assert.ok(document.getElementById('banner'), 'it comes back');
  await p.unmount();
});

test('a notification shows what it is about, and its read button says so in words', async () => {
  const p = await load(`import { NotifCenter } from '../src/NotifCenter.jsx';`, 'NotifCenter');
  const read = [];
  const item = id => ({ key: '2026-12-25:' + id, id, icon: 'insight', tone: 'info', title: id, text: 'x' });
  await p.render(p.NotifCenter, { items: [item('periodAlert'), item('highlyIrregular')], notifRead: {}, onMarkRead: it => read.push(it.id), calSystem: 'jalali' });
  const drawn = [...document.querySelectorAll('.ncard-bubble')].map(b => b.innerHTML);
  assert.match(drawn[0], /M12\.61 2\.21/, 'the drop, for a period');
  assert.notEqual(drawn[0], drawn[1], 'an unlisted id keeps the icon feed.js gave it');
  const button = document.querySelector('.ncard-check');
  assert.equal(button.textContent, 'خوندمش');
  await p.act(async () => { button.click(); });
  assert.deepEqual(read, ['periodAlert']);
  await p.unmount();
});

test('cycle history names its two lengths and never derives a luteal phase from them', () => {
  const golden = JSON.parse(fs.readFileSync('test/fixtures/native-parity/insights-golden.json', 'utf8'));
  const rows = JSON.stringify(golden).match(/"stats":\[[^\]]*\]/g);
  assert.ok(rows.length > 0);
  for (const row of rows) assert.ok(JSON.parse(`{${row}}`).stats.length <= 2, row);
  assert.ok(rows.some(r => r.includes('طول سیکل') && r.includes('طول پریود')));
});

test('every language says in the title that Dashtaan is not contraception', () => {
  const fa = fs.readFileSync('src/messages.fa.js', 'utf8').match(/'insights\.disclaimer\.title': '([^']*)'/)[1];
  assert.match(fa, /پیشگیری از بارداری نیست/);
  for (const l of ['ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy']) {
    const title = JSON.parse(fs.readFileSync(`src/messages/${l}.json`, 'utf8'))['insights.disclaimer.title'];
    assert.ok(/دشتان|Dashtaan/.test(title) && title.length > 20, `${l}: ${title}`);
  }
});
