// What tiles are worth, which of them join, and in which order a slide takes them.
import { div } from '../../kit/rules/index.ts';

export type Join = 'twos' | 'threes' | 'fibonacci';
export type Way = 'up' | 'down' | 'left' | 'right';
export const WAYS: readonly Way[] = ['up', 'down', 'left', 'right'];

/** What a tile on this step of the ladder is worth. */
export function value(join: Join, step: number): number {
  if (join !== 'fibonacci') return join === 'twos' ? 2 ** step : 3 ** (step - 1);
  let [a, b] = [1, 1];
  for (let k = 1; k < step; k++) [a, b] = [b, a + b];
  return b;
}
/** The first step worth this much or more. */
export function stepOf(join: Join, least: number): number {
  let step = 1;
  while (value(join, step) < least) step++;
  return step;
}
/** The highest step there is room for: all that it is made of has to wait somewhere. */
export const highest = (join: Join, cells: number): number => (join === 'twos' ? cells + 1 : join === 'threes' ? div(cells - 1, 2) + 2 : cells * 2);

/** How many tiles from the `k`th on become one: 1 when it joins nothing. `line` has no gaps, the wall first. */
export function fuse(join: Join, line: readonly number[], k: number): number {
  const [a, b] = [line[k]!, line[k + 1]!];
  if (b === undefined) return 1;
  if (join === 'twos') return a === b ? 2 : 1;
  if (join === 'threes') return a === b && b === line[k + 2] ? 3 : 1;
  return a - b === 1 || b - a === 1 || (a === 1 && b === 1) ? 2 : 1;
}

const made = new Map<string, number[][]>();
/** The rows or columns of a board, each from the wall that the tiles slide to. */
export function lines(size: number, way: Way): number[][] {
  const name = `${way}${size}`;
  let all = made.get(name);
  if (!all) {
    all = Array.from({ length: size }, (_, n) =>
      Array.from({ length: size }, (_, k) => (way === 'left' ? n * size + k : way === 'right' ? n * size + size - 1 - k : way === 'up' ? k * size + n : (size - 1 - k) * size + n)));
    made.set(name, all);
  }
  return all;
}
