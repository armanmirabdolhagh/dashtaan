// Regression coverage for PrivacyPolicy — added 2026-08-23 alongside the i18n migration of this
// component. There was
// no dedicated test before this pass. Same mounting technique as drsp-card.test.js.
//
// These vectors intentionally assert the CLAIMS themselves, not just "something rendered" — the
// whole point of doing this region last and carefully is that a future edit which silently
// weakens one of these sentences should fail a test, not just look fine in a screenshot.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountPrivacyPolicy(onClose) {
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
    import { PrivacyPolicy } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, PrivacyPolicy };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, PrivacyPolicy } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(PrivacyPolicy, { onClose: onClose || (() => {}) })); });
  return { root, act };
}

test('PrivacyPolicy: renders the dialog with the correct title and aria-label', async () => {
  const { root, act } = await mountPrivacyPolicy();
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog, 'dialog should mount');
  assert.equal(dialog.getAttribute('aria-label'), 'حریم خصوصی');
  assert.ok(document.querySelector('.drawer-title').textContent.includes('حریم خصوصی'));
  await act(async () => { root.unmount(); });
});

test('PrivacyPolicy: the no-collection claim renders intact', async () => {
  const { root, act } = await mountPrivacyPolicy();
  assert.ok(document.body.textContent.includes('دشتان هیچ داده‌ی سیکل یا سلامتی‌ای از شما جمع‌آوری، ذخیره یا ارسال نمی‌کند'),
    'the core no-collection claim must render verbatim');
  await act(async () => { root.unmount(); });
});

test('PrivacyPolicy: all six list-item claims render, each with its bold label intact', async () => {
  const { root, act } = await mountPrivacyPolicy();
  const items = [...document.querySelectorAll('li')].filter(li => !li.closest('.crisis-lines')); // the help lines are their own list
  assert.equal(items.length, 6, 'exactly six privacy claims should render');
  const labels = ['بدون حساب کاربری', 'بدون اتصال اینترنتی برای کارکرد اصلی برنامه', 'همه‌چیز فقط روی همین گوشی',
    'بدون ردیابی یا تحلیل رفتار', 'گزارش خطا فقط روی خود دستگاه', 'محتوای اعلان‌ها از روی صفحه‌قفل قابل پنهان‌سازی‌ست'];
  labels.forEach((label, i) => {
    assert.ok(items[i].querySelector('b').textContent === label, `item ${i} label mismatch: got "${items[i].querySelector('b').textContent}"`);
  });
  await act(async () => { root.unmount(); });
});

test('PrivacyPolicy: the push-relay disclosure names the server and states it cannot see cycle/health data', async () => {
  const { root, act } = await mountPrivacyPolicy();
  const text = document.body.textContent;
  // UPDATED 2026-09-06 (D1): asserted «اختیاری، خاموش‌به‌طور‌پیش‌فرض» — the claim that was false for
  // a month. Note this vector could not have caught that: it pinned the string, and the string
  // rendered perfectly. Pinning copy proves it reaches the screen, never that it is true. The three
  // vectors at the bottom of this file are the ones that compare it against App.jsx.
  assert.ok(text.includes('اعلان پس‌زمینه از طریق سرور (روشن به‌طور پیش‌فرض)'), 'push-relay section title must render');
  assert.ok(text.includes('تنها قابلیت دشتان که با یک سرور حرف می‌زند'), 'the "only feature that talks to a server" claim must render');
  assert.ok(text.includes('Cloudflare'), 'the relay provider must be named');
  await act(async () => { root.unmount(); });
});

test('PrivacyPolicy: the close button renders and fires onClose', async () => {
  let closed = false;
  const { act } = await mountPrivacyPolicy(() => { closed = true; });
  const closeBtn = [...document.querySelectorAll('button')].find(b => b.textContent === 'بستن');
  assert.ok(closeBtn, 'close button should render with the expected label');
  await act(async () => { closeBtn.click(); });
  assert.equal(closed, true, 'clicking the close button must call onClose');
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// THE CLAIM MUST MATCH THE CODE (added 2026-09-06, decision D1).
//
// This file was already written to assert the CLAIMS rather than "some text rendered", which was
// the right instinct and still missed the actual failure: for a month the policy said the push
// relay was «خاموش‌به‌طور‌پیش‌فرض» (off by default) while `App.jsx` shipped `pushRelay:true` AND an
// effect specifically written to make that default take effect on first run. Every assertion here
// passed the whole time, because a claim can be rendered perfectly and still be false.
//
// A privacy policy is not prose about the app — it is a statement of what the code does, so the
// only guard worth having compares the two. These read App.jsx's real default and the real shipped
// strings, in both bundles.
//
// If you flip the default back to false, these fail. That is the point: the failure tells you the
// user-facing promise now needs changing too, in the same commit, which is the step that was
// missed on 2026-08-06+1.
const fs = require('fs');
const path = require('path');

function appDefaultPushRelay() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  // Anchored on the neighbouring `staleAppWarning` key so this matches the three DEFAULTS literals
  // (useState initialiser, the load-effect merge for returning users, wipeAll's `fresh`) and NOT
  // every assignment. A bare /pushRelay\s*:\s*(true|false)/ also catches the subscribe effect's
  // failure handler (`pushRelay: false` when the browser refuses the subscription) — which is not a
  // default at all, and flagging it as one was this guard's own first bug. That handler is correct
  // behaviour and deliberately out of scope: turning the switch off when it cannot work sends LESS
  // to the server, never more, so it cannot make the policy's claim false.
  const matches = [...src.matchAll(/pushRelay\s*:\s*(true|false)\s*,\s*staleAppWarning/g)].map(m => m[1]);
  assert.ok(matches.length >= 3,
    `expected pushRelay's default in exactly the 3 defaults literals (useState, load merge, wipeAll fresh), found ${matches.length}`);
  assert.equal(new Set(matches).size, 1,
    `App.jsx disagrees with itself about pushRelay's default: ${matches.join(', ')} — a new user, a ` +
    'returning user and a wiped device would get different answers, and the policy can only describe one');
  return matches[0] === 'true';
}

test('privacy policy: the stated default matches App.jsx\'s actual default (fa)', () => {
  const on = appDefaultPushRelay();
  const fa = require('../src/messages.fa.js').MESSAGES_FA;
  const title = fa['privacyPolicy.pushRelay.title'];
  const body = fa['privacyPolicy.pushRelay.body'];
  assert.ok(title && body, 'the push-relay policy strings must exist');

  // «خاموش» = off, «روشن» = on. The title carries the claim; the body must not contradict it.
  const saysOff = title.includes('خاموش');
  const saysOn = title.includes('روشن');
  assert.notEqual(saysOff, saysOn, 'the title must state exactly one of on/off, not both or neither');
  assert.equal(saysOn, on,
    on ? 'App.jsx defaults pushRelay ON but the fa policy title says it is off — the exact false ' +
         'claim this guard exists for. Fix the copy, not this test.'
       : 'App.jsx defaults pushRelay OFF but the fa policy title says it is on.');

  // The body's conditional framing is the subtler half: «اگر روشنش کنید» ("if you turn it on")
  // describes an opt-in feature and is false while the default is true, even with a correct title.
  if (on) assert.ok(!body.includes('اگر روشنش کنید'),
    'the fa body still says "if you turn it on" while it is on by default');
});

test('privacy policy: the stated default matches App.jsx\'s actual default (ar)', () => {
  const on = appDefaultPushRelay();
  const ar = require('../src/messages.ar.js').MESSAGES_AR;
  const title = ar['privacyPolicy.pushRelay.title'];
  assert.ok(title, 'the ar push-relay title must exist — ar is a registered, reviewed bundle');
  const saysOff = title.includes('مُطفأ');   // off
  const saysOn = title.includes('مُفعَّل');   // on
  assert.notEqual(saysOff, saysOn, 'the ar title must state exactly one of on/off');
  assert.equal(saysOn, on, 'the ar policy title disagrees with App.jsx\'s actual default');
});

test('privacy policy: PRIVACY.fa.md agrees with the in-app policy about the default', () => {
  // Two documents, one fact. They drifted for a month; nothing compared them.
  const on = appDefaultPushRelay();
  const md = fs.readFileSync(path.join(__dirname, '..', 'PRIVACY.fa.md'), 'utf8');
  const heading = md.split('\n').find(l => l.startsWith('## اعلان پس‌زمینه از طریق سرور'));
  assert.ok(heading, 'PRIVACY.fa.md must carry the push-relay section heading');
  assert.equal(heading.includes('روشن'), on, 'PRIVACY.fa.md\'s heading disagrees with App.jsx');
  assert.ok(!md.includes('یک قابلیت اختیاری و خاموش‌به‌طور‌پیش‌فرض وجود دارد'),
    'the plain-language summary still claims an off-by-default optional feature');
  // The broken-promise disclosure is deliberate and must not be quietly tidied away later.
  assert.ok(md.includes('یک بار این قول رعایت نشد'),
    'PRIVACY.fa.md must keep disclosing that the update-before-shipping promise was missed once');
});

test('privacy policy: the ENGLISH policy (PRIVACY.md) agrees with App.jsx about the default', () => {
  // ADDED 2026-09-19. The three vectors above compare the Persian and Arabic claims against
  // App.jsx's real default; NOTHING compared the English summary, which is the section written for
  // app-store reviewers and partners. That is why it still read "opaque push tokens, opt-in, off by
  // default" for two weeks after D1 corrected every other copy of the same fact — a correction
  // reached three places and the one unguarded place kept the false claim.
  const on = appDefaultPushRelay();
  const md = fs.readFileSync(path.join(__dirname, '..', 'PRIVACY.md'), 'utf8');
  const english = md;
  assert.ok(/^# Dashtaan — Privacy policy/m.test(english), 'PRIVACY.md must be the English policy');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'PRIVACY.fa.md')), 'the Persian policy must sit beside it');

  // The section states the CURRENT default more than once and also quotes the historical wrong
  // claim. Drop the lines that are explicitly reporting the past, then require what is left to be
  // unanimous — an earlier version of this guard only failed when EVERY copy was changed at once,
  // which is not a regression anyone would actually make.
  const current = english.split('\n')
    .filter(l => !/this line said|stated the feature was/i.test(l))
    .join('\n');

  assert.ok(!/off by default/i.test(current),
    'the English summary makes a present-tense off-by-default claim about the push relay');
  assert.equal(/\bON by default\b/i.test(current), on,
    "the English summary's stated default disagrees with App.jsx");
  assert.ok(!/opt-in/i.test(current),
    'the English summary still calls the push relay opt-in');

  // The broken-promise disclosure must exist in English too, not only in the Persian change-log:
  // this section is what a reviewer or partner reads, and it previously asserted the opposite.
  assert.ok(/not\*{0,2}\s+disclosed accurately before it shipped/i.test(english),
    'the English summary must keep disclosing that the pre-ship disclosure was inaccurate');
});
