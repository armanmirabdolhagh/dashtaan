// Shared-shell guards for the full-screen .notif-page surfaces (2026-08-16). Stacking first, then
// the header/intro layout invariants added the same day. Everything here is asserted against the
// SOURCE, for the reason spelled out under the stacking tests below.
//
// «پروفایل من» is the first .notif-page that OPENS other .notif-pages — pregnancy/postpartum,
// symptom management, MRS. They all shared `z-index:60`, so stacking fell through to DOM order,
// and App.jsx mounts ProfileSettings LAST: every page it launched rendered underneath it, so
// tapping the row looked like it did nothing at all.
//
// This is asserted against the SOURCE rather than a rendered DOM on purpose. jsdom performs no
// layout and the ui-smoke harness never loads index.css, so a mounted-component test would report
// the child page as present and "passing" in exactly the broken state a user was looking at — the
// bug is invisible to every tool in this repo except reading the two files and comparing them.
// Same technique, and the same reasoning, as param-guard.test.js reading engine.js source.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const CSS = read('src/index.css');

// Pages that ProfileSettings can open on top of itself. If a fourth is ever added, add it here —
// the "must not be a base" assertion below is what keeps the list honest.
const CHILD_PAGES = ['src/PostpartumSettings.jsx', 'src/SymptomSettings.jsx', 'src/MrsSettings.jsx', 'src/WikiPage.jsx'];
// Every page that uses the shared shell.
const PAGES = [...CHILD_PAGES, 'src/ProfileSettings.jsx', 'src/NotificationSettings.jsx'];

function zIndexOf(selector) {
  // Matches `<selector>{ ... z-index:NN ... }` in the one-rule-per-line style this file uses.
  const rule = new RegExp(escapeRe(selector) + '\\{([^}]*)\\}');
  const m = CSS.match(rule);
  assert.ok(m, `no CSS rule found for ${selector} — if it was renamed, this guard is dead`);
  const z = m[1].match(/z-index:\s*(\d+)/);
  assert.ok(z, `${selector} has no z-index`);
  return Number(z[1]);
}

test('notif-page stacking: the profile page sits BENEATH the pages it opens', () => {
  const base = zIndexOf('.notif-page.notif-page-base');
  const normal = zIndexOf('.notif-page');
  assert.ok(base < normal,
    `.notif-page-base (${base}) must be below .notif-page (${normal}), or a sub-page opened from ` +
    `«پروفایل من» renders behind it — the exact bug this rule was added for`);
});

test('notif-page stacking: the profile page still sits above the drawer overlay and below toasts', () => {
  // 55 was chosen to slot into an existing gap, not arbitrarily. If someone later moves .toast down
  // or .drawer-overlay up, this catches it before a toast disappears behind a settings page.
  const base = zIndexOf('.notif-page.notif-page-base');
  assert.ok(base > zIndexOf('.drawer-overlay'), 'the profile page must still cover the drawer overlay');
  assert.ok(base < zIndexOf('.toast'), 'toasts must still appear over the profile page');
});

test('notif-page stacking: ProfileSettings uses the base class, and the pages it opens do not', () => {
  assert.match(read('src/ProfileSettings.jsx'), /className=(["'{])['"]?notif-page notif-page-base/,
    'ProfileSettings must carry notif-page-base — the CSS rule alone does nothing');
  for (const f of CHILD_PAGES) {
    const src = read(f);
    assert.ok(src.includes('notif-page'), `${f} is expected to be a .notif-page`);
    assert.ok(!src.includes('notif-page-base'),
      `${f} opens ON TOP of the profile page, so it must NOT be lowered too — that would restore ` +
      `the tie that made stacking depend on DOM order`);
  }
});

test('notif-page stacking: the profile page drops aria-modal while a child page is on top', () => {
  // The same defect in the a11y layer that the z-index was in the visual one: two simultaneous
  // aria-modal dialogs is not a state a screen reader can represent. The focus trap is deliberately
  // left ACTIVE — useFocusTrap restores focus to whatever was focused before it mounted when
  // `active` goes false, which would yank focus straight out of the child page as it opened.
  const src = read('src/ProfileSettings.jsx');
  assert.match(src, /aria-modal=\{childOpen \? undefined : 'true'\}/);
  assert.match(src, /aria-hidden=\{childOpen \|\| undefined\}/);
  // Since 2026-09-23 pregnancy/postpartum and symptoms open IN PLACE inside the profile page, so
  // MRS was the only child page left on top of it — until 2026-11-01, when the missed-dose link
  // opened the wiki page (WikiPage.jsx) on top of it too.
  assert.match(read('src/App.jsx'), /childOpen=\{showMrsSettings\|\|!!wikiTarget\}/,
    'App.jsx must actually pass childOpen, or the attributes above never change');
});

// --- header + intro layout -----------------------------------------------------------------------

test('notif-page header: the title leads visually, while the close button stays FIRST in the DOM', () => {
  // Two requirements that pull in opposite directions:
  //   - Visually the title must lead. Persian is RTL, so it belongs on the right, in line with the
  //     intro paragraph and every heading below it. Until this fix, DOM order + space-between put
  //     the × on the right and pushed the title to the far left, where it read as if it belonged to
  //     a different column than everything under it.
  //   - In the DOM the close button must stay first, because that is what makes it first in tab
  //     order and the first thing a screen reader meets on entering the dialog — correct for a
  //     modal no matter which side it is drawn on.
  // Reversing in CSS satisfies both. Swapping the markup would have fixed the first and broken the
  // second, which is exactly the kind of trade a purely visual fix makes silently.
  assert.match(CSS, /\.notif-page-head\{[^}]*flex-direction:row-reverse/,
    'the header must be reversed in CSS, not by reordering the markup');
  for (const f of PAGES) {
    const head = read(f).match(/<header className="notif-page-head">([\s\S]*?)<\/header>/);
    assert.ok(head, `${f} has no .notif-page-head`);
    assert.ok(head[1].indexOf('iconbtn') < head[1].indexOf('notif-page-title'),
      `${f}: the close button must stay first in the DOM — putting the title first would move it ` +
      `visually but drop the close button out of first tab position`);
  }
});

test('notif-page intro: every page uses the one shared, justified intro class', () => {
  // Was five copies of the same inline margin, which is why the justification had to be added in
  // five places or none. One class means the next change to how these read is a one-line change.
  assert.match(CSS, /\.notif-page-intro\{[^}]*text-align:justify/);
  // Not on .notif-desc itself: that class is mostly one- and two-line row descriptions, where
  // justifying a wrapped line stretches it into something worse than a ragged edge.
  assert.ok(!/^\.notif-desc\{[^}]*text-align:justify/m.test(CSS));
  for (const f of PAGES) {
    assert.ok(read(f).includes('notif-desc notif-page-intro'),
      `${f} should open with the shared intro paragraph class`);
  }
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
