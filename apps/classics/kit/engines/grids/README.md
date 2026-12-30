# Grids: logic puzzles that never need a guess

Number grids (digits in cells, clues about them) get a whole game from this:
notes, mistakes, taking back, hints that say why, computer players, the pad, the
keys. Other puzzles on a grid take only the parts under *For any puzzle*. Name
it in `game.json`: `"engine": "grids"`.

## A number grid

`games/futoshiki/` is a whole one. The smallest has two functions: how a puzzle
is **made**, and what its clues **say**. This one has sums of two cells:

```ts
import { bit, digitsOf, fieldOf, fill, gives, HARD, LEVEL, lines, numberGame, thin, type Law } from '../../kit/engines/grids/rules.ts';

const law = ({ cells, sum }): Law => ({
  rule: 'cage', hard: 1, cells,
  // Each cell's digits as bits, in; those that can still be, out.
  narrow: ([a, b]) => [fits(a, b), fits(b, a)],   // fits: see grids.test.ts
});
const field = (cages) => fieldOf(4, 16, lines(4), cages.map(law));

export const game = numberGame({
  options: { level: LEVEL },
  make({ level }, rng) {
    const answer = fill(field([]), Array(16).fill(0), rng);
    const cages = …;                               // plain data: everyone sees it
    const only = (left) => answer.map((digit, at) => (left.includes(at) ? digit : 0));
    const left = thin(rng.shuffle([...answer.keys()]), (left) => gives(field(cages), only(left), HARD[level]));
    return { cols: 4, puzzle: cages, givens: only(left), answer };
  },
  field,
});
```

It is played, whole, in `grids.test.ts`.

- **Options** are yours; `LEVEL` is there to take. The engine adds *Mistakes*
  (at once, when asked, three and out) and the ways to play.
- **Cells** count row by row. `0` is empty, `WALL` is no cell: Kakuro's clues.
- **`fieldOf(top, size, areas, laws)`**: digits 1 to `top`; an *area* holds none
  twice, and each once if it is as long as `top`. `lines(n)` are rows and columns.
- **A `Law`** is one clue. `hard` is when a player would think of it: 1 at a
  glance, 2 with some thought, 3 by weighing every way. Give the same clue two
  or three laws, from a glance to exact. One of them has to refuse a full line that is
  wrong. Never give back a digit that was not there, and never drop one that is
  possible. A law of `hard` 1 also shapes *All notes*.
- **Notes stay true.** A digit that the player has been shown to be wrong rules out no
  note, and those of its own cell come back when it is cleared. The view gets no notes
  under a digit. If your view reasons about `cells`, take the `wrong` ones as empty too.
- **Hints are true** of the board as it stands: they name one clue that is enough by itself, or
  two that are together (`why.also`), or say what else it takes (`why.after`). Test it in each
  game, with a reasoning of its own: see the last test of the three there are.
- **`across(open, ends, step?)`** is the exact law for cells that hold no digit twice:
  Kakuro's sums, rows with signs, towers seen. Cages that may repeat a digit
  need their own loop, in the game that has cages.
- The engine sees by itself: the last digit of a cell, the last place in an area,
  pairs (2) and triples (3).
- **A puzzle that `gives` way has one answer.** Nothing here guesses. `solve` says how
  hard it was and which cells stayed open; `answers` counts by trying. A test
  should count with a solver of its own, as both games do.
- Making takes 250 ms at most, on a busy machine. Each `gives` builds a field
  and solves it, so count how often you call it.

The view (`view.tsx` of Futoshiki is 60 lines):

```tsx
const SEEN = { cage: 'The marked cage leaves' };   // …"one digit here", by `rule`; `two` for two clues together
function View(props) { return <NumberTable {...props} label="Cages board" below={<g>…</g>} />; }
export default defineView({ View, Extra: NumberProgress, status: (props) => numberStatus(props, SEEN), hint: true });
```

`NumberTable` takes `where` and `size` when there is room between cells, `pieces`
for clues beside them, `face` for other pictures of a digit (towers), `below` and
`above` for SVG in cells, `wall` and `onWall` for clues in cells (`wall` is told
which cell is chosen, so that its clues can light up), `art` and `frame` for a
board picture, and children laid over the board. `onChoose` hears which cell is
chosen, to show more about it. `props.game.board.puzzle` is what `make` gave.
`hintClues(props)` are the clues that a hint names: mark them, both if there are two.

**Skins.** Digits are the parts `given-1`… and `own-1`…, or plain type if the skin
has none. Colours, besides the kit's: `board`, `line`, `digit`, `own`, `note`,
`chosen`, `near`, `same`, `key`, `key-ink`. A cell is `.number-table .cell`, a clue
in a cell `.wall`: with a board picture, give them no background. What
lights a cell lies in it, under the digit, as `.tint`; only lines (`.lit`) go over it.

## For any puzzle: pictures, mines, fences, bridges

Those have no digits to write, so they stand on `puzzleGame` of the kit, with a
solver of their own. From here they can take:

- `thin(clues, holds, least)`: lifts clues while the puzzle still gives way.
- `until(tries, make, score)`: makes puzzles until one is as wanted.
- `remember(past, numbers)`: for a board that takes back by itself, in a race too.
- `Progress` (beside a name: how far, mistakes, and alone the time; with `timed: true`
  in `defineView`, give it `timed` as well, for then the kit shows the time), `Tool`
  (a button of the pad, in `<div class="pad"><div class="tools">`), `useKeys` (keys
  for the whole page).

Grids of Latin squares with another clue need only a law. Anything else that one
game alone needs stays in that game.
