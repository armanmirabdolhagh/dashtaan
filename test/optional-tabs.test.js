// Optional bottom-nav tabs (added 2026-08-30). Three pinned + at most two chosen.
//
// The cap is the load-bearing part: 3 + 2 = a five-tab maximum, which is what fits a 360px RTL bar
// with Persian labels. It only binds because Games is IN the pool rather than pinned on — if Games
// were ever pinned again the cap would allow six and the constraint would stop meaning anything.
// That is what the first vector below exists to catch.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sanitizeEnabledTabs, PINNED_TAB_IDS, OPTIONAL_TAB_IDS, MAX_OPTIONAL_TABS, DEFAULT_ENABLED_TABS,
} = require('../src/engine.js');

test('the pool holds the two optional tabs', () => {
  // 'twin' was in this list from 2026-09-21 to 2026-09-22. The tab is retired; the habit engine
  // that was the only reason to keep it now renders on the Calendar (src/DailyHabit.jsx), which is
  // pinned — so this is a smaller bar, not a smaller app.
  // 'wiki' was in it until 2026-11-03: the wiki now opens only as a sub-page (Insights search box,
  // in-context links).
  assert.deepEqual([...OPTIONAL_TAB_IDS].sort(), ['games', 'screening'],
    'the cap is what keeps the bar to five; the pool itself is what is choosable');
});

test('the pool and the pinned set together cannot exceed five tabs', () => {
  assert.equal(PINNED_TAB_IDS.length + MAX_OPTIONAL_TABS, 5,
    'five is what fits a 360px RTL bar — changing the pinned set or the cap must be a deliberate act');
  assert.ok(!PINNED_TAB_IDS.includes('games'),
    'Games must stay IN the optional pool; pinning it would let the cap allow six tabs');
  assert.ok(OPTIONAL_TAB_IDS.includes('games'), 'and it must actually be in the pool');
});

test('an unset value resolves to the default rather than to empty', () => {
  assert.deepEqual(sanitizeEnabledTabs(undefined), DEFAULT_ENABLED_TABS);
  assert.deepEqual(sanitizeEnabledTabs(null), DEFAULT_ENABLED_TABS);
  assert.deepEqual(sanitizeEnabledTabs('games'), DEFAULT_ENABLED_TABS, 'a non-array is malformed, not a choice');
});

test('an explicit empty array is a real choice and is preserved', () => {
  assert.deepEqual(sanitizeEnabledTabs([]), [],
    'turning every optional tab off must not silently restore Games');
});

test('unknown ids are dropped — a backup from a build with more tabs cannot enable one this build cannot render', () => {
  // 'screening' was the example here until it shipped on 2026-08-30; using a real id would have
  // made this vector quietly stop testing anything the day the tab landed.
  assert.deepEqual(sanitizeEnabledTabs(['games', 'nonsense', 'someFutureTab']), ['games']);
});

test('the result is capped, even if storage somehow holds more', () => {
  const many = sanitizeEnabledTabs([...OPTIONAL_TAB_IDS, ...OPTIONAL_TAB_IDS]);
  assert.ok(many.length <= MAX_OPTIONAL_TABS, `got ${many.length}`);
});

test('duplicates collapse and order follows the POOL, not the order she ticked them', () => {
  assert.deepEqual(sanitizeEnabledTabs(['games', 'games']), ['games'], 'duplicates must not consume the cap twice');
  const reversed = sanitizeEnabledTabs([...OPTIONAL_TAB_IDS].reverse());
  assert.deepEqual(reversed, OPTIONAL_TAB_IDS.slice(0, MAX_OPTIONAL_TABS),
    'the bar must not reorder itself based on tick order');
});

// The stranding guard: turning off the optional tab you are standing on must return you to
// Calendar, or the nav button vanishes and the screen is reachable only by the hardware back
// button — which reads as the app being stuck.
//
// This is a SOURCE-LEVEL check, and it is weaker than the behavioural tests elsewhere in this
// suite. Driving the real path (open Wiki -> open Settings -> untick Wiki) needs to click a chip
// whose label is identical to the nav button's, and my first attempt at a shortcut — mutating
// storage and firing a `storage` event — passed for the wrong reason, because App.jsx does not
// listen for that event at all. Asserting the guard EXISTS is honest; claiming it is behaviourally
// covered would not be. Recorded so the gap is visible rather than assumed closed.
const fs = require('node:fs');
const path = require('node:path');

test('App.jsx guards against being stranded on a tab that was just turned off', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.jsx'), 'utf8');
  const code = app.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.match(code, /OPTIONAL_TAB_IDS\.includes\(tab\)\s*&&\s*!enabledTabs\.includes\(tab\)/,
    'the guard condition must survive');
  assert.match(code, /setTab\('calendar'\)/, 'and it must fall back to Calendar');
  // Scoped to the optional pool on purpose: `tab` legitimately holds ids that are not in the bottom
  // nav ('settings', 'notifications', 'doctor', 'tests'), and a naive "is this tab in the nav?"
  // check would bounce the user out of every one of them.
  assert.ok(!/PINNED_TAB_IDS\.includes\(tab\)/.test(code),
    'the guard must not be widened to tabs that are legitimately absent from the nav');
});

test('the whole pool fits under the cap: every optional tab can be on at once, in pool order', () => {
  // From 2026-08-30 to 2026-11-03 the pool (three) exceeded the cap and the clamp bound. With the wiki
  // tab gone it does not; the Settings count line is hidden for that reason (capBinds).
  assert.ok(OPTIONAL_TAB_IDS.length <= MAX_OPTIONAL_TABS);
  assert.deepEqual(sanitizeEnabledTabs([...OPTIONAL_TAB_IDS].reverse()), OPTIONAL_TAB_IDS);
});

test('the wiki tab is gone, and a stored wiki id frees its slot', () => {
  assert.ok(!OPTIONAL_TAB_IDS.includes('wiki'), 'wiki is back in the pool but its tab was removed');
  assert.deepEqual(sanitizeEnabledTabs(['games', 'wiki']), ['games']);
  assert.deepEqual(sanitizeEnabledTabs(['wiki']), []);
});

// ── Added 2026-09-21, after DEFAULT_ENABLED_TABS grew to fill the cap exactly ──────────────────
// Until today the default was one tab and the cap was two, so nothing had to check that the
// default was itself legal. It now sits exactly on the cap, which makes both of these load-bearing.

test('DEFAULT_ENABLED_TABS is itself a legal set: within the cap, and every id in the pool', () => {
  assert.ok(DEFAULT_ENABLED_TABS.length <= MAX_OPTIONAL_TABS,
    `the default enables ${DEFAULT_ENABLED_TABS.length} optional tabs but the cap is ${MAX_OPTIONAL_TABS} — a fresh install would render a nav the cap forbids`);
  for (const id of DEFAULT_ENABLED_TABS) {
    assert.ok(OPTIONAL_TAB_IDS.includes(id), `DEFAULT_ENABLED_TABS contains '${id}', which is not in the optional pool — sanitizeEnabledTabs would drop it and the default would not survive its own sanitizer`);
  }
  assert.deepEqual(sanitizeEnabledTabs([...DEFAULT_ENABLED_TABS]), [...DEFAULT_ENABLED_TABS],
    'the default does not survive a round trip through its own sanitizer');
});

test('Rest and Screening are the default, and the Twin tab is gone rather than merely off', () => {
  // Rest keeps the default it has had since the optional-tab pool shipped; Screening joined it
  // 2026-11-19, which retired the old "leave a free slot" rule.
  assert.deepEqual(DEFAULT_ENABLED_TABS, ['games', 'screening'], 'Rest/Games and Screening must be on by default');
  // Retired 2026-09-22. Asserting its ABSENCE from the pool, not merely from the default: an id
  // left in OPTIONAL_TAB_IDS with no tab behind it would render a chooser row for a tab that
  // cannot open. sanitizeEnabledTabs is total, so this is also what migrates existing users —
  // their stored 'twin' is dropped on read and the slot frees up.
  assert.ok(!OPTIONAL_TAB_IDS.includes('twin'), 'twin is back in the pool but its tab is archived');
  assert.ok(!DEFAULT_ENABLED_TABS.includes('twin'));
  assert.deepEqual(sanitizeEnabledTabs(['twin', 'screening']), ['screening'],
    'a user who had the Twin tab enabled must come back with her other choice intact and the slot free');
  assert.deepEqual(sanitizeEnabledTabs(['twin']), [],
    'and a user whose ONLY optional tab was the Twin ends up with none — not with a dead id');
});

