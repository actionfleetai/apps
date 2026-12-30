// Where a puzzle comes from: a drawn picture, or islands made at random.
import type { Rng } from '../../kit/rules/index.ts';
import { until } from '../../kit/engines/grids/rules.ts';
import { cellsOf, cluesOf, solve, type Clues } from './logic.ts';
import { PICTURES } from './pictures.ts';

export type Size = 5 | 10 | 15 | 20;
export interface Made {
  name: string;
  /** Its cells, row by row: a letter of colours.ts, small for a filled cell and a capital for an empty one. */
  art: string;
  clues: Clues;
}
export const isFilled = (letter: string): boolean => letter >= 'a';
const made = (size: number, name: string, art: string): Made => ({ name, art, clues: cluesOf(size, [...art].map(isFilled)) });

/** A drawn picture, half the time the other way round: that is another puzzle. */
export function drawn(size: 5 | 10 | 15, rng: Rng): Made {
  const [name, ground, rows] = rng.pick(PICTURES[size]);
  const turned = rng.chance(1, 2);
  const art = rows.split(' ').map((row) => (turned ? [...row].reverse().join('') : row)).join('');
  return made(size, name, art.replaceAll('.', ground.toUpperCase()));
}

/** No line has more numbers than this, so that they fit beside the board on a phone. */
const MOST_RUNS = { 5: 3, 10: 4, 15: 5, 20: 5 };
/** How many cells of a hundred are land before the sea has worn it smooth. */
const LAND = { 5: 62, 10: 57, 15: 54, 20: 54 };
/** How often it is worn. */
const WORN = { 5: 0, 10: 1, 15: 2, 20: 3 };

/**
 * Islands: land thrown about, then worn smooth, since dots here and there leave
 * two answers. Where a line-by-line solver gets stuck, one cell of the
 * open part turns over, and it goes on from there.
 */
export function islands(size: Size, rng: Rng): Made {
  const all = Array.from({ length: size * size }, (_, at) => at);
  const near = (at: number) => [at % size ? at - 1 : -1, at % size < size - 1 ? at + 1 : -1, at - size, at + size].map((one) => (one < all.length ? one : -1));
  const land = until(
    8,
    () => {
      let land = all.map(() => rng.chance(LAND[size], 100));
      for (let n = 0; n < WORN[size]; n++) land = land.map((dry, at) => {
        const beside = near(at).filter((one) => one >= 0);
        return beside.filter((one) => land[one]).length * 2 + (dry ? 1 : 0) > beside.length;
      });
      let best = land;
      let loose = all;
      let least = Infinity;
      for (let turn = 0; turn < 40 && least > 0; turn++) {
        const clues = cluesOf(size, land);
        const open = solve(clues)!.flatMap((mark, at) => (mark ? [] : [at]));
        const poor = [...clues.rows, ...clues.cols].flatMap((runs, line) => (!runs.length || runs.length > MOST_RUNS[size] ? [line] : []));
        const now = open.length + size * poor.length;
        if (now < least) {
          best = land;
          least = now;
          loose = [...open, ...poor.flatMap((line) => cellsOf(size, line))];
        }
        const turned = rng.pick(loose.length ? loose : all);
        land = best.map((dry, at) => (at === turned ? !dry : dry));
      }
      return { land: best, wrong: least };
    },
    ({ wrong }) => wrong,
  ).land;
  // The further from the sea, the higher: sand, then green, then rock.
  const height: number[] = land.map((dry) => (dry ? 3 : 0));
  for (const step of [1, 2]) land.forEach((dry, at) => {
    if (dry && height[at]! > step && near(at).some((one) => one < 0 || (step === 1 ? !land[one] : height[one] === 1))) height[at] = step;
  });
  return made(size, 'Islands', height.map((high) => 'Stgd'[high]!).join(''));
}
