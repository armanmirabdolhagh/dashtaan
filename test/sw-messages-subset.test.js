const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// WHAT THIS FILE PROTECTS (2026-09-13).
//
// `src/messages.sw.fa.js` is a GENERATED 239-key projection of messages.fa.js, statically imported
// by sw.js so the service worker stops carrying and re-parsing the full 292 kB Persian bundle on
// every push and every periodic background sync. Three separate things have to stay true, and each
// fails SILENTLY on its own:
//
//   1. The generated file must match its generator. Otherwise it goes stale and the worker renders
//      a key that no longer exists, or misses one that now does.
//   2. Its values must be byte-identical to messages.fa.js. It is a projection, not a second source
//      of truth, and clinical copy must never diverge between the app and a notification.
//   3. The two wiring points must stay in place — vite.config.js's service-worker-only stub plugin
//      and sw.js's guarded registerBundle. Deleting EITHER breaks nothing visibly: the app still
//      works, the tests still pass, the notifications still render, and the worker silently goes
//      back to carrying 292 kB. That is precisely the "a guard with no guard of its own decays
//      silently" failure this repo has already had once with the param-sweep anchors.

const ROOT = path.resolve(__dirname, '..');
const GENERATED = path.join(ROOT, 'src/messages.sw.fa.js');

test('messages.sw.fa.js is exactly what scripts/build-sw-messages.cjs produces', () => {
  const fresh = execFileSync('node', ['scripts/build-sw-messages.cjs', '--check'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const committed = fs.readFileSync(GENERATED, 'utf8');
  assert.equal(committed, fresh,
    'src/messages.sw.fa.js is out of date (or was hand-edited). Run:\n' +
    '  node scripts/build-sw-messages.cjs\n' +
    'This is not a formatting nit — a stale subset means the service worker renders a raw key ' +
    'like «notif.periodAlert.title» on someone\'s lock screen.');
});

test('every key in the subset is a VERBATIM copy of messages.fa.js', async () => {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  const { SW_MESSAGES_FA } = await import('../src/messages.sw.fa.js');
  const keys = Object.keys(SW_MESSAGES_FA);
  assert.ok(keys.length > 100, `expected a substantial subset, got ${keys.length} keys — the ` +
    'generator has probably stopped matching and is emitting almost nothing');
  assert.ok(keys.length < Object.keys(MESSAGES_FA).length,
    'the subset is the whole bundle — the generator is no longer excluding the per-locale data ' +
    'modules, so every key is matching itself and the saving is gone');
  const drifted = keys.filter(k => SW_MESSAGES_FA[k] !== MESSAGES_FA[k]);
  assert.deepEqual(drifted, [],
    'these keys differ from messages.fa.js. The subset is a projection, never a second source of ' +
    'truth — reviewed clinical copy must not fork between the app and a notification.');
});

test('the notification keys the worker actually renders are present', async () => {
  const { SW_MESSAGES_FA } = await import('../src/messages.sw.fa.js');
  // Sampled deliberately across the worker's distinct text paths rather than one family: the
  // period/PMS pushes, the personalized-symptom variant, the daily quote, and the stale-app
  // data-loss warning. A generator that quietly stopped walking one module would keep the others.
  for (const key of ['notif.periodAlert.title', 'notif.pmsAlert.title', 'notif.dailyQuote.title',
                     'notif.periodAlert.body.personalized', 'notif.staleAppWarning.title']) {
    assert.ok(Object.hasOwn(SW_MESSAGES_FA, key),
      `${key} is missing from the service worker's bundle — that notification would render its ` +
      'raw key on the lock screen');
  }
});

test('keys reached through a data catalog are present, not just literal t() arguments', async () => {
  const { SW_MESSAGES_FA } = await import('../src/messages.sw.fa.js');
  // This is the case a hand-written "just the notif.* keys" list got wrong, which is why the
  // generator takes every string literal that is a real key rather than looking for t() calls.
  // content.jsx's REGULARITY_LABELS holds its keys under plain names (`irregular:`), with no `Key`
  // suffix and no t() call anywhere near them, so a smarter scanner missed four live keys.
  for (const key of ['regularity.label.irregular', 'regularity.label.unknown']) {
    assert.ok(Object.hasOwn(SW_MESSAGES_FA, key), `${key} missing — the generator has narrowed`);
  }
});

test('the two wiring points still exist — each is silent when removed', () => {
  const viteConfig = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8');
  assert.match(viteConfig, /buildPlugins:\s*\{\s*vite:\s*\[\s*stripFaBundleFromServiceWorker\(\)/,
    'vite.config.js no longer passes the stub plugin to the service-worker build. Nothing will ' +
    'appear broken: sw.js will simply go back to inlining the full 292 kB Persian bundle.');

  // WHERE it sits is load-bearing, and this is the assertion that would have saved two builds.
  //
  // vite-plugin-pwa destructures `buildPlugins` from `options.injectManifest`. Placed at the
  // VitePWA top level it is an unknown key: silently discarded, no warning, build succeeds, plugin
  // never runs. sw.mjs sat at 567 kB — full bundle plus subset — through two green builds because
  // of it. The plugin's own buildStart/buildEnd throws CANNOT catch this: a plugin that is never
  // registered never gets to report anything. So the check has to be structural, here.
  const injectAt = viteConfig.indexOf('injectManifest: {');
  assert.ok(injectAt > 0, 'injectManifest block not found in vite.config.js');
  let depth = 0, end = -1;
  for (let i = viteConfig.indexOf('{', injectAt); i < viteConfig.length; i += 1) {
    if (viteConfig[i] === '{') depth += 1;
    else if (viteConfig[i] === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
  }
  assert.ok(end > injectAt, 'could not brace-match the injectManifest block');
  assert.ok(viteConfig.slice(injectAt, end).includes('buildPlugins:'),
    'buildPlugins must be nested INSIDE injectManifest — vite-plugin-pwa reads it from ' +
    'options.injectManifest, and at the top level it is silently ignored, which ships a service ' +
    'worker carrying both the full bundle and the subset with no error anywhere');
  assert.match(viteConfig, /export const MESSAGES_FA = undefined/,
    'the stub must export `undefined`, not `{}` — i18n.js needs the `fa` key ABSENT from BUNDLES, ' +
    'and an own-property holding undefined reads as present to Object.hasOwn');

  // THE CHECK THAT WAS MISSING THE FIRST TIME, and it cost a bad build.
  //
  // The original stub required the importer to end in `/src/i18n.js`. It never matched. The build
  // SUCCEEDED, every test passed, notifications rendered correctly — and sw.mjs quietly grew from
  // 530 kB to 567 kB, shipping the full Persian bundle AND the subset. The only symptom was a
  // number in a build log nobody had a reason to re-read.
  //
  // Asserting the plugin is *present in the config* could never have caught that: it was present.
  // So the plugin now fails the build if it starts and never matches, and this asserts that
  // self-check still exists. A stub that silently does nothing must not be a shippable state.
  assert.match(viteConfig, /if \(stubbed === 0\) \{\s*throw new Error\(/,
    'the fa-stub plugin must FAIL THE BUILD when it matches nothing. Without that, a stub that ' +
    'silently stops working ships a service worker LARGER than before the optimisation and ' +
    'nothing anywhere reports it.');
  assert.match(viteConfig, /if \(!active\) \{\s*throw new Error\(/,
    'the plugin must also fail the build if vite-plugin-pwa never starts it — that is a different ' +
    'failure (wrong option name for the installed version) with the identical silent symptom');

  // The worker must stay a SINGLE file. vite-plugin-pwa hardcodes the deprecated
  // `inlineDynamicImports: true` to achieve that; the plugin swaps in `codeSplitting: false`, which
  // is the same switch under rolldown's supported name. If that assignment is ever dropped and
  // upstream has also dropped the old key, the worker silently splits into chunks.
  assert.match(viteConfig, /output\.codeSplitting = false/,
    'the service-worker build must pin codeSplitting: false — it is what keeps sw.js one file');

  const sw = fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8');
  assert.match(sw, /import \{ SW_MESSAGES_FA \} from '\.\/messages\.sw\.fa\.js'/,
    'sw.js must statically import the subset — a fetch would render raw keys for an offline ' +
    'Persian user, which is the whole reason this is a generated file and not a ?url asset');
  assert.match(sw, /if \(!isBundleLoaded\('fa'\)\) registerBundle\('fa', SW_MESSAGES_FA\)/,
    'the registration must stay GUARDED: outside the service-worker build the stub does not apply, ' +
    'so an unconditional call downgrades the complete Persian bundle to the subset');

  const i18n = fs.readFileSync(path.join(ROOT, 'src/i18n.js'), 'utf8');
  assert.match(i18n, /const BUNDLES = MESSAGES_FA \? \{ fa: MESSAGES_FA \} : \{\}/,
    'i18n.js must tolerate a stubbed MESSAGES_FA, or the service-worker build throws on boot');
});
