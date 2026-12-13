// Breathing guide (2026-10-12 redesign, from the design mockup): a six-petal "flower of life" that
// opens on the in-breath and closes on the out-breath, the phase name under it, and a row of five
// rounds. Tapping the flower starts; after ROUNDS full cycles it stops by itself, because a guide
// that never ends asks her to decide when she is "done" — the decision a breathing exercise is
// meant to take off her hands.
//
// Each petal's transition lasts exactly as long as the phase (`--phase-dur`), so the motion IS the
// timer; there is no countdown number to read. The two patterns (box, 4-7-8) and the saved choice
// between them are unchanged.
import { useState, useEffect, useRef, useCallback } from 'react';
import { breathPatterns } from './gamesContent.jsx';
import { haptic } from '../lib.js';
import { t } from '../i18n.js';
import { tName } from '../nameCopy.js';

const ROUNDS = 5;
const PETALS = [0, 60, 120, 180, 240, 300];
const PHASE_HAPTIC_MS = 8;
const IDLE_TRANSITION = '600ms';

function BreathingGuide({ pattern = 'box', onPatternChange, profileName }) {
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(0); // phases completed since start, across rounds
  const [finished, setFinished] = useState(false);
  const timerRef = useRef(null);

  const patterns = breathPatterns();
  const def = patterns[pattern] || patterns.box;
  const phaseCount = def.phases.length;
  const phase = def.phases[step % phaseCount];
  const roundsDone = Math.min(ROUNDS, Math.floor(step / phaseCount));

  const clear = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => {
    if (!running) return clear;
    haptic(PHASE_HAPTIC_MS);
    timerRef.current = setTimeout(() => {
      const next = step + 1;
      if (next >= ROUNDS * phaseCount) {
        setRunning(false);
        setFinished(true);
      }
      setStep(next);
    }, phase.ms);
    return clear;
  }, [running, step, phase.ms, phaseCount, clear]);

  const start = () => {
    setStep(0);
    setFinished(false);
    setRunning(true);
  };

  const stop = () => {
    clear();
    setRunning(false);
    setStep(0);
  };

  const startOnActivationKey = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    start();
  };

  const label = running ? phase.label
    : finished ? tName('breathingGuide.done.message.named', 'breathingGuide.done.message', profileName)
      : t('breathingGuide.circle.ready');

  return (
    <div className="breathe-wrap">
      <div className="seg-toggle breathe-toggle">
        {Object.entries(patterns).map(([key, item]) => (
          <button
            key={key}
            type="button"
            className={pattern === key ? 'on' : ''}
            onClick={() => { stop(); onPatternChange?.(key); }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* While idle the flower itself is the start control — there is no separate start button. */}
      <div
        data-game-board
        className={'breathe-circle' + (running ? ' running' : '')}
        data-phase={running ? phase.key : 'idle'}
        style={{ '--phase-dur': running ? `${phase.ms}ms` : IDLE_TRANSITION }}
        {...(running ? {} : {
          role: 'button',
          tabIndex: 0,
          'aria-label': label,
          onClick: start,
          onKeyDown: startOnActivationKey,
        })}
      >
        {PETALS.map(angle => (
          <span key={angle} className="breathe-petal" style={{ '--a': `${angle}deg` }} aria-hidden="true" />
        ))}
      </div>

      <div className="breathe-label" aria-live="polite">{label}</div>

      <div className="breathe-rounds" role="img" aria-label={t('breathingGuide.rounds.ariaLabel', { done: roundsDone, total: ROUNDS })}>
        {Array.from({ length: ROUNDS }, (_, round) => (
          <span key={round} className={'breathe-round' + (round < roundsDone ? ' done' : '')} />
        ))}
      </div>

      <div className="breathe-actions">
        {running && (
          <button type="button" className="btn btn-quiet breathe-btn" onClick={stop}>
            {t('breathingGuide.actions.stop')}
          </button>
        )}
      </div>
    </div>
  );
}

export { BreathingGuide };
