// The mascot's generated art (src/character/art/, src/character/artIndex.js) must be exactly what
// scripts/build-character-art.mjs makes from design/character/ and src/character/looks.js now. A
// drawing edited, a look added, or a generated file hand-edited all fail here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const gen = () => import('../scripts/build-character-art.mjs');

test('the generated mascot art matches its drawings and looks.js (run `node scripts/build-character-art.mjs`)', async () => {
  const { buildFiles, OUT_DIR } = await gen();
  const files = buildFiles();
  const stale = Object.entries(files).filter(([rel, text]) => {
    try { return fs.readFileSync(path.join(ROOT, rel), 'utf8') !== text; } catch { return true; }
  }).map(([rel]) => rel);
  const orphans = fs.readdirSync(path.join(ROOT, OUT_DIR)).map(f => `${OUT_DIR}/${f}`).filter(rel => !(rel in files));
  assert.deepEqual({ stale, orphans }, { stale: [], orphans: [] });
});

test('looks a day can open on are precached chunks; tap and blink drawings are not (names drive vite.config.js and sw.js)', async () => {
  const { artFileName } = await gen();
  const { DAILY_LOOKS, OCCASIONS, allLookIds, precachedLookIds } = await import('../src/character/looks.js');
  const opens = new Set([...Object.values(DAILY_LOOKS).flat(), ...Object.values(OCCASIONS).flatMap(o => [o.day, o.evening])]);
  assert.deepEqual(new Set(precachedLookIds()), opens);
  for (const id of allLookIds()) assert.match(artFileName(id), opens.has(id) ? /^char\./ : /^char-tap\./, id);
  const vite = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8');
  assert.match(vite, /globIgnores: \[[^\]]*'\*\*\/char-tap\.\*\.js'/, 'tap drawings stay out of the precache');
  assert.doesNotMatch(vite, /globIgnores: \[[^\]]*'\*\*\/char\.\*/, 'daily looks must stay in it');
  const sw = fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8');
  const rule = sw.match(/registerRoute\(\(\{ url \}\) => (\/\\\/assets\\\/char-tap[^\n]*?\/)\.test/);
  assert.ok(rule, 'sw.js caches tap drawings on first use');
  const re = eval(rule[1]); // eslint-disable-line no-eval -- the rule's own regex literal, read from source
  assert.ok(re.test('/assets/char-tap.sit-deadpan-flower-B4x_9zQe.js'), 'the rule matches a built tap chunk name');
  assert.ok(!re.test('/assets/char.stand-open-B4x_9zQe.js'), 'and not a daily one');
});

test('a tint is blush if pink anywhere, or grey on her cheeks; grey elsewhere is shade (the blanket folds)', async () => {
  const { tintRole, isGrey } = await gen();
  const square = (x, y) => [[x - 5, y - 5], [x + 5, y - 5], [x + 5, y + 5], [x - 5, y + 5]];
  assert.ok(isGrey('#dedede') && isGrey('#d8d8d8') && !isGrey('#eedcdb') && !isGrey('#e9b8b3'));
  assert.equal(tintRole('#d8d8d8', square(490, 392)), 'blush', 'grey on a cheek (thinking, happy) is blush');
  assert.equal(tintRole('#dedede', square(450, 700)), 'shade', 'grey on the blanket is shade');
  assert.equal(tintRole('#e9b8b3', square(556, 650)), 'blush', 'a pink prop accent far from the face stays pink');
});

test('simplification keeps the outline within tolerance and drops nothing but collinear points', async () => {
  const { simplifyPolygon, parsePath } = await gen();
  const square = [[0, 0], [5, 0.3], [10, 0], [10, 10], [0, 10]];
  assert.deepEqual(simplifyPolygon(square, 1), [[0, 0], [10, 0], [10, 10], [0, 10]]);
  assert.deepEqual(simplifyPolygon(square, 0.1).length, 5, 'a bump bigger than the tolerance stays');
  assert.deepEqual(parsePath('M1,2L3.5,4L5,6Z M7,8L9,10L11,12Z'), [[[1, 2], [3.5, 4], [5, 6]], [[7, 8], [9, 10], [11, 12]]]);
  assert.throws(() => parsePath('M1,2C3,4 5,6 7,8Z'), /unsupported path command C/);
});
