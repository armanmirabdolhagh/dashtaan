// End-to-end coverage for DataTab's merge-import conflict resolution (added 2026-09-05, task 5).
//
// WHY A SEPARATE FILE FROM merge-days.test.js
// -------------------------------------------
// merge-days.test.js is thorough, opens by calling conflict resolution "the highest-stakes
// correctness requirement in the whole storage layer" — and until today was scoring an
// implementation that NOTHING IN src/ CALLED. `mergeDays` was exported, tested, and imported by no
// production file, while DataTab's `applyImport` ran a second algorithm inline. The suite therefore
// gave the appearance of covering the merge path while the real one was untested.
//
// A unit test of mergeDays cannot detect that again, by construction: it passes whether or not
// anything calls it. So this file drives the REAL user path — pick a backup file, choose «اضافه کن» —
// and asserts on what actually reaches `onImport`. If a future change reintroduces an inline merge,
// these fail while merge-days.test.js keeps passing.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

// Timestamps chosen so each vector's intent is legible: the backup was taken well before the
// deletion, which is the case the two algorithms disagreed on.
const BACKUP_TAKEN = 1_000_000;
const DELETED_LATER = 5_000_000;

function baseProps(overrides = {}) {
  return {
    a: { loggedCount: 0, hasData: false, periodsCount: 0, cycleLength: 28, regularity: 'unknown',
         contraceptionActive: false, contraceptionMethod: null, trackingGoal: 'track' },
    days: {}, rawDays: {}, isDecoy: false,
    setGoal: () => {}, lock: { enabled: false }, setLock: () => {},
    deleted: {}, onImport: () => {}, lastExport: null, setExport: () => {},
    doctorVisits: [], setVisits: () => {}, today: '2026-09-05', calSystem: 'jalali',
    reportInclude: {}, setReportInclude: () => {}, drspEnabled: false, onWipe: () => {}, ping: () => {},
    contraception: null, contraceptionHistory: [], emergencyContraception: null, missedContraceptionDose: null,
    postpartumSince: null, postpartumBreastfeeding: false, postpartumHistory: [], pregnantSince: null,
    profile: null, profileName: '', setProfileName: () => {},
    tests: [], doctors: [], visitRecords: [], mrsAssessments: [],
    onOpenTestsPage: () => {}, onOpenDoctorPage: () => {},
    ...overrides,
  };
}

let probe = null;
async function mountDataTab(props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.File = dom.window.File;
  global.FileReader = dom.window.FileReader;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  if (!probe) {
    const entry = `
      import React from 'react'; import { act } from 'react';
      import { createRoot } from 'react-dom/client';
      import { DataTab } from '../src/tabs/DataTab.jsx';
      import { loadAttachments } from '../src/attachments.js';
      import { ConfirmHost } from '../src/ConfirmDialog.jsx';
      globalThis.__probe = { React, act, createRoot, DataTab, loadAttachments, ConfirmHost };
    `;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    probe = globalThis.__probe;
  }
  const { React, act, createRoot, DataTab, ConfirmHost } = probe;
  const root = createRoot(document.getElementById('root'));
  // ConfirmHost beside it, as App mounts it (ConfirmDialog.jsx: native confirm() is banned).
  await act(async () => { root.render(React.createElement(React.Fragment, null, React.createElement(DataTab, props), React.createElement(ConfirmHost))); });
  return { root, act };
}

// Feed a backup through the real file input. jsdom cannot build a DataTransfer, so `files` is
// defined directly on the element — everything downstream (FileReader, JSON.parse, the merge/replace
// drawer) is the app's own code.
async function pickBackupFile(act, json) {
  // The file input lives inside the «پشتیبان‌گیری» accordion row and is only rendered while that
  // row is expanded, so the row has to be opened first — same as a real user would.
  await act(async () => {
    const head = document.querySelector('.data-row-backup .data-row-head');
    assert.ok(head, 'DataTab must render the backup row');
    head.click();
  });
  const input = document.querySelector('.data-row-backup input[type="file"]');
  assert.ok(input, 'the expanded backup row must contain a file input');
  const file = new File([JSON.stringify(json)], 'dashtan-backup.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    // FileReader.onload is async; give it a real turn rather than a microtask.
    await new Promise(r => setTimeout(r, 30));
  });
}

function clickButtonContaining(text) {
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes(text));
  assert.ok(btn, `expected a button containing "${text}"`);
  btn.click();
}

test('merge-import does NOT resurrect a day she deleted after the backup was taken', async () => {
  // The exact case the two algorithms disagreed on, and the reason this is a threat-model bug
  // rather than a tidiness one: a woman who deletes specific days is usually removing something she
  // does not want on the device. Silently restoring them is the wrong default.
  let received = null;
  const { act } = await mountDataTab(baseProps({
    days: { '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN } },
    rawDays: { '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN } },
    deleted: { '2026-07-15': DELETED_LATER },          // deleted AFTER the backup was taken
    onImport: (days, del) => { received = { days, del }; },
  }));

  await pickBackupFile(act, {
    days: {
      '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN },
      '2026-07-15': { flow: 'light',  _m: BACKUP_TAKEN },   // still present in the old backup
    },
    deleted: {},
  });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 30)); });

  assert.ok(received, 'onImport must have been called');
  assert.equal('2026-07-15' in received.days, false,
    'the deleted day came back — applyImport is not going through mergeDays');
  assert.equal(received.del['2026-07-15'], DELETED_LATER, 'the tombstone must survive the merge');
});

test('merge-import still gains dates the device does not have', async () => {
  // Non-destructive must not mean inert. Regaining days is the whole point of the button.
  let received = null;
  const { act } = await mountDataTab(baseProps({
    days: { '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN } },
    rawDays: { '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN } },
    deleted: {},
    onImport: (days) => { received = days; },
  }));

  await pickBackupFile(act, {
    days: {
      '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN },
      '2026-06-10': { flow: 'heavy',  _m: BACKUP_TAKEN },   // absent on device
    },
    deleted: {},
  });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 30)); });

  assert.ok(received, 'onImport must have been called');
  assert.equal(received['2026-06-10'].flow, 'heavy', 'a date only in the backup must be gained');
});

test('merge-import never overwrites a day that exists on the device', async () => {
  // The promise DataTab's own header comment has always made, and the reason applyImport passes
  // preferLocalOnConflict rather than plain last-write-wins: an entry from a file with no `_m` is
  // stamped `now` on the way in and would otherwise arrive as the newest write in existence.
  let received = null;
  const { act } = await mountDataTab(baseProps({
    days: { '2026-08-01': { flow: 'light', _m: BACKUP_TAKEN } },
    rawDays: { '2026-08-01': { flow: 'light', _m: BACKUP_TAKEN } },
    deleted: {},
    onImport: (days) => { received = days; },
  }));

  await pickBackupFile(act, {
    days: { '2026-08-01': { flow: 'heavy' } },   // no _m at all -> stamped `now` by applyImport
    deleted: {},
  });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 30)); });

  assert.ok(received, 'onImport must have been called');
  assert.equal(received['2026-08-01'].flow, 'light',
    'a timestamp-less backup entry must not clobber the day already on the device');
});

test('merge-import keeps a device day that has no `_m` (the onboarding-seeded period)', async () => {
  // Found 2026-11-14 while writing native merge goldens. seedDaysFromOnboarding writes her first
  // period WITHOUT `_m`, and mergeDays compared `(deleted[k]||0) >= bestM`: with no tombstone and no
  // `_m` that is 0 >= 0, read as "deleted on a tie", so merge-import silently dropped every day that
  // had never been edited since onboarding, whether or not the file carried it.
  let received = null;
  const seeded = { flow: 'medium', cramp: 0, symptoms: [], pmsSymptoms: [] };
  const { act } = await mountDataTab(baseProps({
    days: { '2026-08-01': seeded, '2026-08-02': seeded },
    rawDays: { '2026-08-01': seeded, '2026-08-02': seeded },
    deleted: {},
    onImport: (days) => { received = days; },
  }));

  await pickBackupFile(act, {
    days: { '2026-08-02': { flow: 'heavy', _m: BACKUP_TAKEN }, '2026-06-10': { flow: 'heavy', _m: BACKUP_TAKEN } },
    deleted: {},
  });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 30)); });

  assert.ok(received, 'onImport must have been called');
  assert.equal(received['2026-08-01']?.flow, 'medium', 'a seeded day the file does not carry was dropped');
  assert.equal(received['2026-08-02']?.flow, 'medium', 'a seeded day the file also carries was dropped (local must win)');
  assert.equal(received['2026-06-10']?.flow, 'heavy', 'the file\'s new date is still gained');
});

test('merge-import stores none of the file\'s attachments (their records are replace-only)', async () => {
  // 2026-11-14. Before, «اضافه کن» saved every attachment in the file while the tests and visit records
  // pointing at them stayed behind (replace-only), so the files sat on the device unseen.
  let received = null;
  const { act } = await mountDataTab(baseProps({
    days: { '2026-08-01': { flow: 'medium', _m: 5 } }, rawDays: { '2026-08-01': { flow: 'medium', _m: 5 } },
    onImport: (...args) => { received = args; },
  }));
  const before = Object.keys(await probe.loadAttachments());
  await pickBackupFile(act, {
    days: { '2026-06-10': { flow: 'heavy', _m: BACKUP_TAKEN } }, deleted: {},
    tests: [{ id: 't1', date: '2026-06-01', category: 'other', label: 'HPV', attachmentId: 'att-merge-1', createdAt: 1 }],
    attachments: { 'att-merge-1': { name: 'result.pdf', mime: 'application/pdf', size: 3, addedAt: 1, dataUrl: 'data:application/pdf;base64,AAAA' } },
  });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 50)); });
  assert.ok(received, 'onImport must have been called');
  assert.equal(received[3], undefined, 'merge applies no archive (tests stay replace-only)');
  assert.deepEqual(Object.keys(await probe.loadAttachments()), before, 'no attachment was added by the merge');
});

test('replace-import takes the file wholesale, tombstones included', async () => {
  // Replace has no local side to reconcile and deliberately does NOT go through mergeDays. Pinned
  // so a future "unify the two paths" change has to decide that consciously.
  let received = null;
  const { act } = await mountDataTab(baseProps({
    days: { '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN } },
    rawDays: { '2026-08-01': { flow: 'medium', _m: BACKUP_TAKEN } },
    deleted: { '2026-07-15': DELETED_LATER },
    onImport: (days, del) => { received = { days, del }; },
  }));

  await pickBackupFile(act, {
    days: { '2026-06-10': { flow: 'heavy', _m: BACKUP_TAKEN } },
    deleted: { '2026-05-01': BACKUP_TAKEN },
  });
  // Replace is behind the app's own question (ConfirmDialog.jsx).
  await act(async () => { clickButtonContaining('جایگزین'); await new Promise(r => setTimeout(r, 30)); });
  assert.equal(received, null, 'nothing is replaced before she answers');
  await act(async () => { document.querySelector('.confirm-dialog-yes').click(); await new Promise(r => setTimeout(r, 30)); });

  assert.ok(received, 'onImport must have been called');
  assert.deepEqual(Object.keys(received.days), ['2026-06-10'], 'the file becomes the device');
  assert.deepEqual(Object.keys(received.del), ['2026-05-01'], "the file's tombstones replace the device's");
});

test('a backup picked on a phone with no days logged still asks merge or replace first', async () => {
  // 2026-11-15, a deliberate product decision: before, an empty device replaced silently — but a phone with no days
  // can still hold her profile, PIN and settings, which a replace overwrites. Negative control: put
  // back `if(Object.keys(days).length===0) applyImport(...)` in DataTab.jsx's importBackup.
  let received = null;
  const { act } = await mountDataTab(baseProps({
    days: {}, rawDays: {}, deleted: {},
    onImport: (days, del) => { received = { days, del }; },
  }));
  await pickBackupFile(act, { days: { '2026-06-10': { flow: 'heavy', _m: BACKUP_TAKEN } }, deleted: {} });
  assert.equal(received, null, 'nothing is applied before she chooses');
  assert.ok([...document.querySelectorAll('.drawer-inner button')].some(b => b.textContent.includes('جایگزین')), 'the merge/replace sheet is open');
});

// Saved screening results (2026-12-16). Replace takes the file's list. Merge UNIONS
// (2026-12-16): the profile argument stays free of the field (so nothing REPLACES hers), and the
// file's raw list goes up as the fifth argument for App.jsx to join to the real on-device list
// (mergeScreeningResults, local wins — screening-results.test.js; the real path is ui-smoke).
// Negative controls run 2026-12-16: extracting profile fields on merge too
// (`const profile = extractProfileFields(j)`) fails the first vector; dropping the fifth argument
// fails it too.
const FILE_RESULTS = [
  { id: 'fromFile', toolId: 'phq9', date: '2026-01-02', totalScore: 9, band: 'mild', items: { 9: 2 } },
  { id: 'junk', toolId: 'notATool', date: '2026-01-02', totalScore: 1, band: null },
];

test('merge-import never REPLACES her screening results; it hands the file\'s list up to be unioned', async () => {
  let fields = 'not-called', merge = 'not-called';
  const { act } = await mountDataTab(baseProps({ onImport: (d, del, v, profile, m) => { fields = profile; merge = m; } }));
  await pickBackupFile(act, { days: { '2026-06-10': { flow: 'heavy', _m: BACKUP_TAKEN } }, deleted: {}, screeningResults: FILE_RESULTS });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 30)); });
  assert.notEqual(fields, 'not-called', 'onImport must have been called');
  assert.equal(fields?.screeningResults, undefined, 'a merge never replaces her list');
  assert.deepEqual(merge, { screeningResults: FILE_RESULTS }, 'the file\'s list goes up for the union (sanitized there)');
});

test('merge-import of an OLDER backup (no screeningResults key) has nothing to union', async () => {
  let merge = 'not-called';
  const { act } = await mountDataTab(baseProps({ onImport: (d, del, v, profile, m) => { merge = m; } }));
  await pickBackupFile(act, { days: { '2026-06-11': { flow: 'light', _m: BACKUP_TAKEN } }, deleted: {} });
  await act(async () => { clickButtonContaining('اضافه کن:'); await new Promise(r => setTimeout(r, 30)); });
  assert.equal(merge, undefined);
});

test('replace-import takes the file\'s screening results, sanitized — no answers, no unknown tools', async () => {
  let fields = null;
  const { act } = await mountDataTab(baseProps({ onImport: (d, del, v, profile) => { fields = profile; } }));
  await pickBackupFile(act, { days: {}, deleted: {}, screeningResults: FILE_RESULTS });
  await act(async () => { clickButtonContaining('جایگزین'); await new Promise(r => setTimeout(r, 30)); });
  await act(async () => { document.querySelector('.confirm-dialog-yes').click(); await new Promise(r => setTimeout(r, 30)); });
  assert.deepEqual(fields.screeningResults, [{ id: 'fromFile', toolId: 'phq9', date: '2026-01-02', totalScore: 9, band: 'mild' }]);
});

test('replace-import of an OLDER backup (no screeningResults key) leaves hers untouched', async () => {
  let fields = null;
  const { act } = await mountDataTab(baseProps({ onImport: (d, del, v, profile) => { fields = profile; } }));
  await pickBackupFile(act, { days: {}, deleted: {} });
  await act(async () => { clickButtonContaining('جایگزین'); await new Promise(r => setTimeout(r, 30)); });
  await act(async () => { document.querySelector('.confirm-dialog-yes').click(); await new Promise(r => setTimeout(r, 30)); });
  assert.ok(fields, 'onImport must have been called');
  assert.equal(fields.screeningResults, undefined);
});
