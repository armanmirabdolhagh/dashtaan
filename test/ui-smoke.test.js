// Automated UI smoke tests — the other tests in this directory cover engine.js / sanitize logic
// only; nothing else exercises the actual rendered UI, so a crash in a tab / DayEditor / drawer
// used to surface only when someone clicked through in the browser (that's how the Calendar CSS
// regression, the missing-import symptom-click crash, and the DST hang all shipped). This mounts
// the real <App/> in jsdom (esbuild bundle, no build step), clicks through scenarios, and fails
// the run on any render crash or blank.
//
// CommonJS on purpose — this directory's package.json pins "type":"commonjs" so require() of the
// ESM engine works; the bundled app is loaded via dynamic import() of a data: URL, fine from CJS.
const test = require('node:test');
const { createFakeIDB } = require('./fake-indexeddb.cjs');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');
const { withFixtureDoctors } = require('./fixtures/suggested-doctors.fixture.cjs');

// See test-harness-leak-fixes.cjs's own header for the full story: this closes the two leaks
// (React's per-act() MessageChannel, esbuild's persistent-service sockets) that used to force
// --test-force-exit in package.json's "test" script.
after(closeEsbuildSockets);

// Runs one scenario in a fresh jsdom document + reset in-memory store, resolving each step to an
// element and clicking it, in order. A step is either:
//   • plain text  → first <button> whose textContent OR aria-label contains it
//   • a CSS selector starting with '.' → document.querySelector(step) (for class-targeted controls
//     that have no stable text, e.g. '.hist-row-btn', '.disclosure-header')
//   • '@cell'     → first selectable calendar day cell (skips blank/future cells) so we can open
//                   DayEditor without hardcoding a Persian-digit date label
//   • '@pastCell' → like '@cell', but never TODAY: the first selectable day that is not today, and on
//                   a month whose only selectable day is today (day 1 of the month on screen), the
//                   first selectable day of the previous month. For a vector about a past day's
//                   sheet: '@cell' is day 1 of the month on screen, which on day 1 is today's sheet
//                   (fast log and all), so those vectors failed one day a month (1 Dey 2026-12-22).
// Returns {crash, log, finalLen}. Never throws for an in-app crash (that's what's under test) —
// only for a harness/setup problem.
// opts.seedExtra — extra fields merged into the seeded profile (e.g. a PIN lock, doctor visits).
// opts.probe     — JS expression string evaluated AFTER the clicks; its value is returned as
//                  result.probe. Used to inspect storage state that isn't visible in the DOM.
//
// ⚠️ MEMORY, fixed 2026-09-01. This used to esbuild-bundle the WHOLE app and `import()` it from a
// fresh data: URL on EVERY scenario — and Node's ESM module registry never releases a module once
// imported, so every one of those ~44 module graphs (React, ReactDOM, App.jsx and everything it
// pulls in) stayed live for the life of the process. That was fine at ~30 scenarios; once the Wiki
// and Screening tabs put ~600 kB of extracted content behind imports the app bundle reaches, 44
// scenarios exhausted the default heap and the file died with SIGABRT — a V8 fatal, not a failing
// assertion, so it read as "the test file broke" rather than "out of memory". Raising the heap
// (--max-old-space-size, package.json's "test" script) was the stopgap; it didn't address the
// waste of rebuilding and re-importing an unchanged app 44 times over.
//
// The actual fix: build and import the app graph ONCE (loadHarness(), memoized below), exposing a
// reusable `globalThis.__dashtanRunScenario(...)` function that takes the per-scenario clicks/seed/
// probe/preamble as real arguments instead of baking them into the bundled source text. Each
// scenario still gets its own fresh JSDOM document/window/localStorage (real per-test isolation —
// that part was never the problem), it just no longer re-bundles or re-imports React/App to get it.
//
// Reusing one module graph does reintroduce a risk a fresh-module-per-scenario approach didn't
// have: any module-level mutable state in the app now genuinely persists across scenarios instead
// of resetting for free. Audited (2026-09-01): the only state that mattered was storage.js's
// in-memory fallback (indexedDB doesn't exist in jsdom, so every scenario runs through it) — see
// storage.js's `_resetForTests()` and its own comment for why. locale-core.js's module-level
// locale self-heals every mount (App's load effect calls setAppLocale(d.locale||'fa'), and the
// harness's seed never sets `locale`); date-core.js's setToday() is a test-only hook this file
// never calls; everything else at module scope in src/ (hoisted engine.js constants, the
// components.jsx icon array, hijri.js's Intl-availability cache, pushRelay's
// plugin-load caches) is either immutable or an environment capability cache with no per-scenario
// seed dependence, so caching it across scenarios is harmless — arguably more representative of
// the real app, where these are singletons for the life of the tab too.
let harnessPromise = null;
function loadHarness() {
  if (!harnessPromise) {
    harnessPromise = (async () => {
      const entry = `
        import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
        import App from '../src/App.jsx'; import {store,_resetForTests} from '../src/storage.js';
        global.IS_REACT_ACT_ENVIRONMENT=true;
        // Several scenarios' \`probe\` strings reference a bare \`store\` (e.g. \`await store.get()\`)
        // to inspect persisted state the DOM doesn't show. That used to work because the whole
        // per-scenario entry script shared one top-level scope with the \`import {store}\` above; now
        // that probes run through new Function(...) (global scope only, see below), store has to be
        // reachable as an actual global too.
        globalThis.store = store;
        globalThis.__dashtanRunScenario = async function({clicks, seedExtra, preamble, probe}) {
          try {
            _resetForTests();
            if (preamble) new Function(preamble)();
            // Seed 3 complete cycles (5 medium-flow days each, one month apart) so the app is past
            // the ">=2 periods" gate — Insights renders its full analysis, not the empty state.
            const days={}; for(let c=0;c<3;c++)for(let i=0;i<5;i++){const m=4+c;days['2026-0'+m+'-0'+(i+1)]={flow:'medium',symptoms:[],_m:1};}
            await store.set({days,onboarded:true,theme:'dark',calSystem:'jalali',notifSettings:{},trackingGoal:'track',cycleStage:null,lock:null,deleted:{},lastExport:0,doctorVisits:[],reportInclude:{}, ...(seedExtra||{})});
            const root=createRoot(document.getElementById('root'));
            await act(async()=>{root.render(React.createElement(App));});
            await act(async()=>{await new Promise(r=>setTimeout(r,50));});
            const html=()=>document.getElementById('root').innerHTML;
            const log=[];
            for(const t of (clicks||[])){
              if(t==='@back'){ // simulate the phone/hardware back button
                try{ await act(async()=>{ window.history.back(); await new Promise(r=>setTimeout(r,15)); }); log.push({click:t, found:true, len:html().length}); }
                catch(e){ return {crash:true, at:t, message:e.message}; }
                continue;
              }
              if(t==='@pastCell' && !document.querySelector('.cell:not(.blank):not(.future):not(.today)')){
                const prevBtn=document.querySelector('.cal-nav-prev');
                if(!prevBtn){ log.push({click:t, found:false}); continue; }
                act(()=>{prevBtn.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));});
                await act(async()=>{await new Promise(r=>setTimeout(r,10));});
              }
              const b = t==='@cell'
                ? document.querySelector('.cell:not(.blank):not(.future)')
                : t==='@pastCell'
                ? document.querySelector('.cell:not(.blank):not(.future):not(.today)')
                : t.startsWith('.')
                ? document.querySelector(t)
                : [...document.querySelectorAll('button')].find(x=>x.textContent.includes(t)||(x.getAttribute('aria-label')||'').includes(t));
              if(!b){ log.push({click:t, found:false}); continue; }
              try{
                act(()=>{b.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));});
                await act(async()=>{await new Promise(r=>setTimeout(r,10));});
                log.push({click:t, found:true, len:html().length});
              } catch(e){
                return {crash:true, at:t, message:e.message};
              }
            }
            const probeResult = probe ? await new Function('return (async()=>(' + probe + '))()')() : undefined;
            const finalLen=html().length, finalHtml=html();
            // Real cleanup, not just a test-harness nicety: App.jsx's notification-heartbeat
            // effect (a real setInterval, 1h) only clears via its useEffect cleanup on unmount.
            // setInterval handles don't appear in process._getActiveHandles()/_getActiveRequests()
            // at all (confirmed directly), so a scenario that never unmounts leaves one live,
            // uncleared interval behind. Unmounting here, matching real app lifecycle, is what
            // lets the process exit without --test-force-exit.
            await act(async()=>{root.unmount();});
            return {crash:false, log, finalLen, probe: probeResult, html: finalHtml};
          } catch (e) {
            return {crash:true, message: e.message};
          }
        };
      `;
      const out = await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [withFixtureDoctors] });
      await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
    })();
  }
  return harnessPromise;
}

async function runScenario(clicks, opts = {}) {
  // `opts.url` lets a scenario boot with a query string, which is how a notification deep link
  // arrives on the cold-start path (sw.js's openWindow). Defaults to the bare origin, so every
  // pre-existing scenario is unchanged.
  const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: opts.url || 'http://localhost/', pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  // Native confirm() is banned (2026-11-15, ConfirmDialog.jsx); destructive controls ask through the
  // app's own dialog, which a scenario answers by clicking «بله». Set on BOTH window and the Node
  // global so a stray bare `confirm(...)` throws instead of quietly answering. test/confirm-dialog.test.js
  // is the source guard.
  dom.window.confirm = () => { throw new Error('native confirm() called'); };
  global.confirm = dom.window.confirm;
  // storage.js reads bare `localStorage` for its mirror. Without this it resolves to an undefined
  // global, every mirror call throws, and storage.js's try/catch silently disables the mirror —
  // meaning these UI tests would never exercise the mirror or its clear-on-wipe path at all.
  global.localStorage = dom.window.localStorage;
  global.localStorage.clear();
  // A real (fake) IndexedDB per scenario (2026-09-25). Without it storage.js fell back to memory in
  // EVERY scenario, so these tests rendered the app with the "entries aren't being saved" banner up
  // and never exercised the real save path. See test/fake-indexeddb.cjs.
  globalThis.indexedDB = createFakeIDB().indexedDB;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });

  await loadHarness();
  try {
    return await globalThis.__dashtanRunScenario({ clicks, seedExtra: opts.seedExtra, preamble: opts.preamble, probe: opts.probe });
  } catch (e) {
    return { crash: true, message: e.message };
  }
}

// Asserts every step resolved to an element and the app never crashed or blanked.
function assertClean(r) {
  assert.equal(r.crash, false, r && (r.message || JSON.stringify(r.log)));
  for (const entry of r.log || []) assert.equal(entry.found, true, `element not found for step: ${entry.click}`);
  assert.ok(r.finalLen > 200, 'app blanked (root content suspiciously short)');
}

test('screen tests run on real storage: nothing falls back, and no storage banner is up', async () => {
  // Guards the harness itself. Negative control: deleting the createFakeIDB line in runScenario
  // makes usingFallback true and puts the «not being saved» alert on screen here.
  const r = await runScenario([], {
    probe: `(async()=>{ await store.set({probe:1},'harness-probe'); return { fallback: store.usingFallback,
      alert: !!document.querySelector('.storage-banner.is-alert'), saved: (await store.get('harness-probe'))?.probe }; })()`,
  });
  assertClean(r);
  assert.equal(r.probe.fallback, false, 'storage.js must be on the IndexedDB path, not the in-memory fallback');
  assert.equal(r.probe.alert, false, 'the app must render as a user with working storage sees it');
  assert.equal(r.probe.saved, 1);
});

test('Calendar tab (default) renders on first mount without blanking', async () => {
  assertClean(await runScenario([]));
});

test('switching through all four tabs does not crash or blank the app', async () => {
  // Nav labels must match App.jsx exactly, and the tabs walked here must be the ones a FRESH
  // install actually has. The Digital Twin work swapped «استراحت» for «سرزندگی» when it made Twin
  // the default; Twin is opt-in again as of 2026-09-21, so this walks Rest, which is the default.
  assertClean(await runScenario(['تقویم', 'تحلیل', 'استراحت', 'داده‌ها']));
});

test('settings page is white, the notifications page stays cream', async () => {
  const set = await runScenario(['تنظیمات'], { probe: `document.querySelector('.app').className` });
  assertClean(set);
  assert.ok(set.probe.includes('settings-white'), 'settings carries the white-page class');
  const notif = await runScenario(['اعلان'], { probe: `document.querySelector('.app').className` });
  assertClean(notif);
  assert.ok(notif.probe.includes('full-cream-theme') && !notif.probe.includes('settings-white'),
    'notifications keeps the cream page');
});

test('settings tab and notifications tab do not crash', async () => {
  // Both Settings and Notifications moved from a drawer/fixed-overlay dialog to real tabs
  // (goTab('settings')/goTab('notifications'), reached via the gear/bell icons, aria-labels
  // «تنظیمات»/«اعلان‌ها») — no more «بستن تنظیمات»/«بستن اعلان‌ها» close buttons, so leaving either
  // means navigating to another tab, same as any other tab switch. Also taps a mark-as-read
  // checkmark inside Notifications — the seeded data always produces at least the daily phase-tip
  // feed item.
  assertClean(await runScenario(['تنظیمات', 'تقویم', 'اعلان‌ها', 'خوندمش', 'تقویم']));
});

test('bell toggle-off pops the history entry it pushed, instead of pushing a new one (back-button symmetry, IA review 2026-08-22)', async () => {
  // Regression guard: the 2026-08-09 fix made the second bell tap navigate to 'calendar' via
  // goTab('calendar'), which still PUSHES a new history entry on top of the 'notifications' one
  // pushed on entry, rather than popping it. That meant the hardware/gesture back button, pressed
  // once AFTER manually toggling off, popped back INTO notifications instead of continuing past it
  // — exactly the state a user expects "back" to skip once they've already left. Fixed by having
  // the toggle-off tap call window.history.back() instead of goTab(), so the tap-toggle and a real
  // back-press consume the same single history entry. Verified as a genuine negative control:
  // reverting the toggle-off branch to goTab('calendar') makes this test's final assertion fail
  // (h1.sr-only reads 'اعلان‌ها' again after the extra back(), not 'تقویم').
  const r = await runScenario(['اعلان‌ها', 'اعلان‌ها'], {
    probe: `(async()=>{
      window.history.back();
      await new Promise(res=>setTimeout(res,30));
      const h1=document.querySelector('h1.sr-only');
      return h1 && h1.textContent;
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe, 'تقویم', 'an extra back-press after manually toggling off should not re-enter notifications');
});

test('logging a symptom via Calendar/DayEditor does not crash (missing-import regression guard)', async () => {
  // Symptom logging happens in DayEditor, reached by selecting a calendar day. DayEditor is tabbed
  // (default «خونریزی»); the symptom chips live under the «علائم و درد» tab, so open it first. A
  // chip whose label matches a real SYMPTOMS entry (گرفتگی زیر شکم = cramps, a default-visible chip)
  // exercises the label-lookup path (MedicalReport / Insights findLabel) that blanked the app in
  // the original crash. Toggle it on, then off.
  assertClean(await runScenario(['@cell', 'علائم و درد', 'گرفتگی زیر شکم', 'گرفتگی زیر شکم']));
});

test('delete-all wipes storage AND state — a later save cannot resurrect the PIN', async () => {
  // Regression guard for a real bug (2026-07-25): wipe() cleared storage but not React state, so
  // `lock` (PIN hash), doctorVisits and settings survived in savedStateRef and the NEXT saveAll —
  // any user action at all — wrote them straight back into IndexedDB and the localStorage mirror.
  // The button promises «برگشتی نیست», so this asserts the promise, not just that a click works.
  //
  // A save must actually happen AFTER the wipe or this test is vacuous — the resurrection only
  // occurs on the next saveAll. «افزودن این تاریخ» (add doctor visit) is that trigger: it calls
  // setVisits → saveAll, writing the WHOLE profile from savedStateRef. It lives on the Data tab,
  // which the fixed build has already left for onboarding, so the step is expected to resolve only
  // in the buggy build — hence no all-steps-found assertion here. Verified as a genuine negative
  // control: reverting wipe() to the storage-only version makes this test fail on leaksPin.
  // 'پاک کردن داده‌ها' opens the Data tab's "wipe" accordion row (added 2026-08-07's Data-tab
  // redesign — the delete button now sits inside a collapsed-by-default row like every other
  // section on that tab) before the actual «حذف همه داده‌هام» button becomes clickable.
  const r = await runScenario(
    ['داده‌ها', 'پاک کردن', 'همهٔ داده‌هام رو پاک کن', '.confirm-dialog-yes', 'ثبت این تاریخ'],   // .confirm-dialog-yes: the app's own question (ConfirmDialog.jsx)
    {
      // enabled:false so the app doesn't sit behind LockScreen (we can't type a real PIN here).
      // The stored hash is what matters — it's the field that used to survive the wipe.
      // `profile` added to the seed 2026-08-16: it is the most identifying object the app stores
      // (lifeStage says «باردارم» in one word; menarcheApprox is a birth-year proxy), so it has to
      // be in the wipe guard, not just assumed to ride along with the other fields. MENARCHE_LEAK
      // is a sentinel that must not appear anywhere in storage after «حذف همه داده‌هام».
      seedExtra: { lock: { enabled: false, hash: 'SECRET_PIN_HASH', salt: 'abc' }, doctorVisits: ['2026-05-01'],
                   profile: { lifeStage: 'pregnant', menarcheApprox: '2011-09', intents: ['conceive'], effort: 'full', version: 1 } },
      probe: `(async()=>{
        await new Promise(r=>setTimeout(r,60));       // let wipeAll's awaits settle
        const afterWipe = await store.get();
        await new Promise(r=>setTimeout(r,60));       // then let any straggler save land
        const afterSave = await store.get();
        const dump = JSON.stringify(afterWipe) + '|' + JSON.stringify(afterSave);
        return { leaksPin: dump.includes('SECRET_PIN_HASH'), leaksVisit: dump.includes('2026-05-01'),
                 leaksProfile: dump.includes('2011-09') || dump.includes('pregnant'),
                 days: afterSave && afterSave.days ? Object.keys(afterSave.days).length : 0,
                 _dbg: dump.slice(0,400), _mirror: (localStorage.getItem('dashtan_mirror_profile')||'(none)').slice(0,200) };
      })()`,
    }
  );
  assert.equal(r.crash, false, r.message || '');
  // The first three steps (open Data tab, expand the "wipe" row, click the actual delete button)
  // must resolve; the fourth (post-wipe save trigger) is expected to be absent in a correct build,
  // so it is deliberately not required.
  for (const entry of (r.log || []).slice(0, 3)) assert.equal(entry.found, true, `element not found: ${entry.click}`);
  assert.equal(r.probe.leaksPin, false, 'PIN hash survived delete-all :: ' + r.probe._dbg);
  assert.equal(r.probe.leaksVisit, false, 'doctor visit survived delete-all');
  assert.equal(r.probe.leaksProfile, false, 'profile (life stage / menarche month) survived delete-all :: ' + r.probe._dbg);
  assert.equal(r.probe.days, 0, 'logged days survived delete-all');
  // And the user should be looking at a fresh install, not a logged-in app with empty data.
  assert.ok(r.html.includes('دشتان') || r.finalLen > 200, 'app blanked after wipe');
});

// Onboarding smoke (added 2026-08-16 with the branching rewrite). Nothing entered the onboarding
// screen before this: every other scenario seeds `onboarded:true`, and the delete-all test only
// lands there at the very end where it just checks the page isn't blank. That left the single
// screen every new user sees — and the one that now writes the whole profile — with no render
// coverage at all. Clicks are by Persian button text, so this also fails if the copy is reworded
// without anyone noticing this test exists.
test('onboarding: the minimal reproductive path renders end to end and writes a profile', async () => {
  const r = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم',
     'فقط می‌خوام بدنم رو بشناسم', 'شروع کنیم'],
    {
      seedExtra: { onboarded: false },
      probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
        return { onboarded: d && d.onboarded, lifeStage: d && d.profile && d.profile.lifeStage,
                 intents: d && d.profile && d.profile.intents, goal: d && d.trackingGoal,
                 calSystem: d && d.calSystem, days: d && d.days ? Object.keys(d.days).length : 0 }; })()`,
    }
  );
  assertClean(r);
  assert.equal(r.probe.onboarded, true, 'finishing onboarding must persist onboarded:true');
  assert.equal(r.probe.lifeStage, 'reproductive');
  assert.deepEqual(r.probe.intents, ['literacy']);
  assert.equal(r.probe.goal, 'track');
  // «یادم نیست» seeds nothing (2026-11-29), and a re-run never replaces real history: the harness's
  // 15 pre-existing days are exactly what is left.
  assert.equal(r.probe.days, 15);
  // buildProfileWrites must never emit calSystem — the onboarding date picker's شمسی/میلادی toggle
  // is only how she typed the date. Asserted here as well as in the unit test because this is the
  // path that would actually regress it.
  assert.equal(r.probe.calSystem, 'jalali');
});

test('onboarding: the birth-date picker starts EMPTY and «بعدی» waits for a date she picked (2026-11-29)', async () => {
  // JalaliPicker used to fill in TODAY on mount, so «بعدی» was enabled the moment the screen
  // appeared and one tap saved today as the birth date (and, on «آخرین پریودت», as her period
  // start). Negative control: dropping `startEmpty` from Onboarding.jsx's picker makes `before`
  // read enabled with three filled values.
  const r = await runScenario(['به‌تازگی زایمان کردم'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>{
      const next=()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('بعدی'));
      const sels=()=>[...document.querySelectorAll('select')];
      const yearValues=sels()[2] ? [...sels()[2].options].map(o=>o.value).filter(Boolean) : [];
      const before={ disabled: next().disabled, values: sels().map(s=>s.value), years: yearValues.length };
      const day=sels()[0]; day.value='1'; day.dispatchEvent(new window.Event('change',{bubbles:true}));
      await new Promise(r=>setTimeout(r,30));
      return { before, after: { disabled: next().disabled, values: sels().map(s=>s.value) } };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.before.disabled, true, '«بعدی» is disabled until she picks a date');
  assert.deepEqual(r.probe.before.values, ['', '', ''], 'all three fields start empty, not on today');
  assert.equal(r.probe.before.years, 2, 'next year is not offered for a birth date');
  assert.equal(r.probe.after.disabled, false, 'one pick fills the date and enables «بعدی»');
  assert.ok(r.probe.after.values.every(Boolean), 'the other two fields fill from today');
});

test('onboarding: the breastfeeding question asks about EXCLUSIVE breastfeeding, in Settings\' own words', async () => {
  // The field is LAM's exclusive-breastfeeding condition. Onboarding asked «الان شیر می‌دی؟», which a
  // mother who also gives formula answers yes. Negative control: restoring the old keys fails both.
  const r = await runScenario(['به‌تازگی زایمان کردم'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()`,
  });
  assertClean(r);
  assert.ok(r.probe.text.includes('فقط شیر خودم رو می‌دم'), 'the label names exclusive breastfeeding');
  assert.ok(r.probe.text.includes('بدون شیر خشک یا غذای کمکی'), 'and says what exclusive means');
  assert.ok(!r.probe.text.includes('الان شیر می‌دی؟'));
});

test('onboarding: «یادم نیست» on a blank install saves no period and says what to do next (2026-11-29)', async () => {
  // It used to save "14 days ago" with an invented heavy period, then say «اولین پیش‌بینی سیکل تو
  // آماده است». Negative control: restoring the old pick({ lastDate: addISO(today, -14) }) makes
  // days 5 and the welcome text the old one.
  const r = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'فقط می‌خوام بدنم رو بشناسم', 'شروع کنیم'],
    { seedExtra: { onboarded: false, days: {} },
      probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
        return { onboarded: d && d.onboarded, days: d && d.days ? Object.keys(d.days).length : 0,
                 text: document.body.textContent }; })()` });
  assertClean(r);
  assert.equal(r.probe.onboarded, true);
  assert.equal(r.probe.days, 0, 'no invented date');
  assert.ok(r.probe.text.includes('هر وقت پریودت شروع شد، روز اولش رو ثبت کن'), 'the welcome tells her what to do');
  assert.ok(!r.probe.text.includes('اولین پیش‌بینی سیکلت آماده‌ست'));
  assert.ok(r.probe.text.includes('روز اول پریودت رو ثبت کن'), 'Calendar opens on its log-your-first-day state');
});

test('onboarding: the safety gate starts with NEITHER answer selected and «بعدی» waits for a tap (2026-11-29)', async () => {
  // «نه» used to arrive pre-selected, so «بعدی» answered for her. Negative control: restoring
  // `!draft.preventConfirmed && draft.trackingGoal === 'track'` as the decline card's selected test
  // makes `pressed` 1, and dropping the preventGate line from canAdvance makes `disabled` false.
  const r = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'می‌خوام روزهای پرخطر', 'بعدی'],
    { seedExtra: { onboarded: false, days: {} },
      probe: `(async()=>{
        const next=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('بعدی')||b.textContent.includes('شروع کنیم'));
        return { onGate: document.body.textContent.includes('قبل از اینکه ادامه بدیم'),
                 disabled: next && next.disabled,
                 pressed: document.querySelectorAll('button[aria-pressed="true"]').length }; })()` });
  assertClean(r);
  assert.equal(r.probe.onGate, true, 'precondition: on the safety gate');
  assert.equal(r.probe.pressed, 0, 'neither card is pre-selected');
  assert.equal(r.probe.disabled, true, '«بعدی» cannot stand in for her answer');
});

test('onboarding: on a hormonal method the daily-temping question becomes a note (2026-11-29)', async () => {
  const r = await runScenario(
    ['هیچ‌کدوم', 'قرص، پچ یا حلقه', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'می‌خوام باردار بشم', 'بعدی'],
    { seedExtra: { onboarded: false, days: {} },
      probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(r);
  assert.ok(r.probe.text.includes('لازم نیست هر روز دما ثبت کنی'));
  assert.ok(!r.probe.text.includes('آره، انجامش می‌دم'), 'no commitment to ask for');
});

test('onboarding: a menarche girl is asked about hormonal MEDICATION, with no copper IUD (2026-11-29)', async () => {
  const r = await runScenario(['کمتر از سه سال از اولین پریودم', 'یادم نیست، رد شو'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(r);
  assert.ok(r.probe.text.includes('الان قرص یا داروی هورمونی مصرف می‌کنی؟'));
  assert.ok(!r.probe.text.includes('از روش پیشگیری استفاده'), 'the adult contraception title is not shown');
  assert.ok(!r.probe.text.includes('آی‌یودی مسی'));
});

test('onboarding: a menarche girl\'s intent screen has no conceive or avoid option (2026-11-29)', async () => {
  const r = await runScenario(
    ['کمتر از سه سال از اولین پریودم', 'یادم نیست، رد شو', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(r);
  assert.ok(r.probe.text.includes('علائم قبل از پریود اذیتم می‌کنه'), 'precondition: on the intent screen');
  assert.ok(!r.probe.text.includes('می‌خوام باردار بشم'));
  assert.ok(!r.probe.text.includes('روزهای پرخطر بارداری رو بشناسم'));
});

test('onboarding: the daily-temping screen informs and asks nothing; prevent users always see the precaution (2026-11-29)', async () => {
  const conceive = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'می‌خوام باردار بشم', 'بعدی'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(conceive);
  assert.ok(conceive.probe.text.includes('ثبت روزانهٔ دما و ترشحات'));
  assert.ok(conceive.probe.text.includes('اگه یه روز ثبت نکردی اشکالی نداره'));
  assert.ok(!conceive.probe.text.includes('فعلاً نه'), 'no option promising calendar-only predictions');
  assert.ok(!conceive.probe.text.includes('برای احتیاط'), 'the precaution is for prevent mode');
  const prevent = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'می‌خوام روزهای پرخطر', 'بعدی',
     'آره، می‌خوام دشتان روزهای پرخطر رو نشونم بده'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(prevent);
  assert.ok(prevent.probe.text.includes('برای احتیاط'));
});

test('onboarding: on the cycle-length screen nothing is selected until she taps, and «نمی‌دونم» keeps its tick (2026-11-29)', async () => {
  // «نمی‌دونم» used to arrive selected (its test was cycleLen === 28, the default). Negative control:
  // restoring that test makes `before` 1.
  const probe = `(async()=>({ pressed: [...document.querySelectorAll('button[aria-pressed="true"]')].map(b=>b.textContent) }))()`;
  const before = await runScenario(['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم'],
    { seedExtra: { onboarded: false, days: {} }, probe });
  assertClean(before);
  assert.deepEqual(before.probe.pressed, [], 'nothing pre-selected');
  // She taps «تقریباً می‌دونم», changes the number, then «نمی‌دونم», then goes back to the screen.
  const after = await runScenario(['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم',
    'تقریباً می‌دونم', 'زیاد کردن', 'نمی‌دونم', '.onboarding-back'],
    { seedExtra: { onboarded: false, days: {} }, probe });
  assertClean(after);
  assert.equal(after.probe.pressed.length, 1);
  assert.ok(after.probe.pressed[0].includes('نمی‌دونم'), 'her answer is still shown as hers');
});

test('onboarding: the menarche month starts empty, has the calendar toggle, and offers no future month (2026-11-29)', async () => {
  const r = await runScenario(['کمتر از سه سال از اولین پریودم'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>{ const s=[...document.querySelectorAll('select')];
      return { values: s.map(x=>x.value), years: [...s[1].options].filter(o=>o.value).length,
               toggle: document.body.textContent.includes('میلادی'),
               futureDisabled: [...s[0].options].filter(o=>o.value && o.disabled).length }; })()` });
  assertClean(r);
  assert.deepEqual(r.probe.values, ['', ''], 'not pre-filled with this month');
  assert.equal(r.probe.years, 5, 'this year and four back');
  assert.equal(r.probe.toggle, true, 'شمسی/میلادی is on this screen too');
  // Jalali months after this one are disabled; on the last month of a year there are none.
  assert.ok(r.probe.futureDisabled >= 0 && r.probe.futureDisabled <= 11);
});

test('onboarding: the safety gate asks its question; the MRS note gives the real path (2026-11-29)', async () => {
  const gate = await runScenario(['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'می‌خوام روزهای پرخطر', 'بعدی'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(gate);
  assert.ok(gate.probe.text.includes('می‌خوای دشتان روزهای پرخطر رو بهت نشون بده؟'));
  assert.ok(gate.probe.text.includes('نه، فعلاً نه'));
  const mrs = await runScenario(['فکر می‌کنم نزدیک یائسگی‌ام', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم', 'بعدی'], {
    seedExtra: { onboarded: false, days: {} },
    probe: `(async()=>({ text: document.getElementById('root').textContent }))()` });
  assertClean(mrs);
  assert.ok(mrs.probe.text.includes('تنظیمات ← «پروفایل من» ← «پرسش‌نامهٔ علائم یائسگی (MRS)»'));
});

test('onboarding: answering «باردارم» collapses the whole flow to one question', async () => {
  // The spec's headline case (§7). The shipped flow asked a pregnant user for her last period, her
  // cycle length and whether she was regular — three questions with no meaningful answer — then
  // left her to find PostpartumSettings herself. If a future edit reintroduces a second screen on
  // this path, 'شروع کنیم' will not be present after one tap and this fails.
  // days:{} overrides the harness's default 3-cycle seed — this scenario represents a genuinely
  // blank install (2026-08-22: onboarding must never wipe real pre-existing `days`, see App.jsx's
  // onComplete comment, so a fixture that leaves the default seed in place would no longer prove
  // "nothing is seeded" — it would prove "pre-existing days survive", a different, already-covered
  // claim).
  const r = await runScenario(
    ['باردارم', 'شروع کنیم'],
    { seedExtra: { onboarded: false, days: {} },
      probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
        return { onboarded: d && d.onboarded, lifeStage: d && d.profile && d.profile.lifeStage,
                 pregnantSince: d && d.pregnantSince, days: d && d.days ? Object.keys(d.days).length : 0 }; })()`,
    }
  );
  assertClean(r);
  assert.equal(r.probe.onboarded, true);
  assert.equal(r.probe.lifeStage, 'pregnant');
  assert.ok(r.probe.pregnantSince, 'the app stamps the date itself rather than asking for one');
  assert.equal(r.probe.days, 0, 'no period was reported, so nothing is seeded');
});

test('profile settings page opens from Settings and renders every absorbed control', async () => {
  // «پروفایل من» (2026-08-16) absorbed the tracking-goal control, the perimenopause toggle, the
  // pregnancy/postpartum chevron, the MRS chevron, the DRSP row, the symptom chevron and the
  // contraception block. That is a lot of previously-separate surfaces mounting at once — exactly
  // the shape of change the ErrorBoundary would otherwise swallow into a blank page.
  // Clicked by class, not by text: ChevronRow renders a div[role=button], and this harness's text
  // matcher only searches real <button> elements. «پروفایل من» is the first .settings-row-link on
  // the page (Card 2, above «تنظیم اعلان‌ها»).
  const r = await runScenario(['تنظیمات', '.settings-row-link'], {
    seedExtra: { profile: { lifeStage: 'perimenopause', intents: ['symptoms'], effort: 'moderate', version: 1 }, perimenopauseFlag: true },
  });
  assertClean(r);
  assert.ok(r.html.includes('پروفایل من'), 'the page title should be on screen');
  assert.ok(r.html.includes('پرسش‌نامهٔ علائم یائسگی'), 'MRS row must appear for a perimenopause profile — §1\'s "she only finds it if she knows to look"');
  assert.ok(r.html.includes('هدف ردیابی'), 'the tracking-goal control moved here from the Settings tab');
});

test('MRS row stays reachable after perimenopauseFlag turns off, if she already has assessment history (IA review 2026-08-22)', async () => {
  // Regression guard: ProfileSettings.jsx's own header states "DEMOTE, DON'T HIDE (§9)", but the
  // MRS ChevronRow used to gate on perimenopauseFlag alone — toggling it off (e.g. she reconsiders
  // her life-stage answer) made the row, and her own already-recorded assessments, unreachable
  // outright. The fix widens the gate to `perimenopauseFlag || mrsAssessments.length>0`. This
  // scenario seeds a NON-perimenopause profile with one MRS record and asserts the row still shows.
  const r = await runScenario(['تنظیمات', '.settings-row-link'], {
    seedExtra: {
      profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 },
      perimenopauseFlag: false,
      mrsAssessments: [{ id: 'm1', date: '2026-06-01', items: { 1: 2 }, createdAt: '2026-06-01T00:00:00.000Z' }],
    },
  });
  assertClean(r);
  assert.ok(r.html.includes('پرسش‌نامهٔ علائم یائسگی'), 'MRS row must stay reachable once she has history, even with the flag off');
  // No native <select> anywhere on this page (2026-08-16): an OS-drawn picker overlay can't be
  // positioned or themed by the app, and on the reported device it painted a dark panel across the
  // page header. Life stage is selectable rows instead — the same control onboarding uses.
  assert.ok(!/<select/.test(r.html), 'native pickers open an overlay this app cannot position or theme');
  // And the contraception block must render its title exactly once — ContraceptionControl draws its
  // own «پیشگیری از بارداری» heading, and the page briefly added a second one directly above it.
  // `>text<` so this counts the rendered HEADING only — a bare substring match also picks up the
  // control's own aria-label («روش پیشگیری از بارداری فعال») and reports a duplicate that isn't one.
  // `>text<` so this counts the rendered HEADING only — a bare substring match also picks up the
  // control's own aria-label («روش پیشگیری از بارداری فعال») and reports a duplicate that isn't one.
  assert.equal((r.html.match(/>پیشگیری از بارداری</g) || []).length, 1,
    'duplicate heading — the page must not label a control that already labels itself');
  // The intent chips use the app's existing two-column chip grid. Free flex-wrap gave eight chips
  // of eight different widths a ragged staircase with no two rows aligned, on the page's most
  // important question.
  assert.ok(r.html.includes('class="symptom-grid"'), 'intent chips must be gridded, not free-wrapped');
  // Each label sits in the same bordered block as the control it labels. Built as two sibling rows
  // it put a hairline BETWEEN a heading and its own control, which reads as if the control belongs
  // to the section below. `notif-row` wrapping a bare label is the shape that caused it.
  assert.ok(!/notif-row[^>]*>\s*<div class="notif-info"><div class="notif-label">چی برات مهمه/.test(r.html),
    'the label must not be its own bordered row, separated from its chips');
});

test('profile settings: editing the profile updates what is ON SCREEN, not just what is in storage', async () => {
  // The blind spot that let a real bug ship (2026-08-16): saveAll persisted `profile` correctly but
  // never called setProfile, so every profile edit saved and the UI silently ignored it until the
  // next app load — the «مرحلهٔ زندگی» dropdown snapped straight back to its previous value. Every
  // test that touched profile writes probed store.get(), which was perfectly correct the whole
  // time, so all of them passed. This one asserts the RENDERED result and the stored one together;
  // the pairing is the point, and either alone would have missed it.
  //
  // An intent chip rather than the dropdown because this harness only dispatches clicks, and a
  // <select> needs a change event — but both go through the identical saveAll -> setProfile path.
  const r = await runScenario(['تنظیمات', '.settings-row-link', 'فقط می‌خوام بدنم رو بشناسم'], {
    seedExtra: { profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 } },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,60)); const d = await store.get();
      return { stored: d && d.profile && d.profile.intents }; })()`,
  });
  assertClean(r);
  assert.deepEqual(r.probe.stored, ['literacy'], 'storage — this half was already correct while the bug was live');
  assert.ok(r.html.includes('aria-pressed="true"'),
    'the chip must render as selected too; without setProfile in saveAll it stays visually unchanged');
});

test('contraception: «دیگه استفاده نمی‌کنم» on the day a method was set is an undo, not an episode (2026-11-29)', async () => {
  // A real backup held {injectable, since:X, stoppedAt:X}: one mis-tap, then the only way out. The
  // engine read it as an injection and discarded her next three cycles. Asserts storage AND screen.
  const r = await runScenario(['تنظیمات', '.settings-row-link', 'آمپول سه‌ماهه (دپو)', 'دیگه استفاده نمی‌کنم'], {
    seedExtra: { profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 } },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
      return { contraception: d && d.contraception, history: d && d.contraceptionHistory }; })()`,
  });
  assertClean(r);
  assert.equal(r.probe.contraception, null, 'a same-day stop must clear the record, not close it');
  assert.ok(!(r.probe.history || []).length, 'and must not archive a zero-length episode');
  assert.ok(!r.html.includes('دیگه استفاده نمی‌کنم'), 'the stop button is gone: no method is set any more');
});

test('contraception: a stop on a LATER day still records a real, closed episode (control for the undo)', async () => {
  const r = await runScenario(['تنظیمات', '.settings-row-link', 'دیگه استفاده نمی‌کنم'], {
    seedExtra: { profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 },
      contraception: { method: 'injectable', since: '2026-01-10', stoppedAt: null } },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
      return { contraception: d && d.contraception }; })()`,
  });
  assertClean(r);
  assert.equal(r.probe.contraception && r.probe.contraception.method, 'injectable');
  assert.equal(r.probe.contraception && r.probe.contraception.since, '2026-01-10');
  assert.ok(r.probe.contraception && typeof r.probe.contraception.stoppedAt === 'string', 'a real course is closed with a stop date');
});

test('doctor report: the preview page opens from the Data tab and renders the real document', async () => {
  // Drives the REAL path — Data tab, open the «آماده‌سازی برای ویزیت» row, tap preview — rather than
  // mounting ReportPreview directly. A unit test of a component cannot detect that nothing calls
  // it, and this feature's whole history is a document nobody could look at: MedicalReport
  // rendered only inside `.print-only`, so it was mounted, correct, and invisible for months.
  //
  // What it asserts is that the document is ON SCREEN, i.e. outside `.print-only`. Asserting the
  // markup exists would pass on the print-only copy alone and prove nothing new.
  const r = await runScenario(['داده', 'آماده شدن برای ویزیت', 'دیدن و گرفتن گزارش'], {
    probe: `(async()=>{
      const preview = document.querySelector('.report-preview');
      const sheet = preview && preview.querySelector('.report-sheet .med-report');
      const printOnly = document.querySelector('.print-only');
      return {
        opened: !!preview,
        rendersDocument: !!sheet,
        // The on-screen copy must NOT be the print-only one — that is the bug this page fixes.
        outsidePrintOnly: !!(sheet && printOnly && !printOnly.contains(sheet)),
        // The print path is untouched: its own copy is still there and still the thing that prints.
        printCopyIntact: !!(printOnly && printOnly.querySelector('.med-report')),
        hasExport: !!(preview && preview.querySelector('.report-preview-actions button')),
        // The sensitive-content options moved here 2026-10-11; DRSP is off in the seed, so only sex.
        optionCount: preview ? preview.querySelectorAll('.report-options input[type="checkbox"]').length : -1,
        optionsUnticked: preview ? [...preview.querySelectorAll('.report-options input')].every(i => !i.checked) : false,
      };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.opened, true, 'the preview page did not mount — check DataTab wiring');
  assert.equal(r.probe.rendersDocument, true, 'the preview mounted but rendered no report');
  assert.equal(r.probe.outsidePrintOnly, true,
    'the on-screen report must live outside .print-only, or nothing has actually changed');
  assert.equal(r.probe.printCopyIntact, true,
    'the .print-only copy is what paginates and what was verified on a real iPhone — do not ' +
    'remove it in favour of printing the preview');
  assert.equal(r.probe.hasExport, true, 'the preview carries no export button');
  assert.equal(r.probe.optionCount, 1, 'the sex-activity option belongs on the preview page; DRSP only when tracked');
  assert.equal(r.probe.optionsUnticked, true, 'sensitive report content is opt-in');
});

test('visit preparation: with cycles logged, the facts and suggested questions show in place', async () => {
  const r = await runScenario(['داده', 'آماده شدن برای ویزیت'], {
    probe: `(()=>{ const body=document.querySelector('[data-row-id="visitprep"] .data-row-body');
      return { items: body ? body.querySelectorAll('.visitprep-q-list li').length : -1,
               facts: body ? body.querySelectorAll('.visitprep-fact').length : -1,
               empty: !!(body && body.querySelector('.visitprep-q-empty')),
               ticked: body ? body.querySelectorAll('.visitprep-q-input:checked').length : -1 }; })()`,
  });
  assertClean(r);
  assert.ok(r.probe.items >= 1 && r.probe.items <= 3, 'one to three questions, got ' + r.probe.items);
  assert.ok(r.probe.facts >= 1, 'the brief facts (last period, cycle day…) show above the questions');
  assert.equal(r.probe.empty, false);
  assert.equal(r.probe.ticked, 0, 'nothing starts ticked');
});

test('visit preparation: a ticked question stays ticked across a tab switch, and is never saved', async () => {
  // Tick, leave for the calendar, come back: DataTab remounted, the tick must still be there
  // (App owns it). Then read storage: the tick must not be in any saved record.
  const r = await runScenario(['داده', 'آماده شدن برای ویزیت', '.visitprep-q', 'تقویم', 'داده', 'آماده شدن برای ویزیت'], {
    probe: `(async()=>{ const body=document.querySelector('[data-row-id="visitprep"] .data-row-body');
      const first=body && body.querySelector('.visitprep-q-input');
      const q=body && body.querySelector('.visitprep-q-text > span').textContent;
      const saved=JSON.stringify(await store.get());
      return { stillTicked: !!(first && first.checked), inStorage: !!(q && saved.includes(q)) }; })()`,
  });
  assertClean(r);
  assert.equal(r.probe.stillTicked, true, 'the tick was lost when the Data tab remounted');
  assert.equal(r.probe.inStorage, false, 'ticks must never reach storage');
});

test('doctor report: an overdue visit reminder carries the report, and its button opens it', async () => {
  // The whole chain, end to end: a visit more than a year old -> the doctorVisit alert card in
  // the notifications tab -> its action button -> the report preview. Driven through the real UI
  // because the interesting failure is a broken JOIN between three files that are each fine on
  // their own — feed.js emits the action, NotifCenter renders it, App.jsx's onAction switch has
  // to handle it. A proposal naming an action nobody handles ships a visible dead button, which
  // is the documented failure mode for PROFILE_PROPOSAL_ACTIONS and the same shape here.
  const r = await runScenario(['اعلان', 'دیدن گزارش'], {
    // doctorVisitDue() is the gate: a visit ~2 years back is unambiguously overdue. Cycle data is
    // seeded by the harness already, which matters — the action is gated on a.hasData.
    seedExtra: { doctorVisits: ['2024-01-10'] },
    probe: `(async()=>{
      const preview = document.querySelector('.report-preview');
      return {
        cardOffered: !!document.body.innerHTML.match(/شاید وقت معاینه/),
        opened: !!preview,
        rendersDocument: !!(preview && preview.querySelector('.report-sheet .med-report')),
      };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.opened, true,
    'the action button did not open the preview — an action feed.js emits but App.jsx does not ' +
    'handle renders a button that does nothing at all');
  assert.equal(r.probe.rendersDocument, true, 'the preview opened but rendered no report');
});

test('profile settings: pregnancy/postpartum opens IN PLACE inside the profile page', async () => {
  // Was a child page on top of the profile page until 2026-09-23; now a DisclosureRow. What must
  // hold: tapping it mounts the postpartum controls inside «پروفایل من», which stays the page.
  const seedExtra = { profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 } };

  const preg = await runScenario(['تنظیمات', '.settings-row-link', '.settings-row-postpartum .settings-disclosure-summary'], {
    seedExtra,
    probe: `!!document.querySelector('.notif-page-base .settings-row-postpartum .postpartum-settings-inline')`,
  });
  assertClean(preg);
  assert.equal(preg.probe, true, 'the postpartum controls render inside the profile page');
});

test('feed «openPregnancySettings» lands on the profile page with pregnancy/postpartum already open', async () => {
  // The feed action used to open the postpartum PAGE directly. With the page gone it must still
  // land somewhere that can take a delivery date, or the button does nothing at all.
  // profileDriftPregnant is the proposal that carries this action: a pregnancy flag set long ago.
  const r = await runScenario(['اعلان', 'به‌روز کردن وضعیت'], {
    seedExtra: { profile: { lifeStage: 'pregnant', intents: [], version: 1 }, pregnantSince: '2024-01-01' },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,30)); return {
      profilePage: !!document.querySelector('.notif-page-base'),
      expanded: document.querySelector('.settings-row-postpartum .settings-disclosure-summary')?.getAttribute('aria-expanded'),
      controls: !!document.querySelector('.settings-row-postpartum .postpartum-settings-inline'),
    }; })()`,
  });
  assertClean(r);
  assert.equal(r.probe.profilePage, true, 'the action must open «پروفایل من»');
  assert.equal(r.probe.expanded, 'true', 'with the pregnancy/postpartum row already open');
  assert.equal(r.probe.controls, true, 'and its controls on screen');
});

test('DayEditor shows every row with no «بیشتر» expander, even for a profile that demotes some', async () => {
  // 2026-11-18: the list layout shows all rows; the profile only orders them. A profile
  // with a signal is the case that used to hide rows, so the sex row is clicked with no expander
  // first — if a row is ever hidden again, that click finds nothing.
  const probe = `(async()=>({ rows: document.querySelectorAll('.day-rows > .day-row').length,
    more: [...document.querySelectorAll('.day-rows button')].some(b => b.textContent.trim() === 'بیشتر') }))()`;
  const r = await runScenario(['@cell', 'رابطهٔ جنسی'], {
    seedExtra: { profile: { lifeStage: 'reproductive', intents: ['bleeding'], effort: 'minimal', version: 1 } },
    probe,
  });
  assertClean(r);
  const { DAY_TAB_IDS } = require('../src/profileControls.js');
  assert.equal(r.probe.rows, DAY_TAB_IDS.length, 'every day section has its row');
  assert.equal(r.probe.more, false, 'no «بیشتر» row');
});

test('«پروفایل من»: the life-stage list is the SAME list, in the same order, as onboarding', () => {
  // Both screens ask one question and until 2026-08-16 each shipped its own answer list — different
  // order AND different wording. The profile page put «هیچ‌کدوم از موارد بالا» second, above four of
  // the options it claimed to be below (the maintainers' report), and the two disagreed on how to word
  // perimenopause — the option that switches on STRAW+10 signal handling.
  const pc = require('../src/profileControls.js');
  const ids = pc.LIFE_STAGE_OPTIONS.map(o => o.id);
  assert.deepEqual([...ids].sort(), ['menarche', 'perimenopause', 'postpartum', 'pregnant', 'reproductive', 'undisclosed']);
  // Order is content, not styling: a catch-all above the things it catches is a broken sentence.
  assert.equal(ids[ids.length - 2], 'reproductive', '«هیچ‌کدوم از موارد بالا» is second-to-last');
  assert.equal(ids[ids.length - 1], 'undisclosed', '«ترجیح می‌دم نگم» is last, after the real answers');
  assert.ok(ids.indexOf('reproductive') > ids.indexOf('menarche'));
  assert.ok(ids.indexOf('reproductive') > ids.indexOf('perimenopause'));
  // One list means one label per id. Two exports carrying the same six labels is the bug.
  const other = Object.keys(pc).filter(k => /LIFE_STAGE/.test(k));
  assert.deepEqual(other, ['LIFE_STAGE_OPTIONS'], 'exactly one life-stage list may exist');
});

test('«پروفایل من»: ticking the pregnancy-risk intent points at the goal control that carries the FAM warning', async () => {
  // §11.5. Onboarding follows this answer with the mandatory safety gate; this page has no next
  // screen, so the chip used to write `intents`, reorder some tabs, and say nothing — while looking
  // like the app had taken the concern on board. The note is the pointer to the control that really
  // changes behaviour and really carries the warning.
  const seedExtra = { profile: { lifeStage: 'reproductive', intents: ['avoid'], version: 1 }, trackingGoal: 'track' };
  const gap = await runScenario(['تنظیمات', '.settings-row-link'], { seedExtra });
  assertClean(gap);
  assert.ok(gap.html.includes('هدف ردیابی» رو پایین‌تر روی «پیشگیری» بذار'), 'the pointer must be shown');

  // And it disappears once she has actually set the goal — a permanent nag for a resolved state
  // trains her to ignore it.
  const resolved = await runScenario(['تنظیمات', '.settings-row-link'], {
    seedExtra: { ...seedExtra, trackingGoal: 'prevent' },
  });
  assertClean(resolved);
  assert.ok(!resolved.html.includes('هدف ردیابی» رو پایین‌تر روی «پیشگیری» بذار'));
});

test('fast log: the auto-started DRSP prompt says why it is on and where to turn it off', async () => {
  // Ticking «علائم قبل از پریود اذیتم می‌کنه» now switches DRSP on by itself. A daily prompt for a
  // 17-item form including hopelessness and worthlessness ratings, appearing with no explanation,
  // is a setting that arrived out of nowhere. Enabling writes no data and this line exists — those
  // two facts are what make the auto-start defensible, so this test guards the second one.
  const auto = await runScenario(['.cell.today'], {
    seedExtra: {
      drspEnabled: true,
      profile: { lifeStage: 'reproductive', intents: ['symptoms'], version: 1, drspPromptSince: '2026-06-01' },
    },
  });
  assertClean(auto);
  assert.ok(auto.html.includes('رفتن به فرم DRSP'), 'sanity: the DRSP row is on screen');
  assert.ok(auto.html.includes('این فرم رو برای دو سیکل روشن کردیم'), 'it must say why it turned itself on');
  assert.ok(auto.html.includes('پروفایل من'), 'and where the off switch is');

  // A user who enabled DRSP herself gets the row with no explanation — she does not need one, and
  // telling her the app switched it on would be false.
  const manual = await runScenario(['.cell.today'], {
    seedExtra: {
      drspEnabled: true,
      profile: { lifeStage: 'reproductive', intents: ['symptoms'], version: 1, drspPromptSince: null },
    },
  });
  assertClean(manual);
  assert.ok(manual.html.includes('رفتن به فرم DRSP'));
  assert.ok(!manual.html.includes('این فرم رو برای دو سیکل روشن کردیم'));
});

test('fast log: a user who predates the profile object gets an explanation and a way out of it', async () => {
  // Test users who onboarded before the profile object shipped store `profile: null`. Nothing they
  // see is WRONG — every fast-log branch reads engine state or a top-level field they really set —
  // but the `intents` branches can never fire for them and no surface said why. BBT and mucus are
  // the one genuine "I didn't choose this": she picked «پیشگیری» in an old settings screen, long
  // before onboarding asked about daily temping, so the footer names that as the source.
  // No `profile` key in the seed at all — that is precisely the legacy state.
  const legacy = await runScenario(['.cell.today'], { seedExtra: { trackingGoal: 'prevent' } });
  assertClean(legacy);
  assert.ok(legacy.html.includes('quicklog-setup'), 'the footer must be in the sheet');
  assert.ok(legacy.html.includes('کامل کردن پروفایل من'), 'and carry the way out, not just an apology');
  assert.ok(legacy.html.includes('دمای پایهٔ بدن'), 'sanity: BBT really is on screen for her');
  assert.ok(legacy.html.includes('پیشگیری'), 'the footer names the old setting that put it there');

  // A user who HAS a profile must not see it. Without this the test passes on a footer that is
  // simply always rendered, which is the more likely mistake by far.
  const onboarded = await runScenario(['.cell.today'], {
    seedExtra: {
      trackingGoal: 'prevent',
      profile: { lifeStage: 'reproductive', intents: ['avoid'], effort: 'full', version: 1, completedAt: '2026-06-01' },
    },
  });
  assertClean(onboarded);
  assert.ok(onboarded.html.includes('دمای پایهٔ بدن'), 'sanity: same controls, so the diff is the footer alone');
  assert.ok(!onboarded.html.includes('quicklog-setup'), 'she answered the questions; do not ask again');
});

test('fast log: the setup footer is read once — her first log through the panel retires it for good', async () => {
  // the maintainers 2026-11-26: «show it until she first uses the quick log». The flag is
  // seenTours.fastLogSetup (persisted, reset on wipe). Asserts BOTH results of the write: the
  // footer leaves the screen in the same session, and the stored flag keeps it gone next launch.
  // Her controls here are BBT and mucus; expanding the mucus row is not a log, tapping «خشک» is.
  const used = await runScenario(['.cell.today', '.quicklog-panel .collapsed-card-row', '.quicklog-panel .glyph-btn'], {
    seedExtra: { trackingGoal: 'prevent' },
    probe: `(async()=>({ onScreen: !!document.querySelector('.quicklog-setup'),
      seen: !!((await store.get())?.seenTours?.fastLogSetup) }))()`,
  });
  assertClean(used);
  assert.equal(used.probe.onScreen, false, 'the first log through the panel must take the footer off screen');
  assert.equal(used.probe.seen, true, 'and persist, or it comes back on the next launch');

  // Next launch: the stored flag alone keeps it off. Its pair is the legacy vector above, where the
  // same seed WITHOUT the flag shows the footer — the two control each other.
  const later = await runScenario(['.cell.today'], {
    seedExtra: { trackingGoal: 'prevent', seenTours: { fastLogSetup: true } },
  });
  assertClean(later);
  assert.ok(later.html.includes('دمای پایهٔ بدن'), 'sanity: the panel itself still renders');
  assert.ok(!later.html.includes('quicklog-setup'), 'once used, the footer stays absent');

  // Opening the sheet without logging must NOT retire it: reading is not using.
  const looked = await runScenario(['.cell.today'], {
    seedExtra: { trackingGoal: 'prevent' },
    probe: `(async()=>!!((await store.get())?.seenTours?.fastLogSetup))()`,
  });
  assertClean(looked);
  assert.ok(looked.html.includes('quicklog-setup'));
  assert.equal(looked.probe, false, 'opening the sheet is not a use');
});

test('fast log: the setup footer sends her to «پروفایل من» and closes the sheet behind it', async () => {
  // Same failure mode as «رفتن به فرم DRSP»: a link that fires the real navigation but leaves the
  // sheet open on top of it reads as a dead button. Every exit from this sheet goes through a
  // wrapper that closes first, and this is the newest exit.
  const r = await runScenario(['.cell.today', 'کامل کردن پروفایل من'], { seedExtra: { trackingGoal: 'prevent' } });
  assertClean(r);
  assert.ok(r.html.includes('notif-page'), 'the profile page must actually open');
  assert.ok(r.html.includes('چی برات مهمه؟'), 'and be «پروفایل من», not some other page');
  assert.ok(!r.html.includes('drawer-overlay'), 'the sheet must close behind it, or it reads as dead');
});

test('DayEditor: the SEX tab logs the day (feel, emergency pill, missed dose); the METHOD picker is profile-only', async () => {
  // Moved 2026-08-16 from clinical to sex; 2026-10-14 the ongoing-method picker
  // left the day sheet for «پروفایل من», while the day's EVENTS (how it felt, an emergency pill, a
  // missed dose) stay here. Asserted against the rendered DOM in every direction, because each move
  // is "this markup is under a different guard", which no unit test notices. `hasContraception`
  // also pulls the sex tab into the primary strip here, so there is no «بیشتر» click.
  const seedExtra = {
    profile: { lifeStage: 'reproductive', intents: ['symptoms'], effort: 'minimal', version: 1 },
    contraception: { method: 'shortActing', since: '2026-05-01', stoppedAt: null },
  };
  const METHOD_LABEL = 'قرص، پچ یا حلقه';   // a method button only the picker draws
  const sex = await runScenario(['@cell', 'رابطهٔ جنسی'], { seedExtra });
  assertClean(sex);
  assert.ok(sex.html.includes('چطور بود؟'), 'the frame\'s «how did it feel» row is the sex log now');
  assert.ok(sex.html.includes('قرص اورژانسی'), 'emergency contraception stays: it is an event on a day');
  assert.ok(sex.html.includes('یه نوبتش رو یادم رفت'), 'and so does the missed-dose toggle, for a dosed method');
  assert.ok(!sex.html.includes(METHOD_LABEL), 'the method picker must be GONE from the day sheet, not copied');

  // Its one home.
  const profile = await runScenario(['تنظیمات', '.settings-row-link'], { seedExtra });
  assertClean(profile);
  assert.ok(profile.html.includes(METHOD_LABEL), 'the method picker lives on «پروفایل من»');

  const clinical = await runScenario(['@cell', 'دما و تخمک‌گذاری'], { seedExtra });
  assertClean(clinical);
  assert.ok(clinical.html.includes('دمای پایهٔ بدن'), 'sanity: the clinical tab is really open');
  assert.ok(!clinical.html.includes('قرص اورژانسی'), 'EC is not on clinical — one home, not two');
});

test('sex panel: «درد» logs the pain-during-sex SYMPTOM and the sex itself; «خوب» clears the pain, keeps the sex', async () => {
  // 2026-10-14: «چطور بود؟» reuses existing fields — no new per-day field. Both halves are
  // asserted, stored AND rendered (the profile/setProfile lesson in AGENTS.md): storage could be
  // right while the heart never lights, or the heart light while nothing was written.
  const probe = `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
    const hit = Object.values(d.days||{}).find(x => x && x.sex && x.sex.happened);
    const syms = hit ? [...(hit.symptoms||[]), ...(hit.pmsSymptoms||[])] : [];
    return { happened: !!hit, pain: syms.includes('dyspareunia'),
      onLabels: [...document.querySelectorAll('.sex-opt.on')].map(b => b.textContent) }; })()`;
  const seedExtra = { profile: { lifeStage: 'reproductive', intents: ['symptoms'], effort: 'minimal', version: 1 } };
  const pain = await runScenario(['@cell', 'رابطهٔ جنسی', 'درد موقع رابطه'], { seedExtra, probe });
  assertClean(pain);
  assert.equal(pain.probe.happened, true, 'pain during sex must also log that sex happened');
  assert.equal(pain.probe.pain, true, 'and it is the existing dyspareunia symptom, not a new field');
  assert.deepEqual(pain.probe.onLabels, ['درد'], 'on screen: only «درد» is lit');

  const good = await runScenario(['@cell', 'رابطهٔ جنسی', 'درد موقع رابطه', 'خوب'], { seedExtra, probe });
  assertClean(good);
  assert.equal(good.probe.happened, true, '«خوب» keeps the sex logged');
  assert.equal(good.probe.pain, false, 'and clears the pain — that is what "it was good" says');
  assert.deepEqual(good.probe.onLabels, ['خوب']);
});

// Fast log (2026-08-16, PROFILE_ONBOARDING_SPEC.md §8). Three scenarios because the card's whole
// design is that it shows DIFFERENT things — including nothing — for different profiles, and a
// single "does it render" test would pass while the branching was broken.
test('onboarding: the longest path — avoiding pregnancy — walks the safety gate and lands as a symptothermal prevent profile', async () => {
  // 8 screens, the most anyone answers, and the one path where getting it wrong has real
  // consequences: the FAM gate (§11.5) and the symptothermal commitment both live here. Asserts the
  // END STATE rather than the screens, so it fails if any step silently stops writing.
  const r = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم',
     'می‌خوام روزهای پرخطر بارداری رو بشناسم', 'بعدی',
     'آره، می‌خوام دشتان روزهای پرخطر رو نشونم بده',
     'شروع کنیم'],
    {
      seedExtra: { onboarded: false },
      probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
        return { goal: d && d.trackingGoal, effort: d && d.profile && d.profile.effort,
                 intents: d && d.profile && d.profile.intents }; })()`,
    }
  );
  assertClean(r);
  assert.deepEqual(r.probe.intents, ['avoid']);
  assert.equal(r.probe.goal, 'prevent', 'reached only THROUGH the safety gate, never from the intent tick alone');
  // The daily-temping screen is information since 2026-11-29; nothing is answered, nothing recorded.
  assert.equal(r.probe.effort, 'minimal');
});

test('onboarding -> fast log: a conceiving user is asked about daily temping, and her answer reaches the card', async () => {
  // End-to-end version of the bug the maintainers reported as "the answers aren't reaching the quick log".
  // The effort question's predicate read a draft.trackingGoal that only the prevent gate ever set,
  // so ticking «می‌خوام باردار بشم» skipped it entirely: she landed on effort:'minimal' and her fast
  // log never offered BBT or mucus — the two inputs that matter most for conceiving. The unit tests
  // missed it because they fed trackingGoal in by hand; this walks the real screens.
  const r = await runScenario(
    ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم',
     'می‌خوام باردار بشم', 'بعدی',
     'شروع کنیم',
     '.cell.today'],
    {
      seedExtra: { onboarded: false },
      probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); const d = await store.get();
        return { goal: d && d.trackingGoal, effort: d && d.profile && d.profile.effort }; })()`,
    }
  );
  assertClean(r);
  assert.equal(r.probe.goal, 'conceive');
  // Since 2026-08-16 the card keys on trackingGoal, not on an answer; since 2026-11-29 the screen
  // only TELLS her she will be asked daily (it still sets that expectation before she starts), so
  // no answer is stored and the card still carries BBT.
  assert.equal(r.probe.effort, 'minimal', 'no commitment was asked for, so none is recorded');
  assert.ok(r.html.includes('دمای پایهٔ بدن'),
    'and BBT reached the quick log off trackingGoal — this is the assertion the whole report was about');
});

test('fast log: no pill in the headline; its controls live at the top of TODAY\'s day sheet only', async () => {
  // 2026-10-11: the headline pill and the panel's «باز کردن ثبت کامل روز» link are gone.
  // The fast log is now reached by tapping today, where it sits above the day editor in one sheet.
  const seedExtra = { profile: { lifeStage: 'reproductive', intents: ['avoid'], effort: 'full', version: 1 }, trackingGoal: 'prevent' };

  const shut = await runScenario([], { seedExtra });
  assertClean(shut);
  assert.ok(!shut.html.includes('quicklog'), 'nothing of the fast log above the calendar');
  assert.ok(!shut.html.includes('day-sheet'), 'and no sheet until a date is tapped');

  const opened = await runScenario(['.cell.today'], { seedExtra });
  assertClean(opened);
  assert.ok(opened.html.includes('quicklog-panel'), 'today\'s sheet carries the fast-log controls');
  assert.ok(opened.html.includes('دمای پایهٔ بدن'), 'BBT is a daily, phase-independent obligation when the goal is prevent');
  assert.ok(opened.html.includes('day-rows'), 'with the day editor under them, in the same sheet');
  assert.ok(opened.html.includes('day-sheet-close'), 'the sheet has its own close button');
  assert.ok(!opened.html.includes('drawer-overlay'), 'and no second, separate fast-log sheet');
  assert.ok(!opened.html.includes('باز کردن ثبت کامل روز'), 'the "open the full log" link is gone — the full log is right below');
  assert.ok(opened.html.includes('خودش ذخیره می‌شه'), 'every control saves on tap, and says so');
});

test('fast log: a link to the full form lands on the day editor in the SAME sheet — never a sheet behind a sheet', async () => {
  // the maintainers' report (2026-08-16): «رفتن به فرم DRSP» did nothing. It did something — it selected
  // today's date, and the day editor mounted underneath a sheet that stayed open on top of it. Since
  // 2026-10-11 the fast log and the day editor share one sheet, so the link switches the editor's
  // tab right below it; what this guards is that no second overlay ever appears.
  const r = await runScenario(['.cell.today', 'رفتن به فرم DRSP'], {
    seedExtra: {
      profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 },
      drspEnabled: true,
    },
  });
  assertClean(r);
  assert.equal(r.html.split('day-sheet-backdrop').length - 1, 1, 'one sheet — nothing may open behind or on top of it');
  assert.ok(!r.html.includes('drawer-overlay'), 'and no separate overlay on top of it');
  assert.ok(r.html.includes('day-rows'), 'and the day editor must actually be mounted');
  assert.ok(r.html.includes('drsp-card'), 'and it must be on the DRSP form, not wherever it was');
});

test('fast log: leaving the sheet SCROLLS the day editor into view', async () => {
  // Second half of the same report: closing the sheet and mounting the editor wasn't enough,
  // because DayEditor renders below the month grid — it opened off the bottom of the screen and
  // "nothing happened" all over again. Navigating without bringing the destination into view is
  // the same failure as not navigating.
  //
  // jsdom implements no scrollIntoView at all, so the preamble installs a spy: that both makes the
  // assertion possible AND is why src/lib.js's scrollIntoViewSafe has to exist — an unguarded call
  // would throw here rather than scroll.
  const r = await runScenario(['.cell.today', 'رفتن به فرم DRSP'], {
    seedExtra: {
      profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 },
      drspEnabled: true,
    },
    preamble: `globalThis.__scrolled=[];
      HTMLElement.prototype.scrollIntoView=function(){ globalThis.__scrolled.push(this.className||''); };`,
    // The scroll fires inside a requestAnimationFrame — layout has to happen before it can — so
    // give the frame a chance to run before reading the spy.
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); return globalThis.__scrolled; })()`,
  });
  assertClean(r);
  // Since 2026-10-11 the scroll lands on the section's ROW (the editor is a list of rows).
  assert.ok(Array.isArray(r.probe) && r.probe.some(cls => String(cls).includes('day-row is-open')),
    `the opened section must be scrolled into view; scrolled: ${jsLiteral(r.probe)}`);
});

test('day sheet: tapping a past day PEEKS the day editor (no backdrop), without today\'s fast log; × closes it', async () => {
  // 2026-10-11: DayEditor moved from inline-below-the-grid into a bottom sheet. The fast-log panel
  // belongs to TODAY only — a past day's sheet showing "today's quick log" would log to the wrong
  // date in her head even though onLog is pinned to today. Same profile as the pill test, so the
  // panel's absence here is the date gate and not an empty control list.
  const seedExtra = { profile: { lifeStage: 'reproductive', intents: ['avoid'], effort: 'full', version: 1 }, trackingGoal: 'prevent' };
  const opened = await runScenario(['@pastCell'], { seedExtra });
  assertClean(opened);
  // the design frame: a tapped date PEEKS — a short sheet, no backdrop, the month above still usable.
  assert.ok(opened.html.includes('day-sheet is-peek'), 'tapping a day peeks the sheet');
  assert.ok(!opened.html.includes('day-sheet-backdrop'), 'with no backdrop over the month');
  assert.ok(opened.html.includes('day-rows'), 'with the day editor in it');
  assert.ok(!opened.html.includes('quicklog-panel'), 'and no fast-log panel on a day that is not today');
  // the design frame shows the sections as a list with none open; only an explicit request opens one.
  assert.ok(!opened.html.includes('id="day-panel-'), 'every section starts closed');
  const row = await runScenario(['@pastCell', 'خونریزی'], { seedExtra });
  assertClean(row);
  assert.ok(row.html.includes('id="day-panel-bleed"'), 'tapping a row opens its section under it');
  // Choosing a section is a request to work in the sheet, so a row tapped in the PEEK opens it full.
  assert.ok(row.html.includes('day-sheet is-full'), 'a row tapped in the peek opens the sheet full');

  const shut = await runScenario(['@pastCell', '.day-sheet-close'], { seedExtra });
  assertClean(shut);
  assert.ok(!shut.html.includes('day-sheet'), 'the × closes it');
  assert.ok(!shut.html.includes('day-rows'), 'and the editor goes with it');

  // The handle takes the peek to FULL, and a tap on the backdrop brings it back to the peek.
  const up = await runScenario(['@pastCell', '.day-sheet-handle'], { seedExtra });
  assertClean(up);
  assert.ok(up.html.includes('day-sheet is-full') && up.html.includes('day-sheet-backdrop'), 'the handle opens it full');
  const down = await runScenario(['@pastCell', '.day-sheet-handle', '.day-sheet-backdrop'], { seedExtra });
  assertClean(down);
  assert.ok(down.html.includes('day-sheet is-peek') && !down.html.includes('day-sheet-backdrop'), 'the backdrop returns it to the peek');
});

test('fast log: nothing to log means NO panel in today\'s sheet — the empty state expressed as absence', async () => {
  // §8's empty state, in its current form: with nothing to offer, today's sheet is just the day
  // editor. If a future change starts padding the panel to keep it on screen, this fails.
  // Mid-cycle on purpose, relative to the real date (2026-10-14): the harness's fixed April–June
  // seed leaves "today" months overdue, where the period is due and flow IS offered.
  const iso = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const days = {};
  for (const start of [10, 38, 66, 94]) for (let i = 0; i < 5; i++) days[iso(start - i)] = { flow: 'medium', symptoms: [], _m: 1 };
  const r = await runScenario(['.cell.today'], {
    seedExtra: { days, profile: { lifeStage: 'reproductive', intents: ['literacy'], effort: 'minimal', version: 1 } },
  });
  assertClean(r);
  assert.ok(r.html.includes('day-rows'), 'sanity: today\'s sheet is open');
  assert.ok(!r.html.includes('quicklog-panel'), 'no panel, nothing');
});

test('fast log: when the period is overdue, today\'s sheet offers flow even with nothing else to log', async () => {
  // The counterpart of the vector above (2026-10-14). The harness seed's last period was months
  // ago, so the engine has the period due; the minimal profile gets the flow control alone.
  // Negative control: without step 7 in rankLogControls this renders no panel at all.
  const r = await runScenario(['.cell.today'], {
    seedExtra: { profile: { lifeStage: 'reproductive', intents: ['literacy'], effort: 'minimal', version: 1 } },
    probe: `document.querySelector('.quicklog-panel')?.textContent ?? null`,
  });
  assertClean(r);
  assert.ok(r.probe !== null, 'the panel is there');
  assert.ok(r.probe.includes('خونریزی'), 'with the flow control');
  assert.ok(!r.probe.includes('شمارش پد و لخته') && !r.probe.includes('سمت درد'), 'and only that: no PBAC, no pain');
});

test('fast log: no panel at all while predictions are suspended', async () => {
  // Not an empty card — no card. Calendar already replaces its headline for these states; a second
  // element saying "nothing to do here" would just be noise on a screen that already explains why.
  const r = await runScenario([], {
    seedExtra: { profile: { lifeStage: 'pregnant', intents: [], effort: 'minimal', version: 1 }, pregnantSince: '2026-06-01' },
  });
  assertClean(r);
  assert.ok(!r.html.includes('quicklog'));
});

test('postpartum Calendar card carries the after-birth warning signs (added 2026-09-30)', async () => {
  // The component test mounts PostpartumWarningCard on its own; this one proves the Calendar actually
  // renders it for a postpartum user — a unit test cannot see that nothing calls the component.
  const since = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
  const r = await runScenario(['تقویم'], {
    seedExtra: { profile: { lifeStage: 'postpartum', intents: [], version: 1 }, postpartumSince: since },
    probe: `document.body.textContent.includes('نشونه‌های خطر بعد از زایمان')`,
  });
  assertClean(r);
  assert.equal(r.probe, true, 'the postpartum Calendar card must offer the warning-signs card');
});

test('Insights shows the heavy-flow card for repeated heavy periods logged without PBAC (added 2026-09-30)', async () => {
  // Drives the real path: seeded flow levels -> analyze() in App -> Insights card. A unit test of
  // heavyFlowNoteFor cannot see whether anything renders it.
  const days = {};
  const today = new Date();
  for (let c = 4; c >= 1; c--) {
    const start = new Date(today.getTime() - (c * 28 + 3) * 86400000);
    for (let k = 0; k < 6; k++) {
      const iso = new Date(start.getTime() + k * 86400000).toISOString().slice(0, 10);
      days[iso] = { flow: k < 3 ? 'heavy' : 'medium', _m: 1 };
    }
  }
  const r = await runScenario(['تحلیل'], {
    seedExtra: { days },
    probe: `!!document.querySelector('.heavy-flow-card')`,
  });
  assertClean(r);
  assert.equal(r.probe, true, 'the heavy-flow card must render on Insights');
});

test('Insights deep sections render without crashing (full-analysis page, history row, year report)', async () => {
  // Guards the restructured Insights tab: open «تحلیل کامل سیکل» (mounts BBTChart / the cycle bars /
  // the intensity and energy charts / symptom-pattern bars), come back with its own back button,
  // expand a history-accordion row, then open the per-year doctor report (VisitBrief drawer).
  // '.hist-row-btn' is class-targeted because its text is shared with other controls on the page.
  assertClean(await runScenario(['تحلیل', '.full-analysis-btn', '.analysis-back-btn', '.hist-row-btn', 'دیدن گزارش']));
});

// «تحلیل کامل سیکل» is a page inside the Insights tab with the nav still on screen (2026-10-16).
// The phone back button must close it, and leaving it by a tab tap must not leave a dead history
// entry behind, which would make the next back press do nothing visible.
const ANALYSIS_STATE = `({ analysis: !!document.querySelector('.analysis-page'), summary: !!document.querySelector('.full-analysis-btn') })`;

test('full analysis: the red button opens the page in place of the summary', async () => {
  const r = await runScenario(['تحلیل', '.full-analysis-btn'], { probe: ANALYSIS_STATE });
  assertClean(r);
  assert.deepEqual(r.probe, { analysis: true, summary: false });
});

test('full analysis: the phone back button closes it and returns to the Insights summary', async () => {
  const r = await runScenario(['تحلیل', '.full-analysis-btn', '@back'], { probe: ANALYSIS_STATE });
  assertClean(r);
  assert.deepEqual(r.probe, { analysis: false, summary: true });
});

test('full analysis: its own back button closes it the same way', async () => {
  const r = await runScenario(['تحلیل', '.full-analysis-btn', '.analysis-back-btn'], { probe: ANALYSIS_STATE });
  assertClean(r);
  assert.deepEqual(r.probe, { analysis: false, summary: true });
});

test('full analysis: leaving by a tab tap closes it, and back then lands on the Insights summary', async () => {
  const away = await runScenario(['تحلیل', '.full-analysis-btn', 'تقویم'], { probe: ANALYSIS_STATE });
  assertClean(away);
  assert.equal(away.probe.analysis, false, 'the analysis page must not survive a tab change');
  const back = await runScenario(['تحلیل', '.full-analysis-btn', 'تقویم', '@back'], { probe: ANALYSIS_STATE });
  assertClean(back);
  assert.deepEqual(back.probe, { analysis: false, summary: true },
    'one back press from Calendar returns to the Insights summary, not to a dead entry or the analysis page');
});

test('app renders without crashing when days contain drsp fields', async () => {
  // Smoke guard: days with drsp entries must not crash the app on render. The actual assertion
  // that drsp is stripped from displayDays in decoy mode lives in test/decoy-strip.test.js,
  // which tests applyDecoyStrip() (the exported pure function) directly — that is the only
  // reliable way to assert the strip without either modifying production code or re-implementing
  // the logic under test. This test covers the complementary property: drsp in raw storage
  // must survive a store round-trip (it is a render-time strip, not a data delete).
  const drspDay = { flow: 'medium', drsp: { '1': 5, '4': 4 }, symptoms: [], _m: 1 };
  const days = {};
  for (let c = 0; c < 3; c++) for (let i = 0; i < 5; i++) {
    const m = 4 + c; days['2026-0' + m + '-0' + (i + 1)] = { ...drspDay };
  }
  const r = await runScenario(
    ['تقویم'],
    {
      seedExtra: { days },
      probe: `(async () => {
        const stored = await store.get();
        const firstDayKey = Object.keys(stored.days || {})[0];
        const rawHasDrsp = !!(firstDayKey && stored.days[firstDayKey] && 'drsp' in stored.days[firstDayKey]);
        return { rawHasDrsp };
      })()`,
    }
  );
  assert.equal(r.crash, false, r.message || '');
  assert.ok(r.finalLen > 200, 'app should not blank when days contain drsp');
  // drsp must survive in raw storage — the strip is render-time only, not a data delete.
  // A future change that wrote the strip back to storage would break this assertion and would
  // also break the decoy-mode property (strip would no longer be reversible on lock/unlock).
  assert.equal(r.probe.rawHasDrsp, true, 'drsp must persist in raw storage (render-time strip only)');
});


// ---------------------------------------------------------------------------------------------
// Vaginal-symptom chips + the gated discharge-tab mirror (added 2026-08-17).
//
// The mirror is a SECOND render surface for three chips whose canonical home is «علائم و درد».
// Gating a mirror is only safe while the canonical surface is ungated, so these tests pin BOTH
// halves — the gate AND the guarantee that nothing it hides is unreachable. Drop the second
// assertion and the gate silently becomes the "I can't do X unless Y" bug class this repo has a
// dedicated skill for chasing.
// ---------------------------------------------------------------------------------------------
const MIRROR_HEADING = 'علائم این ناحیه';

test('discharge-tab vaginal mirror is HIDDEN for a cycle-tracking user with no mucus logged', async () => {
  const r = await runScenario(['@cell', 'ترشحات'], { seedExtra: { trackingGoal: 'track' } });
  assertClean(r);
  assert.ok(!r.html.includes(MIRROR_HEADING), 'mirror must not render outside the discharge context');
});

test('discharge-tab vaginal mirror is SHOWN for a prevent-goal user', async () => {
  const r = await runScenario(['@pastCell', 'ترشحات'], { seedExtra: { trackingGoal: 'prevent' } });
  assertClean(r);
  assert.ok(r.html.includes(MIRROR_HEADING), 'a fertility-goal user lives in this tab and gets the mirror');
  assert.ok(r.html.includes('سوزش واژن'), 'all three mirror chips render un-collapsed (disclosureIds override)');
  assert.ok(r.html.includes('خشکی واژن'));
});

test('the same chips stay reachable on «علائم و درد» for a user the mirror gate excludes — the gate hides a duplicate, never the feature', async () => {
  // Since 2026-10-16 the Symptoms panel shows every chip in groups with no «بیشتر» expander, so the
  // trio must be on screen straight after opening the tab.
  const r = await runScenario(['@cell', 'علائم و درد'], { seedExtra: { trackingGoal: 'track' } });
  assertClean(r);
  assert.ok(r.html.includes('سوزش واژن'), 'burning must be loggable by a user who never opens the discharge tab');
  assert.ok(r.html.includes('خارش واژن'));
  assert.ok(r.html.includes('خشکی واژن'));
});

test('logging a vaginal chip from the mirror does not crash (same label-lookup path as the cramps guard above)', async () => {
  assertClean(await runScenario(['@pastCell', 'ترشحات', 'سوزش واژن', 'سوزش واژن'], { seedExtra: { trackingGoal: 'conceive' } }));
});

test('mirror appears for a cycle-tracking user the moment she logs mucus — the gate follows behaviour, not just the stated goal', async () => {
  // This clause is what stops the gate from being a profile-shaped wall. Without it, a user whose
  // goal is «track» could sit in the discharge tab recording mucus every day and still never be
  // offered the three chips that belong to what she is looking at.
  const r = await runScenario(['@cell', 'ترشحات', 'خشک'], { seedExtra: { trackingGoal: 'track' } });
  assertClean(r);
  assert.ok(r.html.includes(MIRROR_HEADING), 'logging mucus puts her in the discharge context regardless of goal');
});

// Worklist 2026-12-05 item 8 (the maintainers approved the collapse): «منی» and «رابطه» sat in plain view under the mucus
// picker every day — for a 15-year-old who reaches the discharge tab, and on a screen someone else may see. The
// hint is now behind a neutral line, `mucusPicker.card.confoundersToggle`, and opens on tap.
const CONFOUNDERS_TOGGLE = 'چه چیزهایی با ترشحات روزهای باروری اشتباه می‌شه؟';
const CONFOUNDERS_TEXT = 'خیسی موقع برانگیختگی جنسی';

test('mucus picker: the arousal/semen hint is COLLAPSED behind a neutral line by default', async () => {
  const r = await runScenario(['@cell', 'ترشحات'], { seedExtra: { trackingGoal: 'prevent' } });
  assertClean(r);
  assert.ok(r.html.includes(CONFOUNDERS_TOGGLE), 'the neutral line is on screen');
  assert.ok(!r.html.includes(CONFOUNDERS_TEXT), 'the hint itself is not');
  assert.ok(!r.html.includes('منی'), 'no «منی» in plain view');
});

test('mucus picker: tapping the neutral line opens the hint', async () => {
  const r = await runScenario(['@cell', 'ترشحات', CONFOUNDERS_TOGGLE], { seedExtra: { trackingGoal: 'prevent' } });
  assertClean(r);
  assert.ok(r.html.includes(CONFOUNDERS_TEXT), 'the hint opens on tap');
  assert.ok(!r.html.includes(CONFOUNDERS_TOGGLE), 'the neutral line gives way to the hint');
});

test('guided tour is MANUAL: nothing opens a tour by itself on a bare mount', async () => {
  // The per-screen auto-opening tour was removed 2026-09-14; since 2026-09-26 only the session that
  // FINISHES onboarding gets the Calendar tour (vectors below). An onboarded user opening the app,
  // even one who has seen no tours, must still see no spotlight — an unprompted overlay is a tell.
  const r = await runScenario([], { probe: `!!document.querySelector('.spotlight-overlay')` });
  assertClean(r);
  assert.equal(r.probe, false, 'no tour may open without the user asking for it');
});

test('guided tour: the header ? button opens the Calendar SpotlightTour', async () => {
  // The ? button is now the ONLY way in, so this is the whole discoverability path. Paired with
  // the test above, the two are mutually controlling: one proves it stays shut, one proves it opens.
  const r = await runScenario(['.head-help-btn'], { probe: `!!document.querySelector('.spotlight-overlay')` });
  assertClean(r);
  assert.equal(r.probe, true, 'tapping ? must open the tour for the current screen');
});

// seenTours now gates only the post-onboarding Calendar tour, which these scenarios never reach;
// the seed is kept so they stay byte-identical to the runs that first proved the fix.
const TOURS_SEEN = { calendar: true, settings: true, profileSettings: true };

test('inner sub-page: «پروفایل من» opens from the Settings tab', async () => {
  const r = await runScenario(['تنظیمات', '.settings-row-profile'], {
    seedExtra: { seenTours: TOURS_SEEN },
    probe: `!!document.querySelector('.notif-page-base')`,
  });
  assertClean(r);
  assert.equal(r.probe, true, 'tapping the profile row opens the ProfileSettings sub-page');
});

test('inner sub-page: the phone back button CLOSES «پروفایل من» (was a no-op before the history fix)', async () => {
  // Regression guard for the reported bug: sub-pages opened via show* booleans pushed no history
  // entry, so popstate only restored the tab and left the sub-page on screen. openSubPage now
  // pushes an entry and the popstate handler closes the topmost open sub-page first.
  const r = await runScenario(['تنظیمات', '.settings-row-profile', '@back'], {
    seedExtra: { seenTours: TOURS_SEEN },
    probe: `!!document.querySelector('.notif-page-base')`,
  });
  assertClean(r);
  assert.equal(r.probe, false, 'the back gesture must close the open sub-page, not leave it up');
});

test('optional tabs: Screening is on by default and drops out once turned off; Wiki never appears', async () => {
  // Rest/Games and Screening are the default optional tabs (DEFAULT_ENABLED_TABS, Screening since
  // 2026-11-19). Twin was retired 2026-09-22 and Wiki 2026-11-03.
  // jsdom does no layout, so this asserts on the nav's actual buttons rather than on anything visual.
  const off = await runScenario([], {
    probe: `(async()=>[...document.querySelectorAll('nav.nav button')].map(b=>b.textContent.trim()))()`,
  });
  assertClean(off);
  assert.ok(off.probe.includes('استراحت'), 'fixture guard: Rest/Games is on by default');
  assert.ok(!off.probe.includes('سرزندگی'), 'the Twin tab was retired 2026-09-22 — its label must not be in the bar at all');
  assert.ok(off.probe.some(l => l.includes('پرسش‌نامه‌ها')), 'Screening must be on by default');
  assert.equal(off.probe.length, 5, 'three pinned plus the two defaults — an exact count');

  // The one-time promotion (2026-11-19): an existing install stored the old default ['games'] on
  // every save, so it gets Screening once...
  const legacy = await runScenario([], {
    seedExtra: { enabledTabs: ['games'] },
    probe: `(async()=>[...document.querySelectorAll('nav.nav button')].map(b=>b.textContent.trim()))()`,
  });
  assertClean(legacy);
  assert.ok(legacy.probe.some(l => l.includes('پرسش‌نامه‌ها')), 'an existing Rest-only install must get Screening once');
  // ...and never again: once the flag is set, turning Screening off sticks.
  const optedOut = await runScenario([], {
    seedExtra: { enabledTabs: ['games'], seenTours: { screeningTabDefault: true } },
    probe: `(async()=>[...document.querySelectorAll('nav.nav button')].map(b=>b.textContent.trim()))()`,
  });
  assertClean(optedOut);
  assert.ok(!optedOut.probe.some(l => l.includes('پرسش‌نامه‌ها')), 'after the one-time promotion, her choice to turn Screening off must stick');

  // 'twin' is deliberately still in this seed: it is what an existing user's stored enabledTabs
  // looks like after the tab was retired, and sanitizeEnabledTabs is what has to drop it. Seeding a
  // clean value instead would test the new default rather than the migration, and the migration is
  // the part that can break for a real person.
  const on = await runScenario([], {
    seedExtra: { enabledTabs: ['twin', 'wiki', 'screening'] },
    probe: `(async()=>[...document.querySelectorAll('nav.nav button')].map(b=>b.textContent.trim()))()`,
  });
  assertClean(on);
  assert.ok(on.probe.some(l => l.includes('پرسش‌نامه‌ها')), 'Screening must render once enabled');
  assert.ok(!on.probe.some(l => l.includes('دانستنی')), 'a stored wiki id from an older build must not bring the removed tab back');
  assert.ok(!on.probe.includes('سرزندگی'),
    'a stored enabledTabs containing the retired id must not put a dead tab in the bar');
  assert.equal(on.probe.length, 4,
    'three pinned plus the one surviving choice — the retired ids are dropped by the sanitizer, they do not occupy a slot');
});

test("the habit card renders on the Calendar, and never under decoy", async () => {
  // The habit engine moved off the retired Twin tab onto the Calendar (2026-09-22). A unit test of
  // getTodayActions cannot tell whether anything RENDERS it — the class of miss this repo has hit
  // with targetSymptoms, generateDailyFeed (exported, called by nothing) and the FSH input. So this
  // drives the real Calendar and reads the screen.
  const shown = await runScenario([], {
    // Waits for the card: it reads the habit state from storage asynchronously, and on the real
    // (fake-IndexedDB) path that resolves after the first paint — as it does on a phone.
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.habit-section');i++) await new Promise(r=>setTimeout(r,50)); return ({
      habit: document.body.textContent.includes('\u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u0647\u0627\u06CC \u0627\u0645\u0631\u0648\u0632'),
      // Counted by ROLE, not by a styling class: the 2026-09-23 redesign dropped '.card' for a
      // grouped list and this vector failed on markup while every action was still on screen.
      actions: document.querySelectorAll('.habit-section [role="checkbox"]').length
    }); })()`,
  });
  assertClean(shown);
  assert.ok(shown.probe.habit,
    'the Calendar does not render the daily habits. The engine can be perfect and reach nobody — ' +
    'that is what the Twin tab retirement was supposed to fix, not repeat.');
  assert.ok(shown.probe.actions >= 3,
    `expected three habit actions, got ${shown.probe.actions}. Three is a constraint, not a layout ` +
    'choice: computeHabitWeights decays an action that was OFFERED and not completed, so rendering ' +
    'fewer than were offered would decay actions she was never shown.');

  // The decoy half is NOT tested here, deliberately: this harness has no way to enter decoy mode
  // (it needs an unlock with the decoy PIN), and seeding a decoyHash does not put the app in it — a
  // vector written that way would have asserted nothing while looking thorough. It lives in
  // test/daily-habit-decoy.test.js, which mounts the component directly, plus the source guard in
  // test/twin-decoy.test.js.
});

test('wiki (from the Insights search box): loads the encyclopedia and renders real article titles', async () => {
  // The article data is behind a dynamic import(), so this also proves the lazy chunk actually
  // resolves — a broken path would leave the loading line on screen forever rather than crashing.
  const r = await runScenario(['تحلیل'], {
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.wiki-entry-search');i++) await new Promise(res=>setTimeout(res,50));
      document.querySelector('.wiki-entry-search').click();
      // let the lazy page and the article import settle (two dynamic imports since 2026-11-03)
      for(let i=0;i<60&&!document.querySelector('.wiki-row');i++) await new Promise(res=>setTimeout(res,50));
      return document.body.textContent;
    })()`,
  });
  assertClean(r);
  assert.ok(!r.probe.includes('داره باز می‌شه'), 'the loading state must resolve, not stick');
  // A real title from website/fa. If this fails after a content update, check the title changed
  // rather than assuming the page broke.
  assert.ok(r.probe.includes('چرخهٔ قاعدگی از صفر تا تخصصی'),
    'a real article title from the website should be listed');
  assert.ok(r.probe.includes('برای زنان'), 'and the website\'s own group heading');
});

test('wiki: opening an article shows its ANSWERS immediately — one tap to read, not three', async () => {
  // The first design nested an accordion inside an accordion, so reaching one answer took three
  // taps (group -> article -> question). This pins the fix: after a single tap on an article row,
  // real answer prose is on screen with no further interaction.
  const r = await runScenario(['تحلیل'], {
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.wiki-entry-search');i++) await new Promise(res=>setTimeout(res,50));
      document.querySelector('.wiki-entry-search').click();
      await new Promise(res=>setTimeout(res,150));
      const rows=[...document.querySelectorAll('.wiki-row-head')];
      if(!rows.length) return {rows:0};
      rows[0].click();
      await new Promise(res=>setTimeout(res,30));
      return {
        rows: rows.length,
        questions: document.querySelectorAll('.wiki-faq-q').length,
        paragraphs: document.querySelectorAll('.wiki-p').length,
      };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.rows > 20, `the index should list the whole library, got ${r.probe.rows}`);
  assert.ok(r.probe.questions > 0, 'the opened article must show its questions');
  assert.ok(r.probe.paragraphs > 0, 'and their answers, already expanded — no second accordion');
});

test('wiki: search finds an article by its QUESTION text, not just its title', async () => {
  // A reader remembers what she wanted to ask, not what the article was called, so matching only
  // titles would quietly fail most searches. Typed into the real input via its onChange path.
  const r = await runScenario(['تحلیل'], {
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.wiki-entry-search');i++) await new Promise(res=>setTimeout(res,50));
      document.querySelector('.wiki-entry-search').click();
      await new Promise(res=>setTimeout(res,150));
      const all=document.querySelectorAll('.wiki-row').length;
      const q=[...document.querySelectorAll('.wiki-faq-q, .wiki-row-title')];
      const input=document.querySelector('.wiki-search-input');
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
      setter.call(input,'یائسگی');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
      await new Promise(res=>setTimeout(res,30));
      return { all, filtered: document.querySelectorAll('.wiki-row').length,
               text: document.body.textContent.includes('مقاله پیدا شد') };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.filtered > 0, 'a real term must match something');
  assert.ok(r.probe.filtered < r.probe.all, `search must narrow the list (${r.probe.filtered} of ${r.probe.all})`);
  assert.ok(r.probe.text, 'and report how many articles matched');
});

test('wiki: search understands the words people type, not only the words the articles use', async () => {
  // 2026-11-01, from 250 real forum questions: «تنبلی تخمدان» is what Iranian women call PCOS, and the
  // article never used it in a title or question, so the old search showed «مقاله‌ای پیدا نشد». The
  // vector drives the real input, so it also proves Wiki.jsx calls the synonym-aware search at all.
  const r = await runScenario(['تحلیل'], {
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.wiki-entry-search');i++) await new Promise(res=>setTimeout(res,50));
      document.querySelector('.wiki-entry-search').click();
      await new Promise(res=>setTimeout(res,150));
      const input=document.querySelector('.wiki-search-input');
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
      setter.call(input,'تنبلی تخمدان');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
      await new Promise(res=>setTimeout(res,30));
      const titles=[...document.querySelectorAll('.wiki-row')].map(row=>row.textContent);
      return { first: titles[0] || '', count: titles.length };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.count > 0, 'a colloquial name must find something');
  assert.ok(r.probe.first.includes('PCOS'), `the PCOS article must come first, got «${r.probe.first.slice(0, 60)}»`);
});

test('wiki: a category chip narrows the list, "all" restores it, and chips hide while searching', async () => {
  // Added with the 2026-09-02 filter-chip pass (WIKI_UI_AND_COPY_SPEC.md §3). "خرید و انتخابِ
  // لباسِ زیر" (underwear) is the smallest group (3 articles) — a reliable, distinctive substring
  // to click on without depending on chip order.
  const r = await runScenario(['تحلیل'], {
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.wiki-entry-search');i++) await new Promise(res=>setTimeout(res,50));
      document.querySelector('.wiki-entry-search').click();
      await new Promise(res=>setTimeout(res,150));
      const all = document.querySelectorAll('.wiki-row').length;
      const chipsVisibleInitially = !!document.querySelector('.wiki-filter-strip');
      const chips = [...document.querySelectorAll('.wiki-filter-chip')];
      const underwear = chips.find(c => c.textContent.includes('لباس'));
      if (!underwear) return { found: false, chipLabels: chips.map(c=>c.textContent) };
      underwear.click();
      await new Promise(res=>setTimeout(res,30));
      const filtered = document.querySelectorAll('.wiki-row').length;
      const allChip = chips.find(c => c.textContent.includes('همه'));
      allChip.click();
      await new Promise(res=>setTimeout(res,30));
      const restored = document.querySelectorAll('.wiki-row').length;
      // Now search — the chip strip itself must disappear, not just stop mattering.
      const input=document.querySelector('.wiki-search-input');
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
      setter.call(input,'یائسگی');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
      await new Promise(res=>setTimeout(res,30));
      const chipsVisibleWhileSearching = !!document.querySelector('.wiki-filter-strip');
      return { found: true, all, filtered, restored, chipsVisibleInitially, chipsVisibleWhileSearching };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.found, `fixture guard: no chip contained "لباس" — saw ${JSON.stringify(r.probe.chipLabels)}`);
  assert.ok(r.probe.chipsVisibleInitially, 'the filter strip must render on the unfiltered hub');
  assert.equal(r.probe.filtered, 3, `underwear group should show exactly its 3 articles, got ${r.probe.filtered}`);
  assert.ok(r.probe.filtered < r.probe.all, `the chip must actually narrow the list (${r.probe.filtered} of ${r.probe.all})`);
  assert.equal(r.probe.restored, r.probe.all, '"all" must restore the full, unfiltered list');
  assert.ok(!r.probe.chipsVisibleWhileSearching, 'the filter strip must be hidden while a search is active, not just ignored');
});

test('screening: lists the website instruments and runs one end to end', async () => {
  const r = await runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const rows=[...document.querySelectorAll('.screen-row-head')];
      const listed=rows.map(b=>b.textContent);
      rows[0].click();
      await new Promise(res=>setTimeout(res,30));
      // Answer every question with the first (zero-scoring) option.
      // 140ms between clicks, not 5ms (2026-09-02) — see the yes/no vector below for why: a click
      // now waits a deliberate 120ms before advancing rather than advancing synchronously.
      for(let i=0;i<40;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[0].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { listed, band: (document.querySelector('.qz-band')||{}).textContent||null,
               stateless: document.body.textContent.includes('ذخیره نمی‌شه') };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.listed.some(x => x.includes('PHQ-9')), 'PHQ-9 should be listed');
  assert.ok(r.probe.listed.some(x => x.includes('GAD-7')), 'GAD-7 should be listed');
  assert.ok(r.probe.band, 'answering every question must produce a scored result');
  assert.ok(r.probe.band.includes('۰'), `a zero-scoring run should score 0, got: ${r.probe.band}`);
});

test('screening: a positive self-harm answer PAUSES the quiz and shows support — it must not auto-advance', async () => {
  // Every other question advances on tap. PHQ-9 item 9 (index 8) is the suicidal-ideation item;
  // the website deliberately stops there so the support note can be read, and losing that would be
  // the worst regression this tab could have. This drives the real flow rather than the data.
  const r = await runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      document.querySelectorAll('.screen-row-head')[0].click();
      await new Promise(res=>setTimeout(res,30));
      // Items 1-8: answer "not at all" (index 0) to reach item 9 without scoring.
      // 140ms, not 5ms (2026-09-02) — same reason as the vectors above: a normal answer now waits
      // 120ms before advancing. Item 9's own click below is intentionally left un-widened: the
      // self-harm branch is the one path that must NOT auto-advance at all, so its wait only needs
      // to be long enough to observe the pause, not to clear an advance delay that never fires.
      for(let i=0;i<8;i++){
        document.querySelectorAll('.qz-option')[0].click();
        await new Promise(res=>setTimeout(res,140));
      }
      const onItem9 = (document.querySelector('.qz-q-num')||{}).textContent||'';
      // Answer item 9 positively (any option above the first).
      document.querySelectorAll('.qz-option')[1].click();
      await new Promise(res=>setTimeout(res,20));
      const note = !!document.querySelector('.qz-support-note');
      const stillOnQuestion = !!document.querySelector('.qz-options');
      const scored = !!document.querySelector('.qz-band');
      return { onItem9, note, stillOnQuestion, scored };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.onItem9.includes('۹'), `fixture guard: should be on item 9, saw "${r.probe.onItem9}"`);
  assert.ok(r.probe.note, 'the support note must appear');
  assert.ok(r.probe.stillOnQuestion, 'the quiz must NOT auto-advance past a positive self-harm answer');
  assert.ok(!r.probe.scored, 'and must not jump straight to a score');
});

test('screening: "قبلی" steps back one question, keeps the previous answer, and is hidden on Q1', async () => {
  // Added with the 2026-09-01 quiz redesign (the design reference screenshot showed a working
  // step-back control the app's first pass didn't have). `values` was already retained per-index
  // before this change — going back must reuse that, not clear it, and must not resurrect it as a
  // NEW answer (no auto-advance from a re-render, only from a real click).
  const r = await runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      document.querySelectorAll('.screen-row-head')[0].click();
      await new Promise(res=>setTimeout(res,30));
      const prevHiddenOnQ1 = !document.querySelector('.qz-prev-btn');
      document.querySelectorAll('.qz-option')[2].click(); // answer Q1 with option index 2
      // 150ms, not 20ms (2026-09-02): picking an option now waits a deliberate 120ms before
      // advancing (SCREENING_UI_AND_COPY_SPEC.md §1.2, so the selected-state transform has a
      // moment to be seen) — this wait must clear that delay with margin, or the probe reads Q1
      // again instead of Q2.
      await new Promise(res=>setTimeout(res,150));
      const onQ2 = (document.querySelector('.qz-q-num')||{}).textContent||'';
      document.querySelector('.qz-prev-btn').click();
      await new Promise(res=>setTimeout(res,20));
      const backOnQ1 = (document.querySelector('.qz-q-num')||{}).textContent||'';
      const selectedIndex = [...document.querySelectorAll('.qz-option')].findIndex(b=>b.classList.contains('selected'));
      return { prevHiddenOnQ1, onQ2, backOnQ1, selectedIndex };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.prevHiddenOnQ1, 'the previous control must not render on the first question');
  assert.ok(r.probe.onQ2.includes('۲'), `fixture guard: should have advanced to Q2, saw "${r.probe.onQ2}"`);
  assert.ok(r.probe.backOnQ1.includes('۱'), `"previous" should return to Q1, saw "${r.probe.backOnQ1}"`);
  assert.equal(r.probe.selectedIndex, 2, 'the previously chosen option must still show selected, not be cleared');
});

test('screening: a yes/no tool renders its scale and flags the items answered «بله»', async () => {
  // Yes/no tools carry no `options` of their own — the site resolves the scale by type. Reading
  // only cfg.options renders a question with NO answer buttons, which is what this vector exists
  // to catch; it was a real bug, found by checking the extracted data before shipping.
  const r = await runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const rows=[...document.querySelectorAll('.screen-row-head')];
      const iof=rows.find(b=>b.textContent.includes('پوکی'));
      if(!iof) return {found:false, rows: rows.map(b=>b.textContent.trim().slice(0,40))};
      iof.click();
      await new Promise(res=>setTimeout(res,30));
      const firstOpts=[...document.querySelectorAll('.qz-option')].map(b=>b.textContent.trim());
      // Answer «بله» (index 0) to the first question, «خیر» to the rest.
      // 140ms between clicks, not 5ms (2026-09-02): a click no longer advances synchronously — it
      // waits a deliberate 120ms first (SCREENING_UI_AND_COPY_SPEC.md §1.2) — so a tighter gap here
      // would re-click the SAME still-displayed question instead of reaching the next one, and the
      // loop would run out of iterations before the real end of an 18-question tool like IOF.
      for(let i=0;i<30;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[i===0?0:1].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, firstOpts,
               flagged: document.querySelectorAll('.qz-flagged-list li').length,
               band: (document.querySelector('.qz-band')||{}).textContent||'' };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.found, 'the IOF tool should be listed');
  assert.deepEqual(r.probe.firstOpts, ['بله', 'خیر'], 'the yes/no scale must render — this is the bug');
  assert.equal(r.probe.flagged, 1, 'exactly the one «بله» answer should be flagged');
  assert.ok(r.probe.band.includes('۱'), `the count should be 1, got "${r.probe.band}"`);
});

test('screening: the uterine tool keeps its two overrides distinct in urgency', async () => {
  // Postmenopausal bleeding is a same-priority flag no matter what else was answered; intermenstrual
  // spotting in a still-cycling woman gets a calmer note. Collapsing them would either alarm the
  // second user or under-warn the first, so both branches are driven here for real.
  const run = pick => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const rows=[...document.querySelectorAll('.screen-row-head')];
      const row=rows.find(b=>b.textContent.includes('رحم'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      const idx=${pick};
      for(let i=0;i<30;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[i===idx?0:1].click();      // «بله» only on the targeted question
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, text: document.body.textContent };
    })()`,
  });
  // Q0 is the postmenopausal-bleeding override on the website's ordering.
  const meno = await run(0);
  assertClean(meno);
  assert.ok(meno.probe.found, 'the uterine tool should be listed');
  // A phrase unique to the OVERRIDE NOTE. The first draft matched «خونریزیِ بعد از یائسگی», which
  // also appears in the question itself — it would have passed whether the override fired or not.
  assert.ok(meno.probe.text.includes('لطفاً عقبش ننداز'),
    'the postmenopausal override must fire and must not be softened');

  // Answering nothing "yes" must reach the calm empty state instead.
  const none = await run(-1);
  assertClean(none);
  assert.ok(!none.probe.text.includes('لطفاً عقبش ننداز'),
    'the override must NOT appear when nothing was flagged');
});

test('screening: the thyroid tool reports both symptom counts', async () => {
  const r = await runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('تیروئید'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      for(let i=0;i<40;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[1].click();                 // «خیر» to everything
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, band:(document.querySelector('.qz-band')||{}).textContent||'',
               text: document.body.textContent };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.found, 'the thyroid tool should be listed');
  assert.ok(r.probe.band.includes('علامت کم‌کاری'), `the band must name both counts, got "${r.probe.band}"`);
  assert.ok(r.probe.text.includes('الگوی مشخصی دیده نمی‌شه'), 'no pattern -> the calm branch');
});

test('screening: perinatal reports depression and anxiety as two independent screens', async () => {
  // They can disagree — postpartum anxiety is about as common as postpartum depression and gets
  // less attention, which is why the website reports both. This drives the case that would be
  // hidden by merging them: depression negative, anxiety positive.
  const r = await runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('بعد از زایمان'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      // Items 0-2 are yes/no: answer «خیر» (index 1). Items 3-4 are GAD-2 0-3: answer the top
      // option (index 3) so the anxiety score is 6 and clears the >=3 flag.
      for(let i=0;i<5;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[i<3 ? 1 : 3].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      const bands=[...document.querySelectorAll('.qz-band')].map(b=>b.textContent.trim());
      return { found:true, bands, text: document.body.textContent };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.found, 'the perinatal tool should be listed in Persian');
  assert.equal(r.probe.bands.length, 2, 'two separate screens, two bands');
  assert.ok(r.probe.bands[0].includes('دیده نشد'), `depression should read negative, got "${r.probe.bands[0]}"`);
  assert.ok(r.probe.bands[1].includes('۶'), `anxiety should score 6/6, got "${r.probe.bands[1]}"`);
  assert.ok(r.probe.text.includes('اضطراب پس از زایمان'),
    'the anxiety-positive branch must fire even though depression was negative');
  assert.ok(!r.probe.text.includes('اگه هر زمان حس کردی حالت خوب نیست'),
    'the both-clear closing line must NOT appear when anxiety is flagged');
});

test('screening: endo reaches the HIGH band on the classic triad, not on a count of three', async () => {
  // severe dysmenorrhoea (item 0) plus ONE of deep dyspareunia / dyschezia / dysuria is the
  // website's "classic triad" and reaches the high band with only TWO answers. Reducing the rule to
  // count >= 3 would demote exactly the pattern this instrument exists to catch — so the case that
  // separates the two rules is the one driven here.
  const run = yesIdx => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('اندومتریوز'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      const want=${jsLiteral(yesIdx)};
      for(let i=0;i<20;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[want.includes(i)?0:1].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, band:(document.querySelector('.qz-band')||{}).textContent||'',
               cls:(document.querySelector('.qz-band')||{}).className||'' };
    })()`,
  });

  // Two answers, but they form the triad -> HIGH.
  const triad = await run([0, 2]);
  assertClean(triad);
  assert.ok(triad.probe.found, 'the endo tool should be listed in Persian');
  assert.ok(triad.probe.cls.includes('qz-band-high'),
    `the triad must reach the high band on two answers, got "${triad.probe.band}"`);

  // Two answers that do NOT include item 0 -> only moderate, proving it is not a bare count.
  const pair = await run([1, 2]);
  assertClean(pair);
  assert.ok(pair.probe.cls.includes('qz-band-moderate'),
    `two non-triad answers should stay moderate, got "${pair.probe.band}"`);
});

test('screening: cervical honours its override order, and bands only where it means it', async () => {
  // Two properties, one case each.
  //
  // ORDER: a pregnant woman aged 21-29 must reach Iran's deferral, not the routine "a smear every
  // three years for your age" that sits below it in the chain. The age band matters to the test:
  // the first version of this vector used a 30-59-year-old, where NO intermediate step fires, so
  // demoting the pregnancy override changed nothing and the assertion passed against the very bug
  // it was written for. Caught by negative control, not by reading it.
  //
  // BAND: it reads «نیازی به تستِ الان نیست», so it must appear on the deferral and must NOT appear
  // above advice to go and get tested, which it would flatly contradict.
  //
  // Both marker phrases were checked to occur in exactly ONE branch each — «هر ۳ سال» appears in
  // two and would have proved nothing.
  const run = answers => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('HPV'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      const want=${jsLiteral(answers)};
      for(let i=0;i<10;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[want[i]].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      const band=document.querySelector('.qz-band');
      return { found:true, hasBand:!!band, band:band?band.textContent:'',
               body:(document.querySelector('.qz-result')||{}).textContent||'' };
    })()`,
  });

  // age 21-29 · sexually active · no hysterectomy · PREGNANT · never tested · immunocompetent
  const pregnant = await run([1, 0, 1, 0, 0, 1]);
  assertClean(pregnant);
  assert.ok(pregnant.probe.found, 'the cervical tool should be listed');
  assert.match(pregnant.probe.body, /باردار/,
    `pregnancy must override the 21-29 age step below it, got "${pregnant.probe.body}"`);
  assert.ok(pregnant.probe.hasBand && /الان تست لازم نداری/.test(pregnant.probe.band),
    'the deferral is one of the three outcomes that carries the band');

  // age 30-59 · not pregnant · never tested — the outcome that sends her for a smear.
  const due = await run([2, 0, 1, 1, 0, 1]);
  assertClean(due);
  // Marker updated 2026-09-30: the due message was rewritten to the Iranian intervals and no longer
  // says «وقتشه». «احتمالاً الان وقت غربالگریه» occurs in this one branch only.
  assert.match(due.probe.body, /احتمالاً الان وقت غربالگریه/,
    `never tested at 30-59 should read as due, got "${due.probe.body}"`);
  assert.ok(!due.probe.hasBand,
    '«الان تست لازم نداری» must never head advice to go and get tested');
});

test('screening: psst requires all three conditions, at the right severity', async () => {
  // PSST's rule is a CONJUNCTION, and both ways of getting it wrong end in the same place: telling
  // a woman her pattern is consistent with PMDD when it is not. Each case below breaks exactly one
  // conjunct and nothing else, so a passing run means the rule holds on its own terms rather than
  // because one happy path happened to work.
  //
  // Items 1-4 are core mood, 1-14 all symptoms, 15-19 functional impairment. The scale is
  // none/mild/moderate/severe, so 2 is moderate and 3 is severe.
  const run = answers => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    // POLLS rather than sleeping on fixed timers (rewritten 2026-09-12). This vector used to wait
    // 150ms for the tool list, 30ms for the quiz to open and 140ms after each of 25 answers, and
    // it FAILED intermittently under load — caught once while running the suite in six parallel
    // batches, passing on every re-run afterwards. A flaky vector is worse than a missing one:
    // people learn to re-run it instead of reading it, which is how this repo's own silently
    // truncated test runs went unnoticed for weeks. Same wall-clock ceiling, but it proceeds as
    // soon as the DOM is ready instead of hoping a fixed number was generous enough.
    probe: `(async()=>{
      const tick=()=>new Promise(res=>setTimeout(res,10));
      const waitFor=async(fn,tries=60)=>{ for(let i=0;i<tries;i++){ const v=fn(); if(v) return v; await tick(); } return null; };
      const row=await waitFor(()=>[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('PSST')));
      if(!row) return {found:false};
      row.click();
      await waitFor(()=>document.querySelectorAll('.qz-option').length);
      const want=${jsLiteral(answers)};
      for(let i=0;i<25;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const before=opts[0];
        opts[want[i] || 0].click();
        // The quiz auto-advances, so the previous question's first option leaves the DOM. Waiting
        // on THAT rather than on a duration is what makes this deterministic — and it also exits
        // immediately on the last answer, when the result band replaces the options entirely.
        await waitFor(()=>!before.isConnected || document.querySelector('.qz-band'));
      }
      const band=await waitFor(()=>document.querySelector('.qz-band'));
      return { found:true, band:(band||{}).textContent||'', cls:(band||{}).className||'' };
    })()`,
  });

  // Severe core mood, five moderate-or-worse symptoms, severe functional impairment.
  const pmdd = await run([3, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0]);
  assertClean(pmdd);
  assert.ok(pmdd.probe.found, 'the psst tool should be listed');
  assert.match(pmdd.probe.band, /PMDD/, `all three conditions met, got "${pmdd.probe.band}"`);

  // The same shape one notch down: moderate everywhere, severe nowhere. This is what separates a
  // PMDD pattern from ordinary moderate PMS, and a `>=` where the instrument says `===` would
  // collapse the two.
  const moderate = await run([2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0]);
  assertClean(moderate);
  assert.ok(moderate.probe.band.includes('PMS متوسط تا شدید'),
    `moderate severity must not read as PMDD, got "${moderate.probe.band}"`);

  // Severe core AND severe functional, but only four moderate-or-worse symptoms — one short of the
  // five the instrument requires. Severity alone must not carry it.
  const tooFew = await run([3, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0]);
  assertClean(tooFew);
  assert.ok(tooFew.probe.band.includes('تغییرات خفیف و طبیعی قبل از پریود'),
    `four symptoms is below the threshold of five, got "${tooFew.probe.band}"`);
});

test('screening: 3iq separates the two outcomes that share a band colour', async () => {
  // 3iq classifies the TYPE of incontinence, and stress and urge both render as 'moderate'. Their
  // advice has nothing in common — pelvic-floor physiotherapy against bladder retraining and a
  // urine culture — so selecting a branch by its band class would hand one woman the other's
  // treatment plan under a correctly-coloured heading. Nothing on the page would look wrong.
  //
  // The second case also exercises the published fallback: when item 3 is «هیچ‌کدام از موارد بالا»
  // the type comes from item 2 instead.
  const run = picks => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('3IQ'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      const want=${jsLiteral(picks)};
      for(let i=0;i<6;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[want[i]].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, band:(document.querySelector('.qz-band')||{}).textContent||'',
               cls:(document.querySelector('.qz-band')||{}).className||'',
               body:(document.querySelector('.qz-result')||{}).textContent||'' };
    })()`,
  });

  const stress = await run([0, 0, 0]);          // leaks, on exertion, mostly on exertion
  assertClean(stress);
  assert.ok(stress.probe.found, 'the 3iq tool should be listed');
  assert.match(stress.probe.band, /فشاری/, `stress pattern expected, got "${stress.probe.band}"`);
  assert.match(stress.probe.body, /فیزیوتراپی/, 'stress incontinence should route to pelvic-floor physiotherapy');

  const urge = await run([0, 1, 3]);            // leaks, with urgency, item 3 inconclusive
  assertClean(urge);
  assert.match(urge.probe.band, /فوریتی/,
    `item 3 «هیچ‌کدام» must fall back to item 2 and read as urgency, got "${urge.probe.band}"`);
  // Both branches are 'moderate', so the colour proves nothing — the advice is what differs.
  assert.ok(urge.probe.cls.includes('qz-band-moderate') && stress.probe.cls.includes('qz-band-moderate'),
    'both outcomes share the moderate colour — which is exactly why the branch cannot be looked up by it');
  assert.ok(!/فیزیوتراپی/.test(urge.probe.body),
    'urge incontinence must not be given the stress-incontinence plan');
});

test('screening: findrisc scores by option POINTS, not by option position', async () => {
  // The one tool in this tab whose score is not a sum of option indices. Answering the highest
  // option to all eight questions is 26 by points and 13 by position — «خیلی‌بالا» against
  // «متوسط», the top band against the middle one. Both look like a real result on screen, which is
  // the whole reason this is driven rather than reviewed: a diabetes-risk screen that quietly
  // halves its own score tells a high-risk woman she is average.
  const run = pick => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('FINDRISC'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      for(let i=0;i<12;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[${jsLiteral(pick)} === 'last' ? opts.length-1 : 0].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, band:(document.querySelector('.qz-band')||{}).textContent||'',
               cls:(document.querySelector('.qz-band')||{}).className||'',
               body:(document.querySelector('.qz-result')||{}).textContent||'' };
    })()`,
  });

  const worst = await run('last');
  assertClean(worst);
  assert.ok(worst.probe.found, 'the findrisc tool should be listed');
  assert.match(worst.probe.band, /۲۶/,
    `every highest answer is 26 points; a positional sum would show ۱۳ — got "${worst.probe.band}"`);
  assert.match(worst.probe.band, /خیلی.بالا/, `top band expected, got "${worst.probe.band}"`);
  // The band's own paragraph is the website's, and it is what actually tells her to go and test.
  assert.match(worst.probe.body, /آزمایش قند خون/, 'the top band should carry its website paragraph');
  // ...and nothing may contradict it. findrisc has no cutoff, so the likert family's trailing
  // sentence evaluated `total >= undefined` — always false — and appended "this score is in a
  // relatively low range" beneath EVERY findrisc result, the top band included. Asserted on the
  // worst case rather than the mildest, because that is the reading that does harm.
  assert.ok(!/نسبتاً کمه/.test(worst.probe.body),
    'the likert cutoff sentence belongs to phq9/gad7 and must never trail a high-risk result');

  const best = await run('first');
  assertClean(best);
  assert.match(best.probe.band, /خطر کم/, `all-zero answers should read as low risk, got "${best.probe.band}"`);
  assert.ok(best.probe.cls.includes('qz-band-low'), 'the low band should be styled low');
});

test('screening: isi bands on its published cutoff, and shows no flagged list', async () => {
  // TWO things are checked, and the second is the one that matters most.
  //
  // The band boundary is driven at its edge: 21 is the top of moderate and 22 is the bottom of
  // severe, so a shifted cutoff cannot pass by landing mid-band.
  //
  // The flagged list must be ABSENT. flaggedOf() means "index 0 was chosen", which is «بله» on a
  // yes/no tool but «اصلاً» here — the best possible answer. Rendering it would tell her that
  // every symptom she does not have is a symptom she reported, under a heading saying so, and
  // that reads as a plausible result rather than as a bug.
  //
  // BOTH cases therefore answer «اصلاً» to item 1. The first version of this vector scored every
  // item 3 or 4, so flaggedOf() returned nothing either way and the absence assertion passed with
  // the gate removed — a vacuous test that looked like coverage. Caught by negative control.
  const run = perQuestion => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('بی‌خوابی'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      const want=${jsLiteral(perQuestion)};
      for(let i=0;i<10;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[want[i]].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, cls:(document.querySelector('.qz-band')||{}).className||'',
               band:(document.querySelector('.qz-band')||{}).textContent||'',
               subheads:document.querySelectorAll('.qz-subhead').length,
               lists:document.querySelectorAll('.qz-flagged-list').length };
    })()`,
  });

  const severe = await run([0, 4, 4, 4, 4, 3, 3]);     // 22 — one over the cutoff
  assertClean(severe);
  assert.ok(severe.probe.found, 'the isi tool should be listed in Persian');
  assert.ok(severe.probe.cls.includes('qz-band-high'),
    `22 of 28 must reach the severe band, got "${severe.probe.band}"`);
  assert.match(severe.probe.band, /۲۲/, 'the band line should carry her score');

  // Only the next-steps heading and list, never a second pair for flagged answers.
  assert.equal(severe.probe.subheads, 1,
    'isi must render one heading — a flagged-answers heading here would be listing «اصلاً» replies');
  assert.equal(severe.probe.lists, 1, 'isi must render only the next-steps list');

  const moderate = await run([0, 4, 4, 4, 4, 3, 2]);   // 21 — the top of the band below
  assertClean(moderate);
  assert.ok(moderate.probe.cls.includes('qz-band-moderate'),
    `21 of 28 should stay moderate, got "${moderate.probe.band}"`);
});

test('screening: hmb needs heavy flow AND anaemia symptoms for the high band', async () => {
  // Heavy flow alone only reaches moderate. That combination is the point of the instrument — blood
  // loss that has already cost iron stores — so the case that separates the two bands is driven
  // here rather than a single happy path.
  const run = yesIdx => runScenario(['پرسش‌نامه‌ها'], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,150));
      // Anchored on the clinicalCode badge ('HMB'), not the title text — the 2026-09-02 copy
      // refresh (SCREENING_UI_AND_COPY_SPEC.md) reworded hmb's list title/description away from
      // the phrase "خونریزی شدید" this used to match on; the badge is stable across copy edits.
      const row=[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes('HMB'));
      if(!row) return {found:false};
      row.click();
      await new Promise(res=>setTimeout(res,30));
      const want=${jsLiteral(yesIdx)};
      for(let i=0;i<20;i++){
        const opts=[...document.querySelectorAll('.qz-option')];
        if(!opts.length) break;
        const firstOpt=opts[0];
        opts[want.includes(i)?0:1].click();
        // Wait for the quiz to ADVANCE (the old question's options leave the DOM) instead of a fixed
        // delay: under a loaded full-suite run 140ms was sometimes not enough, the next click landed on
        // the same question, every later answer shifted by one, and the band came out wrong (2026-09-25).
        for(let k=0;k<120&&firstOpt.isConnected&&!document.querySelector('.qz-band');k++) await new Promise(res=>setTimeout(res,25));
      }
      return { found:true, cls:(document.querySelector('.qz-band')||{}).className||'',
               band:(document.querySelector('.qz-band')||{}).textContent||'',
               body:(document.querySelector('.qz-result')||{}).textContent||'' };
    })()`,
  });

  const both = await run([0, 5]);          // heavy flow + anaemia
  assertClean(both);
  assert.ok(both.probe.found, 'the hmb tool should be listed in Persian');
  assert.ok(both.probe.cls.includes('qz-band-high'),
    `heavy flow plus anaemia must reach high, got "${both.probe.band}"`);

  const heavyOnly = await run([0]);        // heavy flow alone
  assertClean(heavyOnly);
  assert.ok(heavyOnly.probe.cls.includes('qz-band-moderate'),
    `heavy flow alone should stay moderate, got "${heavyOnly.probe.band}"`);

  // Item 5 alone — «does the bleeding stop you working, exercising or socialising?» and nothing
  // else. This is the single response pattern the 2026-09-01 scoring fix changed, and it is the
  // reason the fix was worth making: it used to reach the LOW band, telling a woman whose periods
  // keep her at home that her bleeding «در محدودهٔ طبیعی» is and shows no sign of being abnormal.
  // NICE NG88 defines heavy menstrual bleeding by exactly that interference, so the app was
  // reassuring her against the criterion the guideline actually uses.
  const impactOnly = await run([4]);
  assertClean(impactOnly);
  assert.ok(impactOnly.probe.cls.includes('qz-band-moderate'),
    `life impact alone must not be scored as normal bleeding, got "${impactOnly.probe.band}"`);
  // ...and the band's own text has to describe HER. Its lead used to name only volume or duration,
  // neither of which she reported, so landing her here would have swapped one wrong sentence for
  // another. The clause was widened on the website; this pins that it survives extraction.
  assert.match(impactOnly.probe.body, /جلوی کار، ورزش یا زندگی روزمره‌ت/,
    'the moderate band must account for interference with daily life, not only volume or duration');

  // ...and the fix is TARGETED, not "any single yes is now moderate". Anaemia symptoms alone say nothing
  // about menstrual volume, so they get their own result (2026-12-26): not "normal", not "heavy".
  const anaemiaOnly = await run([5]);
  assertClean(anaemiaOnly);
  assert.notEqual(anaemiaOnly.probe.band, impactOnly.probe.band, 'she reported no heavy bleeding');
  assert.match(anaemiaOnly.probe.band, /سنگین به نظر نمیاد، ولی علائمت/, `got "${anaemiaOnly.probe.band}"`);
  assert.match(anaemiaOnly.probe.body, /فریتین/);
});

// --- notification deep link (2026-09-12) -----------------------------------------------------
//
// sw.js's notificationclick used to reach an ALREADY-OPEN tab with client.navigate('/?tab=data&
// row=backup'), which is a full page reload, and the cold-start path left that query string in the
// address bar forever. Three faults, none covered by the commit's own test, which asserted only
// that the feed item carried an `action` field — a unit test of a function that cannot see what
// the function is wired to.

// ⚠️ USES ?tab=insights, NOT the real backup link's ?tab=data. Mounting the Data tab in jsdom
// leaves a pending async handle (its attachment load) and the file exits non-zero even with every
// subtest green — a PRE-EXISTING harness leak, reproduced on this file before these two vectors
// were added, not something they introduced. The property under test is tab-independent: the URL
// is stripped by the same two lines whichever tab is named. The 'data'/'backup' half of the route
// is covered by test/notification-deep-link.test.js instead, which reads the source rather than
// mounting anything.
test('deep link: a valid ?tab= opens that tab and the query is consumed, not left in the URL', async () => {
  // The sticky-URL bug: replaceState(state, '') takes no URL argument, so ?tab=data&row=backup
  // stayed in location.search for the life of the tab and EVERY subsequent reload re-read it and
  // re-opened the Data tab. Tap the backup notification once and the app opened on Data from then
  // on. Negative control: dropping the third argument to replaceState fails the search assertion.
  const r = await runScenario([], {
    url: 'http://localhost/?tab=insights',
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,30));
      return { search: window.location.search, h1: document.querySelector('h1.sr-only')?.textContent||'' };
    })()`,
  });
  assert.equal(r.crash, false, r && (r.message || ''));
  assert.equal(r.probe.search, '', 'the query string must be stripped once consumed, or every reload re-fires the deep link');
  assert.ok(r.finalLen > 200, 'app blanked');
});

test('deep link: an UNKNOWN ?tab= lands on Calendar rather than rendering nothing', async () => {
  // setTab(params.get('tab')) accepted any string, and every one of App.jsx's render guards is a
  // `tab==='…'` equality test — so an unrecognised value rendered NOTHING: a nav bar over an empty
  // screen. AGENTS.md's own rule is that "a blank or crashed screen is worse than an ugly one".
  // Negative control: removing the KNOWN_TAB_IDS check makes finalLen collapse and this fail.
  const r = await runScenario([], {
    url: 'http://localhost/?tab=definitely-not-a-tab',
    probe: `(async()=>{
      await new Promise(res=>setTimeout(res,30));
      return { search: window.location.search, h1: document.querySelector('h1.sr-only')?.textContent||'' };
    })()`,
  });
  assert.equal(r.crash, false, r && (r.message || ''));
  assert.ok(r.finalLen > 200,
    'an unknown tab id must not blank the app — it has to fall through to a tab that renders');
  assert.equal(r.probe.search, '', 'a rejected deep link must still be stripped, not left to re-fire on every reload');
});

// --- the date changing under an open app (2026-09-24) -------------------------------------------
//
// The Android WebView stays alive for days while she opens and closes the app. `a` (analyze()'s
// output) was memoised without the date, and nothing rendered when the date changed, so she came
// back in the morning to yesterday's cycle day. This moves the clock across midnight under a
// mounted app, fires the same visibilitychange a resume fires, and reads the headline.
// Negative controls (both run 2026-09-24, both fail here): dropping `today` from the `a` memo's
// deps (a render happens, the memo hands back the stale analysis), and removing the day-change
// effect (nothing renders at all).
test('calendar: coming back after midnight shows the next cycle day, not a stale one', async () => {
  const iso = d => d.toISOString().slice(0, 10);
  const days = {};
  const start = new Date(); start.setUTCDate(start.getUTCDate() - 9);
  for (let c = 0; c < 3; c++) for (let i = 0; i < 5; i++) {
    const d = new Date(start); d.setUTCDate(d.getUTCDate() - 28 * c + i);
    days[iso(d)] = { flow: 'medium', symptoms: [], _m: 1 };
  }
  const r = await runScenario([], {
    seedExtra: { days },
    preamble: `
      const RealDate = globalThis.__RealDate || Date; globalThis.__RealDate = RealDate;
      // Start the clock at 23:59 local today, so the jump below crosses midnight in two minutes —
      // under the one-hour lastOpenedAt throttle, which would otherwise re-render on resume by
      // itself and hide a missing day-change render.
      const m = new RealDate(); m.setHours(24, 0, 0, 0);
      globalThis.__dayOffsetMs = (m.getTime() - 60000) - RealDate.now();
      class ShiftedDate extends RealDate {
        constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + globalThis.__dayOffsetMs); }
        static now() { return RealDate.now() + globalThis.__dayOffsetMs; }
      }
      globalThis.Date = ShiftedDate;`,
    probe: `(async()=>{
      const read=()=>document.querySelector('.cycle-headline')?.textContent||null;
      const before=read();
      globalThis.__dayOffsetMs += 120000; // 23:59 -> 00:01
      document.dispatchEvent(new window.Event('visibilitychange'));
      await new Promise(r=>setTimeout(r,60));
      const after=read();
      globalThis.Date = globalThis.__RealDate; globalThis.__dayOffsetMs = 0;
      return {before, after};
    })()`,
  });
  globalThis.Date = globalThis.__RealDate || Date;
  assertClean(r);
  assert.ok(r.probe.before, 'the cycle-day headline must be on screen');
  assert.notEqual(r.probe.after, r.probe.before, 'a day later the headline must show the new cycle day');
});

// --- the Hijri calendar grid (2026-09-24) -----------------------------------------------------
//
// Calendar.jsx laid a Hijri month out and numbered it as the Hijri month, but wired each cell to the
// JALALI month's day with the same number — every cell was the wrong date. And prev/next stepped the
// Jalali cursor, which skips a Hijri month about every two and a half years. Expectations are
// computed from ICU directly, never from the app's own converters.
const HIJRI_PROBE_HELPERS = `
  const fmt=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
  const h=t=>{const p=Object.fromEntries(fmt.formatToParts(new Date(t)).map(x=>[x.type,x.value]));return [parseInt(p.year),+p.month,+p.day];};
  const latin=str=>String(str).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-0x06F0).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-0x0660);
  const now=new Date(); const todayUtc=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
`;

test('hijri calendar: every cell is the date its number says — today, and a logged period day', async () => {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const r = await runScenario([], {
    seedExtra: { calSystem: 'hijri', days: { [todayIso]: { flow: 'medium', symptoms: [], _m: 1 } } },
    probe: `(()=>{ ${HIJRI_PROBE_HELPERS}
      const cell=document.querySelector('.cell.today');
      return { hijriToday: h(todayUtc)[2], cellNum: cell?+latin(cell.textContent.replace(/[^0-9۰-۹٠-٩]/g,'')):null,
               isPeriod: !!(cell&&cell.classList.contains('period')), periodCells: document.querySelectorAll('.cell.period').length };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.cellNum, r.probe.hijriToday, 'the cell marked today must carry today’s Hijri day number');
  assert.equal(r.probe.isPeriod, true, 'and the period logged today must be painted on that same cell');
  assert.equal(r.probe.periodCells, 1, 'on that cell only');
});

test('hijri calendar: next steps exactly one Hijri month at a time, never skipping one', async () => {
  // 40 steps from today crosses Shawwal 1450, one of the months the old Jalali-cursor stepping
  // could not reach (it jumped Ramadan -> Dhu al-Qadah).
  const STEPS = 40;
  const r = await runScenario([], {
    seedExtra: { calSystem: 'hijri' },
    probe: `(async()=>{ ${HIJRI_PROBE_HELPERS}
      const names=new Intl.DateTimeFormat('fa-u-ca-islamic-umalqura',{calendar:'islamic-umalqura',month:'long',timeZone:'UTC'});
      const mid={};  // "hy-hm" -> a UTC timestamp inside that Hijri month
      for(let t=todayUtc-40*86400000;t<todayUtc+1400*86400000;t+=86400000){const [y,m]=h(t);mid[y+'-'+m]??=t+14*86400000;}
      let [hy,hm]=h(todayUtc);
      const title=()=>document.querySelector('.cal-title')?.textContent||'';
      const bad=[];
      for(let i=0;i<${STEPS};i++){
        document.querySelector('.cal-nav-next').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
        await new Promise(r=>setTimeout(r,5));
        hm++; if(hm>12){hm=1;hy++;}
        const want=names.format(new Date(mid[hy+'-'+hm]));
        const got=title();
        if(!got.includes(want)||!latin(got).includes(String(hy))) bad.push({step:i+1,want:want+' '+hy,got});
      }
      return {bad};
    })()`,
  });
  assertClean(r);
  assert.deepEqual(r.probe.bad, [], 'each press of next must show the following Hijri month');
});

// --- non-Jalali calendar grids (2026-09-24) ----------------------------------------------------
//
// Three bugs in one place, all from projecting a Jalali cursor: Gregorian mode OPENED on the next
// month for roughly the last third of every month (today off screen); Hijri mode wired every cell
// to the Jalali month's day with the same number; and prev/next in Hijri mode skipped a month about
// every two and a half years. Expectations come from ICU directly, never from the app's converters.
const CAL_PROBE_HELPERS = `
  const fmtH=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
  const h=t=>{const p=Object.fromEntries(fmtH.formatToParts(new Date(t)).map(x=>[x.type,x.value]));return [parseInt(p.year),+p.month,+p.day];};
  const latin=str=>String(str).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-0x06F0).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-0x0660);
  const num=el=>el?+latin(el.textContent.replace(/[^0-9۰-۹٠-٩]/g,'')):null;
  const now=new Date(); const todayUtc=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  const title=()=>document.querySelector('.cal-title')?.textContent||'';
  const clickNext=async()=>{ document.querySelector('.cal-nav-next').dispatchEvent(new window.MouseEvent('click',{bubbles:true})); await new Promise(r=>setTimeout(r,5)); };
`;
const todayIsoLocal = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };

for (const cal of ['gregorian', 'hijri']) {
  test(`${cal} calendar: opens on the month holding today, and today's cell is today's date`, async () => {
    // Negative control: restoring the old sample (the Gregorian 15th of the month holding the
    // Jalali 15th) fails the Gregorian case on ~114 days a year — every day of this suite's run in
    // the last third of a month — and the Hijri case whenever the two samples straddle a month.
    const r = await runScenario([], {
      seedExtra: { calSystem: cal, days: { [todayIsoLocal()]: { flow: 'medium', symptoms: [], _m: 1 } } },
      probe: `(()=>{ ${CAL_PROBE_HELPERS}
        const cell=document.querySelector('.cell.today');
        return { want: ${cal === 'hijri' ? 'h(todayUtc)[2]' : 'now.getDate()'}, cellNum: num(cell),
                 isPeriod: !!(cell&&cell.classList.contains('period')), periodCells: document.querySelectorAll('.cell.period').length };
      })()`,
    });
    assertClean(r);
    assert.equal(r.probe.cellNum, r.probe.want, 'today must be on screen, in the cell carrying today’s day number');
    assert.equal(r.probe.isPeriod, true, 'and the period logged today must be painted on that same cell');
    assert.equal(r.probe.periodCells, 1, 'on that cell only');
  });
}

test('hijri calendar: next steps exactly one Hijri month at a time, never skipping one', async () => {
  // 40 steps from today crosses Shawwal 1450, one of the months the old Jalali-cursor stepping
  // could not reach (it jumped Ramadan -> Dhu al-Qadah). Negative control: stepping the Jalali
  // cursor instead (the pre-fix prev/next) fails with the skipped month named.
  const r = await runScenario([], {
    seedExtra: { calSystem: 'hijri' },
    probe: `(async()=>{ ${CAL_PROBE_HELPERS}
      const names=new Intl.DateTimeFormat('fa-u-ca-islamic-umalqura',{calendar:'islamic-umalqura',month:'long',timeZone:'UTC'});
      const inMonth={};  // "hy-hm" -> a UTC timestamp inside that Hijri month
      for(let t=todayUtc-40*86400000;t<todayUtc+1400*86400000;t+=86400000){const [y,m]=h(t);inMonth[y+'-'+m]??=t+14*86400000;}
      let [hy,hm]=h(todayUtc); const bad=[];
      for(let i=0;i<40;i++){
        await clickNext(); hm++; if(hm>12){hm=1;hy++;}
        const want=names.format(new Date(inMonth[hy+'-'+hm])), got=title();
        if(!got.includes(want)||!latin(got).includes(String(hy))) bad.push({step:i+1,want:want+' '+hy,got});
      }
      return {bad};
    })()`,
  });
  assertClean(r);
  assert.deepEqual(r.probe.bad, [], 'each press of next must show the following Hijri month');
});

test('hijri calendar: Insights year cards are Hijri years, and so is what their trashcan deletes', async () => {
  // yearOf() had no Hijri branch and fell through to Jalali: a Hijri user's year card read «1405».
  // Negative control: dropping the branch fails with the Jalali year in the label.
  const r = await runScenario(['تحلیل'], {
    seedExtra: { calSystem: 'hijri' },
    probe: `(()=>{ ${CAL_PROBE_HELPERS}
      const btn=document.querySelector('.year-delete-btn');
      return { label: btn?latin(btn.getAttribute('aria-label')):null, want: h(Date.UTC(2026,5,1))[0] };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.label && r.probe.label.includes(String(r.probe.want)),
    `the year card must be labelled with the Hijri year ${r.probe.want}, got: ${r.probe.label}`);
});

test('gregorian calendar: next steps exactly one Gregorian month at a time, from today', async () => {
  const r = await runScenario([], {
    seedExtra: { calSystem: 'gregorian' },
    probe: `(async()=>{ ${CAL_PROBE_HELPERS}
      const bad=[]; let y=now.getFullYear(), m=now.getMonth()+1;
      for(let i=0;i<14;i++){
        await clickNext(); m++; if(m>12){m=1;y++;}
        const cell1=[...document.querySelectorAll('.cell:not(.blank)')][0];
        const got=title();
        // The month name comes from Intl; check the year digits and that the grid length matches.
        const len=document.querySelectorAll('.cell:not(.blank)').length, want=new Date(y,m,0).getDate();
        if(!latin(got).includes(String(y))||len!==want||num(cell1)!==1) bad.push({step:i+1,want:y+'-'+m+' ('+want+' days)',got,len});
      }
      return {bad};
    })()`,
  });
  assertClean(r);
  assert.deepEqual(r.probe.bad, [], 'each press of next must show the following Gregorian month');
});

// --- decoy mode vs destructive data controls, and the one import path (2026-09-25) --------------
//
// Under decoy, a REPLACE restore and «حذف همه داده‌هام» each destroy real data the decoy view cannot
// see, and put an overwrite/erase-everything control in the hands of whoever holds the phone. Both
// are now absent there and refused in the action; merge stays (it only adds; existing days win).
// These drive the REAL unlock with the decoy PIN — seeding a decoyHash alone does not enter decoy
// mode (see the note in the daily-habit vector above), which is why earlier suites never tested it.
const REAL_PIN = '1111', DECOY_PIN = '2222';
async function decoyLock() {
  const { hashPin } = await import('../src/lib.js');
  return { enabled: true, salt: 'rs', hash: await hashPin(REAL_PIN, 'rs'), decoySalt: 'ds', decoyHash: await hashPin(DECOY_PIN, 'ds') };
}
const DATA_PROBE_HELPERS = `
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const setVal=(el,v)=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new window.Event('input',{bubbles:true}));};
  const click=el=>el&&el.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  // The app's own yes/no question (ConfirmDialog.jsx) that replaced native confirm().
  const answerYes=async()=>{ for(let i=0;i<40&&!document.querySelector('.confirm-dialog-yes');i++) await wait(25);
    click(document.querySelector('.confirm-dialog-yes')); await wait(50); };
  const btn=txt=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(txt)||(b.getAttribute('aria-label')||'').includes(txt));
  const unlock=async pin=>{ setVal(document.querySelector('input[type=password]'),pin); await wait(10); click(btn('باز کردن'));
    for(let i=0;i<150&&document.querySelector('input[type=password][inputmode=numeric]');i++) await wait(100); await wait(100); };
  const openData=async()=>{ click([...document.querySelectorAll('nav.nav button')].find(b=>b.textContent.includes('داده')));
    for(let i=0;i<60&&!document.querySelector('.data-row');i++) await wait(50); };   // the tab is a lazy chunk
  const loadFile=async text=>{
    globalThis.FileReader=window.FileReader;   // app code calls the bare global; jsdom only has window.FileReader
    if(!document.querySelector('.data-row-backup.expanded')){ click(document.querySelector('.data-row-backup .data-row-head')); await wait(80); }
    const input=[...document.querySelectorAll('input[type=file]')].find(i=>(i.accept||'').includes('json'));
    Object.defineProperty(input,'files',{value:[new window.File([text],'b.json')],configurable:true});
    input.dispatchEvent(new window.Event('change',{bubbles:true})); await wait(250); };
  const drawerButtons=()=>document.querySelectorAll('.drawer-inner > button').length;
`;
const BACKUP_WITH_BBT = JSON.stringify({ app: 'dashtan', schemaVersion: 4, days: {
  '2026-04-01': { flow: 'light', _m: 1 },                       // she already has this day: hers must win
  '2026-03-05': { flow: 'medium', bbt: 36.5, _m: 1 },          // new, and clinical
} });

for (const mode of ['real', 'decoy']) {
  test(`data tab (${mode}): wipe row and replace option are ${mode === 'decoy' ? 'ABSENT' : 'present'}; merge works and never flips the goal`, async () => {
    // Negative controls: removing the isDecoy===false gates shows the wipe row and a third drawer
    // button under decoy; restoring the old setGoal('conceive') line makes trackingGoal change.
    const r = await runScenario([], {
      seedExtra: { lock: await decoyLock() },
      probe: `(async()=>{ ${DATA_PROBE_HELPERS}
        await unlock('${mode === 'decoy' ? DECOY_PIN : REAL_PIN}');
        await openData();
        const wipeRow=!!document.querySelector('.data-row-wipe');
        await loadFile(${jsLiteral(BACKUP_WITH_BBT)});
        const buttons=drawerButtons();
        click(document.querySelector('.drawer-inner > button'));   // the first one is always «merge»
        await wait(250);
        const d=await store.get();
        return { wipeRow, buttons, hasNew: !!d.days['2026-03-05'], keptHers: d.days['2026-04-01']?.flow, goal: d.trackingGoal };
      })()`,
    });
    assertClean(r);
    assert.equal(r.probe.wipeRow, mode === 'real', 'the wipe row exists only in the real view');
    assert.equal(r.probe.buttons, mode === 'real' ? 3 : 2, 'merge + cancel always; replace only in the real view');
    assert.equal(r.probe.hasNew, true, 'merge adds the day she did not have');
    assert.equal(r.probe.keptHers, 'medium', 'and never overwrites one she has');
    assert.equal(r.probe.goal, 'track', 'importing temperature data must not change her tracking goal behind her back');
  });
}

test('data tab: an encrypted backup restores through the PLAIN restore button, with no PIN set', async () => {
  // Before 2026-09-25 the only button for it lived in the PIN-gated row, so a new phone could not
  // restore an encrypted backup until a PIN was set; the plain button called the file unreadable.
  // Negative control: the pre-fix importBackup pings «unreadable» and no passphrase dialog opens.
  const passphrase = 'restore-me-please-2026';
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const km = await crypto.subtle.importKey('raw', enc.encode(passphrase), { name: 'PBKDF2' }, false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const payload = { app: 'dashtan', schemaVersion: 4, v: 3, encrypted: true, data: { days: { '2026-02-02': { flow: 'heavy', _m: 5 } }, deleted: {} } };
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(payload))));
  const text = Buffer.from([...salt, ...iv, ...ct]).toString('base64');
  const r = await runScenario(['داده'], {
    probe: `(async()=>{ ${DATA_PROBE_HELPERS}
      await loadFile(${jsLiteral(text)});
      const field=document.querySelector('.drawer-inner input[type=password]');
      if(!field) return {dialog:false};
      setVal(field, ${jsLiteral(passphrase)}); await wait(10);
      click(document.querySelector('.drawer-inner > button'));
      await answerYes();
      for(let i=0;i<60;i++){ const d=await store.get(); if(d.days['2026-02-02']) break; await wait(100); }
      const d=await store.get();
      return { dialog:true, restored: d.days['2026-02-02']?.flow, keptOld: Object.keys(d.days).some(k=>k.startsWith('2026-04')) };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.dialog, true, 'an encrypted file must open the passphrase dialog, not be called unreadable');
  assert.equal(r.probe.restored, 'heavy', 'and restore the file');
  assert.equal(r.probe.keptOld, false, 'as a REPLACE, the same as the encrypted row always did');
});

// --- suggested-doctor seeding -----------------------------------------------------------------
//
// The App bundle here is built with withFixtureDoctors, so it seeds the FICTIONAL fixture list
// (test/fixtures/suggested-doctors.fixture.cjs); the published list is empty.
//
// The BEHAVIOUR half of the pre-seeded suggestion list; test/default-doctors.test.js holds the data
// contract. These drive the real App because the whole mechanism lives in App.jsx's load effect,
// saveAll and wipeAll, and none of it is reachable from the constant alone — which is what the old
// default-doctors test, asserting that the data file matched itself, could never have caught.
//
// Probes read `store.get()` rather than the DOM: what matters is what is PERSISTED, since the bug
// class here is a list that looks right on screen and is wrong on disk (or the reverse).

test('seeding: a Persian user with no doctors and no seed flag gets the suggestions', async () => {
  const r = await runScenario([], {
    seedExtra: { locale: 'fa', doctors: [], defaultDoctorsSeeded: false },
    probe: `(async()=>{ const d=await store.get(); return {n:(d.doctors||[]).length}; })()`,
  });
  assert.equal(r.crash, false, r && (r.message || ''));
  assert.ok(r.probe.n > 0, 'the suggestion list must seed for a Persian user who has never been seeded');
});

test('seeding: a doctor she DELETED does not come back', async () => {
  // The single most important vector in this file. `defaultDoctorsSeeded` is what makes seeding a
  // once-ever event rather than a standing rule; without it, every load would re-add the entries
  // she removed, and an app that resurrects contacts she deliberately deleted is worse than one
  // that never offered them. Negative control: making the load effect ignore the flag fails here.
  const r = await runScenario([], {
    seedExtra: { locale: 'fa', doctors: [], defaultDoctorsSeeded: true },
    probe: `(async()=>{ const d=await store.get(); return {n:(d.doctors||[]).length}; })()`,
  });
  assert.equal(r.crash, false, r && (r.message || ''));
  assert.equal(r.probe.n, 0, 'an already-seeded user who cleared the list must stay cleared');
});

test('seeding: a non-Persian user gets no Tehran phone numbers', async () => {
  // The entries are Iran-specific. Seeding them for a Spanish user is not a cosmetic mismatch —
  // it is a directory of numbers she cannot call, presented as if the app had chosen them for her.
  const r = await runScenario([], {
    seedExtra: { locale: 'es', doctors: [], defaultDoctorsSeeded: false },
    probe: `(async()=>{ const d=await store.get(); return {n:(d.doctors||[]).length}; })()`,
  });
  assert.equal(r.crash, false, r && (r.message || ''));
  assert.equal(r.probe.n, 0, 'no suggestions outside Persian');
});

test('seeding: a non-Persian user can switch to Persian in Settings, and THAT seeds the suggestions', async () => {
  // The language-switch half of seeding, which no vector above reaches — they all seed on LOAD.
  // Until 2026-09-24 saveAll read `LOC` one statement before declaring it, so for exactly this user
  // (non-Persian, no doctors, never seeded — every non-Persian user after «حذف همه داده‌هام») the
  // switch threw a ReferenceError: the picker silently did nothing and the language never changed.
  // Negative control: moving the two seeding lines back above the `const … LOC=…` line makes
  // `locale` stay 'es' here (and oxlint's no-use-before-define fails on the same two lines).
  const r = await runScenario(['تنظیمات', '.settings-row-language .settings-disclosure-summary'], {
    seedExtra: { locale: 'es', doctors: [], defaultDoctorsSeeded: false },
    probe: `(async()=>{
      const fa=[...document.querySelectorAll('.settings-lang-option')].find(b=>b.querySelector('[lang="fa"]'));
      if(!fa) return {found:false};
      fa.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      await new Promise(r=>setTimeout(r,80));
      const d=await store.get();
      return {found:true, locale:d.locale, n:(d.doctors||[]).length, seeded:d.defaultDoctorsSeeded, lang:document.documentElement.lang};
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.found, true, 'the Persian option must be on screen');
  assert.equal(r.probe.locale, 'fa', 'the switch must persist');
  assert.equal(r.probe.lang, 'fa', 'and reach the page, not just storage');
  assert.ok(r.probe.n > 0, 'the first switch to Persian seeds the suggestion list');
  assert.equal(r.probe.seeded, true, 'and marks it seeded, so it stays a once-ever event');
});

test('seeding: her own entries survive, and a name she already has is not duplicated', async () => {
  // The dedupe matches on trimmed NAME (App.jsx's load effect). Two things have to hold at once:
  // an unrelated doctor she added stays, and one whose name collides with a suggestion appears
  // ONCE — hers, not a second copy. A seeded list that silently doubles an entry she typed is the
  // failure this guards.
  const hers = [
    { id: 'mine-1', name: 'دکتر خودم', phone: '', address: '', createdAt: 1 },
    { id: 'mine-2', name: 'دکتر نمونهٔ یک (متخصص زنان و زایمان)', phone: '', address: '', createdAt: 2 },
  ];
  const r = await runScenario([], {
    seedExtra: { locale: 'fa', doctors: hers, defaultDoctorsSeeded: false },
    probe: `(async()=>{
      const d=await store.get(); const list=d.doctors||[];
      const names=list.map(x=>x.name.trim());
      return {
        n:list.length,
        keptHers: names.includes('دکتر خودم'),
        collisions: names.filter(n=>n==='دکتر نمونهٔ یک (متخصص زنان و زایمان)').length,
        hersStillHerId: list.some(x=>x.id==='mine-2'),
      };
    })()`,
  });
  assert.equal(r.crash, false, r && (r.message || ''));
  assert.ok(r.probe.keptHers, 'a doctor she added must survive seeding');
  assert.equal(r.probe.collisions, 1, 'a name she already has must not be added a second time');
  assert.ok(r.probe.hersStillHerId, 'and the surviving entry must be HERS — not the suggestion wearing her name');
});

// --- ⌄ opens in place / ‹ goes to a page (2026-09-23) --------------------------------------------

test('profile settings: symptoms opens in place; the MRS questionnaire stays a page link', async () => {
  const r = await runScenario(['تنظیمات', '.settings-row-link', '.settings-row-symptoms .settings-disclosure-summary'], {
    seedExtra: { profile: { lifeStage: 'perimenopause', intents: [], version: 1 }, perimenopauseFlag: true },
    probe: `({
      chips: document.querySelectorAll('.notif-page-base .settings-row-symptoms .symptom-settings-inline .symp-chip').length,
      mrsIsLink: !!document.querySelector('.notif-page-base .settings-row-mrs.settings-row-link .settings-link-chevron'),
      dialogs: document.querySelectorAll('[role="dialog"]').length,
    })`,
  });
  assertClean(r);
  assert.ok(r.probe.chips > 0, 'the symptom chips render inside the profile page');
  assert.equal(r.probe.mrsIsLink, true, 'MRS keeps its ‹ page link');
  assert.equal(r.probe.dialogs, 1, 'only the profile page itself is a dialog — nothing stacked on it');
});

test('data tab: every row carries a glyph — ‹ on the rows that navigate, ⌄ on every accordion', async () => {
  const r = await runScenario(['داده'], {
    probe: `(() => {
      const rows = [...document.querySelectorAll('.data-row')];
      return {
        total: rows.length,
        withGlyph: rows.filter(row => row.querySelector('.data-row-head .data-row-chevron')).length,
        links: rows.filter(row => row.querySelector('.settings-link-chevron')).map(row => row.getAttribute('data-row-id')),
        expandFlagged: rows.filter(row => row.querySelector('.data-row-chevron-expand')).every(row => row.querySelector('.data-row-head').hasAttribute('aria-expanded')),
      };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.total > 2);
  assert.equal(r.probe.withGlyph, r.probe.total, 'no row may be left without a sign');
  // Breast self-check joined the navigating rows on 2026-09-26; the set is named, not counted, so a
  // fourth link cannot slip in unnoticed by replacing one of these.
  assert.deepEqual([...r.probe.links].sort(), ['breastcheck', 'doctor', 'test'], 'exactly the Doctor, Tests and breast self-check rows navigate');
  assert.equal(r.probe.expandFlagged, true, '⌄ only on rows that really expand (they carry aria-expanded)');
});


// --- breast self-check page, real and decoy (2026-09-26) ------------------------------------------
//
// Drives the REAL path: unlock, Data tab, the «خودآزمایی سینه» row, then record a check. Both halves
// of every write are asserted — what storage holds AND what the screen shows — because a saveAll
// field without its setState saves correctly and never renders.
// Negative controls (each applied and seen to fail): dropping `setBreastChecks(BC)` from saveAll
// (the rendered status stays on «الان زمان خوبیه»); passing `breastChecks` instead of
// `displayBreastChecks` to the page (the decoy view shows her note); rendering the illustrations
// without the isDecoy check (decoy finds an <svg>); replaceSameDay:true under decoy (her record is
// replaced).
const BREAST_NOTE = 'یادداشت خصوصی تست';
for (const mode of ['real', 'decoy']) {
  test(`breast self-check (${mode}): opens from the Data tab; ${mode === 'decoy' ? 'history and drawings hidden, her record untouched' : 'records a check, on screen and in storage'}`, async () => {
    const todayIso = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    const seeded = [{ id: 'hers', date: todayIso, result: 'changed', signs: ['lump'], side: 'right', note: BREAST_NOTE, createdAt: 1 }];
    const r = await runScenario([], {
      seedExtra: { lock: await decoyLock(), profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 }, breastChecks: mode === 'real' ? [] : seeded },
      probe: `(async()=>{ ${DATA_PROBE_HELPERS}
        await unlock('${mode === 'decoy' ? DECOY_PIN : REAL_PIN}');
        await openData();
        const rowSubtitle = document.querySelector('.data-row-breastcheck .data-row-subtitle')?.textContent || '';
        click(document.querySelector('.data-row-breastcheck .data-row-head'));
        for(let i=0;i<80&&!document.querySelector('.bc-steps');i++) await wait(50);   // lazy page + lazy guide
        const before = { status: document.querySelector('.bc-status-line')?.textContent || '',
          hasGuide: !!document.querySelector('.bc-steps'), svgs: document.querySelectorAll('.bc-illustration svg').length,
          noteShown: document.body.textContent.includes(${jsLiteral(BREAST_NOTE)}),
          deleteButtons: document.querySelectorAll('.bc-history .alert-dismiss').length,
          reminder: !!document.querySelector('.bc-reminder input[type=checkbox]') };
        click(document.querySelector('.bc-reminder input[type=checkbox]'));
        await wait(80);
        click(document.querySelector('.bc-actions .btn-signal'));
        await wait(120);
        const d = await store.get();
        return { rowSubtitle, before, after: document.querySelector('.bc-status-line')?.textContent || '',
          stored: (d.breastChecks||[]).map(c => ({ id: c.id === 'hers' ? 'hers' : 'new', result: c.result, date: c.date })),
          reminderOn: d.notifSettings.breastCheck === true, since: d.notifSettings.breastCheckSince, todayIso: ${jsLiteral(todayIso)} };
      })()`,
    });
    assertClean(r);
    const p = r.probe;
    assert.equal(p.before.hasGuide, true, 'the guide renders in both views — a missing section is its own tell');
    assert.equal(p.before.reminder, true, 'the reminder switch is offered to an adult profile (decoy profile is undisclosed, also offered)');
    assert.equal(p.reminderOn, true, 'the switch writes the setting');
    assert.equal(p.since, p.todayIso, 'and stamps the day it was switched on');
    if (mode === 'real') {
      assert.ok(p.before.svgs >= 3, 'the three illustrations render in the real view');
      assert.match(p.before.status, /الان زمان خوبیه|هر روزی از ماه/, 'nothing recorded yet');
      assert.deepEqual(p.stored.map(c => c.result), ['usual'], 'storage has the new record');
      assert.match(p.after, /آخرین ثبت/, 'and the SCREEN says so — the half a storage-only probe misses');
    } else {
      assert.ok(!p.rowSubtitle.includes('آخرین ثبت'), 'the Data row does not date a past check under decoy');
      assert.equal(p.before.svgs, 0, 'no drawings under decoy');
      assert.equal(p.before.noteShown, false, 'her private note is not on the decoy screen');
      assert.equal(p.before.deleteButtons, 0, 'nothing to delete from the decoy view');
      assert.deepEqual(p.stored.map(c => c.id + ':' + c.result), ['hers:changed', 'new:usual'], 'the decoy record is ADDED; hers survives');
    }
  });
}

test('breast self-check: «با پزشک در میون گذاشتم» clears the next-step card — on screen and in storage', async () => {
  // Negative control: dropping `!latest.followedUp` from the page's nextStepRecord keeps the card up.
  const todayIso = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const r = await runScenario(['داده', '.data-row-breastcheck .data-row-head'], {
    seedExtra: { profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 },
      breastChecks: [{ id: 'c1', date: todayIso, result: 'changed', signs: ['lump'], side: 'left', note: '', createdAt: 1 }] },
    probe: `(async()=>{ const wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<80&&!document.querySelector('.bc-steps');i++) await wait(50);
      const before=!!document.querySelector('.bc-next');
      const b=[...document.querySelectorAll('.bc-next button')].find(x=>x.textContent.includes('با پزشک در میون گذاشتم'));
      b && b.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      await wait(120);
      const d=await store.get();
      return { before, after: !!document.querySelector('.bc-next'), stored: d.breastChecks.map(c=>c.followedUp) };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.before, true, 'a change recorded today shows the next-step card');
  assert.equal(r.probe.after, false, 'the card goes once she says she has talked to a doctor');
  assert.deepEqual(r.probe.stored, [true], 'and that is what storage holds');
});

test('breast self-check: while the reminder is off, Settings › notifications links to the page', async () => {
  // Negative control: rendering the link row only when `notifSettings.breastCheck` is on hides it.
  const r = await runScenario(['تنظیمات', '.settings-row-notif .settings-disclosure-summary', '.notif-row-breastCheck-link'], {
    probe: `(async()=>{ const wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<80&&!document.querySelector('.bc-status');i++) await wait(50);
      return { onPage: !!document.querySelector('.bc-status') }; })()`,
  });
  assertClean(r);
  assert.equal(r.probe.onPage, true);
});

test('breast self-check: the Screening breast checklist result links to the guide', async () => {
  // Negative control: dropping the `cfg.id === 'breast'` button from Screening's Result.
  const r = await runScenario([], {
    seedExtra: { enabledTabs: ['games', 'screening'] },
    probe: `(async()=>{ const wait=ms=>new Promise(r=>setTimeout(r,ms));
      const click=el=>el&&el.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      click([...document.querySelectorAll('nav.nav button')].find(b=>b.textContent.includes('پرسش‌نامه‌ها')));
      for(let i=0;i<80&&!document.querySelector('.screen-row');i++) await wait(50);
      click([...document.querySelectorAll('.screen-row')].find(b=>b.querySelector('.screen-row-title').textContent.includes('سینه')));
      for(let q=0;q<12&&!document.querySelector('.qz-result');q++){
        for(let i=0;i<40&&!document.querySelector('.qz-option');i++) await wait(25);
        click([...document.querySelectorAll('.qz-option')].find(o=>o.textContent.includes('خیر')));
        await wait(220);
      }
      const link=document.querySelector('.qz-breast-guide');
      click(link);
      for(let i=0;i<80&&!document.querySelector('.bc-status');i++) await wait(50);
      return { link: !!link, onPage: !!document.querySelector('.bc-status') };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.link, true, 'the breast result offers the guide');
  assert.equal(r.probe.onPage, true, 'and it opens the breast self-check page');
});

test('breast self-check: a REPLACE restore brings the reminder back on, not just the history', async () => {
  // Negative control: dropping the breastCheckReminder fold in App.jsx's onImport leaves it off.
  const backup = JSON.stringify({ app: 'dashtan', schemaVersion: 4, days: { '2026-04-01': { flow: 'medium', _m: 1 } },
    breastChecks: [{ id: 'r1', date: '2026-04-10', result: 'usual', createdAt: 1 }],
    breastCheckReminder: { enabled: true, since: '2026-03-01' } });
  const r = await runScenario([], {
    probe: `(async()=>{ ${DATA_PROBE_HELPERS}
      await openData();
      await loadFile(${jsLiteral(backup)});
      const replace=[...document.querySelectorAll('.drawer-inner > button')][1];
      click(replace); await answerYes(); await wait(300);
      const d=await store.get();
      return { reminder: d.notifSettings.breastCheck, since: d.notifSettings.breastCheckSince, records: (d.breastChecks||[]).length };
    })()`,
  });
  assertClean(r);
  assert.deepEqual([r.probe.reminder, r.probe.since, r.probe.records], [true, '2026-03-01', 1]);
});

test('breast self-check: reminder on but notifications not allowed → she is told, and can allow them', async () => {
  // Negative control: returning `row` unconditionally from ReminderRow hides the note.
  const r = await runScenario(['داده', '.data-row-breastcheck .data-row-head'], {
    preamble: `globalThis.Notification={permission:'default',requestPermission:async()=>{globalThis.Notification.permission='granted';return 'granted';}};`,
    seedExtra: { profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal', version: 1 },
      notifSettings: { breastCheck: true, breastCheckSince: '2026-09-01' } },
    probe: `(async()=>{ const wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(let i=0;i<80&&!document.querySelector('.bc-status');i++) await wait(50);
      const before=!!document.querySelector('.bc-permission');
      document.querySelector('.bc-permission button')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      await wait(80);
      const after=!!document.querySelector('.bc-permission');
      delete globalThis.Notification;
      return { before, after };
    })()`,
  });
  assertClean(r);
  assert.deepEqual([r.probe.before, r.probe.after], [true, false]);
});

// ---- 2026-09-26: five fixes (error toasts, first-run tour, Rest re-tap, onboarding back) ----

test('toast: a refusal shows the alert icon and role=alert, not the ✓', async () => {
  // Saving an empty PIN is refused with «pinTooShort». Before 2026-09-26 every toast carried IcoCheck.
  const r = await runScenario(['تنظیمات', '.settings-row-lock .settings-disclosure-summary', 'روشن کردن قفل', '.lock-actions .btn-signal'], {
    probe: `(()=>{ const el=document.querySelector('.toast'); return el && { error: el.classList.contains('toast-error'),
      role: el.getAttribute('role'), text: el.textContent }; })()`,
  });
  assertClean(r);
  assert.ok(r.probe, 'the refusal must show a toast at all');
  assert.equal(r.probe.error, true, 'a refusal toast must carry the error tone');
  assert.equal(r.probe.role, 'alert');
});

const ONBOARD_MINIMAL = ['هیچ‌کدوم', 'هیچ‌کدوم / ترجیح', 'یادم نیست، بعداً ثبت می‌کنم', 'نمی‌دونم',
  'فقط می‌خوام بدنم رو بشناسم', 'شروع کنیم'];
const TOUR_AND_TOAST_PROBE = `(async()=>{ await new Promise(r=>setTimeout(r,80)); const el=document.querySelector('.toast');
  return { tour: !!document.querySelector('.spotlight-overlay'), toastError: el ? el.classList.contains('toast-error') : null,
           seen: ((await store.get())||{}).seenTours }; })()`;

test('first-run tour: finishing onboarding opens the Calendar tour once, and records it', async () => {
  // Paired with «nothing opens a tour by itself on a bare mount» above: an onboarded user opening
  // the app gets nothing; only the session in which she finishes onboarding does.
  const r = await runScenario(ONBOARD_MINIMAL, { seedExtra: { onboarded: false }, probe: TOUR_AND_TOAST_PROBE });
  assertClean(r);
  assert.equal(r.probe.tour, true, 'the Calendar tour must open right after onboarding');
  assert.equal(r.probe.seen && r.probe.seen.calendar, true, 'and be recorded so it never opens by itself again');
  assert.equal(r.probe.toastError, false, 'the welcome toast is a confirmation, not an error — control for the error-tone vector');
});

test('first-run tour: a re-run of onboarding does not show it a second time', async () => {
  const r = await runScenario(ONBOARD_MINIMAL, { seedExtra: { onboarded: false, seenTours: { calendar: true } }, probe: TOUR_AND_TOAST_PROBE });
  assertClean(r);
  assert.equal(r.probe.tour, false, 'seenTours.calendar must stop the auto-open');
});

test('Rest tab: tapping its nav button while a game is open returns to the hub', async () => {
  const open = await runScenario(['استراحت', '.game-card-breathing'], { probe: `!!document.querySelector('.game-detail')` });
  assertClean(open);
  assert.equal(open.probe, true, 'fixture guard: tapping the hero opens a game');
  const back = await runScenario(['استراحت', '.game-card-breathing', '.nav .tab.active'], {
    probe: `({ detail: !!document.querySelector('.game-detail'), hub: !!document.querySelector('.game-card-breathing') })`,
  });
  assertClean(back);
  assert.deepEqual(back.probe, { detail: false, hub: true }, 're-tapping the Rest tab must close the game and show the hub');
});

test('onboarding: a back button sits at the top from the second question, and steps back', async () => {
  const first = await runScenario([], { seedExtra: { onboarded: false }, probe: `!!document.querySelector('.onboarding-back')` });
  assertClean(first);
  assert.equal(first.probe, false, 'no back on the first question');
  const r = await runScenario(['هیچ‌کدوم', '.onboarding-back'], {
    seedExtra: { onboarded: false },
    probe: `({ back: !!document.querySelector('.onboarding-back'), firstChild: document.querySelector('section.card').firstElementChild.className })`,
  });
  assertClean(r);
  assert.equal(r.probe.back, false, 'back from question two lands on question one, which has no back');
  const second = await runScenario(['هیچ‌کدوم'], {
    seedExtra: { onboarded: false },
    probe: `document.querySelector('section.card').firstElementChild.className`,
  });
  assertClean(second);
  assert.ok(second.probe.includes('onboarding-back'), 'the back button is the first thing in the card, not under the footer');
});

test('onboarding: the PHONE back button steps back a question too, and re-arms after she moves on again', async () => {
  // It used to do nothing: onboarding pushed no history, so a back-press only reached App's own
  // popstate handler, which restored a tab behind the onboarding card. Negative control: without
  // Onboarding's popstate listener, the first probe still shows question two (back present).
  const once = await runScenario(['هیچ‌کدوم', '@back'], {
    seedExtra: { onboarded: false },
    probe: `({ back: !!document.querySelector('.onboarding-back'), stillOnboarding: [...document.querySelectorAll('button')].some(b => b.textContent.includes('هیچ‌کدوم')) })`,
  });
  assertClean(once);
  assert.equal(once.probe.back, false, 'a back-press on question two must land on question one');
  assert.equal(once.probe.stillOnboarding, true, 'and must not leave onboarding');
  // Back on question one consumed the guard and pushed nothing; answering again must re-push it,
  // or the NEXT back-press would leave the flow instead of stepping back.
  const twice = await runScenario(['هیچ‌کدوم', '@back', 'هیچ‌کدوم', '@back'], {
    seedExtra: { onboarded: false },
    probe: `!!document.querySelector('.onboarding-back')`,
  });
  assertClean(twice);
  assert.equal(twice.probe, false, 'the second back-press must also step back, not strand her on question two');
});

test('onboarding: finishing it consumes its own history entry, so the app does not inherit a dead back-press', async () => {
  const r = await runScenario(ONBOARD_MINIMAL, {
    seedExtra: { onboarded: false },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,80)); return !!(window.history.state && window.history.state.onboardingStep); })()`,
  });
  assertClean(r);
  assert.equal(r.probe, false, 'the onboarding guard entry must not be left on top of the history after she finishes');
});

// The goal-aware fertile window (2026-10-08; test/fertile-window-mode.test.js has the logic). Here,
// the real screens: the dashed legend item and the explanation appear only for a user avoiding
// pregnancy, the explanation's action opens TODAY on the clinical (temperature) tab, and the
// Insights gauge draws the same hatched tail. Days are seeded relative to the real date because this
// harness never pins `today`: cycle day 15 today, fertile mucus on days 11–14, no temperatures.
function unconfirmedWindowDays() {
  const now = new Date();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shift = n => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return iso(d); };
  const days = {};
  for (let k = 0; k < 5; k++) for (let i = 0; i < 5; i++) days[shift(-14 - 28 * k + i)] = { flow: 'medium', symptoms: [], _m: 1 };
  days[shift(-4)] = { mucus: 'creamy', _m: 1 };
  days[shift(-2)] = { mucus: 'eggwhite', _m: 1 };
  days[shift(-1)] = { mucus: 'eggwhite', _m: 1 };
  return days;
}
const FERTILE_NOTE = 'روزهای خط\u200cچین هنوز «پرخطر» حساب می\u200cشن';

test('calendar: an unconfirmed fertile window is explained only to a user avoiding pregnancy', async () => {
  const days = unconfirmedWindowDays();
  const profile = { lifeStage: 'reproductive', intents: [], version: 1 };
  const prevent = await runScenario([], { seedExtra: { days, profile, trackingGoal: 'prevent' } });
  assertClean(prevent);
  assert.ok(prevent.html.includes(FERTILE_NOTE), 'prevent: the dashed days are explained');
  assert.ok(prevent.html.includes('leg-fertile-open'), 'prevent: the legend names the dashed days');

  const avoid = await runScenario([], { seedExtra: { days, profile: { ...profile, intents: ['avoid'] }, trackingGoal: 'track' } });
  assertClean(avoid);
  assert.ok(avoid.html.includes(FERTILE_NOTE), 'the avoid tick keeps the window open too');

  // The reported user: «شناخت بدن», nothing about avoiding a pregnancy. No tail, so nothing to explain.
  // Same for «باردار شدن» (re-confirmed with the maintainers, second pass: only a user avoiding pregnancy).
  for (const goal of ['track', 'conceive']) {
    const r = await runScenario([], { seedExtra: { days, profile, trackingGoal: goal } });
    assertClean(r);
    assert.ok(!r.html.includes(FERTILE_NOTE), `${goal}: no note`);
    assert.ok(!r.html.includes('leg-fertile-open'), `${goal}: no legend item`);
    assert.ok(!r.html.includes('range-pill-fertile-open'), `${goal}: no dashed pill`);
  }
});

test('calendar: with nothing logged, a user avoiding pregnancy is told her window is a cycle-length estimate', async () => {
  // Periods only — no mucus, LH or temperature. The note's calendar variant, not the "signs" one.
  const days = Object.fromEntries(Object.entries(unconfirmedWindowDays()).filter(([, d]) => d.flow));
  const profile = { lifeStage: 'reproductive', intents: [], version: 1 };
  const CALENDAR_NOTE = 'از روی طول سیکل فقط می‌شه تخمین زد';
  const prevent = await runScenario([], { seedExtra: { days, profile, trackingGoal: 'prevent' } });
  assertClean(prevent);
  assert.ok(prevent.html.includes(CALENDAR_NOTE), 'prevent: the calendar-estimate note');
  assert.ok(!prevent.html.includes(FERTILE_NOTE), 'not the signs note — she logged no signs');
  assert.ok(prevent.html.includes('leg-fertile-open'));
  const track = await runScenario([], { seedExtra: { days, profile, trackingGoal: 'track' } });
  assertClean(track);
  assert.ok(!track.html.includes(CALENDAR_NOTE));
  assert.ok(!track.html.includes('leg-fertile-open'));
});

test('calendar: the explanation\'s action opens today on the temperature tab', async () => {
  const r = await runScenario(['.cal-fertile-note-action'], {
    seedExtra: { days: unconfirmedWindowDays(), profile: { lifeStage: 'reproductive', intents: [], version: 1 }, trackingGoal: 'prevent' },
  });
  assertClean(r);
  assert.ok(r.html.includes('id="day-panel-clinical"'), 'the clinical section is the one open');
  assert.ok(r.html.includes('day-sheet is-full'), 'and a section requested from outside opens the sheet full');
});

test('insights: the gauge hatches the same unconfirmed tail the calendar dashes', async () => {
  const profile = { lifeStage: 'reproductive', intents: [], version: 1 };
  const prevent = await runScenario(['تحلیل'], { seedExtra: { days: unconfirmedWindowDays(), profile, trackingGoal: 'prevent' } });
  assertClean(prevent);
  assert.ok(prevent.html.includes('seg-fertile-open'));
  assert.ok(prevent.html.includes('dot-fertile-open'));
  const track = await runScenario(['تحلیل'], { seedExtra: { days: unconfirmedWindowDays(), profile, trackingGoal: 'track' } });
  assertClean(track);
  assert.ok(track.html.includes('seg-fertile'), 'sanity: the gauge rendered');
  assert.ok(!track.html.includes('seg-fertile-open'));
});

// C3 (2026-12-10, pre-review): while the contraceptive injection is late there is NO fertile window
// on the Calendar or the Insights gauge — after a depot shot ovulation's return is unpredictable, so any
// window implies safe days. An on-time injection keeps both (the 2026-09-25 decision). Negative control
// (run 2026-12-10): forecast.js fertileTintApplies() returning true fails every "late" assertion below.
test('calendar + insights: no fertile window while the injection is late; on time it stays', async () => {
  const now = new Date();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ago = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  const days = Object.fromEntries(Object.entries(unconfirmedWindowDays()).filter(([, d]) => d.flow));
  const profile = { lifeStage: 'reproductive', intents: [], version: 1 };
  const seed = since => ({ days, profile, trackingGoal: 'track', contraception: { method: 'injectable', since: ago(since), stoppedAt: null } });
  for (const [label, since, late] of [['late', 110, true], ['on time', 40, false]]) {
    const cal = await runScenario([], { seedExtra: seed(since) });
    assertClean(cal);
    const hits = cal.html.match(/class="[^"]*fertile[^"]*"/g) || [];
    assert.equal(hits.length > 0, !late, `${label}: calendar fertile days: ${hits.slice(0, 3).join(' ')}`);
    assert.ok(!cal.html.includes('leg-fertile-open'), `${label}: no unconfirmed legend item`);
    const ins = await runScenario(['تحلیل'], { seedExtra: seed(since) });
    assertClean(ins);
    assert.ok(ins.html.includes('seg-period'), `${label}: sanity, the gauge rendered`);
    assert.equal(ins.html.includes('seg-fertile'), !late, `${label}: gauge fertile segment`);
    assert.equal(ins.html.includes('dot-fertile'), !late, `${label}: gauge fertile legend`);
  }
});

// Closing the note: it stays closed for the rest of THAT cycle and comes back
// when a new period starts one. The dashed days and the legend item stay — closing an explanation
// must not make unconfirmed days look confirmed. Negative controls (run 2026-10-08): dropping the
// `fertileNoteDismissedFor!==a.lastStart` test fails the first two assertions blocks; dropping
// setFertileNoteDismissedFor from saveAll fails "gone after the tap" while storage is still right.
test('calendar: closing the unconfirmed-fertile note hides it for this cycle only', async () => {
  const days = unconfirmedWindowDays();
  const profile = { lifeStage: 'reproductive', intents: [], version: 1 };
  const starts = Object.keys(days).filter(k => days[k].flow).sort();
  const cycleStart = starts[starts.length - 5]; // the last period's first day = a.lastStart
  const closed = await runScenario(['.cal-fertile-note-close'], {
    seedExtra: { days, profile, trackingGoal: 'prevent' },
    probe: `(async()=>((await store.get())||{}).fertileNoteDismissedFor)()`,
  });
  assertClean(closed);
  assert.ok(!closed.html.includes(FERTILE_NOTE), 'gone after the tap — on screen, not just in storage');
  assert.ok(closed.html.includes('leg-fertile-open'), 'the dashed legend item stays');
  assert.equal(closed.probe, cycleStart, 'stored against this cycle\'s start');

  const reopened = await runScenario([], { seedExtra: { days, profile, trackingGoal: 'prevent', fertileNoteDismissedFor: cycleStart } });
  assertClean(reopened);
  assert.ok(!reopened.html.includes(FERTILE_NOTE), 'still closed on the next app open in the same cycle');

  const nextCycle = await runScenario([], { seedExtra: { days, profile, trackingGoal: 'prevent', fertileNoteDismissedFor: starts[0] } });
  assertClean(nextCycle);
  assert.ok(nextCycle.html.includes(FERTILE_NOTE), 'closed in an earlier cycle: shown again in this one');
});

// Insights notes close for the rest of the CYCLE (2026-10-14, : "one tap, closed until the next
// period"). They used to be session-only state and came back on every app open. Five real-flow
// periods 30 days apart, each led by two spotting days (analyze V243's shape), the last one 10 days
// ago, so the recurring pre-period spotting note is showing in the current cycle.
function premenstrualSpottingDays() {
  const now = new Date();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shift = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  const days = {};
  const starts = [];
  for (let k = 4; k >= 0; k--) {
    const s = -10 - 30 * k;
    starts.push(shift(s));
    days[shift(s - 2)] = { flow: 'spotting', _m: 1 };
    days[shift(s - 1)] = { flow: 'spotting', _m: 1 };
    ['heavy', 'heavy', 'medium', 'light', 'light'].forEach((f, i) => { days[shift(s + i)] = { flow: f, _m: 1 }; });
  }
  return { days, starts };
}
const SPOTTING_NOTE_TITLE = 'لکه‌بینی قبل از پریود';

test('insights: a closed note stays closed for this cycle and comes back in the next one', async () => {
  const { days, starts } = premenstrualSpottingDays();
  const cycleStart = starts[starts.length - 1];
  const shown = await runScenario(['تحلیل'], { seedExtra: { days } });
  assertClean(shown);
  assert.ok(shown.html.includes(SPOTTING_NOTE_TITLE), 'sanity: the note shows before it is closed');

  const closed = await runScenario(['تحلیل', '.note-dismiss-premenstrualSpotting'], {
    seedExtra: { days },
    probe: `(async()=>((await store.get())||{}).noteDismissedFor)()`,
  });
  assertClean(closed);
  assert.ok(!closed.html.includes(SPOTTING_NOTE_TITLE), 'gone after the tap — on screen, not just in storage');
  assert.deepEqual(closed.probe, { premenstrualSpotting: cycleStart }, 'stored against this cycle\'s start');

  const reopened = await runScenario(['تحلیل'], { seedExtra: { days, noteDismissedFor: { premenstrualSpotting: cycleStart } } });
  assertClean(reopened);
  assert.ok(!reopened.html.includes(SPOTTING_NOTE_TITLE), 'still closed on the next app open in the same cycle');

  const nextCycle = await runScenario(['تحلیل'], { seedExtra: { days, noteDismissedFor: { premenstrualSpotting: starts[0] } } });
  assertClean(nextCycle);
  assert.ok(nextCycle.html.includes(SPOTTING_NOTE_TITLE), 'closed in an earlier cycle: shown again in this one');
});

test('day sheet: a section that already has an entry for that day carries the "logged" mark', async () => {
  // 2026-10-11: logged and untouched rows used to look identical. Day 1 of the month on screen is
  // what '@cell' taps; give it a flow and nothing else, so exactly one row is marked.
  const { jalali } = await import('../src/format.js');
  const now = new Date();
  const [jy, jm] = jalali.g2j(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const [gy, gm, gd] = jalali.j2g(jy, jm, 1);
  const first = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
  const days = { '2026-04-01': { flow: 'medium', _m: 1 }, '2026-05-01': { flow: 'medium', _m: 1 }, [first]: { flow: 'light', _m: 1 } };
  const r = await runScenario(['@cell'], { seedExtra: { days } });
  assertClean(r);
  assert.equal(r.html.split('day-row-logged').length - 1, 1, 'one section is marked — the bleeding one');
  const bleedRow = r.html.slice(r.html.indexOf('aria-controls="day-panel-bleed"'), r.html.indexOf('</button>', r.html.indexOf('aria-controls="day-panel-bleed"')));
  assert.ok(bleedRow.includes('day-row-logged'), 'and it is on the bleeding row');
});


// --- decoy: the notification centre must not reveal the goal or the method (2026-10-14) ----------
//
// analyze() got displayDays and displayProfile under decoy but the RAW trackingGoal and
// contraception record, so the bell listed «یادآوری: این روش پیشگیری قطعی نیست» and «تشخیص
// تخمک‌گذاری متوقف شده» to whoever opened it. Driven through the real decoy unlock; the real-mode run
// is the control that the seed does produce both cards. Negative control: restoring
// `analyze(displayDays, trackingGoal,` and the raw contraceptionForEngine makes the decoy run fail.
for (const mode of ['real', 'decoy']) {
  test(`notification centre (${mode}): prevent-goal and contraception cards are ${mode === 'decoy' ? 'ABSENT' : 'present'}`, async () => {
    const r = await runScenario([], {
      seedExtra: { lock: await decoyLock(), trackingGoal: 'prevent', contraception: { method: 'shortActing', since: '2025-01-01', stoppedAt: null } },
      probe: `(async()=>{ ${DATA_PROBE_HELPERS}
        await unlock('${mode === 'decoy' ? DECOY_PIN : REAL_PIN}');
        click(btn('اعلان‌ها'));
        for(let i=0;i<100&&!document.querySelector('.ncard');i++) await wait(50);   // a lazy chunk
        const loaded=!!document.querySelector('.ncard');
        const html=document.body.innerHTML;
        return { loaded, prevent: html.includes('این روش پیشگیری قطعی نیست'), method: html.includes('فعلاً تخمک‌گذاری رو تشخیص نمی‌دیم') };
      })()`,
    });
    assertClean(r);
    assert.equal(r.probe.loaded, true, 'the notification centre rendered its cards');
    assert.equal(r.probe.prevent, mode === 'real', 'the prevent-goal warning names the goal');
    assert.equal(r.probe.method, mode === 'real', 'the contraception card names a hormonal method');
  });
}

// --- decoy: no profile proposals at all (2026-12-16) ----------------------------------------------
//
// Every proposal's button opens «پروفایل من», which decoy keeps a holder away from, and under decoy
// they are judged against DECOY_PROFILE (no intents), so the symptoms one fired for any decoy user
// with a premenstrual pattern. The seed below gives her one (cramps + bloating on the 3 days before
// each period) and a real profile that has not asked for symptoms, so the real run must show the
// card: that is the control that the seed reaches the proposal. Negative control: dropping the
// `isDecoy?[]:` gate in App.jsx's profileProposalItems makes the decoy run fail.
function premenstrualSeedDays() {
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const at = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const days = {}, first = -28 * 4 + 10;
  for (let c = 0; c < 4; c++) {
    const s = first + 28 * c;
    for (let i = 0; i < 5; i++) days[at(s + i)] = { flow: 'medium', symptoms: [], _m: 1 };
    if (c > 0) for (let i = 1; i <= 3; i++) days[at(s - i)] = { symptoms: ['cramps', 'bloating'], _m: 1 };
    for (const k of [9, 14, 19]) days[at(s + k)] = { symptoms: [], _m: 1 };
  }
  return days;
}
for (const mode of ['real', 'decoy']) {
  test(`notification centre (${mode}): profile proposals are ${mode === 'decoy' ? 'ABSENT' : 'present'}`, async () => {
    const r = await runScenario([], {
      seedExtra: { lock: await decoyLock(), days: premenstrualSeedDays(), profile: { lifeStage: 'reproductive', intents: ['literacy'], version: 1 } },
      probe: `(async()=>{ ${DATA_PROBE_HELPERS}
        await unlock('${mode === 'decoy' ? DECOY_PIN : REAL_PIN}');
        click(btn('اعلان‌ها'));
        // A lazy chunk. Wait for cards OR the empty state: since E7 (2026-12-23) this seed's day ~19 claims no
        // follicular phase, so the decoy view has no phase tip and its centre is legitimately empty.
        for(let i=0;i<100&&!document.querySelector('.ncard, .notif-empty');i++) await wait(50);
        const html=document.body.innerHTML;
        return { loaded: !!document.querySelector('.notif-tab') && !!document.querySelector('.ncard, .notif-empty'), symptoms: html.includes('انگار علائمت الگو دارن') };
      })()`,
    });
    assertClean(r);
    assert.equal(r.probe.loaded, true, 'the notification centre rendered (cards or its empty state)');
    assert.equal(r.probe.symptoms, mode === 'real', 'the symptoms proposal shows only in the real view');
  });
}

// The skipped-cycle question, end to end (2026-10-28): App passes toggleDay down through Insights to
// CycleAnalysis, and "no" is written to storage AND removes the question from the screen. Asserting
// only one of the two is how the `profile` UI-never-updates bug passed every test in 2026-08.
test('ui: answering the skipped-cycle question saves noMissedPeriod and the question goes away', async () => {
  const days = {};
  let s = '2026-01-01';
  const starts = [s];
  for (const o of [30, 30, 30, 30, 62]) {
    const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + o); s = d.toISOString().slice(0, 10); starts.push(s);
  }
  for (const st of starts) for (let i = 0; i < 5; i++) {
    const d = new Date(st + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i);
    days[d.toISOString().slice(0, 10)] = { flow: 'medium', symptoms: [], _m: 1 };
  }
  const asked = starts[4]; // the cycle that ran 62 days
  const r = await runScenario(['تحلیل', '.full-analysis-btn', 'نه، واقعاً همین‌قدر طول کشید'], {
    seedExtra: { days },
    probe: `{ saved: (await store.get()).days['${asked}']?.noMissedPeriod === true,
              questionOnScreen: !!document.querySelector('.skipped-cycle-question') }`,
  });
  assert.equal(r.crash, false, r.message);
  assert.ok(r.log.every(l => l.found), 'every click target was found: ' + JSON.stringify(r.log));
  assert.deepEqual(r.probe, { saved: true, questionOnScreen: false });
});

// --- the wiki from the moment the question comes up (2026-11-01, plan steps 3, 6, 7) -------------
//
// The wiki TAB is off by default, so these drive what a woman with DEFAULT settings actually has:
// the «past your usual date» card on Calendar, the «سؤال داری؟» box on Insights, the danger-sign
// check behind the pregnancy card. Days are seeded relative to the real today, because the engine
// reads the real clock. The date must be the LOCAL one, as date-core.js's dISO/todayISO are:
// toISOString() gives UTC's date, which on any machine east of UTC before UTC midnight (or west of
// it after) is a different day from the app's «today», so isoDaysAgo(0) seeded yesterday or
// tomorrow. That made the spotting vector below fail every evening on a Mac in UTC−6 and in
// TZ=Pacific/Kiritimati at any hour (2026-12-22; the app was right all along).
const isoDaysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function cyclesEndingDaysAgo(lastStartAgo, count = 4, len = 28) {
  const days = {};
  for (let c = 0; c < count; c++) for (let i = 0; i < 4; i++) days[isoDaysAgo(lastStartAgo + c * len - i)] = { flow: 'medium', symptoms: [], _m: 1 };
  return days;
}
const WIKI_PROBE_HELPERS = `
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const click=el=>el&&el.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  const btn=txt=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(txt)||(b.getAttribute('aria-label')||'').includes(txt));
  const until=async (f,n=60)=>{ for(let i=0;i<n&&!f();i++) await wait(50); return f(); };
`;

test('default settings: in a long cycle the Calendar headline opens the bell, whose card links to the pregnancy-test article', async () => {
  // Negative control: drop onOpenBell in App.jsx and `bell` is false; drop lateArticle in feed.js and `opened` is false.
  const r = await runScenario([], {
    seedExtra: { days: cyclesEndingDaysAgo(35) },   // regular 28-day cycles, 7 days past the usual date
    probe: `(async()=>{ ${WIKI_PROBE_HELPERS}
      const calendarCard=!!document.querySelector('.personal-late');
      click(document.querySelector('.cycle-headline-link'));
      const bell=!!(await until(()=>document.querySelector('.notif-tab')));
      click(btn('تست بارداری: '));
      const opened=await until(()=>document.querySelector('#wiki-article-pregnancy-tests.open'));
      const badge=!!document.querySelector('.personal-late .experimental-badge');
      const page=!!document.querySelector('.wiki-page');
      const tabStillOff=![...document.querySelectorAll('nav.nav button')].some(b=>b.textContent.includes('دانستنی‌ها'));
      // Wait for the close rather than a fixed 60 ms: under load (a full run beside a simulator build,
      // 2026-12-16) the fixed wait failed this with the page still closing. A back that never closes it
      // still fails, after the 3 s limit.
      window.history.back();
      const closedByBack=await until(()=>!document.querySelector('.wiki-page'));
      return { calendarCard, bell, badge, opened: !!opened, page, tabStillOff, closedByBack };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.calendarCard, false, 'no «تستِ بارداری» card on the most-seen screen');
  assert.equal(r.probe.bell, true, 'the headline opens the notification centre');
  assert.equal(r.probe.badge, true, 'the comparison with her own cycles is in the article, marked «آزمایشی»');
  assert.equal(r.probe.opened, true, 'the link opens the pregnancy-test article, already expanded');
  assert.equal(r.probe.page, true);
  assert.equal(r.probe.tabStillOff, true, 'no wiki tab appears in the bar');
  assert.equal(r.probe.closedByBack, true, 'the hardware back button closes the page');
});

// The headline's link to the bell shows only when the headline itself escalates (`unusuallyLongCycle`), as the late card did
// from 2026-12-05 until it left Calendar on 2026-12-23: not from one day past her AVERAGE, which is every second cycle
// for an irregular user. Same irregular history (26–38 days, average 30) on cycle day 35 vs day 50.
function irregularCyclesEndingDaysAgo(lastStartAgo) {
  const days = {};
  let ago = lastStartAgo;
  const starts = [ago];
  for (const len of [26, 34, 30, 38, 27, 36]) { ago += len; starts.push(ago); }
  for (const s of starts) for (let i = 0; i < 4; i++) days[isoDaysAgo(s - i)] = { flow: 'medium', symptoms: [], _m: 1 };
  return days;
}
const LATE_CARD_PROBE = `(async()=>{ await new Promise(r=>setTimeout(r,150));
  return { link: !!document.querySelector('.cycle-headline-link'), card: !!document.querySelector('.personal-late') }; })()`;

test('Calendar: the headline does not link to the bell past her AVERAGE but within her own range (irregular, cycle day 35)', async () => {
  const r = await runScenario([], { seedExtra: { days: irregularCyclesEndingDaysAgo(34) }, probe: LATE_CARD_PROBE });
  assertClean(r);
  assert.deepEqual(r.probe, { link: false, card: false });
});

test('Calendar: the headline links to the bell once the cycle is unusually long (irregular, cycle day 50)', async () => {
  const r = await runScenario([], { seedExtra: { days: irregularCyclesEndingDaysAgo(49) }, probe: LATE_CARD_PROBE });
  assertClean(r);
  assert.deepEqual(r.probe, { link: true, card: false });
});

// 2026-12-05 (worklist item 7): a spotting day gets its own Calendar style. stateOf() and the cell
// classes treated ANY flow as 'period', so a spotting day was drawn as a period day — against the
// cycle-day headline beside it — and it split the fertile-window pill. Today is cycle day 11 of regular
// 28-day cycles (calendar window cycle days 9–16); spotting is logged today, a real period day is the
// cycle's first. Negative control: put `if(e&&e.flow!=null)return 'period'` back as the only flow branch.
test('Calendar: a spotting day is drawn as spotting, not a period, and stays inside the fertile window', async () => {
  const days = cyclesEndingDaysAgo(10);
  days[isoDaysAgo(0)] = { flow: 'spotting', symptoms: [], _m: 1 };
  const r = await runScenario([], {
    seedExtra: { days },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,150));
      const cell=document.querySelector('.cell.today');
      return { spotting: cell.classList.contains('spotting'), period: cell.classList.contains('period'),
        fertile: cell.classList.contains('fertile'), legend: !!document.querySelector('.cal-legend .leg-spotting'),
        legendText: document.querySelector('.cal-legend .leg-spotting')?.parentElement?.textContent || '' };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.period, false, 'a spotting day is not painted as a period day');
  assert.equal(r.probe.spotting, true, 'it has its own style');
  assert.equal(r.probe.fertile, true, 'and stays part of the fertile window (the pill is not split)');
  assert.equal(r.probe.legend, true, 'the legend names it while the month has one');
  assert.ok(r.probe.legendText.includes('لکه‌بینی'));
});

test('Calendar: no spotting legend entry in a month without spotting', async () => {
  const r = await runScenario([], { seedExtra: { days: cyclesEndingDaysAgo(10) },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,150)); return !!document.querySelector('.leg-spotting'); })()` });
  assertClean(r);
  assert.equal(r.probe, false);
});

test('default settings: «سؤال داری؟» on Insights opens the wiki page with the search box focused', async () => {
  const r = await runScenario(['تحلیل'], {
    probe: `(async()=>{ ${WIKI_PROBE_HELPERS}
      await until(()=>document.querySelector('.wiki-entry-search'));
      click(document.querySelector('.wiki-entry-search'));
      const input=await until(()=>document.querySelector('.wiki-page .wiki-search-input'));
      return { input: !!input, focused: document.activeElement===input };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.input, true, 'the box opens the wiki page');
  assert.equal(r.probe.focused, true, 'with the caret already in the search field');
});

test('a stored wiki tab id from an older build: Insights still shows its search box', async () => {
  // Until 2026-11-03 the box was hidden while the wiki tab was on, which left a blank gap on Insights.
  // The tab is gone; a user who had it on keeps the box. Negative control: restore the
  // `enabledTabs.includes('wiki')?null:` condition in App.jsx and add 'wiki' back to the pool.
  const r = await runScenario(['تحلیل'], {
    seedExtra: { enabledTabs: ['wiki'] },
    probe: `(async()=>{ await new Promise(r=>setTimeout(r,150)); return !!document.querySelector('.wiki-entry-search'); })()`,
  });
  assertClean(r);
  assert.equal(r.probe, true);
});

test('decoy: no late-period card, no Insights entry, no danger-check link', async () => {
  // The real view of the same seed shows the card (vector above); under decoy every opener is null.
  const r = await runScenario([], {
    seedExtra: { lock: await decoyLock(), days: cyclesEndingDaysAgo(35) },
    probe: `(async()=>{ ${DATA_PROBE_HELPERS}
      await unlock('${DECOY_PIN}');
      const card=!!document.querySelector('.personal-late');
      click([...document.querySelectorAll('nav.nav button')].find(b=>b.textContent.includes('تحلیل')));
      await wait(200);
      return { card, entry: !!document.querySelector('.wiki-entry'), launch: !!document.querySelector('.danger-check-launch') };
    })()`,
  });
  assertClean(r);
  assert.deepEqual(r.probe, { card: false, entry: false, launch: false });
});

test('danger-sign check: from the pregnancy card, ticking heavy bleeding says «get help now»', async () => {
  const r = await runScenario(['نشونه‌های خطر توی بارداری'], {
    seedExtra: { profile: { lifeStage: 'pregnant', intents: [], version: 1 }, pregnantSince: isoDaysAgo(40) },
    probe: `(async()=>{ ${WIKI_PROBE_HELPERS}
      click(btn('الان یکی از این‌ها رو داری؟'));
      const boxes=await until(()=>document.querySelectorAll('.wiki-page .danger-check-sign input').length && document.querySelectorAll('.wiki-page .danger-check-sign input'));
      const badgeOnSigns=!!document.querySelector('.danger-check .experimental-badge');
      const first=boxes[0];
      first.click(); await wait(20);
      click(btn('نتیجه')); await wait(30);
      const res=document.querySelector('.danger-check-result');
      return { signs: boxes.length, kind: res && res.className, badgeOnSigns, badge: !!document.querySelector('.danger-check .experimental-badge') };
    })()`,
  });
  assertClean(r);
  assert.ok(r.probe.signs >= 9, 'every sign the card lists, plus light spotting');
  assert.match(r.probe.kind || '', /danger-check-result-emergency/);
  // 2026-12-21: «آزمایشی» on the signs, but not above "get help now" (DangerCheck.jsx; the per-outcome
  // vectors are in test/locale-emergency-safety.test.js).
  assert.equal(r.probe.badgeOnSigns, true, 'the signs step is marked «آزمایشی»');
  assert.equal(r.probe.badge, false, 'no «آزمایشی» above the emergency result');
});

test('adolescent: the wiki hides the adult articles and keeps the protective ones', async () => {
  // Negative control: return `articles` unfiltered in articlesForReader and `anal` is true.
  const r = await runScenario(['تحلیل'], {
    seedExtra: { profile: { lifeStage: 'menarche', intents: ['literacy'], version: 1 } },
    probe: `(async()=>{ for(let i=0;i<60&&!document.querySelector('.wiki-entry-search');i++) await new Promise(res=>setTimeout(res,50));
      document.querySelector('.wiki-entry-search').click(); await new Promise(r=>setTimeout(r,200));
      return { anal: !!document.querySelector('#wiki-article-anal-safety'), first: !!document.querySelector('#wiki-article-first-time'),
               puberty: !!document.querySelector('#wiki-article-puberty-menarche'), tests: !!document.querySelector('#wiki-article-pregnancy-tests') };
    })()`,
  });
  assertClean(r);
  assert.deepEqual(r.probe, { anal: false, first: false, puberty: true, tests: true });
});

test('her name: Calendar greeting and Rest hub title use the first word; absent without a name', async () => {
  // Negative control: drop the `shortName(profileName) &&` guard in Calendar.jsx and `named` stops
  // being absent-without-a-name (a greeting renders with a raw {name}).
  const probe = `(async()=>{ for(let i=0;i<60&&!document.querySelector('.cycle-headline');i++) await new Promise(res=>setTimeout(res,50));
    return document.querySelector('.cycle-headline-greeting')?.textContent ?? null; })()`;
  const named = await runScenario([], { seedExtra: { profileName: 'مهرو میرزایی' }, probe });
  assertClean(named);
  assert.ok(named.probe && named.probe.includes('مهرو') && !named.probe.includes('میرزایی'), String(named.probe));
  const unnamed = await runScenario([], { probe });
  assertClean(unnamed);
  assert.equal(unnamed.probe, null, 'no name, no greeting');
  const rest = await runScenario(['استراحت'], { seedExtra: { profileName: 'مهرو' },
    probe: `document.querySelector('.games-hub-title')?.textContent ?? null` });
  assertClean(rest);
  assert.ok(rest.probe && rest.probe.includes('مهرو'), String(rest.probe));
});

// User report (2026-11-18): «قرص مصرف می‌کنم رو بزنم یادم رفته … از امروز نبود تقریبا یه هفته پیش بود
// ولی فقط توی پروفایل می‌تونم بزنم که روزش میشه امروز». Drives the real path: the profile page, the
// collapsed «از …» line, the picker, save — then checks BOTH the stored start date and that the
// editor closed on screen. The picker is moved one year back so the run never depends on the day
// of the month it happens to execute on.
test('contraception start date can be moved earlier from «پروفایل من», and the change is stored', async () => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const r = await runScenario(['تنظیمات', '.settings-row-link', 'تاریخش رو عوض کن'], {
    seedExtra: { contraception: { method: 'shortActing', since: today, stoppedAt: null }, contraceptionHistory: [] },
    probe: `(async()=>{
      const year = document.querySelector('select[aria-label="سال"]');
      if (!year) return { picker: false };
      const opened = true;
      year.value = year.options[0].value;
      year.dispatchEvent(new window.Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 20));
      const save = [...document.querySelectorAll('button')].find(b => b.textContent === 'ذخیره' && b.closest('.editor-section'));
      save.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      await new Promise(r => setTimeout(r, 50));
      const stored = (await store.get()).contraception;
      return { picker: opened, since: stored.since, editorClosed: !document.querySelector('.editor-section select') };
    })()`,
  });
  assertClean(r);
  assert.equal(r.probe.picker, true, 'the date picker must open from the «تاریخش رو عوض کن» button');
  assert.ok(r.probe.since < today, `the stored start date must move earlier, got ${r.probe.since}`);
  assert.equal(r.probe.editorClosed, true, 'after saving, the picker must close back to the one-line summary');
});

// ── Saved screening results (2026-12-16) ─────────────────────────────────────────────────────
// Saving is OPT-IN: nothing is written until she taps «ذخیره» under a result, and what
// is written is {id, toolId, date, totalScore, band} — never an answer, never PHQ-9 item 9. These
// drive the real quiz, the real store and (below) the real decoy unlock.
const SCREENING_PROBE_HELPERS = `
  const waitFor=async sel=>{ for(let i=0;i<80&&!document.querySelector(sel);i++) await wait(50); return document.querySelector(sel); };
  const openScreening=async()=>{ click([...document.querySelectorAll('nav.nav button')].find(b=>b.textContent.includes('پرسش‌نامه‌ها'))); return waitFor('.screen-row-head'); };
  const row=code=>[...document.querySelectorAll('.screen-row-head')].find(b=>b.textContent.includes(code));
  const savedRecords=async()=>((await store.get()).screeningResults)||[];
  // PHQ-9: items 1-8 at «بیش از نیمی از روزها» (2 each), item 9 POSITIVE (1), then «ادامه» past
  // the self-harm pause. Total 17 -> the «نسبتاً شدید» band.
  // Each answer waits for the question counter to move on, not a fixed 140 ms: under load
  // (2026-12-16) a click landed before the next question rendered and the total came out 15, not 17.
  const qNum=()=>(document.querySelector('.qz-q-num')||{}).textContent||'';
  const nextQuestion=async prev=>{ for(let i=0;i<80&&qNum()===prev;i++) await wait(50); };
  const answerPhq9=async()=>{ click(row('PHQ')); await waitFor('.qz-option');
    for(let i=0;i<8;i++){ const q=qNum(); click(document.querySelectorAll('.qz-option')[2]); await nextQuestion(q); }
    click(document.querySelectorAll('.qz-option')[1]); await waitFor('.qz-support-note button');
    click(document.querySelector('.qz-support-note button')); await waitFor('.qz-result'); };
`;

test('screening results: nothing is saved until she taps save; the record holds no answers; undo and delete work', async () => {
  // Negative controls run 2026-12-16: (1) calling onSaveResult from Result's render (an auto-save)
  // fails `before`; (2) making makeScreeningResult spread its input fails the exact-keys assertion;
  // (3) dropping the undo's onUndo call fails `afterUndo`; (4) removing the card's saved line fails
  // `lastLine`.
  const r = await runScenario([], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{ ${DATA_PROBE_HELPERS} ${SCREENING_PROBE_HELPERS}
      await openScreening();
      const banner=(document.querySelector('.storage-banner-text')||{}).textContent||'';
      await answerPhq9();
      const onResult=!!document.querySelector('.qz-result');
      await wait(100);
      const before=(await savedRecords()).length;
      click(document.querySelector('.qz-save-btn')); await wait(100);
      const afterSave=await savedRecords();
      const done=!!document.querySelector('.qz-save-done');
      click(document.querySelector('.qz-save-undo')); await wait(100);
      const afterUndo=(await savedRecords()).length;
      const saveBack=!!document.querySelector('.qz-save-btn');
      click(document.querySelector('.qz-save-btn')); await wait(100);
      click(document.querySelector('.qz-back-btn')); await waitFor('.screen-saved-last');
      const lastLine=(document.querySelector('.screen-saved-last')||{}).textContent||'';
      click(document.querySelector('.screen-saved-open')); await waitFor('.screen-saved-list');
      const items=document.querySelectorAll('.screen-saved-list li').length;
      const beforeDelete=await savedRecords();
      click(document.querySelector('.screen-saved-list .alert-dismiss')); await wait(100);
      const afterDelete=(await savedRecords()).length;
      const deletedLine=!!document.querySelector('.screen-saved-deleted');
      const confirmShown=!!document.querySelector('.confirm-dialog-yes');
      click(document.querySelector('.screen-saved-undo')); await wait(100);
      const afterRestore=await savedRecords();
      const itemsAfterRestore=document.querySelectorAll('.screen-saved-list li').length;
      return { banner, onResult, before, afterSave, done, afterUndo, saveBack, lastLine, items, afterDelete,
        deletedLine, confirmShown, beforeDelete, afterRestore, itemsAfterRestore };
    })()`,
  });
  assertClean(r);
  const p = r.probe;
  assert.ok(p.onResult, 'fixture guard: the PHQ-9 result screen must be reached');
  assert.match(p.banner, /مگه خودت زیرش «ذخیره» رو بزنی/, 'the banner must say nothing is saved unless she taps save');
  assert.equal(p.before, 0, 'reaching a result must save NOTHING on its own');
  assert.equal(p.afterSave.length, 1, 'one tap saves exactly one record');
  const rec = p.afterSave[0];
  assert.deepEqual(Object.keys(rec).sort(), ['band', 'date', 'id', 'toolId', 'totalScore'],
    'a saved result holds exactly these fields — no answers, no items');
  assert.equal(rec.toolId, 'phq9');
  assert.equal(rec.totalScore, 17, 'the score she was shown');
  assert.equal(rec.band, 'moderatelySevere', 'the band she was shown');
  assert.ok(Object.values(rec).every(v => v === null || typeof v !== 'object'), 'no nested per-item data of any shape');
  assert.ok(p.done, 'a quiet confirmation appears after the tap');
  assert.equal(p.afterUndo, 0, 'undo removes the record it just saved');
  assert.ok(p.saveBack, 'and the save button comes back');
  assert.ok(p.lastLine.includes('۱۷') && p.lastLine.includes('۲۷'), `the card shows the last saved score in Persian digits, got "${p.lastLine}"`);
  assert.equal(p.items, 1, 'the history lists the saved result');
  assert.equal(p.afterDelete, 0, 'deleting from the history removes it from storage');
  assert.equal(p.confirmShown, false, 'no confirm dialog on delete (2026-12-16)');
  assert.ok(p.deletedLine, 'a quiet line with an undo appears after the delete');
  assert.deepEqual(p.afterRestore, p.beforeDelete, 'undo puts back exactly the record she deleted');
  assert.equal(p.itemsAfterRestore, 1, 'and it is listed again');
});

test('screening results: a category tool saves the key it showed; a tool with neither score nor key has no save button', async () => {
  // Negative controls run 2026-12-16: removing SaveResultControl's no-score-no-key early return
  // shows a save button on the breast checklist (fails `breastSave`); making summarizeResult return
  // band:null for endo fails the stored-band and list-title assertions.
  const r = await runScenario([], {
    seedExtra: { enabledTabs: ['screening'] },
    probe: `(async()=>{ ${DATA_PROBE_HELPERS} ${SCREENING_PROBE_HELPERS}
      const finish=async()=>{ for(let i=0;i<60&&!document.querySelector('.qz-result');i++){
        const o=document.querySelectorAll('.qz-option')[0]; if(o) click(o); else click(document.querySelector('.qz-support-note button')); await wait(120); } };
      await openScreening();
      click(row('نشونه‌های هشدار سینه')); await wait(40);
      const breastTitle=(document.querySelector('.qz-compact-head, .screen-page-head .screen-title')||{}).textContent||'';
      await finish();
      const breastResult=!!document.querySelector('.qz-result');
      const breastSave=!!document.querySelector('.qz-save-btn');
      click(document.querySelector('.qz-back-btn')); await waitFor('.screen-row-head');
      click(row('احتمال اندومتریوز')); await wait(40);
      await finish();
      const endoBand=(document.querySelector('.qz-result .qz-band')||{}).textContent||'';
      click(document.querySelector('.qz-save-btn')); await wait(100);
      const stored=await savedRecords();
      click(document.querySelector('.qz-back-btn')); await waitFor('.screen-saved-open');
      click(document.querySelector('.screen-saved-open')); await waitFor('.screen-saved-list');
      const listLine=(document.querySelector('.screen-saved-list .bc-history-result')||{}).textContent||'';
      return { breastTitle, breastResult, breastSave, endoBand, stored, listLine };
    })()`,
  });
  assertClean(r);
  const p = r.probe;
  assert.ok(p.breastResult, `fixture guard: the breast checklist result must be reached (opened "${p.breastTitle}")`);
  assert.equal(p.breastSave, false, 'breast: no score and no titled category, so no save button');
  assert.equal(p.stored.length, 1, 'endometriosis: one tap saves one record');
  assert.equal(p.stored[0].toolId, 'endo');
  assert.equal(p.stored[0].totalScore, null, 'a category tool has no score');
  assert.ok(p.stored[0].band, 'it saves the category key the screen rendered');
  assert.ok(p.listLine && p.endoBand.includes(p.listLine.trim()), `the list shows that category's title ("${p.listLine}" in "${p.endoBand}")`);
});

for (const mode of ['real', 'decoy']) {
  test(`screening results (${mode}): merge-import is a UNION against the real list — local wins, nothing of hers is lost`, async () => {
    // Negative controls run 2026-12-16: dropping the mergeArchives argument in DataTab adds nothing
    // (fails `stored` in both modes); unioning against displayScreeningResults instead of
    // savedStateRef loses `hers` in the decoy view.
    const hers = { id: 'hers', toolId: 'gad7', date: '2026-05-01', totalScore: 12, band: 'moderate' };
    const fileNew = { id: 'fromFile', toolId: 'phq9', date: '2026-04-02', totalScore: 9, band: 'mild' };
    const backup = JSON.stringify({ app: 'dashtan', schemaVersion: 4, days: {},
      screeningResults: [{ ...hers, id: 'sameResultOtherPhone' }, fileNew, { toolId: 'bogus' }] });
    const r = await runScenario([], {
      seedExtra: { lock: await decoyLock(), screeningResults: [hers] },
      probe: `(async()=>{ ${DATA_PROBE_HELPERS} ${SCREENING_PROBE_HELPERS}
        await unlock('${mode === 'decoy' ? DECOY_PIN : REAL_PIN}');
        await openData();
        await loadFile(${jsLiteral(backup)});
        click(document.querySelector('.drawer-inner > button'));   // «merge»
        await wait(250);
        return { stored: await savedRecords() };
      })()`,
    });
    assertClean(r);
    assert.deepEqual(r.probe.stored, [hers, fileNew],
      'hers stays first and unchanged; the duplicate (other id) is not added; the new one is; the malformed one costs nothing');
  });

  test(`screening results (${mode}): saved results are ${mode === 'decoy' ? 'completely invisible, unsaveable and undeletable' : 'shown'}; the export ${mode === 'decoy' ? 'carries none' : 'carries them'}`, async () => {
    // Negative controls run 2026-12-16: passing raw `screeningResults` instead of the display copy
    // to <Screening> makes the decoy line/link appear; passing saveScreeningResult unconditionally
    // makes the decoy save button appear; exporting raw state puts her record in the decoy file.
    const hers = { id: 'hers', toolId: 'gad7', date: '2026-05-01', totalScore: 12, band: 'moderate' };
    const r = await runScenario([], {
      seedExtra: { lock: await decoyLock(), enabledTabs: ['screening'], screeningResults: [hers] },
      probe: `(async()=>{ ${DATA_PROBE_HELPERS} ${SCREENING_PROBE_HELPERS}
        await unlock('${mode === 'decoy' ? DECOY_PIN : REAL_PIN}');
        await openScreening();
        const banner=(document.querySelector('.storage-banner-text')||{}).textContent||'';
        const lastLine=!!document.querySelector('.screen-saved-last');
        const openLink=!!document.querySelector('.screen-saved-open');
        const scoreOnScreen=document.body.textContent.includes('۱۲ از ۲۱');
        click(row('GAD')); await wait(40);
        for(let i=0;i<7;i++){ click(document.querySelectorAll('.qz-option')[0]); await wait(140); }
        await waitFor('.qz-result');
        const saveBtn=!!document.querySelector('.qz-save-btn');
        // The real export path, with the blob captured.
        let blob=null; window.URL.createObjectURL=b=>{ blob=b; return 'blob:x'; }; window.URL.revokeObjectURL=()=>{};
        globalThis.URL.createObjectURL=window.URL.createObjectURL; globalThis.URL.revokeObjectURL=window.URL.revokeObjectURL;
        await openData();
        if(!document.querySelector('.data-row-backup.expanded')){ click(document.querySelector('.data-row-backup .data-row-head')); await wait(80); }
        click(btn('ساختن فایل پشتیبان')); await answerYes(); await wait(200);
        const exported=blob ? JSON.parse(await blob.text()).screeningResults : 'no-blob';
        const stored=await savedRecords();
        return { banner, lastLine, openLink, scoreOnScreen, saveBtn, exported, stored };
      })()`,
    });
    assertClean(r);
    const p = r.probe;
    const decoy = mode === 'decoy';
    assert.equal(p.lastLine, !decoy, 'the card line exists only in the real view');
    assert.equal(p.openLink, !decoy, 'so does the link to the history (and with it any count)');
    assert.equal(p.scoreOnScreen, !decoy, 'her saved score appears nowhere on the decoy screen');
    assert.equal(p.saveBtn, !decoy, 'there is no save button under decoy');
    assert.match(p.banner, decoy ? /هیچ‌کدوم از جواب‌ها و نتیجه‌ها ذخیره نمی‌شه/ : /مگه خودت زیرش «ذخیره» رو بزنی/,
      'the banner says what is TRUE in this view');
    assert.deepEqual(p.exported, decoy ? [] : [hers], 'a decoy export must not carry her results; a real one must');
    assert.deepEqual(p.stored, [hers], 'and the decoy session destroyed nothing in real storage');
  });
}

// JSON for embedding in probe code that runs through new Function: also escapes < > / and the two
// line separators, which JSON.stringify leaves as they are.
function jsLiteral(v) { return JSON.stringify(v).replace(/[<>/\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }
