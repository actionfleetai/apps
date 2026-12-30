// The way to play for whoever builds runs and does not know every card, as in
// Spider: move about what is open until it lies as well as it can, and only
// then deal the next row.
import { rank, suit } from '../../rules/index.ts';
import type { Board } from './building.ts';
import { draws, type Kind, type Step } from './kind.ts';
import { markOf } from './search.ts';

/** How well the open cards lie. Found by trying: with these numbers the most games were won. */
export interface Taste {
  /** A run that went off, a card face down (the last ones of a column count more), an empty column. */
  off: number;
  closed: number;
  deep: number;
  empty: number;
  /** A card on the next one of its suit, on the next one of another, and on any else. */
  suited: number;
  mixed: number;
  loose: number;
  /** Each further card that a run has. */
  long: number;
  /** A card on closed ones that does not go with the one under it, and so has to be moved by itself. */
  over: number;
}
export const TASTE: Taste = { off: 233, closed: 3, deep: 1, empty: 8, suited: 3, mixed: -1, loose: 1, long: 2, over: 4 };

/** After so many steps that nothing came of, the next row is due. */
const PATIENCE = 30;

export function liesWell({ columns, closed, home }: Board, taste: Taste = TASTE): number {
  let sum = 0;
  for (const pile of home) if (pile.length) sum += taste.off;
  for (const [c, column] of columns.entries()) {
    if (!column.length) sum += taste.empty;
    const shut = closed[c]!;
    sum += Math.max(0, 5 - shut) ** 2 * taste.deep - shut * taste.closed;
    let run = 0;
    for (let k = shut + 1; k < column.length; k++) {
      const [on, card] = [column[k - 1]!, column[k]!];
      // One that was just turned up is not known yet.
      if (on < 0) continue;
      const next = rank(on) === rank(card) + 1;
      run = next && suit(on) === suit(card) ? run + 1 : 0;
      if (!run && shut) sum -= taste.over;
      sum += run ? taste.suited + run * taste.long : next ? taste.mixed : -taste.loose;
    }
  }
  return sum;
}

/**
 * The first step to the best table that can be reached without a draw, or null
 * if it lies best as it is. It never goes back to a table seen since something
 * last came of a step. What a card turned up will be is not known, so a way ends
 * there. `most` is how many boards it looks at.
 */
export function tidy(kind: Kind<any, Board>, start: Board, most: number, taste: Taste = TASTE): Step | null {
  const been = new Set(start.been);
  const seen = new Set([kind.key(start)]);
  const shut = (board: Board) => board.closed.reduce((sum, n) => sum + n, 0);
  const all = shut(start);
  const open = [{ board: start, first: null as Step | null, worth: liesWell(start, taste) }];
  let best = open[0]!;
  // With nothing better in reach a row is dealt. Where none can be, the next best will do,
  // without the gap that keeps the row in the stock, or else any that is new.
  const deals = kind.steps(start).some(draws);
  let filled: typeof best | null = null, other: typeof best | null = null;
  while (open.length && seen.size < most) {
    let top = 0;
    for (let n = 1; n < open.length; n++) if (open[n]!.worth > open[top]!.worth) top = n;
    const [node] = open.splice(top, 1);
    for (const step of kind.steps(node!.board)) {
      if (draws(step)) continue;
      const board = kind.after(node!.board, step);
      const key = kind.key(board);
      if (seen.has(key)) continue;
      seen.add(key);
      if (been.has(markOf(kind, board))) continue;
      const next = { board, first: node!.first ?? step, worth: liesWell(board, taste) };
      if (next.worth > best.worth) best = next;
      if (!other || next.worth > other.worth) other = next;
      if ((!filled || next.worth > filled.worth) && board.columns.every((column) => column.length)) filled = next;
      if (shut(board) === all) open.push(next);
    }
  }
  // Not for ever: with a row left, moving about has to end in a card turned up or a run gone.
  if (start.idle > PATIENCE && start.stock.length && kind.gain(best.board) <= start.best) return deals ? null : (filled ?? other)?.first ?? null;
  return best.first ?? (deals ? null : ((start.stock.length ? filled : null) ?? other)?.first ?? null);
}
