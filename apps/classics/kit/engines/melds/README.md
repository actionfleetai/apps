# Meld games

`meldGame` makes a whole game of drawing, making sets and runs, and discarding.
`games/rummy/` (melds on the table) and `games/gin-rummy/` (melds in the hand, a
knock) are the examples to start from.

A hand goes: **deal** → your **steps**, such as an offer of the first card →
turns of **draw**, **play** and a discard → **count**, which everyone reads → the
next deal.

## The smallest game

`game.json` says `"engine": "melds"`. The page needs the law too, so keep it in
`law.ts`: `export const LAW = cardLaw({ worth: (card) => Math.min(rank(card) + 1, 10) });`

```ts
export const game = meldGame({
  options: {},
  seats: [2, 4],
  law: () => LAW,
  pack: () => Array.from({ length: 52 }, (_, card) => card),
  each: () => 7,
  score(at) {
    const left = at.hands.map((_, seat) => leftIn(at, seat, LAW));
    return left.map((_, seat) => (seat === at.end!.by ? left.reduce((sum, one) => sum + one, 0) : 0));
  },
  ends: (at) => playedTo(at, { to: 50 }),
});
```

```tsx
const View = (props: MeldProps) => <MeldTable {...props} law={LAW} outcome={(seat) => ({ dead: props.game.hands![seat]! })} />;
```

## What is a meld (`sets.ts`)

A `Law`: `wild`, `rank`, `suit`, `worth` of a card, and `aces`, `twins` (the same card
twice in a set), `set` (its most cards), `runs: false`, `wilds` (most in one meld).
`cardLaw` fills in playing cards. Tiles have their own `rank` and `suit`; a joker
chosen by the deal is read from `at.own`. Two cards at least are real ones, or `real`.

`arrange(hand, law)` is the best arrangement: `melds`, `dead`, `left`. It is exact up
to 22 cards that fit somewhere. `meldsIn` lists every meld, `endsFor` where a card can be laid off.

## What a game says (`Melds` in `hand.ts`)

Values: `options`, `seats`, `bare` (no card turned up), `lays: false` (melds stay in
the hand), `spare` (cards left when the stock is spent).

| Hook | For |
|---|---|
| `law`, `pack`, `each`, `sides`, `name` | the cards, how many a seat gets, partners, what a tile is called |
| `dealt` | `at.own`, what only your game counts; `at.phase` = a step, or 'play' to start without a draw |
| `steps` | acts before the first turn, by phase. A step sets the next `at.phase` and `at.turn` itself |
| `draws`, `drawn` | how many cards at once; red threes to lay out |
| `reach`, `barred`, `owed` | the pile: 'top', 'all' or 'any' number; why not, in words for the player; a card that must be laid down at once |
| `adds`, `out`, `emptied` | who may lay off where; how the last card may go; a second hand to pick up |
| `acts` | other moves in a turn: a knock, several melds at once. `at.end = { by, how }` ends the hand |
| `tied` | why the turn may not end with a discard yet |
| `opens`, `turned`, `plays` | what may be done in place of a draw; a look at the table as each turn begins, where `at.end` ends the hand; seats that drop out of the game |
| `again`, `goesOn`, `must` | the discards become the stock again; play goes on without a stock, and who can take has to |
| `score`, `ends` | points for each seat, once `at.end` is set; `playedTo` a target or a number of hands |

- `at.first[seat]` is the turn a seat first laid something down: for "all at once".
- A card moved by your own act leaves a hand by `letGo`, comes from the pile by
  `pickUp`. Call `laid` when a seat lays cards down: that also settles `at.owes`.
- Where suits are all the same, `acts.moves` lists one move of each kind, and `acts.judge`
  takes the others like it, or says why not. It is given all that was sent: refuse parts
  it does not know, for the engine would act on those too.
- `at.phase = 'next'` in an act or a step passes the turn on.
- `at.own` is seen by everybody. It has no place for a secret.
- A hand ends by itself after `longest` turns each, 40 if left out: nobody can go round for ever.

## The computer player (`mind.ts`)

It counts what is left in a hand, less what the unseen cards would save: so it
keeps near-melds that can still come true. Easy sees no further than the melds
it has, Medium forgets old discards, Hard counts them all, and what it throws to
the next player. `patient` says that going out all at once pays, so that Hard
waits for it. You write only `quick` for your own steps and acts, or a
whole `bot` where it is not melds that count. `look`
has `best(hand)`, `cost(hand)`, `wants(card)` (over 0: take it), `toss(hand, cards)`,
`danger(card)`. A move takes 1 ms, 50 at most.

## The view (`view.tsx`)

`MeldTable` is everything: `law`, `outcome` (what a seat had, for the count), `title` over
it, `acts(picked)` for buttons of your own, `beside` the piles (it may be a function of the cards picked), `badge` over the hand, `says(picked)` for the status line,
`lays`, `spread` (all discards to choose from), `face` (how a tile looks: the `part`,
`label` and `children` of a `Card`). The parts stand alone too: `Stock`, `Discards`, `TableMelds` (as large
as they fit), `Rack` (tap, or drag to another place or onto a pile; `sorted` groups it),
`Fan`, `Count`, `Held` for `Extra`, `meldStatus` for `status`. Set `ends: 2600`.

## Which hooks each game needs

| Game | Beside `score` and `ends` |
|---|---|
| Rummy | `reach`, `owed`, `adds`, `out`, `again`; `twins` with two packs |
| Gin Rummy | `lays: false`, `steps`, `barred`, `acts`, `spare` |
| Canasta | a law with `runs: false`, `set`, `wilds`; `sides`, `draws`, `drawn`, `reach` 'all', `barred`, `owed`, `adds`, `out`, `emptied`, `goesOn`, `tied`, `must`; `lays: false` with `acts` of its own and their `judge`, as suits are all the same |
| Thirty-One | `lays: false`, `plays`, `opens` for the knock, `turned`, `again`, a step for its other way to play, `bot` |
| Okey | `bare`, `each` 15 for the first, `dealt` to 'play', a wild card from `at.own`, `name`, `acts` to finish; `face` |
| Kings in the Corner | `bare`, and one step that is a whole turn: `dealt` starts it, and it passes the turn on itself |

Golf and Cribbage make no melds in a turn: they
have rules of their own, and may borrow `Rack`, `Stock`, `Discards` and `playedTo`.
The piles need only `stock`, `pile`, `from` and `turn` in the view, and the moves
`draw`, `take` and `throw`; `topFrom` is the spot the top discard came from.
`playedTo(at, { hands: 9, low: true })` gives the game to the fewest points:
`games/six-card-golf/` does all of that.

`melds.test.ts` has a small game for each of these kinds. Your `test.ts` needs `longest: 12000`.
