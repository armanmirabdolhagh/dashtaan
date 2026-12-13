// The service worker's notification-settings defaults must equal App.jsx's (2026-11-14). sw.js builds
// them from the stored profile on its own, and a key missing there reads as `undefined`: the
// background check then skips what the open app sends (it skipped the co-occurrence alert).
// Source-reading, because sw.js runs in a worker realm no test mounts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const asObject = literal => Function(`"use strict"; return (${literal});`)();

test('sw.js merges the stored notifSettings over exactly App.jsx\'s defaults', () => {
  const app = [...read('App.jsx').matchAll(/\{(period:true,[^{}]*)\}/g)].map(m => asObject(`{${m[1].replace(/,\s*\.\.\.[\w.]+\s*$/, '')}}`)); // the load merge ends in `...d.notifSettings`
  assert.ok(app.length >= 3, `App.jsx's three defaults literals (useState, load merge, wipeAll) not found: ${app.length}`);
  for (const o of app) assert.deepEqual(o, app[0], 'App.jsx\'s own literals disagree');
  const sw = read('sw.js').match(/const notifSettings = \{([\s\S]*?)\.\.\.\(profile\.notifSettings/);
  assert.ok(sw, 'anchor: sw.js notifSettings default-merge not found');
  const body = sw[1].split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.deepEqual(asObject(`{${body}}`), app[0]);
});
