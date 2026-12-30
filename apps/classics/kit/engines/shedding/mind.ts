// The computer player: a rule of thumb that each game words as `likes`, and at
// Hard its best moves tried out on tables that fit what it has seen.
import { div, type BotAsk, type Card, type PlayCtx, type Rng } from '../../rules/index.ts';
import { act, guess, isIn, likesOf, movesOf, triesOf, turnOf, type Move, type Shed, type Table, type View } from './table.ts';

/** Moves that all the trials for one choice may play together, unless the game says otherwise. */
const BUDGET = 8000;

/**
 * How strong a card is, in a hundred: how many of the cards that a seat cannot
 * see it beats. Only all the others' cards together count, not who has which.
 */
export function strength(at: Table, seat: number, order: (card: Card) => number): (power: number) => number {
  const others = [...at.hands.filter((_, n) => n !== seat).flat(), ...at.stock].map(order);
  return (power) => (others.length ? div(100 * others.filter((one) => one < power).length, others.length) : 100);
}
/** The fewest cards that anybody on another side still holds. */
export const nearest = (at: Table, seat: number): number => Math.min(...at.hands.flatMap((hand, n) => (isIn(at, n) && at.sides[n] !== at.sides[seat] ? [hand.length] : [])), 99);

/** Who is out first stands best; then come those with the fewest cards. For `worth`. */
export function standing(at: Table, left = (seat: number): number => at.hands[seat]!.length): number[] {
  const held = at.hands.map((_, seat) => left(seat));
  const place = (seat: number) => (isIn(at, seat) ? 2 * at.out.length + held.reduce((sum, n, other) => sum + (other !== seat && isIn(at, other) ? (n < held[seat]! ? 2 : n === held[seat] ? 1 : 0) : 0), 0) : 2 * at.out.indexOf(seat));
  return held.map((_, seat) => 100 - div(50 * place(seat), at.seats - 1));
}

/** What it chooses from: every move, or those worth a thought when they are too many. */
const listed = (g: Shed, at: Table, seat: number): Move[] => movesOf(g, at, seat) ?? triesOf(g, at, seat);

const best = (moves: Move[], likes: (move: Move) => number, rng: Rng, noise: number): Move => {
  let top = moves[0]!, most = -Infinity;
  for (const move of moves) {
    const much = likes(move) + (noise ? rng.below(noise) : 0);
    if (much > most) [top, most] = [move, much];
  }
  return top;
};

export function think(g: Shed, view: View, { seat, level, moves, rng }: BotAsk<any, Move>): Move | null {
  const able = moves ?? listed(g, guess(g, view, rng), seat);
  if (able.length <= 1) return able[0] ?? null;
  if (level === 1 && rng.chance(1, 3)) return rng.pick(able);
  const likes = likesOf(g, guess(g, view, rng), seat);
  if (level < 3) return best(able, likes, rng, level === 1 ? 90 : 12);

  const quiet: PlayCtx = { rng, now: 0, note: () => {}, wake: () => {} };
  let field = able.map((move) => ({ move, liking: likes(move), won: 0 })).sort((a, b) => b.liking - a.liking).slice(0, 5);
  // The thumb still counts for something: with so much luck in the cards, trials alone cannot tell two good moves apart.
  const order = (rounds: number) => field.sort((a, b) => 6 * (b.won - a.won) + rounds * (b.liking - a.liking));
  const { no } = view;
  const ends = (at: Table) => at.no !== no || at.phase === 'count' || g.over(at) !== null;
  let left = g.budget ?? BUDGET, round = 0;
  while (field.length > 1 && left > 0) {
    round++;
    const deal = JSON.stringify(guess(g, view, rng));
    for (const one of field) {
      const at = JSON.parse(deal) as Table;
      act(g, at, seat, one.move, quiet);
      let n = 0;
      for (; n < 40 * at.seats && !ends(at); n++) {
        const who = turnOf(g, at)[0];
        if (who === undefined) break;
        const list = listed(g, at, who);
        act(g, at, who, list.length > 1 ? best(list, likesOf(g, at, who), rng, 8) : list[0]!, quiet);
      }
      one.won += (g.worth?.(at) ?? standing(at))[seat]!;
      left -= n + 5;
    }
    // The weakest drops out, to look longer at the others.
    if (round % 12 === 0) field = order(round).slice(0, -1);
  }
  return order(round)[0]!.move;
}
