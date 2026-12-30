// Sliding block puzzles: pieces packed in a yard, one of them to be brought
// out. Nothing is lifted and nothing turns. In the harbour a piece keeps to its
// own line; in the block puzzles it slides any way there is room.
import { choice, defineGame, div, puzzleGame, refuse, type BotAsk, type PlayCtx, type Puzzle, type Values } from '../../kit/rules/index.ts';
import { GREAT, LEVELS } from './levels.ts';
import { reach, read, solve, type Step, type Yard } from './yard.ts';

const NUMBERS = LEVELS.harbour.easy.length;
const options = {
  kind: choice('Puzzle', [['harbour', 'Harbour'], ['block', 'Big block']], 'harbour', 'Harbour: long pieces keep to their own line. Big block: they slide any way there is room.'),
  level: choice('Level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['great', 'The Great Klotski'], ['day', 'Today’s']], 'easy', 'Today’s gets harder from Monday to Sunday.'),
  number: choice('Number', [[0, 'Any'], ...Array.from({ length: NUMBERS }, (_, n) => [n + 1, String(n + 1)] as const)], 0, 'They get harder from the first to the last.'),
};
type O = Values<typeof options>;

/** Enough for the hardest level many times over. Without an end, pieces could go round for ever. */
export const LIMIT = 2000;
const DAY = 86_400_000;

export interface Board {
  yard: Yard;
  /** Where each piece is: the cell of its top left corner. */
  at: number[];
  start: number[];
  /** Easy 3, or The Great Klotski. */
  name: string;
  /** The fewest moves it can be done in. */
  least: number;
  /** For each move, the piece and where it was before: a piece moved on, or back, is the same move. */
  trail: [piece: number, from: number][];
  /** Everything done, however it was counted. */
  slides: number;
}
/** Slide a piece to any place it can reach without lifting it, or put them all back. A hint also says how many moves are left, itself among them. */
export type Move = (Step & { left?: number }) | { again: true };
/** What a player sees: all of it, and how many moves instead of which. */
export interface Seen extends Omit<Board, 'trail' | 'slides' | 'start'> {
  moves: number;
  /** Slides left before the yard closes. */
  rest: number;
}

const NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const WEEK = ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'] as const;

/** The level the options ask for. */
function pick({ kind, level, number }: O, ctx: PlayCtx, any: () => number): { name: string; least: number; text: string } {
  if (level === 'great') return { name: 'The Great Klotski', least: GREAT[0], text: GREAT[1] };
  if (level === 'day') {
    const day = div(ctx.now, DAY);
    // Day 0 was a Thursday.
    const weekday = (day + 3) % 7;
    const grade = WEEK[weekday]!;
    const at = WEEK.indexOf(grade);
    const days = WEEK.lastIndexOf(grade) - at + 1;
    const [least, text] = LEVELS[kind][grade][(div(day + 3, 7) * days + weekday - at) % NUMBERS]!;
    return { name: `Today’s, ${NAMES[grade].toLowerCase()}`, least, text };
  }
  const n = number ? number - 1 : any();
  const [least, text] = LEVELS[kind][level][n]!;
  return { name: `${NAMES[level]} ${n + 1}`, least, text };
}

const isOut = ({ yard, at }: Board) => at[0] === yard.gate;

const sliding: Puzzle<typeof options, Board, Move, Seen> = {
  options,
  check: ({ kind, level, number }) =>
    level === 'great' && kind === 'harbour' ? 'The Great Klotski is a big block puzzle.'
    : (level === 'great' || level === 'day') && number > 0 ? 'Only easy, medium and hard have numbers.'
    : null,

  make(asked, rng, ctx) {
    const { name, least, text } = pick(asked, ctx, () => rng.below(NUMBERS));
    const { yard, at } = read(text, asked.kind === 'harbour');
    return { yard, at, start: [...at], name, least, trail: [], slides: 0 };
  },
  act(board, move, ctx) {
    if ('again' in move) {
      if (move.again !== true || !board.trail.length) return refuse('again', 'Everything is where it began.');
      board.at = [...board.start];
      board.trail = [];
      board.slides++;
      return ctx.note('begin');
    }
    const { piece, to } = move;
    const from = Number.isInteger(piece) ? board.at[piece] : undefined;
    if (from === undefined || !reach(board.yard, board.at, piece).includes(to)) return refuse('way', 'It cannot slide there.');
    const last = board.trail.at(-1);
    if (last?.[0] !== piece) board.trail.push([piece, from]);
    else if (last[1] === to) board.trail.pop();
    board.at[piece] = to;
    board.slides++;
    ctx.note('slide', { piece, was: from, now: to });
    if (isOut(board)) ctx.note('score');
  },
  actions(board) {
    const slides = board.at.flatMap((_, piece) => reach(board.yard, board.at, piece).map((to): Move => ({ piece, to })));
    return board.trail.length ? [...slides, { again: true }] : slides;
  },
  state: (board) => (isOut(board) ? 'solved' : board.slides >= LIMIT ? 'stuck' : null),
  stuck: `Still inside after ${LIMIT} slides`,
  view: ({ yard, at, name, least, trail, slides }) => ({ yard, at, name, least, moves: trail.length, rest: LIMIT - slides }),
  progress: (board) => ({ done: Number(isOut(board)), of: 1 }),
  score: (board) => board.trail.length,
  lower: true,

  next({ yard, at }: Seen, { level, rng }: BotAsk<typeof options, Move>): Move | null {
    // The easy ones push something about now and then, to see what it does.
    if (rng.chance([5, 2, 0][level - 1]!, 10)) {
      const piece = rng.pick(at.flatMap((_, n) => (reach(yard, at, n).length ? [n] : [])));
      return { piece, to: rng.pick(reach(yard, at, piece)) };
    }
    const way = solve(yard, at);
    return way?.length ? { ...way[0]!, left: way.length } : null;
  },
  /** A long look first, longer the harder it is. Then a move now and then, and some take more thought. */
  pace({ least, slides }, level) {
    const each = [4600, 3300, 2300][level - 1]!;
    return slides ? div(each * (60 + ((slides * 37) % 81)), 100) : each * 2 + least * 250;
  },
  say(before, move) {
    if ('again' in move) return 'from the start';
    const { yard, at } = before;
    const [w, h] = yard.sizes[move.piece]!;
    const from = at[move.piece]!;
    const across = (move.to % yard.cols) - (from % yard.cols), down = div(move.to, yard.cols) - div(from, yard.cols);
    const way = [across && `${across < 0 ? 'left' : 'right'} ${Math.abs(across)}`, down && `${down < 0 ? 'up' : 'down'} ${Math.abs(down)}`].filter(Boolean).join(', ');
    return `${w} × ${h} ${way}`;
  },
  daily: { options: { level: 'day' }, best: 'lowest' },
};

const base = puzzleGame(sliding);
export const game = defineGame({
  ...base,
  over(state) {
    // The first one out wins a race, however many moves it took.
    if (!state.shared) {
      const first = state.done[0];
      if (first !== undefined) return { winners: [first], reason: `First out, with ${state.boards[first]!.trail.length} moves` };
      return state.out.length >= state.seats ? { winners: [], reason: sliding.stuck! } : null;
    }
    const over = base.over(state);
    // Only a way out has a number of moves worth keeping.
    if (!over?.winners.length) return over && { winners: [], reason: over.reason };
    const { trail, least } = state.boards[0]!;
    const more = trail.length - least;
    return { ...over, reason: `${trail.length} moves (${more > 0 ? `${more} over the fewest` : 'the fewest there are'})` };
  },
});
