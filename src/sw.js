/* Dashtan service worker — vite-plugin-pwa "injectManifest" build.
   `self.__WB_MANIFEST` is replaced at build time with the content-hashed list of every file in
   the production bundle (app JS/CSS, index.html, fonts, icons), so the app is precached and works
   fully offline from the FIRST install — no more guessing hashed filenames by hand. Dashtan's own
   local-notification / push handlers are kept verbatim below. */
import { precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { analyze, sanitizeDays, sanitizeNotifRead, sanitizeProfile, sanitizeVisits, sanitizeContraceptionHistory, sanitizeMenarcheApprox, sanitizePostpartumHistory, sanitizePregnancyHistory } from './engine.js';
import { store } from './storage.js';
import { sanitizeBreastChecks } from './breastCheck/breastCheck.js';
import { diff, setLocale, todayISO } from './format.js';
import { notifItemsForToday } from './feed.js';
import { profileProposals } from './profileControls.js';
import { ensureBundle, registerBundleLoader, registerBundle, isBundleLoaded, t } from './i18n.js';
import { SW_MESSAGES_FA } from './messages.sw.fa.js';
import { makeCachedJsonLoader } from './swJsonLoader.js';
import msgsArUrl from './messages/ar.json?url';
import msgsUrUrl from './messages/ur.json?url';
import msgsPsUrl from './messages/ps.json?url';
import msgsEnUrl from './messages/en.json?url';
import msgsEsUrl from './messages/es.json?url';
import msgsFrUrl from './messages/fr.json?url';
import msgsHyUrl from './messages/hy.json?url';

// THE SERVICE WORKER'S locale loaders — `fetch`, not `import()`, and that is the entire reason this
// file looks like this (2026-09-12).
//
// vite-plugin-pwa's injectManifest build hardcodes `output.inlineDynamicImports: true`, so ANY
// dynamic import reachable from sw.js is inlined into it. With the loaders living in i18n.js, all
// seven message bundles ended up here: 1.7 MB and ~9,000 keys, re-parsed every time the service
// worker starts — every push, every periodic background sync — on the phones least able to afford
// it. A `?url` import is the one form that survives: it emits a hashed asset and yields its URL,
// leaving the data out of this file entirely.
//
// `caches.match` first, network second, and a successful fetch is written into the locale cache by
// the loader itself — see `swJsonLoader.js` for why the runtime route could never do that (until
// 2026-10-06 this comment claimed it did, and an offline phone fell back to Persian every time). A
// miss is not an error: ensureBundle resolves false and t() falls back to Persian, which is the
// same degradation a missing key already produces and far better than a notification that never
// fires.
const swBundleLoader = url => makeCachedJsonLoader(url, { cachesApi: caches, fetchFn: fetch });
registerBundleLoader('ar', swBundleLoader(msgsArUrl));
registerBundleLoader('ur', swBundleLoader(msgsUrUrl));
registerBundleLoader('ps', swBundleLoader(msgsPsUrl));
registerBundleLoader('en', swBundleLoader(msgsEnUrl));
registerBundleLoader('es', swBundleLoader(msgsEsUrl));
registerBundleLoader('fr', swBundleLoader(msgsFrUrl));
registerBundleLoader('hy', swBundleLoader(msgsHyUrl));

// THE PERSIAN FALLBACK — a generated SUBSET, statically imported (2026-09-13).
//
// Persian is `t()`'s fallback for every other locale, so unlike the six loaders above it cannot be
// fetched: a cache miss on a phone that is offline would render raw keys («notif.periodAlert.title»)
// on the lock screen of the majority user. It also cannot be the whole bundle — that is 292 kB and
// 1,862 keys re-parsed on every push and every periodic background sync, to render a notification
// that touches about 240 of them. So it is a static import of a generated projection:
// `scripts/build-sw-messages.cjs` walks THIS file's module graph and keeps every key the worker can
// reach (239 of 1,862, ~38 kB). `test/sw-messages-subset.test.js` regenerates and diffs, so the
// file cannot drift from the source bundle.
//
// vite.config.js's `buildPlugins.vite` plugin stubs `messages.fa.js` out of i18n.js FOR THIS BUILD
// ONLY, which is what makes the saving real; without it both copies would ship. The app build and
// all 115 test files are untouched by that stub and still see the full bundle.
//
// GUARDED because the stub does not apply outside the service-worker build: in a test that imports
// this module, i18n.js already holds the COMPLETE Persian bundle, and an unconditional
// registerBundle would quietly downgrade it to these 239 keys.
if (!isBundleLoaded('fa')) registerBundle('fa', SW_MESSAGES_FA);

// THE SERVICE WORKER'S per-locale CONTENT — the daily-quote pool only, fetched (2026-10-06).
//
// The background daily-quote push is the one thing here that reads a content module, and it reads
// one field: `DAILY_QUOTES`. Until 2026-10-06 this block statically imported all six non-Persian
// `content.??.js` modules — every guide and self-check in six languages, parsed on every push — to
// render one quote, because an `import()` in this graph is inlined by vite-plugin-pwa's
// injectManifest build. Now `scripts/build-sw-quotes.cjs` projects each module's quotes into
// `quotes/quotes.??.json` (verbatim, no reviewed file touched; `test/sw-quotes-subset.test.js`
// regenerates and diffs) and this worker fetches the one she reads through the same `?url` route
// the message bundles use.
//
// What a locale registered here holds is `{ DAILY_QUOTES }` and nothing else, so no other content
// getter may be reachable from this worker; the same test walks the graph and fails if one is.
//
// A fetch that fails is NOT allowed to become a Persian quote for a non-Persian user — that would
// be a wrong-language lock-screen notification, not the usual degraded fallback.
// runBackgroundNotifCheck turns the daily quote off for that run instead; `fire()` de-dupes per
// day, so a later wake-up the same day can still deliver it.
import { registerContentLoader, ensureContent } from './content-core.js';
import quotesArUrl from './quotes/quotes.ar.json?url';
import quotesUrUrl from './quotes/quotes.ur.json?url';
import quotesPsUrl from './quotes/quotes.ps.json?url';
import quotesEnUrl from './quotes/quotes.en.json?url';
import quotesEsUrl from './quotes/quotes.es.json?url';
import quotesFrUrl from './quotes/quotes.fr.json?url';
import quotesHyUrl from './quotes/quotes.hy.json?url';
const swQuotesLoader = url => {
  const load = makeCachedJsonLoader(url, { cachesApi: caches, fetchFn: fetch });
  return async () => ({ DAILY_QUOTES: (await load()).DAILY_QUOTES });
};
registerContentLoader('ar', swQuotesLoader(quotesArUrl));
registerContentLoader('ur', swQuotesLoader(quotesUrUrl));
registerContentLoader('ps', swQuotesLoader(quotesPsUrl));
registerContentLoader('en', swQuotesLoader(quotesEnUrl));
registerContentLoader('es', swQuotesLoader(quotesEsUrl));
registerContentLoader('fr', swQuotesLoader(quotesFrUrl));
registerContentLoader('hy', swQuotesLoader(quotesHyUrl));
import { notifEngine } from './notifications.js';
import { pushSubscribeOptions, registerWithRelay, unregisterFromRelay } from './pushRelay.js';

self.skipWaiting();

// Precache the whole built shell + hashed assets + fonts (manifest injected by vite-plugin-pwa).
precacheAndRoute(self.__WB_MANIFEST);

// SPA: every navigation is served from the precached index.html (works offline).
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// Wiki article data — fetched on demand, then cached forever (2026-08-30). Deliberately NOT in the
// precache manifest (see vite.config.js's globIgnores for the size argument): these two chunks are
// ~550 kB combined, the tab is off by default, and only one locale is ever read. CacheFirst because
// the content is content-hashed — a changed article ships as a new filename, so a cached entry can
// never be stale, and there is no revalidation to pay for on a slow connection.
registerRoute(({ url }) => /\/assets\/wiki\.[a-z]{2}-[A-Za-z0-9_-]+\.js$/.test(url.pathname),
  new CacheFirst({ cacheName: 'dashtan-wiki-v1' }));

// Per-locale assets the app or this worker fetches on demand and that are deliberately outside the
// precache manifest: the screening instruments, the app's message chunks, its per-locale CONTENT
// chunks (the guides, self-checks and daily-quote pool -- added 2026-09-13), the breast self-check
// guide's non-Persian chunks (breastGuide.??, 2026-09-26), and THIS worker's own
// JSON copies of the message bundles (2026-09-12). Same CacheFirst argument as the wiki rule above
// — every one is content-hashed, so a cached entry can never be stale and there is nothing to
// revalidate on a slow connection.
//
// ⚠️ The JSON half of this rule never sees this worker's OWN fetches of those JSON files — a fetch
// made by the service worker does not pass through its own fetch handler, and the page never
// requests them. What keeps the background path working offline is `swJsonLoader.js` writing them
// into this same cache (2026-10-06). The rule stays for any page-side fetch of the same assets.
registerRoute(({ url }) => /\/assets\/(screening|messages|content|breastGuide)\.[a-z]{2}-[A-Za-z0-9_-]+\.js$/.test(url.pathname)
    || /\/assets\/(ar|ur|ps|en|es|fr|hy)-[A-Za-z0-9_-]+\.json$/.test(url.pathname),
  new CacheFirst({ cacheName: 'dashtan-locale-v1' }));

// Yoga pose images — fetched on first view of the Games tab's YogaFlow screen, then cached forever
// (2026-09-13). Deliberately NOT in the precache manifest (see vite.config.js's globIgnores for the
// size argument): five images (PNG until 2026-10-06, WebP since) for ONE screen inside a
// lazily-loaded tab, paid at install
// time by every user on the slow or filtered connection this app is built for. CacheFirst for the
// same reason as the two rules above — the filenames are content-hashed, so a cached entry can
// never be stale and there is nothing to revalidate.
//
// The honest cost, stated the same way the wiki exclusion states its own: the poses do not render
// offline until she has opened that screen once. The `<img>` tags carry width/height, so a missing
// image leaves its reserved box rather than reflowing the card.
registerRoute(({ url }) => /\/assets\/pose-[A-Za-z0-9_-]+\.webp$/.test(url.pathname),
  new CacheFirst({ cacheName: 'dashtan-pose-v1' }));

// Ambient recordings (2026-10-09) — same argument as the poses: ~1.8 MB (Opus) for one optional player,
// fetched on first play and cached forever (content-hashed names). AmbientPlayer fetch()es the whole
// file and decodes it, so there are no Range requests for CacheFirst to mishandle. Until the first
// fetch succeeds, the player falls back to its synthesized version of the track.
registerRoute(({ url }) => /\/assets\/ambient-[a-z]+-[A-Za-z0-9_-]+\.(?:mp3|webm)$/.test(url.pathname),
  new CacheFirst({ cacheName: 'dashtan-ambient-v1' }));

// The Calendar mascot's tap-sequence drawings (2026-11-23): outside the precache (see vite.config.js's
// globIgnores), cached on first use. Content-hashed names, so CacheFirst can never serve a stale one.
registerRoute(({ url }) => /\/assets\/char-tap\.[a-z0-9-]+-[A-Za-z0-9_-]+\.js$/.test(url.pathname),
  new CacheFirst({ cacheName: 'dashtan-character-v1' }));

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* ── Push / local notifications (unchanged from the hand-written SW) ───────── */

// 1. Local push triggers posted from the app.
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'LOCAL_PUSH') {
    if (!e.data.payload) return; // malformed message — nothing to show
    const { title, options } = e.data.payload;
    e.waitUntil(self.registration.showNotification(title, options));
  }
});

// 2. Standard push event — now live (added 2026-08-06, push-relay/). Deliberately does NOT trust
// e.data's title/body even though the relay happens to send some payload (see push-relay/'s
// GENERIC_PAYLOAD comment): the whole point of the relay design is that the server never knows
// what, if anything, should be shown, so every push is treated as a content-free wake-up signal
// and handled by the exact same on-device decision path as the Periodic-Background-Sync check
// below (runBackgroundNotifCheck — reads real cycle data from local IndexedDB, decides locally).
// A real per-notification payload was the original speculative design here ("in case a backend
// is added later") before that backend's actual privacy design was settled; keeping the old
// data-driven path alongside this one would have been two different, inconsistently-private ways
// to show the same notifications, so it was replaced rather than kept as a second branch.
self.addEventListener('push', (e) => {
  // Diagnostic escape hatch (added 2026-08-08): a real push arriving but never resulting in a
  // visible notification could mean the SW/permission/showNotification mechanics are broken, OR
  // it could mean runBackgroundNotifCheck() correctly decided nothing is due (or was suppressed
  // by the once-per-day dedupe in notifications.js's fire()) — those are very different problems
  // and neither the server nor the maintainers can tell them apart from "no notification appeared". This
  // branch only triggers on an explicit `_dashtanRawTest` marker sent by push-relay's own
  // `/send-test?raw=1` admin endpoint (curl + the admin secret — never reachable by an ordinary
  // subscriber or by the daily cron), and shows a notification unconditionally, bypassing due-date
  // logic AND the dedupe entirely, to isolate "can this phone show a push notification at all"
  // from "does this phone currently have anything due". Every other push (the daily cron, and a
  // plain /send-test) still carries no usable payload and still goes through the real check below
  // exactly as before — this diagnostic path changes nothing about the production/privacy design.
  let data = null;
  try { data = e.data ? e.data.json() : null; } catch { /* not JSON or no payload — normal case */ }
  if (data && data._dashtanRawTest) {
    // The relay's RAW_TEST_PAYLOAD always carries its own Persian title and body (and dir/lang
    // below describe THAT payload, not her locale). The fallbacks only cover a hand-made payload
    // missing a field: the app's generic title, and an empty body — this path proves the phone can
    // show a notification at all, so it needs no copy of its own (2026-10-06; Persian literals
    // were here before).
    e.waitUntil(self.registration.showNotification(data.title || t('notif.hideContent.title'), {
      body: data.body || '',
      icon: '/icon-192x192.png',
      badge: '/badge-96x96.png',
      tag: 'raw-test',
      dir: 'rtl',
      lang: 'fa'
    }));
    return;
  }
  e.waitUntil(runBackgroundNotifCheck());
});

// 2b. The browser replaced or expired this device's push subscription (2026-10-06). Without this
// the relay kept only the dead endpoint, pruned it on the next 404/410, and the device received
// nothing until she next opened the app (App.jsx's subscribe effect re-registers on open). The
// Cloudflare dashboard showed the relay's live subscriptions falling by about a third in a month.
// Skipped when nothing is saved yet (the app subscribes only after onboarding) or when she has
// switched the relay off.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil(reRegisterPushSubscription(e.oldSubscription, e.newSubscription));
});

async function reRegisterPushSubscription(oldSubscription, newSubscription) {
  const profile = await store.get();
  if (!profile || profile.notifSettings?.pushRelay === false) return;
  let subscription = newSubscription;
  if (!subscription) {
    try { subscription = await self.registration.pushManager.subscribe(pushSubscribeOptions()); }
    catch { return; } // e.g. permission revoked: the open app's effect reports it
  }
  await registerWithRelay(subscription);
  if (oldSubscription && oldSubscription.endpoint !== subscription.endpoint) {
    await unregisterFromRelay(oldSubscription.endpoint);
  }
}

// 3. Notification click — focus an open tab or open the app.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const notifTag = e.notification.tag;
  // Every notification routes somewhere (2026-09-20, test-user report). It used to be only the
  // backup nudge; everything else merely focused the app, which dropped the user on whatever tab
  // she happened to leave open — she had tapped a notification and the app acted as if she had
  // not. NotifCenter is the one surface that holds the full text of what was sent, so it is the
  // right default. The backup nudge keeps its more specific destination: it points at a control,
  // not at a message, and its own row is more useful than the message about it.
  // KNOWN_TAB_IDS in App.jsx already includes 'notifications' — it is a real tab reached from the
  // header bell, not an overlay, so goTab() can land on it like any other.
  // The breast self-check reminder (2026-09-26) opens its own page: the notification says only
  // "the monthly check you set up", so landing on a list of messages would make her hunt for what
  // it meant. The app's PIN lock still applies before the page shows.
  const deepLink = notifTag === 'backup_nudge'
    ? { tab: 'data', row: 'backup' }
    : notifTag === 'breast_check'
      ? { tab: 'breastcheck' }
      : { tab: 'notifications' };
  const targetUrl = deepLink ? `/?tab=${deepLink.tab}&row=${deepLink.row}` : '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        // startsWith(origin) avoids accidentally focusing an unrelated tab that merely
        // contains a '/' in its URL (which every URL does).
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          // postMessage, NOT client.navigate(). `navigate()` on an already-open tab is a full page
          // RELOAD, and this app cannot afford one here for two separate reasons. Threat model:
          // the rule "no sudden visible state jumps — avoid full-page reloads" is about tells,
          // and an app that reloads and jumps tabs by itself in front of whoever is holding the
          // phone is exactly that. Data: a reload drops whatever DayEditor's 600 ms debounced
          // note-save has not flushed yet — the note-loss bug fixed on 2026-08-22, reintroduced
          // through a different door. A message lets the page route itself in React, with no
          // navigation at all; App.jsx's listener is beside the URL-param reader.
          if (deepLink) client.postMessage({ type: 'dashtan-navigate', ...deepLink });
          return client.focus();
        }
      }
      // No open tab to message, so the route has to travel in the URL. App.jsx strips it back out
      // on read — see the `replaceState` there for why leaving it in the address bar was a bug.
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

/* ── Background notification check (shared by Periodic Background Sync and the push handler
   above, added 2026-08-06) ────────────────────────────────────────────────────────────────────
   Root cause of "notifications don't arrive until the app is opened": notifEngine.check() was
   ONLY ever invoked from App.jsx's React effect — once on mount, then every hour via
   setInterval(check, 3600000). Both only run while the page's JS is alive. Mobile browsers —
   especially the aggressive OEM background-killers this app's target phones already have to work
   around (see AGENTS.md's storage-durability section on Samsung Device Care) — suspend or kill a
   backgrounded tab/installed-PWA quickly, so the hourly poll simply stops running. Nothing fires
   again until the user reopens the app, and even that reopen-time check() can miss the alert: the
   conditions it checks are live/instantaneous (e.g. `a.daysToNext === 1`), not "did this become
   true at some point while closed", so by the time she looks the window has often already passed.

   Real Web Push needs a server to send the push message, which this app deliberately doesn't have
   (no network calls, no accounts — see AGENTS.md's header). Periodic Background Sync is the one
   browser API that lets an INSTALLED PWA wake its own service worker on a schedule with no server
   involved at all, which matches the privacy model exactly — the check below runs entirely
   on-device, same as everything else in this app.

   Caveats, disclosed here rather than left implicit: Chrome/Edge on Android only (confirmed
   against Chrome for Developers' own docs, 2026-08 — no Firefox, no iOS Safari; those users still
   rely on the foreground heartbeat, unchanged); only fires for an installed ("Add to Home
   Screen") PWA with enough site-engagement for the browser to grant the permission (no user-facing
   prompt — silently granted or not); and `minInterval` below is a MINIMUM ask, not a promise —
   actual wake cadence is opportunistic and entirely browser-decided. This is a large improvement
   over "only when opened", not a guarantee of exact-day delivery. (The Notification Triggers API —
   showTrigger/TimestampTrigger — would have given exact per-notification timestamps with no
   server either, but Chrome shelved that proposal without shipping it to stable; not usable here.)

   Addendum, same day: the 'push' event handler above now also calls this same function, backing
   an OPT-IN (default off) real Web Push path via the Cloudflare Worker in push-relay/ — see that
   directory's own README. That path reaches
   Firefox and installed-PWA iOS Safari, neither of which support Periodic Background Sync at all,
   and is server-triggered rather than browser-opportunistic. It does NOT survive a connectivity
   blackout — push delivery's last hop is always through the browser vendor's own foreign
   infrastructure (FCM/Mozilla/Apple) regardless of where the relay is hosted — so it's a
   normal-times reliability layer on top of the sync path above, not a replacement for it.

   The four blocks below (notifSettings default-merge, postpartum, contraceptionForEngine,
   contraceptionEvents) mirror App.jsx's own construction of the same values field-for-field —
   see App.jsx's notifSettings load-merge (~line 147) and the postpartum/contraceptionForEngine/
   contraceptionEvents useMemos (~lines 367–378). This runs from the raw persisted profile blob
   instead of App.jsx's already-split-out React state, so it can't just reuse that code directly;
   keep the two in sync if either changes — same kind of documented gotcha as the duplicated date
   helpers in engine.js/format.js (see AGENTS.md). */
async function runBackgroundNotifCheck() {
  const profile = await store.get();
  if (!profile) return; // nothing saved yet — nothing to check

  // The service worker is a SEPARATE JS realm from the page: format.js's module-level locale
  // starts at its default here no matter what the open tab was set to, so it has to be applied
  // from storage on every run or a background notification renders in Persian for a user who
  // switched languages. Same reason `notifSettings` is re-read above rather than passed in.
  // Defensive: an unknown value would make setLocale throw and kill the whole check, and a
  // notification in the wrong language is a far smaller failure than no notification at all.
  // `ensureBundle` is awaited because the bundles are fetched on demand as of 2026-09-12 and this
  // realm starts with Persian only — without it a background notification for an English user
  // would render every key through the fa fallback. It never rejects, so a failed fetch (the very
  // situation a background run is most likely to hit) degrades to Persian instead of killing the
  // check, which is the same trade-off the setLocale line below already documents.
  try { if (profile.locale) { await ensureBundle(profile.locale); setLocale(profile.locale); } } catch { /* keep the default */ }
  // Her locale's quote pool (see the content block at the top). `false` means it could not be
  // loaded, and then this run sends no daily quote rather than a Persian one.
  const quotesReady = profile.locale ? await ensureContent(profile.locale) : true;

  const days = sanitizeDays(profile.days || {});
  const notifSettings = {
    // Field for field App.jsx's defaults (test/sw-notif-defaults.test.js). Until 2026-11-14 this
    // lacked `coOccurrence: true`, so for a stored profile without that key the open app sent the
    // co-occurrence alert and the background check never did.
    period: true, pms: false, ovulation: false, dailyLog: false, doctorVisit: true,
    dailyQuote: false, backupNudge: true, hideContent: true, pushRelay: true, staleAppWarning: true,
    coOccurrence: true, habitNudge: false, breastCheck: false, breastCheckSince: null,
    ...(profile.notifSettings || {}),
    ...(quotesReady ? {} : { dailyQuote: false })
  };
  // history (2026-10-14): a past delivery must reach rawIntervals' exclusion even after
  // postpartumSince is cleared — App.jsx builds it the same way. Without it the background check
  // counted the pregnancy gap as a cycle and disagreed with the open app.
  const postpartumHistory = sanitizePostpartumHistory(profile.postpartumHistory || []);
  const postpartum = (profile.postpartumSince || postpartumHistory.length)
    ? { since: profile.postpartumSince || null, breastfeeding: profile.postpartumBreastfeeding === true, history: postpartumHistory }
    : null;
  const contraceptionForEngine = {
    ...(profile.contraception || {}),
    history: sanitizeContraceptionHistory(profile.contraceptionHistory || [])
  };
  const contraceptionEvents = {
    emergencyContraception: profile.emergencyContraception || null,
    missedDose: profile.missedContraceptionDose || null
  };
  const doctorVisits = sanitizeVisits(profile.doctorVisits || []);

  const a = analyze(
    days,
    profile.trackingGoal || 'track',
    profile.cycleStage || null,
    profile.perimenopauseFlag === true,
    postpartum,
    profile.pregnantSince || null,
    contraceptionForEngine,
    contraceptionEvents,
    // menarcheApprox (added 2026-08-16) — MUST be passed here too. It anchors
    // developmentallyNormal, which sets the irregularity band (21-45 vs 24-38); omitting it would
    // make the background check compute a different band from the foreground and fire (or fail to
    // fire) notifications the open app disagrees with. `profile` is the stored blob this whole
    // function reads from, and `profile.profile` is the user-profile object inside it — awkward,
    // but renaming the outer one is a bigger change than this comment.
    sanitizeMenarcheApprox(profile.profile?.menarcheApprox),
    // pregnancyHistory (added 2026-09-24) — excludes an ended pregnancy's intervals from the same
    // statistics the foreground uses, so a background period reminder agrees with the open app.
    sanitizePregnancyHistory(profile.pregnancyHistory || []),
    // intents (added 2026-10-08) — the fertile window's mode (engine.js fertileWindowModeFor). Nothing
    // in the background check paints the window today, but the two call sites stay identical so the
    // first consumer that does cannot disagree with the open app.
    Array.isArray(profile.profile?.intents) ? profile.profile.intents : null
  );

  // lastOpenedAt (added 2026-08-22) backs the staleAppWarning notification — see notifications.js's
  // own comment and App.jsx's lastOpenedAt comment for the full trace (a real user's Samsung phone
  // wiped all data after ~7 days unopened; this is the alert meant to catch her before that
  // window closes). This is the ONE call site that matters most for it: the background path is the
  // only one that can ever run while she genuinely hasn't opened the app.
  // Digital Twin plan Section 6 (2026-09-21): habit-nudge is deliberately NOT wired into the
  // background/closed-app path yet. Building it here would mean this service worker reading
  // the separate 'twin' IndexedDB key, running computeHabitWeights/pickHabitNudgeCandidate, and
  // passing test/sw-bundle-weight.test.js with digital-twin.js's extra weight added to this
  // bundle — real scope, not a quick add, and out of scope for this pass. Passing null/false
  // explicitly (not omitting the args) so this is a stated decision, not a silent gap: habit
  // nudges only fire while the app is open in the foreground (App.jsx's own heartbeat), same
  // reach as the co-occurrence alert had before background delivery was added for it.
  // breastChecks (added 2026-09-26): the same REAL archive App.jsx's heartbeat passes, so the
  // background reminder agrees with the open app about whether this window's check is done.
  // bell (2026-12-23): the notification centre's cards, built as App.jsx builds them, so the push and the bell agree. The
  // visit and breast-check cards are left out: they have their own pushes above.
  const today = todayISO();
  const cards = notifItemsForToday(a, days, today, false, profile.calSystem || 'jalali', notifSettings, profile.lastExport || 0,
    profileProposals(sanitizeProfile(profile.profile), a, today, diff));
  await notifEngine.check(a, days, notifSettings, doctorVisits, profile.lastExport || 0, profile.lastOpenedAt || 0, null, false,
    sanitizeBreastChecks(profile.breastChecks || []), profile.profileName || '', { cards, read: sanitizeNotifRead(profile.notifRead || {}) });
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'dashtan-notif-check') e.waitUntil(runBackgroundNotifCheck());
});
