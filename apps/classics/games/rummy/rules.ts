// Rummy: draw a card, lay down sets and runs, discard one. The first to run out
// of cards wins the hand. The engine has the course of it; here are the deal,
// the options and the count.
import { leftIn, meldGame, playedTo, type Move as EngineMove, type State as EngineState, type View as EngineView } from '../../kit/engines/melds/rules.ts';
import { choice, div, flag, type Card, type Values } from '../../kit/rules/index.ts';
import { laidBy, lawOf, packs } from './law.ts';

const options = {
  cards: choice('Cards', [[0, 'The usual'], [5, '5'], [7, '7'], [10, '10'], [13, '13']], 0, 'The usual: 10 for two players, 7 for three or four, 6 for more. With points for melds: 13 for two, 7 for more.'),
  to: choice('Played to', [[0, 'One hand'], [100, '100 points'], [200, '200 points'], [500, '500 points']], 0),
  points: choice('Points', [['left', 'For cards left'], ['laid', 'For melds']], 'left', 'For cards left: the winner scores what the others still hold. For melds: everyone scores the cards they laid down, less those they still hold.'),
  pile: choice('Discard pile', [['top', 'The top card'], ['any', 'As many as you like']], 'top', 'As many as you like: take several, and lay down the lowest of them at once.'),
  layoff: choice('Add to melds', [['any', 'At any time'], ['own', 'After your own']], 'any', 'After your own: only once you have laid down a meld yourself.'),
  mustThrow: flag('End with a discard', false, 'Your last card has to be discarded.'),
  double: flag('Rummy counts double', true, 'Go out in one turn, with nothing laid down before it, and score double.'),
  aces: choice('Aces', [['low', 'Low'], ['high', 'High'], ['both', 'High or low']], 'low', 'Low: before the two, and 1 point. High: after the king, and 15 points. High or low: 15 points, or 1 when laid down before a two.'),
  jokers: choice('Jokers', [[0, 'None'], [2, 'Two, wild']], 0, 'A joker stands for any card, and counts 15. A meld needs two real cards. A second pack brings two more.'),
};
type O = Values<typeof options>;
export interface Own {
  /** Two packs are played with. */
  twins: boolean;
  /** At the end of a hand, by seat: what they still held, and what they had laid down. */
  left: number[];
  laid: number[];
  /** It was won in one turn. */
  rummy: boolean;
}
export type Move = EngineMove;
export type State = EngineState<O, Own>;
export type View = EngineView<O, Own>;

const each = (o: O, seats: number): number => o.cards || (o.points === 'laid' ? (seats === 2 ? 13 : 7) : seats === 2 ? 10 : seats < 5 ? 7 : 6);
const decks = (o: O, seats: number): number => packs(o, each(o, seats) * seats);

const ENDS: Record<string, string> = { out: 'All cards played', dry: 'No cards left to draw', long: '40 turns each' };

export const game = meldGame<typeof options, Own>({
  options,
  check: (o) =>
    o.points === 'laid' && o.double ? 'Rummy counts double only when points are for cards left.'
    : o.points === 'left' && o.to === 500 ? '500 points are for a game with points for melds.'
    : null,
  seats: [2, 6],
  law: (at) => lawOf(at.o, at.own.twins),
  pack: (o, seats) => {
    const all: Card[] = [];
    for (let deck = 0; deck < decks(o, seats); deck++) for (let face = 0; face < 52 + o.jokers; face++) all.push(deck * 64 + face);
    return all;
  },
  each: (at) => each(at.o, at.seats),
  dealt(at) {
    at.own = { twins: decks(at.o, at.seats) > 1, left: [], laid: [], rummy: false };
  },
  reach: (o) => (o.pile === 'any' ? 'any' : 'top'),
  // The top card alone may go into the hand. Of more, the lowest is the one you wanted.
  owed: (_, cards) => (cards.length > 1 ? cards[0]! : -1),
  adds: (at, seat) => at.o.layoff === 'any' || at.first[seat]! >= 0,
  out: (at) => (at.o.mustThrow ? 'throw' : 'any'),
  again: (o) => (o.pile === 'any' ? 0 : 1),
  goesOn: (o) => o.pile === 'any',
  // Over several hands the double is worth more than the hands it costs.
  patient: (o) => o.double && o.to > 0,
  score(at) {
    const law = lawOf(at.o, at.own.twins);
    const left = at.hands.map((_, seat) => leftIn(at, seat, law));
    const laid = laidBy(at.table, at.seats, law);
    const by = at.end!.by;
    const rummy = at.o.double && by >= 0 && at.first[by] === at.turns;
    Object.assign(at.own, { left, laid, rummy });
    if (at.o.points === 'laid') return left.map((sum, seat) => laid[seat]! - sum);
    // Nobody went out: the least left wins what the others have more. Shares are rounded up, or one point would be none.
    const least = Math.min(...left);
    const winners = by >= 0 ? [by] : left.flatMap((sum, seat) => (sum === least ? [seat] : []));
    const won = div(left.reduce((sum, one) => sum + one - least, 0) * (rummy ? 2 : 1) + winners.length - 1, winners.length);
    return left.map((_, seat) => (winners.includes(seat) ? won : 0));
  },
  ends(at) {
    const result = playedTo(at, { to: at.o.to });
    return result && !at.o.to ? { ...result, reason: ENDS[at.end!.how]! } : result;
  },
});
