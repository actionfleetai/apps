// Calcudoku: each digit once in every row and column, and the digits of every
// cage make its result. What the cages say is in cages.ts, how they are made
// in make.ts.
import { choice } from '../../kit/rules/index.ts';
import { HARD, LEVEL, numberGame, type Sheet as Of } from '../../kit/engines/grids/rules.ts';
import type { Clues } from './cages.ts';
import { fieldFor, make, type Signs } from './make.ts';

export type { Action, Why } from '../../kit/engines/grids/rules.ts';
export type Sheet = Of<Clues>;

export const game = numberGame({
  options: {
    size: choice('Board', [[3, '3 × 3'], [4, '4 × 4'], [5, '5 × 5'], [6, '6 × 6'], [7, '7 × 7'], [8, '8 × 8']], 5),
    signs: choice<Signs>('Signs', [['plus', 'Plus only'], ['minus', 'Plus and minus'], ['all', 'All four'], ['hidden', 'Mystery']], 'all', 'Mystery shows the results without their signs.'),
    level: { ...LEVEL, about: 'Harder ones have larger cages and take more reasoning. You never need to guess.' },
  },
  check: ({ size, level }) => (size === 3 && level !== 'easy' ? 'A 3 × 3 is always easy.' : size === 4 && level === 'hard' ? 'A 4 × 4 is easy or medium.' : null),
  make: ({ size, signs, level }, rng) => ({ cols: size, ...make(size, signs, HARD[level], rng) }),
  field: fieldFor,
  daily: { options: { mistakes: 'three' }, best: 'fastest' },
});
