# Races

Pieces go along a track by what the dice say: ludo, the Royal Game of Ur, senet,
snakes and ladders. The engine rolls, lists what may be moved, hits, sends back,
gives another roll, passes, and knows when it is over; it has a computer player
and a board on which pieces walk their way. A game says what its course is.

| | |
|---|---|
| `track.ts` | `Plan`: everything that is a value. Dice, paths, the state, moves. Rules and page both import it |
| `course.ts` | `Race`: what a game hands in. What may be moved, and what comes of it |
| `mind.ts` | The computer player |
| `rules.ts` | `raceGame(race)` makes the whole game. A game's `rules.ts` imports from here |
| `view.tsx`, `style.css` | `RaceBoard`, `RaceDice`, `PassButton`, `HomeCount`; `raceEnds`, `useSeen`, `useShown`, `useThrower` |
| `words.ts` | `raceStatus`, `tell`, `nameOf`: what is said above the board. A test can read it |

## The smallest example

`board.ts`, which the rules and the page both import:

```ts
import { AUTO, cornersOf, cubes, ringPaths, type Plan } from '../../kit/engines/race/track.ts';
import { range, type Values } from '../../kit/rules/options.ts';

export const options = { pieces: range('Pieces each', 1, 3, 2), auto: AUTO };
export const plan = (o: Values<typeof options>, seats: number): Plan => ({
  paths: ringPaths({ ring: 20, lane: 3, corners: cornersOf(seats) }),
  pieces: o.pieces, dice: cubes(), enter: (n) => n === 6 || n === 1, again: ([n]) => n === 6,
});
```

`rules.ts` is then `export const game = raceGame({ options, seats: [2, 4], plan });`

## Steps and places

A piece is on a **step** of its own seat's path: 0 waits, 1 is the first, the last is
home. A **place** is a number that seats share: where two paths have the same
place, pieces meet. `placeOf(plan, seat, step)` goes from one to the other. The
order of play is `{ roll: true }`, then `{ piece, by, to }` for each number, or
`{ pass: true }`. Pieces of a seat on the same step are one: the first is listed.

## Options: fields of `Plan`

`dice` (`cubes(n)`, `cubes(n, 'sum')`, `marked(part, worth)` for sticks, shells and
tetrahedra) · `use` each number or choose `one` · `again`, `burn` · `enter`,
`enterBySum` · `finish` exact, over, bounce · `hits` · `share` · `safe` · `more`
(another roll) · `blocks` none, safe, wall, bridge · `prize` · `begin` · `limit` ·
`carryMs`, how long the page carries a piece.
Your own options become these in `plan`. Always include `auto: AUTO`.

## Hooks: functions of `Race`

What differs by a step. Leave out what you do not need. They change nothing,
except `after` and `burnt`.

| | | Such as |
|---|---|---|
| `trail` | The steps a piece goes over | Ludo: round again until a capture |
| `bars` | Something else stops it | Senet: three in a row, the house of beauty |
| `carry` | Where it is taken after it lands | Ladders, slides, the house of water |
| `sent` | Where a piece that was hit goes | Senet: a swap, by giving back `from` |
| `choose` | The last word on the list of moves | A five that must come out; backwards when nothing goes on, with `reach(-by)` |
| `after` | What else happens; may change `at`, and `note` it | |
| `burnt` | What else it costs when `burn` ends the turn; may change `at` too | Parchís: the last piece moved goes back |
| `likes` | What else the computer player wants, in hundredths of a step | Ludo: to stand safe, at Hard |
| `risk` | What a piece stands to lose, if it is not simply sent back to the start | Senet: only the steps of a swap |
| `extra` | What only this game keeps, as `at.x` | A random board, by `ctx.rng` |

For another ending, or scores, change the game you get: `defineGame({ ...raceGame(race), over })`.

## The page

`where(at)` puts places, `yard-<seat>-<n>` and `home-<seat>-<n>` on the board,
already turned to `props.side`. Give `art`, or draw in `under`. Lay the dice over the
board with `<Place>`, one `RaceDice of={seat}` for each, or put one below it. A tap
moves a piece that has one way to go; with two it is picked up first. With `aims`, a tap
on the dot where it would land moves it as well. Any piece can be dragged to where it goes,
and lies there as it is let go; `stop` is the place it lands on before it is carried, where it can be put down too.
`onIdle` hears of a tap where nothing
can be done, for a word about why. Pictures of
dice are `<part>-<face>`: `die-1` to `die-6`, or `cowrie-0` and `cowrie-1`.
Cubes are shared: name `dice/ivory`, `dice/crimson`, `dice/walnut` or `dice/midnight`
in a skin's `from`, and a table top from `kit/art/tops/`. Draw dice of your own only
where they are better in that skin, and leave no double.
`glide` is the way a piece is carried, such as along a snake.
Pieces need no `last` mark: they are seen walking.

Nothing is told before it has been seen. `timesOf` in `track.ts` has the time of each thing the last move
did, and all go by it: the walks, the marks on the board, the ring round the dice, `HomeCount`,
and the result with `ends: (props) => raceEnds(props, plan(…))`. For what a game says itself there is
`useShown(props, plan, value)`, which keeps the value from before until then, and `useThrower` for
whose dice they are where all throw in one place. The status line waits by itself.
`raceStatus` takes a second argument, `stuck`, for better words than "has no move",
and a third, `news`, for what else the last move did. `tell` puts news and what to do now together,
with a player's name only where it is needed.
Spread `useRaceKeys(props)` on what holds the board and the dice, so that keys alone are enough.

Backgammon has its rules from here: `trail` for bearing off, `choose` for using
both dice, and its cube and match around the game that `raceGame` gives. Its
pieces have no names and stand in stacks, so its page lays them on a `Board`.
