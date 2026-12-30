// Looking ahead, for every kind of patience: how it is won, whether anything
// can still come of it, and what comes next. Counted in boards, never in time.
import { draws, isHome, type Ground, type Kind, type Step } from './kind.ts';

type Any = Ground<any>;

/** A mark for a table, to know it again. */
export function markOf<B extends Any>(kind: Kind<any, B>, board: B): number {
  const key = kind.key(board);
  let mark = 0x811c9dc5 | 0;
  for (let k = 0; k < key.length; k++) mark = Math.imul(mark ^ key.charCodeAt(k), 0x01000193);
  return mark;
}

interface Node<B> {
  board: B;
  steps: Step[];
  by: Node<B> | null;
}
/** A way to win, or to the best board found before `most` were looked at. It never goes back to a table seen since something last came of a step, so whoever asks again after each step gets there. */
export function solve<B extends Any>(kind: Kind<any, B>, start: B, most: number): { won: boolean; path: Step[]; spent: number } {
  const been = new Set(start.been);
  const seen = new Set([kind.key(start)]);
  // Boards by their cost. Of those that cost the same the newest comes first.
  const open: Node<B>[][] = [];
  let low = kind.cost(start);
  let least = low;
  let best: Node<B> = { board: start, steps: [], by: null };
  open[low] = [best];
  let spent = 0;
  let won = false;
  search: while (spent < most) {
    while (low < open.length && !open[low]?.length) low++;
    if (low >= open.length) break;
    const node = open[low]!.pop()!;
    for (const [steps, board] of kind.tries(node.board)) {
      spent++;
      const key = kind.key(board);
      if (seen.has(key)) continue;
      seen.add(key);
      if (been.size && been.has(markOf(kind, board))) continue;
      const next = { board, steps, by: node };
      const cost = kind.cost(board);
      won = kind.won(board);
      if (cost < least || won) [least, best] = [cost, next];
      if (won) break search;
      (open[cost] ??= []).push(next);
      if (cost < low) low = cost;
    }
  }
  const path: Step[][] = [];
  for (let at: Node<B> | null = best; at; at = at.by) path.push(at.steps);
  return { won, path: path.reverse().flat(), spent };
}

/** The last answer: the table, the page and the player all ask of the same board. */
let asked = { board: '', hope: true };
/**
 * Whether something can still come of it. No is certain, but for cards taken back
 * from home: every table that can be reached without was looked at, and there
 * were few. With more than `most`, nobody knows: true.
 */
export function hope<B extends Any>(kind: Kind<any, B>, start: B, most = 100): boolean {
  const board = JSON.stringify(start);
  if (asked.board !== board) asked = { board, hope: reach(kind, start, most) };
  return asked.hope;
}
export function reach<B extends Any>(kind: Kind<any, B>, start: B, most: number): boolean {
  const place = (board: B) => `${kind.key(board)}~${board.stock.length}`;
  const seen = new Set([place(start)]);
  const boards = [start];
  /** How many cards the player does not know. To look past one that is turned up would tell what it is. */
  const unknown = (board: B): number => {
    let count = 0;
    kind.veil(board, (card) => (count++, card));
    return count;
  };
  const closed = unknown(start);
  for (const board of boards) {
    for (const step of kind.steps(board)) {
      if (isHome(step.from)) continue;
      const next = kind.after(board, step);
      if (kind.gain(next) > start.best || unknown(next) < closed) return true;
      const key = place(next);
      if (seen.has(key)) continue;
      if (seen.size >= most) return true;
      seen.add(key);
      boards.push(next);
    }
  }
  return false;
}

/** The first step of the shortest way to where something comes of it. For a player who does not know every card: it ends before a card is drawn or turned up. */
export function ahead<B extends Any>(kind: Kind<any, B>, start: B, most: number): Step | null {
  const seen = new Set([kind.key(start)]);
  const boards: [board: B, first: Step | null][] = [[start, null]];
  for (const [board, first] of boards) {
    for (const step of kind.steps(board)) {
      if (draws(step)) continue;
      const next = kind.after(board, step);
      if (kind.gain(next) > start.best) return first ?? step;
      const key = kind.key(next);
      if (seen.size >= most || seen.has(key)) continue;
      seen.add(key);
      boards.push([next, first ?? step]);
    }
  }
  return null;
}
