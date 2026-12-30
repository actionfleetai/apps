// The computer player: alpha-beta over small positions, a bit for each point.
import { bestMove, WIN, type Rng, type TwoSided } from '../../kit/rules/index.ts';
import { boardOf, type MorrisBoard } from './boards.ts';
import type { Move, State } from './rules.ts';

interface Spot {
  /** The men of each side. */
  men: readonly [number, number];
  hand: readonly [number, number];
  turn: 0 | 1;
  take: number;
  /** 0 or 1 won, 2 is a draw, -1 goes on. */
  end: number;
}

const count = (bits: number): number => {
  bits -= (bits >> 1) & 0x55555555;
  bits = (bits & 0x33333333) + ((bits >> 2) & 0x33333333);
  return (((bits + (bits >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
};
const bit = (points: number[]) => points.reduce((bits, at) => bits | (1 << at), 0);
/** A position as one number: 24 points twice, and the turn. */
const nameOf = (men: readonly [number, number], turn: number) => (men[0] * 0x1000000 + men[1]) * 2 + turn;

interface Bits {
  mills: number[];
  at: number[][];
  near: number[];
  all: number;
}
const made = new Map<MorrisBoard, Bits>();
function bitsOf(board: MorrisBoard): Bits {
  let bits = made.get(board);
  if (!bits) made.set(board, (bits = { mills: board.mills.map(bit), at: board.at.map((mills) => mills.map(bit)), near: board.near.map(bit), all: 2 ** board.points.length - 1 }));
  return bits;
}

function gameOf(state: State): TwoSided<Spot, Move> {
  const { o } = state;
  const { mills, at: through, near, all } = bitsOf(boardOf(o.men, o.diagonals));
  const points = near.map((_, at) => at);
  // Where the game has been since its last mill: to come back is worth a draw, so
  // that whoever is ahead finds another way, and whoever is behind does not.
  const been = new Set(state.seen.map((key) => {
    const men: [number, number] = [0, 0];
    points.forEach((at) => key[at] !== '0' && (men[Number(key[at]) - 1]! |= 1 << at));
    return nameOf(men, Number(key.at(-1)));
  }));
  const flies = (spot: Spot, side: number) => o.fly && !spot.hand[side] && count(spot.men[side]!) === 3;
  const stuck = (spot: Spot): boolean => {
    const side = spot.turn;
    const taken = spot.men[0] | spot.men[1];
    if (spot.hand[side] || flies(spot, side)) return taken === all;
    return points.every((at) => !(spot.men[side]! & (1 << at)) || !(near[at]! & ~taken));
  };
  const closes = (men: number, at: number) => through[at]!.reduce((sum, mill) => sum + Number((men & mill) === mill), 0);

  const passed = (men: [number, number], hand: readonly [number, number], side: 0 | 1): Spot => {
    const next: Spot = { men, hand, turn: (1 - side) as 0 | 1, take: 0, end: -1 };
    if ((men[0] | men[1]) === all) next.end = 2;
    else if (stuck(next)) next.end = side;
    else if (been.size && been.has(nameOf(men, next.turn))) next.end = 2;
    return next;
  };
  const play = (spot: Spot, move: Move): Spot => {
    const side = spot.turn;
    const men: [number, number] = [...spot.men];
    if ('take' in move) {
      const them = 1 - side;
      men[them]! &= ~(1 << move.take);
      if (count(men[them]!) + spot.hand[them]! < 3) return { ...spot, men, take: 0, end: side };
      return spot.take > 1 ? { ...spot, men, take: spot.take - 1 } : passed(men, spot.hand, side);
    }
    let { hand } = spot;
    const to = 'at' in move ? move.at : move.to;
    if ('at' in move) hand = side ? [hand[0], hand[1] - 1] : [hand[0] - 1, hand[1]];
    else men[side]! &= ~(1 << move.from);
    men[side]! |= 1 << to;
    const closed = closes(men[side]!, to);
    if (!closed) return passed(men, hand, side);
    if (o.men === 3) return { men, hand, turn: side, take: 0, end: side };
    return { men, hand, turn: side, take: Math.min(o.each ? closed : 1, count(men[1 - side]!)), end: -1 };
  };

  const moves = (spot: Spot): Move[] => {
    const side = spot.turn;
    const mine = spot.men[side]!;
    const theirs = spot.men[1 - side]!;
    /** Better ones first: a mill, then in the way of theirs, then on a busy crossing. */
    const list: { move: Move; good: number }[] = [];
    if (spot.take) {
      const men = points.filter((at) => theirs & (1 << at));
      const loose = men.filter((at) => !closes(theirs, at));
      for (const take of loose.length ? loose : men) {
        const good = through[take]!.reduce((sum, mill) => sum + (mill & mine ? count(mill & mine) : 1 + 3 * count(mill & theirs)), 0);
        list.push({ move: { take }, good });
      }
    } else {
      const taken = mine | theirs;
      const worth = (men: number, to: number) => through[to]!.reduce((sum, mill) => {
        const [own, other] = [count(men & mill), count(theirs & mill)];
        return sum + (own === 2 ? 100 : other === 2 ? 40 : own && !other ? 6 : 1);
      }, 0);
      if (spot.hand[side]) for (const at of points) if (!(taken & (1 << at))) list.push({ move: { at }, good: worth(mine, at) + 1 });
      if (!spot.hand[side] || o.early) {
        const wings = flies(spot, side);
        for (const from of points) {
          if (!(mine & (1 << from))) continue;
          const rest = mine & ~(1 << from);
          for (const to of points) if (!(taken & (1 << to)) && (wings || near[from]! & (1 << to))) list.push({ move: { from, to }, good: worth(rest, to) });
        }
      }
    }
    return list.sort((a, b) => b.good - a.good).map(({ move }) => move);
  };

  /** How one side stands: men, mills open and closed, and room to move. */
  const stands = (spot: Spot, side: number): number => {
    const mine = spot.men[side]!;
    const theirs = spot.men[1 - side]!;
    const taken = mine | theirs;
    const wings = flies(spot, side);
    const left = count(mine) + spot.hand[side]!;
    let sum = left * 300;
    let ready = 0;
    for (const mill of mills) {
      const own = count(mine & mill);
      if (own === 3) sum += 45;
      else if (!own || theirs & mill) continue;
      else if (own === 1) sum += 5;
      else {
        sum += 22;
        // The free point can be filled by a man from outside the mill.
        const gap = mill & ~mine;
        if (spot.hand[side] || wings || near[31 - Math.clz32(gap)]! & mine & ~mill) ready++;
      }
    }
    sum += ready * 35 + (ready > 1 ? 70 : 0);
    if (!wings) for (const at of points) if (mine & (1 << at)) sum += near[at]! & ~taken ? 7 * count(near[at]! & ~taken) : -18;
    if (spot.take && spot.turn === side) sum += 280 * spot.take;
    return sum;
  };
  return {
    moves, play,
    over: (spot) => spot.end >= 0,
    worth: (spot) => (spot.end === 2 ? 0 : spot.end >= 0 ? (spot.end === spot.turn ? WIN : -WIN) : stands(spot, spot.turn) - stands(spot, 1 - spot.turn)),
    same: (before, after) => before.turn === after.turn,
    loud: (spot) => (spot.take ? moves(spot) : []),
  };
}

const LIMITS = [
  { nodes: 400, depth: 1, noise: 90 },
  { nodes: 2500, depth: 3, noise: 25 },
  { nodes: 30_000, depth: 14 },
];

export function think(state: State, moves: Move[], level: 1 | 2 | 3, rng: Rng): Move | null {
  if (level === 1 && rng.chance(1, 4)) return rng.pick(moves);
  const men: [number, number] = [0, 0];
  state.cells.forEach((man, at) => man && (men[man - 1]! |= 1 << at));
  return bestMove(gameOf(state), { men, hand: state.hand, turn: state.turn, take: state.take, end: -1 }, LIMITS[level - 1]!, rng);
}
