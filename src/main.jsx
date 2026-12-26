import React from 'react';
import ReactDOM from 'react-dom/client';
import { Root } from './Root.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { store } from './storage.js';
import { registerBundleLoader } from './i18n.js';
import { createControllerChangeHandler } from './swReload.js';
import { applyAppIcon } from './appIcon.js';
import './index.css';

// THE APP'S locale loaders. `i18n.js` deliberately contains no `import()` of its own — see its
// BUNDLE_LOADERS comment for why (vite-plugin-pwa inlines every dynamic import in the service
// worker's graph, which put all seven bundles inside sw.js). Registering them here keeps the app on
// bundler-managed chunks with content hashing, while sw.js registers `fetch` loaders instead.
//
// Written out LITERALLY rather than from a template (``import(`./messages.${loc}.js`)``): a
// computed specifier makes the bundler emit every matching file as a chunk and blinds the static
// scanner, the same rule format.js's month keys and symptoms.jsx's `labelKey` already follow.
//
// Persian too, since 2026-11-16. In this build i18n.js's static import of `messages.fa.js` is
// served the generated boot subset (vite.config.js, `serveFaBootSubsetToTheApp`); THIS import is
// not from i18n.js, so it gets the real file, as its own chunk off the first-paint path. App.jsx
// starts it on mount and holds every onboarded screen on the splash until it settles.
registerBundleLoader('fa', () => import('./messages.fa.js').then(m => m.MESSAGES_FA));
registerBundleLoader('ar', () => import('./messages.ar.js').then(m => m.MESSAGES_AR));
registerBundleLoader('ur', () => import('./messages.ur.js').then(m => m.MESSAGES_UR));
registerBundleLoader('ps', () => import('./messages.ps.js').then(m => m.MESSAGES_PS));
registerBundleLoader('en', () => import('./messages.en.js').then(m => m.MESSAGES_EN));
registerBundleLoader('es', () => import('./messages.es.js').then(m => m.MESSAGES_ES));
registerBundleLoader('fr', () => import('./messages.fr.js').then(m => m.MESSAGES_FR));
registerBundleLoader('hy', () => import('./messages.hy.js').then(m => m.MESSAGES_HY));

// THE APP'S per-locale CONTENT loaders (2026-09-13) — the guides, self-checks and daily-quote pool
// that deliberately live outside the t() key system (content.jsx's header, points 1-4). Same shape
// and same reasoning as the message loaders above: `content.jsx` contains no `import()` of its own
// because sw.js reaches it through notifications.js, and vite-plugin-pwa inlines every dynamic
// import in the service worker's graph. Written out LITERALLY rather than from a template, for the
// same reason the message loaders are.
//
// Persian is absent on purpose: `content.fa.js` is statically imported by content.jsx as the
// synchronous fallback, so there is nothing to load.
//
// Registered when App.jsx arrives, not at startup (2026-11-17): importing content.jsx here would
// put it and content.fa.js back in front of the first paint. content.jsx is in App.jsx's graph, so
// importing it beside App.jsx costs no extra fetch, and Root.jsx renders <App/> only after this ran.
function registerContentLoaders(registerContentLoader) {
  registerContentLoader('ar', () => import('./content.ar.js').then(m => m.CONTENT_AR));
  registerContentLoader('ur', () => import('./content.ur.js').then(m => m.CONTENT_UR));
  registerContentLoader('ps', () => import('./content.ps.js').then(m => m.CONTENT_PS));
  registerContentLoader('en', () => import('./content.en.js').then(m => m.CONTENT_EN));
  registerContentLoader('es', () => import('./content.es.js').then(m => m.CONTENT_ES));
  registerContentLoader('fr', () => import('./content.fr.js').then(m => m.CONTENT_FR));
  registerContentLoader('hy', () => import('./content.hy.js').then(m => m.CONTENT_HY));
}

// App.jsx is NOT imported statically (2026-11-17): Root.jsx draws onboarding on a clean first run
// while it loads, and holds everyone else on the splash until it has. See Root.jsx's header.
const startAppLoad = () => Promise.all([import('./App.jsx'), import('./content.jsx')])
  .then(([app, content]) => { registerContentLoaders(content.registerContentLoader); return app; });
// The first attempt starts HERE, before React has rendered anything: a returning user waits for
// App.jsx on the splash, and starting it from Root's effect instead cost her a render's worth of
// time (measured ~80 ms on a throttled phone profile). Root's retries call loadApp again and get a
// fresh attempt.
let firstAppLoad = startAppLoad();
const loadApp = () => {
  const attempt = firstAppLoad || startAppLoad();
  firstAppLoad = null;
  return attempt;
};

// The «د» choice (Settings › «آیکون برنامه», src/appIcon.js) swaps the head's icon links before anything
// else runs; index.html ships the mascot's.
applyAppIcon();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Root loadApp={loadApp}/>
    </ErrorBoundary>
  </React.StrictMode>,
);

// فعال‌سازی حالت آفلاین (Service Worker)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((reg) => {
        // Explicitly force a fresh update check on every load (added 2026-08-08). The browser's
        // own automatic update check is throttled to roughly once per 24h per origin — a phone
        // that already opened the app once today would NOT pick up a same-day fix even after
        // being reopened, since "reopen" alone doesn't force a fresh fetch of sw.js past that
        // throttle. Found this the hard way shipping the push-relay permission-gate fix: 5 of 6
        // test phones stayed on the stale worker despite being told to reopen the app, because
        // they'd already opened it once earlier that day. reg.update() is a page-initiated check,
        // not the browser's own periodic one, so it isn't subject to that same throttle — the
        // fetch for sw.js itself is spec-required to bypass the HTTP cache for this call.
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });

  // The SW uses skipWaiting()+clients.claim() (src/sw.js), so a new version can take control of
  // an already-open tab mid-session, and the already-mounted React tree would keep running old JS
  // against a possibly-new schema. The handler reloads once on an UPDATE, after pending IndexedDB
  // writes commit, and never on the first-ever install's claim. Rules and history: swReload.js.
  // `hadController` must be read HERE, before registration, while it still describes how this
  // page was loaded.
  navigator.serviceWorker.addEventListener('controllerchange', createControllerChangeHandler({
    hadController: !!navigator.serviceWorker.controller,
    waitForPendingWrites: () => store.waitForPendingWrites(),
    reload: () => window.location.reload(),
  }));
}