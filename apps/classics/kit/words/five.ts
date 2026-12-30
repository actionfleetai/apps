// Words of five letters, in 25 KB: for games that need no others.
import type { Level } from './common.ts';
import { FIVE } from './data/five.ts';
import { unpackList } from './pack.ts';

let lists: string[][] | undefined;
const all = (): string[][] => (lists ??= unpackList(FIVE, 5, 4));

/**
 * Words to guess, up to a level, the commonest level first: the same as
 * answerWords(5), and with the same level, 2, unless you say another. No answer
 * is a plural in -s, but "teeth" and "began" are there.
 */
export const fiveAnswers = (level: Level = 2): string[] => all().slice(1, 1 + level).flat();

let valid: Set<string> | undefined;
/** Any valid word of five letters: what a player may try. Small letters only. */
export const isFive = (word: string): boolean => (valid ??= new Set(all().flat())).has(word);
