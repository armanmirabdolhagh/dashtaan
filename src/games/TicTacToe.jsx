// Tic-tac-toe with a full-search (no pruning needed at this board size) minimax AI.
// Two difficulty tiers: 'hard' (unbeatable) and 'normal' (occasionally plays a suboptimal
// move so the game isn't purely punishing) — see GAMES_HUB_SPEC.md §1 for the reasoning.
import { useState, useCallback, useMemo } from 'react';
import { haptic } from '../lib.js';
import { t } from '../i18n.js';
import { tName } from '../nameCopy.js';

const LINES = [
  [0,1,2],[3,4,5],[6,7,8], // rows
  [0,3,6],[1,4,7],[2,5,8], // cols
  [0,4,8],[2,4,6],          // diagonals
];

function winnerOf(b) {
  for (const [a,c,d] of LINES) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  if (b.every(Boolean)) return 'draw';
  return null;
}

// Minimax: 'O' is the AI (maximizing for O winning), 'X' is the human.
function minimax(board, player) {
  const w = winnerOf(board);
  if (w === 'O') return { score: 1 };
  if (w === 'X') return { score: -1 };
  if (w === 'draw') return { score: 0 };

  const moves = [];
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    const next = board.slice();
    next[i] = player;
    const result = minimax(next, player === 'O' ? 'X' : 'O');
    moves.push({ index: i, score: result.score });
  }
  if (player === 'O') {
    return moves.reduce((best, m) => (m.score > best.score ? m : best));
  }
  return moves.reduce((best, m) => (m.score < best.score ? m : best));
}

function bestMove(board, difficulty) {
  const empty = board.map((v, i) => (v ? null : i)).filter(v => v !== null);
  if (!empty.length) return -1;
  // 'normal': ~20% chance of a random legal move instead of the optimal one.
  if (difficulty === 'normal' && Math.random() < 0.2) {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let best = null;
  for (const i of empty) {
    const next = board.slice();
    next[i] = 'O';
    const { score } = minimax(next, 'X');
    if (best === null || score > best.score) best = { index: i, score };
  }
  return best.index;
}

function TicTacToe({ stats, difficulty, onDifficultyChange, onResult, profileName }) {
  const [board, setBoard] = useState(Array(9).fill(null));
  const [turn, setTurn] = useState('X'); // human is always X, goes first
  const [locked, setLocked] = useState(false);

  const winner = useMemo(() => winnerOf(board), [board]);

  const reset = useCallback(() => { haptic(6); setBoard(Array(9).fill(null)); setTurn('X'); setLocked(false); }, []);

  const playHuman = useCallback((i) => {
    if (winner || locked || board[i] || turn !== 'X') return;
    haptic(10);
    const next = board.slice();
    next[i] = 'X';
    setBoard(next);
    const w = winnerOf(next);
    if (w) { finish(w); return; }
    setTurn('O');
    setLocked(true);
    setTimeout(() => {
      const move = bestMove(next, difficulty);
      const after = next.slice();
      if (move >= 0) after[move] = 'O';
      setBoard(after);
      const w2 = winnerOf(after);
      if (w2) finish(w2);
      else { setTurn('X'); setLocked(false); }
    }, 350); // small pause so the AI move doesn't feel instant/robotic
  }, [board, winner, locked, turn, difficulty]);

  function finish(w) {
    haptic(w === 'draw' ? 12 : 24);
    setLocked(true);
    if (onResult) onResult(w === 'X' ? 'win' : w === 'O' ? 'loss' : 'draw');
  }

  return (
    <div className="ttt-wrap">
      <div className="seg-toggle" style={{ maxWidth: 200, margin: '0 auto 14px' }}>
        <button className={difficulty === 'normal' ? 'on' : ''} onClick={() => onDifficultyChange('normal')}>{t('ticTacToe.difficulty.normal')}</button>
        <button className={difficulty === 'hard' ? 'on' : ''} onClick={() => onDifficultyChange('hard')}>{t('ticTacToe.difficulty.hard')}</button>
      </div>
      {/* role="group", not "grid" (axe 2026-11-16): a grid needs row and gridcell children and arrow-key
          movement; these are nine plain buttons, which a labelled group describes truthfully. */}
      <div className="ttt-board" data-game-board role="group" aria-label={t('ticTacToe.board.ariaLabel')}>
        {board.map((v, i) => (
          <button
            key={i}
            type="button"
            className={'ttt-cell' + (v ? ' filled' : '')}
            disabled={!!v || !!winner || locked}
            onClick={() => playHuman(i)}
            aria-label={v ? (v === 'X' ? t('ticTacToe.cell.mine') : t('ticTacToe.cell.opponent')) : t('ticTacToe.cell.empty')}
          >{v}</button>
        ))}
      </div>
      <div className="ttt-status">
        {winner === 'X' && tName('ticTacToe.status.win.named', 'ticTacToe.status.win', profileName)}
        {winner === 'O' && t('ticTacToe.status.loss')}
        {winner === 'draw' && t('ticTacToe.status.draw')}
        {!winner && (turn === 'X' ? tName('ticTacToe.status.yourTurn.named', 'ticTacToe.status.yourTurn', profileName) : t('ticTacToe.status.opponentTurn'))}
      </div>
      {stats && (
        <div className="ttt-stats">{t('ticTacToe.stats.summary', { wins: stats.wins, losses: stats.losses, draws: stats.draws })}</div>
      )}
      {(winner) && <button type="button" className="btn btn-quiet" onClick={reset}>{t('ticTacToe.actions.playAgain')}</button>}
    </div>
  );
}

export { TicTacToe };
