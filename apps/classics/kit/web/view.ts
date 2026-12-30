// What a game gives the page (`view.tsx`), and what it is given to draw with.
import type { ComponentType } from 'preact';
import type { Result } from '../rules/game.ts';
import type { Value } from '../rules/options.ts';
import type { Last, SeatView, TableView } from '../rules/table.ts';

export interface PlayProps<G = any, M = any> {
  /** The game as your seat may see it: what `view` in rules.ts gives, or its whole state. */
  game: G;
  options: Record<string, Value>;
  /** The seat you see it from, or null when you only watch. */
  seat: number | null;
  /** The seat drawn nearest: yours, or the first. Turn the board by this one. */
  side: number;
  /** Your legal moves; null when it is not your turn, or they are too many to list. */
  moves: M[] | null;
  yourTurn: boolean;
  /** Sends a move. False when it was not taken; the page has said why by then. */
  play(move: M): Promise<boolean>;
  /** The seats that may play now. */
  turn: number[];
  over: Result | null;
  last: Last | null;
  seats: SeatView[];
  /** A move to point at, once the player asks for a hint. */
  hint: M | null;
  /** All there is to know about the table. */
  table: TableView;
  /** The time by the table's clock. */
  now(): number;
}
export interface GameView<G = any, M = any> {
  View: ComponentType<PlayProps<G, M>>;
  /** Beside a player's name: cards left, points, what they took. */
  Extra?: ComponentType<PlayProps<G, M> & { of: number }>;
  /** What to do now, in a few words, when "Your turn" is not enough. */
  status?(props: PlayProps<G, M>): string | null | undefined;
  /** How long the last move takes to be seen, in ms: who won is told after it, and after whatever still moves. 1100 if left out. */
  ends?: number | ((props: PlayProps<G, M>) => number);
  /** How long it takes counts, as in a puzzle: the kit shows the time, and stops it while the player is away. */
  timed?: boolean;
  /** What a score counts, where a bare number would not say: `(n) => `${n} moves``. For the results and the day's board. */
  points?(score: number): string;
  /** Two sides take turns, a move each, as in chess: the list of moves is numbered, in two columns. */
  pairs?: boolean;
  /** View shows `hint`, so offer one to whoever plays on this device. */
  hint?: boolean;
  /** Names of the sides, where a player is asked which to play: ['White', 'Black']. */
  sides?: string[];
}
/** Checks a view's types against the game's: `defineView<View, Move>({ … })`. */
export const defineView = <G, M>(view: GameView<G, M>): GameView<G, M> => view;
