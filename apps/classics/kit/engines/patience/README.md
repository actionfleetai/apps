# The patience engine

Card patiences of two kinds. **Building** (`building.ts`): columns, cells, stock,
waste and foundations, as in Klondike, FreeCell, Spider, Scorpion, Yukon and Forty Thieves.
**Clearing** (`clearing.ts`): a layout whose free cards go in pairs or onto the
waste, as in Pyramid, TriPeaks and Golf. A game is values for one of the two; the
rest comes with it: the deal, undo without limit, hints, "it looks stuck", cards
that go home by themselves, a computer player, races, a puzzle of the day, deals
known to be won, and the whole table on the screen.

## A whole game

```ts
// rules.ts
import { choice } from '../../kit/rules/index.ts';
import { BUILDING, building, type Board, type Building } from '../../kit/engines/patience/building.ts';
import { patience, type Patience } from '../../kit/engines/patience/patience.ts';

const options = { passes: choice('Through the stock', [[1, 'Once'], [2, 'Twice']], 1) };
export const rules: Patience<typeof options, Building, Board> = {
  kind: BUILDING, options,
  how: ({ passes }) => building({ decks: 2, columns: Array(10).fill([4, 0]), build: 'suit', move: 'one', draw: 1, passes }),
  daily: { options: {}, best: 'fastest' },
};
export const game = patience(rules);
```

```tsx
// view.tsx, and "engine": "patience" in game.json
import { Columns, patienceView } from '../../kit/engines/patience/view.tsx';
export default patienceView(Columns); // Layout for a game that clears
```

`.<id>-play { --side: 4px; }` in style.css gives it the whole width of a phone.
`games/freecell/` and `games/klondike/` are complete; `samples.ts` has the values of
every game in the family, all of them played by the tests.

## What is a value

| | |
|---|---|
| Both | `decks`, `suits` (1, 2, 4), `jokers`, `cells`, `draw`, `passes` (0: no limit) |
| Building | `columns` (`[cards, face down]` each), `filled` cells, `build` (colours, suit, any), `both` (up as well), `move` (one, free, run, group), `run` (how a run matches if not as it is built), `empty` (any, king, none), `shift` (a whole column may go into an empty one while there are rows to deal), `draw: 'row'`, `full` (no row while a column is empty; `'able'`: unless there are too few cards to fill them), `goal` (cards, runs), `back`, `auto` (safe, end, off) |
| Clearing | `places` (`spread(rows, closed)` makes them, in halves of a card), `take` (pairs, waste), `match` (thirteen, next), `wrap`, `kings` (nothing goes on one), `hold` (the card just drawn lies beside the waste, and goes with it too), `start`, `stock` (the most cards in it), `wild` (jokers never stay in the box), `all`, `streaks`, `top` (points for a card at the top), `cost` (points for a draw) |

An option of a game is one of these under a name for players. Never ask which
game it is.

## What is a hook

- `how(options)` gives the values, `check(options)` says what does not go together.
- `dealt(board, options)` moves cards after the deal and before play: kings to the
  bottom of their columns, aces to the foundations. It may lose none.
- `points(board)` and `lower`, where points and not the first to finish decide a
  race: `(board) => board.points` for TriPeaks, what is left with `lower` for Golf.
- `weighs(options)`: whether the hard computer player tries every step in a few deals of the cards
  that it cannot see. It wins twice as much of Australian so, at about 40 ms a step, and less of Yukon and
  Alaska: measure before you set it.
- `known(options)`, with the shared option `winnable`: the deals that can be won.
  `node kit/engines/patience/winnable.mjs games/<id>/rules.ts '{"draw":3}'` finds
  them and prints a line for the game's `deals.ts`.
- `open: true` if no card is ever face down: hints then look twice as far, and a medium computer
  player looks ahead a little too.
- `plans: 100`: the medium computer player goes by the kind's `plan` too, and looks at that many boards. The hard
  one then goes by it wherever it finds no way to win. For Spider.
- `guesses: true`: the computer player and the hints deal the cards they cannot see at random and
  look for a way through, four times a step. It plays Forty Thieves with half as many cards again brought home, at 50 ms a step.
- `patienceView(View, more)`: `more` replaces `Extra`, `status`, `ends`. `View` can be
  the game's own, with `<Columns {...props} />` or `<Layout {...props} />` in it.
- `<Columns {...props} beside />` puts the foundations, the stock and the cells beside the
  columns where the screen is wide: for games whose columns grow long, as Yukon.
- A stock that is dealt by the row lies in rows, so that a player can count them.
- `<Columns {...props} laid />` lays the waste out in a row of its own, so that the last eleven
  cards can be read: for games that go through the stock once, as Forty Thieves.
- `<Columns {...props} roomy />` shows more of each card in a column where the screen is high:
  for games whose columns stay short, as FreeCell.
- More than ten columns go in two rows on a phone held upright, by themselves.
- `together(board)` is how many cards may move as one, for a game that tells it.
- `<Layout {...props} corners />` puts the stock and the rest in the corners above a pyramid
  where the screen is wide. `onTap` is told of taps that do nothing, to say why.
- What goes onto the waste goes with a tap, and can be dragged there too. The button to give up lies where the empty stock is.
- `<Layout {...props} give="Finish" around={(plan) => …} />` names the button to give up, and draws
  over the table: `plan` says where the stock and the waste lie. See `games/tripeaks/`.
- More than one deal in a game, as nine holes of golf: `puzzleOf(rules)` is the
  puzzle before `puzzleGame`. Wrap it: that stays in the game.
- Pictures a skin may have: `slot` (in every deck), `home-clubs` … `home-spades`,
  `home` (for runs), `cell`, `column`. Without them a sign is drawn.

## Good to know

- A place is a number: columns or places of a layout from 0, `CELL` 100, `HOME` 200,
  `WASTE` 300, `STOCK` 301. A step is `{ from, to, n }`. `steps` lists the best
  first, and a tap plays the first from its card.
- `after(board, step)` gives a new board and leaves the old one as it is.
- A card's id is its place in `board.pack`. Face down, the view has `~id` in its
  stead. The stock is unknown until it was gone through once.
- "Stuck" is told when every table that can be reached was looked at, none of them turns
  a card up, and nothing comes of any, cards back from home aside. The player may still go on, take back,
  or give up. After 160 steps that nothing came of, only the last two are left.
- At random such games go on for thousands of moves: give `testGame` a higher
  `longest`, and fewer `games` with `FULL`, as `games/klondike/test.ts` does.
- Change `cardsOf`, `numbered`, `lay` or how a game deals, and every known deal is
  another: find them again. The tests of klondike and freecell notice.
- Where only the stock is unknown and may be gone through without limit, a hint
  and the hard computer player look through it first, and then search.
- **How well it plays.** With every card known the search wins, at once, most deals
  of FreeCell (9 in 10), Yukon and Klondike (6 in 10) and TriPeaks. With cards
  face down the computer player follows rules of thumb; onto the waste a hard one takes
  the best run it can see (`run.ts`), and in Spider it looks for the best table in reach
  before it deals (`tidy.ts`): 8 in 10 won with one suit, 1 in 4 with two, 8 in 10 with those face up. Forty Thieves, one-suit
  Spider and Golf need `winnable.mjs` and its 60 000 boards a deal. Spider with
  two or four suits it does not solve, so offer no winnable deals there.
  Of Pyramid it wins 4 deals in 10 with `hold`, and hardly any without unless the
  pyramid alone has to go.

```bash
node --test kit/engines/patience/*.test.ts
```
