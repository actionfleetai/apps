// The computer player. It knows its own dice, how likely the others are, and
// what they have bid. A bluff is a bid made as if it held other dice.
import type { Rng } from '../../kit/rules/index.ts';
import { atLeast, share } from '../../kit/engines/dice/chance.ts';
import { throwDice } from '../../kit/engines/dice/rules.ts';
import { inPlay, isWild, matching, type Bid, type Move, type View } from './rules.ts';

/** How each level plays, by the level. */
const TRUST = [0, 0, 50, 180]; // how much more likely a die is, in 1,000, to be what its owner bids on
const NOISE = [0, 8000, 1800, 100]; // how far a guess may be out, in 10,000ths of a die
const BLUFFS = [0, 30, 14, 5]; // in a hundred
/** All of a chance, in `chancesOf`. */
const WHOLE = 1_000_000;
/** A die, in what a move is worth. */
const DIE = 10_000;

/** How likely each number of matching dice is, from 0 to all of them, for one who holds `own`. */
function chancesOf(at: View, seat: number, own: readonly number[], face: number, trust: number): number[] {
  const wild = isWild(at);
  const faces = wild && face !== 1 ? 2 : 1;
  let chances = [WHOLE];
  at.left.forEach((dice, other) => {
    if (other === seat) return;
    const bid = [...at.bids].reverse().find((one) => one.seat === other);
    const p = share(faces * 1000, 6) + (!bid ? 0 : bid.face === face ? trust : -share(trust, 5));
    for (let die = 0; die < dice; die++) chances = Array.from({ length: chances.length + 1 }, (_, n) => share((chances[n] ?? 0) * (1000 - p) + (chances[n - 1] ?? 0) * p, 1000));
  });
  return [...Array(matching(own, face, wild)).fill(0), ...chances];
}

export function think(at: View, seat: number, level: 1 | 2 | 3, moves: Move[], rng: Rng): Move {
  if (at.phase === 'shown') return moves[0]!;
  const { o, left } = at;
  const own = at.hands[seat]!;
  const total = inPlay(left);
  const wild = isWild(at);
  // With many players it matters less that one of the others loses a die than that you do.
  const theirs = share(DIE, left.filter(Boolean).length - 1);
  const cost = (out: number) => (o.lose === 'one' ? 1 : Math.max(1, Math.abs(out)));
  const known = new Map<string, number[]>();
  const chances = (dice: readonly number[], face: number) => {
    const key = `${dice === own}${face}`;
    if (!known.has(key)) known.set(key, chancesOf(at, seat, dice, face, TRUST[level]!));
    return known.get(key)!;
  };
  /** What it is worth on average that a bid is called liar, to whoever wins when it holds. */
  const called = (dice: readonly number[], { count, face }: Bid, holds: number, fails: number) =>
    share(chances(dice, face).reduce((all, chance, there) => all + chance * cost(there - count) * (there >= count ? holds : fails), 0), WHOLE);

  const bluff = rng.chance(BLUFFS[level]!, 100);
  const shown = bluff ? throwDice(rng, own.length) : own;
  const last = at.bids.at(-1);
  let best: { move: Move; worth: number } | null = null;
  for (const move of moves) {
    let worth: number;
    if ('count' in move) {
      // The next player sees a likely bid and lets it stand, or an unlikely one and calls.
      const likely = atLeast(total, move.count, wild && move.face !== 1 ? 2 : 1);
      const calls = Math.max(300, Math.min(9500, 9000 - share(likely * 7, 10)));
      // A bid that stands leaves the next one with a harder choice, the more so the higher it is.
      const stands = share(theirs * (DIE - likely), DIE * 3);
      worth = share(calls * called(shown, move, theirs, -DIE) + (DIE - calls) * stands, DIE);
    } else if ('call' in move && move.call === 'liar') worth = called(own, last!, -DIE, theirs);
    else {
      const wins = o.spot === 'others' || left[seat]! < o.dice ? DIE : 0;
      worth = share(chances(own, last!.face).reduce((all, chance, there) => all + chance * (there === last!.count ? wins : -DIE * cost(there - last!.count)), 0), WHOLE);
    }
    worth += rng.below(NOISE[level]! + 1);
    if (!best || worth > best.worth) best = { move, worth };
  }
  return best!.move;
}
