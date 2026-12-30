// Pipes: turn the pieces until water from the source reaches every one of them.
// The reasoning, and the making of puzzles, is in logic.ts; here is what a
// player may do.
import { choice, defineGame, div, flag, puzzleGame, refuse, type BotAsk, type Boards, type Puzzle, type Refusal, type Result, type Values } from '../../kit/rules/index.ts';
import { armsOf, besides, flow, make, solve, turned, turnsTo } from './logic.ts';

const options = {
  size: choice('Board', [['5x5', '5 × 5'], ['7x7', '7 × 7'], ['7x10', '7 × 10'], ['9x9', '9 × 9'], ['9x12', '9 × 12']], '7x7'),
  wrap: flag('Wrap round', false, 'Pipes that leave on one side come back on the other.'),
  fixed: choice('Fixed pieces', [['none', 'None'], ['few', 'A few'], ['many', 'Many']], 'none', 'They are bolted down, and right as they are.'),
  spare: choice('Turns', [['any', 'No limit'], ['some', 'Some to spare'], ['none', 'None to spare']], 'any', 'Without a turn to spare, every one has to be right.'),
  goal: choice('Race for', [['time', 'Time'], ['turns', 'Fewest turns']], 'time', 'Who wins when each has their own board: the first to finish, or the most careful.'),
};
type O = Values<typeof options>;

/** Cells count row by row. */
export interface Board {
  cols: number;
  rows: number;
  wrap: boolean;
  source: number;
  /** The arms of each piece as it lies: up 1, right 2, down 4, left 8. */
  pieces: number[];
  fixed: boolean[];
  locked: boolean[];
  /** Quarter turns made, and the most there may be, or 0 for no limit. */
  turns: number;
  limit: number;
  /** Quarter turns it takes without a wrong one. */
  least: number;
  goal: 'time' | 'turns';
}
/** The board without `least`, until it is over. */
export type Sheet = Omit<Board, 'least'> & { least: number | null };
export type Action =
  /** A quarter turn to the right, or up to three at once. `lock` is for who knows that it is right then: it locks the piece, and turns one that was locked wrong. */
  | { do: 'turn'; at: number; by?: number; lock?: boolean }
  /** Locks a piece, or unlocks it. */
  | { do: 'lock'; at: number };

const wet = ({ pieces, source, ...shape }: Board): number => flow(pieces, besides(shape), source).filter((far) => far >= 0).length;
// Every arm is needed to join them all, so with water in every piece no end is loose.
const how = (board: Board): 'solved' | 'stuck' | null => (wet(board) === board.pieces.length ? 'solved' : board.limit && board.turns >= board.limit ? 'stuck' : null);

const pipes: Puzzle<typeof options, Board, Action, Sheet> = {
  options,

  make({ size, wrap, fixed, spare, goal }: O, rng) {
    const [cols, rows] = size.split('x').map(Number) as [number, number];
    const count = cols * rows;
    const source = div(rows, 2) * cols + div(cols, 2);
    const answer = make({ cols, rows, wrap }, source, rng);
    const bolts = fixed === 'none' ? 0 : div(count, fixed === 'few' ? 10 : 4);
    const board: Board = {
      cols, rows, wrap, source, pieces: [], fixed: [], locked: answer.map(() => false), turns: 0, limit: 0, least: 0, goal: goal as Board['goal'],
    };
    // Chance may leave much of it joined already: that would be a dull beginning.
    // New bolts each time, since those alone can join too many pieces to the source.
    do {
      const bolted = rng.shuffle(answer.flatMap((arms, at) => (armsOf(arms) < 4 ? [at] : []))).slice(0, bolts);
      board.fixed = answer.map((_, at) => bolted.includes(at));
      board.pieces = answer.map((arms, at) => (board.fixed[at] ? arms : turned(arms, rng.below(4))));
    } while (wet(board) * 5 > count);
    board.least = board.pieces.reduce((sum, arms, at) => sum + turnsTo(arms, answer[at]!), 0);
    board.limit = spare === 'any' ? 0 : board.least + (spare === 'some' ? 3 + div(board.least, 6) : 0);
    return board;
  },

  act(board, action, ctx): void | Refusal {
    const { at } = action;
    if (!Number.isInteger(at) || at < 0 || at >= board.pieces.length) return refuse('cell', 'There is no such piece.');
    if (board.fixed[at]) return refuse('fixed', 'That piece is bolted down.');
    if (action.do === 'lock') {
      board.locked[at] = !board.locked[at];
      return ctx.note('mark', { at });
    }
    if (action.do !== 'turn') return refuse('action', 'That is not something to do here.');
    const by = action.by ?? 1;
    if (!Number.isInteger(by) || by < 1 || by > 3) return refuse('by', 'A piece turns once, twice or three times.');
    if (board.locked[at] && action.lock !== true) return refuse('locked', 'That piece is locked.');
    if (armsOf(board.pieces[at]!) === 4) return refuse('same', 'That piece is the same all round.');
    if (board.limit && board.turns + by > board.limit) return refuse('limit', 'There are not that many turns left.');
    const before = wet(board);
    board.pieces[at] = turned(board.pieces[at]!, by);
    board.turns += by;
    if (action.lock === true) board.locked[at] = true;
    ctx.note('turn', { at, sure: action.lock === true });
    const now = wet(board);
    if (now === board.pieces.length) ctx.note('splash');
    else if (now > before) ctx.note('pop');
  },
  // Any piece can turn at any time, and that alone never ends.
  actions: () => null,
  state: how,
  stuck: 'Out of turns',

  view: (board) => ({ ...board, least: how(board) ? board.least : null }),
  progress: (board) => ({ done: wet(board), of: board.pieces.length }),

  /** Reasons the whole board out, then sets right one that was locked wrong, or the wrong piece nearest to the source. */
  next(board: Sheet, { level, rng }: BotAsk<typeof options, Action>): Action | null {
    const { pieces, fixed, locked, source, limit, turns } = board;
    const beside = besides(board);
    const { answer } = solve(pieces, beside, fixed);
    const far = flow(answer, beside, source);
    const wrong = pieces.flatMap((arms, at) => (arms === answer[at] ? [] : [at])).sort((a, b) => Number(locked[b]) - Number(locked[a]) || far[a]! - far[b]! || a - b);
    const need = wrong.reduce((sum, at) => sum + turnsTo(pieces[at]!, answer[at]!), 0);
    // Not everyone looks before they turn, unless it could cost them the game: a slip takes up to four turns to put right.
    if (level < 3 && (!limit || limit - turns >= need + 4) && rng.chance(1, level === 1 ? 4 : 12)) {
      const any = rng.below(pieces.length);
      if (!fixed[any] && !locked[any] && armsOf(pieces[any]!) < 4) return { do: 'turn', at: any };
    }
    const at = level === 1 ? wrong[rng.below(Math.min(4, wrong.length))]! : wrong[0]!;
    if (at === undefined) return null;
    const by = turnsTo(pieces[at]!, answer[at]!);
    // On a shared board only a hint, or a player as good as one, leaves locks behind.
    return { do: 'turn', at, by: limit ? Math.min(by, limit - turns) : by, ...((level === 3 || locked[at]) && { lock: true }) };
  },
  /** Some pieces are plain to see and some take a while: never quite the same. */
  pace: ({ turns }, level) => div([5200, 3000, 1500][level - 1]! * (60 + ((turns * 37) % 81)), 100),

  say: ({ cols }, action) => (action.do === 'turn' ? `row ${div(action.at, cols) + 1}, column ${(action.at % cols) + 1}` : ''),
  // A piece turns back by itself, and what was turned stays counted.
  undo: false,
  daily: { options: { goal: 'turns' }, best: 'lowest' },
};

const base = puzzleGame(pipes);
const turnsOf = ({ boards, shared, seats }: Boards<Board>): number[] => Array.from({ length: seats }, (_, seat) => boards[shared ? 0 : seat]!.turns);
const count = (turns: number): string => `${turns} ${turns === 1 ? 'turn' : 'turns'}`;

export const game = defineGame({
  ...base,
  // In a race, what someone turns is their own business.
  play: (state, seat, action, ctx) => base.play(state, seat, action, state.shared ? ctx : { ...ctx, note: (kind, data) => ctx.note(kind, data, [seat]) }),
  say: (before, seat, action) => (before.shared && before.seats > 1 ? base.say(before, seat, action) : ''),
  over(state): Result | null {
    const { done, out, seats, shared, boards } = state;
    const scores = turnsOf(state);
    if (seats === 1) return done.length ? { winners: [0], reason: `Solved with ${count(scores[0]!)}`, scores } : base.over(state);
    if (shared || boards[0]!.goal === 'time') {
      const end = base.over(state);
      // No scores here: turns do not decide, and a list of them would look as if they did.
      return end?.winners.length ? { ...end, reason: `${shared ? 'Solved' : 'Solved first,'} with ${count(scores[end.winners[0]!]!)}` } : end;
    }
    if (done.length + out.length < seats) return null;
    const best = Math.min(...done.map((seat) => scores[seat]!));
    return done.length ? { winners: done.filter((seat) => scores[seat] === best).sort((a, b) => a - b), reason: 'Solved with the fewest turns', scores } : { winners: [], reason: 'Out of turns', scores };
  },
});
