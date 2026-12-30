// Same Colours: take groups of one colour, and the rest falls together. The
// board is a list of cells, row by row; every piece keeps its number as it
// falls, so that the page can show it fall.
import { choice, defineGame, div, puzzleGame, refuse, rngOver, seeded, type BotAsk, type Puzzle, type Refusal, type Rng, type RngState, type Values } from '../../kit/rules/index.ts';
import { beside, BONUS, groupAt, sizeOf, worthOf, type Scoring, type Size } from './groups.ts';

const options = {
  size: choice<Size>('Board', [['10x10', '10 × 10'], ['8x12', '8 × 12'], ['15x10', '15 × 10']], '10x10', 'Across and down. 8 × 12 fits a phone, 15 × 10 a wide screen.'),
  colours: choice('Colours', [[3, 'Three'], [4, 'Four'], [5, 'Five']], 4, 'Fewer colours make bigger groups.'),
  falls: choice<Falls>('Pieces fall', [['down', 'Down'], ['middle', 'To the middle']], 'down', 'Down, and empty columns close to the left. Or from all sides to the middle.'),
  scoring: choice<Scoring>('A group of n scores', [['square', '(n − 2)²'], ['times', 'n × (n − 1)']], 'square', 'Seven at once: 25, or 42.'),
  refill: choice('Refill', [[0, 'Off'], [10, '10 moves'], [20, '20 moves'], [40, '40 moves']], 0, 'New pieces fill every gap, and you have so many moves.'),
};
type O = Values<typeof options>;
type Falls = 'down' | 'middle';

/** The board as everyone may see it. */
export interface Sheet {
  size: Size;
  colours: number;
  falls: Falls;
  scoring: Scoring;
  /** Moves in all when the board refills, or 0. */
  refill: number;
  /** The colour in each cell, from 1; 0 is empty. */
  cells: number[];
  /** Which piece is in each cell; 0 is none. */
  ids: number[];
  score: number;
  /** Groups taken so far. */
  taken: number;
  /** The last group: where it was tapped, how many went, and what they gave. */
  last: { at: number; count: number; worth: number } | null;
}
interface Board extends Sheet {
  /** The number the next new piece gets. */
  next: number;
  /** What comes next into each lane. A stream for each: in a race the same pieces come, whatever order the lanes are played in. */
  coming: RngState[];
}
/** Any cell of the group. */
export interface Move {
  at: number;
}

// ---------- how pieces lie and fall ----------

interface Shape {
  cols: number;
  near: number[][];
  /** The cells that pieces fall along, each from where they come to rest outwards. */
  lanes: number[][];
  /** The columns in the order they close up, each list on its own. */
  runs: number[][];
}
const upTo = (n: number) => Array.from({ length: n }, (_, k) => k);

function build(size: Size, falls: Falls): Shape {
  const { cols, rows } = sizeOf(size);
  const down = (from: number, to: number) => upTo(cols).map((col) => upTo(to - from).map((k) => (to - 1 - k) * cols + col));
  const up = (from: number) => upTo(cols).map((col) => upTo(rows - from).map((k) => (from + k) * cols + col));
  const half = rows >> 1;
  // Of an odd number of columns, the one in the middle belongs to the left.
  const left = (cols + 1) >> 1;
  return {
    cols,
    near: beside(size),
    lanes: falls === 'down' ? down(0, rows) : [...down(0, half), ...up(half)],
    runs: falls === 'down' ? [upTo(cols)] : [upTo(left).reverse(), upTo(cols - left).map((k) => left + k)],
  };
}
const shapes = new Map<string, Shape>();
function shapeOf({ size, falls }: { size: Size; falls: Falls }): Shape {
  const name = `${size} ${falls}`;
  let shape = shapes.get(name);
  if (!shape) shapes.set(name, (shape = build(size, falls)));
  return shape;
}

/** Every group of two or more. The first cell of each is its lowest number. */
function groupsIn(shape: Shape, cells: number[]): number[][] {
  const seen = new Uint8Array(cells.length);
  const groups: number[][] = [];
  for (let at = 0; at < cells.length; at++) {
    const colour = cells[at]!;
    if (!colour || seen[at]) continue;
    seen[at] = 1;
    const group = [at];
    for (let k = 0; k < group.length; k++) {
      for (const next of shape.near[group[k]!]!) {
        if (seen[next] || cells[next] !== colour) continue;
        seen[next] = 1;
        group.push(next);
      }
    }
    if (group.length > 1) groups.push(group);
  }
  return groups;
}

/** Everything falls along its lane. */
function fall(shape: Shape, lists: number[][]): void {
  const [cells] = lists as [number[]];
  for (const lane of shape.lanes) {
    let to = 0;
    for (const at of lane) {
      if (!cells[at]) continue;
      const rest = lane[to++]!;
      if (rest === at) continue;
      for (const list of lists) {
        list[rest] = list[at]!;
        list[at] = 0;
      }
    }
  }
}
/** Columns with nothing left in them close up. */
function close(shape: Shape, lists: number[][]): void {
  const [cells] = lists as [number[]];
  const { cols } = shape;
  for (const run of shape.runs) {
    let to = 0;
    for (const col of run) {
      let empty = true;
      for (let at = col; at < cells.length && empty; at += cols) empty = !cells[at];
      if (empty) continue;
      const rest = run[to++]!;
      if (rest === col) continue;
      for (const list of lists) {
        for (let at = 0; at < cells.length; at += cols) {
          list[at + rest] = list[at + col]!;
          list[at + col] = 0;
        }
      }
    }
  }
}

const count = (cells: number[]): number => cells.reduce((n, cell) => n + (cell ? 1 : 0), 0);

// ---------- the computer player ----------

/** The colour there is most of: kept for last, it grows into one great group. */
function commonest(cells: number[]): number {
  const many = [0, 0, 0, 0, 0, 0];
  for (const cell of cells) many[cell]!++;
  let best = 1;
  for (let colour = 2; colour < many.length; colour++) if (many[colour]! > many[best]!) best = colour;
  return best;
}
/** After a group is taken. What a refill brings is not known: any colours will do to think ahead with. */
function without(shape: Shape, cells: number[], group: number[], { refill, colours }: Sheet, rng: Rng): number[] {
  const after = [...cells];
  for (const at of group) after[at] = 0;
  fall(shape, [after]);
  if (!refill) close(shape, [after]);
  else for (let at = 0; at < after.length; at++) after[at] ||= 1 + rng.below(colours);
  return after;
}
const largest = (groups: number[][]): number[] => groups.reduce((best, one) => (one.length > best.length ? one : best));
/** Plays on by a simple rule, for so many moves at most, and gives the points of it. */
function playOut(shape: Shape, sheet: Sheet, start: number[], moves: number, rng: Rng): { points: number; steps: number } {
  const { scoring, refill } = sheet;
  let cells = start;
  let points = 0;
  let steps = 0;
  const saved = commonest(cells);
  for (; steps < moves; steps++) {
    const groups = groupsIn(shape, cells);
    if (!groups.length) break;
    const others = groups.filter((group) => cells[group[0]!] !== saved);
    const some = others.length ? others : groups;
    // With a refill no group needs to be cleared away, so the larger ones come first, and the last move is for what was saved.
    const group = !refill ? rng.pick(some) : steps === moves - 1 ? largest(groups) : largest([0, 1, 2, 3].map(() => rng.pick(some)));
    points += worthOf(scoring, group.length);
    cells = without(shape, cells, group, sheet, rng);
  }
  return { points: points + (!refill && !cells.some(Boolean) ? BONUS : 0), steps };
}

function choose(sheet: Sheet, level: number, rng: Rng): Move | null {
  const shape = shapeOf(sheet);
  const { cells, scoring, refill, taken } = sheet;
  const groups = groupsIn(shape, cells);
  if (groups.length < 2 || level === 1) return groups.length ? { at: rng.pick(groups)[0]! } : null;
  const saved = commonest(cells);
  const left = refill ? refill - taken - 1 : cells.length;
  if (level === 2) {
    // One move ahead: its points, and those of the largest group it leaves.
    const rate = (group: number[]) => {
      const next = left ? groupsIn(shape, without(shape, cells, group, sheet, rng)) : [];
      return worthOf(scoring, group.length) + Math.max(0, ...next.map((one) => worthOf(scoring, one.length))) - (cells[group[0]!] === saved && left > 1 ? 40 : 0);
    };
    const rated = groups.map((group) => ({ at: group[0]!, rate: rate(group) + rng.below(6) }));
    return { at: rated.reduce((best, one) => (one.rate > best.rate ? one : best)).at };
  }
  const tries = groups.map((group) => ({ group, sum: 0, best: 0, times: 0 }));
  // Cells to look at: a larger board gets fewer games, and takes as long. With a refill
  // whatever is far ahead is only chance, so it looks at the next few moves many times.
  let work = refill ? 900_000 : 1_400_000;
  const ahead = refill ? Math.min(left, 6) : left;
  while (work > 0) {
    for (const one of tries) {
      const played = playOut(shape, sheet, without(shape, cells, one.group, sheet, rng), ahead, rng);
      const points = worthOf(scoring, one.group.length) + played.points;
      one.sum += points;
      one.best = Math.max(one.best, points);
      one.times++;
      work -= (played.steps + 1) * cells.length;
    }
    // The worse half has had its chance: the rest get a closer look.
    if (tries.length > 4 && tries[0]!.times % 3 === 0) {
      tries.sort((a, b) => b.sum * a.times - a.sum * b.times);
      tries.length = (tries.length + 1) >> 1;
    }
  }
  // The best game can be played again, unless it was lucky with new pieces.
  const value = ({ sum, best, times }: (typeof tries)[number]) => div(sum, times) + (refill ? 0 : best);
  return { at: tries.reduce((best, one) => (value(one) > value(best) ? one : best)).group[0]! };
}

// ---------- the puzzle ----------

const spent = ({ refill, taken }: Board): boolean => refill > 0 && taken >= refill;
const legal = (board: Board): Move[] => (spent(board) ? [] : groupsIn(shapeOf(board), board.cells).map(([at]) => ({ at: at! })));
const cleared = (board: Board): boolean => !board.cells.some(Boolean);

const puzzle: Puzzle<typeof options, Board, Move, Sheet> = {
  options,
  make({ size, colours, falls, scoring, refill }: O, rng) {
    const { cols, rows } = sizeOf(size);
    const shape = shapeOf({ size, falls });
    let cells: number[];
    do cells = upTo(cols * rows).map(() => 1 + rng.below(colours));
    while (!groupsIn(shape, cells).length);
    return {
      size, colours, falls, scoring, refill, cells, ids: cells.map((_, at) => at + 1), score: 0, taken: 0, last: null, next: cells.length + 1,
      coming: refill ? shape.lanes.map(() => seeded(rng.next(), rng.next(), rng.next(), rng.next())) : [],
    };
  },
  act(board, { at }, ctx): void | Refusal {
    const { cells, ids, scoring, refill } = board;
    if (!Number.isInteger(at) || at < 0 || at >= cells.length) return refuse('cell', 'There is no such place.');
    if (spent(board)) return refuse('moves', 'All your moves are played.');
    const group = groupAt(board, at);
    if (!group.length) return refuse('alone', cells[at] ? 'It needs a neighbour of its own colour.' : 'Nothing is left there.');
    const shape = shapeOf(board);
    const worth = worthOf(scoring, group.length);
    for (const cell of group) cells[cell] = ids[cell] = 0;
    fall(shape, [cells, ids]);
    if (refill) {
      for (const [n, lane] of shape.lanes.entries()) {
        const rng = rngOver(board.coming[n]!);
        for (const cell of lane) {
          if (cells[cell]) continue;
          cells[cell] = 1 + rng.below(board.colours);
          ids[cell] = board.next++;
        }
      }
    } else close(shape, [cells, ids]);
    board.score += worth;
    board.taken++;
    board.last = { at, count: group.length, worth };
    // One sound for each piece, up to a handful.
    for (let k = 0; k < Math.min(5, group.length); k++) ctx.note('pop');
    if (cleared(board)) {
      board.score += BONUS;
      ctx.note('chime');
    }
  },
  actions: legal,
  state: (board) => (cleared(board) ? 'solved' : !legal(board).length ? 'stuck' : null),
  view: ({ next: _next, coming: _coming, ...sheet }) => sheet,
  progress: ({ refill, taken, cells }) => (refill ? { done: taken, of: refill } : { done: cells.length - count(cells), of: cells.length }),
  score: (board) => board.score,
  next: (sheet: Sheet, { level, rng }: BotAsk<typeof options, Move>) => choose(sheet, level, rng),
  say(before, { at }) {
    const n = groupAt(before, at).length;
    return `${n} for ${worthOf(before.scoring, n)}`;
  },
  daily: { best: 'highest' },
};

const base = puzzleGame(puzzle);
export const game = defineGame({
  ...base,
  play(state, seat, move, ctx) {
    const said = base.play(state, seat, move, ctx);
    // New pieces have been seen. To use the table's chance tells it so, and it lets nobody take that back in a race.
    if (!said && state.boards[0]!.refill) ctx.rng.next();
    return said;
  },
  over(state) {
    const result = base.over(state);
    if (!result || !state.shared) return result;
    // The points are what counts: whoever plays to the end has a result.
    const board = state.boards[0]!;
    const left = count(board.cells);
    return { ...result, winners: upTo(state.seats), reason: !left ? 'Board cleared' : spent(board) ? `All ${board.refill} moves played` : `${left} ${left === 1 ? 'piece' : 'pieces'} left, finished` };
  },
  pace(state, seat, level) {
    // Nobody likes to wait for the last one.
    if (state.done.length + state.out.length) return 450;
    return [3300, 2700, 2100][level - 1]! + ((state.boards[state.shared ? 0 : seat]!.taken * 379) % 900);
  },
});
