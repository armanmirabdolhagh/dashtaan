// Decoy, lock and screen-reader fixes from the 2026-12-23 fix list (P3–P8,
// P11, P16). P4's app-level vector is in quick-lock.test.js. Negative control (run 2026-12-23): against the src/ of
// commit 98b9b18d every vector fails except the ones named "control".
const test = require('node:test');
const { after, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const esbuild = require('esbuild');
const { JSDOM } = require('jsdom');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let M;
function setupDom() {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, localStorage: dom.window.localStorage,
    requestAnimationFrame: cb => setTimeout(cb, 0), IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
}
before(async () => {
  setupDom(); // react-dom decides at import whether input events exist
  const entry = `
    import React from 'react'; import { act } from 'react'; import { createRoot } from 'react-dom/client';
    import { Calendar } from '../src/tabs/Calendar.jsx';
    import { Settings } from '../src/tabs/Settings.jsx';
    import { NotifCenter } from '../src/NotifCenter.jsx';
    import { HelpGuideModal } from '../src/HelpGuideModal.jsx';
    import { LockScreen } from '../src/components.jsx';
    import { LockSettings } from '../src/LockSettings.jsx';
    import { ConfirmHost } from '../src/ConfirmDialog.jsx';
    import { hashPin } from '../src/lib.js';
    import * as pinDelay from '../src/pinDelay.js';
    globalThis.__DL = { React, act, createRoot, Calendar, Settings, NotifCenter, HelpGuideModal, LockScreen, LockSettings, ConfirmHost, hashPin, pinDelay };`;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: path.join(__dirname), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__DL;
});

async function mount(Component, props, extra = null) {
  setupDom();
  const root = M.createRoot(document.getElementById('root'));
  const h = M.React.createElement;
  await M.act(async () => root.render(h(M.React.Fragment, null, h(Component, props), extra && h(extra))));
  return { unmount: () => M.act(async () => root.unmount()) };
}
const click = el => M.act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await new Promise(r => setTimeout(r, 20)); });
const text = () => document.body.textContent;

const calendarProps = {
  a: { hasData: false }, days: {}, today: '2026-08-24', calSystem: 'jalali', profile: null, vy: 1405, vm: 6, setV() {}, sel: null, setSel() {},
  onLog() {}, onSymptom() {}, ping() {}, trackingGoal: 'track', enabledSymptoms: [], drspEnabled: false, contraception: null,
  onEmergencyContraceptionLog() {}, onMissedDoseToggle() {}, isDecoy: false, openTab: null, onTabOpened() {}, onRequestDayTab() {}, onOpenProfile() {},
};

test('P3: pregnant or after birth, the decoy calendar shows no headline at all', async () => {
  for (const state of ['pregnantActive', 'postpartumActive']) {
    const page = await mount(M.Calendar, { ...calendarProps, a: { hasData: true, predictionsSuspended: true, [state]: true }, isDecoy: true });
    assert.equal(document.querySelector('.cycle-headline-block'), null, state);
    assert.ok(!text().includes('کمبود اطلاعات'));
    await page.unmount();
  }
});

test('P16: a screen reader hears what the colours say on each day', async () => {
  // Shahrivar 1405 starts on 2026-08-23, so cell n is 2026-08-22 + n days.
  const a = { hasData: true, lastStart: '2026-08-25', nextStart: '2026-09-20', cycleLength: 26, periodLength: 5, pmsDays: 4, daysToNext: 10,
    calendarFertileOffsets: { from: 9, to: 14 }, cycleDay: 17, phase: null, fertileStart: '2026-09-03', fertileEnd: '2026-09-08', ovulationStatus: 'early', fertileWindowMode: 'estimate' };
  const page = await mount(M.Calendar, { ...calendarProps, a, today: '2026-09-10', days: { '2026-08-25': { flow: 'medium' }, '2026-08-29': { flow: 'spotting' } } });
  const spoken = day => [...document.querySelectorAll('.cal-grid button.cell')][day - 1].querySelector('.sr-only')?.textContent;
  assert.equal(spoken(3), 'پریود');
  assert.equal(spoken(7), 'لکه‌بینی');
  assert.equal(spoken(14), 'باروری');
  assert.equal(spoken(19), 'امروز');
  assert.equal(spoken(29), 'پیش‌بینی');
  assert.equal(spoken(5), undefined, 'an ordinary day stays a bare number');
  await page.unmount();
});

const NOTIF = { key: '2026-08-24:preventWarning', id: 'preventWarning', title: 'عنوان فریب', text: 'متن فریب', icon: 'insight', tone: 'signal' };
const READ = { '2026-08-22:possiblePregnancy': { t: 1, title: 'احتمال بارداری', text: 'تست بده' }, [NOTIF.key]: { t: 2, title: 'عنوان واقعی', text: 'متن واقعی' } };
test('P5: the decoy notification centre shows no past alert, and today’s read ones in decoy words', async () => {
  const props = { items: [NOTIF], notifRead: READ, onMarkRead() {}, calSystem: 'gregorian', onAction() {} };
  let page = await mount(M.NotifCenter, { ...props, isDecoy: true });
  assert.ok(!text().includes('احتمال بارداری') && !text().includes('عنوان واقعی'));
  assert.ok(text().includes('عنوان فریب'));
  await page.unmount();
  page = await mount(M.NotifCenter, { ...props, isDecoy: false });
  assert.ok(text().includes('احتمال بارداری') && text().includes('عنوان واقعی'), 'control: her own view keeps the history');
  await page.unmount();
});

test('P6: the help guide never names the decoy PIN under decoy', async () => {
  const collect = async isDecoy => {
    const page = await mount(M.HelpGuideModal, { initialScreen: 'settings', onClose() {}, isDecoy });
    let seen = '';
    for (let i = 0; i < 6 && document.querySelector('.help-guide-drawer'); i++) {
      seen += text();
      const next = [...document.querySelectorAll('button')].find(b => /گام بعد|بعدی/.test(b.textContent));
      if (!next) break;
      await click(next);
    }
    await page.unmount();
    return seen;
  };
  assert.ok(!(await collect(true)).includes('فریب'));
  assert.ok((await collect(false)).includes('فریب'), 'control: outside decoy the step is there');
});

const settingsProps = {
  calSystem: 'jalali', locale: 'fa', profile: null, theme: 'dark', saveTheme() {}, notifSettings: {}, setNotifSettings() {}, ping() {}, onOpenProfileSettings() {},
  onOpenPrivacy() {}, lock: { enabled: false }, a: { loggedCount: 1, hasData: true, periodsCount: 1, cycleLength: 28, regularity: 'regular' },
  installPlatform: 'other', installIsInstallable: false, installIsStandalone: false, onInstallApp() {},
};
test('P7: restart asks first, and is absent under decoy', async () => {
  const saved = [];
  let page = await mount(M.Settings, { ...settingsProps, isDecoy: false, saveAll: p => saved.push(p) }, M.ConfirmHost);
  const restart = () => [...document.querySelectorAll('.settings-card-restart button')][0];
  await click(restart());
  assert.deepEqual(saved, [], 'one tap changes nothing');
  assert.ok(text().includes('پروفایل، هدف و روش پیشگیریت'));
  await click(document.querySelector('.confirm-dialog-yes'));
  assert.deepEqual(saved, [{ onboarded: false }]);
  await page.unmount();
  page = await mount(M.Settings, { ...settingsProps, isDecoy: true, saveAll: p => saved.push(p) }, M.ConfirmHost);
  assert.equal(document.querySelector('.settings-card-restart'), null);
  await page.unmount();
});

test('P8 and P9: the lock says it does not encrypt, that the PIN cannot be recovered, and never tells her to write it down', async () => {
  const page = await mount(M.LockSettings, { lock: null, setLock() {}, ping() {}, isDecoy: false, inline: true });
  assert.ok(text().includes('رمزگذاری نمی‌کنه'));
  await click([...document.querySelectorAll('button')].find(b => b.textContent.includes('روشن کردن')));
  assert.ok(text().includes('قابل بازیابی نیست'));
  assert.ok(!text().includes('یادداشتش کن'));
  await page.unmount();
  for (const locale of ['ar', 'en', 'es', 'fr', 'ps', 'ur', 'hy']) {
    const bundle = require(`../src/messages/${locale}.json`);
    const messages = bundle.messages || bundle;
    assert.ok(messages['lockSettings.panel.warningBox'].includes('{bold}'), locale);
  }
});

test('P11: the wait after wrong PINs grows, survives a reload, and ignores a clock moved back', () => {
  const { waitAfter, recordWrongPin, pinWaitLeft, clearPinTries, formatWait } = M.pinDelay;
  global.localStorage = new JSDOM('', { url: 'http://localhost/' }).window.localStorage;
  assert.deepEqual([1, 4, 5, 6, 7, 8, 50].map(n => waitAfter(n) / 1000), [0, 0, 30, 60, 300, 900, 900]);
  const now = 1_000_000_000;
  for (let i = 0; i < 5; i++) recordWrongPin(now);
  assert.equal(pinWaitLeft(now + 10_000), 20_000);
  assert.equal(pinWaitLeft(now + 30_000), 0);
  assert.equal(pinWaitLeft(now - 86_400_000), 30_000, 'a clock set back a day cannot lock her out for a day');
  clearPinTries();
  assert.equal(pinWaitLeft(now), 0);
  assert.equal(formatWait(299_100), '5:00');
});

test('P11: the lock screen refuses tries during the wait, and the decoy PIN clears the count', async () => {
  const lock = { salt: 's', hash: await M.hashPin('1111', 's'), decoySalt: 'd', decoyHash: await M.hashPin('2222', 'd') };
  let decoy = 0;
  const page = await mount(M.LockScreen, { lock, onUnlock() {}, onDecoy: () => { decoy++; } });
  const unlockButton = () => [...document.querySelectorAll('button')].at(-1);
  const enter = async pin => {
    const field = document.querySelector('input[type="password"]');
    await M.act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(field, pin);
      field.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    await M.act(async () => {
      const before = localStorage.getItem('dashtan_pin_tries');
      unlockButton().click();
      for (let i = 0; i < 100 && localStorage.getItem('dashtan_pin_tries') === before; i++) await new Promise(r => setTimeout(r, 50)); // two real PBKDF2 runs
    });
  };
  for (let i = 0; i < 4; i++) await enter('9999');
  assert.equal(unlockButton().disabled, false, 'four tries are free');
  await enter('9999');
  assert.equal(unlockButton().disabled, true);
  assert.match(document.querySelector('.lock-wait').textContent, /۰:[۲۳]/);
  localStorage.setItem('dashtan_pin_tries', JSON.stringify({ count: 5, until: 0 }));
  await M.act(async () => { await new Promise(r => setTimeout(r, 1100)); });
  await enter('2222');
  assert.equal(decoy, 1);
  assert.equal(localStorage.getItem('dashtan_pin_tries'), null);
  await page.unmount();
});
