// useInstallPrompt and InstallBanner, moved out of components.jsx on 2026-11-17.
//
// WHY: on a clean first run, onboarding is drawn by src/Root.jsx before App.jsx and components.jsx
// have loaded, and the install banner has deliberately been on that first screen since the
// 2026-08-12 redesign (web.dev's guidance; see the `variant='toast'` note below). Root.jsx and App.jsx
// therefore both call useInstallPrompt — one during onboarding, one after.
//
// THE ONE BEHAVIOUR CHANGE: `beforeinstallprompt` is now caught at MODULE scope, as soon as this file
// is imported (it is on the first-paint path), instead of inside the hook. The browser fires it once
// per page load, and the hook used to own the captured event in a ref — so an event caught by Root's
// hook would have died with Root's onboarding screen, and an event that fired before App.jsx mounted
// would have been missed outright. Both hooks now read the same capture.
// Copy, markup and the banner's rules are unchanged.
import { useEffect, useRef, useState } from 'react';
import { t } from './i18n.js';
import { T } from './T.jsx';
import { IcoPhone } from './icon-base.jsx';

// The page's install prompt, shared by every useInstallPrompt. `typeof window` because Node tests
// import this file without a DOM, and the service worker never reaches it.
const captured = { event: null, installed: false, listeners: new Set() };
if (typeof window !== 'undefined' && window.addEventListener) {
  const notify = () => { for (const fn of captured.listeners) fn(); };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); captured.event = e; notify(); });
  window.addEventListener('appinstalled', () => {
    try{ localStorage.setItem('dashtan_install_dismissed','1'); }catch{ /* storage unavailable */ }
    captured.installed = true; captured.event = null; notify();
  });
}

function useInstallPrompt(){
  // true only once beforeinstallprompt actually fires — or had ALREADY fired before this mounted
  const[installable,setInstallable]=useState(()=>captured.event!==null);
  const[standalone,setStandalone]=useState(false);
  const[dismissed,setDismissed]=useState(()=>{
    try{ return localStorage.getItem('dashtan_install_dismissed')==='1'; }catch { return false; }
  });
  // iOS Safari never fires beforeinstallprompt at all — "Add to Home Screen" is its only install
  // path, so platform detection (not the event) is the only signal available there. Static per
  // session: navigator.userAgent doesn't change while the app is open.
  const platform=useRef(null);
  if(platform.current===null){
    const ua=navigator.userAgent||'';
    const isIOS=/iphone|ipad|ipod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1);
    const isSafari=/safari/i.test(ua)&&!/crios|fxios|edgios|chrome|android/i.test(ua);
    platform.current=!isIOS?'standard':isSafari?'ios-safari':'ios-other';
  }
  useEffect(()=>{
    const isStandalone=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone===true;
    setStandalone(isStandalone);
    if(isStandalone) return;
    // The events themselves are caught at module scope (below the hook); this only listens for
    // what that capture reports, so an event that fired before this mounted is not lost.
    const onChange=()=>{
      if(captured.installed){ setStandalone(true); setInstallable(false); return; }
      setInstallable(captured.event!==null);
    };
    onChange();
    captured.listeners.add(onChange);
    return ()=>{ captured.listeners.delete(onChange); };
  },[]); // deliberately mount-once, at App's top level — see the comment above the hook.
  const dismiss=()=>{ try{localStorage.setItem('dashtan_install_dismissed','1');}catch {} setDismissed(true); };
  const install=async()=>{
    const d=captured.event; if(!d) return;
    d.prompt();
    try{ await d.userChoice; }catch {}
    captured.event=null; setInstallable(false);
  };
  // bannerMode drives the auto-shown, dismissible top banner — restricted to a real signal only
  // (the fired event, or the iOS platform check, which is the one case with no event to wait
  // for). NOT shown for 'standard' browsers that haven't fired the event — that's what
  // InstallSettingsRow is for instead, per the article's "combine techniques" guidance.
  const bannerMode = standalone||dismissed ? null
    : installable ? 'android'
    : platform.current==='ios-safari' ? 'ios'
    : platform.current==='ios-other' ? 'ios-other'
    : null;
  return {bannerMode, install, dismiss, platform:platform.current, installable, standalone};
}

// `variant='toast'` (added 2026-08-12, UI-audit follow-up): the onboarding screen is one
// single-card flow with its own heading/CTA, and the full-width top banner competed with it. The
// 2026-08-12 redesign above deliberately kept this banner rendered on the very first screen (per
// web.dev's guidance), so onboarding still gets it — just repositioned to a small dismissible
// toast pinned to the bottom instead of sitting above the card. The main-app render (App.jsx,
// after onboarding) is untouched and keeps the default top-banner variant.
function InstallBanner({mode,onInstall,onDismiss,variant='top'}){
  if(!mode) return null;
  return (
    <div className={'install-banner'+(variant==='toast'?' install-banner-toast':'')} role="region" aria-label={t('installBanner.region.ariaLabel')}>
      <span className="ib-icon"><IcoPhone size={18}/></span>
      {mode==='android' ? (
        <>
          <span className="ib-text">{t('installBanner.android.text')}</span>
          <button className="ib-install" onClick={onInstall}>{t('installBanner.android.installButton')}</button>
        </>
      ) : mode==='ios' ? (
        <span className="ib-text" style={{lineHeight:1.7}}>
          {t('installBanner.ios.intro')}{'  '}
          <span style={{whiteSpace:'nowrap'}}><T id="installBanner.ios.step1" values={{icon: <b>□↑</b>}}/></span>{'  '}
          <span style={{whiteSpace:'nowrap'}}><T id="installBanner.ios.step2" values={{addHome: <b>«Add to Home Screen»</b>}}/></span>
        </span>
      ) : (
        <span className="ib-text"><T id="installBanner.iosSafari.text" values={{safari: <b>Safari</b>, icon: <b>□↑</b>, addHome: <b>«Add to Home Screen»</b>}}/></span>
      )}
      <button className="ib-close" aria-label={t('installBanner.close.ariaLabel')} onClick={onDismiss}>×</button>
    </div>
  );
}

export { useInstallPrompt, InstallBanner };
