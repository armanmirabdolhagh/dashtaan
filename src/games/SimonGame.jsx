// Remember (was دنباله‌ها) — Simon-style sequence memory. 2026-10-12 redesign from the design mockup:
// four flat squares in the palette's tangerine / cobalt / almond / grey, and the score as one large
// number under them. Four consonant musical tones (C4, E4, G4, C5) synthesized live via Web Audio.
import { useState, useRef, useEffect, useCallback } from 'react';
import { haptic } from '../lib.js';
import { toLocaleDigits } from '../format.js';
import { t } from '../i18n.js';
import { tName } from '../nameCopy.js';

// C4 E4 G4 C5 — a consonant major chord in any permutation
const PAD_FREQS = [261.63, 329.63, 392.0, 523.25];

function SimonGame({ best, onBest, profileName }) {
  const [seq, setSeq] = useState([]);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState('idle'); // idle | show | pause | input | over
  const [lit, setLit] = useState(null);
  const ctxRef = useRef(null);
  const flashRef = useRef(null);

  const tone = useCallback((p) => {
    try {
      if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = ctxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = PAD_FREQS[p];
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.4);
    } catch { /* audio unavailable — still playable visually */ }
  }, []);

  // Cleanup on unmount
  useEffect(() => () => {
    if (flashRef.current) clearTimeout(flashRef.current);
    if (ctxRef.current) { try { ctxRef.current.close(); } catch { /* closed */ } }
  }, []);

  // Playback of sequence
  useEffect(() => {
    if (phase !== 'show') return;
    let i = 0;
    const iv = setInterval(() => {
      if (i < seq.length) {
        const p = seq[i];
        setLit(p);
        tone(p);
        flashRef.current = setTimeout(() => setLit(null), 340);
        i++;
      } else {
        clearInterval(iv);
        setStep(0);
        setPhase('input');
      }
    }, 560);
    return () => clearInterval(iv);
  }, [phase, seq, tone]);

  const start = useCallback(() => {
    setSeq([Math.floor(Math.random() * 4)]);
    setStep(0);
    setPhase('show');
  }, []);

  const press = useCallback((p) => {
    if (phase !== 'input') return;
    haptic(10);
    tone(p);
    setLit(p);
    flashRef.current = setTimeout(() => setLit(null), 220);
    if (p !== seq[step]) {
      setPhase('over');
      return;
    }
    const nextStep = step + 1;
    if (nextStep === seq.length) {
      if (seq.length > (best || 0)) onBest(seq.length);
      setPhase('pause');
      flashRef.current = setTimeout(() => {
        setSeq(s => [...s, Math.floor(Math.random() * 4)]);
        setPhase('show');
      }, 650);
    } else {
      setStep(nextStep);
    }
  }, [phase, seq, step, best, onBest, tone]);

  // Rounds fully repeated back: the current sequence counts only once she has finished it.
  const score = phase === 'idle' ? 0
    : (phase === 'pause' ? seq.length : Math.max(seq.length - 1, 0));

  return (
    <div className="simon-wrap">
      <div className="simon-status">
        {phase === 'idle' && t('simonGame.status.idle')}
        {phase === 'show' && t('simonGame.status.show')}
        {phase === 'pause' && t('simonGame.status.pause')}
        {phase === 'input' && t('simonGame.status.inputTurn', { value: toLocaleDigits(seq.length) })}
        {phase === 'over' && tName('simonGame.status.overResult.named', 'simonGame.status.overResult', profileName, { value: toLocaleDigits(score) })}
      </div>

      <div className="simon-pads" data-game-board role="group" aria-label={t('simonGame.pads.ariaLabel')}>
        {[0, 1, 2, 3].map(p => (
          <button
            key={p}
            type="button"
            className={'simon-btn p' + p + (lit === p ? ' lit' : '')}
            aria-label={t('simonGame.pad.ariaLabel', { value: toLocaleDigits(p + 1) })}
            disabled={phase !== 'input'}
            onClick={() => press(p)}
          />
        ))}
      </div>

      <div className="simon-score">
        <div className="simon-score-num">{toLocaleDigits(score)}</div>
        <div className="simon-score-label">{t('simonGame.score.label')}</div>
      </div>

      <div className="simon-foot">
        {(phase === 'idle' || phase === 'over') && (
          <button type="button" className="btn btn-signal" onClick={start}>
            {phase === 'over' ? t('games.common.restartButton') : t('games.common.startButton')}
          </button>
        )}
        {best > 0 && (
          <div className="simon-best">
            ★ {t('games.common.recordLabel', { value: toLocaleDigits(best) })}
          </div>
        )}
      </div>
    </div>
  );
}

export { SimonGame };
