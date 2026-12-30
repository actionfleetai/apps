// The computer player: many quick games from the position, each filled up to
// the last cell, and a tree that grows where they go well (Monte Carlo tree
// search). Three things make it know Hex: a bridge that is broken into is mended at
// once, every cell learns from all the games in which that side got it, and new
// moves are looked at first where both sides' shortest ways cross. A game whose bridges
// already lead across counts as won.
// Everything is a whole number, and thinking is measured in games, never in time.
import type { Rng } from '../../kit/rules/index.ts';
import { WAYS, type Shape } from './board.ts';

export interface Ask {
  shape: Shape;
  /** 0 empty, 1 dark, 2 light. */
  cells: number[];
  /** Whose move it is, 1 or 2. */
  colour: number;
  /** Whoever joins loses. */
  lose: boolean;
  /** Quick games to play. */
  games: number;
  /** Knows bridges and shortest ways. Without it a beginner. */
  wise: boolean;
}
export interface Thought {
  /** Cells, the best first. */
  best: number[];
  /** How often the side to move wins after the best one, in 1000. */
  hope: number;
}

interface Node {
  /** Cells that are empty here, the likely ones first. */
  moves: Int16Array;
  tried: Int32Array;
  won: Int32Array;
  /** The same, from every game in which the side to move got the cell, at whatever moment. */
  seen: Int32Array;
  good: Int32Array;
  /** Who wins from here because the bridges hold, or 0 while that is open. */
  sure: number;
  next: (Node | null)[];
}

const ONE = 4096;
/** After this many games with a move, what they say counts as much as what it did at other moments. */
const TRUST = 350;
/** A move's own games before the tree grows there. */
const GROW = 6;
const FAR = 99;

export function think({ shape, cells, colour, lose, games, wise }: Ask, rng: Rng): Thought {
  const count = cells.length;
  const wide = shape.size + 2;
  // The board with a border round it. The border counts as stones of whoever has that side: 3 is both.
  const board = new Uint8Array(wide * wide).fill(3);
  const place = new Int16Array(count);
  const cellAt = new Int16Array(wide * wide).fill(-1);
  if (!shape.three) {
    for (let n = 1; n <= shape.size; n++) {
      board[n] = board[(wide - 1) * wide + n] = 1;
      board[n * wide] = board[n * wide + wide - 1] = 2;
    }
  }
  for (let cell = 0; cell < count; cell++) {
    const [col, row] = shape.cells[cell]!;
    place[cell] = (row + 1) * wide + col + 1;
    cellAt[place[cell]!] = cell;
    board[place[cell]!] = cells[cell]!;
  }
  const begin = board.slice();
  const way = WAYS.map(([x, y]) => y * wide + x);
  const ring = [...way, ...way];

  // Chance, quicker than the table's own, and started from it.
  let dice = rng.next() | 1;
  const below = (n: number): number => {
    dice ^= dice << 13;
    dice ^= dice >>> 17;
    dice ^= dice << 5;
    return (((dice >>> 0) % 65536) * n) >>> 16;
  };

  // ---------- who joined, on a full board ----------
  const seenAt = new Int32Array(wide * wide);
  const stack = new Int16Array(count);
  let stamp = 0;
  /** Whether dark joined its sides. Exactly one player does. */
  const darkJoined = (): boolean => {
    stamp++;
    const all = shape.goals[0];
    for (let first = 0; first < shape.size; first++) {
      // The first row begins the list of cells, in both shapes.
      if (board[place[first]!] !== 1 || seenAt[place[first]!] === stamp) continue;
      let high = 0;
      let sides = 0;
      stack[high++] = first;
      seenAt[place[first]!] = stamp;
      while (high) {
        const cell = stack[--high]!;
        sides |= shape.sides[cell]!;
        for (const next of shape.near[cell]!) {
          const at = place[next]!;
          if (board[at] !== 1 || seenAt[at] === stamp) continue;
          seenAt[at] = stamp;
          stack[high++] = next;
        }
      }
      if ((sides & all) === all) return true;
    }
    return false;
  };

  // ---------- how far each cell is from being on a way across ----------
  const goals = shape.goals.map((goal) => [0, 1, 2, 3].filter((side) => goal & (1 << side)));
  const far = new Uint8Array(wide * wide);
  /** Stones that `who` still needs for a way through each cell, if its bridges hold. */
  const ways = (who: number): Int32Array => {
    const sum = new Int32Array(count);
    const own = (at: number) => (board[at]! & who) !== 0;
    for (const goal of goals[who - 1]!) {
      far.fill(FAR);
      let now: number[] = [];
      let later: number[] = [];
      const reach = (at: number, steps: number) => {
        const cost = steps + (board[at] ? 0 : 1);
        if (far[at]! <= cost) return;
        far[at] = cost;
        (board[at] ? now : later).push(at);
      };
      for (let cell = 0; cell < count; cell++) {
        const at = place[cell]!;
        if (board[at] === 3 - who) continue;
        if (shape.sides[cell]! & (1 << goal)) reach(at, 0);
      }
      // A stone in the second row holds the side by two cells, as a bridge does.
      for (let cell = 0; cell < count; cell++) {
        const at = place[cell]!;
        if (board[at] === 3 - who || shape.sides[cell]! & (1 << goal)) continue;
        for (let k = 0; k < 6; k++) {
          const a = cellAt[at + ring[k]!]!, b = cellAt[at + ring[k + 1]!]!;
          if (a >= 0 && b >= 0 && !board[place[a]!] && !board[place[b]!] && shape.sides[a]! & shape.sides[b]! & (1 << goal)) reach(at, 0);
        }
      }
      for (let steps = 0; now.length || later.length; steps++) {
        for (let n = 0; n < now.length; n++) {
          const at = now[n]!;
          if (far[at] !== steps) continue;
          for (let k = 0; k < 6; k++) {
            const a = at + ring[k]!, b = at + ring[k + 1]!;
            if (cellAt[a]! >= 0 && (!board[a] || own(a))) reach(a, steps);
            const over = a + ring[k + 1]!;
            if (!board[a] && !board[b] && cellAt[over]! >= 0 && (!board[over] || own(over))) reach(over, steps);
          }
        }
        [now, later] = [later, now];
        later.length = 0;
      }
      for (let cell = 0; cell < count; cell++) sum[cell] = sum[cell]! + far[place[cell]!]!;
    }
    // An empty cell was counted once from every side.
    for (let cell = 0; cell < count; cell++) if (!board[place[cell]!]) sum[cell] = sum[cell]! - goals[who - 1]!.length + 1;
    return sum;
  };

  // ---------- whether bridges really lead across ----------
  const up = new Int16Array(wide * wide);
  const spent = new Uint8Array(wide * wide);
  const bits = new Uint8Array(wide * wide);
  const top = (at: number): number => {
    while (up[at] !== at) at = up[at]!;
    return at;
  };
  /**
   * Whether `who` is joined whatever comes. `ways` alone cannot tell: two bridges
   * may need the same cell, and one stone there breaks both. Here each cell serves once.
   */
  const holds = (who: number): boolean => {
    const goal = shape.goals[who - 1]!;
    const mine = (at: number) => cellAt[at]! >= 0 && board[at] === who;
    const idle = (at: number) => cellAt[at]! >= 0 && !board[at] && !spent[at];
    const tie = (a: number, b: number) => {
      const from = top(a), to = top(b);
      up[from] = to;
      bits[to] = bits[to]! | bits[from]!;
    };
    spent.fill(0);
    const own = place.filter(mine);
    for (const at of own) {
      up[at] = at;
      bits[at] = shape.sides[cellAt[at]!]!;
    }
    for (const at of own) for (const step of way) if (mine(at + step) && top(at) !== top(at + step)) tie(at, at + step);
    for (const at of own) {
      for (let k = 0; k < 6; k++) {
        const a = at + ring[k]!, b = at + ring[k + 1]!, over = a + ring[k + 1]!;
        if (!idle(a) || !idle(b)) continue;
        const side = shape.sides[cellAt[a]!]! & shape.sides[cellAt[b]!]! & goal & ~bits[top(at)]!;
        const far = mine(over) && top(over) !== top(at);
        if (!side && !far) continue;
        if (far) tie(at, over);
        else bits[top(at)] = bits[top(at)]! | side;
        spent[a] = spent[b] = 1;
      }
    }
    return own.some((at) => (bits[top(at)]! & goal) === goal);
  };
  /** The same once `who` has put a stone on `cell`. */
  const holdsWith = (who: number, cell: number): boolean => {
    board[place[cell]!] = who;
    const held = holds(who);
    board[place[cell]!] = 0;
    return held;
  };

  // ---------- the tree ----------
  const grow = (who: number): Node => {
    const moves: number[] = [];
    for (let cell = 0; cell < count; cell++) if (!board[place[cell]!]) moves.push(cell);
    for (let n = moves.length - 1; n > 0; n--) {
      const k = below(n + 1);
      [moves[n], moves[k]] = [moves[k]!, moves[n]!];
    }
    const size = moves.length;
    const node: Node = { moves: Int16Array.from(moves), tried: new Int32Array(size), won: new Int32Array(size), seen: new Int32Array(size).fill(2), good: new Int32Array(size).fill(1), sure: 0, next: Array(size).fill(null) };
    if (wise) {
      const mine = ways(who), theirs = ways(3 - who);
      let a = FAR * 4, b = FAR * 4;
      for (const cell of moves) {
        a = Math.min(a, mine[cell]!);
        b = Math.min(b, theirs[cell]!);
      }
      // One stone more and it is joined, or it is joined already whatever comes.
      if (!lose && a <= 1 && moves.some((cell) => mine[cell] === a && holdsWith(who, cell))) node.sure = who;
      else if (!lose && b === 0 && holds(3 - who)) node.sure = 3 - who;
      for (let n = 0; n < size; n++) {
        const over = Math.min(4, mine[moves[n]!]! - a) + Math.min(4, theirs[moves[n]!]! - b);
        node.seen[n] = 24;
        node.good[n] = lose ? 8 + over : Math.max(6, 20 - over * 3);
      }
    }
    return node;
  };

  const order = new Int16Array(count);
  const path: Node[] = [];
  const picks: number[] = [];
  const root = grow(colour);
  for (let game = 0; game < games; game++) {
    board.set(begin);
    path.length = picks.length = 0;
    let who = colour;
    let last = -1;
    // Down the tree.
    let node: Node | null = root;
    let sure = 0;
    while (node && node.moves.length) {
      const { moves, tried, won, seen, good } = node;
      let most = -1;
      let pick = 0;
      for (let n = 0; n < moves.length; n++) {
        const own = tried[n]!, all = seen[n]!;
        const byAll = ((good[n]! * ONE) / all) | 0;
        let score = byAll;
        if (own) {
          const share = ((all * ONE) / (all + own + (((own * all) / TRUST) | 0))) | 0;
          score = (byAll * share + (((won[n]! * ONE) / own) | 0) * (ONE - share)) / ONE | 0;
        }
        if (score > most) {
          most = score;
          pick = n;
        }
      }
      path.push(node);
      picks.push(pick);
      last = place[moves[pick]!]!;
      board[last] = who;
      who = 3 - who;
      if (!node.next[pick] && node.tried[pick]! >= GROW) node.next[pick] = grow(who);
      node = node.next[pick]!;
      if (node?.sure) {
        sure = node.sure;
        break;
      }
    }
    // Then to the end, in any order, but for the bridges.
    let left = 0;
    for (let cell = 0; cell < count; cell++) {
      if (board[place[cell]!]) continue;
      const k = below(left + 1);
      order[left] = order[k]!;
      order[k] = place[cell]!;
      left++;
    }
    let from = 0;
    while (from < left) {
      let to = -1;
      if (wise && !lose && last >= 0) {
        const start = below(6);
        for (let k = 0; k < 6; k++) {
          const n = (start + k) % 6;
          if (board[last + ring[n]!]! & who && !board[last + ring[n + 1]!] && board[last + ring[(n + 2) % 6]!]! & who) {
            to = last + ring[n + 1]!;
            break;
          }
        }
      }
      if (to < 0) {
        while (from < left && board[order[from]!]) from++;
        if (from === left) break;
        to = order[from++]!;
      }
      board[to] = who;
      last = to;
      who = 3 - who;
    }
    const winner = sure || (darkJoined() !== lose ? 1 : 2);
    // Every position on the way learns from it.
    who = colour;
    for (let deep = 0; deep < path.length; deep++) {
      const { moves, tried, won, seen, good } = path[deep]!;
      const point = winner === who ? 1 : 0;
      const pick = picks[deep]!;
      tried[pick] = tried[pick]! + 1;
      won[pick] = won[pick]! + point;
      for (let n = 0; n < moves.length; n++) {
        if (board[place[moves[n]!]!] !== who) continue;
        seen[n] = seen[n]! + 1;
        good[n] = good[n]! + point;
      }
      who = 3 - who;
    }
  }
  const ranked = [...root.moves.keys()].sort((a, b) => root.tried[b]! - root.tried[a]! || root.good[b]! - root.good[a]!);
  const first = ranked[0]!;
  return { best: ranked.map((n) => root.moves[n]!), hope: root.tried[first] ? ((root.won[first]! * 1000) / root.tried[first]!) | 0 : 500 };
}
