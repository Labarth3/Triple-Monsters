import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_LEVEL,
  createBoard,
  clampSize,
  findTriplets,
  placeMonster,
  isFull,
  bestLevel,
  hasAnyTriplet,
  generateRandomBoard,
  scoreFor,
} from "../js/game.js";

/** Build a board from a compact string: "." = empty, digits = levels. */
function parse(rows) {
  return rows.map((row) => [...row].map((ch) => (ch === "." ? null : Number(ch))));
}
function show(board) {
  return board.map((row) => row.map((v) => (v === null ? "." : String(v))).join(""));
}

/** Deterministic RNG (mulberry32) for reproducible random tests. */
function seeded(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("createBoard makes an empty grid of the right size", () => {
  const b = createBoard(4, 6);
  assert.equal(b.length, 4);
  assert.ok(b.every((row) => row.length === 6 && row.every((v) => v === null)));
});

test("clampSize keeps the grid between 4x4 and 10x12", () => {
  assert.deepEqual(clampSize(2, 99), { rows: 4, cols: 12 });
  assert.deepEqual(clampSize(7, 5), { rows: 7, cols: 5 });
  assert.deepEqual(clampSize(NaN, NaN), { rows: 4, cols: 6 });
});

test("horizontal line of three merges into the last placed cell", () => {
  const board = parse(["00..", "....", "....", "...."]);
  const { board: next, points, merges } = placeMonster(board, 0, 2, 0);
  assert.deepEqual(show(next), ["..1.", "....", "....", "...."]);
  assert.equal(merges.length, 1);
  assert.equal(points, scoreFor(0, 3));
});

test("placing in the middle of a line also merges", () => {
  const board = parse(["0.0.", "....", "....", "...."]);
  const { board: next } = placeMonster(board, 0, 1, 0);
  assert.deepEqual(show(next), [".1..", "....", "....", "...."]);
});

test("vertical line merges", () => {
  const board = parse(["....", ".2..", ".2..", "...."]);
  const { board: next } = placeMonster(board, 3, 1, 2);
  assert.deepEqual(show(next), ["....", "....", "....", ".3.."]);
});

test("every L-shape orientation merges", () => {
  const cases = [
    { rows: ["0...", "....", "....", "...."], at: [1, 0], other: [1, 1] },
    { rows: [".0..", "....", "....", "...."], at: [1, 1], other: [1, 0] },
    { rows: ["00..", "....", "....", "...."], at: [1, 0], other: null },
    { rows: ["00..", "....", "....", "...."], at: [1, 1], other: null },
  ];
  for (const { rows, at, other } of cases) {
    const board = parse(rows);
    if (other) board[other[0]][other[1]] = 0;
    const { board: next, merges } = placeMonster(board, at[0], at[1], 0);
    assert.equal(merges.length, 1, `L-shape at ${at} should merge`);
    assert.equal(next[at[0]][at[1]], 1);
    assert.equal(next.flat().filter((v) => v !== null).length, 1);
  }
});

test("diagonals do not count as a match", () => {
  const board = parse(["0...", ".0..", "....", "...."]);
  const { board: next, merges } = placeMonster(board, 2, 2, 0);
  assert.equal(merges.length, 0);
  assert.deepEqual(show(next), ["0...", ".0..", "..0.", "...."]);
});

test("different levels do not merge", () => {
  const board = parse(["01..", "....", "....", "...."]);
  const { merges } = placeMonster(board, 0, 2, 0);
  assert.equal(merges.length, 0);
});

test("several shapes at once are merged globally, without priority", () => {
  // Placing at (1,1) completes a horizontal line AND a vertical line.
  const board = parse([".0..", "0.0.", ".0..", "...."]);
  const { board: next, merges } = placeMonster(board, 1, 1, 0);
  assert.equal(merges.length, 1);
  assert.equal(merges[0].cleared, 5);
  assert.deepEqual(show(next), ["....", ".1..", "....", "...."]);
  assert.equal(merges[0].points, scoreFor(0, 5));
});

test("merges chain when the evolved monster completes a new triplet", () => {
  // 0 0 _ 1 1 : placing a 0 at (0,2) makes a 1, which then merges with 1 1.
  const board = parse(["00.11", ".....", ".....", "....."]);
  const { board: next, merges, points } = placeMonster(board, 0, 2, 0);
  assert.equal(merges.length, 2);
  assert.deepEqual(show(next), ["..2..", ".....", ".....", "....."]);
  assert.equal(points, scoreFor(0, 3) + scoreFor(1, 3));
});

test("levels are capped at MAX_LEVEL and the loop terminates", () => {
  const m = String(MAX_LEVEL);
  const board = parse([m + m + "..", "....", "....", "...."]);
  const { board: next, merges } = placeMonster(board, 0, 2, MAX_LEVEL);
  assert.equal(merges.length, 1);
  assert.equal(next[0][2], MAX_LEVEL);
  assert.equal(next[0][0], null);
});

test("placeMonster does not mutate its input and rejects occupied cells", () => {
  const board = parse(["00..", "....", "....", "...."]);
  const copy = show(board);
  placeMonster(board, 0, 2, 0);
  assert.deepEqual(show(board), copy);
  assert.throws(() => placeMonster(board, 0, 0, 0));
  assert.throws(() => placeMonster(board, 9, 9, 0));
});

test("findTriplets on an empty cell returns nothing", () => {
  assert.deepEqual(findTriplets(createBoard(4, 4), 0, 0), []);
});

test("isFull and bestLevel", () => {
  assert.equal(isFull(parse(["0123", "4567", "0123", "4567"])), true);
  assert.equal(isFull(parse(["0123", "4567", "0123", "456."])), false);
  assert.equal(bestLevel(parse(["0...", "..5.", "....", "...."])), 5);
  assert.equal(bestLevel(createBoard(4, 4)), 0);
});

test("random boards have distinct high monsters, no ready-made triplet and room to play", () => {
  const rng = seeded(42);
  for (let i = 0; i < 300; i++) {
    const rows = 4 + (i % 7);
    const cols = 4 + (i % 9);
    const board = generateRandomBoard(rows, cols, {}, rng);
    const cells = board.flat();
    assert.ok(cells.filter((v) => v === 5).length >= 3, "at least 3 high-level monsters");
    assert.ok(cells.filter((v) => v === null).length >= Math.ceil((rows * cols) / 3));
    assert.equal(hasAnyTriplet(board), false);
  }
});
