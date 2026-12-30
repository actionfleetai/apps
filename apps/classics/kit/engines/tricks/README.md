# Trick games

`trickGame` makes a whole game out of what is special to one: `games/hearts/`
(points, passing, the fewest win) and `games/spades/` (bids, partners, trump)
are the examples to start from. The engine has the deal, the turn, following
suit, the tricks, the score sheet, hidden hands and the computer player.

A hand goes: **deal** → your **steps**, such as passing or bids → **play** →
**count**, the score sheet that everyone reads → the next deal.

## The smallest game

One hand of whist. `game.json` says `"engine": "tricks"`.

```ts
import { suit } from '../../kit/rules/index.ts';
import { plain, playedTo, trickGame } from '../../kit/engines/tricks/rules.ts';

export const game = trickGame({
  options: {},
  seats: [4, 4],
  sides: () => [0, 1, 0, 1],
  pack: () => Array.from({ length: 52 }, (_, card) => card),
  each: () => 13,
  dealt(at) {
    // The last card dealt is trump, and everyone knows who has it.
    at.turned = at.hands[at.dealer]!.at(-1)!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: at.dealer, by: -1 });
  },
  score: (at) => at.sides.map((side) => Math.max(0, at.tricks.reduce((sum, n, seat) => sum + (at.sides[seat] === side ? n : 0), 0) - 6)),
  ends: (at) => playedTo(at, {}),
  likes: (look) => (card) => plain(look, card),
});
```

```tsx
const View = (props: TrickProps) => <TrickTable {...props} columns={[{ head: 'Tricks', of: (seat) => props.game.tricks[seat] }]} />;
```

## What a game says (`Tricks` in `hand.ts`)

A plain value: `options`, `seats`, `low` (the fewest points win), `duty`:
`{ trump: 'must' }` when you cannot follow, `{ trump: 'may' }` even when you can,
`{ beat: true }` the best card if you can; `{ free: true }` any card. A function
of the hand when it changes, as when a stock runs out.

A small function. Leave out what your game does not have:

| Hook | For |
|---|---|
| `sides`, `pack`, `each` | partners; the cards; how many a seat gets. None: it sits the hand out |
| `dealt` | trump, the card turned up, and `at.own`, whatever only your game counts |
| `steps` | `passing({ … })`, `bidding({ … })`, or a `Step` of your own, in order |
| `leads`, `limit`, `played` | who leads first; cards that may not be played yet (`unbroken`); after each card |
| `reason` | why `limit` takes a card out, for whoever tries it |
| `suit`, `power` | a card that counts as another suit; another order of ranks, up to 30 |
| `aside` | something to do instead of playing a card, such as asking for the trump |
| `points`, `score`, `ends` | a card's count; each seat's score for the hand; `playedTo` a target or a number of hands |
| `hide`, `suppose` | takes a secret out of a view; puts a likely one back for the computer player |
| `likes`, `worth` | the computer player, below |

- Say what everyone knows: a card turned up goes in `at.sure`, or the computer
  player deals it to someone else.
- `at.phase = 'deal'` in a step throws the hand in; the next dealer deals.
- A seat that loses its cards in a step sits out: that is playing alone.
- Of two equal cards the first wins. A second pack is `cardOf(suit, rank, 1)`.
- A step can come back: `played` sets `at.phase` to the last one, such as drawing
  from a stock, and play goes on where `leads` says once it is nobody's turn.
- `settle(spec, at, ctx)` in a step ends a hand that somebody gives up.

## The computer player (`mind.ts`)

You write `likes(look, at)`: how much it likes each card. `look` counts cards for
you: `takes(card)`, `wins(card)` with a partner, `out(seat, suit)`, `keep(card)`,
`above(card)`. `plain(look, card, wish)` is a sound start: `wish` is 100 to want
the trick and -100 to duck it. A step has `quick`, its rule of thumb.

Easy plays carelessly, Medium by `likes`. Hard plays its moves out on deals
that fit all it has seen, everyone by `likes`: so better thumbs make all three
better. `tries` in a step narrows what Hard weighs; `worth` says what a hand was
worth when the points do not. Both games take about 20 ms a move, 180 at most.

## The view (`view.tsx`)

`TrickTable` is everything: `columns` for the score sheet, `note` above it,
`choose` to pick cards (its `can` says which), `raised` and `marks` for cards in the hand (`marks` shows
a left bower as trump), `throws` lets a card be pulled up as well as tapped, `corner` beside the trump, and children in place of the
trick: a `BidPad`, or a `Round` with something at each place. For `Extra`:
`Took`, `Total`, `Partner`. For `status`: your own words, then `trickStatus`. Set
`ends: 3200`, so that the last trick and the sheet are seen before who won.

## Which hooks each game needs

| Game | Beside `score` and `likes` |
|---|---|
| Whist | `dealt`; knockout: `each` gives none to who is out |
| Oh Well | `each` by `at.no`; `bidding` 'once', whose `bids` leaves out one for the last |
| Euchre | `suit` and `power` for the bowers; a `Step` for each round of trump; `marks` |
| Pitch | `bidding`; `leads`; `played` makes the first lead trump; `duty.trump` 'may' |
| Twenty-Nine | `power`, `points`; `bidding` 'auction'; a `Step` that chooses and deals four more; `aside`, `hide`, `suppose` |
| Pinochle | a double `pack`; `power`, `points`, `duty` 'must' and `beat`; `Step`s for trump, `passing` and melds |

`tricks.test.ts` has a small game for each of these kinds. Your `test.ts` needs
`longest: 6000`, and `anyMove` if cards are passed.
