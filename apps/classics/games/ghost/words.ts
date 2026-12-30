// The words as one long text, ".able.about.": a search in it finds a word by
// its beginning or by any part of it, and is quicker than a walk through the
// dictionary's graph when the letters may stand in the middle.
import { commonWords, dictionary, type Level } from '../../kit/words/index.ts';

/** 1 to 3 are the common words up to that level, 4 is every valid word. */
export type Book = 1 | 2 | 3 | 4;

/** The dictionary's longest word: with so many letters nothing can follow. */
export const LONGEST = 15;

function everyWord(): string[] {
  const { root, ends, letters, next } = dictionary();
  const words: string[] = [];
  const walk = (node: number, word: string): void => {
    if (ends(node)) words.push(word);
    for (let bits = letters(node), letter = 0; bits; bits >>>= 1, letter++) if (bits & 1) walk(next(node, letter), word + String.fromCharCode(97 + letter));
  };
  walk(root, '');
  return words;
}

const texts: Partial<Record<Book, string>> = {};
const textOf = (book: Book): string =>
  (texts[book] ??= `.${(book === 4 ? everyWord() : [3, 4, 5, 6, 7, 8, 9, 10].flatMap((length) => commonWords(length, book as Level))).join('.')}.`);

export const isIn = (book: Book, word: string): boolean => (book === 4 ? dictionary().isWord(word) : textOf(book).includes(`.${word}.`));

/** The words of at least `least` letters that are longer than these letters and begin with them; with `anywhere`, that have them in any place. */
export function wordsWith(book: Book, part: string, anywhere: boolean, least: number): string[] {
  const text = textOf(book);
  const wanted = anywhere ? part : `.${part}`;
  const words: string[] = [];
  for (let at = text.indexOf(wanted); at >= 0; ) {
    const from = text.lastIndexOf('.', at) + 1;
    const to = text.indexOf('.', at + 1);
    if (to - from >= Math.max(least, part.length + 1)) words.push(text.slice(from, to));
    // On from the end of this word: one that has the letters twice counts once.
    at = text.indexOf(wanted, to);
  }
  return words;
}

/** The word to name when someone asks for one: the best known, and of those the shortest. */
export function wordFor(part: string, anywhere: boolean, least: number): string | null {
  for (const book of [1, 2, 3, 4] as const) {
    const words = wordsWith(book, part, anywhere, least);
    if (words.length) return words.reduce((best, word) => (word.length < best.length ? word : best));
  }
  return null;
}
