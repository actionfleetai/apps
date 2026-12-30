// Common words by length, for answers, for the letters of a puzzle, and for a
// computer player that should not know every rare word. All are fit for
// children, and all are valid words.
import { COMMON } from './data/common.ts';
import { unpackList } from './pack.ts';

/** 1 is the commonest: words of every day. 2 is known to all. 3 is known to most who read. */
export type Level = 1 | 2 | 3;

const lists = new Map<number, string[][]>();
/** For each level its answers, then its other words. */
const listsOf = (length: number): string[][] => {
  let some = lists.get(length);
  if (!some) lists.set(length, (some = unpackList(COMMON[length] ?? '', length, 6)));
  return some;
};

/** Every common word of 2 to 10 letters, up to a level, the commonest level first. */
export const commonWords = (length: number, level: Level = 3): string[] => listsOf(length).slice(0, 2 * level).flat();

/**
 * Words to guess, up to a level: 2 unless you say another. Left out are British
 * spellings, the poor ones that block.ts lists, and the regular forms of a word:
 * "dogs", "walked", "bigger". An irregular form is a word like any other: "teeth",
 * "began" and "woken" stay. A learned plural goes: "indices". Of two spellings one
 * stays. Those of five letters are the same as fiveAnswers().
 */
export const answerWords = (length: number, level: Level = 2): string[] => listsOf(length).filter((_, kind) => kind % 2 === 0 && kind < 2 * level).flat();

const levels = new Map<number, Map<string, Level>>();
/** The level of a word, or 0 if it is not common. British spellings have one too. Small letters only. */
export function commonness(word: string): Level | 0 {
  let some = levels.get(word.length);
  if (!some) {
    levels.set(word.length, (some = new Map()));
    for (const [kind, words] of listsOf(word.length).entries()) for (const one of words) some.set(one, ((kind >> 1) + 1) as Level);
  }
  return some.get(word) ?? 0;
}
