/**
 * Triple Monsters — user interface.
 * All game rules live in game.js; this file only handles screens, input,
 * rendering and saving best scores.
 */
import {
  MAX_ROWS,
  MAX_COLS,
  createBoard,
  cloneBoard,
  clampSize,
  placeMonster,
  isFull,
  bestLevel,
  randInt,
  generateRandomBoard,
} from "./game.js";

/* ---------- Settings ---------- */
const UNDO_MAX = 3;
const TETRIS_SPAWN = { min: 0, max: 5 };
const QUEUE_LENGTH = 3;
const MODE_LABELS = { classic: "Classic", tetris: "Tetris", randomizer: "Randomizer" };
const STORAGE = {
  helpSeen: "tm_help_seen",
  size: "tm_last_size",
  best: (mode) => `tm_best_${mode}`,
};

/* ---------- State ---------- */
const state = {
  mode: "classic",
  rows: 4,
  cols: 6,
  board: createBoard(4, 6),
  score: 0,
  moves: 0,
  queue: [],
  undoStack: [],
  lastPlaced: null, // { r, c, merged } for the animation
  focus: { r: 0, c: 0 }, // keyboard cursor
  gameOver: false,
};

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const screens = {
  home: $("homeScreen"),
  menu: $("menuScreen"),
  config: $("configScreen"),
  game: $("gameScreen"),
};
const el = {
  grid: $("grid"),
  score: $("score"),
  gain: $("gain"),
  best: $("best"),
  moves: $("moves"),
  undoBtn: $("undoBtn"),
  modeLabel: $("modeLabel"),
  queuePanel: $("queuePanel"),
  queueRow: $("queueRow"),
  rowsInput: $("rowsInput"),
  colsInput: $("colsInput"),
  overlay: $("gameOverOverlay"),
  finalScore: $("finalScore"),
  finalMoves: $("finalMoves"),
  bestLevel: $("bestLevel"),
  newBest: $("newBest"),
  undoFromOver: $("undoFromOverBtn"),
  help: $("helpModal"),
};

/* ---------- Storage (fails silently in private browsing) ---------- */
const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, String(value)); } catch { /* ignore */ }
  },
};
const getBest = (mode) => Number(storage.get(STORAGE.best(mode))) || 0;

/* ---------- Screens ---------- */
let currentScreen = "home";
function show(name) {
  for (const [key, section] of Object.entries(screens)) section.hidden = key !== name;
  currentScreen = name;
  if (name === "menu") refreshMenuBests();
}

function refreshMenuBests() {
  document.querySelectorAll("[data-best]").forEach((span) => {
    const best = getBest(span.dataset.best);
    span.textContent = best > 0 ? best.toLocaleString("en") : "–";
  });
}

/* ---------- Help dialog ---------- */
let focusBeforeHelp = null;
function openHelp() {
  focusBeforeHelp = document.activeElement;
  el.help.hidden = false;
  el.help.querySelector("[data-action='close-help']").focus();
}
function closeHelp() {
  el.help.hidden = true;
  storage.set(STORAGE.helpSeen, "1");
  focusBeforeHelp?.focus?.();
}
const isHelpOpen = () => !el.help.hidden;

/* ---------- Monster element ---------- */
function monsterEl(level, extraClass = "") {
  const m = document.createElement("div");
  m.className = `monster m${level} ${extraClass}`.trim();
  m.textContent = String(level);
  m.setAttribute("aria-hidden", "true");
  return m;
}

/* ---------- Game flow ---------- */
function newGame() {
  state.score = 0;
  state.moves = 0;
  state.undoStack = [];
  state.lastPlaced = null;
  state.gameOver = false;
  state.focus = { r: 0, c: 0 };
  state.board = state.mode === "randomizer"
    ? generateRandomBoard(state.rows, state.cols)
    : createBoard(state.rows, state.cols);
  state.queue = state.mode === "tetris"
    ? Array.from({ length: QUEUE_LENGTH }, () => randInt(TETRIS_SPAWN.min, TETRIS_SPAWN.max))
    : [];
  el.overlay.hidden = true;
  el.gain.textContent = "";
  render();
}

function startGame() {
  const { rows, cols } = clampSize(Number(el.rowsInput.value), Number(el.colsInput.value));
  state.rows = rows;
  state.cols = cols;
  el.rowsInput.value = rows;
  el.colsInput.value = cols;
  storage.set(STORAGE.size, `${rows}x${cols}`);
  el.modeLabel.textContent = MODE_LABELS[state.mode];
  show("game");
  newGame();
  focusCell(0, 0);
}

function nextMonsterLevel() {
  if (state.mode !== "tetris") return 0;
  const level = state.queue.shift();
  state.queue.push(randInt(TETRIS_SPAWN.min, TETRIS_SPAWN.max));
  return level;
}

function play(r, c) {
  if (state.gameOver || isHelpOpen() || state.board[r][c] !== null) return;

  state.undoStack.push({
    board: cloneBoard(state.board),
    score: state.score,
    moves: state.moves,
    queue: state.queue.slice(),
  });
  if (state.undoStack.length > UNDO_MAX) state.undoStack.shift();

  const level = nextMonsterLevel();
  const result = placeMonster(state.board, r, c, level);
  state.board = result.board;
  state.score += result.points;
  state.moves += 1;
  state.lastPlaced = { r, c, merged: result.merges.length > 0 };
  state.focus = { r, c };
  showGain(result.points, result.merges.length);

  render();
  focusCell(r, c);
  if (isFull(state.board)) endGame();
}

let gainTimer = null;
function showGain(points, chain) {
  clearTimeout(gainTimer);
  if (points <= 0) { el.gain.textContent = ""; return; }
  el.gain.style.opacity = "1";
  el.gain.textContent = `+${points}${chain > 1 ? ` (chain ×${chain})` : ""}`;
  gainTimer = setTimeout(() => { el.gain.style.opacity = "0"; }, 1200);
}

function undo() {
  const previous = state.undoStack.pop();
  if (!previous) return;
  state.board = previous.board;
  state.score = previous.score;
  state.moves = previous.moves;
  state.queue = previous.queue;
  state.lastPlaced = null;
  state.gameOver = false;
  el.overlay.hidden = true;
  el.gain.textContent = "";
  render();
  focusCell(state.focus.r, state.focus.c);
}

function endGame() {
  state.gameOver = true;
  const previousBest = getBest(state.mode);
  const isNewBest = state.score > previousBest;
  if (isNewBest) storage.set(STORAGE.best(state.mode), state.score);

  el.finalScore.textContent = state.score.toLocaleString("en");
  el.finalMoves.textContent = String(state.moves);
  el.bestLevel.textContent = String(bestLevel(state.board));
  el.newBest.hidden = !isNewBest;
  el.undoFromOver.hidden = state.undoStack.length === 0;
  el.overlay.hidden = false;
  el.best.textContent = Math.max(previousBest, state.score).toLocaleString("en");
  $("playAgainBtn").focus();
}

/* ---------- Rendering ---------- */
function render() {
  const { board, rows, cols } = state;
  el.grid.style.setProperty("--cols", cols);
  document.documentElement.style.setProperty("--cols", cols);
  el.grid.replaceChildren();

  for (let r = 0; r < rows; r++) {
    const row = document.createElement("div");
    row.setAttribute("role", "row");
    row.style.display = "contents";
    for (let c = 0; c < cols; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.setAttribute("role", "gridcell");
      cell.tabIndex = r === state.focus.r && c === state.focus.c ? 0 : -1;

      const level = board[r][c];
      if (level === null) {
        cell.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: empty`);
      } else {
        const last = state.lastPlaced;
        const anim = last && last.r === r && last.c === c ? (last.merged ? "pop" : "appear") : "";
        cell.appendChild(monsterEl(level, anim));
        cell.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: level ${level} monster`);
        cell.setAttribute("aria-disabled", "true");
      }
      row.appendChild(cell);
    }
    el.grid.appendChild(row);
  }

  el.score.textContent = state.score.toLocaleString("en");
  el.best.textContent = Math.max(getBest(state.mode), 0).toLocaleString("en");
  el.moves.textContent = String(state.moves);
  el.undoBtn.disabled = state.undoStack.length === 0;
  el.undoBtn.textContent = `↩︎ Undo (${state.undoStack.length})`;
  renderQueue();
}

function renderQueue() {
  el.queuePanel.hidden = state.mode !== "tetris";
  if (state.mode !== "tetris") return;
  el.queueRow.replaceChildren(...state.queue.map((level) => monsterEl(level)));
  el.queueRow.setAttribute("aria-label", `Next monsters: levels ${state.queue.join(", ")}`);
}

function focusCell(r, c) {
  state.focus = { r, c };
  const cells = el.grid.querySelectorAll(".cell");
  cells.forEach((cell) => {
    const active = Number(cell.dataset.r) === r && Number(cell.dataset.c) === c;
    cell.tabIndex = active ? 0 : -1;
    if (active && currentScreen === "game" && !isHelpOpen() && !state.gameOver) cell.focus();
  });
}

/* ---------- Events ---------- */
$("homeBtn").addEventListener("click", () => {
  show("menu");
  if (!storage.get(STORAGE.helpSeen)) openHelp();
});

document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.mode = btn.dataset.mode;
    show("config");
    $("startBtn").focus();
  });
});

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const [rows, cols] = btn.dataset.preset.split("x");
    el.rowsInput.value = rows;
    el.colsInput.value = cols;
  });
});

document.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "help") openHelp();
  if (action === "close-help") closeHelp();
  if (action === "menu") {
    el.overlay.hidden = true;
    show("menu");
  }
});

el.help.addEventListener("click", (event) => {
  if (event.target === el.help) closeHelp();
});

$("startBtn").addEventListener("click", startGame);
$("resetBtn").addEventListener("click", newGame);
$("playAgainBtn").addEventListener("click", newGame);
el.undoBtn.addEventListener("click", undo);
el.undoFromOver.addEventListener("click", undo);

el.grid.addEventListener("click", (event) => {
  const cell = event.target.closest(".cell");
  if (cell) play(Number(cell.dataset.r), Number(cell.dataset.c));
});

el.grid.addEventListener("keydown", (event) => {
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const delta = moves[event.key];
  if (!delta) return;
  event.preventDefault();
  const r = Math.min(state.rows - 1, Math.max(0, state.focus.r + delta[0]));
  const c = Math.min(state.cols - 1, Math.max(0, state.focus.c + delta[1]));
  focusCell(r, c);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && isHelpOpen()) closeHelp();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && currentScreen === "game") {
    event.preventDefault();
    undo();
  }
});

/* ---------- Start-up ---------- */
const savedSize = storage.get(STORAGE.size);
if (savedSize) {
  const [rows, cols] = savedSize.split("x").map(Number);
  const size = clampSize(rows, cols);
  el.rowsInput.value = size.rows;
  el.colsInput.value = size.cols;
}
el.rowsInput.max = MAX_ROWS;
el.colsInput.max = MAX_COLS;
show("home");

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(() => { /* offline mode is optional */ });
}
