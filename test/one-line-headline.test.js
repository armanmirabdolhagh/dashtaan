// fitOneLine.js (used by OneLineHeadline.jsx) (2026-12-06): the Calendar's cycle-day headline stays on one line
// and shrinks to fit beside the mascot, floor 0.6 (the Android port's MinHeadlineScale), wrapping only
// if even the floor overflows. jsdom does no layout, so the element is a fake whose scrollWidth follows
// the font size the function sets — the one relation the rule depends on.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function load() {
  const out = await esbuild.build({ entryPoints: [require('path').join(__dirname, '../src/fitOneLine.js')],
    bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react'], jsx: 'transform' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}

// A line `textAtBase` px wide at a 30px CSS size, in a box `box` px wide; width scales with font size.
function fakeLine(textAtBase, box) {
  const BASE = 30;
  const el = { style: { fontSize: '', whiteSpace: '' }, clientWidth: box };
  Object.defineProperty(el, 'scrollWidth', { get() {
    const fs = el.style.fontSize ? parseFloat(el.style.fontSize) : BASE;
    return el.style.whiteSpace === 'normal' ? Math.min(box, textAtBase * fs / BASE) : textAtBase * fs / BASE;
  } });
  return { el, style: () => ({ fontSize: el.style.fontSize || `${BASE}px` }) };
}

test('a headline that fits keeps the CSS size: Persian and English never change', async () => {
  const { fitOneLine } = await load();
  const { el, style } = fakeLine(178, 203);
  assert.equal(fitOneLine(el, style), 1);
  assert.equal(el.style.fontSize, '');
  assert.equal(el.style.whiteSpace, '');
});

test('a headline too long for its box shrinks until it fits, on one line (Arabic at 390px)', async () => {
  const { fitOneLine } = await load();
  const { el, style } = fakeLine(254, 209);
  const scale = fitOneLine(el, style);
  assert.ok(scale < 1 && scale >= 0.6, `scale ${scale}`);
  assert.ok(el.scrollWidth <= el.clientWidth, `still overflows: ${el.scrollWidth} > ${el.clientWidth}`);
  assert.equal(el.style.whiteSpace, '', 'it fits, so it stays on one line');
});

test('never below 0.6 of the CSS size; past that it wraps rather than run under the mascot', async () => {
  const { fitOneLine, MIN_HEADLINE_SCALE } = await load();
  assert.equal(MIN_HEADLINE_SCALE, 0.6);
  const { el, style } = fakeLine(400, 150);
  assert.equal(fitOneLine(el, style), 0.6);
  assert.equal(parseFloat(el.style.fontSize), 18);
  assert.equal(el.style.whiteSpace, 'normal');
});

test('a refit starts from the CSS size, so a wider screen grows the headline back', async () => {
  const { fitOneLine } = await load();
  const { el, style } = fakeLine(254, 209);
  fitOneLine(el, style);
  el.clientWidth = 300;
  assert.equal(fitOneLine(el, style), 1);
  assert.equal(el.style.fontSize, '');
});

test('no layout (jsdom, a hidden tab): leaves the element alone', async () => {
  const { fitOneLine } = await load();
  const { el, style } = fakeLine(254, 0);
  assert.equal(fitOneLine(el, style), 1);
  assert.equal(el.style.fontSize, '');
});

test('Calendar renders the cycle-day headline through OneLineHeadline', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../src/tabs/Calendar.jsx'), 'utf8');
  assert.match(src, /<OneLineHeadline className="cycle-headline"><T id="calendar\.headline\.cycleDay"/);
});
