// Golden vectors for the native lock-screen pushes, written by the PWA's own notifications.js.
//   node scripts/native-parity-notif-golden.mjs
// writes test/fixtures/native-parity/notif-golden.json. It runs the real notifEngine.check() the way
// sw.js's background check does (no window; the stale-app warning is live but dropped from `shown`, see run()), with an in-memory
// store standing in for IndexedDB, and records every notification it shows, in order: id, title,
// body. Three groups:
//   • every rich-golden patient at four clocks with every toggle on and hideContent off (Persian);
//   • a slice of them with hideContent on, and in each of the seven locales;
//   • two multi-day runs that thread the cadence state (co-occurrence, backup nudge, habit nudge,
//     breast check) and the once-a-day de-dupe from one day to the next, as the store does.
// Every input is written into each case, so the native suites (NotifModelGoldenTest.kt,
// NotifModelGoldenTests.swift) rebuild nothing from a seed rule. Most of this copy is
// clinician-reviewed; the conditions for each push are the reviewed part.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { bundles, LOCALES } from './native-i18n.mjs';

process.env.TZ = 'UTC';
const ROOT = new URL('..', import.meta.url).pathname;
export const NOTIF_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/notif-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;
const DAY_MS = 86_400_000;
export const HOURS = [8, 9, 20, 21];
const SEQUENCE_DAYS = 16;

/** Every toggle the PWA has, on — so every branch's copy and gate is exercised. */
const ALL_ON = {
  period: true, pms: true, ovulation: true, dailyLog: true, doctorVisit: true, dailyQuote: true,
  backupNudge: true, hideContent: false, staleAppWarning: true, coOccurrence: true, habitNudge: true,
  breastCheck: true,
};

// notifications.js reads and writes its cadence bookkeeping through storage.js; IndexedDB does not
// exist in node, so the import is swapped for a Map with the same two calls.
const memoryStore = {
  name: 'memory-store',
  setup(build) {
    build.onResolve({ filter: /storage\.js$/ }, () => ({ path: 'memory-store', namespace: 'mem' }));
    build.onLoad({ filter: /.*/, namespace: 'mem' }, () => ({
      contents: `const M = new Map();
        export const store = {
          get: async (k = 'profile') => (M.has(k) ? JSON.parse(JSON.stringify(M.get(k))) : null),
          set: async (v, k = 'profile') => { M.set(k, JSON.parse(JSON.stringify(v))); },
          clear: async () => { M.clear(); },
          _dump: () => Object.fromEntries(M),
        };`,
      loader: 'js',
    }));
  },
};

async function loadPwa() {
  const entry = `
    import * as E from './src/engine.js';
    import { notifEngine } from './src/notifications.js';
    import { store } from './src/storage.js';
    import { setLocale } from './src/format.js';
    import { registerBundle } from './src/i18n.js';
    import { registerContent } from './src/content-core.js';
    import { ACTION_CATALOG } from './src/daily-actions.js';
    import { CONTENT_AR } from './src/content.ar.js';
    import { CONTENT_UR } from './src/content.ur.js';
    import { CONTENT_PS } from './src/content.ps.js';
    import { CONTENT_EN } from './src/content.en.js';
    import { CONTENT_ES } from './src/content.es.js';
    import { CONTENT_FR } from './src/content.fr.js';
    import { CONTENT_HY } from './src/content.hy.js';
    globalThis.__notif = { E, notifEngine, store, setLocale, registerBundle, registerContent, ACTION_CATALOG,
      content: { ar: CONTENT_AR, ur: CONTENT_UR, ps: CONTENT_PS, en: CONTENT_EN, es: CONTENT_ES, fr: CONTENT_FR, hy: CONTENT_HY } };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic', plugins: [memoryStore],
    loader: { '.png': 'empty', '.webp': 'empty', '.svg': 'empty', '.mp3': 'empty', '.webm': 'empty' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__notif;
}

async function withClock(ms, fn) {
  const Real = Date;
  class Fixed extends Real {
    constructor(...args) { if (args.length) super(...args); else super(ms); }
    static now() { return ms; }
  }
  globalThis.Date = Fixed;
  try { return await fn(); } finally { globalThis.Date = Real; }
}

const isoOf = ms => new Date(ms).toISOString().slice(0, 10);

/** Per-patient inputs, varied by seed so every branch is reached by some patient; all written out. */
function inputsFor(seed, todayMs, E, catalogIds) {
  const today = isoOf(todayMs);
  const lastExport = seed % 3 === 0 ? 0 : seed % 3 === 1 ? todayMs - 70 * DAY_MS : todayMs - 5 * DAY_MS;
  const lastOpenedAt = seed % 4 === 0 ? 0 : seed % 4 === 1 ? todayMs - 6 * DAY_MS : todayMs - 1 * DAY_MS;
  const leftOptions = [30, 7, 0, 12, null];
  const left = leftOptions[seed % leftOptions.length];
  const doctorVisits = left === null ? [] : [E.addISO(today, -(E.DOCTOR_VISIT_INTERVAL_DAYS - left))];
  const breastCheckSince = seed % 2 === 0 ? E.addISO(today, -40) : null;
  const habitNudgeCandidateId = seed % 5 === 0 ? catalogIds[seed % catalogIds.length] : null;
  return { lastExport, lastOpenedAt, doctorVisits, breastCheckSince, habitNudgeCandidateId, twinGraceModeActive: seed % 10 === 5, breastChecks: [] };
}

export async function buildNotifGolden() {
  const P = await loadPwa();
  const { E, notifEngine, store, setLocale, registerBundle, registerContent } = P;
  const b = bundles();
  for (const l of LOCALES.slice(1)) { registerBundle(l, b[l]); registerContent(l, P.content[l]); }
  const catalogIds = P.ACTION_CATALOG.map(a => a.id);
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  const [y, m, d] = today.split('-').map(Number);
  const todayMs = Date.UTC(y, m - 1, d);
  const analyses = new Map(rich.cases.map(c => {
    const i = c.input;
    E.setToday(today);
    return [c.seed, E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents)];
  }));
  const daysOf = new Map(rich.cases.map(c => [c.seed, c.days]));

  // One check() call: a fresh store unless `keepStore`, the clock fixed at `hour`:30 of `iso`.
  const shown = [];
  globalThis.self = { registration: { showNotification: async (title, options) => { shown.push({ id: options.tag, title, body: options.body }); } } };
  async function run({ seed, iso, hour, settings, locale, inputs, keepStore = false }) {
    if (!keepStore) await store.clear();
    setLocale(locale);
    E.setToday(iso);
    shown.length = 0;
    const [yy, mm, dd] = iso.split('-').map(Number);
    const nowMs = Date.UTC(yy, mm - 1, dd, hour, 30);
    await withClock(nowMs, () => notifEngine.check(analyses.get(seed), daysOf.get(seed), { ...settings, breastCheckSince: inputs.breastCheckSince },
      inputs.doctorVisits, inputs.lastExport, inputs.lastOpenedAt, inputs.habitNudgeCandidateId, inputs.twinGraceModeActive, inputs.breastChecks));
    // The one push the native apps deliberately do not send (2026-11-28): its data-loss reason is a
    // browser's. Dropped here, with its toggle still ON in the inputs, so the native replay proves the
    // ports stay silent even when a restored PWA backup has it switched on.
    return { nowMs, shown: shown.filter(s => s.id !== 'stale_app_warning').map(s => ({ ...s })) };
  }
  const caseOf = (seed, iso, hour, settings, locale, inputs, r) =>
    ({ seed, today: iso, hour, nowMs: r.nowMs, locale, settings, ...inputs, shown: r.shown });

  const cases = [];
  try {
    for (const c of rich.cases) {
      const inputs = inputsFor(c.seed, todayMs, E, catalogIds);
      for (const hour of HOURS) {
        cases.push(caseOf(c.seed, today, hour, ALL_ON, 'fa', inputs, await run({ seed: c.seed, iso: today, hour, settings: ALL_ON, locale: 'fa', inputs })));
      }
    }
    // The PWA's own defaults (App.jsx's notifSettings) — what a user who never opened the settings gets.
    const DEFAULTS = { period: true, pms: false, ovulation: false, dailyLog: false, doctorVisit: true, dailyQuote: false,
      backupNudge: true, hideContent: true, staleAppWarning: true, coOccurrence: true, habitNudge: false, breastCheck: false };
    for (const c of rich.cases.slice(0, 40)) {
      const inputs = inputsFor(c.seed, todayMs, E, catalogIds);
      cases.push(caseOf(c.seed, today, 21, DEFAULTS, 'fa', inputs, await run({ seed: c.seed, iso: today, hour: 21, settings: DEFAULTS, locale: 'fa', inputs })));
    }
    // Her hours (2026-10-29): an earlier start, an earlier end and her own daily-log time, at the
    // hours on both sides of each boundary; then no evening limit at all, late at night.
    const HER_HOURS = { ...ALL_ON, reminderFrom: 7, reminderUntil: 21, dailyLogHour: 18 };
    for (const c of rich.cases.slice(0, 30)) {
      const inputs = inputsFor(c.seed, todayMs, E, catalogIds);
      for (const hour of [6, 7, 17, 18, 20, 21]) {
        cases.push(caseOf(c.seed, today, hour, HER_HOURS, 'fa', inputs, await run({ seed: c.seed, iso: today, hour, settings: HER_HOURS, locale: 'fa', inputs })));
      }
      const noLimit = { ...ALL_ON, reminderUntil: 24 };
      cases.push(caseOf(c.seed, today, 23, noLimit, 'fa', inputs, await run({ seed: c.seed, iso: today, hour: 23, settings: noLimit, locale: 'fa', inputs })));
    }
    for (const locale of LOCALES) {
      for (const c of rich.cases.slice(0, 24)) {
        const inputs = inputsFor(c.seed, todayMs, E, catalogIds);
        cases.push(caseOf(c.seed, today, 21, ALL_ON, locale, inputs, await run({ seed: c.seed, iso: today, hour: 21, settings: ALL_ON, locale, inputs })));
      }
    }

    // Multi-day runs: the store carries cadence state and the per-day de-dupe from one day to the next.
    const sequences = [];
    const withCo = rich.cases.filter(c => analyses.get(c.seed).clinicalCoOccurrence && !analyses.get(c.seed).developmentallyNormal);
    // 2026-12-05: one patient whose calendar-only, irregular, conservative window opens inside the run, so the
    // push golden holds the `feed.alert.fertileAlert.textIrregular` body (forecast.js fertileAlertTextKey).
    const irregularOpens = rich.cases.find(c => { const x = analyses.get(c.seed);
      return x.fertileWindowMode === 'conservative' && x.regularity === 'irregular' && x.ovulationStatus === 'early'
        && !x.predictionsSuspended && x.fertileStart > today && x.fertileStart < E.addISO(today, SEQUENCE_DAYS); });
    const picks = [...withCo.slice(0, 2), ...rich.cases.slice(0, 2), ...(irregularOpens ? [irregularOpens] : [])].filter((c, i, arr) => arr.indexOf(c) === i);
    for (const c of picks) {
      const base = inputsFor(c.seed, todayMs, E, catalogIds);
      const inputs = { ...base, lastExport: 0, habitNudgeCandidateId: catalogIds[0], twinGraceModeActive: false, breastCheckSince: E.addISO(today, -40) };
      await store.clear();
      const steps = [];
      for (let k = 0; k < SEQUENCE_DAYS; k++) {
        const iso = E.addISO(today, k);
        for (const hour of [10, 21]) {
          const r = await run({ seed: c.seed, iso, hour, settings: ALL_ON, locale: 'fa', inputs, keepStore: true });
          steps.push({ today: iso, hour, nowMs: r.nowMs, shown: r.shown });
        }
      }
      sequences.push({ seed: c.seed, locale: 'fa', settings: ALL_ON, ...inputs, steps });
    }
    return JSON.stringify({ generatedBy: 'scripts/native-parity-notif-golden.mjs', today, cases, sequences }, null, 1) + '\n';
  } finally {
    E.setToday(null);
    setLocale('fa');
    delete globalThis.self;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(NOTIF_GOLDEN_PATH, await buildNotifGolden());
  console.log(`wrote ${NOTIF_GOLDEN_PATH}`);
}
