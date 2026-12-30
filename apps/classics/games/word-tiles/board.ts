// The board, the letters and what a play scores: all that needs no word list.
// The rules use it, and so does the page, to show a score while letters are
// still being laid.

/** What a square adds: nothing, a letter twice or three times, a word twice or three times. */
export type Bonus = 0 | 1 | 2 | 3 | 4;
export type Layout = 'classic' | 'open' | 'plain';

/** A letter laid on the board. A blank counts nothing, whatever it stands for. */
export interface Laid {
  at: number;
  /** A small letter. */
  letter: string;
  blank?: boolean;
}
export interface Word {
  word: string;
  score: number;
  cells: number[];
}
export interface Reading {
  /** The word along the letters laid, then those that cross it. */
  words: Word[];
  /** All of it, with what the whole rack adds. */
  score: number;
  /** Every letter of the rack was laid. */
  whole: boolean;
}

/** For laying a whole rack in one turn. */
export const WHOLE_RACK = 50;

export const VALUES: Record<string, number> = {
  a: 1, b: 4, c: 3, d: 2, e: 1, f: 5, g: 3, h: 3, i: 1, j: 10, k: 5, l: 2, m: 3, n: 1, o: 1, p: 3, q: 12, r: 1, s: 1, t: 1, u: 2, v: 5, w: 4, x: 9, y: 4, z: 8, '?': 0,
};
/** How many of each letter are in the bag, for the large board and the small one. Blanks are an option. */
const BAGS: Record<number, string> = {
  15: 'aaaaaaaabbcccddddeeeeeeeeeeeeffggghhhiiiiiiiijkklllllmmmnnnnnnooooooopppqrrrrrrssssstttttttuuuuvvwwxyyz',
  11: 'aaaabccddeeeeeeefgghhiiiijklllmmnnnooooppqrrrrsssttttuuvwxyz',
};
export const bagOf = (size: number, blanks: number): string => BAGS[size]! + '?'.repeat(blanks);

/**
 * Where the bonuses are, as steps right and down from the middle. Each stands
 * for four squares: the board looks the same from every side, like a pinwheel.
 * None lies beside another.
 */
const PINWHEEL: Record<number, Record<'classic' | 'open', [Bonus, [number, number][]][]>> = {
  15: {
    classic: [[4, [[7, 5], [3, 7]]], [3, [[3, 1], [5, 3], [2, 6]]], [2, [[1, 5], [4, 4], [6, 0]]], [1, [[2, 0], [7, 7], [7, 1], [1, 3], [6, 2], [4, 6]]]],
    open: [[4, [[7, 5], [3, 7]]], [3, [[3, 1], [5, 3], [2, 6], [6, 6], [7, 1]]], [2, [[1, 5], [4, 4], [6, 0], [2, 2], [5, 7]]], [1, [[2, 0], [7, 7], [1, 3], [6, 2], [4, 6], [5, 1], [3, 5], [6, 4]]]],
  },
  11: {
    classic: [[4, [[5, 3]]], [3, [[3, 1], [2, 4]]], [2, [[1, 3], [4, 4]]], [1, [[2, 0], [5, 5], [4, 0], [5, 1]]]],
    open: [[4, [[5, 3]]], [3, [[3, 1], [2, 4], [5, 1]]], [2, [[1, 3], [4, 4], [4, 0]]], [1, [[2, 0], [5, 5], [4, 2], [3, 3], [3, 5]]]],
  },
};
export const middleOf = (size: number): number => (size * size - 1) / 2;

const drawn = new Map<string, Bonus[]>();
/** The bonus of every square, row by row. */
export function bonuses(size: number, layout: Layout): Bonus[] {
  const key = `${size} ${layout}`;
  let some = drawn.get(key);
  if (!some) {
    some = Array<Bonus>(size * size).fill(0);
    for (const [bonus, steps] of layout === 'plain' ? [] : PINWHEEL[size]![layout]) {
      for (let [x, y] of steps) {
        for (let turn = 0; turn < 4; turn++) {
          some[middleOf(size) + y * size + x] = bonus;
          [x, y] = [-y, x];
        }
      }
    }
    drawn.set(key, some);
  }
  return some;
}
export const letterTimes = (bonus: Bonus): number => (bonus === 1 ? 2 : bonus === 2 ? 3 : 1);
export const wordTimes = (bonus: Bonus): number => (bonus === 3 ? 2 : bonus === 4 ? 3 : 1);

/** A letter on the board is small, or a capital where a blank stands for it. */
export const valueOf = (cell: string): number => VALUES[cell] ?? 0;
export const sum = (letters: string): number => [...letters].reduce((all, one) => all + VALUES[one]!, 0);

/** What is in the way of these letters where they lie, in words for the player; or the words they make and what they score. */
export function read(cells: readonly string[], size: number, bonus: readonly Bonus[], laid: readonly Laid[], rack: number): Reading | string {
  if (!laid.length) return 'Lay a letter first.';
  const now = [...cells];
  const fresh = new Set<number>();
  for (const { at, letter, blank } of laid) {
    if (cells[at] !== '' || fresh.has(at)) return 'That square is taken.';
    now[at] = blank ? letter.toUpperCase() : letter;
    fresh.add(at);
  }
  const at = laid[0]!.at;
  const row = laid.every((one) => Math.floor(one.at / size) === Math.floor(at / size));
  const column = laid.every((one) => one.at % size === at % size);
  if (!row && !column) return 'Letters go in one line, across or down.';

  /** The letters that stand together through a square, across or down. */
  const run = (from: number, step: 1 | number): number[] => {
    const inside = (one: number, by: number) => (step === 1 ? Math.floor((one + by) / size) === Math.floor(one / size) : true) && !!now[one + by];
    let first = from;
    while (inside(first, -step)) first -= step;
    const all = [first];
    while (inside(all.at(-1)!, step)) all.push(all.at(-1)! + step);
    return all;
  };
  const step = row && (laid.length > 1 || run(at, 1).length > 1) ? 1 : size;
  const main = run(at, step);
  if (!laid.every((one) => main.includes(one.at))) return 'Leave no gap in the word.';
  const first = cells.every((one) => one === '');
  if (first && !fresh.has(middleOf(size))) return 'The first word goes over the middle square.';
  if (first && laid.length < 2) return 'The first word has two letters or more.';
  const lines = [main, ...laid.map((one) => run(one.at, step === 1 ? size : 1))].filter((line) => line.length > 1);
  if (!first && !lines.some((line) => line.some((one) => !fresh.has(one)))) return 'Join a word on the board.';

  const words = lines.map((line): Word => {
    let score = 0;
    let times = 1;
    for (const one of line) {
      score += valueOf(now[one]!) * (fresh.has(one) ? letterTimes(bonus[one]!) : 1);
      if (fresh.has(one)) times *= wordTimes(bonus[one]!);
    }
    return { word: line.map((one) => now[one]!.toLowerCase()).join(''), score: score * times, cells: line };
  });
  const whole = laid.length === rack;
  return { words, score: words.reduce((all, one) => all + one.score, whole ? WHOLE_RACK : 0), whole };
}
