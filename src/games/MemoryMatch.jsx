// کارت حافظه (was جفت‌یابی) — icon pair-matching memory game with 3D card flips; plain outlined backs per the 2026-10-12 mockup.
// Card faces draw fresh from an 18-icon pool. 12 pairs / 24 cards in a 4×6 grid since the
// 2026-10-12 redesign (the design mockup; was 6 pairs / 4×3) — 24 buttons is still nothing for a
// low-end phone, and six pairs were solved before the game had begun to be a game.
import { useState, useRef, useEffect, useCallback } from 'react';
import { haptic } from '../lib.js';
import { toLocaleDigits } from '../format.js';
import { t } from '../i18n.js';
import { tName } from '../nameCopy.js';
import { MEMORY_PAIRS } from '../engine.js';
import { IcoMoon, IcoSun, IcoBell, IcoCloud, IcoLock, IcoPhone, IcoHeart, IcoLeaf, IcoDrop, IcoRing, IcoBolt, IcoCheck, IcoStop, IcoPlay, IcoCards, IcoWave, IcoNote, IcoChat } from '../icons.jsx';

const FACE_POOL = {
  moon: IcoMoon, sun: IcoSun, bell: IcoBell, cloud: IcoCloud, lock: IcoLock, phone: IcoPhone,
  heart: IcoHeart, leaf: IcoLeaf, drop: IcoDrop, ring: IcoRing, bolt: IcoBolt, check: IcoCheck,
  stop: IcoStop, play: IcoPlay, cards: IcoCards, wave: IcoWave, note: IcoNote, chat: IcoChat,
};
const FACE_POOL_IDS = Object.keys(FACE_POOL);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeGame() {
  const faceIds = shuffle(FACE_POOL_IDS).slice(0, MEMORY_PAIRS);
  const deck = shuffle(faceIds.flatMap(id => [id, id]));
  return { deck, faceIds };
}

function MemoryMatch({ best, onBest, profileName }) {
  const [{ deck, faceIds }, setGame] = useState(makeGame);
  const [up, setUp] = useState([]);           // indices of currently face-up, unmatched cards (≤2)
  const [matched, setMatched] = useState(() => new Set()); // face ids already paired
  const [moves, setMoves] = useState(0);
  const timerRef = useRef(null);
  const reportedRef = useRef(false);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const won = matched.size === faceIds.length;

  // Report the best score exactly once per finished game.
  useEffect(() => {
    if (won && !reportedRef.current) {
      reportedRef.current = true;
      if (best == null || moves < best) onBest(moves);
    }
  }, [won, moves, best, onBest]);

  const tap = useCallback((i) => {
    if (up.length === 2 || up.includes(i) || matched.has(deck[i])) return;
    haptic(8);
    const next = [...up, i];
    setUp(next);
    if (next.length === 2) {
      setMoves(m => m + 1);
      const [a, b] = next;
      if (deck[a] === deck[b]) {
        haptic(20);
        timerRef.current = setTimeout(() => {
          setMatched(prev => new Set(prev).add(deck[a]));
          setUp([]);
        }, 350);
      } else {
        timerRef.current = setTimeout(() => setUp([]), 800);
      }
    }
  }, [up, matched, deck]);

  const reset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    reportedRef.current = false;
    setGame(makeGame());
    setUp([]);
    setMatched(new Set());
    setMoves(0);
  }, []);

  return (
    <div className="memory-wrap">
      <div className="memory-status">
        <span className="memory-stat-pill">
          {t('memoryMatch.status.moves', { value: toLocaleDigits(moves) })}
        </span>
        {best != null && (
          <span className="memory-stat-pill memory-record-pill">
            ★ {t('memoryMatch.status.record', { value: toLocaleDigits(best) })}
          </span>
        )}
      </div>
      <div className="memory-grid" data-game-board role="group" aria-label={t('memoryMatch.grid.ariaLabel')}>
        {deck.map((id, i) => {
          const isUp = up.includes(i) || matched.has(id);
          const isMatched = matched.has(id);
          const Face = FACE_POOL[id];
          return (
            <button
              key={i}
              type="button"
              className={'memory-card' + (isUp ? ' up' : '') + (isMatched ? ' matched' : '')}
              aria-label={isUp ? t('memoryMatch.card.faceUp') : t('memoryMatch.card.faceDown')}
              onClick={() => tap(i)}
            >
              <span className="memory-inner">
                <span className="memory-face memory-back" aria-hidden="true" />
                <span className="memory-face memory-front" aria-hidden="true">
                  <Face size={24} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {won && (
        <div className="memory-win">
          <div className="memory-win-title">🎉 {tName('memoryMatch.win.message.named', 'memoryMatch.win.message', profileName, { value: toLocaleDigits(moves) })}</div>
          <button type="button" className="btn btn-signal" onClick={reset}>
            {t('games.common.restartButton')}
          </button>
        </div>
      )}
    </div>
  );
}

export { MemoryMatch };
