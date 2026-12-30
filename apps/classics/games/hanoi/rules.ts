// The Tower of Hanoi: move one disc at a time, never a larger on a smaller.
// Pegs, scrambled towers, neighbours only and two colours are options. All of
// them are one graph of positions, small enough to walk whole: so the fewest
// moves, and the hint, are always exact.
import { choice, defineGame, flag, puzzleGame, range, refuse, type Puzzle, type Refusal, type Result, type Rng, type Values } from '../../kit/rules/index.ts';

const options = {
  discs: range('Discs', 3, 9, 4, 'With two colours: of each colour.'),
  pegs: choice('Pegs', [[3, 'Three'], [4, 'Four']], 3),
  start: choice('Start', [['tower', 'A tower'], ['start', 'Scrambled'], ['both', 'Goal too']], 'tower', 'Scrambled: the discs begin anywhere. Goal too: they also end anywhere.'),
  near: flag('Neighbours only', false, 'A disc moves only to the peg beside it.'),
  two: flag('Two colours', false, 'Two towers of mixed colours: sort them.'),
};
type O = Values<typeof options>;

export interface Move {
  from: number;
  to: number;
}
export interface Board {
  /** How many sizes there are. Disc 1 is the smallest; with two colours the dark ones go on from there. */
  sizes: number;
  two: boolean;
  near: boolean;
  /** The discs on each peg, the lowest first. */
  pegs: number[][];
  goal: number[][];
  moves: number;
  /** The fewest moves it can be done in. */
  least: number;
  /** It ends after this many. */
  limit: number;
}
type Shape = Pick<Board, 'sizes' | 'two' | 'near' | 'pegs'>;

/** 1 for the smallest. Two colours have two discs of each size. */
export const sizeOf = (disc: number, sizes: number): number => (disc > sizes ? disc - sizes : disc);

const fits = ({ sizes, near, pegs }: Shape, from: number, to: number): boolean => {
  const disc = pegs[from]?.at(-1);
  const under = pegs[to]?.at(-1);
  return disc !== undefined && from !== to && (!near || Math.abs(from - to) === 1) && (under === undefined || sizeOf(under, sizes) >= sizeOf(disc, sizes));
};
export function legal(board: Shape): Move[] {
  const all = board.pegs.map((_, n) => n);
  return all.flatMap((from) => all.flatMap((to) => (fits(board, from, to) ? [{ from, to }] : [])));
}

// ---------- every position, as a number ----------

/** The peg of each disc, as the digits of a number; then a bit for each size, set when both of it share a peg with the light one on top. */
function codeOf({ sizes, two, pegs }: Shape): number {
  const at: number[] = [];
  let bits = 0;
  pegs.forEach((peg, n) => peg.forEach((disc, high) => {
    at[disc] = n;
    if (disc <= sizes && peg[high - 1] === disc + sizes) bits |= 1 << (disc - 1);
  }));
  let code = 0;
  for (let disc = at.length - 1; disc > 0; disc--) code = code * pegs.length + at[disc]!;
  return two ? code * (1 << sizes) + bits : code;
}

/** How many moves each position is from `goal`: -1 where the walk did not come. It ends once it has met `until`. */
function walk({ sizes, two, near, pegs }: Shape, goal: number[][], until = -1): { far: Int16Array; met: Int32Array; count: number } {
  const count = pegs.length;
  const discs = two ? sizes * 2 : sizes;
  const twins = two ? 1 << sizes : 1;
  const unit = Array.from({ length: discs + 1 }, (_, disc) => count ** (disc - 1) * twins);
  const all = count ** discs * twins;
  const far = new Int16Array(all).fill(-1);
  const met = new Int32Array(all);
  const at = new Int8Array(discs + 1);
  const top = new Int8Array(count);
  const first = codeOf({ sizes, two, near, pegs: goal });
  far[first] = 0;
  met[0] = first;
  let known = 1;
  for (let n = 0; n < known && far[until] !== far[met[n]!]; n++) {
    const code = met[n]!;
    const bits = code % twins;
    top.fill(0);
    for (let disc = 1, rest = (code - bits) / twins; disc <= discs; disc++) {
      at[disc] = rest % count;
      rest = (rest - at[disc]!) / count;
    }
    for (let size = sizes; size > 0; size--) {
      const light = at[size]!;
      if (!two) {
        top[light] = size;
        continue;
      }
      const dark = at[size + sizes]!;
      top[dark] = size + sizes;
      if (light !== dark || bits & (1 << (size - 1))) top[light] = size;
    }
    for (let from = 0; from < count; from++) {
      const disc = top[from]!;
      if (!disc) continue;
      const size = disc > sizes ? disc - sizes : disc;
      for (let to = 0; to < count; to++) {
        if (to === from || (near && to - from !== 1 && from - to !== 1)) continue;
        const under = top[to]!;
        if (under && (under > sizes ? under - sizes : under) < size) continue;
        let next = code + (to - from) * unit[disc]!;
        if (two) {
          const bit = 1 << (size - 1);
          if (bits & bit) next -= bit;
          if (disc <= sizes && under === disc + sizes) next += bit;
        }
        if (far[next] !== -1) continue;
        far[next] = far[code]! + 1;
        met[known++] = next;
      }
    }
  }
  return { far, met, count: known };
}

// ---------- a new puzzle ----------

/** One tower of every disc, or two of the two colours in turn. */
function towers({ discs, pegs, two }: O, goal: boolean): number[][] {
  const down = Array.from({ length: discs }, (_, n) => discs - n);
  const out: number[][] = Array.from({ length: pegs }, () => []);
  if (two) {
    // The largest of each stay where they are; from there on the colours take turns.
    const mixed = (first: number) => down.map((size, n) => size + ((n + first) % 2 ? discs : 0));
    out[0] = goal ? down : mixed(0);
    out[pegs - 1] = goal ? down.map((size) => size + discs) : mixed(1);
  } else out[goal ? pegs - 1 : 0] = down;
  return out;
}
/** Any legal position. */
function scramble({ discs, pegs, two }: O, rng: Rng): number[][] {
  const out: number[][] = Array.from({ length: pegs }, () => []);
  for (let size = discs; size > 0; size--) for (const disc of two ? rng.shuffle([size, size + discs]) : [size]) out[rng.below(pegs)]!.push(disc);
  return out;
}

function make(o: O, rng: Rng): Board {
  const shape = { sizes: o.discs, two: o.two, near: o.near };
  const goal = o.start === 'both' ? scramble(o, rng) : towers(o, true);
  let pegs = towers(o, false);
  const { far, met, count } = walk({ ...shape, pegs }, goal, o.start === 'tower' ? codeOf({ ...shape, pegs }) : -1);
  if (o.start !== 'tower') {
    // One that is over in three moves is no puzzle: only the farther positions will do.
    const farthest = far[met[count - 1]!]!;
    do pegs = scramble(o, rng);
    while (far[codeOf({ ...shape, pegs })]! * 5 < farthest * 3);
  }
  const least = far[codeOf({ ...shape, pegs })]!;
  return { ...shape, pegs, goal, moves: 0, least, limit: Math.max(300, 4 * least) };
}

// ---------- the game ----------

/** How many discs stand as the goal has them, from the lowest up. */
export function home({ pegs, goal }: Board): number {
  return pegs.reduce((sum, peg, n) => {
    const wrong = goal[n]!.findIndex((disc, high) => peg[high] !== disc);
    return sum + (wrong < 0 ? goal[n]!.length : wrong);
  }, 0);
}
const discsOf = ({ sizes, two }: Board): number => (two ? 2 * sizes : sizes);

function act(board: Board, { from, to }: Move, note: (kind: string, data: unknown) => void): void | Refusal {
  const { pegs } = board;
  // A peg named '0' would pass for another than 0, and a disc could go on itself.
  if (![from, to].every((peg) => Number.isInteger(peg) && pegs[peg])) return refuse('peg', 'There is no such peg.');
  if (from === to) return refuse('same', 'Choose another peg.');
  if (!pegs[from]!.length) return refuse('empty', 'There is no disc on that peg.');
  if (board.near && Math.abs(from - to) !== 1) return refuse('near', 'A disc moves only to the peg beside it.');
  if (!fits(board, from, to)) return refuse('size', 'A larger disc cannot go on a smaller one.');
  const disc = pegs[from]!.pop()!;
  pegs[to]!.push(disc);
  board.moves++;
  note('hop', { from, to, disc });
}

const puzzle: Puzzle<typeof options, Board, Move, Board> = {
  options,
  check: (o) =>
    o.two && (o.pegs !== 3 || o.discs > 4) ? 'Two colours need three pegs, and three or four discs of each.'
    : o.near && o.discs > 6 ? 'With neighbours only, six discs are the most.'
    : null,
  make,
  act: (board, move, ctx) => act(board, move, ctx.note),
  actions: legal,
  state: (board) => (home(board) === discsOf(board) ? 'solved' : board.moves >= board.limit ? 'stuck' : null),
  stuck: 'Out of moves',
  view: (board) => board,
  progress: (board) => ({ done: home(board), of: discsOf(board) }),
  score: (board) => board.moves,
  next(board, { level, moves, rng }) {
    const all = moves ?? legal(board);
    if (level < 3 && rng.chance(1, level === 1 ? 3 : 9)) return rng.pick(all);
    const { far } = walk(board, board.goal, codeOf(board));
    const after = all.map((move) => {
      const pegs = board.pegs.map((peg) => [...peg]);
      pegs[move.to]!.push(pegs[move.from]!.pop()!);
      return far[codeOf({ ...board, pegs })]!;
    });
    // A position the walk did not come to is farther off than this one.
    const best = after.reduce((least, one) => (one >= 0 && one < least ? one : least), 32767);
    return all[after.indexOf(best)]!;
  },
  pace: (_, level) => [2400, 1600, 1000][level - 1]!,
  say: (_, { from, to }) => `${from + 1} → ${to + 1}`,
  daily: { options: { start: 'both', discs: 5 }, best: 'lowest' },
};
const base = puzzleGame(puzzle);
/** A computer player still at it when someone has finished: nobody likes to wait. */
const HURRY = 400;

export const game = defineGame({
  ...base,
  pace: (state, seat, level) => (state.done.length ? HURRY : base.pace!(state, seat, level)),
  /** In a race, once someone has finished, whoever can no longer do better is out. */
  play(state, seat, move, ctx) {
    const said = base.play(state, seat, move, ctx);
    const { boards, shared, done, out } = state;
    if (said || shared || !done.length) return said;
    const best = Math.min(...done.map((n) => boards[n]!.moves));
    const { far } = walk(boards[0]!, boards[0]!.goal);
    boards.forEach((board, n) => {
      if (!done.includes(n) && !out.includes(n) && board.moves + far[codeOf(board)]! >= best) out.push(n);
    });
  },
  /** The fewest moves win a race; of two with as few, the first. */
  over(state): Result | null {
    const { boards, shared, seats, done, out } = state;
    if (done.length + out.length < seats) return null;
    const scores = Array.from({ length: seats }, (_, seat) => boards[shared ? 0 : seat]!.moves);
    if (!done.length) return { winners: [], reason: puzzle.stuck!, scores };
    const best = done.reduce((one, seat) => (scores[seat]! < scores[one]! ? seat : one));
    const { least } = boards[0]!;
    const moves = scores[best]!;
    // Whoever is out may show fewer moves than the winner: it has to be said why they lost.
    const cut = !shared && done.length < seats ? '. Nobody else can beat that now' : '';
    // Alone, the page adds the time: "… 15 moves in 42 s."
    const reason = moves === least ? `The fewest there can be: ${least} moves` : `${least} would do. It took ${moves} moves${cut}`;
    return { winners: shared ? [...done] : [best], reason, scores };
  },
});
