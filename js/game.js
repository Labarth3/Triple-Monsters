/**
 * Triple Monsters — pure game logic.
 *
 * This module has no DOM access, so it can be unit-tested with Node
 * (`npm test`) and reused by any front end.
 *
 * Board model
 * -----------
 * A board is a 2-D array `board[row][col]`. Each cell is either `null`
 * (empty) or an integer monster level between 0 and MAX_LEVEL.
 */

export const MAX_LEVEL = 7;
export const MIN_ROWS = 4;
export const MAX_ROWS = 10;
export const MIN_COLS = 4;
export const MAX_COLS = 12;

/** Every 3-cell shape (relative offsets) that counts as a match. */
const SHAPES = [
  // straight lines
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0]],
  // the four L-shapes that fit in a 2x2 square
  [[0, 0], [1, 0], [0, 1]],
  [[0, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 1], [1, 0], [1, 1]],
];

/**
 * Every placement of every shape that covers the cell (0, 0), i.e. each
 * shape translated so that one of its three cells lands on the origin.
 * 2 lines x 3 positions + 4 L-shapes x 3 positions = 18 candidates.
 */
const CANDIDATES_THROUGH_ORIGIN = SHAPES.flatMap((shape) =>
  shape.map(([anchorR, anchorC]) =>
    shape.map(([r, c]) => [r - anchorR, c - anchorC]),
  ),
);

/** Create an empty `rows` x `cols` board. */
export function createBoard(rows, cols) {
  return Array.from({ length: rows }, () => Array(cols).fill(null));
}

/** Deep copy of a board (rows are copied, values are primitives). */
export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

/** Clamp a requested grid size to the supported range. */
export function clampSize(rows, cols) {
  const clamp = (v, lo, hi, fallback) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
  return {
    rows: clamp(rows, MIN_ROWS, MAX_ROWS, MIN_ROWS),
    cols: clamp(cols, MIN_COLS, MAX_COLS, 6),
  };
}

const inBounds = (board, r, c) =>
  r >= 0 && r < board.length && c >= 0 && c < board[0].length;

/**
 * List every distinct triplet of same-level monsters that includes (r, c).
 * Returns an array of triplets, each triplet being an array of [row, col].
 */
export function findTriplets(board, r, c) {
  const level = board[r]?.[c];
  if (level === null || level === undefined) return [];

  const found = [];
  const seen = new Set();
  for (const offsets of CANDIDATES_THROUGH_ORIGIN) {
    const cells = offsets.map(([dr, dc]) => [r + dr, c + dc]);
    const matches = cells.every(
      ([rr, cc]) => inBounds(board, rr, cc) && board[rr][cc] === level,
    );
    if (!matches) continue;
    const key = cells.map(([rr, cc]) => `${rr},${cc}`).sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(cells);
  }
  return found;
}

/** Points earned for clearing `cleared` monsters of a given level. */
export function scoreFor(level, cleared) {
  return (level + 1) * 10 * Math.max(1, cleared - 1);
}

/**
 * Resolve one merge step at (r, c), in place.
 *
 * All triplets through (r, c) are merged at once ("global merge, no
 * priority"): every monster involved disappears and the monster at (r, c)
 * comes back one level higher (capped at MAX_LEVEL).
 *
 * @returns {{level:number, cleared:number, points:number} | null}
 *          details of the merge, or null if nothing matched.
 */
export function mergeOnce(board, r, c) {
  const triplets = findTriplets(board, r, c);
  if (triplets.length === 0) return null;

  const level = board[r][c];
  const cells = new Set();
  for (const triplet of triplets) {
    for (const [rr, cc] of triplet) cells.add(`${rr},${cc}`);
  }
  for (const key of cells) {
    const [rr, cc] = key.split(",").map(Number);
    board[rr][cc] = null;
  }
  board[r][c] = Math.min(level + 1, MAX_LEVEL);

  const points = scoreFor(level, cells.size);
  return { level, cleared: cells.size, points };
}

/**
 * Place a monster on an empty cell and resolve every chained merge.
 * Does not mutate the input board.
 *
 * @returns {{board: Array, points: number, merges: Array}} the new board,
 *          points earned by this move and the list of merges (for UI).
 * @throws  if the cell is out of bounds or already occupied.
 */
export function placeMonster(board, r, c, level) {
  if (!inBounds(board, r, c)) throw new RangeError(`Cell (${r}, ${c}) is outside the board`);
  if (board[r][c] !== null) throw new Error(`Cell (${r}, ${c}) is not empty`);

  const next = cloneBoard(board);
  next[r][c] = level;

  const merges = [];
  let points = 0;
  // A merge raises the level of (r, c), which may complete a new triplet:
  // keep merging until the board is stable. Capped at MAX_LEVEL, a level-7
  // triplet still clears, so the loop always terminates (cells only empty).
  for (let step = 0; step < 64; step++) {
    const merge = mergeOnce(next, r, c);
    if (!merge) break;
    merges.push(merge);
    points += merge.points;
  }
  return { board: next, points, merges };
}

/** True when there is no empty cell left. */
export function isFull(board) {
  return board.every((row) => row.every((v) => v !== null));
}

/** Highest monster level currently on the board (0 when empty). */
export function bestLevel(board) {
  let best = 0;
  for (const row of board) for (const v of row) if (v !== null && v > best) best = v;
  return best;
}

/** True if any occupied cell is already part of a triplet. */
export function hasAnyTriplet(board) {
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r].length; c++) {
      if (board[r][c] !== null && findTriplets(board, r, c).length > 0) return true;
    }
  }
  return false;
}

/** Random integer in [min, max] using the provided RNG (defaults to Math.random). */
export function randInt(min, max, rng = Math.random) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

/**
 * Starting board for Randomizer mode.
 *
 * - `highCount` distinct cells hold a monster of level `highLevel`,
 * - about `fillProbability` of the other cells hold a random monster
 *   (level 0..maxLevel),
 * - the board never starts with a ready-made triplet: a random monster that
 *   would complete one is re-rolled, or the cell is left empty,
 * - at least a third of the cells stay empty so the game is playable.
 */
export function generateRandomBoard(rows, cols, options = {}, rng = Math.random) {
  const {
    fillProbability = 0.55,
    maxLevel = 5,
    highLevel = 5,
    highCount = 3,
  } = options;
  const total = rows * cols;
  const minEmpty = Math.ceil(total / 3);
  const board = createBoard(rows, cols);

  // Shuffle the cell indices (Fisher-Yates) so that placement order is random.
  const order = Array.from({ length: total }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randInt(0, i, rng);
    [order[i], order[j]] = [order[j], order[i]];
  }

  // Try to put `level` at (r, c) without creating a triplet.
  const tryPlace = (r, c, level) => {
    board[r][c] = level;
    if (findTriplets(board, r, c).length === 0) return true;
    board[r][c] = null;
    return false;
  };

  let filled = 0;
  let high = 0;
  for (const i of order) {
    if (high === highCount) break;
    if (tryPlace(Math.floor(i / cols), i % cols, highLevel)) {
      high++;
      filled++;
    }
  }

  for (const i of order) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    if (board[r][c] !== null) continue;
    if (total - filled - 1 < minEmpty) break;
    if (rng() >= fillProbability) continue;

    // Random level first, then the others in random order if it would match.
    const first = randInt(0, maxLevel, rng);
    const levels = [first, ...Array.from({ length: maxLevel + 1 }, (_, l) => l)
      .filter((l) => l !== first)
      .sort(() => rng() - 0.5)];
    if (levels.some((level) => tryPlace(r, c, level))) filled++;
  }
  return board;
}
