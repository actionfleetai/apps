// Speed. Two players, no turns: whoever sees a card that goes one up or one
// down plays it. When neither can, new cards are turned in the middle.
//
// `turn` holds the seats that have a card to play now. That is no secret at a
// real table either: a player who is stuck sits still.
import {
  alike, cardName, choice, deal, defineGame, div, flag, isJoker, KING, pack, rank, refuse,
  type Card, type Refusal, type Rng, type Values,
} from '../../kit/rules/index.ts';

const options = {
  hand: choice('Cards in hand', [[4, '4'], [5, '5']], 5, 'How many you hold at a time. All in all you have twenty to get rid of.'),
  piles: choice('Middle piles', [[2, 'Two'], [3, 'Three'], [4, 'Four']], 2, 'More piles, more chances, more to watch.'),
  doubles: flag('Doubles', false, 'A card also goes on its own rank: a seven on a seven.'),
  jokers: flag('Jokers', false, 'Two jokers are in the pack. They go on anything, and anything goes on them.'),
  pace: choice('Computer’s speed', [['slow', 'Slow'], ['even', 'Even'], ['quick', 'Quick']], 'even', 'How soon it plays a card. A higher level is quicker too.'),
  best: choice('Match', [[1, 'One game'], [3, 'Best of 3'], [5, 'Best of 5']], 1, 'Who wins most of these games wins the match.'),
  lit: flag('Show what fits', false, 'Cards that can be played stand out.'),
};
export type O = Values<typeof options>;

/** Exactly one of: a card and its pile; ready for the next deal; lend. */
export interface Move {
  card?: Card;
  pile?: number;
  ready?: true;
  /**
   * Seat 1 lends its hand to seat 0: two people share one screen, and a table
   * hears only its first seat. Only seat 1 can say so, so nobody can take a hand.
   */
  lend?: true;
  /** Seat 0 plays this for seat 1, whose hand it was lent. */
  other?: true;
}
/** deal: waiting until both are ready. turning: new cards come by themselves. won: a game is over. */
export type Phase = 'deal' | 'turning' | 'play' | 'won';
/** What everyone at the table can see. */
interface Open {
  o: O;
  phase: Phase;
  ready: boolean[];
  lent: boolean;
  /** Face up in the middle. The end of each is its top. */
  piles: Card[][];
  /** Who played the top card of each pile; -1 when it was turned. */
  by: number[];
  /** Cards played in this game. */
  plays: number;
  /** How often new cards were turned in this game. */
  turned: number;
  /** Who played the last card. */
  last: number;
  wins: number[];
  winner: number;
}
export interface State extends Open {
  /** By seat, by place: a new card comes where the last one was. null: nothing came. */
  hands: (Card | null)[][];
  /** By seat, face down. The end is the top. */
  stocks: Card[][];
  /** Face down beside the middle: what is turned when both are stuck. */
  spare: Card[];
}
export interface View extends Open {
  /** By seat; null where only the backs are seen. */
  hands: ((Card | null)[] | null)[];
  /** Cards in each hand. */
  held: number[];
  stocks: number[];
  spare: number;
  /** Who has a card to play now. */
  able: boolean[];
}

/** Cards each player starts with. */
const EACH = 20;
/** Two hands that never fit could go round for ever: it stops when cards have been turned this often. */
const MOST_TURNED = 60;
/** From the last card, or the last "ready", until new cards are turned. */
const STUCK_MS = 1700, START_MS = 1300;

const top = (pile: Card[]): Card | undefined => pile.at(-1);
export function fits(o: O, card: Card, on: Card | undefined): boolean {
  if (on === undefined) return false;
  if (isJoker(card) || isJoker(on)) return true;
  const apart = Math.abs(rank(card) - rank(on));
  return apart === 1 || apart === KING || (o.doubles && apart === 0);
}
/** Cards a seat still has to get rid of. */
const left = (at: State, seat: number): number => at.stocks[seat]!.length + at.hands[seat]!.filter((card) => card !== null).length;
const plays = (at: State, seat: number): Move[] =>
  at.phase !== 'play' ? [] : at.hands[seat]!.flatMap((card) => (card === null ? [] : at.piles.flatMap((pile, n) => (fits(at.o, card, top(pile)) ? [{ card, pile: n }] : []))));
/** Who has a card to play now. */
const ableOf = (at: State): boolean[] => [0, 1].map((seat) => plays(at, seat).length > 0);
const over = (at: Open): boolean => at.phase === 'won' && 2 * at.wins[at.winner]! > at.o.best;

/** What a seat may do for itself. */
function own(at: State, seat: number): Move[] {
  if (at.phase === 'deal' || (at.phase === 'won' && !over(at))) return at.ready[seat] ? [] : [{ ready: true }];
  return plays(at, seat);
}
function legal(at: State, seat: number): Move[] {
  if (at.lent) return seat === 0 ? [...own(at, 0), ...own(at, 1).map((move): Move => ({ ...move, other: true }))] : [];
  const moves = own(at, seat);
  if (seat === 1 && at.phase === 'deal' && !at.ready.some(Boolean)) moves.push({ lend: true });
  return moves;
}
/** Seat 1 comes first until it has said whether it lends its hand: a shared screen speaks for the first seat here. */
const turnOf = (at: State): number[] => (at.phase === 'deal' ? [1, 0] : [0, 1]).filter((seat) => legal(at, seat).length > 0);

function dealOut(at: State, rng: Rng): void {
  const cards = pack(rng, { jokers: at.o.jokers ? 2 : 0 });
  at.hands = deal(cards, 2, at.o.hand).map((hand) => hand.sort((a, b) => rank(a) - rank(b)));
  at.stocks = deal(cards, 2, EACH - at.o.hand);
  at.spare = cards;
  at.piles = Array.from({ length: at.o.piles }, () => []);
  Object.assign(at, { by: at.piles.map(() => -1), plays: 0, turned: 0, last: -1, winner: -1 });
}

/** 'stale' is a move that came too late: nobody did wrong, and the page itself shows the card going back. */
function why(at: State, seat: number, { card, pile, ready }: Move): Refusal {
  if (ready) return refuse('ready', 'Wait for the other player.');
  if (typeof card !== 'number') return refuse('card', 'Say which card.');
  if (!at.hands[seat]!.includes(card)) return refuse('stale', 'That card is not in your hand.');
  const on = top(at.piles[pile!] ?? []);
  if (on === undefined) return refuse('pile', 'There is no such pile.');
  if (at.phase !== 'play') return refuse('stale', 'Wait for the new cards.');
  return refuse('stale', `That pile shows ${cardName(on)} now: ${cardName(card)} does not go on it.`);
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: [2, 2],
  setup(o, _seats, ctx) {
    const at = { o, phase: 'deal', ready: [false, false], lent: false, wins: [0, 0] } as unknown as State;
    dealOut(at, ctx.rng);
    ctx.note('deal');
    return at;
  },
  turn: turnOf,
  moves: legal,
  play(at, seat, move, ctx) {
    const who = at.lent && move.other ? 1 : seat;
    if (!legal(at, seat).some((one) => alike(one, move))) return why(at, who, move);
    if (move.lend) {
      at.lent = true;
      return;
    }
    if (move.ready) {
      at.ready[who] = true;
      ctx.note('chime', { seat: who });
      if (!at.ready.every(Boolean)) return;
      if (at.phase === 'won') {
        dealOut(at, ctx.rng);
        ctx.note('deal');
      }
      at.phase = 'turning';
      ctx.wake(START_MS);
      return;
    }
    const card = move.card!, pile = move.pile!;
    const hand = at.hands[who]!;
    at.piles[pile]!.push(card);
    at.by[pile] = who;
    at.last = who;
    at.plays++;
    hand[hand.indexOf(card)] = at.stocks[who]!.pop() ?? null;
    ctx.note('discard', { card, pile, seat: who });
    if (!left(at, who)) return win(at, who, ctx.note);
    if (left(at, who) === 1) ctx.note('alert', { seat: who });
    settle(at, ctx);
  },
  wake(at, ctx) {
    if (at.phase !== 'turning') return;
    if (at.turned >= MOST_TURNED) {
      const [a, b] = [left(at, 0), left(at, 1)];
      return win(at, a === b ? Math.max(0, at.last) : a < b ? 0 : 1, ctx.note);
    }
    if (at.spare.length < at.piles.length) {
      // All but the tops are shuffled and go beside the middle again.
      at.spare.push(...at.piles.flatMap((pile) => pile.splice(0, pile.length - 1)));
      ctx.rng.shuffle(at.spare);
      ctx.note('deal');
    }
    at.piles.forEach((pile, n) => {
      pile.push(at.spare.pop()!);
      at.by[n] = -1;
      ctx.note('flip', { pile: n });
    });
    at.turned++;
    at.phase = 'play';
    settle(at, ctx);
  },
  over(at) {
    if (!over(at)) return null;
    const [won, lost] = [left(at, at.winner), left(at, 1 - at.winner)];
    const reason = at.o.best > 1 ? `First to win ${div(at.o.best, 2) + 1} games` : won ? `The game went on too long, and ${won === lost ? 'whoever played last wins' : 'the fewest cards left win'}` : 'All cards played';
    return { winners: [at.winner], reason, ...(at.o.best > 1 && { scores: at.wins }) };
  },
  view(at, seat) {
    const { hands, stocks, spare, ...open } = at;
    const seen = (n: number) => n === seat || at.phase === 'won' || (at.lent && seat === 0);
    return {
      ...open,
      hands: hands.map((hand, n) => (seen(n) ? hand : null)),
      held: hands.map((hand) => hand.filter((card) => card !== null).length),
      stocks: stocks.map((stock) => stock.length),
      spare: spare.length,
      able: ableOf(at),
    };
  },
  bot(view, { seat, level, rng, moves }) {
    // Asked for a hint on a shared screen, it looks at the nearer hand first.
    const mine = moves?.filter((move) => !move.other) ?? [];
    const able = mine.length ? mine : (moves ?? []);
    if (able[0]?.card === undefined) return able[0] ?? null;
    // It looks past a card now and then, as people do.
    if (level < 3 && rng.chance(1, level === 1 ? 3 : 10)) return null;
    if (level === 1) return rng.pick(able);
    const hand = view.hands[able[0].other ? 1 : seat]!.filter((card) => card !== null);
    const tops = view.piles.map((pile) => top(pile)!);
    const known = new Set([...hand, ...view.piles.flat()]);
    const unseen = Array.from({ length: view.o.jokers ? 54 : 52 }, (_, one) => one).filter((one) => !known.has(one));
    let best = able[0]!, most = -Infinity;
    for (const { card, pile, other } of able) {
      const rest = hand.filter((one) => one !== card);
      const now = tops.map((on, n) => (n === pile ? card! : on));
      // A joker is better kept for when nothing else fits.
      let much = 10 * run(view.o, rest, now, level === 2 ? 1 : 4) - (isJoker(card!) ? 10 : 0) + rng.below(level === 2 ? 30 : 3);
      // The best player also leaves little for the other: the fewer cards fit then, the better.
      if (level === 3) much -= div(100 * unseen.filter((one) => now.some((on) => fits(view.o, one, on))).length, unseen.length);
      if (much > most) [best, most] = [{ card, pile, ...(other && { other }) }, much];
    }
    return best;
  },
  pace(at, _seat, level) {
    if (at.phase !== 'play') return 600;
    const base = div([3000, 1900, 1150][level - 1]! * { slow: 17, even: 10, quick: 6 }[at.o.pace]!, 10);
    // Never quite the same, and it has to read new cards like anyone.
    const fresh = at.by.every((seat) => seat < 0) ? 350 : 0;
    return div(base * (8 + ((at.plays * 7 + at.turned * 3) % 5)), 10) + fresh;
  },
  // A table writes all of a shared screen down to its first seat, so there the list is left out.
  say: (at, _seat, { card, pile }) => (card === undefined || at.lent ? '' : `${cardName(card)} on ${cardName(top(at.piles[pile!]!)!)}`),
  undo: 'never',
  hidden: true,
  redeal(at, seat, rng) {
    if (at.phase === 'won') return at;
    const known = (n: number) => n === seat || (at.lent && seat === 0);
    const was = ableOf(at);
    const [hands, stocks, spare] = [at.hands, at.stocks, at.spare];
    // Whether the other player has a card to play is there to see, so it has to stay so.
    for (let tries = 0; tries < 400; tries++) {
      const unseen = rng.shuffle([...spare, ...stocks.flat(), ...hands.flatMap((hand, n) => (known(n) ? [] : hand.filter((card) => card !== null)))]);
      at.hands = hands.map((hand, n) => (known(n) ? hand : hand.map((card) => (card === null ? null : unseen.pop()!))));
      if (!alike(ableOf(at), was)) continue;
      at.stocks = stocks.map((stock) => unseen.splice(0, stock.length));
      at.spare = unseen;
      return at;
    }
    at.hands = hands;
    return at;
  },
});

/** After a card: when nobody has another, new ones are turned in a moment. */
function settle(at: State, ctx: { wake(ms: number): void }): void {
  if (plays(at, 0).length || plays(at, 1).length) return;
  at.phase = 'turning';
  ctx.wake(STUCK_MS);
}
function win(at: State, seat: number, note: (kind: string, data?: unknown) => void): void {
  at.phase = 'won';
  at.winner = seat;
  at.wins[seat]!++;
  at.ready = [false, false];
  note('score', { seat });
}

/** How many cards of a hand can follow each other on these tops, looking `deep` cards ahead. */
function run(o: O, hand: Card[], tops: Card[], deep: number): number {
  let most = 0;
  for (const card of deep ? hand : []) {
    const rest = hand.filter((one) => one !== card);
    tops.forEach((on, pile) => {
      if (fits(o, card, on)) most = Math.max(most, 1 + run(o, rest, tops.map((one, n) => (n === pile ? card : one)), deep - 1));
    });
  }
  return most;
}
