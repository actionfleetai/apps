# Making a classic

Every classic here is one small folder on one shared kit. The kit has the
table, the page, the tests and the shared art. A game has only what makes it
that game: its rules, how it looks, and its pictures.

```
games/chess/
  game.json     its words, its variants, its skins: read as the page opens, no build
  rules.ts      the rules and the computer player: `export const game`
  view.tsx      what a player sees: `export default defineView({ View })`
  style.css     only what this game adds to kit/web/kit.css
  test.ts       `testGame(game, import.meta.url)`, then tests of its special rules
  record.json   one game of each preset, once it is done: see the end
  art/
    cover.webp  1200 × 900, for the start screen and the catalogue
    icon.webp   256 × 256
    <skin>/     skin.json and the pictures it names. Two skins at least.
  art.py        draws every picture (Blender), or art.mjs (SVG): run it again to redraw
```

Start from a copy of the nearest game; `games/tic-tac-toe/` is the smallest.
Nothing under `kit/` belongs to one game: do not change it for one. What a whole
family of games shares is an engine: see below.

```bash
node --test games/chess/test.ts
```

```bash
node tools/serve.mjs
```

```bash
node tools/look.mjs chess
```

```bash
node tools/online.mjs chess
```

`serve` serves every game at a port it prints, without the platform: solo,
against the computer and on one device all work. `look` plays a game in a real
browser at three sizes, says what is wrong and saves pictures to look at; it
takes about a minute, and `--preset=`, `--size=`, `--skin=`, `--way=same` and
`--seats=` narrow it. `--size=side,small` is a phone on its side and a small one.
`online` lands it on a whole Actionfleet on this machine and plays it there with
two Members.

## Rules (`rules.ts`)

`kit/rules/game.ts` says what a game is. Everything comes from
`'../../kit/rules/index.ts'`. The smallest full example is
`games/tic-tac-toe/rules.ts`.

- **The state is plain JSON**: whole numbers, strings, booleans, lists and
  objects. No `undefined` in lists, no `Map`, no `-0`, no fractions. It goes
  through JSON between any two moves.
- **Whole numbers only.** `div(a, b)` divides. No `Math.random`, `Date.now`,
  `structuredClone`, `fetch`, `console`. Chance is `ctx.rng`; time is `ctx.now`.
- **`play` changes `state`, or refuses.** `move` is whatever was sent: check
  its shape and that it is legal, then change. The table undoes a half-made
  change when you refuse or throw.
- **`moves` lists every legal move**, each once, in the exact shape that
  `play` takes; `null` when they are too many to list (a word, an arrangement
  of cards). A seat in `turn` always has a move: put a `pass` in the list
  when passing is what is left.
- **One move is one act of the player's.** A chain of jumps is several moves
  by the same seat, one tap each: `turn` stays with them, and `moves` lists only
  how to go on. The page then animates each step.
- **`moves`, `view`, `turn` and `over` change nothing.** The tests check.
- **It always ends.** Give a game that could go round for ever a limit, and
  say why it ended: "No capture in 50 moves".
- **`over`** gives the winners by seat, and `reason`, a short sentence without
  a name and without its full stop: "Checkmate", "All cards played". `scores`
  when the game counts.
- **Hidden things**: set `hidden: true` and write `view(state, seat)`. Give each
  seat only what it may know: its own cards, how many the others have, never
  the order of the stock. `seat` is null for someone watching. Once it is over,
  show everything: the third argument, `ended`, also says so when the table ended
  it, as when someone gave up, which your `over` knows nothing of. The computer player gets the same view, so it cannot cheat;
  for a search, it deals the unseen cards at random (`bestByTrial`).
- **`redeal(state, seat, rng)`**, for every hidden game: the same table to that
  seat, with all that it cannot see dealt again. The computer player often has
  it already: `redeal: (at, seat, rng) => guess(view(at, seat), seat, rng)`. The
  test then looks through a whole game for whatever tells a seat more than it
  should know: its view, its moves, why a move is refused, notes, `say`.
- **`ctx.note(kind, data)`** says what happened, for sound and motion:
  `place`, `capture`, `draw`, `deal`, `flip`, `roll`, `check`, `promote`,
  `score`, `wrong`; `kit/web/sound.ts` has all that make a sound. With `{ from, to }` in `data` the board knows which piece
  went where. Use `only` for what some seats may not know.
- **`ctx.wake(ms)`** calls the game's `wake` later: for games played by the clock,
  such as Snap. A game that only needs its last trick seen for a moment does
  not need it: keep the trick in the state until the next card, and let
  `pace` give the computer players a longer wait.
- **`agrees`** says when a computer player takes a draw: when it is not ahead, say.
- **`timeUp`**, for a game with a `clock` where running out of time is not
  always a loss: chess is drawn if nobody could mate any more.
- **`say`** is the move in a few words for the list of moves, the usual
  notation if there is one: "Nf3", "7♥". Public: never what is hidden.
- **Taking back** is the table's work. `undo` says when: 'solo' while nobody else
  is playing, 'ask' also when the others agree, or 'never'; or it is a function of
  the options that gives one of these. The same move then brings the same dice,
  the same card and the same answer from the computer. A move that used `ctx.rng`
  stands once there is more than one seat, computer players too. In a race you
  take back your own move alone. On the day's puzzle moves stand where the board
  compares points. If a card once seen would spoil the game, say 'never'.
- **Options, not copies.** A variant is a value of an option. Names of
  variants live in `game.json`. Do not write `if (variant === 'x')`: ask the
  option that differs.
- **`way` is the option of puzzles** (alone, race, together): give yours another name.
- **Names stay.** Once a Version is public, the names of options, their values and
  the ids of presets never change, nor what a preset stands for: open tables and
  players' records are kept under them. Add new ones. What is shown (`label`,
  `name`, `about`) may change at any time.
- **Seats**: `seats` is a range if any number can play. `sides` for partners.
- **The computer player** has three levels, and plays any variant legally.
  Easy loses to a child, medium makes a grown-up think, hard is as good as its
  budget. One call has 500 ms on a shared machine: aim for under 120 ms, and
  300 ms at most. Budgets are counted in positions, never in time.
  `bestMove` (alpha-beta) suits games of two with nothing hidden; `bestByTrial`
  suits chance, hidden cards and more than two; many games need only a few good
  rules of thumb. `pace` makes it wait like a person.
- **A puzzle for one** is a `Puzzle` (`kit/rules/puzzle.ts`): `puzzleGame` makes it
  a race and a shared board too. In a race nobody hears or reads what another
  does. With `score` a race is won on points; with `best`, the best a board can
  still come to, it ends once nobody can do better, and the first of equals wins.
  The answer never leaves `view` before it is over for everyone. Make
  puzzles with exactly one answer where that is the custom, and within 250 ms.
- **When a puzzle is lost** (`'stuck'`): when its rules say so ("Out of guesses"), or
  when the player gives up. Never because `next` finds nothing: that only means
  "no hint". And where moves can be taken back, not because none is left either,
  for once it is over nothing can be taken back: put `{ give: true }` in `actions`.
- **The puzzle of the day** comes from the date and the options. If a change makes
  the same day give another puzzle, as a new generator does, raise
  `daily.edition`: that day goes on with an empty board. Best land it soon after
  midnight UTC. Its options are the defaults and `daily.options`: a table for the
  day takes no others.
- **Correct before clever.** The rules are those of the standard rule books.
  Where houses differ, the common rule is the default and the others are
  options.

## The view (`view.tsx`)

`kit/web/view.ts` says what a view is given. Everything comes from
`'../../kit/web/index.ts'`; import types from your rules with `import type`.

The kit draws the players, clocks, status, menu, results, waiting room, start
screen and settings, and keeps clear of the platform's own buttons. `View`
draws the game itself in the space between, and nothing else. It must fit
without scrolling at 390 × 844, at 360 × 640 and at 1280 × 800: the space is a
size container, so use `cqw`, `cqh` and `cqmin`. On a wide screen the players
and the list of moves are at the right of it.

- **`<Board>`** for anything with places and pieces, on a grid or not (`where`).
  It animates, drags, and works with the keyboard and a screen reader.
  `usePick` turns `moves` into taps. A piece taller than its square has `stand`.
  What is dragged goes to the place under the finger. `arrow` draws the hint as one.
- **`play(move)`** sends a move and gives a promise: false when it was refused.
  The page says why, over the status line. One move is on its way at a time: where
  fingers are faster, as when typing, `useQueue(play)` lets the others wait.
- **`<Card>`, `<Hand>`, `<Pile>`** for cards. A card flies by itself from where
  it was; `from` and `gone` name the spots (`data-spot`) it comes from and
  goes to. Each player's name is a spot already: `seat-2`. A hand can be `dim` when
  nothing in it can be played, `mark` single cards, and with `throws` a card can be
  pulled up and let go. A `Pile` face down with `gone` deals from its top.
- **`<Dice>`, `<Tile>`, `<Keyboard>`, `<Part>`, `<Button>`** do what they say.
  `<Lately />` under a board shows the last moves on a phone, and `<Tray>` in
  `Extra` what was taken.
- **`side`** is the seat to draw nearest. Turn boards by it, never by `seat`.
- **`Extra`** goes beside a player's name: cards left, points, pieces taken.
- **`status`** says what to do when it is more than "Your turn": "Choose three
  cards to pass". It waits until the last move has been seen. What only the view
  knows, such as cards picked so far, it says with `useStatus(text)`.
- **`points`** says what a score counts, where a bare number would not: `(n) => `${n} moves``.
  Alone, that is the headline of the result; else it says "277 points", or "Solved".
- **`pairs: true`** numbers the list of moves in two columns, as for chess.
- **`ends`** is how long the last move takes to be seen, in ms, if that is more
  than a second: who won is told after it. A number, or a function of the props.
- **`timed: true`** where the time it takes counts, as in a puzzle: the kit shows it,
  and stops it while the player is away.
- **`hint: true`** if you show `props.hint`: with `usePick({ hint })` you do.
- Only the player's own choices are state here, such as the cards picked so
  far. What is true of the game comes from `props`. Drop those choices when
  `table.n` changes.
- Every element whose tap does something now has `data-can`: `Board`, `Card`
  and the rest set it. Set it on what you make yourself. The browser test plays
  by it.
- Big enough to tap: 44 px, or at least 30 px on the largest boards.
- Never tell by colour alone: use a shape, a sign or a word as well. Words only
  for those who listen have the class `heard`.
- A board that needs the whole width of a phone sets `--side: 4px` on its table,
  `.<id>-play`.
- Colours are the skin's, `var(--c-<name>)`. The kit uses `table` (behind
  everything), `ink` (text on it), `mark` (where you can go), `last` (the last
  move), `good` and `bad`. Add your own, and put each in every skin. `ink` on
  `table`, or on the `table` picture, is 4.5:1 at least; `look` checks it.
- Text is for players: plain, short words, no code names, no exclamation marks.

## Engines (`kit/engines/<name>/`)

Games of one family, such as patience, trick-taking or number grids, share an
engine: `rules.ts`, `view.tsx`, `style.css` and tests of its own (`*.test.ts`),
with what differs as options. The game's folder then has little more than its
options, its words and its art.

- An engine is made when a second game needs it, out of the first; not before.
  A game that fits none stands straight on the kit.
- Imports go one way: games → engines → `kit/rules`, `kit/web`, `kit/words`. No
  game imports another. Nothing that `rules.ts` leads to imports `kit/web`: keep
  an engine's rules and its view in separate files, with no `index.ts` for both.
- `game.json` names it: `"engine": "patience"`. That brings its `style.css`, before
  the game's own.
- A Version's `src/` carries whatever the game's imports lead to. There is
  nothing to list.

## Art

Pictures are of real things on a real table: turned wood, stone, enamel,
paper, brass, felt. One soft light from the top left. Calm colours with one
that sings. Small, they must still be told apart at a glance: a chess piece is
38 px wide on a phone. No text in pictures, except what belongs on the thing
itself, such as a card's corner. Nothing that copies another maker's game,
name or look: draw the classic, not the brand.

- **One part, one file, one name.** `white-knight.webp`, `board.webp`. A name
  says what it is in the game, not how it looks, so that it fits any skin.
- **`skin.json`** lists every part with what it is and its size: it is what a
  remixer reads. The format is in `kit/web/skin.ts`:

```json
{
  "name": "Walnut", "by": "Actionfleet", "license": "CC0-1.0",
  "show": ["white-queen", "black-king"],
  "from": ["cards/classic"],
  "parts": {
    "board": { "file": "board.webp", "about": "The 8 × 8 board, edge to edge", "size": [1200, 1200] }
  },
  "colors": { "table": "#20352c", "ink": "#f4efe4", "mark": "#ffd76a", "last": "#e9b44c", "good": "#8fd18a", "bad": "#ef8a7a" }
}
```

- **Shared packs** are folders in `kit/art/`, with a `skin.json` of their own: decks
  of cards, dice, table tops, sounds, faces. Name them in `from` and their
  parts are yours. `kit/art/README.md` lists them.
- **Two skins at least**, as different as walnut and candy. The second is
  usually the same `art.py` with other materials.
- **Blender**: `blender/cupboard.py` has the studio, the woods, stones and
  shapes, and how to run it (`blender/README.md`). Pictures come out as WebP.
- **Size**: a game's own `art/` is 700 KB at most: 700 × 1024 bytes, cover and icon
  too; `build` says when it is more. The parts of one skin are under 300 KB. Pieces are 256 px or less, boards 1200 px or less.
- **Look at every picture you make**, on the background it will be on, at the
  size it will be. Then look at the whole screen. Do it again until it is good.
- Everything is made here, or is public domain (CC0). Say which in `license`.
  A file from elsewhere is also in `game.json`:
  `"licenses": [{ "file": "art/…", "license": "CC0-1.0", "from": "who, and the address" }]`.
  The build puts all of that, and the notices of what the kit brings along, in
  `NOTICES.txt`; the page shows it under "Look and sound". Data in `kit/` has its
  terms in a `LICENSES.txt` beside it.

## Variants, and ways to play

`game.json` holds the presets: a name, a line about it, and the options (and
clock) it stands for. The classic comes first. Six to ten good ones are better
than twenty. The page shows each option by its own label too, so that players
can make their own. The test plays some mixes of them too: `check` gives a reason
for those that do not go together, and all others must play to their end.

The kit offers what fits the seats: solo, against the computer, on one device,
online with a link or an open table, a race for puzzles, and a puzzle of the
day (`daily`).

## Before it is done

1. `FULL=1 node --test games/<id>/test.ts` passes. Your own tests cover each
   special rule and each way it can end: `start` plays the rules by hand, and
   `TestTable` a whole table with its clock.
2. `node tools/look.mjs <id>` finds nothing wrong, and you have looked at its
   pictures.
3. A player who has never seen it can start, play and finish.
4. `node games/<id>/test.ts --record` writes `record.json`: from then on the test
   fails when a change to the rules changes a game that was played before it.
   If that was meant, record again. Do it when the game is done, not before.
5. `node tools/build.mjs <id>` says nothing is `missing`.
