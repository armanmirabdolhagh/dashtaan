// The service worker must not carry the message bundles (added 2026-09-12).
//
// WHAT WENT WRONG, so the guard is legible. sw.js reaches i18n.js through notifications.js, and
// vite-plugin-pwa's injectManifest build hardcodes `output.inlineDynamicImports: true` — its types
// even Omit 'output' from user rollupOptions, so config cannot reach it. Every `import()` in the
// worker's module graph is therefore inlined. When i18n.js declared the locale loaders itself, that
// meant all seven bundles landed inside sw.js: 1,710,823 bytes, ~9,000 message keys, re-parsed on
// EVERY service-worker startup — every push, every periodic background sync — on the low-end
// Android phones this app targets. Nothing failed; it was just slow in a place nobody looks.
//
// The fix moved the loaders to the entry points: main.jsx registers `import()` ones, sw.js
// registers `fetch` ones against `?url` JSON assets, and i18n.js has no dynamic import at all.
// sw.js is 508 KB now.
//
// This guard exists because the regression is INVISIBLE. Adding one `import()` to any module the
// worker transitively reaches — or moving the loaders back into i18n.js for tidiness — silently
// re-inlines everything, and every test in this suite still passes. Both checks below are on the
// BUILD OUTPUT for that reason: the source looks identical either way.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');

// One build, shared by both vectors. Built to a scratch dir because `npm run build` throws EPERM on
// the mounted filesystem after succeeding (see AGENTS.md's sandbox notes) and would leave a stale
// dist/ behind.
let OUT = null;
function build() {
  if (OUT) return OUT;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashtan-swtest-'));
  execFileSync('npx', ['vite', 'build', '--outDir', dir, '--emptyOutDir'], { cwd: ROOT, stdio: 'pipe' });
  OUT = dir;
  return OUT;
}

// Generous on purpose. The point is to catch a bundle re-inlining — which moves this by ~1.2 MB —
// not to police ordinary growth in the worker's own logic, which would make the number a chore that
// gets raised without thought. sw.js was 508 KB when this was written.
const SW_MAX_BYTES = 900 * 1024;

test('sw.js does not contain the locale message bundles', { timeout: 180000 }, () => {
  const sw = fs.readFileSync(path.join(build(), 'sw.js'), 'utf8');

  // The structural check, and the one that actually names the failure: message keys are distinctive
  // three-segment dotted strings used as object keys. Persian is expected — messages.fa.js is a
  // static import because t() falls back to it synchronously — so this counts against a ceiling
  // rather than requiring zero. One bundle is ~1,850 keys; seven is ~9,000.
  const keys = (sw.match(/"[a-z][A-Za-z]+\.[a-z][A-Za-z]+\.[a-zA-Z0-9]+"\s*:/g) || []).length;
  assert.ok(keys < 3000,
    `sw.js contains ${keys} message keys. One bundle (the Persian fallback) is ~1,850; ${keys} means ` +
    'several locales have been inlined again. Something in the service worker\'s module graph gained ' +
    'an import() — vite-plugin-pwa inlines every one of them. Register loaders at the entry point ' +
    'instead (see sw.js and main.jsx).');
});

test('sw.js stays under its size ceiling', { timeout: 180000 }, () => {
  const bytes = fs.statSync(path.join(build(), 'sw.js')).size;
  assert.ok(bytes < SW_MAX_BYTES,
    `sw.js is ${(bytes / 1024).toFixed(0)} KB, over the ${(SW_MAX_BYTES / 1024).toFixed(0)} KB ceiling. ` +
    'This file is re-parsed on every push and every periodic background sync, so its size is a ' +
    'battery and latency cost on exactly the phones least able to pay it.');
});

test('the per-locale assets stay OUT of the precache manifest', { timeout: 180000 }, () => {
  // Precaching them would ship every locale to every install, which is what splitting them was for.
  // The manifest is injected into sw.js, so it is readable from the built file.
  const sw = fs.readFileSync(path.join(build(), 'sw.js'), 'utf8');
  const precached = [...sw.matchAll(/"(?:\.\/)?(assets\/[^"]+)"/g)].map(m => m[1]);
  const leaked = precached.filter(u =>
    /\/(wiki|screening|messages)\.[a-z]{2}-/.test(u) || /\/(ar|ur|ps|en|es|fr)-[A-Za-z0-9_-]+\.json$/.test(u));
  assert.deepEqual(leaked, [],
    `these per-locale assets are in the precache manifest and should be in vite.config.js's ` +
    `globIgnores: ${leaked.join(', ')}`);
});
