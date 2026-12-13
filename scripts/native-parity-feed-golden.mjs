// Golden vectors for the native notification centre, written by the PWA's own feed.js.
//   node scripts/native-parity-feed-golden.mjs
// writes test/fixtures/native-parity/feed-golden.json. For each of the 120 rich-golden patients it
// runs analyze() and feed.js notifItemsForToday() at two clocks (08:30, before the 09:00 and 20:00
// gates, and 21:30, after both), with a visit-due flag and a last-backup age varied by seed, and
// records every card in order: id, tone, icon, title, text, action, actionLabel. The native FeedModel
// suites (FeedModelGoldenTest.kt, FeedModelGoldenTests.swift) must produce the same cards. Nearly all
// of this copy is clinician-reviewed; the conditions for each card are the reviewed part.
// The daily quote (off by default) is on for odd seeds, so its card and its hour gate are covered too.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';

process.env.TZ = 'UTC';
const ROOT = new URL('..', import.meta.url).pathname;
export const FEED_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/feed-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;
const DAY_MS = 86_400_000;
export const HOURS = [8, 21];

async function loadPwa() {
  const entry = `
    import * as E from './src/engine.js';
    import { notifItemsForToday } from './src/feed.js';
    import { setLocale } from './src/format.js';
    globalThis.__feed = { E, notifItemsForToday, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.png': 'empty', '.webp': 'empty', '.svg': 'empty', '.mp3': 'empty', '.webm': 'empty' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__feed;
}

/** The per-case inputs the native side rebuilds from the same rule. */
export function inputsFor(seed, nowMs) {
  const lastExportMillis = seed % 3 === 0 ? null : seed % 3 === 1 ? nowMs - 70 * DAY_MS : nowMs - 5 * DAY_MS;
  return { visitDue: seed % 4 === 0, lastExportMillis };
}

function withClock(ms, fn) {
  const Real = Date;
  class Fixed extends Real {
    constructor(...args) { if (args.length) super(...args); else super(ms); }
    static now() { return ms; }
  }
  globalThis.Date = Fixed;
  try { return fn(); } finally { globalThis.Date = Real; }
}

export async function buildFeedGolden() {
  const { E, notifItemsForToday, setLocale } = await loadPwa();
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const [y, m, d] = today.split('-').map(Number);
  const cases = [];
  for (const c of rich.cases) {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    for (const hour of HOURS) {
      const nowMs = Date.UTC(y, m - 1, d, hour, 30);
      const { visitDue, lastExportMillis } = inputsFor(c.seed, nowMs);
      const dailyQuote = c.seed % 2 === 1;
      const items = withClock(nowMs, () => notifItemsForToday(a, c.days, today, visitDue, 'jalali', { dailyQuote }, lastExportMillis));
      cases.push({ seed: c.seed, hour, nowMs, visitDue, lastExportMillis, dailyQuote,
        items: items.map(it => ({ id: it.id, tone: it.tone, icon: it.icon, title: it.title, text: it.text, action: it.action ?? null, actionLabel: it.actionLabel ?? null })) });
    }
  }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-feed-golden.mjs', today, locale: 'fa', cases }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(FEED_GOLDEN_PATH, await buildFeedGolden());
  console.log(`wrote ${FEED_GOLDEN_PATH}`);
}
