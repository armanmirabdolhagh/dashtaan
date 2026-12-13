// Lists and notes are joined with the ACTIVE language's punctuation, from the bundle, on every platform.
// A literal Persian «، » or «؛ » used as a joiner gives an English, Spanish or French user Persian
// punctuation; it shipped in importers.js, the medical report and the import drawer, and each native
// port had copied it (fixed 2026-11-29). Picking by script direction, as AnalysisModel does, is fine:
// it is not a joiner literal on its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIRS = [
  ['src', /\.(js|jsx)$/],
  ['ios-native/Dashtan', /\.swift$/],
  ['android-native/app/src/main/java', /\.kt$/],
];
// The bundles are where these characters belong.
const SKIP = /(^|\/)messages[^/]*\.js$|\/messages\//;
// A joiner literal: join('، '), joined(separator: "، "), joinToString("، "), or «؛ » glued after an
// interpolation (`${a}؛ ${b}`, "\(a)؛ \(b)", "${a}؛ $b").
const PATTERNS = [
  /\bjoin\(\s*['"`][،؛]\s*['"`]\s*\)/,
  /\bjoined\(separator:\s*"[،؛]\s*"\)/,
  /\bjoinToString\(\s*"[،؛]\s*"/,
  /(\}|\))[،؛] (\$|\\\()/,
];

function* files(dir, ext) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p, ext);
    else if (ext.test(name)) yield p;
  }
}

function offenders() {
  const out = [];
  for (const [rel, ext] of DIRS) {
    let dir = path.join(ROOT, rel);
    try { statSync(dir); } catch { continue; } // a partial checkout: the other platforms still count
    for (const file of files(dir, ext)) {
      const relFile = path.relative(ROOT, file);
      if (SKIP.test(relFile)) continue;
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (PATTERNS.some(re => re.test(line))) out.push(`${relFile}:${i + 1}: ${line.trim().slice(0, 120)}`);
      });
    }
  }
  return out;
}

test('no hardcoded Persian «، » or «؛ » joins a list or a note, on any platform', () => {
  assert.deepEqual(offenders(), [], 'Use a per-surface separator key (e.g. phaseChip.usualSymptoms.separator).');
});

test('the scan still sees a joiner literal (negative control on the patterns)', () => {
  const samples = [
    "x.join('، ')", 'x.joined(separator: "، ")', 'x.joinToString("، ") { it }',
    '`${a}؛ ${b}`', '"\\(a)؛ \\(b)"', '"${a}؛ $b"',
  ];
  for (const s of samples) assert.ok(PATTERNS.some(re => re.test(s)), s);
  // Direction-picked punctuation is allowed.
  assert.ok(!PATTERNS.some(re => re.test('let sep = rtl ? "، " : ", "')));
});
