// The masked passphrase dialog (2026-09-07) — closes the KNOWN VIOLATION that had been recorded
// at both call sites since 2026-09-06.
//
// WHAT WAS WRONG. The encrypted-backup passphrase was entered through a native `prompt()`, in
// CLEARTEXT, at export AND restore. `LockSettings.jsx:42` states the rule in this codebase's own
// words — "it must never be entered in cleartext through a native prompt()" — and the decoy PIN was
// moved to a masked two-field flow for exactly that reason. `prompt()` renders in an OS dialog the
// app can neither mask nor position, and under this app's threat model someone may be looking at
// the screen. A strong passphrase read over a shoulder is not a strong passphrase, which is why
// this outranked the strength rule it was recorded beside.
//
// The first vector is the one that matters and it reads the SOURCE, deliberately: "there is no
// `prompt(` left in this file" is a claim no mounted test can make. A rendered test proves the new
// dialog exists; it cannot prove the old path is gone, and a half-migration that left one call site
// on `prompt()` would pass every render assertion below while the leak stayed open at restore.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const SRC = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'DataTab.jsx'), 'utf8');

test('PD1: no native prompt() survives anywhere in DataTab — the leak is closed, not relocated', () => {
  // Strip comments first: this file TALKS about prompt() at length (that is the record of why the
  // dialog exists), and a naive substring search would match the prose and pass forever.
  const code = SRC
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n').filter(l => !l.trim().startsWith('//')).join('\n')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  const calls = code.match(/(^|[^.\w])prompt\s*\(/g) || [];
  assert.equal(calls.length, 0,
    'a native prompt() is still reachable in DataTab.jsx: ' + JSON.stringify(calls));
  // And the replacement is actually wired at BOTH call sites, not just present in the file.
  assert.equal((code.match(/setPassphraseAsk\(\{mode:'export'/g) || []).length, 1);
  assert.equal((code.match(/setPassphraseAsk\(\{mode:'restore'/g) || []).length, 1);
});

let probe = null;
async function mountDialog(mode) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  if (!probe) {
    // PassphraseDialog is module-private on purpose — it has exactly two call sites in this file.
    // Rather than widen its export surface for a test, mount the real DataTab and drive the real
    // button, which is also a stronger claim: it proves the dialog is REACHABLE from the UI, not
    // merely that the component renders when handed props.
    const entry = `
      import React from 'react'; import { act } from 'react';
      import { createRoot } from 'react-dom/client';
      import { DataTab } from '../src/tabs/DataTab.jsx';
      globalThis.__pd = { React, act, createRoot, DataTab };
    `;
    const out = await esbuild.build({
      stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
      bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
      loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    });
    await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    probe = globalThis.__pd;
  }
  const { React, act, createRoot, DataTab } = probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => {
    root.render(React.createElement(DataTab, {
      a: { loggedCount: 0, hasData: false, periodsCount: 0, cycleLength: 28, regularity: 'unknown',
           contraceptionActive: false, contraceptionMethod: null, trackingGoal: 'track' },
      days: {}, rawDays: {}, isDecoy: false,
      lock: { enabled: true }, setLock: () => {},   // the row only renders with a PIN set
      deleted: {}, onImport: () => {}, lastExport: null, setExport: () => {},
      doctorVisits: [], setVisits: () => {}, today: '2026-09-07', calSystem: 'jalali',
      reportInclude: {}, setReportInclude: () => {}, drspEnabled: false, onWipe: () => {}, ping: () => {},
      contraception: null, contraceptionHistory: [], emergencyContraception: null, missedContraceptionDose: null,
      postpartumSince: null, postpartumBreastfeeding: false, postpartumHistory: [], pregnantSince: null,
      profile: null, profileName: '', setProfileName: () => {},
      tests: [], doctors: [], visitRecords: [], mrsAssessments: [],
      onOpenTestsPage: () => {}, onOpenDoctorPage: () => {},
    }));
  });
  // Open the «پشتیبان رمزنگاری‌شده» accordion, then the export or restore button inside it.
  await act(async () => { document.querySelector('.data-row-encrypted .data-row-head').click(); });
  const label = mode === 'export' ? 'دریافت فایل رمزنگاری‌شده' : 'بازیابی از فایل رمزنگاری‌شده';
  const btn = [...document.querySelectorAll('.data-row-encrypted button')].find(b => b.textContent.includes(label));
  assert.ok(btn, `could not find the ${mode} button`);
  // Restore picks the FILE first since 2026-09-25 (the same flow as an encrypted file chosen through
  // the plain restore button), so drive the file picker it creates, then the dialog appears.
  let picker = null;
  const realCreate = document.createElement.bind(document);
  document.createElement = (tag, ...rest) => { const el = realCreate(tag, ...rest); if (tag === 'input') picker = el; return el; };
  await act(async () => { btn.click(); });
  document.createElement = realCreate;
  if (mode === 'restore') {
    assert.ok(picker && typeof picker.onchange === 'function', 'restore must open a file picker');
    await act(async () => { await picker.onchange({ target: { files: [{ text: async () => 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5eg==' }] } }); });
  }
  return { root, act, dom };
}

test('PD2: both fields are type=password — nothing is ever rendered in cleartext', async () => {
  const { root, act } = await mountDialog('export');
  const fields = [...document.querySelectorAll('.drawer input')];
  assert.equal(fields.length, 2, 'export must ask twice — a silent typo makes the backup unopenable forever');
  for (const f of fields) assert.equal(f.type, 'password', 'a passphrase field rendered unmasked');
  // No reveal toggle, deliberately (see PassphraseDialog's comment): it would re-create the exact
  // cleartext exposure this dialog removes, on tap, in front of whoever is watching.
  const toggles = [...document.querySelectorAll('.drawer button')]
    .filter(b => /نمایش|show/i.test(b.textContent));
  assert.equal(toggles.length, 0, 'a "show passphrase" control undoes the fix this dialog is');
  await act(async () => { root.unmount(); });
});

test('PD3: export refuses a mismatch, and refuses a weak passphrase, without calling onSubmit', async () => {
  const { root, act, dom } = await mountDialog('export');
  const [p1, p2] = [...document.querySelectorAll('.drawer input')];
  const setVal = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  const action = () => [...document.querySelectorAll('.drawer button')]
    .find(b => b.textContent.includes('ساختن فایل رمزنگاری‌شده'));

  // Mismatch: caught before the strength rule, because "you typed two different things" is the
  // more useful message even when the first one was also too weak.
  await act(async () => { setVal(p1, 'correcthorse1'); setVal(p2, 'correcthorse2'); });
  await act(async () => { action().click(); });
  assert.ok(document.body.textContent.includes('دو تا رمز یکی نیستن'), 'mismatch not reported');
  assert.ok(document.querySelector('.drawer'), 'the dialog must stay open on a rejected attempt');

  // All digits — the case the strength rule exists for, and the one a user primed by this app's own
  // 4-digit PIN will produce. Long enough to pass the length bar on its own.
  await act(async () => { setVal(p1, '۱۲۳۴۵۶۷۸۹۰۱'); setVal(p2, '۱۲۳۴۵۶۷۸۹۰۱'); });
  await act(async () => { action().click(); });
  assert.ok(document.body.textContent.includes('فقط عدد نباشه'), 'an all-Persian-digit passphrase was accepted');
  assert.ok(document.querySelector('.drawer'), 'the dialog must stay open');
  await act(async () => { root.unmount(); });
});

test('PD4: restore asks ONCE and validates nothing — old weak backups must still open', async () => {
  // The deliberate asymmetry, and the one most likely to be "fixed" into a regression by someone
  // tidying up: applying the strength rule here would lock a user out of a file she made before
  // 2026-09-06, to no benefit — a validator cannot retroactively strengthen a passphrase that has
  // already encrypted a file.
  const { root, act, dom } = await mountDialog('restore');
  const fields = [...document.querySelectorAll('.drawer input')];
  assert.equal(fields.length, 1, 'restore must ask once — a repeat field there is friction with nothing behind it');
  assert.equal(fields[0].type, 'password');

  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(fields[0], '123');           // 3 digits: fails BOTH export rules
    fields[0].dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await act(async () => {
    [...document.querySelectorAll('.drawer button')]
      .find(b => b.textContent.includes('بازیابی از فایل رمزنگاری‌شده')).click();   // file is now chosen FIRST (2026-09-25)
  });
  // Accepted: the dialog closed rather than showing a strength complaint.
  assert.ok(!document.body.textContent.includes('حداقل ۱۰ کاراکتر'),
    'restore applied the export strength rule — old backups would stop opening');
  await act(async () => { root.unmount(); });
});

test('PD5: the export rule is stated BEFORE she types, and names both halves', async () => {
  // Being rejected after finishing is a worse experience than being told the rule up front, and the
  // "not only digits" half is the one a user will not guess — this app taught her a 4-digit PIN.
  const { root, act } = await mountDialog('export');
  const text = document.querySelector('.drawer').textContent;
  assert.ok(text.includes('۱۰'), 'the length requirement must be visible before submitting');
  assert.ok(text.includes('فقط عدد نباشه'), 'the not-only-digits half must be visible too');
  assert.ok(text.includes('هیچ راهی برای باز کردن فایل نیست'),
    'the no-recovery warning is why the dialog asks twice; it must be on screen');
  await act(async () => { root.unmount(); });
});
