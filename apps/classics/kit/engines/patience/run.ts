// The way to play for whoever clears a layout onto the waste and does not know
// every card: take as long a run as the open cards allow before drawing.
import { isJoker } from '../../rules/index.ts';
import { free, type Board } from './clearing.ts';
import { draws, WASTE, type Kind, type Step } from './kind.ts';

/**
 * The first step of the best run through the cards that can be seen, or null if
 * there is none. What a card turned up on the way will be is not known, so it is
 * only worth more. `most` is how many boards it looks at.
 */
export function bestRun(kind: Kind<any, Board>, start: Board, most: number): Step | null {
  const { how } = start;
  /** Points of a run grow with its length, and what it turns up or uncovers helps the next. */
  const worth = (board: Board) => {
    let sum = how.streaks ? board.points - start.points : 0;
    for (const [place, card] of board.cards.entries()) {
      if (card === null) sum += 4;
      else if (free(board, place)) sum += card < 0 ? 7 : 1;
    }
    // A joker goes with everything, so it is best kept.
    return sum - 9 * board.waste.slice(start.waste.length).filter(isJoker).length;
  };
  // What is left of a run depends on the cards that are gone and on the last one, not on their order.
  const seen = new Set<string>();
  let best: Step | null = null;
  let high = -Infinity;
  let left = most;
  const follow = (board: Board, first: Step | null): void => {
    if (first && worth(board) > high) [best, high] = [first, worth(board)];
    for (const step of kind.steps(board)) {
      if (left <= 0) return;
      if (draws(step) || step.to !== WASTE || board.cards[step.from]! < 0) continue;
      const next = kind.after(board, step);
      const key = kind.key(next);
      if (seen.has(key)) continue;
      seen.add(key);
      left--;
      follow(next, first ?? step);
    }
  };
  follow(start, null);
  return best;
}
