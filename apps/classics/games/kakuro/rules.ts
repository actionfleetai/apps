// Kakuro: digits 1 to 9 so that each run adds up to its clue, none twice in a
// run. How puzzles are made, and what a sum says, is in make.ts.
import { choice } from '../../kit/rules/index.ts';
import { HARD, LEVEL, numberGame, type Sheet as Of } from '../../kit/engines/grids/rules.ts';
import { fieldFor, make, SIZES, type Size, type Sums } from './make.ts';

export type { Action, Why } from '../../kit/engines/grids/rules.ts';
export type Sheet = Of<Sums>;

export const game = numberGame({
  options: {
    size: choice<Size>('Board', [['small', 'Small, 5 × 5'], ['medium', 'Medium, 8 × 8'], ['large', 'Large, 8 × 11']], 'medium'),
    level: LEVEL,
  },
  make: ({ size, level }, rng) => ({ cols: SIZES[size][0], ...make(size, HARD[level], rng) }),
  field: fieldFor,
  daily: { options: { mistakes: 'three' }, best: 'fastest' },
});
