// President: play as many cards as lie there, but higher, or pass. The order in
// which players get rid of their cards is their rank, and in the next round the
// last hands the president the best cards. The pile, the passing and the
// computer player are the engine's; the ranks and the special cards are here.
import { cardOf, choice, CLUBS, flag, high, isJoker, rank, type Card, type Values } from '../../kit/rules/index.ts';
import {
  choices, climbingGame, get, give, groups, sets, sorted,
  type Climb, type Combo, type Move as Any, type Step, type View as Seen,
} from '../../kit/engines/shedding/climbing.ts';

const options = {
  rounds: choice('Rounds', [[1, 'One'], [3, 'Three'], [5, 'Five']], 3, 'First out scores most, the last nothing. Between rounds the last hands over their best cards.'),
  two: choice('Twos', [['high', 'Highest'], ['clear', 'Clear the pile']], 'high', 'Clear: one two goes on anything and ends the pile, and whoever played it leads.'),
  jokers: flag('Jokers', false, 'Two jokers join the pack, above all other cards.'),
  turn: flag('Revolution', false, 'Four of a kind turns the order round, until the end of the round or the next four.'),
  skip: flag('Equal skips', false, 'You may also play the same rank. Then the next player misses a turn.'),
  pass: choice('After a pass', [['out', 'Wait for the next pile'], ['stay', 'You may play again']], 'out', 'Whether a pass counts until the pile is cleared, or only for this turn.'),
  three: flag('3♣ starts', true, 'Whoever has the three of clubs begins with it. Off: anyone in the first round, then the president.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Four of a kind has turned the order round. */
  turned: boolean;
  /** The seats in the order they got out, in the round before. Empty in the first. */
  ranks: number[];
  /** Cards handed over before this round. Only the two of them see which; null until they are chosen. */
  swaps: { from: number; to: number; n: number; cards: Card[] | null }[];
}
export type State = Climb<O, Own>;
export type View = Seen<State>;
export interface Move extends Any {
  /** Cards for whoever gave you their best. */
  give?: Card[];
}

const THREE_OF_CLUBS = cardOf(CLUBS, 2), TWO = 1;
/** Above every other, jokers too: a two that clears. */
const CLEARS = 20;

/** Three is low, two is high, and jokers are on top. Turned round, all but the jokers change places. */
export function power(at: Pick<State, 'o' | 'own'>, card: Card): number {
  if (isJoker(card)) return 16;
  if (rank(card) === TWO && at.o.two === 'clear') return CLEARS;
  const up = rank(card) === TWO ? 15 : high(card);
  return at.own.turned ? 18 - up : up;
}

/** What someone in this place is called: 0 is first. */
export function title(place: number, seats: number): string {
  if (place === 0) return 'President';
  if (place === seats - 1) return 'Last';
  if (seats > 3 && place === 1) return 'Vice';
  return seats > 3 && place === seats - 2 ? 'Second last' : 'Citizen';
}

/** The last has handed over the best cards already. Whoever got them gives back as many, of their own choice. */
const handing: Step<State, Move> = {
  phase: 'give',
  start(at) {
    const { ranks } = at.own, { seats } = at;
    at.own.swaps = [];
    if (!ranks.length) return false;
    for (const [place, n] of seats > 3 ? [[0, 2], [1, 1]] : [[0, 1]]) {
      const top = ranks[place!]!, low = ranks[seats - 1 - place!]!;
      const best = { from: low, to: top, n: n!, cards: sorted({ order: power }, at, at.hands[low]!).slice(-n!) };
      hand(at, best);
      at.own.swaps.push(best, { from: top, to: low, n: n!, cards: null });
    }
  },
  turn: (at) => at.own.swaps.flatMap((one) => (one.cards ? [] : [one.from])),
  moves: (at, seat) => choices(at.hands[seat]!, due(at, seat)!.n).map((cards) => ({ give: cards })),
  play(at, seat, move, ctx) {
    const swap = due(at, seat)!;
    swap.cards = move.give!;
    hand(at, swap);
    ctx.note('pass', { seat, to: swap.to, n: swap.n });
  },
  // The lowest, but no card of a pair.
  likes(at, seat) {
    const held = groups(at.hands[seat]!, (card) => power(at, card));
    const worth = new Map(held.flatMap(({ power, cards }) => cards.map((card) => [card, power * 2 + cards.length * 5])));
    return (move) => -move.give!.reduce((sum, card) => sum + worth.get(card)!, 0);
  },
};
const due = (at: State, seat: number) => at.own.swaps.find((one) => one.from === seat && !one.cards);
function hand(at: State, { from, to, cards }: Own['swaps'][number]): void {
  give(at, from, cards!);
  get(at, to, cards!, from);
}

export const game = climbingGame<typeof options, State, Move>({
  options,
  seats: [3, 7],
  pack: (o) => Array.from({ length: o.jokers ? 54 : 52 }, (_, card) => card),
  order: power,
  own: () => ({ turned: false, ranks: [], swaps: [] }),
  steps: [handing],
  begin(at, ctx) {
    at.turn = at.o.three ? at.hands.findIndex((cards) => cards.includes(THREE_OF_CLUBS)) : (at.own.ranks[0] ?? ctx.rng.below(at.seats));
  },
  plays: (at, cards) => sets(cards, (card) => power(at, card)).filter((set) => set.power !== CLEARS || set.cards.length === 1).map((set) => ({ ...set, kind: String(set.cards.length) })),
  beats: (at, play, top) => play.power === CLEARS || (play.kind === top.kind && (play.power > top.power || (at.o.skip && play.power === top.power))),
  leads: (at, _seat, play) => (at.o.three && !at.out.length && !at.pile.length && !at.gone.length && !play.cards.includes(THREE_OF_CLUBS) ? 'Begin with the three of clubs.' : null),
  passes: (o) => o.pass === 'out',
  played(at, play: Combo, under, ctx) {
    if (play.power === CLEARS) return 'clear';
    const equal = play.power === under?.power;
    if (at.o.turn && play.kind === '4') {
      at.own.turned = !at.own.turned;
      play.power = power(at, play.cards[0]!);
      ctx.note('flip');
    }
    return equal ? 'skip' : undefined;
  },
  score(at) {
    at.own.ranks = [...at.out];
    at.own.turned = false;
    return at.hands.map((_, seat) => at.seats - 1 - at.out.indexOf(seat));
  },
  over(at) {
    if (at.phase !== 'count' || at.no + 1 < at.o.rounds) return null;
    if (at.o.rounds === 1) return { winners: [at.out[0]!], reason: 'First to run out of cards' };
    // As many points: whoever got out sooner in the last round.
    const best = Math.max(...at.scores), first = at.out.filter((seat) => at.scores[seat] === best);
    return { winners: [first[0]!], reason: first.length > 1 ? 'As many points, and out sooner in the last round' : `Most points after ${at.o.rounds} rounds`, scores: at.scores };
  },
  hide(view, seat) {
    for (const one of view.own.swaps) if (one.from !== seat && one.to !== seat && one.cards) one.cards = [];
  },
  // Hard is as good with this as with more, and stays well inside its time.
  budget: 5500,
  // Long enough to read what was handed over, and to see who took the pile.
  pace: (at) => (at.phase === 'give' ? 2200 : !at.pile.length && at.own.ranks.length ? 2600 : at.closed ? 1700 : 1000),
  say: (_before, _seat, move) => (move.give ? `Gives ${move.give.length === 1 ? 'a card' : `${move.give.length} cards`}` : null),
});
