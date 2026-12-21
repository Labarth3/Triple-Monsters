# Triple Monsters

[![Tests](https://github.com/Labarth3/Triple-Monsters/actions/workflows/tests.yml/badge.svg)](https://github.com/Labarth3/Triple-Monsters/actions/workflows/tests.yml)
![No dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

**A small strategy puzzle game that runs in the browser: line up three
identical monsters to make them evolve, before the grid fills up.**

▶️ **Play it now: [labarth3.github.io/Triple-Monsters](https://labarth3.github.io/Triple-Monsters/)**
(works on desktop and mobile, and can be installed as an app to play offline)

![Triple Monsters game screen](docs/screenshot-game.png)

---

## Where the idea comes from

The idea comes from a logic exercise in the first online test of the
[42 school](https://42.fr/) admission process. I liked the "merge three"
mechanic, so I rebuilt it from scratch as a complete game, with three game
modes and a focus on rule consistency: every rule is written once, in plain
JavaScript, and checked by automated tests.

## How to play

1. Click (or tap) an **empty cell** to place a monster. Monsters never move.
2. When **three monsters of the same level** touch in a **line**
   (horizontal or vertical) or an **L-shape**, they merge:
   - all the monsters involved disappear,
   - the **monster you just placed** comes back **one level higher**.
3. If several shapes form at the same time, **they all merge together**
   (no priority between shapes).
4. If the evolved monster completes a new shape, it **merges again** (chain
   reaction).
5. The game ends when **no empty cell is left**. Aim for the highest score
   and the highest monster level (7 is the maximum).

```
Line:      L-shapes (any rotation):
■ ■ ■      ■ .     ■ ■
           ■ ■     . ■
```

**Points per merge:** `(level + 1) × 10 × (monsters cleared − 1)`. Big
multi-shape merges, high levels and chains are worth the most.

You can undo up to your **last 3 moves** (button or `Ctrl`/`⌘` + `Z`),
even from the game-over screen.

### Game modes

| Mode | What changes | Skill it trains |
|---|---|---|
| **Classic** | Every new monster is level 0. | Learning the rules, long-term planning |
| **Tetris** | New monsters have random levels (0 to 5) and you can see the next 3. | Thinking several moves ahead |
| **Randomizer** | The grid starts partly filled with random monsters, including at least three level-5 ones (never with a ready-made match). | Adapting to a messy situation |

The grid size is up to you, from 4 × 4 to 10 rows × 12 columns. Your best
score is saved for each mode on your device.

### Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Place a monster | Click / tap a cell | Arrow keys to move, `Enter` or `Space` to place |
| Undo | **Undo** button | `Ctrl` + `Z` (`⌘` + `Z` on Mac) |
| Close the help | **Close** button | `Esc` |

## Run it on your computer

No build step and no dependencies: it is plain HTML, CSS and JavaScript.

```bash
git clone https://github.com/Labarth3/Triple-Monsters.git
cd Triple-Monsters
npm start            # serves the game on http://localhost:8080
```

Without Node.js, any static server works, for example
`python3 -m http.server 8080`. (Opening `index.html` directly from the file
system does not work, because browsers block JavaScript modules on `file://`.)

## Run the tests

The game rules are covered by unit tests that use Node's built-in test
runner (Node 18 or newer, nothing to install):

```bash
npm test
```

They check every shape (lines and all L orientations), that diagonals do not
count, simultaneous merges, chain reactions, the level cap, and that random
starting boards are always playable. The tests run automatically on every
push with [GitHub Actions](.github/workflows/tests.yml).

## How the code is organised

```
.
├── index.html          # page structure: screens, game board, help dialog
├── css/style.css       # layout, monster colours, responsive grid, animations
├── js/
│   ├── game.js         # the rules only: pure functions, no access to the page
│   └── main.js         # user interface: screens, clicks, keyboard, rendering
├── tests/game.test.js  # unit tests for game.js
├── sw.js               # service worker (offline play)
├── manifest.json       # makes the game installable as an app
└── icons/              # app icons
```

**Design choices**

- **Rules separated from the interface.** `game.js` never touches the page:
  it receives a board (a 2-D array where each cell is `null` or a level) and
  returns a new one. This is what makes the rules easy to test and to reason
  about.
- **One table of shapes.** The six base shapes (2 lines + 4 L-shapes) are
  listed once; the code derives every position that passes through the cell
  just played (18 candidates), so no orientation can be forgotten.
- **Global merge.** All matches through the placed cell are merged as one
  set, then the loop repeats while the evolved monster creates a new match.
- **Accessible.** Cells are real buttons with labels for screen readers,
  the board can be played with the keyboard, and animations are disabled for
  users who ask their system to reduce motion.

## Possible next steps

- A daily challenge with the same seeded board for every player.
- An online leaderboard.
- Sound effects and a short tutorial level.

## Author

**Rayan Belharat**, [GitHub @Labarth3](https://github.com/Labarth3).
Released under the [MIT License](LICENSE).
