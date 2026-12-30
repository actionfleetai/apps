// Writes bank.ts: `node games/fences/make-bank.ts`, a few minutes.
import { writeFileSync } from 'node:fs';
import { rngOver, seededBy } from '../../kit/rules/index.ts';
import { dig, type Size } from './make.ts';

const EACH = 100;
const lists = (['7x10', '10x10'] as Size[]).map((size) => {
  const rng = rngOver(seededBy(`fences ${size}`));
  const all = Array.from({ length: EACH }, () => dig(size, 'hard', rng, 8).clues.map((clue) => (clue < 0 ? '.' : clue)).join(''));
  return `  '${size}': [\n${all.map((one) => `    '${one}',\n`).join('')}  ],\n`;
});
writeFileSync(
  new URL('./bank.ts', import.meta.url),
  `// Hard puzzles on large boards. Making one can take longer than a player should
// wait, so make-bank.ts keeps some, and make.ts turns and mirrors them. Row by
// row; a dot is a cell without a number.
export const BANK: Partial<Record<string, readonly string[]>> = {
${lists.join('')}};
`,
);
