// The computer player, for both sides. It looks ahead, and judges a position by
// the men, by how near the king is to a way out, and by how well he is hemmed in.
import { bestMove, div, WIN, type Rng } from '../../kit/rules/index.ts';
import { ATTACKER, blow, DEFENDER, EMPTY, flood, hallOf, inFort, isExit, KING, movesOf, reach, setOut, shutIn, strike, type Laws, type Man, type Move } from './hall.ts';

/** `work` is in cells looked at: on a small board there is time for more positions. */
const LEVELS = [
  { work: 60_000, depth: 1, noise: 160, wild: 4 },
  { work: 200_000, depth: 2, noise: 40, wild: 0 },
  { work: 900_000, depth: 8, noise: 6, wild: 0 },
];

interface At {
  cells: Man[];
  turn: number;
  /** Who has won: 0, 1, or -1. */
  won: number;
  /** What it is worth to the attackers that this goes over old ground. */
  stale: number;
}

/** How good it is for the attackers. A defender counts for two of them, as there are half as many. */
function worthOf(laws: Laws, { cells, turn }: Pick<At, 'cells' | 'turn'>): number {
  const hall = hallOf(laws.board);
  const corner = laws.escape === 'corner';
  let sum = 0;
  let king = 0;
  for (let cell = 0; cell < cells.length; cell++) {
    const man = cells[cell]!;
    if (man === ATTACKER) sum += 100;
    else if (man === DEFENDER) sum -= 200;
    else if (man === KING) king = cell;
  }
  const exit = corner ? hall.corner : hall.edge;
  const steps = reach(laws, hall, cells, king);
  const now = steps.filter((cell) => exit[cell]).length;
  // One way out can be blocked, two hardly ever.
  if (now) return turn === 1 ? -WIN / 4 : sum - (now > 1 ? 3000 : 260);
  // From each way out inwards: what is open all along is one move away for him, once he stands there.
  const open = new Uint8Array(cells.length);
  for (let cell = 0; cell < cells.length; cell++) {
    if (!exit[cell] || cells[cell]) continue;
    for (const ray of hall.rays[cell]!) for (let n = 0; n < ray.length && !cells[ray[n]!]; n++) open[ray[n]!] = 1;
  }
  let soon = 0;
  for (const step of steps) soon += open[step]!;
  sum -= Math.min(soon, 6) * 34 + steps.length * (corner ? 20 : 4);
  for (const cell of hall.near[king]!) if (cell >= 0 && cells[cell] === ATTACKER) sum += laws.king === 'four' ? 34 : 90;
  // Where the king could walk if his own men stood aside: once every way is shut, it is a matter of time.
  const room = flood(hall, [king], (cell) => cells[cell] !== ATTACKER);
  let wide = 0, gates = 0;
  for (let cell = 0; cell < cells.length; cell++) {
    if (!room[cell]) continue;
    wide++;
    if (exit[cell]) gates++;
  }
  sum += gates ? -gates * (corner ? 140 : 40) : 260 + (cells.length - wide) * 2;
  if (corner) {
    // An attacker on the slant before a corner is part of a wall across it. On a great board two more, two steps along each edge, make it whole.
    const great = hall.size > 7;
    for (const one of hall.corners) {
      const x = one % hall.size ? -1 : 1, y = one >= hall.size ? -hall.size : hall.size;
      if (cells[one + x + y] === ATTACKER) sum += great ? 140 : 60;
      if (great) for (const cell of [one + 2 * x, one + 2 * y]) if (cells[cell] === ATTACKER) sum += 90;
    }
  }
  return sum;
}

/** How far the attackers have come since the first move. Below 0, the defenders have. */
export const gain = (laws: Laws, cells: Man[], turn: number): number => worthOf(laws, { cells, turn }) - worthOf(laws, { cells: setOut(laws), turn: 0 });

/**
 * Moves that take come first, then the king's, then those near him: the search sees far more that way. Of the rest, far from
 * the king and from any enemy, it needs few beyond its own first move, and the attackers more than the king's men: `all` is for that one. */
function sorted(laws: Laws, { cells, turn }: At, all = false): Move[] {
  const hall = hallOf(laws.board);
  const king = cells.indexOf(KING);
  const col = king % hall.size, row = (king / hall.size) | 0;
  const inLine = (cell: number) => cell % hall.size === col || ((cell / hall.size) | 0) === row;
  const heaps: Move[][] = [[], [], [], []];
  for (const move of movesOf(laws, cells, turn)) {
    const { from, to } = move;
    if (from === king) {
      heaps[isExit(laws, hall, to) ? 0 : 1]!.push(move);
      continue;
    }
    const near = hall.near[to]!;
    let heap = inLine(to) || inLine(from) ? 2 : 3;
    for (let way = 0; way < 4; way++) {
      const man = near[way]! < 0 ? EMPTY : cells[near[way]!]!;
      if (man === EMPTY || (man === ATTACKER) !== (turn === 1)) continue;
      // Tried on the board itself, and put back.
      cells[to] = cells[from]!;
      cells[from] = EMPTY;
      const hit = blow(laws, cells, to);
      cells[from] = cells[to]!;
      cells[to] = EMPTY;
      heap = hit.king ? 0 : hit.taken.length ? 1 : 2;
      break;
    }
    heaps[heap]!.push(move);
  }
  if (!all) heaps[3]!.length = Math.min(heaps[3]!.length, turn ? 3 : 12);
  return heaps.flat();
}

/** Whether an attacker has two others about it, corners counted too. Only then can it have closed a ring, which is dear to look for. */
function linked(laws: Laws, cells: Man[], cell: number): boolean {
  let count = 0;
  for (const next of hallOf(laws.board).about[cell]!) if (cells[next] === ATTACKER) count++;
  return count > 1;
}

function next(laws: Laws, { cells, turn, stale }: At, move: Move): At {
  const after = [...cells];
  const hit = strike(laws, after, move);
  let won = -1;
  if (turn === 0) {
    if (hit.king || (laws.ring && (hit.taken.length > 0 || linked(laws, after, move.to)) && shutIn(laws, after))) won = 0;
  } else if ((after[move.to] === KING && isExit(laws, hallOf(laws.board), move.to)) || (laws.fort && inFort(laws, after))) won = 1;
  return { cells: after, turn: 1 - turn, won, stale };
}

export function think(laws: Laws & { again: string }, cells: Man[], turn: number, seen: string[], level: 1 | 2 | 3, rng: Rng): Move | null {
  const { work, wild, depth, noise } = LEVELS[level - 1]!;
  const at: At = { cells, turn, won: -1, stale: 0 };
  const all = sorted(laws, at, true);
  if (wild && rng.chance(1, wild)) return rng.pick(all);
  // Going round and round is for whoever it does no harm: by the usual rule, the attackers.
  const harms = laws.again !== 'defenders' || turn === 1;
  const times = (after: At) => {
    const key = `${after.turn}${after.cells.join('')}`;
    return seen.filter((one) => one === key).length;
  };
  const fresh = harms ? all.filter((move) => times(next(laws, at, move)) < 2) : all;
  return bestMove<At, Move>(
    {
      moves: (one) => (one === at ? (fresh.length ? fresh : all) : sorted(laws, one)),
      play(one, move) {
        const after = next(laws, one, move);
        if (one === at && harms && times(after)) after.stale = turn ? 150 : -150;
        return after;
      },
      over: (one) => one.won >= 0,
      worth: (one) => (one.won >= 0 ? (one.won === one.turn ? WIN : -WIN) : (worthOf(laws, one) + one.stale) * (one.turn ? -1 : 1)),
    },
    at, { nodes: div(work, cells.length), depth, noise }, rng,
  );
}
