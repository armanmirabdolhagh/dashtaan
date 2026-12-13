// Games/Relax hub — "Peace Time" (2026-10-12 redesign from the design eight mockups; replaced the
// 2026-09-28 nine-tile grid). Eight equal black tiles in a 2-column grid: Breath, Stretch, Feel,
// Listen, Won, Remember, Cards, Care. Each opens its own page under a × close control.
// No tile is tangerine by default (2026-11-29, : Listen used to be the fixed accent). A tile
// turns tangerine while it is pressed and stays tangerine as the one she chose last, so the hub shows
// where she just was when she comes back. The choice is session-only state, never persisted.
//
// What the redesign dropped, and why:
//   - the three fidgets (bubble wrap, spinner, pond) — not in the mockups; their files, sounds,
//     styles and strings went with them.
//   - the always-visible ambient pill — sound now has its own Listen page. The ENGINE still lives
//     here (useAmbientSound), not in that page, so sound keeps playing while she opens another
//     activity; the Listen tile shows bars while it does.
// What stayed although the mockups do not show it: tic-tac-toe, as the second game on the Won page
// next to the new dots-and-boxes (it was kept once already by explicit request), and the
// score-reset control.
// Icons are traced from the design tile design (hubTileIcons.jsx, 2026-11-29); the native apps draw the
// same glyphs from scripts/native-icons.mjs's game_tile_* assets.
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { TicTacToe } from './TicTacToe.jsx';
import { DotsGame } from './DotsGame.jsx';
import { BreathingGuide } from './BreathingGuide.jsx';
import { YogaFlow } from './YogaFlow.jsx';
import { Grounding } from './Grounding.jsx';
import { useAmbientSound, ListenPlayer } from './AmbientPlayer.jsx';
import { MemoryMatch } from './MemoryMatch.jsx';
import { SimonGame } from './SimonGame.jsx';
import { CarePage } from './CarePage.jsx';
import { t } from '../i18n.js';
import { tName } from '../nameCopy.js';
import { MEMORY_PAIRS } from '../engine.js';
import { IcoTrash, IcoClose } from '../icons.jsx';
import { HubBreath, HubStretch, HubFeel, HubListen, HubWon, HubRemember, HubCards, HubCare, HUB_TILE_ICON_SIZE } from './hubTileIcons.jsx';
import { askConfirm } from '../ConfirmDialog.jsx';

// Keys, not literal labels — resolved via t() at each use site, same pattern as components.jsx's
// DAY_TAB_META.
const TITLE_KEYS = {
  breathing: 'gamesHub.titles.breathing',
  yoga: 'gamesHub.titles.yoga',
  grounding: 'gamesHub.titles.grounding',
  listen: 'gamesHub.titles.listen',
  versus: 'gamesHub.titles.versus',
  simon: 'gamesHub.titles.simon',
  memory: 'gamesHub.titles.memory',
  care: 'gamesHub.titles.care',
};

// Hub order = grid order. Exported for scripts/native-icons.mjs: the native apps draw these tiles from
// the same glyphs.
export const HUB_TILES = [
  { id: 'breathing', Icon: HubBreath },
  { id: 'yoga', Icon: HubStretch },
  { id: 'grounding', Icon: HubFeel },
  { id: 'listen', Icon: HubListen },
  { id: 'versus', Icon: HubWon },
  { id: 'simon', Icon: HubRemember },
  { id: 'memory', Icon: HubCards },
  { id: 'care', Icon: HubCare },
];
const CLOSE_ICON_SIZE = 22;

function HubTile({ tile, index, chosen, playing, onOpen }) {
  const { id, Icon } = tile;
  return (
    <button type="button" className={`game-card game-card-${id}` + (chosen ? ' accent' : '')}
      style={{ '--i': index }} onClick={() => onOpen(id)} data-game={id}>
      <span className="game-card-icon" aria-hidden="true"><Icon size={HUB_TILE_ICON_SIZE} /></span>
      <span className="game-card-title">{t(TITLE_KEYS[id])}</span>
      {playing && <span className="ambient-eq on" aria-hidden="true"><span /><span /><span /></span>}
    </button>
  );
}

// The Won page: two games against Dashtan. Dots-and-boxes is the mockup's; tic-tac-toe stays.
function Versus({ games, onUpdate, profileName }) {
  const [mode, setMode] = useState('dots');
  const count = (record, result) => {
    const key = result === 'win' ? 'wins' : result === 'loss' ? 'losses' : 'draws';
    return { ...record, [key]: (record[key] || 0) + 1 };
  };
  return (
    <>
      <div className="seg-toggle versus-toggle">
        <button type="button" className={mode === 'dots' ? 'on' : ''} onClick={() => setMode('dots')}>{t('versus.mode.dots')}</button>
        <button type="button" className={mode === 'ttt' ? 'on' : ''} onClick={() => setMode('ttt')}>{t('versus.mode.ttt')}</button>
      </div>
      {mode === 'dots' && (
        <DotsGame profileName={profileName} stats={games.dots} onResult={result => onUpdate({ dots: count(games.dots, result) })} />
      )}
      {mode === 'ttt' && (
        <TicTacToe
          profileName={profileName}
          stats={games.ticTacToe}
          difficulty={games.ticTacToe.difficulty}
          onDifficultyChange={d => onUpdate({ ticTacToe: { ...games.ticTacToe, difficulty: d } })}
          onResult={result => onUpdate({ ticTacToe: count(games.ticTacToe, result) })}
        />
      )}
    </>
  );
}

// Fit the open game's board between the top of the game and the bottom nav (2026-11-16, : the
// tic-tac-toe, dots and memory boards needed a scroll on small phones). The game is laid out once at
// its natural size; whatever is NOT the board (close button, toggles, scores, status) is measured, and
// the rest of the visible height becomes --board-max-h, which each board's CSS turns into its own size
// (index.css, "Boards fit the screen"). Each board marks itself with data-game-board. A ResizeObserver
// re-fits when the content changes (the dots / tic-tac-toe toggle, a finished game's message) and on
// rotation. Without the variable (no JS, or a game without a board) every board keeps its old size.
const BOARD_FIT_GAP_PX = 12;
// The page scrolls inside <body> (overflow-y:auto), not the window, so the scroller is looked up.
function scrollParent(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement || document.documentElement;
}
function useFitBoard(detailRef, open) {
  useLayoutEffect(() => {
    const detail = detailRef.current;
    if (!detail || typeof ResizeObserver === 'undefined') return undefined;
    const scroller = scrollParent(detail);
    scroller.scrollTop = 0;   // the game opens at the top, so the measured space is the visible space
    let lastPx = null;
    const fit = () => {
      const board = detail.querySelector('[data-game-board]');
      if (!board) { detail.style.removeProperty('--board-max-h'); lastPx = null; return; }
      const nav = document.querySelector('nav.nav');
      const bottomLimit = nav ? nav.getBoundingClientRect().top : window.innerHeight;
      const detailTop = detail.getBoundingClientRect().top + scroller.scrollTop;
      const chrome = detail.getBoundingClientRect().height - board.getBoundingClientRect().height;
      const px = Math.floor(bottomLimit - detailTop - chrome - BOARD_FIT_GAP_PX);
      if (!Number.isFinite(px) || px === lastPx) return;
      lastPx = px;
      detail.style.setProperty('--board-max-h', `${px}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(detail);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [detailRef, open]);
}

function GamesHub({ games, onUpdate, homeSignal, profileName }) {
  const [open, setOpen] = useState(null);
  const [chosen, setChosen] = useState(null);
  const openTile = id => { setChosen(id); setOpen(id); };
  const detailRef = useRef(null);
  useFitBoard(detailRef, open);

  // Re-tapping the Rest tab in the bottom nav returns to the hub (App bumps homeSignal). Compared
  // against the value at mount rather than skipping the first run, so a StrictMode double effect
  // can never close a deep-linked activity on arrival.
  const homeSignalAtMount = useRef(homeSignal);
  useEffect(() => {
    if (homeSignal !== homeSignalAtMount.current) setOpen(null);
  }, [homeSignal]);

  const sound = useAmbientSound({
    volume: games.ambient.volume,
    onTrackChange: id => onUpdate({ ambient: { ...games.ambient, lastTrack: id } }),
  });

  const toggleFavorite = (id) => {
    const favorites = games.ambient.favorites.includes(id)
      ? games.ambient.favorites.filter(item => item !== id)
      : [...games.ambient.favorites, id];
    onUpdate({ ambient: { ...games.ambient, favorites } });
  };

  const tttTotal = (games.ticTacToe.wins || 0) + (games.ticTacToe.losses || 0) + (games.ticTacToe.draws || 0);
  const dotsTotal = (games.dots.wins || 0) + (games.dots.losses || 0) + (games.dots.draws || 0);

  // Reset for the score-bearing games only (dots, tic-tac-toe, memory, simon). Requested 2026-08-09
  //: before it, the only way to clear a score was "wipe all data", which also deletes
  // cycle history — far too destructive for "I want a fresh high score."
  const hasScores = tttTotal > 0 || dotsTotal > 0 || games.memory.best != null || games.simon.best > 0;
  const resetScores = async () => {
    if (!(await askConfirm(t('gamesHub.resetScores.confirm'), { confirmLabel: t('gamesHub.resetScores.button'), cancelLabel: t('lockSettings.panel.cancelButton'), danger: true }))) return;
    onUpdate({
      ticTacToe: { ...games.ticTacToe, wins: 0, losses: 0, draws: 0 },
      dots: { wins: 0, losses: 0, draws: 0 },
      memory: { best: null, pairs: MEMORY_PAIRS },
      simon: { best: 0 },
    });
  };

  return (
    <div className="games-hub">
      {!open && (
        <>
          <div className="games-hub-head" style={{ '--i': 0 }}>
            <div className="games-hub-title">{tName('gamesHub.header.title.named', 'gamesHub.header.title', profileName)}</div>
          </div>

          <div className="games-grid">
            {HUB_TILES.map((tile, index) => (
              <HubTile key={tile.id} tile={tile} index={index + 1} onOpen={openTile}
                chosen={tile.id === chosen} playing={tile.id === 'listen' && sound.playing} />
            ))}
          </div>

          {hasScores && (
            <div className="games-hub-foot">
              <button type="button" className="games-reset-btn" onClick={resetScores}>
                <IcoTrash size={14} /> {t('gamesHub.resetScores.button')}
              </button>
            </div>
          )}
        </>
      )}

      {open && (
        <div ref={detailRef} className={`game-detail game-detail-${open}`}>
          <div className="game-detail-head">
            <button type="button" className="game-close" aria-label={t('gamesHub.actions.close')} onClick={() => setOpen(null)}>
              <IcoClose size={CLOSE_ICON_SIZE} />
            </button>
            <h2 className="sr-only">{t(TITLE_KEYS[open])}</h2>
          </div>

          {open === 'breathing' && (
            <BreathingGuide
              profileName={profileName}
              pattern={games.breathing.pattern}
              onPatternChange={p => onUpdate({ breathing: { ...games.breathing, pattern: p, lastUsedAt: new Date().toISOString() } })}
            />
          )}
          {open === 'yoga' && <YogaFlow />}
          {open === 'grounding' && <Grounding profileName={profileName} />}
          {open === 'listen' && (
            <ListenPlayer
              sound={sound}
              track={games.ambient.lastTrack}
              favorites={games.ambient.favorites}
              volume={games.ambient.volume}
              onSelect={id => onUpdate({ ambient: { ...games.ambient, lastTrack: id } })}
              onToggleFavorite={toggleFavorite}
              onVolumeChange={v => onUpdate({ ambient: { ...games.ambient, volume: v } })}
            />
          )}
          {open === 'versus' && <Versus games={games} onUpdate={onUpdate} profileName={profileName} />}
          {open === 'simon' && (
            <SimonGame profileName={profileName} best={games.simon.best} onBest={b => onUpdate({ simon: { best: b } })} />
          )}
          {open === 'memory' && (
            <MemoryMatch profileName={profileName} best={games.memory.best} onBest={b => onUpdate({ memory: { best: b, pairs: MEMORY_PAIRS } })} />
          )}
          {open === 'care' && <CarePage />}
        </div>
      )}
    </div>
  );
}

export { GamesHub };
