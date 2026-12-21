const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Accessibility fixes from the 2026-10-06 axe-core pass (Chromium, 10 screens × dark/light ×
// fa/en; the method and results are in the PWA web.dev audit §5). jsdom does no layout and
// loads no CSS, so these read the source: contrast is COMPUTED from the colours in index.css, not
// asserted as a remembered number.

const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const CSS = read('src/index.css');

function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function rule(selector) {
  const m = CSS.match(new RegExp(`(?:^|\\n|})${escapeRe(selector)}\\{([^}]*)\\}`));
  assert.ok(m, `rule ${selector} not found in index.css — update this guard`);
  return m[1];
}
function prop(body, name) {
  const m = body.match(new RegExp(`(?:^|;|\\s)${name}:([^;]+)`));
  assert.ok(m, `${name} not found`);
  return m[1].trim();
}
function token(name, theme) {
  const block = theme === 'dark' ? rule('[data-theme="dark"]') : CSS.match(/:root\{\s*\/\* --- LIGHT MODE[^}]*\}/)[0];
  const m = block.match(new RegExp(`--${name}:([^;]+);`));
  assert.ok(m, `--${name} not found for ${theme}`);
  const v = m[1].trim();
  if (v.startsWith('var(--')) {
    const swatch = CSS.match(new RegExp(`--${v.slice(6, -1)}:(#[0-9A-Fa-f]{6})`));
    return swatch[1].slice(1);
  }
  return v.slice(1);
}
const hex = v => {
  assert.match(v, /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, `expected a literal hex colour, got ${v}`);
  const h = v.slice(1);
  return h.length === 3 ? [...h].map(c => c + c).join('') : h;
};
const AA = 4.5;

test('share tabs: both states clear 4.5:1 on the share card, in both themes', () => {
  // 2026-10-11: the pills became text tabs on a --surface-2 card, so both colours are tokens and
  // the check runs per theme instead of against one fixed fill.
  assert.equal(prop(rule('.share-card'), 'background'), 'var(--surface-2)');
  assert.equal(prop(rule('.share-tab'), 'color'), 'var(--text-dim)');
  assert.equal(prop(rule('.share-tab.is-active'), 'color'), 'var(--signal-text)');
  for (const theme of ['light', 'dark']) {
    const card = token('surface-2', theme);
    const inactiveRatio = contrast(token('text-dim', theme), card);
    const activeRatio = contrast(token('signal-text', theme), card);
    assert.ok(inactiveRatio >= AA, `${theme}: inactive share tab ${inactiveRatio.toFixed(2)}:1`);
    assert.ok(activeRatio >= AA, `${theme}: active share tab ${activeRatio.toFixed(2)}:1`);
  }
});

test('the full-analysis toggle is text, so it uses --signal-text and clears AA in both themes', () => {
  assert.equal(prop(rule('.disclosure-toggle'), 'color'), 'var(--signal-text)');
  for (const theme of ['light', 'dark']) {
    const ratio = contrast(token('signal-text', theme), token('bg', theme));
    assert.ok(ratio >= AA, `${theme}: --signal-text on --bg is ${ratio.toFixed(2)}:1`);
  }
});

test('the open «delete data» row: its red title and button clear AA on the ink card (both themes)', () => {
  // axe 2026-11-15: --signal-text (light) 3.71:1 and --signal 3.88:1 on --ink. The card is ink in both themes.
  const body = rule('.data-row.expanded.danger .data-row-title,.data-row.expanded .btn-danger');
  const ink = CSS.match(/--ink:(#[0-9A-Fa-f]{6})/)[1];
  const ratio = contrast(hex(prop(body, 'color')), hex(ink));
  assert.ok(ratio >= AA, `danger text on the ink card: ${ratio.toFixed(2)}:1`);
});

test('the tic-tac-toe board is a labelled group of buttons, not an ARIA grid without rows', () => {
  // axe 2026-11-16 (aria-required-children): role="grid" promises rows, gridcells and arrow keys.
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'games', 'TicTacToe.jsx'), 'utf8');
  assert.match(src, /className="ttt-board"[^>]*role="group" aria-label=/);
});

test('every <select> in src carries a name (aria-label or aria-labelledby)', () => {
  // axe 2026-11-15: the last-period date picker in onboarding had three unnamed selects. Opening tags
  // are read up to the first `>` that is not part of an arrow `=>`.
  const fs = require('node:fs'), path = require('node:path');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.jsx$/.test(e.name) ? [path.join(d, e.name)] : []);
  const unnamed = [];
  for (const f of walk(path.join(__dirname, '..', 'src'))) {
    // Comments blanked (same length) so a `<select>` mentioned in prose is not read as a tag.
    const src = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, c => c.replace(/[^\n]/g, ' '));
    for (const m of src.matchAll(/<select\b/g)) {
      // A <label> wrapping the select names it (NotificationSettings' hour rows).
      const before = src.slice(0, m.index);
      if (before.lastIndexOf('<label') > before.lastIndexOf('</label>')) continue;
      let i = m.index, depth = 0, tag = '';
      for (; i < src.length; i++) {
        const c = src[i]; tag += c;
        if (c === '{') depth++; else if (c === '}') depth--;
        else if (c === '>' && depth === 0 && src[i - 1] !== '=') break;
      }
      if (!/aria-label(ledby)?=/.test(tag)) unnamed.push(`${path.relative(process.cwd(), f)}:${src.slice(0, m.index).split('\n').length}`);
    }
  }
  assert.deepEqual(unnamed, []);
});

test('text on a --signal-soft fill uses --signal-on-soft and clears AA in both themes', () => {
  // axe 2026-11-15: --signal-text on --signal-soft was 4.2 / 4.28:1, --signal 4.02 / 3.09:1.
  for (const theme of ['light', 'dark']) {
    const ratio = contrast(token('signal-on-soft', theme), token('signal-soft', theme));
    assert.ok(ratio >= AA, `${theme}: --signal-on-soft on --signal-soft is ${ratio.toFixed(2)}:1`);
  }
  for (const sel of ['.phase-menstrual', '.qz-band-high', '.lock-status-icon.is-on', '.storage-banner.is-alert', '.cell.spotting'])
    assert.equal(prop(rule(sel), 'color'), 'var(--signal-on-soft)', sel);
});

test('cycle-history rows are named by their visible date, not replaced by an aria-label', () => {
  const src = read('src/tabs/Insights.jsx');
  const btn = src.match(/<button type="button" onClick=\{\(\)=>setOpenHist[\s\S]*?className="hist-row-btn">/);
  assert.ok(btn, 'hist-row-btn not found — update this guard');
  assert.doesNotMatch(btn[0], /aria-label=/,
    'an aria-label here overrides the visible date: a screen reader hears the same words on every row');
  assert.match(btn[0], /aria-expanded=\{isOpen\}/);
});

test('the AMH/FSH inputs on the tests page are labelled by their visible names', () => {
  const src = read('src/tabs/TestsPage.jsx');
  assert.match(src, /<label htmlFor=\{`tests-lab-\$\{field\.key\}`\}/);
  assert.match(src, /id=\{`tests-lab-\$\{field\.key\}`\}\s*type="number"/);
});

test('the doctor form fields keep a name after the placeholder disappears', () => {
  const src = read('src/tabs/DoctorPage.jsx');
  for (const key of ['namePlaceholder', 'phonePlaceholder', 'addressPlaceholder']) {
    assert.match(src, new RegExp(`aria-label=\\{t\\('doctorPage\\.doctors\\.form\\.${key}'\\)\\}`), key);
  }
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
