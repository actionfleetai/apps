// How the computer plays either side: alpha-beta over positions kept as bits,
// one for each point of the board.
import { bestMove, copy, div, WIN, type Rng, type TwoSided } from '../../kit/rules/index.ts';
import { BOARDS, GOAT, TIGER, type BoardName, type Layout, type Move } from './board.ts';
import type { State } from './rules.ts';

interface Node {
  tigers: number;
  goats: number;
  hand: number;
  taken: number;
  /** 0 goats, 1 tigers. */
  turn: number;
  /** Steps and jumps the tigers have, and how many of them are shut in. */
  free: number;
  shut: number;
  /** Goats a tiger can take now, one bit each. */
  prey: number;
  /** Where the tigers would land when they take: a goat put there saves another. */
  landings: number;
}
/** A move as a number: 32 × (from + 1) + to, and from is -1 for a goat put down. */
type Code = number;

const encode = ({ from = -1, to }: Move): Code => 32 * (from + 1) + to;
const decode = (code: Code): Move => (code < 32 ? { to: code } : { from: (code >> 5) - 1, to: code & 31 });

function count(bits: number): number {
  let n = 0;
  for (; bits; bits &= bits - 1) n++;
  return n;
}

function mind(board: Layout, need: number): TwoSided<Node, Code> & { node(state: State): Node } {
  const over = new Map(board.jumps.flatMap((jumps, from) => jumps.map(([mid, to]) => [encode({ from, to }), mid] as const)));
  const all = Array.from({ length: board.size }, (_, at) => at);
  // Where no line goes on past a point, such as a corner, a goat can never be taken.
  const safe = all.filter((at) => !board.jumps.some((jumps) => jumps.some(([mid]) => mid === at))).reduce((bits, at) => bits | (1 << at), 0);
  const order = [...all].sort((a, b) => ((safe >> b) & 1) - ((safe >> a) & 1));

  const survey = (node: Node): Node => {
    const full = node.tigers | node.goats;
    node.free = node.shut = node.prey = node.landings = 0;
    for (let bits = node.tigers; bits; bits &= bits - 1) {
      const from = 31 - Math.clz32(bits & -bits);
      let ways = 0;
      for (const to of board.near[from]!) if (!((full >> to) & 1)) ways++;
      for (const [mid, to] of board.jumps[from]!) {
        if (!((node.goats >> mid) & 1) || (full >> to) & 1) continue;
        ways++;
        node.prey |= 1 << mid;
        node.landings |= 1 << to;
      }
      node.free += ways;
      if (!ways) node.shut++;
    }
    return node;
  };
  /** Free points that no tiger can walk to: there the goats can wait while the tigers run out of moves. */
  const sheltered = (node: Node): number => {
    const full = node.tigers | node.goats;
    let reached = node.tigers;
    let edge = node.tigers;
    while (edge) {
      const from = 31 - Math.clz32(edge & -edge);
      edge &= edge - 1;
      for (const to of board.near[from]!) {
        const bit = 1 << to;
        if ((full | reached) & bit) continue;
        reached |= bit;
        edge |= bit;
      }
    }
    return board.size - count(full | reached);
  };
  const takes = (node: Node): Code[] => {
    const full = node.tigers | node.goats;
    const found: Code[] = [];
    if (node.prey) for (const from of all) if ((node.tigers >> from) & 1) for (const [mid, to] of board.jumps[from]!) if ((node.goats >> mid) & 1 && !((full >> to) & 1)) found.push(32 * (from + 1) + to);
    return found;
  };
  const ended = (node: Node) => node.taken >= need || !node.free;

  return {
    node: ({ cells, hand, taken, turn }) =>
      survey({
        tigers: cells.reduce<number>((bits, cell, at) => (cell === TIGER ? bits | (1 << at) : bits), 0),
        goats: cells.reduce<number>((bits, cell, at) => (cell === GOAT ? bits | (1 << at) : bits), 0),
        hand, taken, turn, free: 0, shut: 0, prey: 0, landings: 0,
      }),
    moves(node) {
      const full = node.tigers | node.goats;
      if (node.turn) {
        const found = takes(node);
        for (const from of all) if ((node.tigers >> from) & 1) for (const to of board.near[from]!) if (!((full >> to) & 1)) found.push(32 * (from + 1) + to);
        return found;
      }
      const first: Code[] = [];
      const rest: Code[] = [];
      if (node.hand) {
        for (const to of order) if (!((full >> to) & 1)) ((node.landings >> to) & 1 ? first : rest).push(to);
      } else {
        for (const from of all) {
          if (!((node.goats >> from) & 1)) continue;
          for (const to of board.near[from]!) if (!((full >> to) & 1)) ((node.landings >> to) & 1 || (node.prey >> from) & 1 ? first : rest).push(32 * (from + 1) + to);
        }
      }
      return [...first, ...rest];
    },
    play(node, code) {
      const next = { ...node, turn: 1 - node.turn };
      const to = 1 << (code & 31);
      if (code < 32) {
        next.goats |= to;
        next.hand--;
      } else if (node.turn) {
        next.tigers = (node.tigers & ~(1 << ((code >> 5) - 1))) | to;
        const mid = over.get(code);
        if (mid !== undefined) {
          next.goats &= ~(1 << mid);
          next.taken++;
        }
      } else next.goats = (node.goats & ~(1 << ((code >> 5) - 1))) | to;
      return survey(next);
    },
    over: ended,
    worth(node) {
      const sign = node.turn ? -1 : 1;
      if (node.taken >= need) return -WIN * sign;
      if (!node.free) return WIN * sign;
      // The nearer the tigers are to their goal, the more each goat is worth.
      const lost = node.taken * 700 + div(node.taken * node.taken * 600, need);
      const loose = count(node.prey);
      const danger = node.turn ? loose * 60 : Math.max(0, loose - 1) * 260 + loose * 30;
      return (node.shut * 130 + sheltered(node) * 45 + count(node.goats & safe) * 6 - node.free * 9 - lost - danger) * sign;
    },
    loud: (node) => (node.turn ? takes(node) : []),
  };
}

const minds = new Map<string, ReturnType<typeof mind>>();
function mindOf(name: BoardName, need: number) {
  const key = `${name}${need}`;
  if (!minds.has(key)) minds.set(key, mind(BOARDS[name], need));
  return minds.get(key)!;
}

const NODES = [250, 3000, 26000];
const DEPTH = [1, 3, 14];
const NOISE = [260, 25, 4];

/** `moves` are the legal ones: goats may not repeat a position, and the search only knows that of its first move. */
export function think(state: State, moves: Move[], level: 1 | 2 | 3, rng: Rng): Move {
  if (level === 1 && rng.chance(1, 4)) return copy(rng.pick(moves));
  const game = mindOf(state.o.board, state.o.need);
  const root = game.node(state);
  const legal = new Set(moves.map(encode));
  const first = game.moves(root).filter((code) => legal.has(code));
  const found = bestMove({ ...game, moves: (node) => (node === root ? first : game.moves(node)) }, root, { nodes: NODES[level - 1]!, depth: DEPTH[level - 1]!, noise: NOISE[level - 1]! }, rng);
  return found === null ? copy(moves[0]!) : decode(found);
}
