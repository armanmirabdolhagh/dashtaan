// Dots-and-boxes rules and Dashtan's move choice — pure, no React, so the game's logic is tested
// without mounting anything (test/dots-game.test.js). Board geometry lives here too because the
// rules and the drawing must agree on it.
export const COLS = 8; // dots per row
export const ROWS = 10; // dots per column
// The board scales to its container's width. On a 360px phone the Rest tab leaves 328px, so one
// unit ≈ 328/342 px and the gap between dots is ≈44px — the touch-target floor, by construction.
export const GAP = 46; // viewBox units between dots
export const PAD = 10;

export const BOARD_W = PAD * 2 + GAP * (COLS - 1);
export const BOARD_H = PAD * 2 + GAP * (ROWS - 1);

// Every line, keyed 'h-r-c' (dot r,c → r,c+1) or 'v-r-c' (dot r,c → r+1,c).
function allEdges() {
  const edges = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) edges.push(`h-${r}-${c}`);
  for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) edges.push(`v-${r}-${c}`);
  return edges;
}
export const EDGES = allEdges();

export function boxSides(r, c) {
  return [`h-${r}-${c}`, `h-${r + 1}-${c}`, `v-${r}-${c}`, `v-${r}-${c + 1}`];
}

// The (one or two) boxes a line borders.
function boxesOf(edge) {
  const [kind, rs, cs] = edge.split('-');
  const r = Number(rs), c = Number(cs);
  const boxes = kind === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
  return boxes.filter(([br, bc]) => br >= 0 && bc >= 0 && br < ROWS - 1 && bc < COLS - 1);
}

function sidesDrawn(drawn, r, c) {
  return boxSides(r, c).filter(edge => drawn.has(edge)).length;
}

// Boxes this line would close, given what is already drawn.
export function closes(drawn, edge) {
  return boxesOf(edge).filter(([r, c]) => sidesDrawn(drawn, r, c) === 3);
}

// Boxes this line would leave on three sides — free for the next player to take.
function givesAway(drawn, edge) {
  return boxesOf(edge).filter(([r, c]) => sidesDrawn(drawn, r, c) === 2).length;
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function chooseAiEdge(drawn) {
  const free = EDGES.filter(edge => !drawn.has(edge));
  const closing = free.filter(edge => closes(drawn, edge).length > 0);
  if (closing.length) return pickRandom(closing);
  const safe = free.filter(edge => givesAway(drawn, edge) === 0);
  if (safe.length) return pickRandom(safe);
  const fewest = Math.min(...free.map(edge => givesAway(drawn, edge)));
  return pickRandom(free.filter(edge => givesAway(drawn, edge) === fewest));
}

export function edgeCoords(edge) {
  const [kind, rs, cs] = edge.split('-');
  const r = Number(rs), c = Number(cs);
  const x1 = PAD + c * GAP, y1 = PAD + r * GAP;
  return kind === 'h' ? { x1, y1, x2: x1 + GAP, y2: y1 } : { x1, y1, x2: x1, y2: y1 + GAP };
}


// `drawn`: edge → who drew it. `owners`: 'r-c' box → who closed it. She always starts.
export const newGame = () => ({ drawn: new Map(), owners: new Map(), turn: 'you' });

// One move by either player. Closing a box keeps the turn; otherwise it passes. An illegal move
// (line already drawn, or not this player's turn) returns the same state object.
export function applyMove(state, edge, player) {
  if (state.drawn.has(edge) || state.turn !== player) return state;
  const closed = closes(state.drawn, edge);
  const drawn = new Map(state.drawn).set(edge, player);
  const owners = new Map(state.owners);
  closed.forEach(([r, c]) => owners.set(`${r}-${c}`, player));
  const turn = closed.length ? player : (player === 'you' ? 'dashtan' : 'you');
  return { drawn, owners, turn };
}
