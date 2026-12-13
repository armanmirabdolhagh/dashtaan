// HelpGuideModal & SpotlightTour test suite & contextual walkthrough coverage
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let bundlePromise = null;
async function getBundle() {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const entry = `
        import React from 'react'; import { act } from 'react';
        import { createRoot } from 'react-dom/client';
        import { HelpGuideModal, HELP_SCREENS } from '../src/HelpGuideModal.jsx';
        import { SpotlightTour, findTargetElement } from '../src/SpotlightTour.jsx';
        import { MESSAGES_FA } from '../src/messages.fa.js';
        import { MESSAGES_AR } from '../src/messages.ar.js';
        import { setLocale } from '../src/locale-core.js';
        globalThis.__probe = { React, act, createRoot, HelpGuideModal, SpotlightTour, findTargetElement, HELP_SCREENS, MESSAGES_FA, MESSAGES_AR, setLocale };
      `;
      const out = await esbuild.build({
        stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
        bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
        loader: { '.jsx': 'jsx' },
      });
      await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
      closeEsbuildSockets();
      return globalThis.__probe;
    })();
  }
  return bundlePromise;
}

async function mountHelpGuide(props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const { React, act, createRoot, HelpGuideModal, HELP_SCREENS, MESSAGES_FA, MESSAGES_AR } = await getBundle();

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(HelpGuideModal, props)); });
  return { dom, root, act, HELP_SCREENS, MESSAGES_FA, MESSAGES_AR };
}

async function mountSpotlightTour(props, mockHtml = '<div id="root"></div>') {
  const dom = new JSDOM(`<!doctype html><body>${mockHtml}</body>`, { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const { React, act, createRoot, SpotlightTour, findTargetElement, HELP_SCREENS, MESSAGES_FA, MESSAGES_AR } = await getBundle();

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(SpotlightTour, props)); });
  return { dom, root, act, SpotlightTour, findTargetElement, HELP_SCREENS, MESSAGES_FA, MESSAGES_AR };
}

test('HELP_SCREENS: all 15 screens are declared with valid step counts', async () => {
  const { root, act, HELP_SCREENS, MESSAGES_FA, MESSAGES_AR } = await mountHelpGuide({ initialScreen: 'calendar', onClose: () => {} });
  try {
    assert.equal(HELP_SCREENS.length, 15);

    const expectedScreenIds = [
      'calendar', 'insights', 'games', 'data', 'doctor', 'tests', 'breastCheck',
      'notifications', 'settings', 'profileSettings', 'notificationSettings',
      'symptomSettings', 'postpartumSettings', 'mrsSettings', 'privacy'
    ];

    for (const id of expectedScreenIds) {
      const screen = HELP_SCREENS.find(s => s.id === id);
      assert.ok(screen, `Screen ${id} should exist in HELP_SCREENS`);
      assert.ok(screen.steps && screen.steps.length >= 2, `Screen ${id} should have at least 2 steps`);
      assert.ok(screen.labelKey in MESSAGES_FA, `labelKey ${screen.labelKey} should exist in MESSAGES_FA`);
      assert.ok(screen.labelKey in MESSAGES_AR, `labelKey ${screen.labelKey} should exist in MESSAGES_AR`);
      assert.ok(screen.subKey in MESSAGES_FA, `subKey ${screen.subKey} should exist in MESSAGES_FA`);
      assert.ok(screen.subKey in MESSAGES_AR, `subKey ${screen.subKey} should exist in MESSAGES_AR`);

      for (const step of screen.steps) {
        assert.ok(step.selector, `Step on screen ${id} must have a selector`);
        assert.ok(step.titleKey in MESSAGES_FA, `${step.titleKey} must exist in MESSAGES_FA`);
        assert.ok(step.titleKey in MESSAGES_AR, `${step.titleKey} must exist in MESSAGES_AR`);
        assert.ok(step.descKey in MESSAGES_FA, `${step.descKey} must exist in MESSAGES_FA`);
        assert.ok(step.descKey in MESSAGES_AR, `${step.descKey} must exist in MESSAGES_AR`);
        assert.ok(step.tipKey in MESSAGES_FA, `${step.tipKey} must exist in MESSAGES_FA`);
        assert.ok(step.tipKey in MESSAGES_AR, `${step.tipKey} must exist in MESSAGES_AR`);
      }
    }
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('findTargetElement: prioritizes first matching selector in list over earlier DOM elements matching subsequent selectors', async () => {
  const { root, act, findTargetElement } = await mountSpotlightTour({ screenId: 'calendar', onClose: () => {} }, `
    <div id="root"></div>
    <div class="head" id="early-general-head">Head</div>
    <div class="cycle-headline-block" id="specific-headline">Cycle Headline Block</div>
  `);
  try {
    // Stub getBoundingClientRect on elements so JSDOM treats them as having physical layout
    document.getElementById('early-general-head').getBoundingClientRect = () => ({ top: 10, left: 10, width: 200, height: 40 });
    document.getElementById('specific-headline').getBoundingClientRect = () => ({ top: 60, left: 10, width: 300, height: 80 });

    // In a comma-separated selector, the first matching selector in sequence should win, even if .head appears earlier in DOM
    const target = findTargetElement('.cycle-headline-block, .cal-section, .head');
    assert.ok(target);
    assert.equal(target.id, 'specific-headline', 'First listed selector must take priority over earlier DOM elements matching fallback selectors');
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('HelpGuideModal: renders initial screen and advances through steps', async () => {
  let closed = false;
  const { root, act } = await mountHelpGuide({ initialScreen: 'calendar', onClose: () => { closed = true; } });
  try {
    // Initial step: Step 1 of Calendar
    assert.ok(document.body.textContent.includes('تقویم و وضعیت چرخه'));
    assert.ok(document.body.textContent.includes('وضعیت و پیش‌بینی فاز چرخه'));
    assert.ok(document.body.textContent.includes('نکتهٔ کاربردی') || document.body.textContent.includes('نکته کاربردی'));

    // Click Next button
    const nextBtn = document.querySelector('.help-btn-next');
    assert.ok(nextBtn);
    await act(async () => { nextBtn.click(); });

    // Now on Step 2 (Fast Log)
    // The fast-log step was removed 2026-10-11 with the headline pill; step 2 is the day editor.
    assert.ok(document.body.textContent.includes('ویرایشگر کامل روز'));
    assert.ok(document.body.textContent.includes('مشاهدهٔ تور از ابتدا') || document.body.textContent.includes('شروع از اول')); // Replay button appears

    // Click Prev button
    const prevBtn = document.querySelector('.help-btn-prev');
    assert.ok(prevBtn);
    await act(async () => { prevBtn.click(); });

    // Back on Step 1
    assert.ok(document.body.textContent.includes('وضعیت و پیش‌بینی فاز چرخه'));

    // Advance to step 4 (last step of calendar)
    await act(async () => { nextBtn.click(); });
    await act(async () => { nextBtn.click(); });
    await act(async () => { nextBtn.click(); });
    assert.ok(document.body.textContent.includes('پنجرهٔ باروری و راهنمای رنگ‌ها'));

    // Next on last step completes and closes
    await act(async () => { nextBtn.click(); });
    assert.equal(closed, true);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('HelpGuideModal: keyboard navigation (ArrowLeft next, ArrowRight prev, Escape close)', async () => {
  let closed = false;
  const { root, act } = await mountHelpGuide({ initialScreen: 'calendar', onClose: () => { closed = true; } });
  try {
    assert.ok(document.body.textContent.includes('قابلیت ۱ از ۳'));

    // ArrowLeft moves next in RTL
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    });
    assert.ok(document.body.textContent.includes('قابلیت ۲ از ۳'));

    // ArrowRight moves back in RTL
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight' }));
    });
    assert.ok(document.body.textContent.includes('قابلیت ۱ از ۳'));

    // Escape closes modal
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    });
    assert.equal(closed, true);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

// LTR (2026-10-06). Both tours hardcoded the RTL mapping, so in English → stepped BACK. The
// active locale decides the direction (locale-core.js's arrowKeyStep). Negative control: swapping
// arrowKeyStep's two keys fails this vector and the RTL one above.
test('HelpGuideModal: in an LTR locale ArrowRight goes forward and ArrowLeft goes back', async () => {
  const { setLocale } = await getBundle();
  setLocale('en');
  const { root, act } = await mountHelpGuide({ initialScreen: 'calendar', onClose: () => {} });
  try {
    const step = () => (document.body.textContent.match(/(\d) از 3/) || [])[1];
    assert.equal(step(), '1');
    await act(async () => { window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight' })); });
    assert.equal(step(), '2', 'ArrowRight must move forward in LTR');
    await act(async () => { window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft' })); });
    assert.equal(step(), '1', 'ArrowLeft must move back in LTR');
  } finally {
    setLocale('fa');
    await act(async () => { root.unmount(); });
  }
});

test('HelpGuideModal: switching screens updates content and resets to step 1', async () => {
  const { root, act } = await mountHelpGuide({ initialScreen: 'calendar', onClose: () => {} });
  try {
    // Switch to Insights
    const insightsChip = Array.from(document.querySelectorAll('.help-chip')).find(el => el.textContent.includes('تحلیل و بینش‌ها'));
    assert.ok(insightsChip);
    await act(async () => { insightsChip.click(); });

    // Screen should switch to Insights, Step 1
    assert.ok(document.body.textContent.includes('میانگین و پایداری دوره‌ها'));

    // Switch to Games
    const gamesChip = Array.from(document.querySelectorAll('.help-chip')).find(el => el.textContent.includes('استراحت و آرامش'));
    assert.ok(gamesChip);
    await act(async () => { gamesChip.click(); });

    // Screen should switch to Games, Step 1
    assert.ok(document.body.textContent.includes('راهنمای تنفس آرام‌بخش'));
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('HelpGuideModal: replay button resets step to 1', async () => {
  const { root, act } = await mountHelpGuide({ initialScreen: 'insights', onClose: () => {} });
  try {
    const nextBtn = document.querySelector('.help-btn-next');
    assert.ok(nextBtn);

    // Advance to step 2 and step 3
    await act(async () => { nextBtn.click(); });
    await act(async () => { nextBtn.click(); });
    assert.ok(document.body.textContent.includes('نمودار دمای پایهٔ بدن (BBT)') || document.body.textContent.includes('نمودار دمای پایه بدن'));

    // Click Replay link
    const replayLink = document.querySelector('.help-replay-link');
    assert.ok(replayLink);
    await act(async () => { replayLink.click(); });

    // Should reset to step 1
    assert.ok(document.body.textContent.includes('میانگین و پایداری دوره‌ها'));
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('HelpGuideModal: close button invokes onClose callback', async () => {
  let closed = false;
  const { root, act } = await mountHelpGuide({ initialScreen: 'games', onClose: () => { closed = true; } });
  try {
    const closeBtn = document.querySelector('.help-guide-close-btn');
    assert.ok(closeBtn);
    await act(async () => { closeBtn.click(); });
    assert.equal(closed, true);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

// The step badge («گام ۱ از ۴») was replaced by the segmented progress bar in the 2026-09-14
// coach-mark redesign, so step position is read off which segment carries .is-active. Asserting
// on the segment count as well keeps this from passing when the progress bar renders empty.
function spotlightStep() {
  const segs = Array.from(document.querySelectorAll('.spotlight-progress .spotlight-seg'));
  return { step: segs.findIndex(el => el.classList.contains('is-active')) + 1, total: segs.length };
}

test('SpotlightTour: renders coachmark card, steps through, and closes', async () => {
  let closed = false;
  const mockDom = `
    <div id="root"></div>
    <div class="cycle-headline-block">Cycle Day 14</div>
  `;
  const { root, act } = await mountSpotlightTour({ screenId: 'calendar', onClose: () => { closed = true; } }, mockDom);
  try {
    // Should render step 1 of calendar
    assert.ok(document.querySelector('.spotlight-overlay'));
    assert.ok(document.querySelector('.spotlight-card'));
    assert.ok(document.body.textContent.includes('وضعیت و پیش‌بینی فاز چرخه'));
    assert.deepEqual(spotlightStep(), { step: 1, total: 3 });

    // Advance to step 2
    const nextBtn = document.querySelector('.spotlight-next-btn');
    assert.ok(nextBtn);
    await act(async () => { nextBtn.click(); });

    // Now on step 2
    // The fast-log step was removed 2026-10-11 with the headline pill; step 2 is the day editor.
    assert.ok(document.body.textContent.includes('ویرایشگر کامل روز'));
    assert.deepEqual(spotlightStep(), { step: 2, total: 3 });

    // Progress segments double as step tabs: tapping the first one jumps back to step 1.
    const firstSeg = document.querySelectorAll('.spotlight-progress .spotlight-seg')[0];
    assert.ok(firstSeg);
    await act(async () => { firstSeg.click(); });

    // Back on step 1
    assert.deepEqual(spotlightStep(), { step: 1, total: 3 });

    // Skip button works
    const skipBtn = document.querySelector('.spotlight-skip-btn');
    assert.ok(skipBtn);
    await act(async () => { skipBtn.click(); });
    assert.equal(closed, true, 'Skip button should trigger onClose');
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('SpotlightTour: keyboard navigation (ArrowLeft next, ArrowRight prev, Escape close) without stale closures', async () => {
  let closed = false;
  const { root, act } = await mountSpotlightTour({ screenId: 'calendar', onClose: () => { closed = true; } });
  try {
    assert.deepEqual(spotlightStep(), { step: 1, total: 3 });

    // Rapid ArrowLeft presses advance correctly
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    });
    assert.deepEqual(spotlightStep(), { step: 2, total: 3 });

    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    });
    assert.deepEqual(spotlightStep(), { step: 3, total: 3 });

    // ArrowRight moves backwards
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight' }));
    });
    assert.deepEqual(spotlightStep(), { step: 2, total: 3 });

    // Escape closes tour
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    });
    assert.equal(closed, true);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('SpotlightTour: openCatalog invokes callback', async () => {
  let catalogScreen = null;
  let closed = false;
  const { root, act } = await mountSpotlightTour({
    screenId: 'insights',
    onClose: () => { closed = true; },
    onOpenCatalog: (s) => { catalogScreen = s; },
  });
  try {
    const catalogLink = document.querySelector('.spotlight-catalog-link');
    assert.ok(catalogLink);
    await act(async () => { catalogLink.click(); });
    assert.equal(closed, true);
    assert.equal(catalogScreen, 'insights');
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('HELP_SCREENS: all step selectors are valid CSS selectors and parse without error', async () => {
  const { root, act, HELP_SCREENS } = await mountHelpGuide({ initialScreen: 'calendar', onClose: () => {} });
  try {
    for (const screen of HELP_SCREENS) {
      for (const step of screen.steps) {
        assert.ok(step.selector, `Screen ${screen.id} has a selector`);
        const parts = step.selector.split(',').map(s => s.trim()).filter(Boolean);
        assert.ok(parts.length > 0, `Screen ${screen.id} selector must have at least one selector part`);
        for (const part of parts) {
          assert.doesNotThrow(() => {
            document.querySelector(part);
          }, `Selector part "${part}" on screen "${screen.id}" must be valid CSS selector`);
        }
      }
    }
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('DataTab: spotlight tour selectors correctly match the right DataRow elements', async () => {
  const { root, act, findTargetElement, HELP_SCREENS } = await mountSpotlightTour({ screenId: 'data', onClose: () => {} }, `
    <div id="root"></div>
    <div class="data-row data-row-doctor" data-row-id="doctor" id="row-doctor">Doctor</div>
    <div class="data-row data-row-test" data-row-id="test" id="row-test">Test</div>
    <div class="data-row data-row-visitprep" data-row-id="visitprep" id="row-visitprep">Visit preparation</div>
    <div class="data-row data-row-backup" data-row-id="backup" id="row-backup">Backup</div>
  `);
  try {
    ['row-doctor', 'row-test', 'row-visitprep', 'row-backup'].forEach(id => {
      document.getElementById(id).getBoundingClientRect = () => ({ top: 100, left: 10, width: 300, height: 50 });
    });

    const dataScreen = HELP_SCREENS.find(s => s.id === 'data');
    assert.ok(dataScreen);

    // Step 1: Visit preparation (brief + PDF report)
    const el1 = findTargetElement(dataScreen.steps[0].selector);
    assert.ok(el1);
    assert.equal(el1.id, 'row-visitprep');

    // Step 2: Backup
    const el2 = findTargetElement(dataScreen.steps[1].selector);
    assert.ok(el2);
    assert.equal(el2.id, 'row-backup');

    // Step 3: Doctor / Tests
    const el3 = findTargetElement(dataScreen.steps[2].selector);
    assert.ok(el3);
    assert.equal(el3.id, 'row-doctor');
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('GamesHub: spotlight tour selectors match breathing, listen, grounding and the Win tile', async () => {
  const { root, act, findTargetElement, HELP_SCREENS } = await mountSpotlightTour({ screenId: 'games', onClose: () => {} }, `
    <div id="root"></div>
    <div class="games-grid" id="grid">
      <button class="game-card game-card-breathing" data-game="breathing" id="card-breathing">Breathing</button>
      <button class="game-card game-card-grounding" data-game="grounding" id="card-grounding">Grounding</button>
      <button class="game-card game-card-listen accent" data-game="listen" id="card-listen">Listen</button>
      <button class="game-card game-card-versus" data-game="versus" id="card-versus">Win</button>
    </div>
  `);
  try {
    ['card-breathing', 'card-grounding', 'card-listen', 'card-versus', 'grid'].forEach(id => {
      document.getElementById(id).getBoundingClientRect = () => ({ top: 100, left: 10, width: 300, height: 50 });
    });
    const gamesScreen = HELP_SCREENS.find(s => s.id === 'games');
    assert.ok(gamesScreen);
    const expected = ['card-breathing', 'card-listen', 'card-grounding', 'card-versus'];
    gamesScreen.steps.forEach((step, index) => {
      const el = findTargetElement(step.selector);
      assert.ok(el, `step ${index + 1} must find its tile`);
      assert.equal(el.id, expected[index]);
    });
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('Settings: spotlight tour selectors accurately match calendar, theme, and profile links', async () => {
  const { root, act, findTargetElement, HELP_SCREENS } = await mountSpotlightTour({ screenId: 'settings', onClose: () => {} }, `
    <div id="root"></div>
    <div class="settings-page">
      <div class="card settings-card-display">
        <div class="notif-row settings-row-calendar" data-setting="calendar" id="row-calendar">Calendar</div>
        <div class="notif-row settings-row-theme" data-setting="theme" id="row-theme">Theme</div>
      </div>
      <div class="card settings-card-subpages" id="card-subpages">
        <div class="notif-row settings-row-link settings-row-profile" id="row-profile">Profile</div>
        <div class="notif-row settings-row-link settings-row-notif" id="row-notif">Notif</div>
        <div class="notif-row settings-row-link settings-row-lock" data-setting="lock" id="row-lock">Lock</div>
      </div>
    </div>
  `);
  try {
    ['row-calendar', 'row-theme', 'card-subpages', 'row-profile', 'row-notif', 'row-lock'].forEach(id => {
      document.getElementById(id).getBoundingClientRect = () => ({ top: 100, left: 10, width: 300, height: 50 });
    });

    const settingsScreen = HELP_SCREENS.find(s => s.id === 'settings');
    assert.ok(settingsScreen);

    // Step 1: Calendar System
    const el1 = findTargetElement(settingsScreen.steps[0].selector);
    assert.ok(el1);
    assert.equal(el1.id, 'row-calendar');

    // Step 2: Theme
    const el2 = findTargetElement(settingsScreen.steps[1].selector);
    assert.ok(el2);
    assert.equal(el2.id, 'row-theme');

    // Step 3: Profile & Specialized Settings
    const el3 = findTargetElement(settingsScreen.steps[2].selector);
    assert.ok(el3);
    assert.equal(el3.id === 'card-subpages' || el3.id === 'row-profile', true);

    // Step 4: Lock
    const el4 = findTargetElement(settingsScreen.steps[3].selector);
    assert.ok(el4);
    assert.equal(el4.id, 'row-lock');
  } finally {
    await act(async () => { root.unmount(); });
  }
});


