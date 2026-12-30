// Star battle: every row, column and region holds the same number of stars, and
// no two stars touch. The reasoning, and the making of boards, is in logic.ts;
// here is what a player may do.
import { choice, defineGame, div, puzzleGame, refuse, type BotAsk, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { answers, make, OPEN, OUT, rest, shapeOf, STAR, step, type Level, type Rule, type Shape } from './logic.ts';

const options = {
  size: choice('Board', [[5, '5 × 5'], [6, '6 × 6'], [7, '7 × 7'], [8, '8 × 8'], [9, '9 × 9'], [10, '10 × 10']], 8),
  stars: choice('Stars', [[1, 'One'], [2, 'Two']], 1, 'In each row, column and region.'),
  level: choice<Level>('Difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'medium', 'By the reasoning it takes.'),
  crosses: choice<Crosses>('Crosses', [['auto', 'Fill in by themselves'], ['hand', 'By hand']], 'auto', 'On the cells that a star rules out.'),
  mistakes: choice<Mistakes>('Mistakes', [['rules', 'Broken rules only'], ['show', 'Shown at once'], ['three', 'Three and out']], 'rules', 'What you are told about a wrong star.'),
};
type O = Values<typeof options>;
export type Crosses = 'auto' | 'hand';
export type Mistakes = 'rules' | 'show' | 'three';

/** Cells count row by row. Each is open, crossed out or a star: 0, 1 or 2. */
export interface Board {
  size: number;
  stars: number;
  crosses: Crosses;
  mistakes: Mistakes;
  regions: number[];
  answer: number[];
  /** What the player put there. Crosses that fill in by themselves are not in here. */
  cells: number[];
  /** Wrong stars so far, those taken away since too. */
  slips: number;
  /** For taking back: each change, as cell and what was there, two by two. */
  past: number[][];
}
/** Why a hint can be found out now, for the page to show. */
export interface Why {
  /** 'wrong': the marks there are. 'rest': stars rule these cells out. 'answer': no more is known than that. */
  rule: Rule | 'wrong' | 'rest' | 'answer';
  /** The areas that show it: rows, then columns, then regions. */
  areas: number[];
}
export type Action =
  /** The same mark in one cell, or in all that a finger swept over. */
  | { do: 'mark'; cells: number[]; as: number; why?: Why }
  | { do: 'clear' }
  | { do: 'back' };

export interface Sheet {
  size: number;
  stars: number;
  crosses: Crosses;
  mistakes: Mistakes;
  regions: number[];
  cells: number[];
  /** Crossed out by themselves. */
  ruled: number[];
  /** Stars that break a rule, or are known to be wrong. */
  wrong: number[];
  /** Areas with more stars than they may have, and areas with too little room left. */
  over: number[];
  short: number[];
  slips: number;
  /** There is something to take back. */
  back: boolean;
  /** The cells of the stars, once it is over for everyone. */
  answer: number[] | null;
}

const MOST_SLIPS = 3;
/** Numbers kept for taking back. */
const MOST_PAST = 900;

const starsOf = (cells: readonly number[]): number[] => cells.flatMap((mark, at) => (mark === STAR ? [at] : []));
/** Wrong stars that the player has been told about. */
const missed = ({ mistakes, cells, answer }: Board): number[] => (mistakes === 'rules' ? [] : starsOf(cells).filter((at) => !answer.includes(at)));
/** A star that the player has been told is right: it stays. */
const settled = ({ mistakes, cells, answer }: Board, at: number): boolean => mistakes !== 'rules' && cells[at] === STAR && answer.includes(at);
/** The cells that the stars rule out. A star known to be wrong rules out nothing. */
function ruledOut(shape: Shape, cells: readonly number[], but: readonly number[] = []): number[] {
  const known = rest(shape, cells.map((mark, at) => (mark === STAR && !but.includes(at) ? STAR : OPEN)));
  return known.flatMap((mark, at) => (mark === OUT && cells[at] !== STAR ? [at] : []));
}
const shapeFor = ({ size, stars, regions }: { size: number; stars: number; regions: readonly number[] }): Shape => shapeOf(size, stars, regions);
const ruledIn = (board: Board): number[] => (board.crosses === 'auto' ? ruledOut(shapeFor(board), board.cells, missed(board)) : []);

const how = (board: Board): 'solved' | 'stuck' | null => {
  const placed = starsOf(board.cells);
  return placed.length === board.answer.length && placed.every((at, n) => at === board.answer[n]) ? 'solved' : board.mistakes === 'three' && board.slips >= MOST_SLIPS ? 'stuck' : null;
};

/** Changes these cells, and keeps them as they were. */
function change(board: Board, cells: number[], as: number): void {
  board.past.push(cells.flatMap((at) => [at, board.cells[at]!]));
  let sum = board.past.reduce((n, one) => n + one.length, 0);
  while (sum > MOST_PAST) sum -= board.past.shift()!.length;
  for (const at of cells) board.cells[at] = as;
}

/** Stars that break a rule, and areas with too many of them. Where the player is told of wrong stars it is those alone: any other is right, whatever stands beside it. */
function faults(board: Board): { wrong: number[]; over: number[] } {
  if (board.mistakes !== 'rules') return { wrong: missed(board), over: [] };
  const { cells } = board;
  const shape = shapeFor(board);
  const over = shape.areas.flatMap((area, n) => (area.filter((at) => cells[at] === STAR).length > shape.stars ? [n] : []));
  const wrong = starsOf(cells).filter((at) => shape.near[at]!.some((one) => cells[one] === STAR) || over.some((area) => shape.areas[area]!.includes(at)));
  return { wrong, over };
}

const starBattle: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  check: ({ size, stars }) => (stars === 2 && size < 9 ? 'Two stars need a board of 9 × 9 or 10 × 10.' : null),

  make({ size, stars, level, crosses, mistakes }: O, rng) {
    const { regions, answer } = make(size, stars, level, rng);
    return { size, stars, crosses, mistakes, regions, answer: [...answer].sort((a, b) => a - b), cells: regions.map(() => OPEN), slips: 0, past: [] };
  },

  act(board, action, ctx): void | Refusal {
    const { cells } = board;
    if (action.do === 'back') {
      const last = board.past.pop();
      if (!last) return refuse('back', 'There is nothing to take back.');
      for (let k = 0; k < last.length; k += 2) cells[last[k]!] = last[k + 1]!;
      return ctx.note('undo');
    }
    if (action.do === 'clear') {
      const all = cells.flatMap((mark, at) => (mark && !settled(board, at) ? [at] : []));
      if (!all.length) return refuse('empty', 'The board is clear already.');
      change(board, all, OPEN);
      return ctx.note('fade');
    }
    if (action.do !== 'mark') return refuse('action', 'That is not something to do here.');

    const { cells: list, as } = action;
    if (as !== OPEN && as !== OUT && as !== STAR) return refuse('mark', 'A cell holds a star, a cross or nothing.');
    if (!Array.isArray(list) || !list.length || new Set(list).size !== list.length || !list.every((at) => Number.isInteger(at) && at >= 0 && at < cells.length)) return refuse('cell', 'There is no such cell.');
    if (list.some((at) => settled(board, at))) return refuse('right', 'That star is right.');
    if (list.every((at) => cells[at] === as)) return refuse('same', 'It is like that already.');
    if (as !== STAR) {
      const changed = list.filter((at) => cells[at] !== as);
      change(board, changed, as);
      return ctx.note(as === OUT ? 'mark' : 'fade', { cells: changed });
    }
    const at = list[0]!;
    if (list.length > 1) return refuse('one', 'Put one star at a time.');
    if (ruledIn(board).includes(at)) return refuse('ruled', 'Another star rules this cell out.');
    change(board, [at], STAR);
    if (faults(board).wrong.includes(at)) {
      if (board.mistakes !== 'rules') board.slips++;
      return ctx.note('wrong', { at });
    }
    ctx.note('place', { at });
    const { areas, stars } = shapeFor(board);
    const full = areas.filter((area) => area.includes(at) && area.filter((one) => cells[one] === STAR).length === stars);
    if (full.length) ctx.note('full', { cells: [...new Set(full.flat())] });
  },
  // Any cells at all can be swept over: far too many to list.
  actions: () => null,
  state: how,
  stuck: 'Three wrong stars',

  view(board, over) {
    const { size, stars, crosses, mistakes, regions, cells, slips } = board;
    const shape = shapeFor(board);
    const { wrong, over: many } = faults(over ? { ...board, mistakes: 'show' } : board);
    const known = missed(board);
    const ruled = ruledIn(board);
    // Crosses are only what the player thinks, but where they leave no room for a star something is wrong.
    const short = shape.areas.flatMap((area, n) => {
      const placed = area.filter((at) => cells[at] === STAR && !known.includes(at)).length;
      return area.filter((at) => cells[at] === OPEN && !ruled.includes(at)).length < stars - placed ? [n] : [];
    });
    return {
      size, stars, crosses, mistakes, regions, cells, ruled, wrong, over: many, short, slips,
      back: board.past.length > 0, answer: over ? board.answer : null,
    };
  },
  progress(board) {
    return { done: starsOf(board.cells).length - faults(board).wrong.length, of: board.size * board.stars };
  },

  /** Reasons as a player does. For a hint, `why` says what there was to see. */
  next(sheet: Sheet, _ask: BotAsk<typeof options, Action>): Action | null {
    const { size, stars, regions, cells } = sheet;
    const shape = shapeFor(sheet);
    const answer = answers(size, stars, regions, 1)[0]!;
    const slip = cells.findIndex((mark, at) => mark === STAR && !answer.includes(at));
    const slips = slip >= 0 ? [slip] : answer.filter((at) => cells[at] === OUT);
    if (slips.length) return { do: 'mark', cells: slips, as: OPEN, why: { rule: 'wrong', areas: [] } };
    if (sheet.crosses === 'hand') {
      const bare = ruledOut(shape, cells).filter((at) => cells[at] === OPEN);
      if (bare.length) return { do: 'mark', cells: bare, as: OUT, why: { rule: 'rest', areas: [] } };
    }
    const found = step(shape, rest(shape, [...cells]));
    if (!found) {
      const at = answer.find((one) => cells[one] === OPEN);
      return at === undefined ? null : { do: 'mark', cells: [at], as: STAR, why: { rule: 'answer', areas: [] } };
    }
    // Stars go down one by one.
    return { do: 'mark', cells: found.as === STAR ? found.cells.slice(0, 1) : found.cells, as: found.as, why: { rule: found.rule, areas: found.areas } };
  },

  say({ size }, action) {
    if (action.do === 'back') return 'took one back';
    if (action.do === 'clear') return 'cleared the board';
    const at = action.cells[0]!;
    return action.as === STAR ? `star at row ${div(at, size) + 1}, column ${(at % size) + 1}` : '';
  },
  /** Some stars jump out and some take a while: by what there is to see, and never the same for two at one table. */
  pace(board, level, seat = 0) {
    const shape = shapeFor(board);
    const found = step(shape, rest(shape, [...board.cells]));
    const seconds = [26, 12, 5][level - 1]!;
    const percent = [60, 100, 170, 240][(found?.hard ?? 1) - 1]!;
    const seen = board.cells.filter(Boolean).length * 37 + seat * 23;
    return div(seconds * percent * (70 + (seen % 61)), 10);
  },
  // The board takes back by itself: in a race too, and a mistake still counts.
  undo: false,
  daily: { best: 'fastest' },
};

const plain = puzzleGame(starBattle);
export const game = defineGame({
  ...plain,
  /** Once all but one are out, that one has won: there is nobody left to race. */
  over(state) {
    const { seats, shared, out } = state;
    const left = Array.from({ length: seats }, (_, seat) => seat).filter((seat) => !out.includes(seat));
    return plain.over(state) ?? (!shared && left.length === 1 ? { winners: left, reason: 'Nobody else is left' } : null);
  },
});
