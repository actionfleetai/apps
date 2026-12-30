// Nonogram: the numbers beside a line are the lengths of its runs of filled
// cells, in their order, with a gap of one or more between them. Every puzzle has one
// answer and gives way line by line, without a guess.
import { choice, copy, defineGame, div, flag, puzzleGame, refuse, type Puzzle, type Refusal } from '../../kit/rules/index.ts';
import { remember } from '../../kit/engines/grids/rules.ts';
import { cellsOf, CROSSED, FILLED, lookAt, OPEN, runsIn, runsOf, solve, type Clues, type Mark } from './logic.ts';
import { drawn, islands, isFilled, type Made, type Size } from './make.ts';

const options = {
  size: choice('Size', [[5, '5 × 5'], [10, '10 × 10'], [15, '15 × 15'], [20, '20 × 20']], 10),
  kind: choice('Shows', [['picture', 'A picture'], ['random', 'Islands']], 'picture', 'Pictures are drawn by hand. Islands are made at random, so there is always a new one.'),
  mistakes: choice('Mistakes', [['free', 'Not told'], ['hearts', 'Three hearts']], 'free', 'With hearts you hear at once, and the third mistake ends the game.'),
  tidy: flag('Crosses by themselves', true, 'A line whose numbers are all in gets crosses on the rest.'),
};
const HEARTS = 3;

/** As it is shown: a cross that came by itself is no mark of the player's. */
export const TIDIED = 3;

export interface Board extends Made {
  size: number;
  hearts: boolean;
  tidy: boolean;
  cells: number[];
  /** The cells of the mistakes made, in a game with hearts. */
  slips: number[];
  /** For taking back: cell and mark before each stroke, two by two. */
  past: number[][];
}
export type Stroke = {
  do: 'paint';
  /** Cells of one row or column. */
  cells: number[];
  mark: Mark;
  /** Comes with a hint: what there was to see, and in which line (the rows, then the columns). */
  why?: { kind: 'wrong' | 'none' | 'rest' | 'one' | 'fill' | 'cross'; line: number };
};
export type Action = Stroke | { do: 'back' };

export interface Sheet {
  size: number;
  clues: Clues;
  /** 0 open, 1 filled, 2 crossed, 3 crossed by itself. */
  cells: number[];
  /** For each line, the rows and then the columns: which of its numbers surely stand. */
  done: boolean[][];
  /** Lines whose numbers no longer fit what is on the board. */
  bad: number[];
  hearts: boolean;
  slips: number[];
  /** There is something to take back. */
  back: boolean;
  /** What it was, once it is over for everyone: a letter of colours.ts for each cell. */
  picture: { name: string; colours: string } | null;
}

const lines = (size: number): number[] => Array.from({ length: size * 2 }, (_, line) => line);
/** Whether the filled cells of a line are just what its numbers say. In the right place or not: the player sees no more either. */
const finished = ({ size, clues, cells }: Pick<Board, 'size' | 'clues' | 'cells'>, line: number): boolean => {
  const runs = runsIn(clues, line);
  const now = runsOf(cellsOf(size, line).map((at) => cells[at] === FILLED));
  return now.length === runs.length && now.every((run, k) => run === runs[k]);
};
function shown(board: Board): number[] {
  const cells = [...board.cells];
  if (board.tidy) for (const line of lines(board.size)) if (finished(board, line)) for (const at of cellsOf(board.size, line)) if (!cells[at]) cells[at] = TIDIED;
  return cells;
}
const asMarks = (cells: number[]): number[] => cells.map((mark) => (mark === TIDIED ? CROSSED : mark));
const how = ({ cells, art, slips }: Board): 'solved' | 'stuck' | null =>
  slips.length >= HEARTS ? 'stuck' : cells.every((mark, at) => (mark === FILLED) === isFilled(art[at]!)) ? 'solved' : null;

function paint(board: Board, { cells: asked, mark }: Stroke): Refusal | { cells: number[]; slip: number } {
  const { size, cells, hearts, art } = board;
  if (!Array.isArray(asked) || !asked.length || asked.length > size || new Set(asked).size !== asked.length || !asked.every((at) => Number.isInteger(at) && at >= 0 && at < cells.length)) return refuse('cells', 'There are no such cells.');
  if (new Set(asked.map((at) => div(at, size))).size > 1 && new Set(asked.map((at) => at % size)).size > 1) return refuse('line', 'A stroke stays in one row or column.');
  if (mark !== OPEN && mark !== FILLED && mark !== CROSSED) return refuse('mark', 'Fill cells, cross them or clear them.');
  const now = shown(board);
  if (hearts) {
    if (mark === OPEN) return refuse('right', 'With hearts, what is marked is right: it stays.');
    const free = asked.filter((at) => now[at] === OPEN);
    if (!free.length) return refuse('same', 'Those cells are known already.');
    // The stroke ends at the first mistake, so that one slip of the finger costs one heart.
    const slip = free.findIndex((at) => isFilled(art[at]!) !== (mark === FILLED));
    const done = slip < 0 ? free : free.slice(0, slip + 1);
    for (const at of done) cells[at] = isFilled(art[at]!) ? FILLED : CROSSED;
    if (slip >= 0) board.slips.push(free[slip]!);
    return { cells: done, slip: slip < 0 ? -1 : free[slip]! };
  }
  const change = asked.filter((at) => now[at] !== mark && now[at] !== TIDIED);
  if (!change.length) return refuse('same', 'Nothing changes there.');
  remember(board.past, change.flatMap((at) => [at, cells[at]!]));
  for (const at of change) cells[at] = mark;
  return { cells: change, slip: -1 };
}

const puzzle: Puzzle<typeof options, Board, Action, Sheet> = {
  options,
  check: ({ size, kind }) => (size === 20 && kind === 'picture' ? 'Pictures go up to 15 × 15. For 20 × 20, choose Islands.' : null),

  make({ size, kind, mistakes, tidy }, rng) {
    const made = kind === 'random' ? islands(size as Size, rng) : drawn(size as 5 | 10 | 15, rng);
    return { ...made, size, hearts: mistakes === 'hearts', tidy, cells: Array(size * size).fill(OPEN), slips: [], past: [] };
  },

  act(board, action, ctx): void | Refusal {
    if (action.do === 'back') {
      const last = board.past.pop();
      if (!last) return refuse('back', 'There is nothing to take back.');
      for (let k = 0; k < last.length; k += 2) board.cells[last[k]!] = last[k + 1]!;
      return ctx.note('undo');
    }
    if (action.do !== 'paint') return refuse('action', 'That is not something to do here.');
    const before = lines(board.size).filter((line) => finished(board, line));
    const said = paint(board, action);
    if ('refuse' in said) return said;
    const { cells, slip } = said;
    if (slip >= 0) ctx.note('wrong', { at: slip });
    else ctx.note(action.mark === FILLED ? 'place' : action.mark === CROSSED ? 'mark' : 'fade', { cells });
    const now = lines(board.size).filter((line) => !before.includes(line) && finished(board, line));
    if (now.length) ctx.note('score', { lines: now });
  },
  // Any stretch of any line: far too many to list.
  actions: () => null,
  state: how,
  stuck: 'Out of hearts',

  view(board, over) {
    const { size, clues, hearts, slips, past, name, art } = board;
    const cells = shown(board);
    const seen = lines(size).map((line) => lookAt(clues, asMarks(cells), line));
    return {
      size, clues, cells, hearts, slips, back: past.length > 0,
      done: seen.map((line, n) => line?.done ?? runsIn(clues, n).map(() => false)),
      bad: seen.flatMap((line, n) => (line ? [] : [n])),
      picture: over ? { name, colours: art.toLowerCase() } : null,
    };
  },
  progress: (board) => ({ done: lines(board.size).filter((line) => finished(board, line)).length, of: board.size * 2 }),

  /** One stroke that one line gives away by itself, a mistake first. */
  next({ size, clues, cells }, { level, rng }): Stroke | null {
    const answer = solve(clues)!;
    const slip = cells.findIndex((mark, at) => mark !== OPEN && mark !== TIDIED && mark !== answer[at]);
    if (slip >= 0) return { do: 'paint', cells: [slip], mark: OPEN, why: { kind: 'wrong', line: div(slip, size) } };
    const marks = asMarks(cells);
    let best: Stroke | null = null;
    let most = 0;
    for (const line of rng.shuffle(lines(size))) {
      const seen = lookAt(clues, marks, line)!;
      const row = cellsOf(size, line);
      const fresh = row.map((at, k) => (marks[at] ? OPEN : (seen.filled >> k) & 1 ? FILLED : (seen.crossed >> k) & 1 ? CROSSED : OPEN));
      if (!fresh.some(Boolean)) continue;
      // The longest stretch of one mark, and filled cells before crosses.
      const stretch = (mark: Mark) => row.reduce<number[][]>((all, at, k) => (fresh[k] !== mark ? [...all, []] : [...all.slice(0, -1), [...all.at(-1)!, at]]), [[]]).sort((a, b) => b.length - a.length)[0]!;
      const mark = fresh.includes(FILLED) ? FILLED : CROSSED;
      const stroke = stretch(mark);
      const worth = stroke.length + (mark === FILLED ? size : 0);
      // An easy one takes the first line that gives something; a hard one looks for the best.
      if (worth <= most) continue;
      most = level === 1 ? Infinity : worth;
      const whole = row.every((at, k) => marks[at] || fresh[k]);
      const kind = !runsIn(clues, line).length ? 'none' : mark === CROSSED && finished({ size, clues, cells }, line) ? 'rest' : whole ? 'one' : mark === FILLED ? 'fill' : 'cross';
      best = { do: 'paint', cells: stroke, mark, why: { kind, line } };
    }
    return best;
  },
  /** Longer lines take longer to read, and no two strokes or players take quite the same. */
  pace: ({ size, cells }, level, seat = 0) => div([9000, 7500, 3300][level - 1]! * (70 + size * 3) * (70 + ((cells.filter(Boolean).length * 37 + seat * 23) % 61)), 10_000),

  say(before, action) {
    if (action.do === 'back') return 'took one back';
    const { size } = before;
    const [first, last] = [action.cells[0]!, action.cells.at(-1)!];
    const where = div(first, size) === div(last, size) ? `row ${div(first, size) + 1}` : `column ${(first % size) + 1}`;
    // A stroke may meet cells that are known already, or end at a mistake.
    const said = paint(copy(before), action);
    if ('refuse' in said) return '';
    const right = said.cells.length - (said.slip < 0 ? 0 : 1);
    const marked = `${right} ${action.mark === FILLED ? 'filled' : action.mark === CROSSED ? 'crossed' : 'cleared'}`;
    return `${where}: ${said.slip < 0 ? marked : right ? `${marked}, then a mistake` : 'a mistake'}`;
  },
  // The board takes back by itself: in a race too.
  undo: false,
  daily: { options: { size: 10 }, best: 'fastest' },
  lastWins: true,
  // Only what the picture is can be hidden: which cells are filled follows from the numbers.
  redeal: (board) => ({ ...board, name: 'Another', art: [...board.art].map((letter) => (isFilled(letter) ? 'k' : 'W')).join('') }),
};

export const game = defineGame(puzzleGame(puzzle));
