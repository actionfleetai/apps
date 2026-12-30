// Ludo: a race of four corners round a cross, on the race engine. Here is only
// what the engine does not know: going round again until a piece is captured,
// what must be played with a five and with a double, and what a third double costs.
import { raceGame } from '../../kit/engines/race/rules.ts';
import { BYWAY, HOME, mustHit, options, plan, TURN, type O } from './board.ts';

export type { Move, State } from '../../kit/engines/race/rules.ts';

/** The piece moved last, whose it is, and in which throw. Kept only where a third double sends it back. */
type Moved = { seat: number; piece: number; roll: number } | null;
const doublesBurn = (o: O): boolean => o.burn && o.dice === 'two';

/** Whether a step is a safe square on the way round. */
const rests = (o: O, step: number): boolean => step < TURN && ((o.safe !== 'none' && step % 13 === 1) || (o.safe === 'stars' && step % 13 === 9));

export const game = raceGame({
  options,
  check: (o) =>
    o.out === 'five' && o.dice === 'cowries' ? 'With cowries a six brings a piece out, or any roll.'
    : o.blocks === 'bridge' && o.begin && o.pieces > 2 ? 'With bridges a square holds two pieces, so four cannot all start on one.'
    : null,
  seats: (o) => (o.partners ? [4, 4] : [2, 4]),
  sides: (o, seats) => Array.from({ length: seats }, (_, seat) => (o.partners ? seat % 2 : seat)),
  plan,
  extra: (): Moved => null,
  trail(at, seat, step, by, usual) {
    // Steps won are not a roll, and only a roll brings a piece out.
    if (step === 0 && at.extra.length) return null;
    if (step === 0 || (step !== BYWAY && (step > TURN || !mustHit(at, seat)))) return usual;
    const round = mustHit(at, seat);
    const trail: number[] = [];
    for (let now = step; trail.length < by; trail.push(now)) now = now === BYWAY ? 1 : now === TURN && round ? BYWAY : now + 1;
    return trail;
  },
  choose(at, seat, moves) {
    const steps = at.steps[seat]!;
    if (at.o.out === 'five') {
      const out = moves.filter((move) => steps[move.piece!] === 0);
      if (out.length) return out;
    }
    // A double opens a bridge, with the first of its two moves.
    if (at.o.blocks === 'bridge' && at.o.dice === 'two' && at.again && at.left.length === 2) {
      const opens = moves.filter((move) => {
        const step = steps[move.piece!]!;
        return step > 0 && steps.filter((one) => one === step).length > 1;
      });
      if (opens.length) return opens;
    }
    return moves;
  },
  after(at, { seat, piece }) {
    if (doublesBurn(at.o)) at.x = { seat, piece, roll: at.rolls };
  },
  // The third double sends back the piece moved last with the two before it, unless it is in its lane or home.
  burnt(at, note) {
    if (!at.x || at.rolls - at.x.roll > 2) return;
    const { seat, piece } = at.x;
    const from = at.steps[seat]![piece]!;
    if (from > TURN && from <= HOME) return;
    at.steps[seat]![piece] = 0;
    note('capture', { seat, piece, from, to: 0 });
  },
  // A side that has still to capture wants to, before anything else. Hard would rather wait on a safe
  // square than on another: over 3200 games of all presets that won about 5 more in a hundred.
  likes: (at, seat, level) =>
    (at.o.blood && !mustHit(at, seat) ? 1500 : 0) + at.steps[seat]!.filter((step) => (step > TURN && step < HOME) || (level === 3 && rests(at.o, step))).length * 150,
});
