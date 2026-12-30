// How a grid is made: the words go in first, then every other letter. No word
// is there twice, nothing else that fits the subject turns up by accident, and
// nor does anything that children should not read.
import { ALL8, div, gridOf, type Grid, type Rng } from '../../kit/rules/index.ts';
import { CATEGORIES, QUOTES, wordsIn, type Category } from '../../kit/words/index.ts';
import { isUnkind, LONGEST, SHORTEST } from './kind.ts';

export type Directions = 'straight' | 'slant' | 'all';
/** Where words may run, those that are easier to read first. */
const RUNS: Record<Directions, readonly (readonly [number, number])[]> = {
  straight: [[1, 0], [0, 1]],
  slant: [[1, 0], [0, 1], [1, 1], [1, -1]],
  all: ALL8,
};

export interface Laid {
  cols: number;
  rows: number;
  /** Every letter, row by row. */
  letters: string;
  category: string;
  words: string[];
  /** The first and the last cell of each word. */
  lines: [number, number][];
  /** Which of the QUOTES the letters left over spell, or -1. */
  saying: number;
}

/** Taller than wide, as a phone is. */
export const colsOf = (size: number): number => size - 2;
const lengths = (size: number): readonly [number, number] => (size === 8 ? [3, 5] : size === 10 ? [4, 7] : size === 12 ? [4, 9] : [4, 11]);

/** The cells from one to another in a straight line, both among them; null if they are not in one. */
export function lineOf(grid: Grid, from: number, to: number): number[] | null {
  const across = grid.col(to) - grid.col(from), down = grid.row(to) - grid.row(from);
  if (across && down && Math.abs(across) !== Math.abs(down)) return null;
  const far = Math.max(Math.abs(across), Math.abs(down));
  return Array.from({ length: far + 1 }, (_, n) => grid.step(from, Math.sign(across), Math.sign(down), n));
}

/** Everywhere that one of these words can be read, in any direction. */
export function readAll(grid: Grid, letters: string, words: readonly string[]): { word: string; cells: number[] }[] {
  const at = new Map<string, number[]>();
  for (let cell = 0; cell < letters.length; cell++) at.set(letters[cell]!, [...(at.get(letters[cell]!) ?? []), cell]);
  return words.flatMap((word) => (at.get(word[0]!) ?? []).flatMap((cell) => ALL8.flatMap(([dx, dy]) => {
    if (grid.step(cell, dx, dy, word.length - 1) < 0) return [];
    for (let n = 1; n < word.length; n++) if (letters[grid.step(cell, dx, dy, n)] !== word[n]) return [];
    return [{ word, cells: Array.from(word, (_, n) => grid.step(cell, dx, dy, n)) }];
  })));
}

/** What the letters of a quotation are, once spaces and stops are gone. */
export const lettersOf = (text: string): string => text.toLowerCase().replace(/[^a-z]/g, '');
let byLength: Map<number, number[]> | null = null;
function sayingsOf(length: number): readonly number[] {
  if (!byLength) {
    byLength = new Map();
    for (const [n, { text }] of QUOTES.entries()) {
      // Its letters are read off one by one, so accents or digits would be lost.
      if (/[^\x20-\x7e’‘“”—–]|\d/.test(text)) continue;
      const long = lettersOf(text).length;
      byLength.set(long, [...(byLength.get(long) ?? []), n]);
    }
  }
  return byLength.get(length) ?? [];
}

/** Words that go together: none inside another, forwards or backwards. */
function chooseWords(category: Category, many: number, [least, most]: readonly [number, number], rng: Rng): string[] {
  const chosen: string[] = [];
  for (const word of rng.shuffle([...wordsIn(category)])) {
    if (word.length < least || word.length > most) continue;
    const back = [...word].reverse().join('');
    if (chosen.some((other) => other.includes(word) || word.includes(other) || other.includes(back) || back.includes(other))) continue;
    chosen.push(word);
    if (chosen.length === many) break;
  }
  return chosen;
}

/** One try at a grid, or null when it does not come out. */
function attempt(category: Category, many: number, size: number, range: readonly [number, number], directions: Directions, saying: boolean, rng: Rng): Laid | null {
  const grid = gridOf(colsOf(size), size);
  const words = chooseWords(category, many, range, rng);
  if (words.length < many) return null;
  const cells: string[] = Array(grid.size).fill('');
  /** Which words lie on each cell. */
  const on: number[][] = cells.map(() => []);
  const lines: [number, number][] = Array(many);

  // The longest go in first. The directions take turns, so that none is rare.
  const runs = rng.shuffle([...RUNS[directions]]);
  const order = words.map((_, n) => n).sort((a, b) => words[b]!.length - words[a]!.length);
  for (const [turn, w] of order.entries()) {
    const word = words[w]!;
    let best: number[] | null = null;
    let shared = -1;
    for (let k = 0; k < runs.length && !best; k++) {
      const [dx, dy] = runs[(turn + k) % runs.length]!;
      // Of a few places, the one that shares the most letters: words that cross are harder to see.
      for (let tries = 0; tries < 24; tries++) {
        const start = rng.below(grid.size);
        if (grid.step(start, dx, dy, word.length - 1) < 0) continue;
        const line = Array.from(word, (_, n) => grid.step(start, dx, dy, n));
        if (line.some((cell, n) => cells[cell] && cells[cell] !== word[n])) continue;
        const met = line.flatMap((cell) => on[cell]!);
        if (new Set(met).size < met.length) continue;
        if (met.length > shared) [best, shared] = [line, met.length];
      }
    }
    if (!best) return null;
    for (const [n, cell] of best.entries()) {
      cells[cell] = word[n]!;
      on[cell]!.push(w);
    }
    lines[w] = [best[0]!, best.at(-1)!];
  }

  const open = cells.flatMap((letter, cell) => (letter ? [] : [cell]));
  // Asked first, as it is quick to answer: most tries at a saying end here.
  if (saying && !sayingsOf(open.length).length) return null;

  const kin = new Set(wordsIn(category));
  const longest = Math.max(LONGEST, ...words.map((word) => word.length));
  /** Whether a run of letters through this cell reads as something that was not put there. */
  const wrong = (cell: number): boolean => {
    for (const [dx, dy] of ALL8) {
      // From the furthest start that still reaches the cell, along the letters that are in already.
      let back = 0;
      while (back < longest - 1 && cells[grid.step(cell, -dx, -dy, back + 1)]) back++;
      for (; back >= 0; back--) {
        const first = grid.step(cell, -dx, -dy, back);
        let run = '';
        for (let n = 0; n < longest; n++) {
          const next = grid.step(first, dx, dy, n);
          if (next < 0 || !cells[next]) break;
          run += cells[next];
          if (n < back || run.length < SHORTEST) continue;
          const own = on[first]!.find((w) => on[next]!.includes(w));
          // Part of a word that is meant to be there: read forwards it is no surprise.
          if (own !== undefined && (words[own]!.includes(run) || !isUnkind(run))) continue;
          if (isUnkind(run) || kin.has(run)) return true;
        }
      }
    }
    return false;
  };
  if (cells.some((letter, cell) => letter && wrong(cell))) return null;

  const laid = (said: number): Laid => ({ cols: grid.cols, rows: grid.rows, letters: cells.join(''), category: category.id, words, lines, saying: said });
  if (saying) {
    for (const said of rng.shuffle([...sayingsOf(open.length)])) {
      const text = lettersOf(QUOTES[said]!.text);
      open.forEach((cell, n) => (cells[cell] = text[n]!));
      if (!open.some(wrong)) return laid(said);
      for (const cell of open) cells[cell] = '';
    }
    return null;
  }
  // Mostly letters that the words have too, so that a rare one gives nothing away.
  const bag = words.join('') + 'aabcdeeefghiiklmnnooprrssttuwy';
  for (const cell of open) {
    let left = 40;
    do cells[cell] = bag[rng.below(bag.length)]!;
    while (wrong(cell) && --left);
    if (!left) return null;
  }
  return laid(-1);
}

const MOST_TRIES = 600;

export function lay({ size, words, directions, category, saying }: { size: number; words: number; directions: Directions; category: string; saying: boolean }, rng: Rng): Laid {
  let subject = CATEGORIES.find((one) => one.id === category) ?? rng.pick(CATEGORIES);
  for (let tries = 1; ; tries++) {
    // A saying has to have just as many letters as are left. Should none ever fit, any letters will do.
    // Flowers have long names, which leave few, and tools have short ones: so some tries are with short words, and some with long ones.
    const [least, most] = lengths(size);
    const range = [[least, most], [least, saying ? least + 2 : most], [saying ? least + 2 : least, most]][tries % 3] as [number, number];
    const made = attempt(subject, words, size, range, directions, saying && tries < MOST_TRIES, rng);
    if (made) return made;
    if (category === 'any' && tries % 12 === 0) subject = rng.pick(CATEGORIES);
    if (tries > 4 * MOST_TRIES) throw new Error(`no grid for ${words} words of ${subject.id} in ${size}, ${directions}`);
  }
}

/** The most words that go into a grid of this size without crowding. */
export const mostWords = (size: number): number => div(size * colsOf(size), 8);
