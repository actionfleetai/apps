// Futoshiki: each digit once in every row and column, and the signs between
// cells hold. Skyscrapers is the same square with other clues: how many towers
// are seen from each edge. What the clues say is in make.ts.
import { choice } from '../../kit/rules/index.ts';
import { HARD, LEVEL, numberGame, type Sheet as Of } from '../../kit/engines/grids/rules.ts';
import { fieldFor, make, type Clues, type Kind } from './make.ts';

export type { Action, Why } from '../../kit/engines/grids/rules.ts';
export type Sheet = Of<Clues>;

export const game = numberGame({
  options: {
    size: choice('Board', [[4, '4 × 4'], [5, '5 × 5'], [6, '6 × 6'], [7, '7 × 7']], 5),
    kind: choice<Kind>('Clues', [['signs', 'Signs'], ['towers', 'Skyscrapers']], 'signs', 'Signs between the cells, or how many towers you see from the edge.'),
    level: LEVEL,
  },
  check: ({ size, level }) => (size === 4 && level === 'hard' ? 'A 4 × 4 is easy or medium.' : null),
  make: ({ size, kind, level }, rng) => ({ cols: size, ...make(size, kind, HARD[level], rng) }),
  field: fieldFor,
  daily: { options: { mistakes: 'three' }, best: 'fastest' },
});
