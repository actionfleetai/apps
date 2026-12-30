// The words that count as valid, as a graph to walk letter by letter. One graph
// serves a check of one word, a search of a whole board and a computer player.
import { VALID } from './data/valid.ts';
import { VALID_SHORT } from './data/valid-short.ts';
import { unpackGraph } from './pack.ts';

/** Where the letters so far lead. 0 is nowhere: no word begins so. */
export type WordNode = number;

export interface Dictionary {
  isWord(word: string): boolean;
  /** Some word begins with this, or is this. */
  isPrefix(text: string): boolean;
  /** Before the first letter. */
  root: WordNode;
  /** One letter on, 0 for a to 25 for z. 0 when no word goes on that way. */
  next(node: WordNode, letter: number): WordNode;
  /** The letters so far are a word. */
  ends(node: WordNode): boolean;
  /** The letters that can follow, as bits: 1 for a, 2 for b, 4 for c. */
  letters(node: WordNode): number;
}

function countBits(bits: number): number {
  bits -= (bits >>> 1) & 0x55555555;
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
  return Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

function over(data: Parameters<typeof unpackGraph>[0]): Dictionary {
  // A node here is twice its place in the graph, plus 1 if a word ends there.
  const { graph, root } = unpackGraph(data);
  const next = (node: WordNode, letter: number): WordNode => {
    const place = node >> 1;
    const bit = 1 << letter;
    const letters = graph[place];
    return letters & bit ? graph[place + 1 + countBits(letters & (bit - 1))] : 0;
  };
  /** Capital letters are taken as small ones. */
  const walk = (text: string): WordNode => {
    let node = root;
    for (let n = 0; n < text.length; n++) {
      const letter = (text.charCodeAt(n) | 32) - 97;
      if (letter < 0 || letter > 25) return 0;
      node = next(node, letter);
      if (node === 0) return 0;
    }
    return node;
  };
  return {
    root,
    next,
    isWord: (word) => (walk(word) & 1) === 1,
    isPrefix: (text) => walk(text) !== 0,
    ends: (node) => (node & 1) === 1,
    letters: (node) => graph[node >> 1],
  };
}

let full: Dictionary | undefined;
let short: Dictionary | undefined;

/** Every valid word of 2 to 15 letters. It adds 350 KB to a game. */
export const dictionary = (): Dictionary => (full ??= over(VALID));

/** Every valid word of 2 to 8 letters, in 180 KB: enough for small boards and racks. */
export const shortDictionary = (): Dictionary => (short ??= over(VALID_SHORT));

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Every word that a set of letters makes, each letter used once: "tca" gives
 * "act" and "cat". A `?` stands for any letter.
 */
export function wordsFrom(letters: string, dictionary: Dictionary, shortest = 2): string[] {
  const left = new Int8Array(26);
  let blanks = 0;
  for (const letter of letters.toLowerCase()) {
    if (letter === '?') blanks++;
    else if (LETTERS.includes(letter)) left[LETTERS.indexOf(letter)]++;
  }
  const found: string[] = [];
  const walk = (node: WordNode, word: string): void => {
    if (dictionary.ends(node) && word.length >= shortest) found.push(word);
    const can = dictionary.letters(node);
    for (let letter = 0; letter < 26; letter++) {
      if (!(can & (1 << letter))) continue;
      const own = left[letter] > 0;
      if (!own && blanks === 0) continue;
      if (own) left[letter]--;
      else blanks--;
      walk(dictionary.next(node, letter), word + LETTERS[letter]);
      if (own) left[letter]++;
      else blanks++;
    }
  };
  walk(dictionary.root, '');
  return found;
}
