#!/usr/bin/env node
// Measure the remaining fa/ar/en i18n backlog: Persian/Arabic-range codepoints on non-comment
// lines in files that are NOT locale bundles.
//
// WHY THIS IS A SCRIPT AND NOT A SHELL PIPELINE IN A DOC
// -----------------------------------------------------
// the i18n migration plan used to carry the measurement as an inline pipeline with a
// HARDCODED exclusion regex. Between 2026-09-05 and 2026-09-14 six locale modules landed that the
// regex did not know about — content.ur.js, content.ps.js, screening.ps.js, screening.ur.js,
// gamesContent.ur|ps.js, src/messages/*.json — so running the documented command returned 2,091
// lines against a recorded 156 and read as catastrophic regression. The real figure was 80.
//
// The measuring instrument decayed exactly the way §8 was written to catch the code decaying.
// A guard with no guard of its own decays silently — so the exclusion set is now DERIVED, not
// listed:
//
//   1. Any file whose basename ends in a locale suffix (`.fa.js`, `.ar.jsx`, `.ps.json`, `.pt-BR.js`)
//      — a two-or-three-letter segment, optionally with a region, before the extension.
//   2. Anything under src/messages/.
//   3. Any file that a script under scripts/ WRITES (parsed out of its writeFileSync calls) —
//      i.e. generated output, established from the generator rather than from the file's own prose.
//   4. A short, REASONED list of data modules (below) that are not migration targets.
//
// Rules 1-3 mean a NEW locale bundle or a newly generated file is excluded the day it lands,
// without anyone remembering to edit this file. Only rule 4 can go stale, and it is three entries.
//
// ⚠️ Rule 3 was first written as "carries a DO-NOT-EDIT header in its first 40 lines" and that was
// WRONG in the most instructive way: src/screening/screeningMeta.js's own header says «GENERATED
// from the website (see their own "DO NOT EDIT" header)» — it DESCRIBES its generated siblings and
// is itself the hand-edited app-side file where additions belong. The rule matched prose ABOUT the
// rule and silently hid 23 real backlog lines. Asking the generator what it writes cannot make that
// mistake. Same shape as a guard that passes on its own input.
//
// Usage:  node scripts/i18n-backlog.cjs          (prints per-file counts and the total)
// Also exports { measure } so test/i18n-backlog.test.js can assert the instrument still works.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

// Rule 4 — data modules, not migration targets. Each needs a reason.
const DATA_MODULES = {
  'src/defaultDoctors.js': 'seed data: real clinic/doctor names, not UI copy',
  'src/wiki/wikiIllustrations.jsx': 'generated illustration labels for the Wiki tab',
  'src/games/gamesContent.jsx': 'per-locale data module by design',
};

const LOCALE_SUFFIX = /\.[a-z]{2,3}(-[A-Z]{2})?\.(js|jsx|json)$/;
const PERSIAN_ARABIC = /[؀-ۿ]/;
// Comments are stripped with the repo's one string-aware stripper, not by a line-start regex. The
// regex (`^\s*(//|\*|/\*)`) this replaced missed JSX comments (`{/* … */}`) and the continuation
// lines of any block comment, so on 2026-09-27 about half of the reported backlog was prose ABOUT
// Persian strings — e.g. «پروفایل من» quoted inside a comment — not a Persian string in code.
const { stripComments } = require('../test/strip-comments.cjs');

function backlogLines(body) {
  const code = stripComments(body).split('\n');
  return code.map((line, i) => ({ line: i + 1, text: line.trim() })).filter(l => PERSIAN_ARABIC.test(l.text));
}

// Rule 3: whatever the generators say they write. Parsed from writeFileSync call sites, so a new
// generated file is excluded the day its generator lands. Template-literal names
// (`screening.${locale}.js`) are already covered by LOCALE_SUFFIX.
function generatedBasenames() {
  const out = new Set();
  const dir = path.join(ROOT, 'scripts');
  for (const f of fs.readdirSync(dir).filter(x => /\.(cjs|mjs|js)$/.test(x))) {
    const body = fs.readFileSync(path.join(dir, f), 'utf8');
    const calls = body.match(/writeFileSync\([\s\S]{0,300}?\)/g) || [];
    for (const call of calls) {
      for (const q of call.match(/['"`]([^'"`]+)['"`]/g) || []) {
        const v = q.slice(1, -1);
        if (/\.(js|jsx|json)$/.test(v) && !v.includes('${')) out.add(v.split('/').pop());
      }
    }
  }
  return out;
}
const GENERATED_BASENAMES = generatedBasenames();

function trackedSourceFiles() {
  return execFileSync('git', ['ls-files', 'src'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(f => /\.(js|jsx|json)$/.test(f));
}

function isExcluded(relPath, _body) {
  if (LOCALE_SUFFIX.test(path.basename(relPath))) return 'locale suffix';
  if (relPath.startsWith('src/messages/')) return 'message bundle';
  if (GENERATED_BASENAMES.has(path.basename(relPath))) return 'written by a generator script';
  if (DATA_MODULES[relPath]) return DATA_MODULES[relPath];
  return null;
}

function measure() {
  const rows = [];
  let excluded = 0;
  for (const rel of trackedSourceFiles()) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const body = fs.readFileSync(full, 'utf8');
    if (!PERSIAN_ARABIC.test(body)) continue;
    if (isExcluded(rel, body)) { excluded++; continue; }
    const lines = backlogLines(body);
    if (lines.length > 0) rows.push({ file: rel, lines: lines.length, detail: lines });
  }
  rows.sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));
  return { rows, total: rows.reduce((s, r) => s + r.lines, 0), excluded };
}

module.exports = { measure, backlogLines, DATA_MODULES, GENERATED_BASENAMES };

if (require.main === module) {
  const { rows, total, excluded } = measure();
  const showLines = process.argv.includes('--lines');
  for (const r of rows) {
    console.log(String(r.lines).padStart(5), r.file);
    if (showLines) for (const l of r.detail) console.log(`        ${r.file}:${l.line}  ${l.text.slice(0, 140)}`);
  }
  console.log('-----');
  console.log(`${total} Persian/Arabic-bearing non-comment lines across ${rows.length} files`);
  console.log(`(${excluded} locale-bundle / generated / data files excluded by derivation, not by a list)`);
  console.log('Read the counts before acting on them: not every line is a migration target.');
  if (!showLines) console.log('Run with --lines to see each one.');
}
