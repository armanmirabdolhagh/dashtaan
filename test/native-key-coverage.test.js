'use strict';
// NATIVE KEY COVERAGE — every message key the PWA uses is referenced by each native port, or that
// port's ledger says why not: test/android-key-coverage.cjs for android-native/, test/ios-key-coverage.cjs
// for ios-native/ (2026-11-24; iOS added the same day).
//
// Why this exists. The parity goldens render a PWA screen once and hold the native port to what that
// render contains. A still render holds only what is on screen before any tap and only what its fixture
// data reaches, so text behind a tap (the Insights «؟» explanation, found by eye) or for a field the
// fixture predates (the «به پا تیر می‌کشه» pain toggle, gap H) was missing on Android while every golden
// passed. Both ports read the same message keys, so asking "does this port's code name this key at all?"
// catches both, whatever state or data shows it, with no rendering. It does NOT prove the text appears in
// the right place or under the right conditions; that stays the goldens' job.
//
// "Referenced by a port" means any of:
//   1. the key as a string literal in its source (same KEY_LITERAL and comment stripping as
//      i18n.test.js's scanner, so the two agree on what a key is);
//   2. a string template that builds it: Kotlin "mrsScale.v$it.label" / "dangerCheck.path.${p.id}",
//      Swift "dangerCheck.path.\(p.id)";
//   3. a dotted literal that is NOT itself a message key and prefixes it: label("pain.side", v) builds
//      "pain.side.$v" inside a helper;
//   4. the key inside a generated data file the port reads (its resources' JSON other than the i18n
//      bundles, e.g. catalogs.json's labelKey) — those files are checked for staleness by
//      native-parity-golden.test.js — AND the port's code reads the field that holds it (`.promptKey`),
//      or a parent of it when the key sits in a map keyed by data (`.drspDomainLabelKeys`). Without that
//      second half, DRSP's question and scale words counted as covered for as long as catalogs.json
//      carried them, while no Android screen read `promptKey` or `glossKey` (found 2026-11-24).
// Node builtins only, so `node --test test/native-key-coverage.test.js` runs anywhere.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stripComments } = require('./strip-comments.cjs');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');

// Must stay identical to test/i18n.test.js's KEY_LITERAL (see its comment for why `_` is allowed).
const KEY_LITERAL = /['"]([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_]+){2,})['"]/g;
const STATUSES = new Set(['pwaOnly', 'notShown', 'computed', 'gap']);

const PLATFORMS = [
  {
    name: 'android',
    code: 'android-native/app/src/main/java', ext: /\.kt$/,
    resources: 'android-native/app/src/main/assets',
    ledger: './android-key-coverage.cjs',
    // Kotlin: ${…} may hold quotes ("${id ?: "none"}"), so it is collapsed to a bare $X first.
    flatten: s => s.replace(/\$\{[^}]*\}/g, '$X'),
    // One construction per mechanism that exists today, so a refactor that blinds one fails loudly.
    pins: { template: 'mrsScale.v2.label', prefix: 'pain.side.left', dataField: 'drspItem.n1.prompt' },
  },
  {
    name: 'ios',
    code: 'ios-native/Dashtan', ext: /\.swift$/,
    resources: 'ios-native/Dashtan/Resources',
    ledger: './ios-key-coverage.cjs',
    // Swift: \(…) may nest one level of parentheses ("\(I18n.baseLanguage(x))"); collapse it to $X so
    // the template rule below reads both languages the same way.
    flatten: s => s.replace(/\\\((?:[^()]|\([^()]*\))*\)/g, '$X'),
    pins: { template: 'dangerCheck.path.pregnancy' },
  },
];

const walk = (dir, re) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return walk(p, re);
  return re.test(e.name) ? [p] : [];
});

function pwaKeys() {
  const used = new Map();
  const files = walk(SRC, /\.jsx?$/).filter(p => !/messages\.(?:[a-z]{2}|sw\.fa|fa\.boot)\.js$/.test(p));
  for (const file of files) {
    for (const m of stripComments(fs.readFileSync(file, 'utf8')).matchAll(KEY_LITERAL)) {
      if (!used.has(m[1])) used.set(m[1], path.relative(ROOT, file));
    }
  }
  return used;
}

const escapeRe = s => s.replace(/[.*+?^()|[\]\\{}$]/g, '\\$&');
const SEGMENT = '[a-zA-Z0-9_]+';
const patternRe = pattern => new RegExp('^' + pattern.split('*').map(escapeRe).join('[a-zA-Z0-9_.]+') + '$');

const sourceOf = p => walk(path.join(ROOT, p.code), p.ext).map(f => stripComments(fs.readFileSync(f, 'utf8'))).join('\n');

function coverage(p, src) {
  const resources = path.join(ROOT, p.resources);
  const i18nDir = path.join(resources, 'i18n');
  const bundleKeys = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(i18nDir, 'fa.json'), 'utf8'))));
  const exact = new Set([...src.matchAll(KEY_LITERAL)].map(m => m[1]));
  const flat = p.flatten(src);
  const templates = [...new Set([...flat.matchAll(/"([a-z][a-zA-Z0-9]*\.[a-zA-Z0-9_.$]*\$[a-zA-Z_][a-zA-Z0-9_.$]*)"/g)].map(m => m[1]))]
    .map(s => new RegExp('^' + s.split(/\$[a-zA-Z_][a-zA-Z0-9_]*/).map(escapeRe).join(SEGMENT) + '$'));
  const prefixes = [...new Set([...src.matchAll(/"([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_]+)+)"/g)].map(m => m[1]))]
    .filter(s => !bundleKeys.has(s));
  const memo = (fn) => { const m = new Map(); return k => { if (!m.has(k)) m.set(k, fn(k)); return m.get(k); }; };
  const isRead = memo(prop => new RegExp('\\.' + escapeRe(prop) + '\\b').test(src));
  // A declared field (`val promptKey` / `let promptKey`) must be read itself; only a "field" that is
  // data (a map keyed by data: drspDomainLabelKeys → anger → the key; nothing declares `anger`) lets
  // the nearest declared parent stand in. Letting a parent (`.drspItems`) count for `promptKey`
  // reopened exactly the gap rule 4 closes (negative-controlled 2026-11-24).
  const isDeclared = memo(prop => new RegExp('\\b(?:va[lr]|let)\\s+' + escapeRe(prop) + '\\b').test(src));
  const holderIsRead = props => {
    for (let i = props.length - 1; i >= 0; i--) {
      if (isRead(props[i])) return true;
      if (isDeclared(props[i])) return false;
    }
    return false;
  };
  const dataKeys = new Set();
  const collect = (node, props) => {
    if (typeof node === 'string') {
      if (/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_]+){2,}$/.test(node) && holderIsRead(props)) dataKeys.add(node);
    } else if (Array.isArray(node)) node.forEach(x => collect(x, props));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) collect(v, [...props, k]);
  };
  for (const f of walk(resources, /\.json$/).filter(f => !f.startsWith(i18nDir + path.sep))) {
    collect(JSON.parse(fs.readFileSync(f, 'utf8')), []);
  }
  return { exact, templates, prefixes, dataKeys,
    covers: key => exact.has(key) || dataKeys.has(key) || templates.some(re => re.test(key)) || prefixes.some(x => key.startsWith(x + '.')) };
}

for (const p of PLATFORMS) {
  const LEDGER = require(p.ledger);
  const state = () => {
    const src = sourceOf(p);
    const cov = coverage(p, src);
    const pwa = pwaKeys();
    return { src, cov, pwa, uncovered: [...pwa].filter(([key]) => !cov.covers(key)) };
  };

  test(`${p.name} key coverage: the scanners still find keys on both sides`, () => {
    const { cov, pwa } = state();
    assert.ok(pwa.size > 0, 'the PWA scanner found no keys: KEY_LITERAL stopped matching');
    assert.ok(cov.exact.size > 0, `the ${p.name} scanner found no keys`);
    assert.ok(cov.templates.length > 0, `no ${p.name} key templates found: the template regex stopped matching`);
    assert.ok(cov.dataKeys.size > 0, `no read keys found in ${p.name}'s generated data`);
    for (const [mechanism, key] of Object.entries(p.pins)) {
      assert.ok(cov.covers(key), `${p.name}: ${mechanism} no longer recognised (pinned on ${key})`);
    }
  });

  test(`${p.name} key coverage: every PWA key the port does not reference is in its ledger`, () => {
    const { uncovered } = state();
    const patterns = Object.keys(LEDGER).map(x => patternRe(x));
    const unexplained = uncovered.filter(([key]) => !patterns.some(re => re.test(key))).map(([key, file]) => `${key}  (${file})`);
    assert.deepEqual(unexplained, [],
      `The PWA shows these and ${p.code} never names them. Port each one, or add it to ` +
      `test/${p.ledger.slice(2)} with a status and the reason:\n` + unexplained.join('\n'));
  });

  test(`${p.name} key coverage: no ledger entry is stale`, () => {
    const { uncovered } = state();
    const stale = Object.keys(LEDGER).filter(x => !uncovered.some(([key]) => patternRe(x).test(key)));
    assert.deepEqual(stale, [],
      'These entries no longer match a key the port is missing: it was ported, or the PWA stopped using ' +
      `it. Remove them from test/${p.ledger.slice(2)}:\n` + stale.join('\n'));
  });

  // A pattern wider than its gap would hide the NEXT missing key in that family: `twin.action.*`
  // instead of `twin.action.*.why` silently excuses a title the port stops showing. So a pattern may
  // match only keys the port is missing (negative-controlled 2026-11-24 with exactly that widening).
  test(`${p.name} key coverage: no ledger pattern also matches a key the port does reference`, () => {
    const { cov, pwa } = state();
    const covered = [...pwa.keys()].filter(cov.covers);
    const tooWide = Object.keys(LEDGER).flatMap(x => {
      const hits = covered.filter(key => patternRe(x).test(key));
      return hits.length ? [`${x}  matches ${hits.slice(0, 3).join(', ')}${hits.length > 3 ? ', …' : ''}`] : [];
    });
    assert.deepEqual(tooWide, [], 'Narrow these patterns to the keys that are actually missing:\n' + tooWide.join('\n'));
  });

  test(`${p.name} key coverage: every ledger entry is well-formed, and computed evidence still exists`, () => {
    const { src } = state();
    const problems = [];
    for (const [pattern, e] of Object.entries(LEDGER)) {
      if (!STATUSES.has(e.status)) problems.push(`${pattern}: unknown status ${e.status}`);
      if (!e.why || !e.why.trim()) problems.push(`${pattern}: no reason`);
      if (e.status === 'computed' && !(e.source && src.includes(e.source))) {
        problems.push(`${pattern}: computed, but its source evidence ${JSON.stringify(e.source)} is not in ${p.code}`);
      }
    }
    assert.deepEqual(problems, []);
  });
}
