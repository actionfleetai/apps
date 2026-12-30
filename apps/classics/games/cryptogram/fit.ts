// Where each letter goes: the largest cells with which the whole saying is on
// the sheet, no word broken, and the lines about as long as each other.
import type { Cells } from './rules.ts';

export interface Word {
  /** Where its first sign is in the text. */
  start: number;
  signs: Cells;
}
export interface Fit {
  lines: Word[][];
  /** The sheet, in pixels, and how far down it lies. */
  width: number;
  height: number;
  top: number;
  /** Round the text. */
  edge: number;
  cell: number;
  /** The size of the code under a letter. */
  type: number;
  /** From one line to the next. */
  row: number;
  /** The place `by` letters on. */
  beside(at: number, by: number): number;
  /** The nearest place in the line above, or below. */
  above(at: number, by: number): number;
}

/** Signs that are no letters are narrower. */
export const SIGN = 0.42;
export const SPACE = 0.6;
const LARGEST = 54;
const SMALLEST = 14;
export function wordsOf(cells: Cells): Word[] {
  const words: Word[] = [{ start: 0, signs: [] }];
  cells.forEach((sign, at) => {
    if (sign === ' ') words.push({ start: at + 1, signs: [] });
    else words.at(-1)!.signs.push(sign);
  });
  return words;
}
const wide = ({ signs }: Word): number => signs.reduce<number>((sum, sign) => sum + (typeof sign === 'number' ? 1 : SIGN), 0);
const wideOf = (line: Word[]): number => line.reduce((sum, word) => sum + wide(word), (line.length - 1) * SPACE);

/** Lines of at most `most` cells, or null if a word is longer than that. */
function linesOf(words: Word[], most: number): Word[][] | null {
  const lines: Word[][] = [[]];
  for (const word of words) {
    if (wide(word) > most) return null;
    if (lines.at(-1)!.length && wideOf([...lines.at(-1)!, word]) > most) lines.push([]);
    lines.at(-1)!.push(word);
  }
  return lines;
}

const typeOf = (cell: number) => Math.max(9.6, Math.min(16, cell * 0.42));
/** The least and the most room for a line. */
const rowOf = (cell: number, gap: number) => cell * (1.02 + gap) + typeOf(cell) * 1.15 + 2;

export function arrange(words: Word[], width: number, height: number): Fit {
  const edge = Math.max(10, Math.min(38, Math.min(width, height) * 0.05));
  const [across, down] = [width - 2 * edge, height - 2 * edge];
  let cell = LARGEST;
  let lines = linesOf(words, across / cell);
  while (cell > SMALLEST && (!lines || lines.length * rowOf(cell, 0.14) > down)) {
    cell -= 0.5;
    lines = linesOf(words, across / cell);
  }
  lines ??= [words];
  // As few lines, and none much shorter than the others.
  let most = across / cell;
  for (let less = most; ; ) {
    less -= 0.5;
    const tried = linesOf(words, less);
    if (!tried || tried.length > lines.length) break;
    most = less;
  }
  lines = linesOf(words, most) ?? lines;
  const row = Math.min(rowOf(cell, 0.5), Math.max(rowOf(cell, 0.14), down / lines.length));
  const longest = Math.max(...lines.map(wideOf)) * cell;
  const places = lines.flatMap((line, n) => {
    let x = -wideOf(line) / 2;
    return line.flatMap((word) => {
      const inWord = word.signs.map((sign, k) => {
        const place = { at: word.start + k, line: n, x, letter: typeof sign === 'number' };
        x += place.letter ? 1 : SIGN;
        return place;
      });
      x += SPACE;
      return inWord.filter((place) => place.letter);
    });
  });
  const tall = Math.min(height, Math.max(lines.length * row + 2 * edge, Math.min(height, 210)));
  const here = (at: number) => places.find((place) => place.at === at) ?? places[0]!;
  return {
    lines, edge, cell, type: typeOf(cell), row,
    width: Math.min(width, Math.max(longest + 2 * edge + 28, Math.min(width, 380))),
    height: tall, top: (height - tall) / 2,
    beside: (at, by) => (places.at((places.indexOf(here(at)) + by) % places.length) ?? places[0]!).at,
    above(at, by) {
      const { line, x } = here(at);
      const row = places.filter((place) => place.line === (line + by + lines!.length) % lines!.length);
      return row.reduce((best, place) => (Math.abs(place.x - x) < Math.abs(best.x - x) ? place : best)).at;
    },
  };
}
