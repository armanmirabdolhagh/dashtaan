// Regression coverage for tabs/Settings.jsx's i18n migration — added 2026-08-24.
// No dedicated render test existed for this tab
// before this pass. Covers the page title, the calendar/theme toggles, the widget row, the
// profileRowDesc() helper's stage-mapping + count interpolation, and the bottom cards.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mount(props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { Settings } from '../src/tabs/Settings.jsx';
    globalThis.__probe = { React, act, createRoot, Comp: Settings };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, Comp } = globalThis.__probe;
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Comp, props)); });
  return { root, act };
}

const baseProps = {
  calSystem: 'jalali', locale: 'fa', saveAll: () => {}, profile: null, theme: 'dark', saveTheme: () => {},
  notifSettings: {}, setNotifSettings: () => {}, ping: () => {}, onOpenProfileSettings: () => {}, onOpenPrivacy: () => {},
  lock: { enabled: false }, isDecoy: false,
  a: { loggedCount: 42, hasData: true, periodsCount: 3, cycleLength: 29, regularity: 'regular' },
  installPlatform: 'other', installIsInstallable: false, installIsStandalone: false, onInstallApp: () => {},
};

test('Settings: page title, calendar toggle, and theme toggle all resolve', async () => {
  const { root, act } = await mount(baseProps);
  const body = document.body.textContent;
  assert.ok(body.includes('تنظیمات'));
  assert.ok(body.includes('شمسی'));
  assert.ok(body.includes('میلادی'));
  assert.ok(body.includes('ظاهر برنامه'));
  const lightBtn = document.querySelector('[aria-label="ظاهر روشن"]');
  assert.ok(lightBtn);
  await act(async () => { root.unmount(); });
});

test('Settings: each optional tab is a real switch with a description of what it holds', async () => {
  // The first version of this card rendered `className="chip"` buttons and there is no `.chip` rule
  // in index.css, so they came out as unstyled browser buttons with no on/off state at all. A test
  // cannot see CSS — ui-smoke never loads the stylesheet — so what is pinned here is the STRUCTURE
  // that carries the state: a real checkbox per row, checked to match enabledTabs. A bare <button>
  // would satisfy "something rendered" and fail this.
  // Seeded with the RETIRED id on purpose (2026-09-22): this is what an existing user's stored
  // enabledTabs looks like, and the row list must come from OPTIONAL_TAB_IDS rather than from what
  // she happens to have stored — otherwise a dead id renders a row for a tab that cannot open.
  const { root, act } = await mount({ ...baseProps, enabledTabs: ['twin'] });
  const rows = [...document.querySelectorAll('.settings-tab-row')];
  assert.equal(rows.length, 2, 'one row per optional tab (Rest, Screening — the wiki tab went 2026-11-03)');

  const boxes = rows.map(r => r.querySelector('input[type="checkbox"]'));
  assert.ok(boxes.every(Boolean), 'every optional tab needs a real switch, not a styleless button');
  assert.deepEqual(boxes.map(b => b.checked), [false, false],
    'the retired id must light up nothing — Rest and Screening are both off in this fixture');

  // Each row says what the tab actually contains. «غربالگری» is a tab she has never seen, so a label
  // alone asks her to opt into a word.
  for (const r of rows) {
    const desc = r.querySelector('.notif-desc');
    assert.ok(desc && desc.textContent.trim().length > 15,
      `a row has no description: ${r.textContent.slice(0, 40)}`);
  }
  const body = document.body.textContent;
  assert.ok(body.includes('تمرین‌های تنفس و آرامش'), 'the games row should describe the relaxation content');
  assert.ok(!rows.some(r => r.textContent.includes('دانستنی‌ها')), 'no wiki row: that tab was removed');
  assert.ok(body.includes('هیچ‌جا ذخیره نمی‌شن'),
    'the screening row should state that answers are never stored — that is the reason to try it');
  await act(async () => { root.unmount(); });
});

test('Settings: tapping an optional-tab row actually toggles it', async () => {
  // THE TEST THAT WAS MISSING, and its absence shipped a dead control. The earlier vectors here
  // asserted that each switch was `checked` in line with enabledTabs and `disabled` at the cap —
  // both of which are equally true of a switch nothing can click. Neither ever dispatched an event.
  //
  // The input is `opacity:0; width:0; height:0; position:absolute` — it has no clickable area at
  // all. Every other toggle in the app makes its whole ROW a <label>, so the native label/input
  // association forwards a tap from anywhere in the row to the hidden checkbox; NotificationSettings
  // spells that out in a comment. This card used a <div>, so there was nothing to hit.
  //
  // So this drives the visible row, never the input, and asserts the write actually happened.
  let saved = null;
  const { root, act } = await mount({
    ...baseProps, enabledTabs: ['games'], saveAll: patch => { saved = patch; },
  });
  const rows = [...document.querySelectorAll('.settings-tab-row')];
  const screeningRow = rows[1];   // games, screening — Twin went 2026-09-22, Wiki 2026-11-03

  // The structural half: the row must BE the label, not merely contain a checkbox somewhere.
  assert.equal(screeningRow.tagName, 'LABEL',
    'the row must be a <label> so a tap anywhere on it reaches the zero-size checkbox');

  // The behavioural half: click the row itself and require a real write.
  await act(async () => {
    screeningRow.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.ok(saved, 'tapping the row must call saveAll');
  assert.deepEqual(saved.enabledTabs, ['games', 'screening'],
    `turning screening on should add it, got ${JSON.stringify(saved && saved.enabledTabs)}`);

  // And back off again, from the row.
  saved = null;
  const gamesRow = rows[0];
  await act(async () => {
    gamesRow.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.deepEqual(saved && saved.enabledTabs, [],
    `turning Rest off should remove it, got ${JSON.stringify(saved && saved.enabledTabs)}`);
  await act(async () => { root.unmount(); });
});

test('Settings: the optional-tabs card sits on the in-place / navigate-away boundary', async () => {
  // Pinned because this moved twice and the reasoning is easy to lose. The card must come AFTER the
  // controls you operate in place (calendar, theme, install, widget) and BEFORE every card that
  // navigates somewhere else (profile/notifications/lock, then privacy).
  //
  // It also cannot drift much lower: until 2026-11-19 DEFAULT_ENABLED_TABS was ['games'], so screening was off for
  // everyone and this card is the only place it is ever discovered.
  const { root, act } = await mount({ ...baseProps, enabledTabs: ['games'] });
  const order = [...document.querySelectorAll('.card')]
    .map(c => [...c.classList].find(x => x.startsWith('settings-card-')))
    .filter(Boolean);
  const at = name => order.indexOf(`settings-card-${name}`);
  assert.ok(at('tabs') > at('install'), 'the tabs card belongs below the in-place device controls');
  assert.ok(at('tabs') < at('subpages'), 'and above the cards that navigate away');
  assert.ok(at('tabs') < at('privacy'), 'privacy is a chevron row — it stays below');
  await act(async () => { root.unmount(); });
});

test('Settings: while the whole pool fits under the cap, there is no count line and nothing is blocked', async () => {
  // Until 2026-11-03 three tabs competed for two slots and the count line explained the limit. With
  // the wiki tab gone both fit, and «۲ از ۲ … اول یکی را خاموش کن» would invite her to add a tab that
  // does not exist. The capped rendering is kept for any future tab (Settings.jsx capBinds).
  const full = await mount({ ...baseProps, enabledTabs: ['games', 'screening'] });
  assert.equal(document.querySelector('.settings-tabs-count'), null, 'no count line when the cap cannot bind');
  assert.ok(!document.body.textContent.includes('اول یکی رو خاموش کن'));
  const disabled = [...document.querySelectorAll('.settings-tab-row input')].map(i => i.disabled);
  assert.deepEqual(disabled, [false, false], 'both chosen tabs stay switchable');
  await full.act(async () => { full.root.unmount(); });
});

test('Settings: bottom cards (profile/notif/lock/privacy/restart) all resolve real labels', async () => {
  const { root, act } = await mount(baseProps);
  const body = document.body.textContent;
  assert.ok(body.includes('پروفایل من'));
  assert.ok(body.includes('تنظیم اعلان‌ها'));
  assert.ok(body.includes('قفل برنامه'));
  assert.ok(body.includes('خاموشه'));
  assert.ok(body.includes('حریم خصوصی'));
  assert.ok(body.includes('جواب دادن دوباره به سؤال‌های شروع'));
  assert.ok(body.includes('از نو جواب بده'));
  await act(async () => { root.unmount(); });
});

test('Settings: «فقط روی این دستگاه» sits under «پروفایل من» and opens in place with the counts', async () => {
  const { root, act } = await mount(baseProps);
  const card = document.querySelector('.settings-card-subpages');
  const text = card.textContent;
  assert.ok(text.indexOf('پروفایل من') < text.indexOf('فقط روی این دستگاه'), 'directly after the profile row');
  assert.ok(text.includes('۴۲ روز ثبت‌شده'));
  assert.equal(text.includes('۲۹ روز'), false, 'collapsed until tapped');
  await act(async () => { card.querySelector('[data-setting="deviceData"] .settings-disclosure-summary').click(); });
  assert.ok(card.textContent.includes('۲۹ روز'));
  assert.ok(card.textContent.includes('به هیچ سروری نمی‌ره'));
  await act(async () => { root.unmount(); });
});

test('Settings: redesign — every mockup row carries its glyph, and static descriptions are gone', async () => {
  const { root, act } = await mount(baseProps);
  for (const sel of ['.settings-row-calendar', '.settings-row-theme', '.settings-row-profile', '.settings-row-notif',
    '.settings-row-lock', '.settings-row-privacy', '.settings-card-restart']) {
    assert.ok(document.querySelector(`${sel} .settings-row-icon svg`), `${sel} has its glyph`);
  }
  const body = document.body.textContent;
  for (const gone of ['نوع گاه‌شماری درون اپلیکیشن', 'تاریک یا روشن', 'زبان نمایش برنامه', 'اجرای دوباره‌ی راه‌اندازی اولیه']) {
    assert.equal(body.includes(gone), false, `static description still rendered: ${gone}`);
  }
  // Live state stays: the lock status and the logged-days count read under their labels.
  assert.ok(document.querySelector('.settings-row-lock .settings-disclosure-value').textContent.includes('خاموشه'));
  assert.ok(document.querySelector('.settings-row-device-data .settings-disclosure-value').textContent.includes('۴۲'));
  // Colour alone marks the chosen theme/calendar on screen, so the state must be exposed too.
  assert.equal(document.querySelector('[aria-label="ظاهر تیره"]').getAttribute('aria-pressed'), 'true');
  assert.equal(document.querySelector('.settings-cal-toggle button.on').getAttribute('aria-pressed'), 'true');
  await act(async () => { root.unmount(); });
});

test('Settings: the language card turns into the open (black) state only while open', async () => {
  const { root, act } = await mount(baseProps);
  const row = document.querySelector('.settings-row-language');
  assert.equal(row.classList.contains('is-open'), false);
  await act(async () => { row.querySelector('.settings-disclosure-summary').click(); });
  assert.equal(row.classList.contains('is-open'), true);
  assert.equal(row.querySelectorAll('.settings-lang-radio svg').length, 0, 'rings, not check marks');
  await act(async () => { root.unmount(); });
});

test('Settings: the install card disappears once the app is installed, and only then', async () => {
  const before = await mount(baseProps);
  assert.ok(document.querySelector('.settings-card-install'), 'shown while not installed');
  await before.act(async () => { before.root.unmount(); });
  const after = await mount({ ...baseProps, installIsStandalone: true });
  assert.equal(document.querySelector('.settings-card-install'), null, 'hidden once installed');
  assert.equal(document.body.textContent.includes('نصب برنامه'), false);
  await after.act(async () => { after.root.unmount(); });
});

test('Settings: lock row reflects enabled status and is hidden under decoy mode', async () => {
  const m1 = await mount({ ...baseProps, lock: { enabled: true } });
  assert.ok(document.body.textContent.includes('قفل برنامه'));
  assert.ok(document.body.textContent.includes('روشنه'));
  await m1.act(async () => { m1.root.unmount(); });

  const m2 = await mount({ ...baseProps, lock: { enabled: true }, isDecoy: true });
  assert.equal(document.body.textContent.includes('قفل برنامه'), false);
  await m2.act(async () => { m2.root.unmount(); });
});

test('Settings: profileRowDesc falls back to a real sentence with no profile', async () => {
  const { root, act } = await mount({ ...baseProps, profile: null });
  assert.ok(document.body.textContent.includes('مرحلهٔ زندگی، پیشگیری و چیزهایی که برات مهمه'));
  await act(async () => { root.unmount(); });
});

test('Settings: profileRowDesc maps lifeStage to its short status label, with intent count', async () => {
  const { root, act } = await mount({ ...baseProps, profile: { lifeStage: 'perimenopause', intents: ['symptoms', 'clinical'] } });
  assert.ok(document.body.textContent.includes('نزدیک یائسگی · ۲ مورد انتخاب‌شده'));
  await act(async () => { root.unmount(); });
});

test('Settings: profileRowDesc with no intents shows the stage alone, no dangling separator', async () => {
  const { root, act } = await mount({ ...baseProps, profile: { lifeStage: 'pregnant', intents: [] } });
  const body = document.body.textContent;
  assert.ok(body.includes('باردار'));
  assert.ok(!body.includes('باردار ·'));
  await act(async () => { root.unmount(); });
});

test('Settings: language picker is a collapsed row naming the current language, expanding to every locale', async () => {
  let saved = null;
  const { root, act } = await mount({
    ...baseProps, locale: 'fa', saveAll: patch => { saved = patch; },
  });
  const summary = document.querySelector('.settings-row-language .settings-disclosure-summary');
  assert.ok(summary, 'language disclosure row must exist');
  assert.equal(summary.getAttribute('aria-expanded'), 'false', 'collapsed by default');
  assert.equal(document.querySelector('.settings-row-language .settings-disclosure-value').textContent, 'فارسی', 'row states the current language in itself');
  assert.equal(document.querySelector('.settings-lang-list'), null, 'options are not rendered while collapsed');
  await act(async () => { summary.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  assert.equal(summary.getAttribute('aria-expanded'), 'true');
  const options = [...document.querySelectorAll('.settings-lang-list .settings-lang-option')];
  assert.equal(options.length, 8, 'all 8 supported locales must be offered');
  // Localized second line resolves through t() (not a raw key), and is omitted on the current language.
  const enOpt = options.find(b => b.textContent.includes('English'));
  assert.ok(enOpt.textContent.includes('انگلیسی'), 'English option carries its Persian name');
  const faOpt = options.find(b => b.getAttribute('aria-pressed') === 'true');
  assert.equal(faOpt.querySelector('.settings-lang-local'), null, 'no duplicate second line on the current language');
  // Re-tapping the current language is a no-op; tapping another saves it.
  await act(async () => { faOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  assert.equal(saved, null, 'tapping the selected language does not save');
  const frOpt = options.find(b => b.textContent.includes('Français'));
  await act(async () => { frOpt.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(saved, { locale: 'fr' }, 'clicking French calls saveAll with locale fr');
  await act(async () => { root.unmount(); });
});

// Notifications and app lock open IN PLACE (2026-09-23); profile and privacy stay pages.
const click = el => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

test('Settings: notifications row expands in place — toggles inline, no dialog, and a toggle saves', async () => {
  let saved = null;
  const { root, act } = await mount({ ...baseProps, notifSettings: { period: true }, saveAll: patch => { saved = patch; } });
  const summary = document.querySelector('.settings-row-notif .settings-disclosure-summary');
  assert.ok(summary, 'notifications row must be a disclosure, not a page link');
  assert.equal(document.querySelector('.notif-row-period'), null, 'toggles are not rendered while collapsed');
  await act(async () => { click(summary); });
  assert.equal(summary.getAttribute('aria-expanded'), 'true');
  const periodRow = document.querySelector('.settings-row-notif .notif-row-period');
  assert.ok(periodRow, 'the notification toggles render inside the row');
  assert.equal(document.querySelector('[role="dialog"]'), null, 'nothing opens as a dialog');
  // Turning a toggle OFF needs no permission prompt, so it exercises the real save path in jsdom.
  await act(async () => { click(periodRow.querySelector('input')); });
  assert.equal(saved && saved.notifSettings && saved.notifSettings.period, false, 'unticking saves notifSettings');
  await act(async () => { root.unmount(); });
});

test('Settings: lock row expands in place to the enable action, without repeating its own title', async () => {
  const { root, act } = await mount({ ...baseProps, lock: { enabled: false } });
  const summary = document.querySelector('.settings-row-lock .settings-disclosure-summary');
  assert.ok(summary, 'lock row must be a disclosure, not a page link');
  await act(async () => { click(summary); });
  const panel = document.querySelector('.settings-row-lock .settings-disclosure-panel');
  assert.ok(panel.querySelector('.lock-inline-btn'), 'the enable button is inside the row');
  assert.equal(document.querySelector('[role="dialog"]'), null, 'nothing opens as a dialog');
  assert.equal(panel.textContent.includes('قفل برنامه'), false, 'the row title is not repeated inside the panel');
  await act(async () => { root.unmount(); });
});

test('Settings: profile and privacy stay page links, not disclosures', async () => {
  const { root, act } = await mount(baseProps);
  for (const cls of ['settings-row-profile', 'settings-row-privacy']) {
    const row = document.querySelector('.' + cls);
    assert.ok(row.classList.contains('settings-row-link'), `${cls} opens a page`);
    assert.equal(row.querySelector('.settings-disclosure-summary'), null, `${cls} is not an in-place disclosure`);
  }
  await act(async () => { root.unmount(); });
});
