# Games of getting rid of cards

Two families, and the table that both stand on:

- **`climbing.ts`**: lay down more than what lies there, or pass, until everyone
  has. `games/president/` is the example.
- **`beating.ts`**: beat what lies there or take it up, fill the hand from the
  stock, and the last with cards loses. `games/palace/` is the example.
- **`game.ts`**: only the table: hidden hands, steps, hands and points, the
  computer player. For a game that is neither, such as Cheat.

Import from one of the three; the first two give you all of the last.
`game.json` says `"engine": "shedding"`.

## The smallest game

```ts
import { high } from '../../kit/rules/index.ts';
import { climbingGame, sets } from '../../kit/engines/shedding/climbing.ts';

export const game = climbingGame({
  options: {},
  seats: [2, 6],
  pack: () => Array.from({ length: 52 }, (_, card) => card),
  order: (_at, card) => high(card),
  plays: (_at, hand) => sets(hand, high).map((set) => ({ ...set, kind: String(set.cards.length) })),
  score: (at) => at.hands.map((_, seat) => at.seats - 1 - at.out.indexOf(seat)),
  over: (at) => (at.phase === 'count' ? { winners: [at.out[0]!], reason: 'First to run out of cards' } : null),
});
```

## The table (`Table` in `table.ts`)

`hands`, `stock`, `pile` (plays: who, and which cards), `gone`, `out` (the seats
in the order they got out), `turn`, `dir`, `sides`, `did`, `phase`, `scores`, and
`own` for what only your game keeps. A pile that is done with is `closed`: it
stays to be seen until the next play.

Move cards with `give`, `get`, `lay`, `takeUp`, `refill` and `discard`. They keep
`known`: hidden cards that somebody has seen, such as a pile that was taken up.
From that comes what each seat is shown, and what the computer player guesses.

- A view is the same table with `null` for each card the seat does not know, and
  `hand`, its own cards in order.
- Cards kept in `own` are named in `places`; `hide` puts `null` for those that
  nobody may see, on the pile too. Take a card from such a place yourself, and
  `forget` it if it goes where it cannot be seen.
- A step (`steps`) comes between the deal and the play: bids, cards handed over.
  It ends when its `turn` is empty. `at.phase = 'deal'` throws the hand in.
- `count(at, points)` ends a hand of several. Then anyone deals the next.

## What a game says

| Both | |
|---|---|
| `pack`, `order` | every card, the same each time; ranks low to high, equal numbers are one rank |
| `own`, `deal`, `steps`, `begin` | your own state; the deal; steps; who leads, in `at.turn` |
| `why`, `say` | why a move is not legal (beating); a move in words |
| `likes` | the computer's rule of thumb: climbing has one |
| `bot`, `undo` | the table only: a computer player of your own instead, and whether a move may be taken back |
| `fanned` | the table only: hands keep their own order, for games where cards are drawn out of them unseen |

| Climbing | |
|---|---|
| `plays` | every play in a hand, whatever lies there: `{ cards, kind, power }` |
| `read` | what any cards are together. Give it when plays are too many to list: then `moves` is null |
| `beats`, `leads` | another order than more power of the same kind; what may not be led |
| `passes` | true: whoever passes is out until the pile is cleared |
| `played` | what a play does: `'clear'`, `'skip'`, or a change in `at.own` |
| `first`, `score` | the hand ends with the first out; points for a hand |
| `turns`, `likes` | the fewest plays that empty a hand, for the thumb; or a thumb of your own |

| Beating | |
|---|---|
| `turn`, `moves`, `play` | the turn itself is yours. Then `refill`, `leave`, `nextIn` |
| `left`, `longest` | cards beside the hand that count; a limit on moves for each seat |

## The computer player (`mind.ts`)

`likes(at, seat)` gives how good each move is: passing near 0, going out 1000.
`strength` says how much of what is unseen a card beats, `nearest` how close
the others are. Easy plays carelessly, Medium by `likes`. Hard plays its five
best out to the end of the hand, on tables that fit what it knows, everyone by
`likes`: so a better thumb makes all three better, and a slow one makes Hard
slow: then `budget` gives the trials fewer moves. `worth` says how a hand went, for sides or doubled points.

## The view (`view.tsx`)

`Heap` is the pile (`flies` says where its cards come from, if not from a player), `SetHand` a hand played by ranks (tap, how many, play),
`ChooseHand` so many cards out of some, `Count` the points between hands.
`Left`, `Did` and `Rank` go in `Extra`. `useOnly` passes by itself when nothing
else is left. Choices of cards are sent by number, as `choices` lists them. Put
it all in `<div class="shed …">`: `--card` is a card in the hand, `--pile` one on
the pile. Runs picked card by card, as in Dou Dizhu, stay in that game.

## Which game needs what

| Game | |
|---|---|
| Dou Dizhu | climbing: `read`, `first`, `beats` for bombs, `likes` for hands that fall apart in runs, `worth`; a step for bids sets `at.sides` |
| Durak | beating: trump in `order`; `known` for the card under the stock; `turn` gives several; `leave` attackers first |
| Cheat | the table: `hide` for the pile, `forget`, `wake` for the time to doubt |
| Go Fish | the table: `get` with -1 for cards handed over in sight, a `bot` that remembers what was asked |
| Old Maid | the table: `fanned` hands, pairs on the pile, a `bot` that draws at random |

`shedding.test.ts` has a small game for each of the first three.
