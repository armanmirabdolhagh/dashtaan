// What main.jsx renders (2026-11-17). On a CLEAN first run it draws onboarding at once, while App.jsx
// — with components.jsx, the engine and every screen — is still loading. Everyone else waits on the
// splash for App.jsx, exactly as before.
//
// WHY. Lighthouse's LCP element on a first visit is the onboarding text, and it could not paint until
// App.jsx's whole graph had downloaded (≈240 kB gzip with React and the CSS). Onboarding needs a small
// fraction of that: Onboarding.jsx, profileControls.js, pickers.jsx, installPrompt.jsx, format, i18n.
// Measured: the PWA web.dev audit, fifth pass.
//
// App.jsx starts loading immediately but is NOT mounted until she has finished onboarding. An early
// version handed the screen to App.jsx mid-flow, as soon as it arrived; the remount repainted the same
// question a second later (in the web font, by then), which Lighthouse counted as the LCP — worse than
// before the change. One mount per screen, then. When she finishes, the result is parked
// (onboardingSession.js) and App.jsx saves it through its own handler: this file never writes storage.
//
// "CLEAN" FIRST RUN = nothing stored AND storage healthy AND not wiped AND not recovered. Every other
// case carries a banner App.jsx owns (in-memory fallback, wiped vault, mirror recovery), so it goes
// straight to App.jsx. Decoy and the lock never reach here: both need a stored profile.
//
// LANGUAGE (2026-12-13). A clean first run starts in the language the phone asks for
// (localeDetect.js), and the first question carries a switch. Both are DISPLAY only here: this file
// calls locale-core's module-level setLocale so t() renders the right words, and sets <html lang/dir>
// itself because App.jsx's effect that normally does it is not mounted yet. The choice reaches
// storage one way only — it rides in the parked result's `writes.locale`, and App.jsx's saveAll hands
// it to setAppLocale, the single persistent writer (test/locale-wiring.test.js). Every other start
// has a stored record, and App.jsx applies its stored locale: detection never overrides it.
import React, { useCallback, useEffect, useState } from 'react';
import { store } from './storage.js';
import { Onboarding } from './Onboarding.jsx';
import { BootSplash } from './BootSplash.jsx';
import { InstallBanner, useInstallPrompt } from './installPrompt.jsx';
import { parkCompletedOnboarding } from './onboardingSession.js';
import { ensureBundle, ensureOwnBundle } from './i18n.js';
import { getDirection, setLocale } from './locale-core.js';
import { FIRST_RUN_FALLBACK_LOCALE, browserLanguages, detectLocale } from './localeDetect.js';
import { defaultCalSystemFor } from './calendarDefault.js';

const APP_LOAD_ATTEMPTS = 3;
const APP_LOAD_RETRY_MS = 1500;

export const isCleanFirstRun = (stored, health) =>
  stored == null && !health.usingFallback && !health.wasWiped && !health.recovered;

// A failed chunk fetch on a bad connection is retried before giving up. Giving up THROWS, so the
// ErrorBoundary shows its screen: a splash that never ends is worse than an error she can act on.
async function loadWithRetry(load) {
  let lastError = null;
  for (let attempt = 1; attempt <= APP_LOAD_ATTEMPTS; attempt += 1) {
    try { return await load(); } catch (error) { lastError = error; }
    if (attempt < APP_LOAD_ATTEMPTS) await new Promise(r => setTimeout(r, APP_LOAD_RETRY_MS * attempt));
  }
  throw lastError;
}

export function Root({ loadApp }) {
  const [App, setApp] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [route, setRoute] = useState('pending');   // 'pending' | 'firstRun' | 'app'
  const [locale, setDisplayLocale] = useState(null);

  // Display only — see the header. The bundle is awaited BEFORE either write, so the screen never
  // shows a frame of the old language's fallback text under the new direction. If the bundle cannot
  // be fetched (offline, a chunk that failed), a PICK leaves the screen as it was, and DETECTION
  // falls back to Persian: switching anyway would draw Persian fallback text left-to-right under an
  // English label, which is worse than either language. Persian itself is always in memory.
  const showLocale = useCallback((next, fallback = null) => ensureOwnBundle(next).then(ok => {
    const shown = ok ? next : fallback;
    if (!shown) return;
    setLocale(shown);
    setDisplayLocale(shown);
  }), []);
  const pickLocale = useCallback(next => showLocale(next), [showLocale]);

  useEffect(() => {
    let alive = true;
    loadWithRetry(loadApp).then(
      module => {
        // App.jsx holds every onboarded screen on the splash until the full Persian bundle is in
        // (i18n.js). Fetch it now, after first paint, so it is not what she waits for when she
        // taps «شروع کنیم».
        ensureBundle('fa');
        if (alive) setApp(() => module.default);
      },
      error => { if (alive) setLoadError(error); });
    store.get().then(
      stored => {
        if (!alive) return;
        if (!isCleanFirstRun(stored, store)) { setRoute('app'); return; }
        // The splash stays up while a non-Persian bundle loads: drawing onboarding in Persian and
        // then swapping it would be the very flash this avoids.
        showLocale(detectLocale(browserLanguages()), FIRST_RUN_FALLBACK_LOCALE).then(() => { if (alive) setRoute('firstRun'); });
      },
      () => { if (alive) setRoute('app'); });
    return () => { alive = false; };
  }, [loadApp, showLocale]);

  if (loadError) throw loadError;
  if (route === 'firstRun') {
    return <FirstRunOnboarding locale={locale} onLocaleChange={pickLocale}
      onDone={result => {
        // The calendar comes with the language she started in (calendarDefault.js): nothing is stored on
        // a clean first run, so there is no calendar of hers to override.
        parkCompletedOnboarding({ ...result, writes: { ...result.writes, locale, calSystem: defaultCalSystemFor(locale) } });
        setRoute('app');
      }}/>;
  }
  if (route === 'app' && App) return <App/>;
  return <BootSplash/>;
}

// The same markup App.jsx's onboarding branch draws, minus its storage banners, which a clean first
// run never has.
function FirstRunOnboarding({ locale, onLocaleChange, onDone }) {
  const { bannerMode, install, dismiss } = useInstallPrompt();
  // App.jsx's lang/dir effect, for the screens before App.jsx is mounted. App.jsx's own takes over
  // on mount, starting from the same module locale (its useState reads getLocale).
  useEffect(() => {
    const el = document.documentElement;
    el.setAttribute('lang', locale);
    el.setAttribute('dir', getDirection(locale));
  }, [locale]);
  return (
    <div className="app">
      <div className="banner-stack"/>
      <Onboarding onComplete={onDone} locale={locale} onLocaleChange={onLocaleChange}
        installBanner={<InstallBanner mode={bannerMode} onInstall={install} onDismiss={dismiss} variant="toast"/>}/>
    </div>
  );
}
