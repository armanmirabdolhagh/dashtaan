// The doctor report's PRINT pagination — source-reading guards.
//
// Why a source-reading test and not a rendered one: jsdom loads no CSS, implements no
// fragmentation, and has no concept of a page, so nothing in this repo can observe whether the
// report paginates. The suite was green through THREE separate versions of this bug. What can be
// checked mechanically is the specific source shape that caused it, and that is what these do.
//
// The bug, twice, for whoever trips the guard and wants to know why it exists:
//   1. `break-inside: avoid` was set on `.med-card`, which wraps the DAILY LOG table — a box that
//      is several pages tall for any real user. The spec says an unsplittable box that cannot fit
//      should be split anyway; Chrome does, WebKit pushes it to a new page and CLIPS it. Result on
//      an iPhone: page one, then nothing.
//   2. `style={{overflowX:'auto'}}` inline on a card inside the report. A scroll container on
//      paper shows only its scrolled-visible part, and an inline style beats any print rule
//      without `!important`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CSS = fs.readFileSync(path.join(__dirname, '../src/index.css'), 'utf8');
const COMPONENTS = fs.readFileSync(path.join(__dirname, '../src/components.jsx'), 'utf8');

// Every `@media print { ... }` body in the file, concatenated. Brace-counted rather than
// regex-matched so a nested block cannot end the capture early.
function printBlocks(css) {
  const out = [];
  let i = 0;
  for (;;) {
    const at = css.indexOf('@media print', i);
    if (at === -1) break;
    const open = css.indexOf('{', at);
    if (open === -1) break;
    let depth = 0, j = open;
    for (; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}' && --depth === 0) break;
    }
    out.push(css.slice(open + 1, j));
    i = j + 1;
  }
  return out;
}

// Rules as {selector, body}, comments stripped so prose mentioning a property cannot satisfy or
// trip a guard — the "a guard can pass on its own input" failure this repo has hit before.
function rules(block) {
  const clean = block.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean))) out.push({ selector: m[1].trim(), body: m[2] });
  return out;
}

const PRINT_RULES = printBlocks(CSS).flatMap(rules);

// Wrappers that can contain a table of unbounded length. These must never say "avoid".
// Matched EXACTLY, never as a prefix: the first version of this vector used `startsWith` and
// immediately flagged `.med-table tr` — a table ROW, which is precisely the kind of box that
// SHOULD say "avoid". A guard whose matcher is looser than the rule it guards reports its own
// fix as the bug.
const UNBOUNDED = ['.med-card', '.drsp-report-span', '.drsp-report-block', '.med-table', '.med-table tbody'];
const norm = sel => sel.trim().replace(/\s+/g, ' ');

test('P1: no unbounded report wrapper is marked unsplittable in print', () => {
  const offenders = [];
  for (const r of PRINT_RULES) {
    if (!/break-inside\s*:\s*avoid/.test(r.body)) continue;
    const hit = UNBOUNDED.filter(sel => r.selector.split(',').some(s => norm(s) === sel));
    if (hit.length) offenders.push(`${r.selector} { ${r.body.trim()} }`);
  }
  assert.deepEqual(offenders, [],
    'A box taller than a page marked `break-inside: avoid` does not get a polite hint from ' +
    'WebKit — it gets clipped, and the report stops after page one. `avoid` belongs only on ' +
    'boxes that fit by construction (a row, a stat tile, a heading).\n' + offenders.join('\n'));
});

test('P2: those wrappers are explicitly released to `auto`', () => {
  // Explicit, not merely absent: `.med-card` is shared by short chart cards and long table cards,
  // so the intent has to be stated rather than inherited from whatever came before.
  for (const sel of UNBOUNDED) {
    const ok = PRINT_RULES.some(r =>
      r.selector.split(',').some(s => norm(s) === sel) &&
      /break-inside\s*:\s*auto/.test(r.body));
    assert.ok(ok, `${sel} must be explicitly \`break-inside: auto\` inside @media print`);
  }
});

test('P3: the report carries no inline overflow style', () => {
  // Scoped to the report's own source range so an unrelated on-screen component is not caught.
  const from = COMPONENTS.indexOf('function DrspReportGrid');
  const to = COMPONENTS.indexOf('function PrivacyPolicy');
  assert.ok(from > 0 && to > from, 'anchors moved — re-scope this vector, do not delete it');
  const region = COMPONENTS.slice(from, to).replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  const hits = region.match(/overflow[XY]?\s*:\s*['"](auto|scroll|hidden)['"]/g) || [];
  assert.deepEqual(hits, [],
    'This subtree renders only into `.print-only`, i.e. only onto paper. A scroll container ' +
    'there shows just its scrolled-visible part and can halt pagination.');
});

test('P4: the print root is unwound — height and overflow both', () => {
  const body = printBlocks(CSS).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const sel of ['html', 'body', '#root', '.print-only']) {
    const re = new RegExp(`(^|[,{\\s])${escapeRe(sel)}\\s*[,{]`, 'm');
    assert.ok(re.test(body), `${sel} must be reset for print`);
  }
  assert.ok(/overflow\s*:\s*visible\s*!important/.test(body),
    'overflow must be forced visible: height alone does not stop WebKit clipping the print root');
  assert.ok(/height\s*:\s*auto\s*!important/.test(body), 'height must be released for print');
});

test('P5: multi-page tables repeat their column headers', () => {
  const body = printBlocks(CSS).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(body, /\.med-table\s+thead\s*\{[^}]*display\s*:\s*table-header-group/,
    'Reachable only now that tables may span pages: a clinician-facing table of dates and ' +
    'numbers whose header appears once is unreadable.');
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
