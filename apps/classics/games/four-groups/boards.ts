// The boards. Each is four lines in boards/*.ts, a kind and its four words:
//
//   Trees: ash palm>2 oak elm
//
// `palm>2` says that the word would also fit the second line, so it is a trap.
// Everything that fits is marked, so test.ts can show that every board has one
// answer. To add boards, write them there and run the test: it says what is
// missing. A remix with words of its own changes only those three files.
import { GENTLE } from './boards/gentle.ts';
import { FAIR } from './boards/fair.ts';
import { TRICKY } from './boards/tricky.ts';

export interface Kind {
  name: string;
  words: string[];
  /** For each word, the other lines that it would fit, from 0. */
  also: number[][];
}
export type Hard = 'gentle' | 'fair' | 'tricky';

const read = (text: string): Kind[][] =>
  text.trim().split('\n\n').map((board) =>
    board.split('\n').map((line) => {
      const colon = line.indexOf(': ');
      const words = line.slice(colon + 2).split(' ').map((one) => one.split('>'));
      return { name: line.slice(0, colon), words: words.map(([word]) => word!), also: words.map(([, ...lines]) => lines.map((n) => Number(n) - 1)) };
    }),
  );

const unpacked: Partial<Record<Hard, Kind[][]>> = {};
const TEXT: Record<Hard, string> = { gentle: GENTLE, fair: FAIR, tricky: TRICKY };
export const boardsOf = (level: Hard): Kind[][] => (unpacked[level] ??= read(TEXT[level]));
export const LEVELS = ['gentle', 'fair', 'tricky'] as const;

let known: Map<string, Set<string>> | null = null;
/** What there is to know about words: each kind, and every word of any board that fits it. */
export function kinds(): Map<string, Set<string>> {
  if (known) return known;
  known = new Map();
  for (const board of LEVELS.flatMap(boardsOf)) {
    const add = (name: string, word: string) => (known!.get(name) ?? known!.set(name, new Set()).get(name)!).add(word);
    for (const { name, words, also } of board) words.forEach((word, n) => [name, ...also[n]!.map((line) => board[line]!.name)].forEach((one) => add(one, word)));
  }
  return known;
}
