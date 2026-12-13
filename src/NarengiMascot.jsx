import React, { useEffect, useReducer, useRef, useState } from 'react';
import {
  logReaction, narengiLook, narengiTapStep, NARENGI_REACTIONS, TAP_RUN_GAP_MS, SIT_HOLD_MS, DEADPAN_HOLD_MS,
  BLINK_EVERY_MS, BLINK_MS,
} from './narengi.js';
import { TAP_LOOKS, BLINK_LOOKS } from './character/looks.js';
import { ART_VIEWBOX, ART_WIDTH, ART_HEIGHT } from './character/artIndex.js';
import { loadArt, peekArt } from './character/artCache.js';
import { CharacterPaths } from './CharacterFigure.jsx';

// The drawing half of Narengi (state, variant and tap rules: ./narengi.js; which drawing is which:
// ./character/looks.js). Decorative only: aria-hidden, no text, nothing to translate or review. The
// tap target is a real <button> for the hit area and pointer semantics, kept out of the tab order and
// hidden from assistive tech because it does nothing but animate. Colours and motion live in
// index.css (.narengi*, .nr-*), so dark mode, the palette and prefers-reduced-motion stay in one place.
//
// Each look is a WHOLE drawing, loaded on demand. Every reaction and pose change moves the whole
// figure; a pose change swaps the drawing at the low point of a squash (POSE_SWAP_MS), where the
// cut does not show. Under reduced motion the swap is instant and nothing moves.

const REACTION_MS = 1200;
const POSE_SWAP_MS = 90;  // the low point of .nr-burst--sit / --stand / --deadpan
const POSE_MS = 300;      // their length
const SIZE = { aspectRatio: `${ART_WIDTH} / ${ART_HEIGHT}` };

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// A drawing that cannot load (offline before a tap drawing was ever fetched) is not an error: the
// tap plays an ordinary reaction instead, and the day's look keeps its reserved, empty box.
const quietly = promise => { promise.catch(() => {}); };

// `occasionLook` (narengi.js narengiOccasionLook, from the date alone) replaces her look for the day.
export function NarengiMascot({ state, variant = 0, logged = false, occasionLook = null }) {
  const dayLook = occasionLook || narengiLook({ state, variant }); // before any hook: bad input fails fast
  if (!(dayLook in TAP_LOOKS)) throw new RangeError(`NarengiMascot: no look ${dayLook}`);
  // What is on screen. Stamped with the state and look it belongs to, so a new day, a log or decoy
  // (which changes the look) shows her day's look at once without a reset effect.
  const [shown, setShown] = useState(null);
  const current = shown && shown.forLook === dayLook && shown.forState === state ? shown : { look: dayLook, pose: 'stand' };
  const [burst, setBurst] = useState(null); // { name: a reaction or a pose change, n }
  const [blinkOf, setBlinkOf] = useState(null); // the day look whose eyes are closed right now
  const [, redraw] = useReducer(n => n + 1, 0);
  const run = useRef({ taps: 0, last: 0 });
  const busy = useRef(false);   // a pose change is playing: taps wait
  const timers = useRef([]);
  const holdTimer = useRef(null);
  const reactionTimer = useRef(null);
  const burstCount = useRef(0);
  const prevLogged = useRef(logged);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    clearTimeout(holdTimer.current);
  };
  const after = (ms, fn) => { timers.current.push(setTimeout(fn, ms)); };
  const show = (look, pose) => setShown({ look, pose, forLook: dayLook, forState: state });
  const play = name => {
    clearTimeout(reactionTimer.current);
    setBurst({ name, n: ++burstCount.current });
    reactionTimer.current = setTimeout(() => setBurst(null), REACTION_MS);
  };
  const changePose = (look, pose, then) => {
    busy.current = true;
    clearTimeout(reactionTimer.current);
    const instant = reducedMotion();
    setBurst({ name: pose, n: ++burstCount.current });
    after(instant ? 0 : POSE_SWAP_MS, () => show(look, pose));
    after(instant ? 0 : POSE_MS, () => { setBurst(null); busy.current = false; then(); });
  };
  const standUp = () => changePose(dayLook, 'stand', () => { run.current = { taps: 0, last: 0 }; });
  const holdFor = ms => { clearTimeout(holdTimer.current); holdTimer.current = setTimeout(standUp, ms); };

  // The day's drawing. Leaving this look (new day, a log, decoy) abandons any tap sequence.
  useEffect(() => {
    let live = true;
    quietly(loadArt(dayLook).then(() => { if (live) redraw(); }));
    return () => {
      live = false;
      clearTimers();
      busy.current = false;
      run.current = { taps: 0, last: 0 };
    };
  }, [dayLook, state]); // the helpers only touch refs and state setters

  useEffect(() => {
    const reaction = logReaction({ wasLogged: prevLogged.current, isLogged: logged, state });
    prevLogged.current = logged;
    if (!reaction) return;
    clearTimers(); // a log outranks a tap sequence: she is back on her feet for it
    busy.current = false;
    run.current = { taps: 0, last: 0 };
    setShown(null);
    play(reaction);
  }, [logged, state]); // as above

  useEffect(() => () => { clearTimers(); clearTimeout(reactionTimer.current); }, []);

  // Blinking. The frame loads after the look (outside the precache); until it has, she just does
  // not blink. The flag is stamped with the look, so a new look can never show an old blink.
  useEffect(() => {
    const frame = BLINK_LOOKS[dayLook];
    if (!frame || reducedMotion()) return undefined;
    let live = true;
    let timer = null;
    quietly(loadArt(frame));
    const next = () => {
      timer = setTimeout(() => {
        if (!live) return;
        const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        if (!peekArt(frame) || hidden) { next(); return; }
        setBlinkOf(dayLook);
        timer = setTimeout(() => { if (live) { setBlinkOf(null); next(); } }, BLINK_MS);
      }, BLINK_EVERY_MS);
    };
    next();
    return () => { live = false; clearTimeout(timer); };
  }, [dayLook]);

  const onTap = () => {
    if (busy.current || current.pose === 'deadpan') return; // the deadpan ignores you; that is the joke
    const now = Date.now();
    if (current.pose === 'stand' && now - run.current.last > TAP_RUN_GAP_MS) run.current.taps = 0;
    run.current.last = now;
    const tapInRun = ++run.current.taps;
    const step = narengiTapStep({ state, look: dayLook, tapInRun });
    if (step.pose === 'stand') {
      const next = TAP_LOOKS[dayLook]; // fetch what taps 3-4 need while she reacts to this one
      if (next) quietly(loadArt(next.sit));
      if (next?.deadpan) quietly(loadArt(next.deadpan));
      play(step.reaction);
      return;
    }
    if (!peekArt(step.look)) { // not here yet: react instead, and try again on the next tap
      run.current.taps = tapInRun - 1;
      if (current.pose === 'stand') play(NARENGI_REACTIONS[0]);
      else holdFor(SIT_HOLD_MS);
      return;
    }
    if (step.look === current.look) { holdFor(SIT_HOLD_MS); return; } // seated on a day with no deadpan
    clearTimeout(holdTimer.current);
    changePose(step.look, step.pose, () => holdFor(step.pose === 'deadpan' ? DEADPAN_HOLD_MS : SIT_HOLD_MS));
  };

  const blinking = blinkOf === dayLook && current.look === dayLook && !burst && Boolean(peekArt(BLINK_LOOKS[dayLook]));
  return (
    <button type="button" className="narengi-tap" tabIndex={-1} aria-hidden="true" onClick={onTap}>
      <svg key={burst ? burst.n : 0} style={SIZE} viewBox={ART_VIEWBOX} focusable="false"
        className={`narengi narengi--${state}${burst ? ` nr-burst nr-burst--${burst.name}` : ''}`}
        data-state={state} data-variant={variant} data-look={current.look} data-pose={current.pose}
        data-burst={burst ? burst.name : undefined} data-blink={blinking ? 'true' : undefined}>
        <CharacterPaths art={peekArt(blinking ? BLINK_LOOKS[dayLook] : current.look)}/>
      </svg>
    </button>
  );
}
