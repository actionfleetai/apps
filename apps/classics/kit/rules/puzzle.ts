// A puzzle for one, played three ways: alone, racing others on the same
// puzzle, or together on one board. A puzzle says how it is made, what a move
// does and when it is solved; `puzzleGame` makes it a game for the table.
import type { Refusal } from '@actionfleet/rules';
import { choice, isRefusal, type Specs, type Values } from './options.ts';
import type { BotAsk, Daily, Game, PlayCtx, Result } from './game.ts';
import { copy } from './game.ts';
import { rngOver, seeded, type Rng, type RngState } from './random.ts';

export interface Puzzle<O extends Specs, B, A, V> {
  options: O;
  check?(options: Values<O>): string | null;
  /** A new puzzle, its answer too if it has one. The same for all who race. */
  make(options: Values<O>, rng: Rng, ctx: PlayCtx): B;
  /** Changes the board, or refuses. `seat` is whoever does it, for a board that remembers: the table always gives it. */
  act(board: B, action: A, ctx: PlayCtx, seat?: number): void | Refusal;
  /** Every action that does something, or null if there are too many to list. */
  actions(board: B): A[] | null;
  /**
   * 'solved'; 'stuck' once it is lost by the rules or given up; null while it is
   * on. Never 'stuck' because `next` finds nothing, or because no move is left
   * where one can be taken back: it is over then, and nobody can.
   */
  state(board: B): 'solved' | 'stuck' | null;
  /** Without the answer, while it is on. `over`: it is for everyone, and a board that was not solved may show it. */
  view(board: B, over?: boolean): V;
  /** How far along it is: `done` of `of`. The others see this in a race. */
  progress(board: B): { done: number; of: number };
  /** Points, for puzzles that count them. More is better, unless `lower`. */
  score?(board: B): number;
  lower?: boolean;
  /**
   * The best score this board can still come to. With it a race for points is
   * over as soon as nobody still at it can do better, and of equals the first
   * has won. Whoever solved it comes before whoever did not.
   */
  best?(board: B): number;
  /** One good action, for a computer player in a race, and for a hint. It sees what a player sees. null: none is found. */
  next(view: V, ask: BotAsk<O, A>): A | null;
  /** How long a computer player takes over one action, in ms. `seat`, so that two do not keep step; `late`: someone has finished, and waits. */
  pace?(board: B, level: number, seat?: number, late?: boolean): number;
  /** For the list of moves. Not asked in a race, where the others would read it. */
  say?(before: B, action: A): string;
  undo?: boolean | ((options: Values<O>) => boolean);
  /** Why it was lost: "Out of guesses". */
  stuck?: string;
  daily?: Daily<O>;
  /** For the tests: the same board to its player, with all that they cannot see dealt again. `board` is a copy. */
  redeal?(board: B, rng: Rng): B;
  /** Most players in a race, and round one board. */
  most?: number;
  /** A race is over once all others are out: whoever is left has won, and need not finish it alone. */
  lastWins?: true;
  /** Leave playing together out, for puzzles that make no sense that way. */
  together?: false;
}

export interface Boards<B> {
  boards: B[];
  /** One board for everyone. */
  shared: boolean;
  seats: number;
  /** Seats that solved it, the first first. */
  done: number[];
  /** Seats that can no longer solve it. */
  out: number[];
  /** In a race: chance for each board by itself, so that who does the same gets the same. */
  luck?: RngState[];
}
export interface PuzzleView<V> {
  /** Your board; when watching, the first. */
  board: V;
  shared: boolean;
  progress: { done: number; of: number; score: number | null }[];
  done: number[];
  out: number[];
}

const WAYS = choice('Play', [['race', 'Race'], ['together', 'Together']], 'race', 'With others: each on their own board, or all on one.');

export function puzzleGame<O extends Specs, B, A, V>(puzzle: Puzzle<O, B, A, V>): Game<O & { way: typeof WAYS }, Boards<B>, A, PuzzleView<V>> {
  type S = Boards<B>;
  const boardOf = (state: S, seat: number | null): B => state.boards[state.shared ? 0 : (seat ?? 0)]!;
  const scoreOf = (board: B) => puzzle.score?.(board) ?? 0;
  const settle = (state: S, seat: number): void => {
    const how = puzzle.state(boardOf(state, seat));
    if (!how) return;
    const who = state.shared ? Array.from({ length: state.seats }, (_, n) => n) : [seat];
    for (const n of who) {
      const list = how === 'solved' ? state.done : state.out;
      if (!state.done.includes(n) && !state.out.includes(n)) list.push(n);
    }
  };
  return {
    options: { ...puzzle.options, way: WAYS },
    ...(puzzle.check && { check: (options) => puzzle.check!(options as Values<O>) }),
    seats: [1, puzzle.most ?? 4],
    setup(options, seats, ctx) {
      const first = puzzle.make(options as Values<O>, ctx.rng, ctx);
      const shared = seats === 1 || (options.way === 'together' && puzzle.together !== false);
      const state: S = { boards: shared ? [first] : Array.from({ length: seats }, () => copy(first)), shared, seats, done: [], out: [] };
      if (!shared) {
        const luck = seeded(ctx.rng.next(), ctx.rng.next(), ctx.rng.next(), ctx.rng.next());
        state.luck = state.boards.map(() => [...luck]);
      }
      return state;
    },
    turn(state) {
      if (this.over(state)) return [];
      return Array.from({ length: state.seats }, (_, n) => n).filter((n) => !state.done.includes(n) && !state.out.includes(n));
    },
    moves: (state, seat) => puzzle.actions(boardOf(state, seat)),
    play(state, seat, action, ctx) {
      // In a race nobody hears what happens on the board of another.
      const own: PlayCtx = state.luck ? { ...ctx, rng: rngOver(state.luck[seat]!), note: (kind, data, only) => ctx.note(kind, data, only ?? [seat]) } : ctx;
      const said = puzzle.act(boardOf(state, seat), action, own, seat);
      if (isRefusal(said)) return said;
      settle(state, seat);
    },
    over(state): Result | null {
      const all = state.done.length + state.out.length >= state.seats;
      const scores = puzzle.score ? Array.from({ length: state.seats }, (_, n) => scoreOf(boardOf(state, n))) : undefined;
      if (puzzle.score && !state.shared) {
        // Points decide, so everyone plays to their end, or until nobody can do better.
        if (puzzle.best) {
          const beats = (a: number, b: number) => (puzzle.lower ? a < b : a > b);
          const ended = state.done.length || puzzle.lower ? state.done : state.out;
          const first = ended.reduce((one, n) => (one < 0 || beats(scores![n]!, scores![one]!) ? n : one), -1);
          const on = state.boards.filter((_, n) => !state.done.includes(n) && !state.out.includes(n));
          // One who solves it with less still beats all who did not.
          if (state.done.length ? on.some((board) => beats(puzzle.best!(board), scores![first]!)) : on.length) return null;
          return first < 0 ? { winners: [], reason: puzzle.stuck ?? 'Nobody solved it', scores: scores! } : { winners: [first], reason: all ? 'Everyone has finished' : 'Nobody else can do better', scores: scores! };
        }
        if (!all) return null;
        const best = puzzle.lower ? Math.min(...scores!) : Math.max(...scores!);
        return { winners: scores!.flatMap((score, n) => (score === best ? [n] : [])), reason: 'Everyone has finished', scores };
      }
      if (state.done.length) return { winners: state.shared ? [...state.done] : [state.done[0]!], reason: 'Solved', ...(scores && { scores }) };
      if (all) return { winners: [], reason: puzzle.stuck ?? 'No moves left', ...(scores && { scores }) };
      if (puzzle.lastWins && !state.shared && state.out.length === state.seats - 1) return { winners: Array.from({ length: state.seats }, (_, n) => n).filter((n) => !state.out.includes(n)), reason: 'Nobody else is left' };
      return null;
    },
    view(state, seat, ended = false) {
      return {
        board: puzzle.view(boardOf(state, seat), ended || this.over(state) !== null),
        shared: state.shared,
        progress: Array.from({ length: state.seats }, (_, n) => {
          const board = boardOf(state, n);
          return { ...puzzle.progress(board), score: puzzle.score ? scoreOf(board) : null };
        }),
        done: state.done,
        out: state.out,
      };
    },
    bot: (view, ask) => puzzle.next(view.board, ask as never),
    pace: (state, seat, level) => puzzle.pace?.(boardOf(state, seat), level, seat, state.done.length + state.out.length > 0) ?? [4200, 2600, 1500][level - 1]!,
    say: (before, seat, action) => (before.shared ? (puzzle.say?.(boardOf(before, seat), action) ?? '') : ''),
    undo: (options) => ((typeof puzzle.undo === 'function' ? puzzle.undo(options as Values<O>) : puzzle.undo) === false ? 'never' : 'solo'),
    apart: (state) => !state.shared,
    ...(puzzle.redeal && {
      redeal(state: S, seat: number, rng: Rng) {
        const own = state.shared ? 0 : seat;
        state.boards[own] = puzzle.redeal!(state.boards[own]!, rng);
        return state;
      },
    }),
    ...(puzzle.daily && { daily: puzzle.daily as never }),
  };
}
