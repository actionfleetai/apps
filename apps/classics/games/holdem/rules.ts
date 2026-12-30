import { defineGame, choice, div, pack, refuse, type Card, type PlayCtx, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { think } from './bot.ts';
import { five, handName, inPack, worth } from './hands.ts';

const options = {
  cards: choice('Cards', [['holdem', 'Hold’em'], ['omaha', 'Omaha'], ['short', 'Short deck']], 'holdem', 'Two cards each; four, of which exactly two count; or a pack without twos to fives'),
  limit: choice('Betting', [['no', 'No limit'], ['pot', 'Pot limit'], ['fixed', 'Fixed']], 'no', 'How much a bet may be: all you have, the pot, or one set amount'),
  stack: choice('Big blinds to start', [[20, '20'], [50, '50'], [100, '100']], 50, 'The points everyone starts with, counted in big blinds'),
  rise: choice('Blinds rise', [[0, 'Never'], [4, 'Every 4 hands'], [8, 'Every 8 hands'], [12, 'Every 12 hands']], 0, 'Higher blinds bring a game to its end'),
  hands: choice('Length', [[5, '5 hands'], [10, '10 hands'], [20, '20 hands'], [0, 'To the last one']], 10, 'Most points after the last hand win, or play until one has them all'),
};
export type Options = Values<typeof options>;

/** `to` is what the player's bet comes to in this round, with what lies there already. */
export type Move = { do: 'fold' | 'check' | 'call' | 'next' | 'rush' } | { do: 'raise'; to: number };
export interface Did {
  act: 'small' | 'big' | 'fold' | 'check' | 'call' | 'bet' | 'raise';
  /** What their bet came to. */
  to: number;
}
export interface Pot {
  amount: number;
  /** Who may win it. */
  seats: number[];
}
interface Common {
  o: Options;
  seats: number;
  /** Which hand this is, from 1. */
  hand: number;
  small: number;
  big: number;
  /** The seats of the button and the blinds. Whoever sat there may be out: then nobody posts that blind. */
  button: number;
  smallSeat: number;
  bigSeat: number;
  stacks: number[];
  /** Before each player in this round of betting. */
  bets: number[];
  /** In the pot from each player in this hand, with their bet. */
  put: number[];
  /** Has no cards in this hand: folded, or out of the game. */
  folded: boolean[];
  /** The hand in which a player lost their last point, or 0. */
  out: number[];
  did: (Did | null)[];
  /** How often each raised, and called, in this hand. */
  raised: number[];
  called: number[];
  /** In how many hands so far each raised to more than an eighth of all they had. Everyone at the table has seen it. */
  bold: number[];
  board: Card[];
  /** Whose turn it is, or -1 while the bets go to the pot or the cards are dealt. */
  turn: number;
  /** Bets and raises in this round, with the big blind. Fixed bets have four at most. */
  times: number;
  phase: 'deal' | 'bet' | 'sweep' | 'end';
  /** Someone who is out asked to see the rest played fast. */
  rush: boolean;
  end: End | null;
}
export interface State extends Common {
  deck: Card[];
  cards: Card[][];
  /** What there is to match in this round. */
  bet: number;
  /** What the last full raise added: the next adds as much at least. */
  size: number;
  /** With fixed bets, the last bet that counts as a whole one. */
  full: number;
  /** Only two were in when this round began: then fixed bets may be raised for ever. */
  duel: boolean;
  /** The bet each player last answered in this round, or -1. */
  acted: number[];
  /** Who played last. */
  actor: number;
}
export interface End {
  how: 'fold' | 'show';
  pots: (Pot & { winners: number[] })[];
  won: number[];
  /** The hands shown: what each is, and the five cards that make it. */
  shown: ({ name: string; five: Card[] } | null)[];
  /** How many cards lay on the table when the betting was over. The others were dealt with every hand open. */
  from: number;
}
/** What a player may do now, for the buttons. */
export interface Ask {
  /** Points to pay to stay in. */
  call: number;
  /** The least and most a bet can come to, or null when raising is not possible. */
  raise: { min: number; max: number } | null;
}
export interface Seen extends Common {
  /** Your own cards, and those shown at the end; null for one that is hidden. */
  cards: (Card | null)[][];
  pots: Pot[];
  ask: Ask | null;
  /** The name of the best you have so far, or '' before there are cards on the table. */
  mine: string;
}

/** Points of the big blind in the first hands. The small one is half of it. */
const BIG = 10;
/** How many times that, each time the blinds rise. */
const STEPS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];
/** No table plays longer than this. The blinds have taken everything long before. */
const MOST_HANDS = 300;
const SWEEP_MS = 800, DEAL_MS = 700, RUSH_MS = 80;

const live = (s: Common): number[] => s.folded.flatMap((folded, seat) => (folded ? [] : [seat]));
const sum = (list: number[]): number => list.reduce((all, one) => all + one, 0);
const nextIn = (s: State, from: number): number => {
  for (let k = 1; k <= s.seats; k++) if (s.stacks[(from + k) % s.seats]) return (from + k) % s.seats;
  return from;
};

// ---------- betting ----------

/** What a seat has to match. Never more than the others could put in: it would only come back. */
function due(s: State, seat: number): number {
  const others = live(s).filter((one) => one !== seat).map((one) => s.bets[one]! + s.stacks[one]!);
  return Math.min(s.bet, Math.max(0, ...others));
}
/** Someone else could still answer a bet. */
const answered = (s: State, seat: number): boolean => live(s).some((one) => one !== seat && s.stacks[one]! > 0 && s.bets[one]! + s.stacks[one]! > due(s, seat));

function mustAct(s: State, seat: number): boolean {
  if (s.folded[seat] || !s.stacks[seat]) return false;
  return s.bets[seat]! < due(s, seat) || (s.acted[seat]! < 0 && answered(s, seat));
}

function ask(s: State, seat: number): Ask {
  const total = s.bets[seat]! + s.stacks[seat]!;
  const call = Math.min(s.stacks[seat]!, Math.max(0, due(s, seat) - s.bets[seat]!));
  // Whoever has answered this bet may raise it again only once others raised it in full.
  const grown = s.bet - s.acted[seat]!;
  const again = s.acted[seat]! < 0 || (s.o.limit === 'fixed' ? grown * 2 : grown) >= s.size;
  if (!again || total <= s.bet || !answered(s, seat)) return { call, raise: null };
  if (s.o.limit === 'fixed') {
    if (s.times > 3 && !s.duel) return { call, raise: null };
    // An all-in bet of less than half is not a bet: it is made whole.
    const to = Math.min(total, (s.bet - s.full) * 2 >= s.size ? s.bet + s.size : s.full + s.size);
    return { call, raise: { min: to, max: to } };
  }
  const min = Math.min(total, s.bet + s.size);
  // Once called, the pot may be bet.
  const pot = s.o.limit === 'pot' ? sum(s.put) + 2 * s.bet - s.bets[seat]! : total;
  return { call, raise: { min, max: Math.max(min, Math.min(total, pot)) } };
}

/** The sizes worth a button: the least, half the pot, the pot, and all that anyone can answer. */
function sizes(s: State, seat: number, { min, max }: { min: number; max: number }): number[] {
  if (min === max) return [min];
  const pot = sum(s.put) + s.bet - s.bets[seat]!;
  const reach = Math.max(...live(s).filter((one) => one !== seat).map((one) => s.bets[one]! + s.stacks[one]!));
  const most = Math.max(min, Math.min(max, reach));
  const round = (to: number) => to - (to % 5);
  // With pot limit the most is the pot, to the point.
  return [...new Set([min, round(s.bet + div(pot, 2)), ...(s.o.limit === 'pot' ? [] : [round(s.bet + pot)]), most])].filter((to) => to >= min && to <= most).sort((a, b) => a - b);
}

function moves(s: State, seat: number): Move[] {
  if (s.phase === 'end') return [{ do: 'next' }, ...(s.stacks[seat] || s.rush ? [] : [{ do: 'rush' } as Move])];
  const { call, raise } = ask(s, seat);
  return [...(call ? [{ do: 'fold' }, { do: 'call' }] as Move[] : [{ do: 'check' } as Move]), ...(raise ? sizes(s, seat, raise).map((to): Move => ({ do: 'raise', to })) : [])];
}

function pay(s: State, seat: number, points: number): void {
  const paid = Math.min(points, s.stacks[seat]!);
  s.stacks[seat]! -= paid;
  s.bets[seat]! += paid;
  s.put[seat]! += paid;
}

/** The next to play after `from`, or the round is over. */
function pass(s: State, from: number, ctx: PlayCtx): void {
  if (live(s).length > 1) {
    for (let k = 1; k <= s.seats; k++) {
      const seat = (from + k) % s.seats;
      if (!mustAct(s, seat)) continue;
      s.phase = 'bet';
      s.turn = seat;
      return;
    }
  }
  s.turn = -1;
  s.phase = 'sweep';
  ctx.wake(s.rush ? RUSH_MS : SWEEP_MS);
}

/** The pot and the side pots: one for each amount that somebody is all in with. */
export function potsOf(put: number[], folded: boolean[]): Pot[] {
  const pots: Pot[] = [];
  let below = 0;
  for (const level of [...new Set(put.filter((_, seat) => !folded[seat]))].sort((a, b) => a - b)) {
    const amount = sum(put.map((one) => Math.max(0, Math.min(one, level) - below)));
    if (amount) pots.push({ amount, seats: put.flatMap((one, seat) => (!folded[seat] && one >= level ? [seat] : [])) });
    below = level;
  }
  return pots;
}

// ---------- a hand ----------

function deal(s: State, ctx: PlayCtx): void {
  const all = Array.from({ length: s.seats }, (_, seat) => seat);
  const alive = all.filter((seat) => s.stacks[seat]);
  s.hand++;
  const step = BIG * STEPS[Math.min(STEPS.length - 1, s.o.rise ? div(s.hand - 1, s.o.rise) : 0)]!;
  const rose = step > s.big && s.hand > 1;
  s.big = step;
  s.small = div(step, 2);
  if (s.hand === 1) {
    s.button = ctx.rng.below(s.seats);
    s.smallSeat = s.seats === 2 ? s.button : nextIn(s, s.button);
    s.bigSeat = nextIn(s, s.smallSeat);
  } else {
    // The big blind goes round one by one, and nobody misses it. The small
    // blind and the button follow, also to the place of someone who is out.
    s.button = s.smallSeat;
    s.smallSeat = s.bigSeat;
    s.bigSeat = nextIn(s, s.bigSeat);
    if (alive.length === 2) s.button = s.smallSeat = nextIn(s, s.bigSeat);
  }
  s.deck = pack(ctx.rng, { keep: inPack(s.o.cards) });
  s.cards = all.map(() => []);
  for (let k = 0; k < (s.o.cards === 'omaha' ? 4 : 2); k++) for (let n = 1; n <= s.seats; n++) {
    const seat = (s.button + n) % s.seats;
    if (s.stacks[seat]) s.cards[seat]!.push(s.deck.pop()!);
  }
  // Best card first, as anyone would hold them.
  for (const hand of s.cards) hand.sort((a, b) => ((b + 12) % 13) - ((a + 12) % 13) || b - a);
  s.board = [];
  s.end = null;
  s.folded = all.map((seat) => !s.stacks[seat]);
  s.bets = all.map(() => 0);
  s.put = all.map(() => 0);
  s.raised = all.map(() => 0);
  s.called = all.map(() => 0);
  s.did = all.map(() => null);
  s.acted = all.map(() => -1);
  for (const [seat, blind, act] of [[s.smallSeat, s.small, 'small'], [s.bigSeat, s.big, 'big']] as const) {
    if (!s.stacks[seat]) continue;
    pay(s, seat, blind);
    s.did[seat] = { act, to: s.bets[seat]! };
  }
  s.bet = s.size = s.full = s.big;
  s.times = 1;
  s.duel = alive.length === 2;
  ctx.note('deal', { hand: s.hand, ...(rose && { rose: s.big }) });
}

/** The betting of a round is over: the bets go to the pot, and it goes on. */
function sweep(s: State, ctx: PlayCtx): void {
  // What nobody answered was never at stake.
  const [most = 0, second = 0] = [...s.bets].sort((a, b) => b - a);
  const seat = s.bets.indexOf(most);
  if (most > second) {
    s.stacks[seat]! += most - second;
    s.put[seat]! -= most - second;
  }
  s.bets = s.bets.map(() => 0);
  const left = live(s);
  const from = s.board.length;
  if (left.length === 1) return finish(s, 'fold', from, ctx);
  // Without two who can still bet, the rest of the cards come at once.
  const rest = from === 5 || left.filter((one) => s.stacks[one]).length < 2;
  while (s.board.length < (rest ? 5 : from ? from + 1 : 3)) s.board.push(s.deck.pop()!);
  if (rest) return finish(s, 'show', from, ctx);
  s.did = s.did.map((did, one) => (s.folded[one] || !s.stacks[one] ? did : null));
  s.acted = s.acted.map(() => -1);
  s.bet = s.full = s.times = 0;
  s.size = s.board.length > 3 && s.o.limit === 'fixed' ? 2 * s.big : s.big;
  s.duel = left.length === 2;
  ctx.note('flip', { from });
  pass(s, s.button, ctx);
}

function finish(s: State, how: End['how'], from: number, ctx: PlayCtx): void {
  const short = s.o.cards === 'short';
  const value = s.cards.map((hand, seat) => (how === 'show' && !s.folded[seat] ? worth(hand, s.board, s.o.cards) : 0));
  const won = s.stacks.map(() => 0);
  const pots = potsOf(s.put, s.folded).map((pot) => {
    const best = Math.max(...pot.seats.map((seat) => value[seat]!));
    // Points that do not divide go to the first winners after the button.
    const winners = pot.seats.filter((seat) => value[seat] === best).sort((a, b) => ((a - s.button - 1 + s.seats) % s.seats) - ((b - s.button - 1 + s.seats) % s.seats));
    winners.forEach((seat, n) => (won[seat]! += div(pot.amount, winners.length) + (n < pot.amount % winners.length ? 1 : 0)));
    return { ...pot, winners };
  });
  s.stacks = s.stacks.map((stack, seat) => stack + won[seat]!);
  s.out = s.out.map((hand, seat) => hand || (s.stacks[seat] ? 0 : s.hand));
  s.end = { how, pots, won, from, shown: value.map((one, seat) => (one ? { name: handName(one, short), five: five(s.cards[seat]!, s.board, s.o.cards) } : null)) };
  s.phase = 'end';
  s.turn = -1;
  // The page turns the cards one by one, and makes the sounds as it does.
  if (from === s.board.length) ctx.note('coin');
  ctx.note('won', { from });
}

const playing = (s: Common): number => s.stacks.filter((stack) => stack > 0).length;
const last = (s: State): boolean => s.phase === 'end' && (playing(s) === 1 || s.hand >= (s.o.hands || MOST_HANDS));

export const game = defineGame<typeof options, State, Move, Seen>({
  options,
  check: (o) => (o.hands === 0 && o.rise === 0 ? 'To play to the last one, the blinds have to rise.' : null),
  seats: [2, 6],

  setup(o, seats, ctx) {
    const none = Array.from({ length: seats }, () => 0);
    const s: State = {
      o, seats, hand: 0, small: 0, big: 0, button: 0, smallSeat: 0, bigSeat: 0, stacks: none.map(() => o.stack * BIG), bets: none, put: none, folded: [], out: [...none], did: [], raised: [], called: [], bold: [...none],
      board: [], turn: -1, phase: 'deal', rush: false, end: null, deck: [], cards: [], bet: 0, size: 0, full: 0, times: 0, duel: false, acted: [], actor: 0,
    };
    deal(s, ctx);
    pass(s, s.bigSeat, ctx);
    return s;
  },

  // After a hand anyone may go on. Whoever played last comes first: on one device, they hold it.
  turn: (s) => (last(s) ? [] : s.phase === 'end' ? s.stacks.map((_, n) => (s.actor + n) % s.seats) : s.turn < 0 ? [] : [s.turn]),
  moves,

  play(s, seat, move, ctx) {
    if (s.phase === 'end') {
      if (move.do === 'rush') {
        if (s.stacks[seat]) return refuse('move', 'Only whoever is out may hurry the others.');
        s.rush = true;
      } else if (move.do !== 'next') return refuse('move', 'This hand is over. Deal the next one.');
      s.actor = seat;
      deal(s, ctx);
      s.phase = 'deal';
      ctx.wake(s.rush ? RUSH_MS : DEAL_MS);
      return;
    }
    const { call, raise } = ask(s, seat);
    if (move.do === 'fold') {
      if (!call) return refuse('move', 'There is nothing to pay. Check instead.');
      s.folded[seat] = true;
      s.did[seat] = { act: 'fold', to: s.bets[seat]! };
      ctx.note('card');
    } else if (move.do === 'check') {
      if (call) return refuse('move', `There are ${call} to pay. Call, raise or fold.`);
      s.did[seat] = { act: 'check', to: s.bets[seat]! };
      ctx.note('tap');
    } else if (move.do === 'call') {
      if (!call) return refuse('move', 'There is nothing to pay. Check instead.');
      pay(s, seat, call);
      s.called[seat]!++;
      s.did[seat] = { act: 'call', to: s.bets[seat]! };
      ctx.note('coin');
    } else if (move.do === 'raise') {
      const { to } = move;
      if (!raise) return refuse('move', 'You cannot raise now.');
      if (!Number.isInteger(to)) return refuse('move', 'A bet is a whole number.');
      if (to < raise.min) return refuse('move', `The least is ${raise.min}.`);
      if (to > raise.max) return refuse('move', `The most is ${raise.max}.`);
      s.did[seat] = { act: s.bet ? 'raise' : 'bet', to };
      const much = div(s.put[seat]! + s.stacks[seat]!, 8), before = s.put[seat]!;
      pay(s, seat, to - s.bets[seat]!);
      if (before <= much && s.put[seat]! > much) s.bold[seat]!++;
      if (s.o.limit !== 'fixed') s.size = Math.max(s.size, to - s.bet);
      // Fixed bets do not count one that is less than half.
      if (s.o.limit !== 'fixed' || (to - s.full) * 2 >= s.size) {
        s.times++;
        s.full = to;
      }
      s.bet = to;
      s.raised[seat]!++;
      ctx.note('coin');
      if (!s.stacks[seat]) ctx.note('alert');
    } else return refuse('move', 'Fold, check, call or raise.');
    s.acted[seat] = s.bet;
    s.actor = seat;
    pass(s, seat, ctx);
  },

  wake(s, ctx) {
    if (s.phase === 'deal') pass(s, s.bigSeat, ctx);
    else if (s.phase === 'sweep') sweep(s, ctx);
  },

  over(s): Result | null {
    if (!last(s)) return null;
    const most = Math.max(...s.stacks);
    return { winners: s.stacks.flatMap((stack, seat) => (stack === most ? [seat] : [])), reason: playing(s) === 1 ? 'Nobody else has any points left' : `Most points after ${s.hand} hands`, scores: [...s.stacks] };
  },

  view(s, seat) {
    const { deck: _deck, cards, bet: _bet, size: _size, full: _full, duel: _duel, acted: _acted, actor: _actor, ...common } = s;
    const hand = seat === null ? [] : cards[seat]!;
    return {
      ...common,
      cards: cards.map((held, one) => (one === seat || s.end?.shown[one] ? held : held.map(() => null))),
      pots: potsOf(s.put.map((put, one) => put - s.bets[one]!), s.folded),
      ask: seat !== null && s.turn === seat ? ask(s, seat) : null,
      // Whoever folded may see at the showdown what they gave up.
      mine: hand.length && s.board.length && (!s.folded[seat!] || s.end?.how === 'show') ? handName(worth(hand, s.board, s.o.cards), s.o.cards === 'short') : '',
    };
  },

  redeal(s, seat, rng: Rng) {
    const hidden = (one: number) => one !== seat && !s.end?.shown[one];
    const unseen = rng.shuffle([...s.deck, ...s.cards.flatMap((held, one) => (hidden(one) ? held : []))]);
    s.cards = s.cards.map((held, one) => (hidden(one) ? held.map(() => unseen.pop()!) : held));
    s.deck = unseen;
    return s;
  },

  bot: (view, { seat, level, moves: list, rng }) => (list && list.length > 1 && view.ask ? think(view, seat, level, list, rng) : (list?.[0] ?? null)),
  pace(s, seat) {
    if (s.rush) return s.phase === 'end' ? 700 : RUSH_MS;
    // Time to see what the others hold, and longer when the last cards are still to be turned.
    if (s.phase === 'end') return s.end!.how === 'fold' ? 3500 : 9000 + (5 - s.end!.from) * 700;
    return 750 + ((s.hand * 7 + seat * 5 + sum(s.put)) % 6) * 130 + (ask(s, seat).call * 4 > s.stacks[seat]! ? 700 : 0);
  },

  say(s, seat, move) {
    if (move.do === 'fold') return 'Folds';
    if (move.do === 'check') return 'Checks';
    const all = s.bets[seat]! + s.stacks[seat]!;
    if (move.do === 'call') {
      const { call } = ask(s, seat);
      return call === s.stacks[seat] ? `Calls all in, ${call}` : `Calls ${call}`;
    }
    if (move.do === 'raise') return move.to === all ? `All in, ${all}` : s.bet ? `Raises to ${move.to}` : `Bets ${move.to}`;
    return '';
  },

  undo: 'never',
  hidden: true,
});
