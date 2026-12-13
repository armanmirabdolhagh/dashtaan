// scrollIntoViewSafe's `nudge` decision (2026-09-28). jsdom does no layout, so the decision is a
// pure function over a rect and the viewport height, and it is tested directly. The numbers come
// from the Chromium reproduction at 412x915 (an installed Android PWA's height): with the day
// editor already open, tapping another day left its top at 538px and the nav pill at 828px.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function load() {
  const out = await esbuild.build({
    entryPoints: [require('node:path').join(__dirname, '..', 'src', 'lib.js')],
    bundle: true, write: false, format: 'esm', platform: 'node',
  });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
}

test('the reproduced case: editor top at 538 of 915, tall editor => NOT visible enough, so it scrolls', async () => {
  const { isComfortablyVisible } = await load();
  assert.equal(isComfortablyVisible({ top: 538, height: 1400 }, 915), false,
    'only the editor header shows above the nav pill; the old "top in the upper 60%" rule said visible');
});

test('editor already near the top => leave the page alone', async () => {
  const { isComfortablyVisible } = await load();
  assert.equal(isComfortablyVisible({ top: 0, height: 1400 }, 915), true);
  assert.equal(isComfortablyVisible({ top: 200, height: 1400 }, 915), true);
});

test('top edge above the screen => scroll', async () => {
  const { isComfortablyVisible } = await load();
  assert.equal(isComfortablyVisible({ top: -40, height: 1400 }, 915), false);
});

test('below the fold => scroll', async () => {
  const { isComfortablyVisible } = await load();
  assert.equal(isComfortablyVisible({ top: 900, height: 1400 }, 915), false);
});

test('a short target fully visible above the nav => no scroll; the same target under the nav => scroll', async () => {
  const { isComfortablyVisible } = await load();
  assert.equal(isComfortablyVisible({ top: 500, height: 200 }, 915), true);
  assert.equal(isComfortablyVisible({ top: 700, height: 200 }, 915), false,
    'its bottom half sits under the floating nav pill');
});

test('scrollIntoViewSafe with nudge actually calls scrollIntoView in the reproduced case', async () => {
  const { scrollIntoViewSafe } = await load();
  global.window = { innerHeight: 915 };
  let called = 0;
  const node = { getBoundingClientRect: () => ({ top: 538, height: 1400 }), scrollIntoView: () => { called++; } };
  assert.equal(scrollIntoViewSafe(node, { nudge: true }), true);
  assert.equal(called, 1);
  delete global.window;
});

// Self-check (2026-09-28): on a real Android phone the smooth scroll was dropped and nothing moved.
test('self-check: if the smooth scroll moved nothing, it jumps there without animation', async (t) => {
  const { scrollIntoViewSafe } = await load();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  global.window = { innerHeight: 915 };
  const calls = [];
  const node = { isConnected: true, getBoundingClientRect: () => ({ top: 538, height: 1400 }),
    scrollIntoView: opts => { calls.push(opts); } };
  scrollIntoViewSafe(node, { nudge: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].behavior, 'smooth');
  t.mock.timers.tick(1000);
  assert.equal(calls.length, 2, 'the dropped smooth scroll was not retried');
  assert.equal(calls[1].behavior, undefined, 'the retry must be an instant jump, not another smooth scroll');
  delete global.window;
});

test('self-check: if the page moved (the scroll worked, or she scrolled herself), no second scroll', async (t) => {
  const { scrollIntoViewSafe } = await load();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  global.window = { innerHeight: 915 };
  let top = 538;
  const calls = [];
  const node = { isConnected: true, getBoundingClientRect: () => ({ top, height: 1400 }),
    scrollIntoView: opts => { calls.push(opts); top = 0; } };
  scrollIntoViewSafe(node, { nudge: true });
  t.mock.timers.tick(1000);
  assert.equal(calls.length, 1, 'a scroll that worked was repeated');
  delete global.window;
});

test('self-check: a target removed from the page in the meantime is left alone', async (t) => {
  const { scrollIntoViewSafe } = await load();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  global.window = { innerHeight: 915 };
  const calls = [];
  const node = { isConnected: true, getBoundingClientRect: () => ({ top: 538, height: 1400 }),
    scrollIntoView: opts => { calls.push(opts); } };
  scrollIntoViewSafe(node, { nudge: true });
  node.isConnected = false;
  t.mock.timers.tick(1000);
  assert.equal(calls.length, 1);
  delete global.window;
});
