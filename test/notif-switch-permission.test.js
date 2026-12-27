// No reminder switch looks on while the browser withholds permission (2026-12-26, the maintainers' re-check, item 8).
// Android and iPhone got this on 2026-12-25 (NotifPermissionPrompt.shownOn); the web still drew «Period»,
// «Backup reminder», … on with notifications blocked, so they looked set and delivered nothing. Her stored choice
// is kept: allowing later brings them back. hideContent is not a reminder and keeps its value.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(permission) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  if (permission !== 'unsupported') {
    dom.window.Notification = { permission, requestPermission: async () => permission };
    global.Notification = dom.window.Notification;
  } else delete global.Notification;
  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { NotificationSettings } from '../src/NotificationSettings.jsx';
    import { notifSwitchShownOn } from '../src/NotifPermissionCard.jsx';
    globalThis.__probe = { React, act, createRoot, NotificationSettings, notifSwitchShownOn };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' }, logLevel: 'silent',
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64') + '#' + permission);
  const p = globalThis.__probe;
  const settings = { hideContent: true, period: true, backupNudge: true, pms: false, pushRelay: true, breastCheck: true };
  const root = p.createRoot(document.getElementById('root'));
  await p.act(async () => {
    root.render(p.React.createElement(p.NotificationSettings, {
      notifSettings: settings, setNotifSettings: () => {}, saveAll: () => {}, ping: () => {}, onClose: () => {}, inline: true,
    }));
  });
  const on = key => document.querySelector(`[data-notif-key="${key}"] input[type=checkbox]`)?.checked;
  return { p, root, on };
}

test('notifSwitchShownOn: wanted AND permitted; hideContent ignores permission; no API = unchanged', async () => {
  const { p, root } = await mount('unsupported');
  const f = p.notifSwitchShownOn;
  assert.equal(f({ wanted: true, key: 'period', permission: 'granted' }), true);
  assert.equal(f({ wanted: true, key: 'period', permission: 'denied' }), false);
  assert.equal(f({ wanted: true, key: 'period', permission: 'default' }), false);
  assert.equal(f({ wanted: false, key: 'period', permission: 'granted' }), false);
  assert.equal(f({ wanted: true, key: 'hideContent', permission: 'denied' }), true);
  assert.equal(f({ wanted: true, key: 'period', permission: 'unsupported' }), true);
  await p.act(async () => { root.unmount(); });
});

for (const permission of ['denied', 'default']) {
  test(`Settings › notifications, permission ${permission}: every reminder shows off, hideContent keeps its value`, async () => {
    const { p, root, on } = await mount(permission);
    for (const key of ['period', 'backupNudge', 'pushRelay', 'breastCheck']) assert.equal(on(key), false, `${key} shows on`);
    assert.equal(on('hideContent'), true);
    const note = document.querySelector('.notif-permission-denied');
    assert.equal(!!note, permission === 'denied', 'the "blocked by the browser" line shows only when refused');
    await p.act(async () => { root.unmount(); });
  });
}

test('Settings › notifications, permission granted: her stored choices show as they are', async () => {
  const { p, root, on } = await mount('granted');
  assert.equal(on('period'), true);
  assert.equal(on('backupNudge'), true);
  assert.equal(on('pms'), false);
  assert.equal(on('pushRelay'), true);
  assert.equal(document.querySelector('.notif-permission-denied'), null);
  await p.act(async () => { root.unmount(); });
});

// The breast-check page's own reminder switch is drawn from App.jsx, not NotificationSettings.
test('App.jsx: the breast-check reminder switch shows what the browser allows', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync('src/App.jsx', 'utf8');
  assert.match(app, /reminder=\{\{offered:[^\n]*enabled:notifSwitchShownOn\(\{wanted:notifSettings\.breastCheck, key:'breastCheck', permission:notifPermission\}\)/);
  assert.doesNotMatch(app, /enabled:!!notifSettings\.breastCheck, onToggle/);
});
