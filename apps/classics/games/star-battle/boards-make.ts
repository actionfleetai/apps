// Fills boards.ts with the boards that take too long to make while somebody
// waits, each with exactly one answer:
//   node games/star-battle/boards-make.ts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rngOver, seededBy } from '../../kit/rules/index.ts';
import { attempt, LEVELS, turned, type Level } from './logic.ts';

/** Size, stars, levels, and how many of each. Each is seen from eight sides. */
const WANTED: [number, number, Level[], number][] = [
  [6, 1, ['hard'], 60],
  [7, 1, ['medium'], 100],
  [7, 1, ['hard'], 40],
  [8, 1, ['medium'], 100],
  [8, 1, ['hard'], 50],
  [9, 1, ['medium', 'hard'], 40],
  [9, 2, ['medium'], 100],
  [10, 1, ['easy', 'medium', 'hard'], 40],
  [10, 2, ['easy', 'medium', 'hard'], 40],
];

/** Regions named in the order they are met, so that the same board has the same text. */
const textOf = (regions: number[]): string => {
  const met = [...new Set(regions)];
  return regions.map((region) => String.fromCharCode(97 + met.indexOf(region))).join('');
};
/** The same text from whichever side it is seen. */
const plainOf = (size: number, regions: number[]): string => Array.from({ length: 8 }, (_, way) => textOf(turned(size, regions, way))).sort()[0]!;

const lists: string[] = [];
for (const [size, stars, levels, count] of WANTED) {
  const found = new Map(levels.map((level) => [level, new Set<string>()]));
  const rng = rngOver(seededBy(`star battle ${size} ${stars} ${levels}`));
  while ([...found.values()].some((list) => list.size < count)) {
    const made = attempt(size, stars, rng);
    const list = made && found.get(made.level);
    if (list && list.size < count) list.add(plainOf(size, made.regions));
  }
  for (const level of LEVELS) {
    const list = found.get(level);
    if (list) lists.push(`  '${size} ${stars} ${level}': [\n${[...list].map((text) => `    '${text}',\n`).join('')}  ],\n`);
  }
}
writeFileSync(
  join(import.meta.dirname, 'boards.ts'),
  `// Made by boards-make.ts. By size, stars and level: the region of each cell, row by row.\nexport const BOARDS: Record<string, readonly string[]> = {\n${lists.join('')}};\n`,
);
