// Dou Dizhu, "fight the landlord": three seats, 54 cards. The bidding makes one
// of them the landlord, who takes three more cards and plays alone against the
// two farmers. The first to run out of cards wins for their side. The climbing
// is the engine's; combos.ts knows what goes together, mind.ts how to play it.
import { choice, flag, type Values } from '../../kit/rules/index.ts';
import { climbingGame, get, topOf, type Climb, type Move as Any, type Step, type View as Seen } from '../../kit/engines/shedding/climbing.ts';
import { beats, find, nameOf, power, read } from './combos.ts';
import { likes, strength } from './mind.ts';

const options = {
  rounds: choice('Rounds', [[1, 'One'], [3, 'Three'], [6, 'Six']], 3, 'Each is dealt and bid for anew. The most points win.'),
  bidding: choice('Bidding', [['points', 'One to three'], ['grab', 'Call and grab']], 'points', 'Grab: one calls, and each of the others may then grab it once, which doubles the points.'),
  doubles: flag('Doubles', true, 'Each bomb and the rocket double the points, and so does a spring: one side never got to play.'),
  open: flag('Open hand', false, 'The landlord plays with all cards face up.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Who bids first in this round. */
  start: number;
  /** What each seat said, or -1. When grabbing, 0 is no and 1 yes. */
  bids: number[];
  /** Who has the highest bid so far; the landlord once the bidding is over. -1 for nobody. */
  lord: number;
  /** What was bid. A grab doubles it. */
  bid: number;
  /** Bombs and rockets so far. */
  bombs: number;
  /** 'spring' when the farmers never played, 'back' when the landlord played only once. */
  spring: '' | 'spring' | 'back';
  /** How often each seat has played. */
  plays: number[];
  /** The landlord's three cards. */
  three: number[];
  /** How often this round has been thrown in. */
  thrown: number;
}
export type State = Climb<O, Own>;
export type View = Seen<State>;
export interface Move extends Any {
  /** Points, or 0 to pass. When grabbing, 1 is to call or to grab. */
  bid?: number;
}

/** After so many hands thrown in, whoever bids first has to play. */
const PATIENCE = 2;

/** What the round is worth to each farmer; the landlord wins or loses twice that. */
export const stake = ({ o, own }: Pick<State, 'o' | 'own'>): number => own.bid * (o.doubles ? 2 ** (own.bombs + (own.spring ? 1 : 0)) : 1);

const spoken = (own: Own): number => own.bids.filter((bid) => bid >= 0).length;
const bidding: Step<State, Move> = {
  phase: 'bid',
  start(at) {
    at.turn = at.own.start;
  },
  turn: (at) => (at.own.three.length ? [] : [at.turn]),
  moves(at) {
    const most = at.o.bidding === 'grab' ? 1 : 3;
    const least = at.o.bidding === 'grab' ? 1 : at.own.bid + 1;
    return [0, ...Array.from({ length: most - least + 1 }, (_, n) => least + n)].map((bid) => ({ bid }));
  },
  play(at, seat, move, ctx) {
    const { own } = at, bid = move.bid!, grab = at.o.bidding === 'grab';
    const called = own.lord, caller = called < 0 ? -1 : callerOf(own);
    const again = own.bids[seat]! >= 0;
    if (!again) own.bids[seat] = bid;
    if (bid) {
      own.bid = grab && called >= 0 ? own.bid * 2 : grab ? 1 : bid;
      own.lord = seat;
    }
    ctx.note(bid ? 'chime' : 'pass', { seat, bid });
    if (spoken(own) < 3 && own.bid < 3) return void (at.turn = (seat + 1) % 3);
    if (own.lord < 0) {
      if (own.thrown < PATIENCE) {
        own.thrown++;
        at.phase = 'deal';
        return;
      }
      Object.assign(own, { lord: own.start, bid: 1 });
    }
    // Whoever called has one more word when somebody grabbed it after them.
    if (grab && !again && caller >= 0 && own.lord !== caller) return void (at.turn = caller);
    crown(at);
  },
  likes(at, seat) {
    const good = strength(at.hands[seat]!);
    if (at.o.bidding === 'grab') return (move) => (move.bid ? good - (at.own.lord < 0 ? 0 : 14) : 0);
    // A good hand is worth three at once; a fair one is offered for less.
    return (move) => (move.bid ? good + 12 - 14 * (move.bid - 1) + (good > 20 ? 28 * (move.bid - 1) : 0) : 0);
  },
};
/** When grabbing: the first to say yes, from the start round. */
export const callerOf = (own: Own): number => [0, 1, 2].map((k) => (own.start + k) % 3).find((seat) => own.bids[seat] === 1) ?? -1;

/** The landlord takes the three cards, for all to see, and the other two are partners. */
function crown(at: State): void {
  const { own } = at;
  own.three = at.stock.splice(0).sort((a, b) => power(a) - power(b));
  get(at, own.lord, own.three, -1);
  if (at.o.open) at.known = at.hands[own.lord]!.map((card) => ({ card, by: -1 }));
  at.sides = at.sides.map((_, seat) => (seat === own.lord ? 0 : 1));
}

export const game = climbingGame<typeof options, State, Move>({
  options,
  seats: [3, 3],
  pack: () => Array.from({ length: 54 }, (_, card) => card),
  order: (_at, card) => power(card),
  own: () => ({ start: -1, bids: [], lord: -1, bid: 0, bombs: 0, spring: '', plays: [], three: [], thrown: 0 }),
  deal(at, ctx) {
    const { own } = at;
    // The first bidder is drawn, and then it goes round, also when a hand is thrown in.
    own.start = own.start < 0 ? ctx.rng.below(3) : (own.start + 1) % 3;
    Object.assign(own, { bids: [-1, -1, -1], lord: -1, bid: 0, bombs: 0, spring: '', plays: [0, 0, 0], three: [] });
    for (let n = 0; n < 51; n++) at.hands[(own.start + n) % 3]!.push(at.stock.pop()!);
  },
  steps: [bidding],
  begin(at) {
    at.own.thrown = 0;
    at.turn = at.own.lord;
  },
  plays: (at, hand) => find(hand, topOf(at)),
  read: (at, cards) => read(cards, topOf(at)),
  beats: (_at, play, top) => beats(play, top),
  played(at, play, _under, ctx) {
    at.own.plays[play.by]!++;
    if (play.kind !== 'bomb' && play.kind !== 'rocket') return;
    at.own.bombs++;
    ctx.note('thud', { seat: play.by });
  },
  first: true,
  score(at) {
    const { own } = at, won = at.out[0] === own.lord;
    const farmers = own.plays.filter((_, seat) => seat !== own.lord);
    if (won && !farmers[0] && !farmers[1]) own.spring = 'spring';
    if (!won && own.plays[own.lord] === 1) own.spring = 'back';
    return at.hands.map((_, seat) => (won === (seat === own.lord) ? 1 : -1) * stake(at) * (seat === own.lord ? 2 : 1));
  },
  over(at) {
    if (at.phase !== 'count' || at.no + 1 < at.o.rounds) return null;
    const best = Math.max(...at.scores);
    const winners = at.scores.flatMap((score, seat) => (score === best ? [seat] : []));
    if (winners.length === at.seats) return { winners: [], reason: `All level after ${at.o.rounds} rounds`, scores: at.scores };
    if (at.o.rounds > 1) return { winners, reason: `Most points after ${at.o.rounds} rounds`, scores: at.scores };
    return { winners, reason: at.out[0] === at.own.lord ? 'The landlord ran out of cards first' : 'A farmer ran out of cards first', scores: at.scores };
  },
  likes,
  // Doubles count, so that a computer player does not throw a bomb after a lost hand. The landlord has twice as much to win.
  worth: (at) => at.hands.map((_, seat) => (at.out.length ? 50 + (at.sides[seat] === at.sides[at.out[0]!] ? 1 : -1) * (seat === at.own.lord ? 2 : 1) * (10 + Math.min(15, stake(at))) : 50)),
  budget: 3000,
  pace: (at) => (at.phase === 'bid' ? 1200 : 1500),
  say(before, _seat, move) {
    // By the phase: a move is kept as it was sent, and may carry more than it should.
    if (before.phase === 'play') return move.pass ? null : nameOf(read(move.cards!, topOf(before))!);
    if (!move.bid) return 'Passes';
    return before.o.bidding === 'points' ? `Bids ${move.bid}` : before.own.lord < 0 ? 'Calls' : 'Grabs it';
  },
});
