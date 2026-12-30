import { choice, defineGame, puzzleGame, refuse, type Boards, type Puzzle, type PuzzleView, type Result, type Rng } from '../../kit/rules/index.ts';
import { BOARDS, nameOf, outward, starts, type BoardId, type Finish, type Shape } from './boards.ts';
import { solve, type Found } from './solver.ts';

export interface Sheet {
  board: BoardId;
  /** The peg in each hole, or -1. A peg is known by the hole it stood in first, so that it can be followed. */
  pegs: number[];
  /** Pegs off the board, the first first. */
  out: number[];
  /** The hole the last peg has to stand in, or -1 for any. */
  goal: number;
  /** The first peg is still to be taken out, by the player. */
  choosing: boolean;
  finish: Finish;
  /** The last jump: from, over and to. */
  last: number[];
  /** Playing alone, being stuck does not end it: jumps can be taken back. The player says when it is over. */
  waits: boolean;
  ended: boolean;
}
export interface Jump {
  from: number;
  to: number;
  /** In a hint, when one peg is out of reach: the fewest it knows how to leave, and whether that is the fewest there is. */
  best?: number;
  sure?: boolean;
}
export type Move = Jump | { lift: number } | { stop: true };
export type View = PuzzleView<Sheet>;

const options = {
  board: choice('Board', Object.entries(BOARDS).map(([id, { name }]) => [id as BoardId, name] as const), 'english' as BoardId),
  finish: choice('Last peg', [['any', 'Anywhere'], ['middle', 'In the middle'], ['start', 'In the first hole']], 'any', 'Where the last peg has to stand.'),
  hole: choice('Empty hole', [['usual', 'The usual'], ['random', 'Any'], ['choose', 'You choose']], 'usual', 'Which hole of a full board is empty at the start.'),
  pegs: choice('Pegs', [[0, 'Full board'], [6, '6'], [10, '10'], [14, '14']], 0, 'All, or a few set out as a puzzle that can be solved.'),
};
type Options = typeof options;

export const shapeOf = (sheet: Sheet): Shape => BOARDS[sheet.board];
export const left = (sheet: Sheet): number => sheet.pegs.filter((peg) => peg >= 0).length;
const filled = (sheet: Sheet): boolean[] => sheet.pegs.map((peg) => peg >= 0);
const jumpsOf = (shape: Shape, full: readonly boolean[]) => shape.jumps.filter(([from, over, to]) => full[from] && full[over] && !full[to]);
const solved = (sheet: Sheet): boolean => left(sheet) === 1 && (sheet.goal < 0 || sheet.pegs[sheet.goal]! >= 0);

// ---------- a few pegs, set out ----------

const hop = (full: boolean[], [from, over, to]: readonly [number, number, number]): void => {
  full[from] = !full[from];
  full[over] = !full[over];
  full[to] = !full[to];
};
/** Plays backwards from one peg, so that there is a way down to it: a jump backwards puts two pegs where there was one. */
function setOut(shape: Shape, goal: number, many: number, rng: Rng): boolean[] {
  let most: boolean[] = [];
  for (let tries = 0; tries < 30 && most.filter(Boolean).length < many; tries++) {
    const full = shape.holes.map(() => false);
    full[goal < 0 ? rng.below(full.length) : goal] = true;
    for (let n = 1; n < many; n++) {
      const back = shape.jumps.filter(([from, over, to]) => !full[from] && !full[over] && full[to]);
      if (!back.length) break;
      hop(full, rng.pick(back));
    }
    if (full.filter(Boolean).length > most.filter(Boolean).length) most = full;
  }
  return most;
}
/** How many of some careless games come down to one peg. The fewer, the harder. */
function luck(shape: Shape, start: readonly boolean[], goal: number, rng: Rng): number {
  let good = 0;
  for (let n = 0; n < 24; n++) {
    const full = [...start];
    for (let can = jumpsOf(shape, full); can.length; can = jumpsOf(shape, full)) hop(full, rng.pick(can));
    if (full.filter(Boolean).length === 1 && (goal < 0 || full[goal])) good++;
  }
  return good;
}
function hardest(shape: Shape, goal: number, many: number, rng: Rng): boolean[] {
  let best: boolean[] = [];
  let least = Infinity;
  for (let n = 0; n < 8; n++) {
    const full = setOut(shape, goal, many, rng);
    const good = luck(shape, full, goal, rng);
    if (good < least) [best, least] = [full, good];
  }
  return best;
}

// ---------- the computer player ----------

/** The best way down it can find. It looks twice as long and longer when the first look leaves a doubt. */
export function look(sheet: Sheet): Found {
  const shape = shapeOf(sheet);
  const first = solve(shape, filled(sheet), sheet.goal, 1000);
  if (first.solved || first.sure) return first;
  const second = solve(shape, filled(sheet), sheet.goal, 3000);
  return second.solved || second.left < first.left || second.sure ? second : first;
}

const puzzle: Puzzle<Options, Sheet, Move, Sheet> = {
  options,
  check({ board, finish, pegs }) {
    const shape: Shape = BOARDS[board];
    if (pegs * 2 > shape.holes.length) return `This board is too small for ${pegs} pegs set out.`;
    if (pegs && finish === 'start') return 'With a few pegs set out there is no first hole. Choose another place for the last peg.';
    if (pegs ? finish === 'middle' && !shape.middle : !starts(shape, finish).length) return `On this board the last peg cannot end ${finish === 'middle' ? 'in the middle' : 'in the first hole'}.`;
    return null;
  },
  make({ board, finish, hole, pegs: many }, rng) {
    const shape: Shape = BOARDS[board];
    const middle = finish === 'middle' ? shape.middle!.at : -1;
    const from = starts(shape, finish);
    const empty = many || hole === 'choose' ? -1 : hole === 'random' ? rng.pick(from) : from[0]!;
    const full = many ? hardest(shape, middle, many, rng) : shape.holes.map((_, at) => at !== empty);
    return {
      board, finish, pegs: full.map((on, at) => (on ? at : -1)), out: [], goal: finish === 'start' ? empty : middle,
      choosing: !many && hole === 'choose', last: [], waits: false, ended: false,
    };
  },
  act(sheet, move, ctx) {
    const shape = shapeOf(sheet);
    if ('lift' in move) {
      if (!sheet.choosing) return refuse('lift', 'Pegs leave the board only when another jumps over them.');
      if (!starts(shape, sheet.finish).includes(move.lift)) return refuse('hole', 'No answer is known from that hole. Take out another peg.');
      sheet.out.push(sheet.pegs[move.lift]!);
      sheet.pegs[move.lift] = -1;
      if (sheet.finish === 'start') sheet.goal = move.lift;
      sheet.choosing = false;
      ctx.note('pop', { at: move.lift });
      return;
    }
    if (sheet.choosing) return refuse('lift', 'Take out a peg first.');
    const can = jumpsOf(shape, filled(sheet));
    if ('stop' in move) {
      if (move.stop !== true || can.length) return refuse('stop', 'There are still jumps to make.');
      sheet.ended = true;
      return;
    }
    const jump = can.find(([from, , to]) => from === move.from && to === move.to);
    if (!jump) return refuse('jump', 'A peg jumps over the one next to it, into an empty hole just behind.');
    const [from, over, to] = jump;
    sheet.out.push(sheet.pegs[over]!);
    sheet.pegs[to] = sheet.pegs[from]!;
    sheet.pegs[from] = -1;
    sheet.pegs[over] = -1;
    sheet.last = [from, over, to];
    // A marble or a peg dropped in its hole knocks like a stone on wood.
    ctx.note('stone', { from, to });
  },
  actions(sheet) {
    const shape = shapeOf(sheet);
    if (sheet.choosing) return starts(shape, sheet.finish).map((lift) => ({ lift }));
    const can = jumpsOf(shape, filled(sheet));
    return can.length ? can.map(([from, , to]) => ({ from, to })) : [{ stop: true }];
  },
  state(sheet) {
    if (sheet.choosing) return null;
    if (solved(sheet)) return 'solved';
    if (sheet.ended) return 'stuck';
    return sheet.waits || jumpsOf(shapeOf(sheet), filled(sheet)).length ? null : 'stuck';
  },
  view: (sheet) => sheet,
  progress: (sheet) => ({ done: sheet.out.length, of: sheet.out.length + left(sheet) - 1 }),
  score: left,
  lower: true,
  next(sheet, { level, rng, moves }) {
    const shape = shapeOf(sheet);
    if (sheet.choosing) return { lift: starts(shape, sheet.finish)[0]! };
    const can = jumpsOf(shape, filled(sheet));
    if (!can.length) return { stop: true };
    if (level === 1 && rng.chance(2, 3)) return rng.pick(moves!);
    if (level < 3) {
      // Medium sees a dozen ways at a time, and now and then follows its nose to the middle.
      if (level === 2 && rng.chance(1, 5)) return near(shape, can);
      const [from, , to] = shape.jumps[solve(shape, filled(sheet), sheet.goal, level === 1 ? 3 : 12).path[0]!]!;
      return { from, to };
    }
    const found = look(sheet);
    const [from, , to] = shape.jumps[found.path[0]!]!;
    return { from, to, ...(!found.solved && { best: found.left, sure: found.sure }) };
  },
  pace: (_, level) => [4600, 3600, 2800][level - 1]!,
  say(sheet, move) {
    const shape = shapeOf(sheet);
    if ('lift' in move) return `${nameOf(shape, move.lift)} out`;
    return 'stop' in move ? '' : `${nameOf(shape, move.from)}–${nameOf(shape, move.to)}`;
  },
  daily: { options: { pegs: 14, finish: 'middle' }, best: 'lowest' },
};
const near = (shape: Shape, can: Shape['jumps']): Move => {
  const [from, , to] = can.reduce((a, b) => (outward(shape, b[2]) < outward(shape, a[2]) ? b : a));
  return { from, to };
};

const many = (pegs: number): string => (pegs === 1 ? 'One peg' : `${pegs} pegs`);
const base = puzzleGame(puzzle);

export const game = defineGame<typeof base.options, Boards<Sheet>, Move, View>({
  ...base,
  setup(o, seats, ctx) {
    const state = base.setup(o, seats, ctx);
    if (seats === 1) state.boards[0]!.waits = true;
    return state;
  },
  // Fewest pegs wins, and between equals whoever was there first. Nobody beats a solved board, so the race ends there.
  over(state): Result | null {
    const scores = Array.from({ length: state.seats }, (_, seat) => left(state.boards[state.shared ? 0 : seat]!));
    if (state.done.length) return { winners: state.shared ? [...state.done] : [state.done[0]!], reason: 'Down to one peg', scores };
    if (state.out.length < state.seats) return null;
    const least = Math.min(...scores);
    const reason = least === 1 ? 'One peg left, but not in the marked hole' : `${many(least)} left`;
    if (state.shared) return { winners: [], reason, scores };
    const first = state.out.find((seat) => scores[seat] === least)!;
    return { winners: [first], reason: scores.filter((one) => one === least).length > 1 ? `${reason}, and there first` : reason, scores };
  },
});
