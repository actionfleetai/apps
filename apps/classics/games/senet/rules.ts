// Senet as Timothy Kendall reads it from the tombs and the boards found in
// them. The race engine throws, moves and swaps; here is what stops a piece,
// and what the houses at the end do.
import { raceGame, type Move, type Race, type State } from '../../kit/engines/race/rules.ts';
import { think } from '../../kit/engines/race/mind.ts';
import { defineGame, div } from '../../kit/rules/index.ts';
import { BEAUTY, OFF, options, paired, plan, REBIRTH, WATER, type O } from './board.ts';

export type { Move, State } from '../../kit/engines/race/rules.ts';

const race: Race<typeof options, null> = {
  options, seats: [2, 2], plan, won: 'All pieces off the board',

  // No throw is five: from the House of Beauty the six, which is more, goes off.
  trail: (_at, _seat, step, by, usual) => (step === BEAUTY && by === 6 ? [27, 28, 29, 30, OFF] : usual),

  bars({ steps, o }, seat, from, trail) {
    const end = trail[trail.length - 1]!;
    const rivals = steps[1 - seat]!;
    // Everyone stops at the House of Beauty; past it a piece only goes off, and never back.
    if (from < BEAUTY ? end > BEAUTY : end < from || (from > BEAUTY && end !== OFF)) return true;
    // Three rivals in a row cannot be passed.
    let row = 0;
    for (const square of trail.slice(0, -1)) {
      row = rivals.includes(square) ? row + 1 : 0;
      if (row === 3) return true;
    }
    return end !== OFF && rivals.includes(end) && (!o.swap || paired(rivals, end));
  },

  // Out of the water a piece comes up at the House of Rebirth, or on the first free square before it.
  carry({ steps }, _seat, step) {
    if (step !== WATER) return step;
    let square = REBIRTH;
    while (steps.some((one) => one.includes(square))) square--;
    return square;
  },
  sent: (_at, _seat, _step, from) => from,
  choose: (at, _seat, moves, reach) => (moves.length || !at.o.back ? moves : reach(-at.left[0]!)),
  after(_at, { carried }, _hits, note) {
    if (carried !== undefined) note('splash');
  },

  likes({ steps }, seat) {
    const mine = steps[seat]!, rivals = steps[1 - seat]!;
    let sum = 0;
    for (const square of mine) {
      // Every piece needs the exact throw into the last houses, and is safe there: whoever is early wastes fewer.
      if (square >= BEAUTY && square < OFF) sum += 600;
      // A wall holds up everyone behind it.
      if (mine.includes(square + 1) && mine.includes(square + 2) && square + 2 < OFF) sum += 40 * rivals.filter((one) => one < square).length;
    }
    return sum;
  },
  // A swap costs the steps between the two.
  risk({ steps, o }, seat, square, chance) {
    if (!o.swap || square >= BEAUTY || paired(steps[seat]!, square)) return 0;
    return steps[1 - seat]!.reduce((sum, from) => (from < square ? sum + div((chance[square - from] ?? 0) * (square - from), 10) : sum), 0);
  },
};

const plain = raceGame(race);

/** "13–16", "13×16" for a swap, "28 off". */
function say(at: State<O>, seat: number, move: Move): string {
  if (move.roll) return '';
  if (move.pass) return 'No move';
  const from = at.steps[seat]![move.piece!]!;
  if (move.to === OFF) return `${from} off`;
  if (from === BEAUTY && move.by === 1) return `${from}–${WATER}–${move.to}`;
  return `${from}${at.steps[1 - seat]!.includes(move.to!) ? '×' : '–'}${move.to}`;
}

/** The sticks decide so much that only many slips tell the levels apart, and a longer look ahead gains nothing. */
const bot: typeof plain.bot = (at, { level, moves, rng }) => (level < 3 && rng.chance(3 - level, 3) ? rng.pick(moves!) : think(race, at, level, rng, 1500));

export const game = defineGame({ ...plain, say, bot });
