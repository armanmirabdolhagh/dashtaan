// Static pose walkthrough — one pose visible at a time; user still taps "next" whenever ready
// (navigation is never forced by the timer). Purely restorative, menstruation-safe poses without inversions.
// Opt-in hold countdown with start/pause toggle and tactile progress indicator.
import { useState, useEffect, useRef } from 'react';
import { yogaPoses } from './gamesContent.jsx';
import { toLocaleDigits } from '../format.js';
import { t } from '../i18n.js';
import { SwipeArea } from '../SwipeArea.jsx';

function YogaFlow() {
  const [i, setI] = useState(0);
  const poses = yogaPoses();
  const pose = poses[i];
  const isLast = i === poses.length - 1;

  // Swipe between poses (2026-09-20), the same gesture and the same component as the calendar's
  // month navigation — see SwipeArea.jsx for why it is shared rather than copied.
  //
  // Both handlers return false at their boundary so the card eases back instead of playing an
  // entry animation for a move that did not happen. `goNext` refusing on the LAST pose is the
  // deliberate part: the button in that position is «شروع دوباره», and a swipe silently restarting
  // a walkthrough she has just finished is a surprise, not a shortcut. Restarting stays an
  // explicit tap.
  const goPrev = () => { if (i === 0) return false; setI(x => x - 1); };
  const goNext = () => { if (isLast) return false; setI(x => x + 1); };

  const [remaining, setRemaining] = useState(pose.holdSec);
  const [timerRunning, setTimerRunning] = useState(false);
  const tickRef = useRef(null);

  // Changing pose resets the countdown
  useEffect(() => {
    setRemaining(pose.holdSec);
    setTimerRunning(false);
  }, [i, pose.holdSec]);

  useEffect(() => {
    if (!timerRunning) return;
    tickRef.current = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) {
          clearInterval(tickRef.current);
          setTimerRunning(false);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(tickRef.current);
  }, [timerRunning]);

  const toggleTimer = () => {
    if (remaining <= 0) {
      setRemaining(pose.holdSec);
      setTimerRunning(true);
      return;
    }
    setTimerRunning(r => !r);
  };

  return (
    <div className="yoga-wrap">
      {/* The swipe area covers the dots, the counter and the pose card — everything that IS the
          current pose. It stops above `.yoga-nav`: those buttons are the explicit affordance, and
          one of them (restart) does something the swipe deliberately refuses to do. Sizing this
          generously is the lesson from the calendar, where a too-small area read as the gesture
          being broken. */}
      <SwipeArea onPrev={goPrev} onNext={goNext} className="yoga-swipe">
      {/* Visual step indicator dots */}
      <div className="yoga-steps" aria-hidden="true">
        {poses.map((p, idx) => (
          <span
            key={p.id}
            className={'yoga-step-dot' + (idx === i ? ' active' : idx < i ? ' passed' : '')}
          />
        ))}
      </div>

      <div className="yoga-progress">
        {t('yogaFlow.progress.label', {
          current: toLocaleDigits(i + 1),
          total: toLocaleDigits(poses.length),
        })}
      </div>

      <div className="yoga-card">
        {pose.img && (
          <div className="yoga-img-wrap">
            <img
              className="yoga-pose-img"
              src={pose.img}
              alt={pose.label}
              loading="lazy"
              width={pose.imgW}
              height={pose.imgH}
            />
          </div>
        )}
        <div className="yoga-title">{pose.label}</div>
        <div className="yoga-cue">{pose.cue}</div>
        {pose.note && <div className="yoga-note">{pose.note}</div>}

        <div className="yoga-hold-row">
          <button
            type="button"
            className={'yoga-timer-btn' + (timerRunning ? ' is-running' : '')}
            onClick={toggleTimer}
            aria-label={timerRunning ? t('yogaFlow.timer.stop') : t('yogaFlow.timer.start')}
          >
            {timerRunning ? '❚❚' : '▶'}
          </button>
          <span className="yoga-hold">
            {remaining > 0
              ? t('yogaFlow.hold.remaining', { value: toLocaleDigits(remaining) })
              : t('yogaFlow.hold.done')}
          </span>
        </div>
      </div>
      </SwipeArea>

      <div className="yoga-nav">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={i === 0}
          onClick={() => setI(x => Math.max(0, x - 1))}
        >
          {t('yogaFlow.nav.previous')}
        </button>
        {!isLast ? (
          <button
            type="button"
            className="btn btn-signal"
            onClick={() => setI(x => Math.min(poses.length - 1, x + 1))}
          >
            {t('yogaFlow.nav.next')}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-signal"
            onClick={() => setI(0)}
          >
            {t('yogaFlow.nav.restart')}
          </button>
        )}
      </div>
    </div>
  );
}

export { YogaFlow };
