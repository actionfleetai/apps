// Makes the list in kind.ts from the kit's own list of words that children
// should not meet: node games/word-search/kind.make.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isBlocked, isUnfit } from '../../kit/words/block.ts';
import { CATEGORIES, wordsIn } from '../../kit/words/index.ts';
import { SHORTEST, signOf } from './kind.ts';

/** Every word on the kit's list, those cut short by a star too. */
export function unkind(): string[] {
  const source = readFileSync(new URL('../../kit/words/block.ts', import.meta.url), 'utf8');
  const lists = [...source.matchAll(/const (?:never|unfit) = listed\(`([^`]*)`/g)].map((one) => one[1]!.trim().split(/\s+/));
  if (lists.length !== 2 || !isBlocked(lists[0]![0]!) || !isUnfit(lists[1]![0]!.replace('*', ''))) throw new Error('kit/words/block.ts is not written as it was');
  return [...new Set(lists.flat().map((entry) => entry.replace('*', '')))].filter((word) => word.length >= SHORTEST);
}

/** Those that can turn up by chance: the short ones, and the longer ones that a word of some category nearly spells. */
export function entries(): string[] {
  const listed = CATEGORIES.flatMap((one) => wordsIn(one)).flatMap((word) => [word, [...word].reverse().join('')]).join(' ');
  /** Whether a listed word spells all but one or two letters of it, in one piece. */
  const nearly = (word: string) => [0, 1, 2].some((from) => listed.includes(word.slice(from, from + word.length - 2)));
  const words = unkind().filter((word) => word.length <= 6 || nearly(word));
  // One that holds another is left out, as the other finds it: but not where the other may stand inside a listed word.
  return words.filter((word) => !words.some((other) => other !== word && word.includes(other) && !listed.includes(other))).sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('./kind.ts', import.meta.url);
  const signs = [...new Set(entries().map(signOf))].sort((a, b) => a - b).map((sign) => sign.toString(36).padStart(5, '0'));
  const lines = signs.join('').match(/.{1,150}/g)!;
  writeFileSync(file, readFileSync(file, 'utf8').replace(/const SIGNS =[\s\S]*?;\n/, `const SIGNS =\n${lines.map((line) => `  '${line}'`).join(' +\n')};\n`));
  console.log(`${signs.length} words`);
}
