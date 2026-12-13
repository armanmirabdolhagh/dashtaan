// Horizontal swipe between items — one shared implementation, used by the calendar's month
// navigation and by the yoga pose walkthrough.
//
// EXTRACTED 2026-09-20 from Calendar.jsx, where it was written. It is shared rather than copied
// because getting it right took three attempts and the two failures are invisible in review:
// a second copy would not be a second copy for long, it would be a copy that still has whichever
// fault someone patched out of only one of them. What follows is that trail, kept because each
// item is a thing a reasonable implementation gets wrong:
//
//   1. NOBODY CHOSE WHO OWNS THE AXIS. Under the default `touch-action` the BROWSER owns
//      horizontal panning: it fires `pointercancel` the moment it classifies the drag as a pan
//      and never delivers `pointerup`, so a pointerup-only handler cannot fire AT ALL. Declaring
//      `touch-action` is not tuning — it is what makes the gesture exist. `.swipe-area` in
//      index.css declares `pan-y` FIRST and `pan-y pinch-zoom` second on purpose: a WebView too
//      old to parse the two-value form drops that declaration and keeps the working one, rather
//      than treating it as invalid and silently reverting to `auto`, which reinstates this fault.
//      This app targets low-end Android. That fallback is the difference between degraded and
//      broken.
//   2. POINTER EVENTS FOR TOUCH ARE THE UNRELIABLE PATH, so touch is handled with plain touch
//      events and the pointer path serves mouse/pen only. Chrome fires `pointerdown` BEFORE
//      `touchstart` and a trailing compatibility `pointerup` after `touchend`, so `touching`
//      locks the pointer path out for the gesture plus a tail — without the tail one swipe lands
//      twice and the caller advances two items.
//   3. THE AREA WAS TOO SMALL. The first working version covered only the calendar's day grid,
//      which is under half of what reads as "the calendar"; swipes starting on the title or the
//      legend hit dead space and were reported, correctly, as "swiping doesn't work". Give this
//      component the whole surface the gesture should belong to, not just the part that changes.
//   4. jsdom IMPLEMENTS NEITHER rAF NOR cAF — exactly as it implements no `scrollIntoView`, the
//      trap this repo already documents. An unguarded `cancelAnimationFrame` in the unmount
//      cleanup does not fail one vector; the app fails to MOUNT and every ui-smoke vector goes
//      red at once. Hence the guarded helpers below. **Never call a browser API straight from a
//      code path a test can reach.**
//
// Invariants for anyone editing this: no `preventDefault` on touch, so vertical page scrolling is
// never stolen; a gesture counts only when it is mostly horizontal (`|dx| > |dy|`) and past a
// real threshold, so a diagonal drag stays a scroll and a tap stays a tap.
//
// DIRECTION follows the reading direction (`locale-core.js`'s `swipeStep`): the next item sits on
// the reading-forward side and is pulled in from it, so in RTL a RIGHTWARD drag is next and in LTR
// a leftward one. Until 2026-10-06 this said "a leftward drag is NEXT" for every locale, citing the
// left-pointing «next» chevron — but that chevron says the next item is to the LEFT, which is
// exactly why the finger must pull it rightward. Persian users found it reversed on the yoga flow.
// Callers get `onPrev`/`onNext` and do not think about axes.
//
// REFUSAL. `onPrev`/`onNext` may return `false` to mean "there is nothing that way" (first pose,
// last pose). The content then eases back to centre instead of playing an entry animation for a
// change that did not happen. Returning nothing counts as accepted, so a caller that always has
// somewhere to go — the calendar — needs no extra code.
import React from 'react';
import { swipeStep } from './locale-core.js';

const SWIPE_MIN_PX = 48;
// How far the content follows the finger, as a fraction of its own width. Past this it stops: the
// follow exists to show the gesture is being received, not to drag the content off screen.
const SWIPE_MAX_FRAC = 0.45;
// Where the incoming item starts, same units. Deliberately smaller than SWIPE_MAX_FRAC — a
// full-width entry reads as a page transition and is too slow to repeat.
const SWIPE_ENTER_FRAC = 0.32;

// See (4) above. The setTimeout fallback is not for production — every target browser has rAF —
// it is so the path is reachable under test instead of throwing.
const raf = fn => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));
const caf = id => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));

function SwipeArea({ onPrev, onNext, className, children }) {
  const st = React.useRef(null);
  const touching = React.useRef(false);
  const inner = React.useRef(null);
  const frame = React.useRef(0);

  // Written straight to the node, never through state. A 60fps drag would otherwise re-render the
  // caller's whole subtree sixty times a second on exactly the low-end phones this app targets.
  // The transform is presentational and nothing else reads it, so React has no reason to know it.
  const setX = (px, animate) => {
    const el = inner.current;
    if (!el) return;
    el.style.transition = animate ? 'transform .24s cubic-bezier(.22,.68,.3,1)' : 'none';
    el.style.transform = px ? `translate3d(${px}px,0,0)` : '';
  };
  const reduced = () => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch { return false; }
  };

  const follow = s => {
    // Only once the gesture has declared itself horizontal, or a vertical scroll drags the
    // content sideways by whatever lateral wobble the thumb has.
    if (Math.abs(s.dx) <= Math.abs(s.dy)) return;
    if (reduced()) return;
    caf(frame.current);
    frame.current = raf(() => {
      const w = inner.current?.offsetWidth || 320;
      const max = w * SWIPE_MAX_FRAC;
      setX(Math.max(-max, Math.min(max, s.dx)), false);
    });
  };

  const release = s => {
    caf(frame.current);
    if (!s) { setX(0, false); return; }
    const far = Math.abs(s.dx) >= SWIPE_MIN_PX && Math.abs(s.dx) > Math.abs(s.dy);
    if (!far) { setX(0, true); return; }   // under threshold: ease back rather than snap

    const accepted = (swipeStep(s.dx) === 'next' ? onNext : onPrev)();
    if (accepted === false) { setX(0, true); return; }   // nothing that way — ease back

    if (reduced()) { setX(0, false); return; }
    // The new item is already rendered by the time this runs. Rather than animating the old one
    // out and the new one in — two stages, two timers, and a visible gap on a slow device — the
    // new one is placed on the side the finger came FROM and released to zero, finishing the
    // movement the thumb started. One animation, no timers, and if any of it fails the caller is
    // still showing the correct item.
    const w = inner.current?.offsetWidth || 320;
    setX(-Math.sign(s.dx) * w * SWIPE_ENTER_FRAC, false);
    // TWO frames, not one. A single rAF is coalesced into the same style flush as the line above,
    // so the element jumps straight to 0 with no animation at all — the offset must be committed
    // in one frame and the transition started in the next.
    raf(() => { frame.current = raf(() => setX(0, true)); });
  };

  React.useEffect(() => () => caf(frame.current), []);

  // --- touch path: the one that actually runs on a phone ---
  const tStart = e => {
    // Two fingers is a pinch, not a navigation. Clearing `st` also disarms the pointer path,
    // which may already have started on the first finger.
    if (e.touches.length !== 1) { st.current = null; touching.current = false; setX(0, false); return; }
    touching.current = true;
    const t = e.touches[0];
    st.current = { x: t.clientX, y: t.clientY, dx: 0, dy: 0 };
  };
  const tMove = e => {
    const s = st.current;
    if (!s || e.touches.length !== 1) return;
    const t = e.touches[0];
    s.dx = t.clientX - s.x;
    s.dy = t.clientY - s.y;
    follow(s);
  };
  const tEnd = () => {
    const s = st.current;
    st.current = null;
    release(s);
    // Hold `touching` past the end of the gesture so the browser's trailing compatibility
    // pointerup does not replay the same swipe. Without this the caller advances twice.
    setTimeout(() => { touching.current = false; }, 400);
  };

  // --- pointer path: mouse and pen. A touch sets `touching` and locks this out. ---
  const pDown = e => {
    if (touching.current || e.isPrimary === false) return;
    st.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  };
  const pMove = e => {
    if (touching.current) return;
    const s = st.current;
    if (!s) return;
    // A mouse with no button held reports buttons === 0. Without this the content drifts under a
    // plain hover that happens to cross the area after an earlier click.
    if (e.buttons === 0) { st.current = null; setX(0, true); return; }
    s.dx = e.clientX - s.x;
    s.dy = e.clientY - s.y;
    follow(s);
  };
  const pEnd = () => {
    if (touching.current) return;
    const s = st.current;
    st.current = null;
    release(s);
  };

  return (
    <div className={className ? `swipe-area ${className}` : 'swipe-area'}
      // A mouse drag across an <img> or a run of text starts a NATIVE drag, which pre-empts the
      // pointer stream and leaves the content stuck mid-follow. The yoga walkthrough is a big
      // image and three paragraphs, so this is not hypothetical there.
      onDragStart={e => e.preventDefault()}
      onTouchStart={tStart} onTouchMove={tMove} onTouchEnd={tEnd} onTouchCancel={tEnd}
      onPointerDown={pDown} onPointerMove={pMove} onPointerUp={pEnd} onPointerCancel={pEnd}>
      <div className="swipe-track" ref={inner}>{children}</div>
    </div>
  );
}

export { SwipeArea };
