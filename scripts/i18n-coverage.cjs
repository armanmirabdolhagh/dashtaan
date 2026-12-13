#!/usr/bin/env node
// i18n coverage report + translator handoff.
//
//   node scripts/i18n-coverage.cjs            → coverage summary, by surface
//   node scripts/i18n-coverage.cjs --todo ar  → the untranslated keys, with their Persian source
//   node scripts/i18n-coverage.cjs --todo ar --surface onboarding
//
// WHY THIS EXISTS. "Is Arabic ready to ship?" was being answered by feel. It is a number, and the
// number as of 2026-08-24 is 7% — 85 of 1,193 keys — with ZERO coverage on onboarding, settings,
// the lock/decoy flow, the doctor report and the daily feed. A locale at 7% is not a language
// option, it is a broken one, and no amount of careful engineering elsewhere changes that.
//
// The `--todo` mode is the actual unblocker: it emits the missing keys grouped by surface with the
// Persian original beside each, which is what a native speaker needs in order to work through them.
// It deliberately marks the CLINICAL surfaces, because those additionally need a clinician and must
// not be handed to a general translator alone.

const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];

// Surfaces whose copy makes or implies a medical claim. A mistranslation here is a safety problem,
// not a cosmetic one — see AGENTS.md's clinical-copy-review rule. Kept deliberately broad.
const CLINICAL_SURFACES = new Set([
  'symptom', 'bleed', 'drsp', 'drspItem', 'doctorQuestions', 'medicalReport', 'insights',
  'pbac', 'mrs', 'contraception', 'selfCheck', 'phase', 'cluster', 'regularity', 'mucus',
]);

function loadBundle(locale) {
  const file = path.join(SRC, `messages.${locale}.js`);
  if (!fs.existsSync(file)) return null;
  const src = fs.readFileSync(file, 'utf8');
  // Deliberately a regex rather than an import: this must run as plain CJS with no build step, and
  // the bundles are flat `'key': 'value',` objects by construction (a test enforces that).
  const out = {};
  for (const m of src.matchAll(/^\s*(['"])([^'"]+)\1:\s*(['"])((?:(?!\3)[^\\]|\\.)*)\3,?\s*$/gm)) out[m[2]] = m[4];
  return out;
}

const baseKey = (k, faBundle) => {
  if (faBundle && k in faBundle) return k;
  const i = k.lastIndexOf('.');
  return i > 0 && PLURAL_CATEGORIES.includes(k.slice(i + 1)) ? k.slice(0, i) : k;
};
const surfaceOf = k => k.split('.')[0];

const fa = loadBundle('fa');
if (!fa) { console.error('could not read messages.fa.js'); process.exit(1); }

const args = process.argv.slice(2);
const todoIdx = args.indexOf('--todo');
const target = todoIdx >= 0 ? (args[todoIdx + 1] || 'ar') : null;
const surfIdx = args.indexOf('--surface');
const onlySurface = surfIdx >= 0 ? args[surfIdx + 1] : null;

// ---------------------------------------------------------------------------
// UNEXTRACTED SOURCE STRINGS — the denominator this script originally got wrong.
//
// Until 2026-08-25 this script only compared ar against fa and, on that basis, reported Arabic as
// "100% complete" while `tabs/Insights.jsx` had 136 Persian-bearing lines that had never been
// extracted into messages.fa.js at all. Bundle-vs-bundle is the easy measurement, not the one that
// matters: a locale is only as complete as the SOURCE bundle, and the source bundle is only
// complete if no file still holds literals. So the summary now reports both.
//
// `content.jsx` is excluded by design — its 240 prose strings stay literals on purpose (see that
// file's header and the playbook's §4C). Excluding it here is the same decision, stated once.
const EXCLUDED_FROM_EXTRACTION = new Set([
  'content.jsx', 'content.fa.js', 'content.ar.js',
  'gamesContent.jsx', 'gamesContent.fa.js', 'gamesContent.ar.js',
  'messages.fa.js', 'messages.ar.js'
]);
const PERSIAN = /[\u0600-\u06FF]/;

function walkSrc(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walkSrc(p);
    return /\.jsx?$/.test(e.name) && !EXCLUDED_FROM_EXTRACTION.has(e.name) ? [p] : [];
  });
}

// Comment-aware, reusing the same stripper the test guards use, for the same reason: this
// codebase's comments are full of Persian quotations discussing the copy.
const { stripComments } = require('../test/strip-comments.cjs');

function unextractedByFile() {
  const out = [];
  for (const file of walkSrc(SRC)) {
    const code = stripComments(fs.readFileSync(file, 'utf8'));
    const literals = [...code.matchAll(/'((?:[^'\\]|\\.)*)'/g)].filter(m => PERSIAN.test(m[1])).length;
    // JSX text nodes: Persian sitting between tags rather than inside quotes.
    const jsxText = code.split('\n').filter(l => /&gt;[^<>{]*[\u0600-\u06FF]/.test(l.replace(/>/g, '&gt;'))).length;
    if (literals + jsxText > 0) out.push({ file: path.relative(SRC, file), literals, jsxText });
  }
  return out.sort((a, b) => (b.literals + b.jsxText) - (a.literals + a.jsxText));
}

if (!target) {
  // Summary mode: every locale that has a bundle.
  const locales = fs.readdirSync(SRC).map(f => /^messages\.([a-z]{2})\.js$/.exec(f)?.[1]).filter(Boolean);
  const faKeys = Object.keys(fa);
  console.log(`Persian (source): ${faKeys.length} keys\n`);
  for (const loc of locales.filter(l => l !== 'fa')) {
    const covered = new Set(Object.keys(loadBundle(loc) || {}).map(k => baseKey(k, fa)));
    const pct = (100 * [...covered].filter(k => k in fa).length / faKeys.length).toFixed(1);
    console.log(`${loc}: ${[...covered].filter(k => k in fa).length}/${faKeys.length} = ${pct}%`);
    const bySurface = {};
    for (const k of faKeys) {
      const s = surfaceOf(k);
      bySurface[s] ??= { total: 0, done: 0 };
      bySurface[s].total++;
      if (covered.has(k)) bySurface[s].done++;
    }
    const rows = Object.entries(bySurface).sort((a, b) => b[1].total - a[1].total);
    for (const [s, v] of rows) {
      const flag = CLINICAL_SURFACES.has(s) ? ' ⚕ clinical' : '';
      const bar = v.done === v.total ? '✅' : v.done === 0 ? '❌' : '◐ ';
      console.log(`  ${bar} ${String(v.done).padStart(4)}/${String(v.total).padEnd(5)} ${s}${flag}`);
    }
    console.log('');
  }
  console.log('⚕ = a mistranslation here is a safety problem. Needs a clinician as well as a');
  console.log('    native speaker. See AGENTS.md\'s clinical-copy-review rule.');

  const un = unextractedByFile();
  console.log('\n--- UNEXTRACTED source strings (not in ANY bundle, so no locale can cover them) ---');
  if (!un.length) {
    console.log('  none — every source file outside content.jsx is fully extracted.');
  } else {
    for (const u of un) console.log(`  ${String(u.literals).padStart(4)} literals + ${String(u.jsxText).padStart(3)} JSX-text lines   ${u.file}`);
    console.log('\n  A locale percentage above is measured against messages.fa.js. While this list is');
    console.log('  non-empty, that percentage OVERSTATES how much of the app is translated.');
  }
  process.exit(0);
}

// --todo mode: what a translator actually needs.
const covered = new Set(Object.keys(loadBundle(target) || {}).map(k => baseKey(k, fa)));
const missing = Object.keys(fa).filter(k => !covered.has(k) && (!onlySurface || surfaceOf(k) === onlySurface));
const bySurface = {};
for (const k of missing) (bySurface[surfaceOf(k)] ??= []).push(k);

console.log(`# Untranslated: ${target}  (${missing.length} keys${onlySurface ? `, surface "${onlySurface}"` : ''})`);
console.log('#');
console.log('# Each line is:  key <TAB> Persian source');
console.log('# Placeholders like {count} must survive translation exactly — a dropped one renders');
console.log('# a sentence with the number missing, which reads as finished copy.');
console.log('# A key that needs plural forms in Arabic becomes SIX keys (.zero/.one/.two/.few/');
console.log('# .many/.other) plus the base — all six or none.\n');
for (const [s, keys] of Object.entries(bySurface).sort((a, b) => b[1].length - a[1].length)) {
  console.log(`\n## ${s}  (${keys.length})${CLINICAL_SURFACES.has(s) ? '   ⚕ CLINICAL — needs a clinician too, do not hand to a translator alone' : ''}`);
  for (const k of keys) console.log(`${k}\t${fa[k]}`);
}
