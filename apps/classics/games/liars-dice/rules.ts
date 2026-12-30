// Liar's dice: everyone rolls under a cup, and bids on how many of a face lie
// under all of them. A bid is raised, or called: then the cups lift.
import { choice, defineGame, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { counts, throwDice } from '../../kit/engines/dice/rules.ts';
import { think } from './bot.ts';

const options = {
  dice: choice('Dice each', [[3, 'Three'], [4, 'Four'], [5, 'Five']], 5),
  ones: choice('Ones', [['wild', 'Wild'], ['halves', 'Wild, or bid'], ['plain', 'Plain']], 'wild', 'Wild ones count as any face. “Wild, or bid”: you may also bid on ones, for half as many.'),
  raise: choice('A higher bid', [['any', 'More, or a higher face'], ['one', 'One goes up'], ['face', 'Higher face, any number']], 'any', 'One goes up: more of the same face, or as many of a higher one.'),
  lose: choice('Being wrong costs', [['one', 'One die'], ['difference', 'The difference']], 'one', 'The difference: as many dice as the bid was out by, at least one.'),
  spot: choice('Spot on', [['off', 'Off'], ['back', 'Win a die'], ['others', 'Others lose one']], 'off', 'Say that the last bid is exactly right.'),
  last: flag('Last-die rounds', false, 'When someone first starts a round with one die, ones are plain and the face is fixed, but not for players with one die.'),
};
export type O = Values<typeof options>;

export interface Bid {
  count: number;
  face: number;
}
/** A bid, a call on the last one, or the roll for the next round once everyone has seen the dice. */
export type Move = Bid | { call: 'liar' | 'spot' } | { roll: true };

/** How a round came out. */
export interface Outcome {
  /** Who called, and what. */
  by: number;
  call: 'liar' | 'spot';
  bid: Bid;
  bidder: number;
  /** How many there were. */
  there: number;
  wild: boolean;
  /** By seat: dice lost, below 0, or won back. */
  change: number[];
}
export interface State {
  o: O;
  /** By seat: the dice as they lie. They stay, once called, until the next roll. */
  hands: number[][];
  /** By seat: how many dice they have, after what the last call cost. */
  left: number[];
  /** 'shown' from the call until the next roll. */
  phase: 'bid' | 'shown';
  /** Who bids, or who called and now rolls for the next round. */
  seat: number;
  /** Who bids first in the next round. */
  first: number;
  round: number;
  bids: (Bid & { seat: number })[];
  /** Whether this is a last-die round. */
  fixed: boolean;
  /** Seats that had theirs. */
  had: number[];
  /** Of the last round that was called. */
  outcome: Outcome | null;
}
/** What a seat sees: null for the dice under someone else's cup. */
export type View = Omit<State, 'hands'> & { hands: (number[] | null)[] };
type Open = Pick<State, 'o' | 'left' | 'fixed' | 'bids' | 'seat' | 'phase'>;

/** Nobody can win dice back for ever: then whoever has the most wins. */
const ROUNDS = 100;

export const isWild = (at: Pick<State, 'o' | 'fixed'>): boolean => at.o.ones !== 'plain' && !at.fixed;
/** How many of these dice count for a bid on `face`. */
export const matching = (dice: readonly number[], face: number, wild: boolean): number => counts(dice)[face]! + (wild && face !== 1 ? counts(dice)[1]! : 0);
export const inPlay = (left: readonly number[]): number => left.reduce((all, one) => all + one, 0);
const alive = (left: readonly number[]): number[] => left.flatMap((dice, seat) => (dice ? [seat] : []));

/** Why the seat to play may not bid this, or null. */
function wrongBid(at: Open, { count, face }: Bid): string | null {
  const { o, bids, left, fixed, seat } = at;
  const wild = isWild(at);
  const last = bids.at(-1);
  if (wild && face === 1) {
    if (o.ones === 'wild') return 'Ones are wild: bid on another face.';
    if (!last) return 'The first bid cannot be on ones.';
    if (last.face !== 1) return count * 2 >= last.count ? null : 'A bid on ones needs at least half as many.';
  }
  if (!last) return null;
  if (wild && last.face === 1 && face !== 1) return count > last.count * 2 ? null : 'After ones, bid twice as many and one more.';
  if (fixed && left[seat]! > 1 && face !== last.face) return 'The face stays the same in this round.';
  const more = count > last.count;
  const same = count === last.count;
  if (o.raise === 'one') return (more && face === last.face) || (same && face > last.face) ? null : 'Bid more of the same face, or as many of a higher one.';
  if (o.raise === 'face') return face > last.face || (more && face === last.face) ? null : 'Bid a higher face, or more of the same.';
  return more || (same && face > last.face) ? null : 'Bid more dice, or as many of a higher face.';
}

function moves(at: State): Move[] {
  if (at.phase === 'shown') return [{ roll: true }];
  const out: Move[] = [];
  const most = inPlay(at.left);
  for (let count = 1; count <= most; count++) for (let face = 1; face <= 6; face++) if (!wrongBid(at, { count, face })) out.push({ count, face });
  if (at.bids.length) {
    out.push({ call: 'liar' });
    if (at.o.spot !== 'off') out.push({ call: 'spot' });
  }
  return out;
}

/** By face, the fewest and the most dice that may be bid on it: 0 and 0 when it cannot be. Every number between them may be bid too. */
export const reach = (moves: readonly Move[]): [least: number, most: number][] =>
  [0, 1, 2, 3, 4, 5, 6].map((face) => {
    const able = moves.flatMap((move) => ('count' in move && move.face === face ? [move.count] : []));
    return [able[0] ?? 0, able.at(-1) ?? 0];
  });

/** What a call costs and wins, by seat. */
function settleCall(at: State, by: number, call: 'liar' | 'spot', there: number): number[] {
  const { o, left } = at;
  const { count, seat: bidder } = at.bids.at(-1)!;
  const change = left.map(() => 0);
  if (call === 'spot' && there === count) {
    if (o.spot === 'back') change[by] = left[by]! < o.dice ? 1 : 0;
    else for (const seat of alive(left)) if (seat !== by) change[seat] = -1;
    return change;
  }
  const loser = call === 'spot' || there >= count ? by : bidder;
  const cost = o.lose === 'one' ? 1 : Math.max(1, Math.abs(there - count));
  change[loser] = -Math.min(left[loser]!, cost);
  return change;
}

const NAMES = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
/** "5 fours", "1 six". */
export const words = ({ count, face }: Bid): string => `${count} ${NAMES[face]}${count === 1 ? '' : face === 6 ? 'es' : 's'}`;

export const game = defineGame<typeof options, State, Move, View>({
  options,
  // Up a face with fewer dice, then to ones for half as many, and round again.
  check: (o) => (o.raise === 'face' && o.ones === 'halves' ? 'Bids on ones for half as many need bids that never go down in number.' : null),
  seats: [2, 6],
  setup(o, seats, { rng, note }) {
    note('roll');
    return {
      o, hands: Array.from({ length: seats }, () => throwDice(rng, o.dice)), left: Array(seats).fill(o.dice),
      phase: 'bid', seat: 0, first: 0, round: 1, bids: [], fixed: false, had: [], outcome: null,
    };
  },
  turn: (at) => [at.seat],
  moves,
  play(at, seat, move, ctx) {
    const { o, left } = at;
    if ('roll' in move) {
      if (at.phase !== 'shown' || move.roll !== true) return refuse('roll', 'The dice are rolled after a call.');
      at.hands = left.map((dice) => throwDice(ctx.rng, dice));
      at.phase = 'bid';
      at.seat = at.first;
      at.round++;
      at.bids = [];
      at.fixed = o.last && left[at.first] === 1 && alive(left).length > 2 && !at.had.includes(at.first);
      if (at.fixed) at.had.push(at.first);
      return ctx.note('roll');
    }
    if (at.phase === 'shown') return refuse('roll', 'Roll for the next round first.');
    if ('call' in move) {
      const last = at.bids.at(-1);
      if (!last) return refuse('call', 'There is no bid to call yet.');
      if (move.call !== 'liar' && (move.call !== 'spot' || o.spot === 'off')) return refuse('call', 'That is not a call in this game.');
      const wild = isWild(at);
      const there = matching(at.hands.flat(), last.face, wild);
      const change = settleCall(at, seat, move.call, there);
      at.outcome = { by: seat, call: move.call, bid: { count: last.count, face: last.face }, bidder: last.seat, there, wild, change };
      at.left = left.map((dice, n) => dice + change[n]!);
      // Whoever lost dice begins; after a call that was spot on, whoever made it.
      let first = change[seat]! < 0 ? seat : change[last.seat]! < 0 && move.call === 'liar' ? last.seat : seat;
      while (!at.left[first]) first = (first + 1) % left.length;
      at.first = first;
      at.phase = 'shown';
      return ctx.note('reveal');
    }
    const { count, face } = move;
    if (!Number.isInteger(count) || !Number.isInteger(face) || count < 1 || face < 1 || face > 6) return refuse('bid', 'Bid a number of dice, and a face.');
    if (count > inPlay(left)) return refuse('bid', `There are only ${inPlay(left)} dice.`);
    const wrong = wrongBid(at, move);
    if (wrong) return refuse('bid', wrong);
    at.bids.push({ count, face, seat });
    do at.seat = (at.seat + 1) % left.length;
    while (!left[at.seat]);
    ctx.note('bid');
  },
  over({ left, round, phase }) {
    const still = alive(left);
    if (still.length === 1) return { winners: still, reason: 'The last one with dice' };
    if (round < ROUNDS || phase === 'bid') return null;
    const most = Math.max(...left);
    return { winners: still.filter((seat) => left[seat] === most), reason: `The most dice after ${ROUNDS} rounds`, scores: [...left] };
  },
  view: (at, seat) => ({ ...at, hands: at.hands.map((dice, n) => (n === seat || at.phase === 'shown' ? dice : null)) }),
  bot: (view, { seat, level, moves: list, rng }) => think(view, seat, level, list!, rng),
  // The cups lift and the dice are counted first, and everyone wants a look.
  pace: (at, _seat, level) => (at.phase === 'shown' ? 5600 : 1300 + at.bids.length * 60 + level * 150),
  say(_at, _seat, move) {
    if ('roll' in move) return '';
    if ('count' in move) return words(move);
    // Not how many there were: the table is still counting them.
    return move.call === 'liar' ? 'Liar' : 'Spot on';
  },
  // Taken back, a call would have shown everyone's dice.
  undo: 'never',
  hidden: true,
  redeal(at, seat, rng) {
    if (at.phase === 'bid') at.hands = at.hands.map((dice, n) => (n === seat ? dice : throwDice(rng, dice.length)));
    return at;
  },
});
