// The computer player, for both sides: it looks a few moves ahead, one deeper
// each time until its positions are spent, and likes to see the geese close
// together and the fox short of room.
import { WIN, type Rng } from '../../kit/rules/index.ts';
import { DULL, FORT, FOX, FOX_TURN, foxWays, gooseSteps, GOOSE, grid, legal, needs, POINTS, put, signOf, SIGNS, type Move, type State } from './field.ts';

const LEVELS = [
  { nodes: 500, depth: 1, noise: 70, wild: 4 },
  { nodes: 5000, depth: 3, noise: 24, wild: 0 },
  { nodes: 60_000, depth: 40, noise: 0, wild: 0 },
];
const STOP = 1 << 12;
/** More moves than anyone ever has, and more turns than a search is deep. */
const WIDE = 128, DEEP = 72;
const SLOTS = 1 << 14;

const cells = new Int8Array(49);
const reached = new Int8Array(49);
const walk = new Int8Array(49);
const lists = new Int32Array(WIDE * DEEP);
const ranks = new Int32Array(WIDE * DEEP);
const path = new Int32Array(DEEP);
/** What was found before: sign, worth, best move, and how deep it looked with what kind of answer. */
const known = new Int32Array(SLOTS * 4);
/** Moves that were good elsewhere are tried early. */
const habit = new Int32Array(1 << 12);
const inFort = Int8Array.from({ length: 49 }, (_, at) => Number(FORT.includes(at)));

class Spent extends Error {}

/** For each point: how many lines it has, then the next point and the one beyond, for each. */
const packed = new Map<unknown, Int8Array>();
function pack(o: State['o']): Int8Array {
  const ways = foxWays(o);
  let lines = packed.get(ways);
  if (!lines) {
    packed.set(ways, (lines = new Int8Array(49 * 17)));
    for (const at of POINTS) {
      lines[at * 17] = ways[at]!.length;
      ways[at]!.forEach(({ to, beyond }, n) => {
        lines![at * 17 + 1 + n * 2] = to;
        lines![at * 17 + 2 + n * 2] = beyond;
      });
    }
  }
  return lines;
}

/** Looks from `state`. Gives how it stands for whoever is to move there, and the best move. */
function look(state: State, limit: { nodes: number; depth: number }): { worth: number; move: number } {
  const { o } = state;
  const lines = pack(o);
  const steps = gooseSteps(o);
  const least = needs(o);
  const fort = o.goal === 'fort';
  const seen = new Set(state.seen);
  let { geese } = state;
  let left = limit.nodes;
  let filled = 0;
  let answer = -1;
  cells.set(state.cells);
  for (const at of FORT) if (cells[at] === GOOSE) filled++;
  known.fill(0);
  habit.fill(0);

  /** For the geese: the flock, and how much room it leaves the fox. */
  const stands = (): number => {
    let sum = (geese - least) * 100 + (fort ? filled * 10 : 0);
    reached.fill(0);
    let many = 0;
    for (const at of POINTS) if (cells[at] === FOX) walk[many++] = at;
    const foxes = many;
    for (let n = 0; n < many; n++) {
      const from = walk[n]! * 17;
      for (let k = 0; k < lines[from]!; k++) {
        const to = lines[from + 1 + k * 2]!;
        if (n < foxes && !cells[to]) sum -= 8;
        if (cells[to] || reached[to]) continue;
        reached[to] = 1;
        walk[many++] = to;
      }
    }
    sum -= (many - foxes) * (fort ? 4 : 12);
    // An officer lured out of the fort leaves a hole to fill. Steps ahead are few, so the rebels do not hurry.
    if (fort) for (let n = 0; n < foxes; n++) if (!inFort[walk[n]!]) sum += 80;
    for (const at of POINTS) {
      if (cells[at] !== GOOSE) continue;
      sum += ((at / 7) | 0) * (fort ? 2 : 4);
      // What a fox can come up to and jump over, sooner or later.
      const from = at * 17;
      for (let k = 0; k < lines[from]!; k++) {
        const to = lines[from + 1 + k * 2]!;
        const behind = 2 * at - to;
        if (reached[to] && behind >= 0 && behind < 49 && lines[behind * 17] && !cells[behind] && Math.abs((behind % 7) - (at % 7)) < 2) sum -= 7;
      }
    }
    return sum;
  };

  /** Lists the moves for a turn; jumps alone, if that is all that is asked. */
  const list = (turn: number, chain: number, ply: number, loud: boolean): number => {
    let n = ply * WIDE;
    if (turn === 0) {
      if (loud) return n;
      for (const at of POINTS) {
        if (cells[at] !== GOOSE) continue;
        const to = steps[at]!;
        for (let k = 0; k < to.length; k++) if (!cells[to[k]!]) lists[n++] = at | (to[k]! << 6);
      }
      return n;
    }
    for (const at of POINTS) {
      if (cells[at] !== FOX || (chain >= 0 && at !== chain)) continue;
      const from = at * 17;
      for (let k = 0; k < lines[from]!; k++) {
        const beyond = lines[from + 2 + k * 2]!;
        if (beyond >= 0 && !cells[beyond] && cells[lines[from + 1 + k * 2]!] === GOOSE) lists[n++] = at | (beyond << 6);
      }
    }
    if (chain >= 0) {
      if (!o.must) lists[n++] = STOP;
      return n;
    }
    if (loud || (o.must && n > ply * WIDE)) return n;
    for (const at of POINTS) {
      if (cells[at] !== FOX) continue;
      const from = at * 17;
      for (let k = 0; k < lines[from]!; k++) if (!cells[lines[from + 1 + k * 2]!]) lists[n++] = at | (lines[from + 1 + k * 2]! << 6);
    }
    return n;
  };
  const jumpsOn = (at: number): boolean => {
    const from = at * 17;
    for (let k = 0; k < lines[from]!; k++) {
      const beyond = lines[from + 2 + k * 2]!;
      if (beyond >= 0 && !cells[beyond] && cells[lines[from + 1 + k * 2]!] === GOOSE) return true;
    }
    return false;
  };

  /** Plays a move, looks on from there, and takes it back. */
  const after = (move: number, turn: number, sign: number, ply: number, depth: number, quiet: number, low: number, high: number): number => {
    if (move === STOP) return -search(0, -1, sign ^ FOX_TURN ^ SIGNS[path[ply]! * 4]!, ply + 1, depth - 1, quiet, -high, -low);
    const from = move & 63, to = (move >> 6) & 63;
    const piece = cells[from]!;
    sign ^= SIGNS[from * 4 + piece]! ^ SIGNS[to * 4 + piece]!;
    if (path[ply]! >= 0) sign ^= SIGNS[path[ply]! * 4]!;
    cells[from] = 0;
    cells[to] = piece;
    let worth: number;
    if (piece === GOOSE) {
      filled += inFort[to]! - inFort[from]!;
      worth = -search(1, -1, sign ^ FOX_TURN, ply + 1, depth - 1, quiet + 1, -high, -low);
      filled -= inFort[to]! - inFort[from]!;
    } else {
      const over = (from + to) >> 1;
      const jump = Math.abs((to % 7) - (from % 7)) > 1 || Math.abs(to - from) > 8;
      if (jump) {
        cells[over] = 0;
        geese--;
        filled -= inFort[over]!;
        sign ^= SIGNS[over * 4 + GOOSE]!;
        if (geese >= least && jumpsOn(to)) worth = search(1, to, sign ^ SIGNS[to * 4]!, ply + 1, depth, 0, low, high);
        else worth = -search(0, -1, sign ^ FOX_TURN, ply + 1, depth - 1, 0, -high, -low);
        cells[over] = GOOSE;
        geese++;
        filled += inFort[over]!;
      } else worth = -search(0, -1, sign ^ FOX_TURN, ply + 1, depth - 1, quiet + 1, -high, -low);
    }
    cells[to] = 0;
    cells[from] = piece;
    return worth;
  };

  function search(turn: number, chain: number, sign: number, ply: number, depth: number, quiet: number, low: number, high: number): number {
    if (left-- <= 0) throw new Spent();
    if (geese < least) return turn ? WIN - ply : ply - WIN;
    if (fort && filled === 9) return turn ? ply - WIN : WIN - ply;
    if (quiet >= DULL) return 0;
    // To and fro leads nowhere, unless the fox now takes the goose that it let go before.
    if (turn && quiet && seen.has(sign) && list(1, -1, ply, true) === ply * WIDE) return 0;
    const calm = depth <= 0 && chain < 0;
    if (ply >= DEEP - 1) return turn ? -stands() : stands();
    path[ply] = chain;
    let best = -WIN * 2;
    if (calm) {
      const stand = stands();
      if (turn === 0) return stand;
      const jumps = list(1, -1, ply, true);
      if (jumps === ply * WIDE) return -stand;
      if (!o.must) best = -stand;
      if (best >= high) return best;
      if (best > low) low = best;
    }
    const slot = (sign & (SLOTS - 1)) * 4;
    let first = -1;
    if (!calm && known[slot] === sign && known[slot + 3]) {
      const how = known[slot + 3]!;
      const worth = known[slot + 1]!;
      if (how >> 2 >= depth && Math.abs(worth) < WIN / 2 && ((how & 3) === 3 || ((how & 3) === 2 ? worth >= high : worth <= low))) return worth;
      first = known[slot + 2]!;
    }
    const begin = ply * WIDE;
    const end = list(turn, chain, ply, calm);
    if (end === begin) return ply - WIN;
    for (let n = begin; n < end; n++) {
      const move = lists[n]!;
      ranks[n] = move === first ? 1e9 : move === STOP ? 0 : habit[move]!;
    }
    let chosen = 0;
    const floor = low;
    for (let n = begin; n < end; n++) {
      let top = n;
      for (let k = n + 1; k < end; k++) if (ranks[k]! > ranks[top]!) top = k;
      const move = lists[top]!;
      lists[top] = lists[n]!;
      ranks[top] = ranks[n]!;
      let worth: number;
      // Those after the first are only asked whether they are better.
      if (n > begin && high - low > 1) {
        worth = after(move, turn, sign, ply, depth, quiet, low, low + 1);
        if (worth > low && worth < high) worth = after(move, turn, sign, ply, depth, quiet, low, high);
      } else worth = after(move, turn, sign, ply, depth, quiet, low, high);
      if (worth > best) {
        best = worth;
        chosen = move;
      }
      if (best > low) low = best;
      if (low >= high) {
        if (move !== STOP) habit[move] = habit[move]! + (depth > 0 ? depth * depth : 1);
        break;
      }
    }
    if (ply === 0) answer = chosen;
    if (!calm) {
      known[slot] = sign;
      known[slot + 1] = best;
      known[slot + 2] = chosen;
      known[slot + 3] = (Math.max(depth, 0) << 2) | (best >= high ? 2 : best > floor ? 3 : 1);
    }
    return best;
  }

  const start = signOf(state.cells, state.turn, state.chain);
  // The geese have just made this position. Here it is only where the search begins.
  seen.delete(start);
  let found = { worth: 0, move: -1 };
  for (let depth = 1; depth <= limit.depth; depth++) {
    try {
      const worth = search(state.turn, state.chain, start, 0, depth, state.quiet, -WIN * 2, WIN * 2);
      found = { worth, move: answer };
      if (Math.abs(worth) > WIN / 2) break;
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
      break;
    }
  }
  return found;
}

const played = (state: State, move: Move): State => {
  const next = { ...state, cells: [...state.cells], seen: [...state.seen] };
  put(next, move);
  return next;
};

export function choose(state: State, level: 1 | 2 | 3, rng: Rng): Move {
  const { nodes, depth, noise, wild } = LEVELS[level - 1]!;
  const moves = legal(state);
  if (moves.length === 1 || state.hand > 1 || (wild && rng.chance(1, wild))) return rng.pick(moves);
  if (!noise && !state.hand) {
    const { move } = look(state, { nodes, depth });
    return move === STOP ? { stop: true } : moves.find(({ from, to }) => (from! | (to! << 6)) === move) ?? rng.pick(moves);
  }
  // Each move by itself, with some luck on top: a player who misses things.
  let best = moves[0]!;
  let most = -Infinity;
  for (const move of moves) {
    const next = played(state, move);
    const worth = next.end ? (next.end.won === state.turn ? WIN : next.end.won < 0 ? 0 : -WIN) : look(next, { nodes: (nodes / moves.length) | 0, depth: state.hand ? 4 : depth }).worth * (next.turn === state.turn ? 1 : -1);
    const lucky = worth + rng.below(noise + 1);
    if (lucky > most) [best, most] = [move, lucky];
  }
  return best;
}
