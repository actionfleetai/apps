// What a game is, to the kit. A game says how it is set up, whose turn it is,
// what may be played and when it is over. The table (table.ts) does the rest:
// seats, clocks, computer players, undo, draws, rematches and who sees what.
// The rules for writing one are in ../../MAKING.md.
import type { Refusal } from '@actionfleet/rules';
import type { Specs, Values } from './options.ts';
import type { Rng } from './random.ts';

/** How a game ended. */
export interface Result {
  /** The seats that won. Empty when nobody did: a draw, or a puzzle not solved. */
  winners: number[];
  /** What happened, as a sentence without the winner's name: "Checkmate", "All cards played". */
  reason: string;
  /** Points by seat, if the game counts them. */
  scores?: number[];
}

export interface PlayCtx {
  /** Dice, shuffles and draws. Never Math.random. */
  rng: Rng;
  /** The time, in milliseconds. Never Date.now. */
  now: number;
  /**
   * Say that something happened, for sound and motion: `note('capture', { at })`.
   * `only` names the seats that may know; leave it out for everyone.
   */
  note(kind: string, data?: unknown, only?: number[]): void;
  /** Call the game's `wake` in `ms`. Setting it again replaces it; `wake(0)` drops it. */
  wake(ms: number): void;
}

export interface BotAsk<O extends Specs, M> {
  seat: number;
  /** 1 easy, 2 medium, 3 hard. */
  level: 1 | 2 | 3;
  options: Values<O>;
  /** The legal moves, or null for a game that does not list them. */
  moves: M[] | null;
  rng: Rng;
  /** A player asked for this one, to be shown and not played: it may point at a mistake. */
  hint?: true;
}

export type Undo = 'ask' | 'solo' | 'never';
export interface Daily<O extends Specs> {
  options?: Partial<Values<O>>;
  /** Which result is better. */
  best: 'fastest' | 'highest' | 'lowest';
  /** Raise it when the same day gives another puzzle than before: that day goes on with an empty board. */
  edition?: number;
}

/** Any game, whatever its types. */
export interface Game<O extends Specs = Specs, S = any, M = any, V = any> {
  options: O;
  /** A reason these options do not go together, or null. */
  check?(options: Values<O>): string | null;
  /** Fewest and most seats. */
  seats: readonly [number, number] | ((options: Values<O>) => readonly [number, number]);
  /** The side each seat is on, for games with partners. Seats on one side win together. */
  sides?(options: Values<O>, seats: number): number[];

  setup(options: Values<O>, seats: number, ctx: PlayCtx): S;
  /** The seats that may play now: one in most games, several when all play at once, none when it is over. */
  turn(state: S): number[];
  /** Every legal move for a seat whose turn it is, or null if there are too many to list. */
  moves(state: S, seat: number): M[] | null;
  /**
   * Plays a move: changes `state`, or refuses. The table has checked that it is
   * the seat's turn, and nothing else: `move` is whatever was sent.
   */
  play(state: S, seat: number, move: M, ctx: PlayCtx): void | Refusal;
  over(state: S): Result | null;
  /**
   * What a seat may see; null for someone watching. Leave it out when nothing
   * is hidden. Once the game is over it may show everything. `ended`: it is over
   * at the table, which `over` may not know: someone gave up, or left.
   */
  view?(state: S, seat: number | null, ended?: boolean): V;
  /** Called when a `ctx.wake` is due. */
  wake?(state: S, ctx: PlayCtx): void;

  /** A computer player's move, from what its seat may see. null: nothing for now, in a game all play at once. */
  bot(view: V, ask: BotAsk<O, M>): M | null;
  /** How long a computer player waits before it plays, in ms. */
  pace?(state: S, seat: number, level: number): number;

  /** The move in a few words, for the list of moves: public, so nothing hidden. '' to leave it out. */
  say(before: S, seat: number, move: M): string;

  /** 'ask': taking back needs the others to agree. 'solo': only when playing alone. 'never': not at all. */
  undo: Undo | ((options: Values<O>) => Undo);
  /** Whether each seat now plays on a board of its own, as in a race: taking a move back leaves the others where they are. */
  apart?(state: S): boolean;
  /** Whether players may agree a draw. */
  draws?: boolean;
  /** Whether a computer player takes a draw that is offered: when it is not ahead, say. Left out, it does after 60 moves. */
  agrees?(state: S, seat: number): boolean;
  /** Whether a chess clock makes sense. */
  clock?: boolean;
  /** What it means that a seat's time is up, when that is not simply a loss: chess is drawn if nobody could mate any more. */
  timeUp?(state: S, seat: number): Result | null;
  /** Hides something from other seats: on one device, the page asks to pass it on. */
  hidden?: boolean;
  /**
   * For the tests of a hidden game: the same table to this seat, with all that
   * it cannot see dealt again. `state` is a copy, to change or to leave.
   */
  redeal?(state: S, seat: number, rng: Rng): S;
  /** A new puzzle each day, the same for everyone, with a board of results. */
  daily?: Daily<O>;
}

/** Checks a game's types against each other, and gives it back. */
export function defineGame<O extends Specs, S, M, V = S>(game: Game<O, S, M, V>): Game<O, S, M, V> {
  return game;
}

export const seatsOf = <O extends Specs>(game: Game<O>, options: Values<O>): readonly [number, number] =>
  typeof game.seats === 'function' ? game.seats(options) : game.seats;

export const undoOf = <O extends Specs>(game: Game<O>, options: Values<O>): Undo => (typeof game.undo === 'function' ? game.undo(options) : game.undo);

/** The next seat round the table. */
export const after = (seat: number, seats: number): number => (seat + 1) % seats;

/** A copy that shares nothing. Rules run without structuredClone. */
export const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Of the legal moves, the one that was sent: whatever was added to it is left behind. */
export function listed<M>(moves: readonly M[], sent: unknown): M | undefined {
  const within = (move: any, in_: any): boolean =>
    move === in_ || (typeof move === 'object' && move !== null && typeof in_ === 'object' && in_ !== null && Array.isArray(move) === Array.isArray(in_) && (!Array.isArray(move) || move.length === in_.length) && Object.keys(move).every((name) => within(move[name], in_[name])));
  return moves.find((move) => alike(move, sent)) ?? moves.find((move) => within(move, sent));
}

/** Whether two states are the same once they are JSON, whatever the order of their parts. */
export const alike = (a: any, b: any): boolean =>
  a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Array.isArray(a) === Array.isArray(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((name) => alike(a[name], b[name])));
