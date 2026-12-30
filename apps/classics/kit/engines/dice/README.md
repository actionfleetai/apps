# Dice: roll, keep, score

For games where dice are rolled, some are kept, and points are banked or
written down. It is a box of small parts, not a frame: `defineGame` stays
yours, and you take what you need. `games/yacht` (a sheet of boxes) and
`games/pig` (push your luck) use all of it.

| File | What is in it | Who imports it |
| --- | --- | --- |
| `rules.ts` | dice, what a set of them holds, turns and how they end | `rules.ts`, `view.tsx` |
| `chance.ts` | exact chances for computer players | `bot.ts` |
| `view.tsx`, `style.css` | tray, big buttons, score sheet, track | `view.tsx` |

Name it in `game.json`: `"engine": "dice"`. If `rules.ts` imports nothing from
here (bingo, perhaps), leave that line out, and then there is no `style.css` either.

## What is a value, what is a function, what is yours

- **Values**: how it ends, `{ rounds, target, chase }` for `endTurn`; most or
  fewest points win, for `standing`; how many dice; sizes in `groups(dice, [3, 2])`.
- **Functions you hand in**: what dice are worth. `average(2, worth)`,
  `bestKeep(dice, left, worth)` and `worthRolling(1, change)` count every throw with it.
- **Yours**: options, moves, `play`, the words. Also anything only one game has:
  a must-beat, flaps, bids. The engine never asks which game it is in.

## Rules

- Kept dice are a **mask**, one whole number: 1 for the first die, 2, 4, 8…
  It is a move by itself: `{ keep: 5 }`. `throwAgain(rng, dice, mask)`.
- `counts`, `sum`, `alike` (n of a kind), `groups` (full house, pairs), `hasRun`,
  `longestRun` say what is there. Scores are made of these.
- `Turns` in the state has whose turn it is, the round, the scores, and `pot`:
  what this turn may still lose. Banking is `endTurn(turns, turns.pot, ends)`, a bust
  is `endTurn(turns, 0, ends)`. When `turns.done`, `over` gives `standing(turns.scores, 'why')`.
- Leave the dice in the state when a turn ends: the next player still wants to see them.
- `undo: 'never'`: taken back, the same dice come again, and are known.

```ts
// Ten rounds, two dice, roll and take it or roll once more.
interface State { turns: Turns; dice: number[]; thrown: number; used: number }
setup: (_o, seats) => ({ turns: firstTurn(seats), dice: [], thrown: 0, used: 0 }),
turn: (at) => [at.turns.seat],
moves: (at) => [...(at.used < 2 ? [{ roll: true }] : []), ...(at.used ? [{ take: true }] : [])],
play(at, _seat, move, ctx) {
  if ('roll' in move && at.used < 2) {
    at.dice = throwDice(ctx.rng, 2);
    at.used++;
    at.thrown++;
    return ctx.note('roll');
  }
  if (!('take' in move) || !at.used) return refuse('move', 'Roll the dice first.');
  at.used = 0;
  endTurn(at.turns, sum(at.dice), { rounds: 10 });
},
over: (at) => (at.turns.done ? standing(at.turns.scores, 'Ten rounds played') : null),
// One more roll brings 7 on average. Count in hundredths: every step rounds down.
bot: (at) => (at.used && (at.used > 1 || sum(at.dice) * 100 > average(2, (dice) => sum(dice) * 100)) ? { take: true } : { roll: true }),
```

## Computer players

`bestKeep` is the best play for the rest of a turn, for up to six dice, in a few
ms. `atLeast(12, 4, 2)` is the chance in 10,000 that 4 of 12 unseen dice show one
of 2 faces, for bids. `throwsOf(n)` lists every throw with its ways, for tables of
your own. Use `share(a, b)`, not `div`, on large sums: `div` is for 32 bits.

## View

```tsx
const [held, tap] = useHold(table.n, game.keep);
<DicePlay hand={<>
  <Tray dice={game.dice} count={2} roll={game.thrown} held={held} onTap={tap} />
  <Bar><Big ready={mayBank} onPress={…}>Bank</Big><Big main ready={mayRoll} onPress={…}>Roll</Big></Bar>
</>}>
  <ScoreSheet … /> or <Track … /> or your own
</DicePlay>
```

- `Tray` needs `roll` to go up with each roll of the whole game, and `held` to be the
  mask that the last roll kept, for the others' dice. Leave out `onTap` when tapping does nothing.
- `ScoreSheet` shows one player at a time on a phone, two when there are two, all with
  more room. "Player 2" is P2 where names stand close. `worth` is the faint number. A box worth 0 asks for a second tap.
  `columns` is for a short sheet or a long one, `each` for where a column ends, and `art` on a row a small picture before its name.
- `Track` is a lane for each seat; `piece` names a picture that walks along it; with
  `ahead` it also walks what the turn has won so far, and back when that is lost. `words` writes a score, as 10,000.
- Everything but `DicePlay`'s hand should fit 215 px of height on the smallest phone.
- Skin: `die-1` to `die-6`; a `tray` picture if you like, stretched to fill. Colours
  besides the kit's: `felt` (the tray), `on-mark` (text on the Roll button; `table` if left
  out), `paper` and `paper-ink` (the lines of the sheet).
