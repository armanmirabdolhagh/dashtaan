// Small shared utilities: haptics, focus-trap hook, PIN hashing.
import { useEffect, useRef } from 'react';

const haptic=(ms=10)=>{try{navigator.vibrate&&navigator.vibrate(ms);}catch{}};

// Accessibility: trap focus inside a modal/drawer, close on Escape, restore focus on close.
function useFocusTrap(active, onEscape){
  const ref=useRef(null);
  // Keep a ref to the latest onEscape so the keydown closure never goes stale when the
  // parent re-renders and passes a new arrow-function identity. Without this, the dep array
  // would need to include onEscape, causing the listener to be torn down and re-added on every
  // render even though the trap is already active.
  const escRef=useRef(onEscape);
  useEffect(()=>{ escRef.current=onEscape; });
  useEffect(()=>{
    if(!active) return;
    const node=ref.current; if(!node) return;
    const prev=document.activeElement;
    const SEL='button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])';
    const focusables=()=>Array.from(node.querySelectorAll(SEL)).filter(el=>!el.disabled&&el.offsetParent!==null);
    const f0=focusables(); if(f0.length) f0[0].focus();
    const onKey=e=>{
      // A trap nested inside another (a sheet opened from inside the day sheet) handles the key
      // first and calls preventDefault; without this check the same Escape bubbled on and closed
      // the outer sheet too (2026-10-11).
      if(e.defaultPrevented) return;
      if(e.key==='Escape'){ if(escRef.current){e.preventDefault();escRef.current();} return; }
      if(e.key!=='Tab') return;
      const f=focusables(); if(!f.length) return;
      const i=f.indexOf(document.activeElement);
      if(e.shiftKey && i<=0){ e.preventDefault(); f[f.length-1].focus(); }
      else if(!e.shiftKey && (i===-1||i===f.length-1)){ e.preventDefault(); f[0].focus(); }
    };
    node.addEventListener('keydown',onKey);
    return()=>{ node.removeEventListener('keydown',onKey); try{ if(prev&&prev.focus) prev.focus(); }catch{} };
  },[active]);
  return ref;
}

// PIN hashing via PBKDF2-SHA256. A 4-digit PIN has only ~10^4 possibilities,
// so the only defense against offline brute-force (someone extracting the profile
// from IndexedDB) is a slow, salted KDF. 600k iterations matches current OWASP guidance.
const PIN_ITERS=600000;
async function hashPin(pin, salt){
  const enc=new TextEncoder();
  const keyMaterial=await crypto.subtle.importKey('raw',enc.encode(pin),{name:'PBKDF2'},false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:PIN_ITERS,hash:'SHA-256'},keyMaterial,256);
  return [...new Uint8Array(bits)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function randSalt(){const a=new Uint8Array(8);crypto.getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('');}

// scrollIntoView is NOT implemented in jsdom, and this app's UI tests mount the real components —
// so an unguarded call turns "the test clicked a button" into a crash unrelated to the behaviour
// under test. (The pre-existing emergency-contraception scroll in components.jsx had exactly that
// latent hazard; it only never fired because no test happened to reach it.) Also degrades to a
// no-op on any engine without it, rather than throwing.
//
// `nudge`: scroll only when the target isn't already comfortably on screen. Used for the
// open-a-day case, where the editor is often already visible and yanking the page would be worse
// than doing nothing. Programmatic navigation from another surface passes nudge=false — there the
// user tapped something elsewhere and must be taken to it, visible or not.
//
// "Comfortably on screen" = enough of it is visible ABOVE the floating bottom nav (2026-09-28).
// The old test was only "top edge in the upper 60% of the viewport". On a tall screen (an
// installed Android PWA has no URL bar), tapping a second day with the editor already open put its
// top at ~59%: the test said "visible", nothing moved, and the pill covered all but the editor's
// header ("nothing moves at all"). Reproduced in Chromium at 412x915: editor top 538,
// nav top 828.
const NUDGE_BOTTOM_CLEARANCE_PX = 96;  // the floating nav pill plus its gap to the screen edge
const NUDGE_MIN_VISIBLE_SHARE = 0.6;   // of the usable height, unless the whole target is shorter

function isComfortablyVisible(rect, viewportHeight) {
  const usable = viewportHeight - NUDGE_BOTTOM_CLEARANCE_PX;
  const visible = usable - rect.top;
  const needed = Math.min(rect.height, usable * NUDGE_MIN_VISIBLE_SHARE);
  return rect.top >= 0 && visible >= needed;
}

// Self-check after a smooth scroll (2026-09-28). On a real Android phone (Nothing Phone 2a Plus,
// installed PWA) tapping a day still moved nothing at all, while the identical build scrolled every
// time in Chromium's touch emulation at that phone's size. Chrome on Android can drop a smooth
// programmatic scroll that starts as a tap's touch sequence winds down. So: if, after the
// animation would have finished, the target has not moved AT ALL, jump there without animation.
// "Not moved at all" (not "not visible") is deliberate: it only fires when the smooth scroll was
// dropped, and never fights her if she started scrolling herself in the meantime.
const SCROLL_VERIFY_MS = 700;
const SCROLL_MOVED_TOLERANCE_PX = 2;

function rectTop(node) {
  return typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect().top : null;
}

function scrollIntoViewSafe(node, { nudge = false } = {}) {
  if (!node || typeof node.scrollIntoView !== 'function') return false;
  if (nudge && typeof node.getBoundingClientRect === 'function') {
    const vh = (typeof window !== 'undefined' && window.innerHeight) || 0;
    if (isComfortablyVisible(node.getBoundingClientRect(), vh)) return false;
  }
  const startTop = rectTop(node);
  node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (startTop !== null) {
    setTimeout(() => {
      if (node.isConnected === false) return;
      const nowTop = rectTop(node);
      if (nowTop !== null && Math.abs(nowTop - startTop) <= SCROLL_MOVED_TOLERANCE_PX) {
        node.scrollIntoView({ block: 'start' });
      }
    }, SCROLL_VERIFY_MS);
  }
  return true;
}

// Tone for ping(msg, tone). A toast is a confirmation (✓) unless the caller marks it as an
// error: the message text cannot tell the toast which it is, and a ✓ beside «رمز اشتباهه» or
// «دسترسی مسدود شده» reads as success. Every failure/refusal message passes this.
const TOAST_ERROR = 'error';

export { haptic, useFocusTrap, hashPin, randSalt, scrollIntoViewSafe, isComfortablyVisible, TOAST_ERROR };
