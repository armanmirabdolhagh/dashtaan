// Visual parity: the same named states drawn by the PWA, the Android app and the iOS app, side by side.
//   node scripts/visual-parity.mjs                 every state, every app
//   node scripts/visual-parity.mjs --only=day-sheet-past-bleed,app-settings
//   node scripts/visual-parity.mjs --skip-android  (or --skip-pwa, --skip-ios)   leave a side out
//   node scripts/visual-parity.mjs --ios-scroll    iOS: every app state through XCUITest, plus <id>.ios-2.png, -3…
//                                                  scrolled below the first screen (the composite shows the first)
//   node scripts/visual-parity.mjs --list          the state ids
//   node scripts/visual-parity.mjs --probe=<id>    PWA only: after the state's steps, every visible control's
//                                                  label and its i18n key (for writing the next step)
// Output (gitignored): visual-parity-out/<id>.png side by side, plus <id>.pwa.png, <id>.android.png, <id>.ios.png.
//
// The states and their fake data live in ONE file, test/fixtures/visual-parity/states.json. This script
// resolves it (defaults, datasets, profile, the seeded vault) and hands the resolved states to
// android-native/.../VisualParityCaptureTest.kt, so both sides draw from the same objects. Screens:
//   daySheet  the day sheet alone, its whole content at natural height (PWA: the real sheet in the app)
//   app       the whole app in a 411 x heightDp window, after `steps`, dialogs included
//   widget    a home-screen widget (Android and iOS; the PWA has none, so its side says so)
// Steps name i18n KEYS, not selectors: both apps label their controls with the same keys, so one list
// drives both ({"tap": key}, {"type": text, "field": n}, {"waitFor": key}, {"day": iso}, {"wait": ms},
// {"pick": key, "option": n}: open the select labelled with the key's words and choose its option n, e.g. day 1 of a
// date picker);
// a tap/waitFor may add "nth" (which match; above 0, counted by layer: covered matches first, the one on top last), "params" (the key's {name}s) or "prefix": true (the label
// only starts with the key's words, e.g. a bell whose label carries an unread count); a tap may add
// "optional": true (skipped when absent: where the two apps legitimately take different paths).
// PWA: a production build of this tree, served locally, seeded straight into IndexedDB, the clock fixed.
// Android: Robolectric + Roborazzi. Needs Playwright's Chromium (not a repo dependency) and, for
// Android, a JDK and the Android SDK.
// iOS (macOS + Xcode only): a Debug build installed on the simulator named by VISUAL_PARITY_SIM (default
// "Dashtan Audit"; the tool never creates one), each state's vault written into the app's data container, the app
// launched with -dashtanToday and the DEBUG arguments of ContentView.swift, then `xcrun simctl io screenshot`.
// simctl cannot tap, so a state whose steps have no DEBUG argument (iosLaunch says which: PIN entry, dialogs,
// tours, first run, widgets) is driven instead by XCUITest, ios-native/UITests/VisualParityCaptureTests.swift,
// which replays its steps by the app's own words and adds a widget through SpringBoard's gallery.
// Docs: docs/VISUAL_PARITY.md. It draws only; it never judges.
import { spawn, execSync, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { DAY_TAB_IDS } from '../src/profileControls.js';
import { MESSAGES_FA } from '../src/messages.fa.js';
import { toLocaleDigits } from '../src/locale-core.js';

const ROOT = new URL('..', import.meta.url).pathname;
export const STATES_PATH = 'test/fixtures/visual-parity/states.json';
export const OUT_DIR = 'visual-parity-out';
const ANDROID_DIR = join(ROOT, 'android-native');
/** Where VisualParityCaptureTest writes (relative to the app module). */
const ANDROID_SHOTS = join(ANDROID_DIR, 'app/build/visual-parity');
const ANDROID_TEST = 'com.dashtan.nativeapp.VisualParityCaptureTest';
/** The resolved states handed to the Android test (`-PvisualParityStates`). */
const ANDROID_STATES = join(ANDROID_DIR, 'app/build/visual-parity-states.json');
const IOS_DIR = join(ROOT, 'ios-native');
const IOS_BUNDLE = 'app.dashtaan';
/** Kept between runs so the iOS build is incremental; outside the repo. */
const IOS_DERIVED = join(tmpdir(), 'dashtan-visual-parity-ios');
const SIDES = ['pwa', 'android', 'ios'];
const SIDE_LABEL = { pwa: 'PWA', android: 'Android', ios: 'iOS' };
const SCREENS = ['daySheet', 'app', 'widget'];
const STEP_KINDS = ['tap', 'type', 'waitFor', 'day', 'wait', 'pick'];
const WIDGETS = ['quicklog', 'cycle', 'mascot'];
const RICH_GOLDEN = 'test/fixtures/native-parity/analyze-rich-golden.json';
const WIDTH_DP = 411;
const SCALE = 2;              // Robolectric's xhdpi in VisualParityCaptureTest
const TIME_ZONE = 'Asia/Tehran';
const CAL_OF = { jalali: 'persian', gregorian: 'gregory', hijri: 'islamic-umalqura' };

const BUNDLES = { fa: MESSAGES_FA };
/** The PWA's words for an i18n key in a locale (Persian fallback, `{name}` params), as t() renders them. */
export function tr(key, locale = 'fa', params = {}) {
  const lang = locale.split('-')[0];
  if (!BUNDLES[lang]) {
    const file = join(ROOT, `src/messages/${lang}.json`);
    BUNDLES[lang] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  }
  const raw = BUNDLES[lang][key] ?? MESSAGES_FA[key];
  if (raw == null) throw new Error(`no message for key "${key}"`);
  return String(raw).replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}

/** A dataset's days: written out, or one patient of the engine's rich golden by seed. */
function datasetDays(ds) {
  if (ds.days) return ds.days;
  const golden = JSON.parse(readFileSync(join(ROOT, RICH_GOLDEN), 'utf8'));
  const c = golden.cases.find(x => x.seed === ds.richGoldenSeed);
  if (!c) throw new Error(`${STATES_PATH}: no rich-golden case with seed ${ds.richGoldenSeed}`);
  return c.days;
}

function checkStep(step, fail) {
  const kinds = STEP_KINDS.filter(k => k in step);
  if (kinds.length !== 1) fail(`step ${JSON.stringify(step)} needs exactly one of ${STEP_KINDS.join(', ')}`);
  for (const k of ['tap', 'waitFor', 'pick']) if (k in step) {
    try { tr(step[k]); } catch { fail(`step ${k}: unknown i18n key "${step[k]}"`); }
  }
  if ('day' in step && !/^\d{4}-\d{2}-\d{2}$/.test(step.day)) fail('step day must be YYYY-MM-DD');
  if ('pick' in step && !(Number.isInteger(step.option) && step.option > 0)) fail('step pick needs "option": a positive integer');
  if ('option' in step && !('pick' in step)) fail('"option" belongs to a pick step');
}

/** Every state with the file's defaults filled in, validated and resolved. Throws on a malformed file. */
export function loadStates(path = join(ROOT, STATES_PATH)) {
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  const seen = new Set();
  return doc.states.map(raw => {
    const s = { ...doc.defaults, ...raw };
    const fail = why => { throw new Error(`${STATES_PATH}: state "${s.id}": ${why}`); };
    if (!/^[a-z0-9-]+$/.test(s.id || '')) fail('id must be kebab-case');
    if (seen.has(s.id)) fail('duplicate id');
    seen.add(s.id);
    if (!SCREENS.includes(s.screen)) fail(`unknown screen "${s.screen}"`);
    if (!doc.datasets[s.dataset]) fail(`unknown dataset "${s.dataset}"`);
    if (s.profile != null && !doc.profiles[s.profile]) fail(`unknown profile "${s.profile}"`);
    if (s.panel != null && !DAY_TAB_IDS.includes(s.panel)) fail(`unknown panel "${s.panel}" (one of ${DAY_TAB_IDS.join(', ')})`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.today || '')) fail('today must be YYYY-MM-DD');
    if (s.screen === 'daySheet' && !/^\d{4}-\d{2}-\d{2}$/.test(s.date || '')) fail('a daySheet state needs date (YYYY-MM-DD)');
    for (const d of [s.date, ...(s.steps || []).map(st => st.day)]) if (d && d > s.today) fail(`${d} is after today (the calendar will not open a future day)`);
    if (!CAL_OF[s.calSystem]) fail(`unknown calSystem "${s.calSystem}"`);
    if (!Number.isInteger(s.heightDp) || s.heightDp < 100 || s.heightDp > 4000) fail("heightDp must be an integer 100..4000");
    if (s.screen === 'widget' && !WIDGETS.includes(s.widget)) fail(`unknown widget "${s.widget}"`);
    for (const step of s.steps || []) checkStep(step, fail);
    const days = { ...datasetDays(doc.datasets[s.dataset]), ...(s.extraDays || {}), ...(s.entry ? { [s.date]: s.entry } : {}) };
    const profileData = s.profile == null ? null : doc.profiles[s.profile];
    return { ...s, steps: s.steps || [], days, profileData, vault: s.fresh ? null : vaultFor({ ...s, days, profileData }) };
  });
}

function parseArgs(argv) {
  const opt = { only: null, pwa: true, android: true, ios: true, list: false, probe: null, iosScroll: false };
  for (const a of argv) {
    if (a.startsWith('--only=')) opt.only = a.slice(7).split(',').map(x => x.trim()).filter(Boolean);
    else if (a === '--skip-android') opt.android = false;
    else if (a === '--skip-pwa') opt.pwa = false;
    else if (a === '--skip-ios') opt.ios = false;
    else if (a === '--ios-scroll') opt.iosScroll = true;
    else if (a === '--list') opt.list = true;
    else if (a.startsWith('--probe=')) { opt.probe = a.slice(8); opt.only = [opt.probe]; opt.android = false; opt.ios = false; }
    else throw new Error(`unknown argument ${a} (see the header of scripts/visual-parity.mjs)`);
  }
  return opt;
}

/** Playwright from this repo if present, else from the global npm root (it is not a repo dependency). */
function loadPlaywright() {
  const roots = [ROOT];
  try { roots.push(execSync('npm root -g', { encoding: 'utf8' }).trim() + '/'); } catch { /* no npm on PATH */ }
  for (const r of roots) {
    try { return createRequire(r + 'noop.js')('playwright'); } catch { /* try the next root */ }
  }
  throw new Error('Playwright not found. Install it OUTSIDE this repo: npm i -g playwright && npx playwright install chromium');
}

function run(cmd, args, cwd) {
  return new Promise(resolve => {
    const p = spawn(cmd, args, { cwd, stdio: 'inherit' });
    p.on('close', code => resolve(code));
    p.on('error', () => resolve(-1));
  });
}

// ── PWA ──

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

/** The built app on 127.0.0.1, plus a blank same-origin page to seed IndexedDB from before the app opens it. */
function serve(dir) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/__seed') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>seed</title>'); return; }
    let file = join(dir, path);
    if (!file.startsWith(dir) || !existsSync(file) || path.endsWith('/')) file = join(dir, 'index.html');
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/**
 * What App.jsx's load effect reads from the vault: an onboarded user with no PIN, the tour already seen,
 * then the state's own `vault` patch (PWA field names; the Android test maps them through
 * PwaBackupCodec.applyDocument). The push relay is off: the capture has no server to subscribe to,
 * and the failure toast would sit over the screen.
 */
function vaultFor(s) {
  const now = Date.parse(`${s.today}T12:00:00Z`);
  const base = { days: s.days, deleted: {}, onboarded: true, profile: s.profileData, trackingGoal: s.trackingGoal,
    theme: s.theme, calSystem: s.calSystem, locale: s.locale, seenTours: { calendar: true }, lastExport: now, lastOpenedAt: now,
    notifSettings: { pushRelay: false } };
  const patch = s.vault || {};
  return { ...base, ...patch, notifSettings: { ...base.notifSettings, ...(patch.notifSettings || {}) } };
}

// The capture lets the full sheet grow to its content (it is 85vh with a scrolling body on a phone), so one
// picture holds every control; Android's capture is the same content at its natural height. Nothing else changes.
// Zero-length, not `none`: an element that fades in from opacity 0 must still reach its end state.
const NO_MOTION_CSS = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important}';
const CAPTURE_CSS = `${NO_MOTION_CSS}
.day-sheet.is-full,.day-sheet.is-full:has(.day-row.is-open){height:auto!important;position:absolute!important;top:0!important;bottom:auto!important}
.day-sheet-body{overflow:visible!important}`;

/** How many months back from today's month `iso` is, and its day of month, in the state's calendar system. */
export function calendarPosition(s, iso) {
  const parts = d => Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-' + CAL_OF[s.calSystem] + '-nu-latn',
    { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' }).formatToParts(new Date(d + 'T12:00:00Z'))
    .filter(p => p.type !== 'literal').map(p => [p.type, +p.value.replace(/\D/g, '')]));
  const a = parts(s.today), b = parts(iso);
  return { monthsBack: (a.year * 12 + a.month) - (b.year * 12 + b.month), dayOfMonth: b.day };
}

/** Taps the date's cell, stepping the month back first if needed (the month on screen is today's). */
async function openDay(page, s, iso) {
  await page.waitForSelector('.cal-grid button.cell', { timeout: 20000 });
  const { monthsBack, dayOfMonth: dayNum } = calendarPosition(s, iso);
  for (let i = 0; i < monthsBack; i++) await page.click('.cal-nav-prev');
  const clicked = await page.evaluate(n => {
    const latin = t => t.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const cell = [...document.querySelectorAll('.cal-grid button.cell')].find(b => +latin(b.querySelector('.num').textContent) === n);
    if (cell) cell.click();
    return !!cell;
  }, dayNum);
  if (!clicked) throw new Error(`no calendar cell for ${iso}`);
  await page.waitForSelector('.day-sheet');
}

async function openDaySheet(page, s) {
  await openDay(page, s, s.date);
  if (s.panel) {
    const row = `button.day-row[aria-controls="day-panel-${s.panel}"]`;
    if (!(await page.$(row))) await page.click('.day-row-more');
    if ((await page.getAttribute(row, 'aria-expanded')) !== 'true') await page.click(row);
  }
  if (await page.$('.day-sheet.is-peek')) await page.click('.day-sheet-handle');
  await page.waitForSelector('.day-sheet.is-full');
}

/**
 * The page side of a `tap` / `waitFor`: the visible control labelled `label`, by aria-label/title or by
 * text, climbing from the text to its clickable ancestor (Compose's hasText matches the merged node the
 * same way). Returns the nth match, or null.
 */
function findByLabel({ label, nth, prefix }) {
  const norm = t => (t || '').replace(/\s+/g, ' ').trim();
  const same = t => (prefix ? norm(t).startsWith(label) : norm(t) === label);
  const visible = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const CLICKABLE = 'button,a,[role=button],[role=tab],[role=switch],[role=radio],[role=checkbox],[role=menuitem],[role=option],label,summary,input,select,[tabindex]';
  const hits = [...document.querySelectorAll('[aria-label],[title]')].filter(e => same(e.getAttribute('aria-label') || e.getAttribute('title')));
  for (const e of document.body.querySelectorAll('*')) {
    if (!same(e.textContent) || [...e.children].some(c => same(c.textContent))) continue;
    hits.push(e);
  }
  const targets = [...new Set(hits.map(e => e.closest(CLICKABLE) || e))].filter(visible);
  // nth > 0 counts by LAYER: matches a person cannot reach (covered, e.g. under a drawer's dim) first, the one on
  // top last, as Android's tree order and the iOS driver have it. Document order got it wrong: the confirm
  // dialog's host is mounted before Settings in App.jsx, so its «ذخیره» came first and `nth: 1` pressed the
  // panel's under it again. Neither position works: in a tall window the panel's sits BELOW the sheet's.
  if (nth) {
    const onTop = e => { const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && e.contains(hit); };
    targets.sort((x, y) => onTop(x) - onTop(y));
  }
  const el = targets[nth || 0];
  if (el) window.__vpTarget = el;
  return !!el;
}

const INPUTS = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]):visible, textarea:visible';

async function runStep(page, s, step) {
  const label = k => tr(step[k], s.locale, step.params);
  if ('tap' in step) {
    const found = await page.evaluate(findByLabel, { label: label('tap'), nth: step.nth, prefix: step.prefix });
    if (!found && step.optional) return;
    if (!found) throw new Error(`tap: nothing labelled "${label('tap')}" (${step.tap})`);
    await page.evaluate(() => window.__vpTarget.click());
  } else if ('type' in step) {
    await page.locator(INPUTS).nth(step.field || 0).fill(step.type);
  } else if ('waitFor' in step) {
    await page.waitForFunction(findByLabel, { label: label('waitFor'), nth: 0, prefix: step.prefix }, { timeout: 60000 });
  } else if ('day' in step) {
    await openDay(page, s, step.day);
  } else if ('wait' in step) {
    await page.waitForTimeout(step.wait);
  } else if ('pick' in step) {
    // A real <select> (JalaliPicker): its value is the number itself; selectOption fires the change React listens to.
    await page.locator(`select[aria-label="${label('pick')}"]:visible`).first().selectOption(String(step.option));
  }
  await page.waitForTimeout(300);
}

/** --probe: the labels a step can name right now, each with the key(s) whose words it is. */
async function printControls(page, s) {
  const labels = await page.evaluate(() => {
    const norm = t => (t || '').replace(/\s+/g, ' ').trim();
    const out = new Set();
    for (const e of document.querySelectorAll('button,a,[role=button],[role=tab],[role=switch],[role=radio],[role=checkbox],label,summary,input,select')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (e.getAttribute('aria-label')) out.add(norm(e.getAttribute('aria-label')));
      for (const n of e.querySelectorAll('*')) if (!n.children.length && norm(n.textContent)) out.add(norm(n.textContent));
      if (!e.children.length && norm(e.textContent)) out.add(norm(e.textContent));
    }
    return [...out];
  });
  tr('app.tabs.calendar', s.locale);
  const bundle = { ...MESSAGES_FA, ...BUNDLES[s.locale.split('-')[0]] };
  for (const l of labels) {
    const keys = Object.keys(bundle).filter(k => bundle[k] === l);
    console.log(`  ${l}  ->  ${keys.join(' | ') || '(no exact key)'}`);
  }
  const fields = await page.locator(INPUTS).evaluateAll(els => els.map(e => `${e.type || e.tagName} ${e.getAttribute('aria-label') || e.placeholder || e.name || ''}`.trim()));
  fields.forEach((f, i) => console.log(`  field ${i}: ${f}`));
}

/** id -> the native browser dialogs the PWA raised during the state's steps (shown on its composite). */
const nativeDialogs = {};

async function renderPwa(states, outDir, probe = false) {
  const dist = join(tmpdir(), 'dashtan-visual-parity-dist');
  console.log('PWA: building this tree to', dist);
  if (await run('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], ROOT) !== 0) throw new Error('vite build failed');
  const server = await serve(dist);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.VISUAL_PARITY_CHROME ? { executablePath: process.env.VISUAL_PARITY_CHROME } : {});
  const failed = {};
  try {
    for (const s of states) {
      if (s.screen === 'widget') { failed[s.id] = 'no PWA counterpart: the PWA has no home-screen widget'; continue; }
      const ctx = await browser.newContext({ viewport: { width: WIDTH_DP, height: s.heightDp }, deviceScaleFactor: SCALE,
        serviceWorkers: 'block', timezoneId: TIME_ZONE, locale: s.locale });
      const page = await ctx.newPage();
      // A native alert/confirm/prompt cannot be screenshotted: accept it and say so on the composite.
      page.on('dialog', d => { (nativeDialogs[s.id] ||= []).push(`${d.type()}(): ${d.message()}`); d.accept().catch(() => {}); });
      try {
        await page.clock.setFixedTime(new Date(`${s.today}T12:00:00+03:30`));
        // An installed PWA is normally granted persistent storage; headless Chromium never is, and the
        // app's "the browser has not promised to keep your data" banner would sit over every screen.
        await page.addInitScript(() => { if (navigator.storage) { navigator.storage.persist = async () => true; navigator.storage.persisted = async () => true; } });
        await page.goto(`${origin}/__seed`);
        if (s.vault) await page.evaluate(vault => new Promise((resolve, reject) => {
          const req = indexedDB.open('dashtan', 1);   // storage.js DB_NAME / VER; store 'vault', key 'profile'
          req.onupgradeneeded = () => req.result.createObjectStore('vault');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const tx = req.result.transaction('vault', 'readwrite');
            tx.objectStore('vault').put(vault, 'profile');
            tx.oncomplete = () => { req.result.close(); resolve(); };
            tx.onerror = () => reject(tx.error);
          };
        }), s.vault);
        await page.goto(origin + '/');
        // .card .empty: Calendar with no days at all draws its first-run card instead of the month.
        await page.waitForSelector(s.vault ? '.cal-grid, .card .empty, .lock-screen, [role=dialog]' : 'button', { timeout: 20000 });
        const shot = join(outDir, `${s.id}.pwa.png`);
        if (s.screen === 'daySheet') {
          await openDaySheet(page, s);
          await page.addStyleTag({ content: CAPTURE_CSS });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(150);
          await page.locator('.day-sheet').screenshot({ path: shot });
        } else {
          await page.addStyleTag({ content: NO_MOTION_CSS });
          for (const step of s.steps) await runStep(page, s, step);
          if (probe) await printControls(page, s);
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(300);
          await page.screenshot({ path: shot });
        }
        console.log('PWA:', s.id);
      } catch (e) {
        failed[s.id] = e.message.split('\n')[0];
        console.error(`PWA: ${s.id} FAILED: ${failed[s.id]}`);
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); server.close(); }
  return failed;
}

// ── Android ──

/** The states as VisualParityCaptureTest reads them: resolved here, so it never merges anything itself. */
export function androidStates(states) {
  return states.map(s => ({ id: s.id, screen: s.screen, today: s.today, date: s.date, panel: s.panel, locale: s.locale,
    theme: s.theme, calSystem: s.calSystem, trackingGoal: s.trackingGoal, heightDp: s.heightDp, widget: s.widget ?? null,
    steps: s.steps.map(st => ('day' in st ? { ...st, ...calendarPosition(s, st.day) } : st)),
    fresh: !s.vault, vault: s.vault ?? {} }));
}

async function renderAndroid(states, outDir) {
  rmSync(ANDROID_SHOTS, { recursive: true, force: true });
  mkdirSync(dirname(ANDROID_STATES), { recursive: true });
  writeFileSync(ANDROID_STATES, JSON.stringify(androidStates(states)));
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  console.log('Android: Robolectric capture (the first run downloads an Android runtime)');
  const code = await run(gradlew, [':app:testDebugUnitTest', '--rerun', '--tests', ANDROID_TEST, '-Pcapture',
    `-PvisualParityStates=${ANDROID_STATES}`], ANDROID_DIR);
  const failed = {};
  for (const s of states) {
    const src = join(ANDROID_SHOTS, `${s.id}.png`);
    if (existsSync(src)) { copyFileSync(src, join(outDir, `${s.id}.android.png`)); console.log('Android:', s.id); }
    else {
      const err = join(ANDROID_SHOTS, `${s.id}.error.txt`);
      failed[s.id] = existsSync(err) ? readFileSync(err, 'utf8').trim()
        : code === 0 ? 'no capture written' : `gradle exited ${code}; see the test report under android-native/app/build/reports/tests`;
    }
  }
  return failed;
}

// ── iOS ──

/** settings.<row>.label → the card `-dashtanSettingsCard` opens (SettingsScreen.swift's `s.open` ids). */
const IOS_SETTINGS_CARD = { 'settings.lockRow.label': 'lock', 'settings.profileRow.label': 'profile',
  'settings.notifRow.label': 'notif', 'settings.language.label': 'language' };
/** A tab button's key → `-dashtanOpenTab`'s value (ContentView.swift's TabItem). */
/** How iosLaunch's refusals start: listed after a run, but not a failure (the state is out of simctl's reach). */
export const IOS_UNREACHABLE = 'not reachable without tapping:';
const IOS_TAB = { 'app.tabs.insights': 'insights', 'app.tabs.data': 'data', 'app.tabs.games': 'games', 'app.tabs.screening': 'screening' };

/**
 * The launch arguments that put the iOS app in this state, or `{ why }` when it cannot be reached without tapping
 * (simctl has no tap). Pure, so the test can check every argument against the Swift that reads it.
 */
export function iosLaunch(s) {
  const args = ['-dashtanToday', s.today];
  if (s.screen === 'widget') return { why: `${IOS_UNREACHABLE} a home-screen widget (simctl cannot place one)` };
  if (s.screen === 'daySheet') {
    args.push('-dashtanOpenDay', s.date, '-dashtanSheetLarge');
    if (s.panel) args.push('-dashtanOpenRow', s.panel);
    return { args };
  }
  const steps = s.steps.filter(st => !('wait' in st) && !('waitFor' in st));
  const tap = i => steps[i] && 'tap' in steps[i] && !steps[i].nth && !steps[i].params ? steps[i].tap : null;
  if (steps.length === 0) return { args };
  if (steps.length === 1 && 'day' in steps[0]) return { args: [...args, '-dashtanOpenDay', steps[0].day] };
  if (steps.length === 1 && IOS_TAB[tap(0)]) return { args: [...args, '-dashtanOpenTab', IOS_TAB[tap(0)]] };
  if (steps.length === 1 && tap(0) === 'app.nav.notifsAria') return { args: [...args, '-dashtanOpenPage', 'notifications'] };
  if (tap(0) === 'app.nav.settingsAria') {
    if (steps.length === 1) return { args: [...args, '-dashtanOpenPage', 'settings'] };
    if (steps.length === 2 && tap(1) === 'settings.privacyRow.label') return { args: [...args, '-dashtanOpenPage', 'privacy'] };
    if (steps.length === 2 && IOS_SETTINGS_CARD[tap(1)]) {
      return { args: [...args, '-dashtanOpenPage', 'settings', '-dashtanSettingsCard', IOS_SETTINGS_CARD[tap(1)]] };
    }
  }
  return { why: `${IOS_UNREACHABLE} its steps need taps and no DEBUG argument reaches them (${steps.map(st => Object.entries(st)[0].join(' ')).join(' › ')})` };
}

/**
 * The vault as the iOS app stores it (`Library/Application Support/vault/primary.json`):
 * `{"_rev": n, "doc": <the PWA backup document + "native">}`, read by PwaBackupCodec.fromVaultDocument. The PWA
 * keeps postpartum as two top-level fields; the backup nests them, and app settings go in "native".
 */
export function iosVaultDocument(s) {
  const v = s.vault;
  const doc = { ...v };
  if (v.postpartumSince) doc.postpartum = { since: v.postpartumSince, breastfeeding: v.postpartumBreastfeeding === true };
  doc.native = { trackingGoal: v.trackingGoal ?? 'track', cycleStage: v.cycleStage ?? null, perimenopauseFlag: v.perimenopauseFlag === true,
    theme: v.theme, calSystem: v.calSystem, locale: v.locale, onboardingPending: v.onboarded === false,
    seenTours: Object.keys(v.seenTours || {}).filter(k => v.seenTours[k] === true),
    lastExportMillis: v.lastExport ?? null, lastOpenedAtMillis: v.lastOpenedAt ?? null };
  return { _rev: 1, doc };
}

/** About one iPhone screen in the fixture's dp: how many frames --ios-scroll asks for (a cap; it stops when nothing moves). */
const IOS_SCREEN_DP = 700;

/**
 * A state as UITests/VisualParityCaptureTests.swift replays it, for the states `iosLaunch` cannot reach: the launch
 * arguments, the vault (null: a first install), and the steps with each tap's KEY (the test reads the app's own words
 * for it; `label` is the PWA's, used only when the app's bundle lacks the key) and each day's month offset.
 */
export function iosXcuiState(s, scroll = false) {
  const steps = s.steps.map(st => {
    if ('day' in st) return { day: st.day, monthsBack: calendarPosition(s, st.day).monthsBack };
    if ('tap' in st || 'waitFor' in st) {
      const k = 'tap' in st ? 'tap' : 'waitFor';
      return { ...st, label: tr(st[k], s.locale, st.params) };
    }
    if ('pick' in st) return { ...st, label: tr(st.pick, s.locale), optionLabel: toLocaleDigits(st.option, s.locale) };
    return { ...st };
  });
  return { id: s.id, args: ['-dashtanToday', s.today], vault: s.vault ? iosVaultDocument(s) : null, locale: s.locale,
    widget: s.screen === 'widget' ? s.widget : null, steps,
    ...(scroll && s.screen === 'app' ? { pages: Math.min(12, Math.ceil(s.heightDp / IOS_SCREEN_DP) + 1) } : {}) };
}

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
}

/** The simulator's udid, booted; or `{ why }`. Never creates or erases a device. */
function iosDevice() {
  if (process.platform !== 'darwin') return { why: 'skipped (not macOS: iOS needs Xcode and a simulator)' };
  const name = process.env.VISUAL_PARITY_SIM || 'Dashtan Audit';
  let list;
  try { list = JSON.parse(sh('xcrun', ['simctl', 'list', 'devices', '-j'])); } catch { return { why: 'xcrun simctl is not available' }; }
  const dev = Object.values(list.devices).flat().find(d => d.name === name && d.isAvailable !== false);
  if (!dev) return { why: `no simulator named "${name}" (set VISUAL_PARITY_SIM; this tool never creates one)` };
  if (dev.state !== 'Booted') { try { sh('xcrun', ['simctl', 'boot', dev.udid]); } catch { /* already booting */ } }
  sh('xcrun', ['simctl', 'bootstatus', dev.udid, '-b'], { timeout: 300000 });
  return { udid: dev.udid };
}

async function renderIos(states, outDir, scroll = false) {
  const failed = {};
  const all = why => { for (const s of states) failed[s.id] = why; return failed; };
  const dev = iosDevice();
  if (dev.why) return all(dev.why);
  console.log('iOS: Debug build for the simulator (incremental after the first run)');
  const code = await run('xcodebuild', ['-project', 'Dashtan.xcodeproj', '-scheme', 'Dashtan', '-configuration', 'Debug',
    '-destination', `id=${dev.udid}`, '-derivedDataPath', IOS_DERIVED, '-quiet', 'build'], IOS_DIR);
  if (code !== 0) return all(`xcodebuild exited ${code}`);
  sh('xcrun', ['simctl', 'install', dev.udid, join(IOS_DERIVED, 'Build/Products/Debug-iphonesimulator/Dashtan.app')]);
  const settle = Number(process.env.VISUAL_PARITY_IOS_WAIT_MS) || 8000;  // 4 s caught the launch splash on Settings › profile
  const tapped = [];
  for (const s of states) {
    const launch = iosLaunch(s);
    if (launch.why || (scroll && s.screen === 'app')) { tapped.push(s); continue; }
    try {
      try { sh('xcrun', ['simctl', 'terminate', dev.udid, IOS_BUNDLE]); } catch { /* not running */ }
      // Looked up every time: a reinstall moves the app to a new data container.
      const data = sh('xcrun', ['simctl', 'get_app_container', dev.udid, IOS_BUNDLE, 'data']);
      const vaultDir = join(data, 'Library/Application Support/vault');
      rmSync(vaultDir, { recursive: true, force: true });
      rmSync(join(data, 'Library/Application Support/attachments'), { recursive: true, force: true });
      if (s.vault) {
        mkdirSync(vaultDir, { recursive: true });
        writeFileSync(join(vaultDir, 'primary.json'), JSON.stringify(iosVaultDocument(s)));
      }
      sh('xcrun', ['simctl', 'launch', dev.udid, IOS_BUNDLE, ...launch.args]);
      await new Promise(r => setTimeout(r, settle));
      sh('xcrun', ['simctl', 'io', dev.udid, 'screenshot', '--type=png', join(outDir, `${s.id}.ios.png`)]);
      console.log('iOS:', s.id);
    } catch (e) {
      failed[s.id] = String(e.stderr || e.message).trim().split('\n')[0];
    }
  }
  try { sh('xcrun', ['simctl', 'terminate', dev.udid, IOS_BUNDLE]); } catch { /* not running */ }
  if (tapped.length) Object.assign(failed, await renderIosByXcuiTest(tapped, outDir, dev.udid, scroll));
  return failed;
}

/**
 * The states no launch argument reaches, driven by XCUITest (UITests/VisualParityCaptureTests.swift): it taps,
 * types and waits by the app's own words, the way BatchYTests does, and writes `<id>.png` or `<id>.error.txt`.
 * One `xcodebuild test` for all of them (the runner's build and install is most of the time).
 */
async function renderIosByXcuiTest(states, outDir, udid, scroll) {
  const failed = {};
  const work = join(tmpdir(), `dashtan-visual-parity-xcui-${process.pid}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(join(work, 'out'), { recursive: true });
  const statesFile = join(work, 'states.json');
  writeFileSync(statesFile, JSON.stringify(states.map(s => iosXcuiState(s, scroll))));
  console.log(`iOS: ${states.length} state(s) by XCUITest (VisualParityCaptureTests)`);
  const env = { ...process.env, TEST_RUNNER_DASHTAN_VP_STATES: statesFile, TEST_RUNNER_DASHTAN_VP_OUT: join(work, 'out') };
  const code = await new Promise(res => {
    const p = spawn('xcodebuild', ['-project', 'Dashtan.xcodeproj', '-scheme', 'Dashtan', '-configuration', 'Debug',
      '-destination', `id=${udid}`, '-derivedDataPath', IOS_DERIVED, '-quiet',
      '-only-testing:DashtanUITests/VisualParityCaptureTests', 'test'], { cwd: IOS_DIR, env, stdio: 'inherit' });
    p.on('close', res);
  });
  for (const s of states) {
    const png = join(work, 'out', `${s.id}.png`);
    const err = join(work, 'out', `${s.id}.error.txt`);
    if (existsSync(png)) {
      copyFileSync(png, join(outDir, `${s.id}.ios.png`));
      for (let i = 2; existsSync(join(work, 'out', `${s.id}-${i}.png`)); i++) copyFileSync(join(work, 'out', `${s.id}-${i}.png`), join(outDir, `${s.id}.ios-${i}.png`));
      console.log('iOS (XCUITest):', s.id);
      continue;
    }
    failed[s.id] = existsSync(err) ? `XCUITest: ${readFileSync(err, 'utf8').trim().split('\n')[0]}`
      : `XCUITest wrote nothing (xcodebuild exited ${code})`;
    const stopped = join(work, 'out', `${s.id}.stopped.png`);
    if (existsSync(stopped)) copyFileSync(stopped, join(outDir, `${s.id}.ios-stopped.png`));
  }
  return failed;
}

// ── Side by side ──

async function compose(states, outDir, missing) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.VISUAL_PARITY_CHROME ? { executablePath: process.env.VISUAL_PARITY_CHROME } : {});
  const page = await browser.newPage({ viewport: { width: SIDES.length * WIDTH_DP * SCALE + 96, height: 600 } });
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const side = (s, which) => {
    const file = join(outDir, `${s.id}.${which}.png`);
    const why = missing[which][s.id];
    return `<figure><figcaption>${SIDE_LABEL[which]}</figcaption>${existsSync(file) && !why
      ? `<img src="data:image/png;base64,${readFileSync(file).toString('base64')}">`
      : `<div class="none">not rendered${why ? ': ' + esc(why) : ''}</div>`}</figure>`;
  };
  for (const s of states) {
    await page.setContent(`<!doctype html><style>
      body{margin:0;padding:16px;background:#777;font:14px/1.4 system-ui,sans-serif;color:#fff}
      h1{font-size:18px;margin:0 0 4px} p{margin:0 0 12px;opacity:.85}
      .row{display:flex;gap:24px;align-items:flex-start} figure{margin:0;width:${WIDTH_DP * SCALE}px}
      figcaption{font-weight:700;margin-bottom:6px} img{display:block;width:${WIDTH_DP * SCALE}px}
      .native{background:#a33;padding:6px 8px;border-radius:4px} .none{height:200px;display:flex;align-items:center;justify-content:center;border:2px dashed #fff}</style>
      <h1>${esc(s.id)}</h1><p>${esc(s.note || '')} · ${esc(s.locale)} · ${esc(s.theme)} · ${s.screen === 'daySheet' ? esc(s.date) + ' · ' : ''}today ${esc(s.today)}</p>
      ${(nativeDialogs[s.id] || []).map(d => `<p class="native">PWA raised a native ${esc(d)} (accepted; not in the picture)</p>`).join('')}
      <div class="row">${SIDES.map(w => side(s, w)).join('')}</div>`);
    await page.screenshot({ path: join(outDir, `${s.id}.png`), fullPage: true });
  }
  await browser.close();
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  let states = loadStates();
  if (opt.list) { for (const s of states) console.log(s.id.padEnd(32), s.note || ''); return; }
  if (opt.only) {
    const unknown = opt.only.filter(id => !states.some(s => s.id === id));
    if (unknown.length) throw new Error(`unknown state(s): ${unknown.join(', ')} (try --list)`);
    states = states.filter(s => opt.only.includes(s.id));
  }
  const outDir = join(ROOT, OUT_DIR);
  mkdirSync(outDir, { recursive: true });
  // A one-side run keeps the other side's last pictures, so a fix can be re-checked on its own side.
  const stale = f => states.some(s => f === `${s.id}.png` || SIDES.some(w => opt[w] && f === `${s.id}.${w}.png`)
    || (opt.ios && (f === `${s.id}.ios-stopped.png` || new RegExp(`^${s.id}\\.ios-\\d+\\.png$`).test(f))));
  for (const f of readdirSync(outDir)) if (stale(f)) rmSync(join(outDir, f));
  const missing = { pwa: {}, android: {}, ios: {} };
  if (opt.probe) { await renderPwa(states, outDir, true); return; }
  if (opt.pwa) missing.pwa = await renderPwa(states, outDir);
  else for (const s of states) if (!existsSync(join(outDir, `${s.id}.pwa.png`))) missing.pwa[s.id] = 'skipped (--skip-pwa)';
  if (opt.android) missing.android = await renderAndroid(states, outDir);
  else for (const s of states) if (!existsSync(join(outDir, `${s.id}.android.png`))) missing.android[s.id] = 'skipped (--skip-android)';
  if (opt.ios) missing.ios = await renderIos(states, outDir, opt.iosScroll);
  else for (const s of states) if (!existsSync(join(outDir, `${s.id}.ios.png`))) missing.ios[s.id] = 'skipped (--skip-ios)';
  await compose(states, outDir, missing);
  const expected = why => why.startsWith('skipped') || why.startsWith('no PWA counterpart') || why.startsWith(IOS_UNREACHABLE);
  const list = pick => Object.entries(missing).flatMap(([side, m]) => Object.entries(m).filter(([, why]) => pick(why)).map(([id, why]) => `${side} ${id}: ${why}`));
  const gaps = list(why => !expected(why));
  const unreachable = list(why => why.startsWith(IOS_UNREACHABLE));
  if (unreachable.length) console.log(`\niOS, out of simctl's reach (not a failure):\n  ${unreachable.join('\n  ')}`);
  console.log(`\n${states.length} state(s) in ${OUT_DIR}/${gaps.length ? `\nNOT rendered:\n  ${gaps.join('\n  ')}` : ''}`);
  if (gaps.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
