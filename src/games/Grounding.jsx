// 5-4-3-2-1 grounding (2026-10-12 redesign, from the design mockup): the prompt on top, the count in
// a large circle, and the sense's name between ‹ › arrows. The arrows replace the old "done"
// button so she can step back to a sense she rushed; "next" on the last sense ends the exercise.
import { useState } from 'react';
import { groundingSteps } from './gamesContent.jsx';
import { haptic } from '../lib.js';
import { toLocaleDigits } from '../format.js';
import { t } from '../i18n.js';
import { tName } from '../nameCopy.js';
import { IcoChevronLeft } from '../icons.jsx';

const STEP_HAPTIC_MS = 8;
const ARROW_SIZE = 22;

function Grounding({ profileName }) {
  const [index, setIndex] = useState(0);
  const steps = groundingSteps();
  const done = index >= steps.length;

  const go = (delta) => {
    haptic(STEP_HAPTIC_MS);
    setIndex(current => Math.max(0, current + delta));
  };

  if (done) {
    return (
      <div className="ground-wrap">
        <div className="ground-done">{tName('grounding.done.message.named', 'grounding.done.message', profileName)}</div>
        <button type="button" className="btn btn-quiet ground-btn" onClick={() => setIndex(0)}>
          {t('games.common.restartButton')}
        </button>
      </div>
    );
  }

  const step = steps[index];
  return (
    <div className="ground-wrap">
      <div className="ground-prompt">{step.prompt}</div>
      <div className="ground-num" aria-hidden="true">{toLocaleDigits(step.n)}</div>
      <div className="ground-nav">
        {/* Logical order: "previous" sits at the inline START, so its chevron points that way. */}
        <button type="button" className="ground-arrow prev" aria-label={t('grounding.nav.previous')}
          disabled={index === 0} onClick={() => go(-1)}>
          <IcoChevronLeft size={ARROW_SIZE} />
        </button>
        <div className="ground-sense">{step.sense}</div>
        <button type="button" className="ground-arrow next" aria-label={t('grounding.nav.next')} onClick={() => go(1)}>
          <IcoChevronLeft size={ARROW_SIZE} />
        </button>
      </div>
    </div>
  );
}

export { Grounding };
