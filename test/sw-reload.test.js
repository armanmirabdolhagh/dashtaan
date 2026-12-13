// Guard: a service-worker controller change reloads the page on an UPDATE, never on the
// first-ever install's claim (src/swReload.js, wired in src/main.jsx).
//
// Until 2026-09-25 main.jsx reloaded on every `controllerchange`, including the one clients.claim()
// fires on a first visit, so every new user's page loaded twice: a visible jump during onboarding.
// Measured with Playwright on a fresh browser profile: 2 loads before the fix, 1 after, and an
// update to a new build still reloads exactly once.
//
// Negative controls (each verified to fail when applied):
//   - deleting the `if (!controlled)` branch in swReload.js      -> "first-ever visit" fails
//   - initialising `controlled = true` regardless of the argument -> "first-ever visit" fails
//   - making the first-claim branch permanent (never set controlled) -> "update later in the
//     same first session" fails
//   - calling reload() before waitForPendingWrites() settles      -> "waits for writes" fails
//   - main.jsx passing `hadController: true`                      -> wiring vector fails

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { createControllerChangeHandler } = require('../src/swReload.js');

const settle = () => new Promise(resolve => setImmediate(resolve));

function harness({ hadController, waitForPendingWrites = () => Promise.resolve() }) {
  const calls = [];
  const onChange = createControllerChangeHandler({
    hadController,
    waitForPendingWrites: () => { calls.push('wait'); return waitForPendingWrites(); },
    reload: () => calls.push('reload'),
  });
  return { onChange, calls, reloads: () => calls.filter(c => c === 'reload').length };
}

test('first-ever visit: the new worker claiming the page does not reload it', async () => {
  const h = harness({ hadController: false });
  h.onChange();
  await settle();
  assert.equal(h.reloads(), 0);
});

test('returning visit: a new worker taking over reloads exactly once', async () => {
  const h = harness({ hadController: true });
  h.onChange();
  await settle();
  assert.equal(h.reloads(), 1);
});

test('update later in the same first session still reloads', async () => {
  const h = harness({ hadController: false });
  h.onChange();            // first claim: ignored
  await settle();
  h.onChange();            // a newer build takes over
  await settle();
  assert.equal(h.reloads(), 1);
});

test('a double-fired event reloads only once', async () => {
  const h = harness({ hadController: true });
  h.onChange();
  h.onChange();
  await settle();
  assert.equal(h.reloads(), 1);
});

test('waits for pending IndexedDB writes before reloading', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const h = harness({ hadController: true, waitForPendingWrites: () => pending });
  h.onChange();
  await settle();
  assert.deepEqual(h.calls, ['wait'], 'reloaded before in-flight writes committed');
  release();
  await settle();
  assert.deepEqual(h.calls, ['wait', 'reload']);
});

test('a failing write-wait does not block the update', async () => {
  const h = harness({ hadController: true, waitForPendingWrites: () => Promise.reject(new Error('stuck')) });
  h.onChange();
  await settle();
  assert.equal(h.reloads(), 1);
});

test('rejects missing callbacks instead of failing silently later', () => {
  assert.throws(() => createControllerChangeHandler({ hadController: true, reload: () => {} }), TypeError);
  assert.throws(() => createControllerChangeHandler({ hadController: true, waitForPendingWrites: () => {} }), TypeError);
});

test('main.jsx wires the handler, reads hadController from the live controller, and has no other listener', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.jsx'), 'utf8');
  assert.match(src, /import\s*\{\s*createControllerChangeHandler\s*\}\s*from\s*'\.\/swReload\.js'/);
  assert.match(src, /addEventListener\('controllerchange',\s*createControllerChangeHandler\(/);
  assert.match(src, /hadController:\s*!!navigator\.serviceWorker\.controller/);
  assert.equal((src.match(/controllerchange/g) || []).length, 1, 'a second controllerchange listener would bypass the guard');
});
