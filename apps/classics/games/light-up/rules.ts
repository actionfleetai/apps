// Light Up: put lamps on the floor so that every cell is lit, no lamp shines on
// another, and each number has that many lamps beside it. The reasoning, and the
// making of puzzles, is in logic.ts; here is what a player may do.
import { choice, defineGame, div, puzzleGame, refuse, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { CROSS, FLOOR, LAMP, make, NONE, numbered, planOf, solve, step, type Level, type Plan, type Step } from './logic.ts';

const SIZES = { '5x5': [5, 5], '7x7': [7, 7], '7x10': [7, 10], '10x10': [10, 10], '14x14': [14, 14] } as const;
type Size = keyof typeof SIZES;

const options = {
  size: choice<Size>('Floor', [['5x5', '5 × 5'], ['7x7', '7 × 7'], ['7x10', '7 × 10'], ['10x10', '10 × 10'], ['14x14', '14 × 14']], '7x7'),
  level: choice<Level>('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'medium', 'By the reasoning it takes. It is never a guess.'),
};
type O = Values<typeof options>;

/** Cells count row by row. */
export interface Board {
  cols: number;
  rows: number;
  /** -1 is floor, 5 a wall without a number, and 0 to 4 a wall that has that many lamps beside it. */
  walls: number[];
  /** What stands on the floor: 0 nothing, 1 a lamp, 2 a cross. */
  marks: number[];
}
/** Why a hint can be found now, for the page to show. */
export type Why = Pick<Step, 'by'> & { rule: Step['rule'] | 'wrong' };
export interface Action {
  put: 'lamp' | 'cross' | 'none';
  /** One cell for a lamp. As many as you like for the rest, as when a finger draws across them. */
  cells: number[];
  why?: Why;
}
export interface Sheet extends Board {
  /** For each cell 0 if it is dark, or else 1 and how far off the nearest lamp is that lights it. */
  light: number[];
  /** Lamps that shine on each other, two by two. */
  clashes: [number, number][];
  /** Numbers that have their lamps, and those that have too many. */
  met: number[];
  crowded: number[];
}

const PUT = { none: NONE, lamp: LAMP, cross: CROSS };
const planFor = ({ cols, rows, walls }: Board): Plan => planOf(cols, rows, walls);

function look(board: Board): Sheet {
  const plan = planFor(board);
  const { cols, walls, marks } = board;
  const light = walls.map(() => 0);
  const clashes: [number, number][] = [];
  marks.forEach((mark, lamp) => {
    if (mark !== LAMP) return;
    for (const at of plan.reach[lamp]!) {
      const far = 1 + Math.abs((at % cols) - (lamp % cols)) + Math.abs(div(at, cols) - div(lamp, cols));
      light[at] = light[at] ? Math.min(light[at]!, far) : far;
      if (at > lamp && marks[at] === LAMP) clashes.push([lamp, at]);
    }
  });
  const numbers = walls.flatMap((wall, at) => (numbered(wall) ? [at] : []));
  const over = (at: number): number => plan.floorBy[at]!.filter((one) => marks[one] === LAMP).length - walls[at]!;
  return { ...board, light, clashes, met: numbers.filter((at) => over(at) === 0), crowded: numbers.filter((at) => over(at) > 0) };
}
const solved = ({ walls, light, clashes, met }: Sheet): boolean => !clashes.length && walls.every((wall, at) => (wall === FLOOR ? light[at]! > 0 : !numbered(wall) || met.includes(at)));

const lightUp: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  make({ size, level }: O, rng) {
    const [cols, rows] = SIZES[size];
    const walls = make(cols, rows, level, rng);
    return { cols, rows, walls, marks: walls.map(() => NONE) };
  },

  act(board, { put, cells }, ctx): void | Refusal {
    const { walls, marks } = board;
    if (typeof put !== 'string' || !Object.hasOwn(PUT, put) || !Array.isArray(cells) || !cells.length || new Set(cells).size !== cells.length) return refuse('action', 'That is not something to do here.');
    if (cells.some((at) => !Number.isInteger(at) || at < 0 || at >= walls.length)) return refuse('cell', 'There is no such cell.');
    if (cells.some((at) => walls[at] !== FLOOR)) return refuse('wall', 'Nothing goes on a wall.');
    if (put === 'lamp' && cells.length > 1) return refuse('one', 'One lamp at a time.');
    if (cells.some((at) => marks[at] === PUT[put])) return refuse('same', put === 'none' ? 'There is nothing to take away.' : 'That is there already.');
    const before = look(board);
    for (const at of cells) marks[at] = PUT[put];
    if (put !== 'lamp') return ctx.note(put === 'cross' ? 'mark' : 'fade', { cells });
    const { clashes, crowded } = look(board);
    ctx.note(clashes.length > before.clashes.length || crowded.length > before.crowded.length ? 'wrong' : 'stone', { cells });
  },
  // Any mark in any cell, and any row of them at once: far too many to list.
  actions: () => null,
  // A lamp can always be taken away again, so it is never lost.
  state: (board) => (solved(look(board)) ? 'solved' : null),
  view: look,
  progress(board) {
    const { light } = look(board);
    return { done: light.filter(Boolean).length, of: board.walls.filter((wall) => wall === FLOOR).length };
  },

  /** Reasons as a player does. For a hint, `why` says what there was to see. */
  next(board) {
    const plan = planFor(board);
    const answer = solve(plan, 3).lamps ?? [];
    for (const mark of [LAMP, CROSS]) {
      const slip = board.marks.findIndex((one, at) => one === mark && answer.includes(at) !== (mark === LAMP));
      if (slip >= 0) return { put: 'none', cells: [slip], why: { rule: 'wrong', by: slip } };
    }
    const found = step(plan, board.marks);
    return found && { put: found.put === LAMP ? 'lamp' : 'cross', cells: found.cells, why: { rule: found.rule, by: found.by } };
  },
  /** A number that is full is seen in passing; what comes some steps on takes a while. */
  pace(board, level) {
    const rule = step(planFor(board), board.marks)?.rule ?? 'full';
    const tenths = { full: 8, need: 11, only: 16, short: 26, chain: 45, must: 45 }[rule];
    const marked = board.marks.filter(Boolean).length;
    return div([700, 400, 220][level - 1]! * tenths * (75 + ((marked * 37) % 53)), 100);
  },

  say: ({ cols }, { put, cells }) => (cells.length > 1 ? `${cells.length} cells ${put === 'cross' ? 'crossed' : 'cleared'}` : `${{ lamp: 'lamp on', cross: 'cross on', none: 'cleared' }[put]} r${div(cells[0]!, cols) + 1}c${(cells[0]! % cols) + 1}`),
  daily: { options: { size: '10x10', level: 'medium' }, best: 'fastest' },
};

const base = puzzleGame(lightUp);
export const game = defineGame({
  ...base,
  // In a race, where someone puts a lamp is their own business.
  say: (before, seat, action) => (before.shared ? base.say(before, seat, action) : ''),
});
