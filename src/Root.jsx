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
import React, { useEffect, useState } from 'react';
import { store } from './storage.js';
import { Onboarding } from './Onboarding.jsx';
import { BootSplash } from './BootSplash.jsx';
import { InstallBanner, useInstallPrompt } from './installPrompt.jsx';
import { parkCompletedOnboarding } from './onboardingSession.js';
import { ensureBundle } from './i18n.js';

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
      stored => { if (alive) setRoute(isCleanFirstRun(stored, store) ? 'firstRun' : 'app'); },
      () => { if (alive) setRoute('app'); });
    return () => { alive = false; };
  }, [loadApp]);

  if (loadError) throw loadError;
  if (route === 'firstRun') {
    return <FirstRunOnboarding onDone={result => { parkCompletedOnboarding(result); setRoute('app'); }}/>;
  }
  if (route === 'app' && App) return <App/>;
  return <BootSplash/>;
}

// The same markup App.jsx's onboarding branch draws, minus its storage banners, which a clean first
// run never has.
function FirstRunOnboarding({ onDone }) {
  const { bannerMode, install, dismiss } = useInstallPrompt();
  return (
    <div className="app">
      <div className="banner-stack"/>
      <InstallBanner mode={bannerMode} onInstall={install} onDismiss={dismiss} variant="toast"/>
      <Onboarding onComplete={onDone}/>
    </div>
  );
}
