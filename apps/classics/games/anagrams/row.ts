// The word a player is making, before the rules see it: which tiles lie in the
// row, and what a key or a tap does to them.

export interface Row {
  /** Tiles by their place in the letters, without those that were given away. */
  tiles: readonly number[];
  /** `sent`: on its way to the rules. `refused`: still there to be seen, and to be put right. */
  state: 'open' | 'sent' | 'refused';
}
export const EMPTY: Row = { tiles: [], state: 'open' };

/** The tiles in the row. Letters given away stand first in the word, and stay there. */
export const tilesOf = (row: Row, fixed: readonly number[]): number[] => [...fixed, ...row.tiles.filter((n) => !fixed.includes(n))];

/** The row that the next letter is added to. Whoever types after a refusal means the next word; whoever taps may be mending this one. */
const before = (row: Row, typed: boolean): Row => (row.state === 'sent' || (typed && row.state === 'refused') ? EMPTY : row);
export const add = (row: Row, n: number, typed: boolean): Row => ({ tiles: [...before(row, typed).tiles, n], state: 'open' });
export const takeOut = (row: Row, n: number): Row => (row.state === 'sent' ? row : { tiles: row.tiles.filter((one) => one !== n), state: 'open' });

/** The tile that a typed letter takes, in the order they lie in: -1 when there is none left. */
export function tileFor(key: string, row: Row, fixed: readonly number[], letters: string, order: readonly number[]): number {
  const taken = tilesOf(before(row, true), fixed);
  return order.find((n) => letters[n] === key.toLowerCase() && !taken.includes(n)) ?? -1;
}

/** Whether Enter and the space bar press the button that has the focus: only if it was reached with the keyboard. After a click they are for the word again. */
export const pressesButton = (key: string, reached: boolean): boolean => reached && (key === 'Enter' || key === ' ');
