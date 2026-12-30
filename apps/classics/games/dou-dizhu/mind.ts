// How the computer player sees a hand of Dou Dizhu: what each move leaves it
// with, who is about to go out, and what its partner needs. The trials of the
// strongest level are the engine's (kit/engines/shedding/mind.ts).
import type { Card } from '../../kit/rules/index.ts';
import type { Climb, Combo } from '../../kit/engines/shedding/climbing.ts';
import { playOf, power, rows, split, tally } from './combos.ts';

/** How many higher plays of the same kind the cards that a seat cannot see could make. */
function above(unseen: readonly number[], play: Combo): number {
  if (play.kind === 'bomb' || play.kind === 'rocket') return play.kind === 'bomb' ? rows(unseen, { size: 4, long: 1 }, play.power).length : 0;
  return rows(unseen, { size: Number(play.kind[0]), long: Number(play.kind.slice(2, -2)) }, play.power).length;
}

/** How good each play is for a seat, or passing, which is near 0. */
export function likes(at: Climb, seat: number): (move: { cards?: Card[]; pass?: true }) => number {
  const hand = at.hands[seat]!;
  const mine = tally(hand), now = split(mine);
  const unseen = tally(at.hands.flatMap((cards, n) => (n === seat ? [] : cards)));
  const top = at.closed ? null : at.pile.at(-1)!;
  const others = [1, 2].map((k) => (seat + k) % 3);
  const foes = others.filter((n) => at.sides[n] !== at.sides[seat]), mate = others.find((n) => at.sides[n] === at.sides[seat]);
  const near = Math.min(...foes.map((n) => at.hands[n]!.length));
  const most = Math.max(...foes.map((n) => at.hands[n]!.length));
  const bombs = rows(unseen, { size: 4, long: 1 }).length > 0 || (unseen[16]! > 0 && unseen[17]! > 0);
  const mates = mate === undefined ? 99 : at.hands[mate]!.length;
  const mateNext = mate === others[0];

  return (move) => {
    if (!move.cards) return 0;
    const play = playOf(move.cards, top);
    const n = play.cards.length;
    if (n === hand.length) return 1000;
    const rest = split(tally(play.cards, [...mine], -1));
    const big = play.kind === 'bomb' || play.kind === 'rocket';
    const higher = n > most && !big ? 0 : above(unseen, play);
    // Nothing goes on this, and one play is left after it.
    if (rest.turns === 1 && !higher && (!bombs || play.kind === 'rocket')) return 500;
    let much = 2 * (rest.worth - now.worth);
    if (big) much += (near <= 2 ? 70 : near <= 5 ? 35 : near <= 9 ? 0 : -30) + (rest.turns <= 2 ? 60 : 0);

    if (!top) {
      much += 2 * n;
      // Not what somebody could go out on, unless it is out of their reach.
      if (n === near && near <= 2 && !big) much -= higher ? 110 - 5 * play.power : 0;
      else if (n > near) much += 20;
      // The partner may go out on it.
      if (mate !== undefined && n === mates && mates <= 2 && play.power < 12 && (mateNext || near > 2)) much += mateNext ? 90 : 40;
      return much;
    }
    if (at.sides[top.by] === at.sides[seat]) {
      // Leave the partner in the lead, but for a cheap card that does no harm, or to shut the landlord out.
      if (mates <= 2 && top.by === mate) much -= 60;
      if (big) return much - 80;
      const shuts = !mateNext && near === top.cards.length && near <= 2 && above(unseen, top) > 0;
      return shuts ? much + 60 - 15 * higher : much - 25 - 8 * Math.max(0, play.power - 9);
    }
    much += near <= 2 ? 60 - 8 * higher : near <= 5 ? 25 : 8;
    // A farmer just before the landlord makes it dear for them.
    if (mate !== undefined && !mateNext && n === 1 && !big && play.power >= 10 && play.power <= 14) much += 12;
    return much;
  };
}

/** How gladly a seat would play alone against two, in the units of `split`: about 0 is even. */
export function strength(hand: readonly Card[]): number {
  const counts = tally(hand);
  // The three cards to come are worth a little. High cards take the lead back, which `worth` alone does not see.
  return split(counts).worth + 82 + 9 * counts[17]! + 7 * counts[16]! + 5 * counts[15]! + hand.filter((card) => power(card) === 14).length * 2;
}
