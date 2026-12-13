// Dots and boxes against Dashtan (2026-10-12, from the maintainers' "YOU / Dashtaan" dot-grid mockup).
// Take turns drawing one line between two neighbouring dots; whoever closes a box owns it and
// moves again. Most boxes wins.
//
// The board is 8×10 dots, not the mockup's 10×14: at 10 columns the gap between dots on a 360px
// phone is ~34px, under the app's 44px touch-target floor, and a line you cannot hit reliably is
// the opposite of restful. 8 columns keeps every line ≥44px apart on the narrowest supported
// screen while staying a tall, mockup-shaped grid.
//
// Dashtan plays a short greedy strategy, not a solver: take any box it can close, otherwise draw a
// line that hands her no box, otherwise give away as few as it can. Beatable, and it does not
// throw the game either.
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { haptic } from '../lib.js';
import { t } from '../i18n.js';
import { shortName, tName } from '../nameCopy.js';
import { toLocaleDigits } from '../format.js';
import { COLS, ROWS, GAP, PAD, BOARD_W, BOARD_H, EDGES, closes, chooseAiEdge, edgeCoords, newGame, applyMove } from './dotsLogic.js';

const DOT_RADIUS = 5;
const HIT_WIDTH = 30;
const AI_DELAY_MS = 420;
const MOVE_HAPTIC_MS = 8;
const BOX_HAPTIC_MS = 20;

function DotsGame({ stats, onResult, profileName }) {
  const [game, setGame] = useState(newGame);
  const reportedRef = useRef(false);
  const { drawn, owners, turn } = game;

  const score = useMemo(() => {
    let you = 0, dashtan = 0;
    owners.forEach(owner => { if (owner === 'you') you += 1; else dashtan += 1; });
    return { you, dashtan };
  }, [owners]);

  const over = owners.size === (ROWS - 1) * (COLS - 1);

  const play = useCallback((edge, player) => setGame(prev => applyMove(prev, edge, player)), []);

  useEffect(() => {
    if (over || turn !== 'dashtan') return undefined;
    const timer = setTimeout(() => play(chooseAiEdge(drawn), 'dashtan'), AI_DELAY_MS);
    return () => clearTimeout(timer);
  }, [over, turn, drawn, play]);

  useEffect(() => {
    if (!over || reportedRef.current) return;
    reportedRef.current = true;
    onResult(score.you > score.dashtan ? 'win' : score.you < score.dashtan ? 'loss' : 'draw');
  }, [over, score, onResult]);

  const tapEdge = (edge) => {
    if (over || turn !== 'you' || drawn.has(edge)) return;
    haptic(closes(drawn, edge).length ? BOX_HAPTIC_MS : MOVE_HAPTIC_MS);
    play(edge, 'you');
  };

  const restart = () => {
    reportedRef.current = false;
    setGame(newGame());
  };

  const status = over
    ? (score.you > score.dashtan ? tName('dotsGame.status.win.named', 'dotsGame.status.win', profileName) : score.you < score.dashtan ? t('dotsGame.status.loss') : t('dotsGame.status.draw'))
    : (turn === 'you' ? tName('dotsGame.status.yourTurn.named', 'dotsGame.status.yourTurn', profileName) : t('dotsGame.status.dashtanTurn'));

  return (
    <div className="dots-wrap">
      <div className="dots-head">
        <dl className="dots-score">
          <div className="dots-score-row you"><dt>{shortName(profileName) || t('dotsGame.score.you')}</dt><dd>{toLocaleDigits(score.you)}</dd></div>
          <div className="dots-score-row dashtan"><dt>{t('dotsGame.score.dashtan')}</dt><dd>{toLocaleDigits(score.dashtan)}</dd></div>
        </dl>
        <div className="dots-status" aria-live="polite">{status}</div>
      </div>

      <svg className="dots-board" data-game-board style={{ '--dots-ratio': BOARD_W / BOARD_H }} viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} role="group" aria-label={t('dotsGame.board.ariaLabel')}>
        {[...owners].map(([key, owner]) => {
          const [r, c] = key.split('-').map(Number);
          return <rect key={key} className={'dots-box ' + owner} x={PAD + c * GAP} y={PAD + r * GAP} width={GAP} height={GAP} />;
        })}
        {EDGES.map(edge => {
          const coords = edgeCoords(edge);
          const owner = drawn.get(edge);
          return (
            <g key={edge}>
              {owner && <line className={'dots-line ' + owner} {...coords} />}
              {!owner && !over && (
                <line
                  className="dots-hit" {...coords} strokeWidth={HIT_WIDTH}
                  role="button" tabIndex={turn === 'you' ? 0 : -1}
                  aria-label={t('dotsGame.line.ariaLabel')}
                  onClick={() => tapEdge(edge)}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); tapEdge(edge); } }}
                />
              )}
            </g>
          );
        })}
        {Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (__, c) => (
          <circle key={`${r}-${c}`} className="dots-dot" cx={PAD + c * GAP} cy={PAD + r * GAP} r={DOT_RADIUS} />
        )))}
      </svg>

      <div className="dots-foot">
        {over && (
          <button type="button" className="btn btn-signal" onClick={restart}>{t('dotsGame.actions.playAgain')}</button>
        )}
        <div className="dots-stats">
          {t('dotsGame.stats.summary', { wins: stats.wins || 0, losses: stats.losses || 0, draws: stats.draws || 0 })}
        </div>
      </div>
    </div>
  );
}

export { DotsGame };
