// Structural guards on the storage banner stack (added 2026-08-23, from a real APK screenshot:
// the storagePersistDenied banner filled a quarter of the screen, permanently, with its first
// line rendered under the status bar).
//
// SOURCE-READING, deliberately, same technique and same reason as test/notif-page-stacking.test.js:
//   • The safe-area fix is pure CSS geometry. jsdom does no layout and ui-smoke never loads
//     index.css, so a mounted test cannot tell a banner that clears the status bar from one that
//     does not.
// Each vector pins a claim App.jsx's own comments make. A comment saying "never shown in the APK"
// is worth nothing on its own — it reads as reassurance long after someone has made it false.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const APP = fs.readFileSync(path.join(process.cwd(), 'src/App.jsx'), 'utf8');
const CSS = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
// The comments here deliberately NAME what the code must do, so strip them before asserting on
// the code itself — otherwise the prose documenting a guarantee would satisfy the check for it.
const appCode = APP.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '').replace(/^\s*\/\/.*$/gm, '');

test('SB1 the persist-denied banner stays dismissible', () => {
  // Until 2026-10-29 it was also hidden inside the Capacitor APK, where persist() is always false;
  // that wrapper is gone, so the banner now only needs to be dismissible.
  const m = appCode.match(/storagePersistDenied\s*&&[^\n]*/);
  assert.ok(m, 'the banner render condition should still be a single-line && chain');
  assert.ok(m[0].includes('!persistWarnDismissed'),
    'it must stay dismissible; nothing is wrong RIGHT NOW by this banner\'s own reasoning');
});

test('SB2 the dismissal is session state, not a persisted field', () => {
  // Persisting it would silence a real, recurring risk forever after one tap. It is meant to come
  // back next launch — it just must not sit on top of her calendar all day.
  assert.ok(/useState\(false\)/.test(appCode.match(/persistWarnDismissed[^\n]*/)[0] || ''),
    'persistWarnDismissed must be plain useState');
  assert.ok(!/persistWarnDismissed/.test(appCode.match(/await store\.set\(\{[^\n]*/)?.[0] || ''),
    'persistWarnDismissed must never reach the store payload');
});

test('SB3 banners live in .banner-stack, which carries the top safe-area inset', () => {
  // The banners render above <header className="head">, and .head is the element that carries the
  // app's top inset — so a banner had none and lost its first line behind the status bar.
  assert.ok(appCode.includes('className="banner-stack"'), 'the stack wrapper must exist in App.jsx');
  const css = CSS.replace(/\s+/g, ''); // whitespace-insensitive: this is a selector check, not a formatting one
  assert.match(css, /\.banner-stack>\.storage-banner:first-child\{[^}]*env\(safe-area-inset-top/,
    'the first banner in the stack must clear the status bar');
  assert.match(css, /\.banner-stack:not\(:empty\)\+\.head\{/,
    'and .head must drop its own inset when a banner already applied one, or the two stack up');
});

test('SB4 no banner still carries the old duplicated inline style object', () => {
  // Three byte-identical style blobs differing only in a colour pair; the safe-area rule cannot be
  // expressed inline at all (:first-child has no inline equivalent), which is why they moved.
  assert.ok(!/borderBottom:'1px solid var\(--signal-line\)'/.test(APP)
         && !/borderBottom:'1px solid var\(--violet-line\)'/.test(APP),
    'storage banners should use .storage-banner is-alert / is-info, not inline styles');
});
