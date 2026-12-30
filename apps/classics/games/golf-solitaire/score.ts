// How a hole is counted: for the rules and for what the players see.
import { CLEARING, type Board } from '../../kit/engines/patience/clearing.ts';

/** What is left counts. With every column gone, each card still in the stock is one less than nothing. */
export const strokes = (hole: Board): number => hole.cards.filter((card) => card !== null).length || 0 - hole.stock.length;
export const holeOver = (hole: Board): boolean => CLEARING.won(hole) || !CLEARING.steps(hole).length;
/** "3 over par". */
export const toPar = (n: number): string => (n ? `${Math.abs(n)} ${n < 0 ? 'under' : 'over'} par` : 'level with par');
/** What a hole cost: "7 cards left". */
export function inWords(cost: number): string {
  const cards = Math.abs(cost) === 1 ? '1 card' : `${Math.abs(cost)} cards`;
  return cost > 0 ? `${cards} left` : cost ? `Cleared with ${cards} to spare` : 'Cleared';
}
export const total = (card: number[]): number => card.reduce((sum, one) => sum + one, 0);
/** "−2": with the sign that is as wide as a digit. */
export const signed = (n: number): string => (n < 0 ? `−${-n}` : `${n}`);
